import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import type {
  AttachmentKind,
  AttachmentVisibility,
  CsrCategoryCode,
  CsrFullRecord,
  CsrMediaAttachmentDto,
  CsrSubmissionDto,
  PublicCsrItem,
  SessionUser,
  SubmissionStatus,
} from '../../../shared/types/csr'
import { buildMediaSlugPath } from '../../../shared/utils/mediaSlug'
import type { CsrCategoryRegistry } from '../categories/CsrCategoryRegistry'
import {
  ConflictError,
  ForbiddenError,
  InvalidTransitionError,
  NotFoundError,
  ValidationError,
  type AdminReviewAndCatalogPort,
  type ApplicantSubmissionPort,
  type FileStoragePort,
  type NotifierPort,
} from '../ports/CsrPorts'

/**
 * Strict Submission Approval Workflow State Machine (PRD Section 6.2)
 */
export const ALLOWED_TRANSITIONS: Readonly<Record<SubmissionStatus, readonly SubmissionStatus[]>> = {
  DRAFT: ['SUBMITTED'],
  SUBMITTED: ['UNDER_REVIEW'],
  UNDER_REVIEW: ['APPROVED', 'REVISION_REQUESTED', 'REJECTED'],
  REVISION_REQUESTED: ['SUBMITTED'],
  APPROVED: ['FUNDS_RELEASED', 'REJECTED'],
  FUNDS_RELEASED: ['PROOF_SUBMITTED'],
  PROOF_SUBMITTED: ['DISBURSED', 'FUNDS_RELEASED'],
  DISBURSED: [],
  REJECTED: [],
} as const

export function canTransition(from: SubmissionStatus, to: SubmissionStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to)
}

const createSubmissionSchema = z.object({
  categoryCode: z.enum([
    'TEACHER_SUBSIDY',
    'STUDENT_SCHOLARSHIP',
    'SARPRAS_ASSET',
    'MEAL_SCHEDULE',
    'QURBAN_ANIMAL',
    'LAZIS_CONTRIBUTION',
  ]),
  organizationName: z.string().trim().min(2, 'Nama lembaga/komunitas wajib diisi').max(160),
  title: z.string().trim().min(5, 'Judul pengajuan minimal 5 karakter').max(180),
  background: z.string().trim().min(20, 'Latar belakang pengajuan minimal 20 karakter').max(4000),
  location: z.string().trim().min(5, 'Lokasi lengkap wajib diisi').max(240),
  region: z.string().trim().min(2, 'Wilayah/kota wajib diisi').max(80),
  requestedAmountIdr: z.coerce.number().int().min(0, 'Estimasi anggaran tidak boleh negatif').default(0),
  requestedQuantity: z.coerce.number().int().min(1, 'Jumlah bantuan minimal 1').default(1),
  targetBeneficiaries: z.coerce.number().int().min(1, 'Target penerima manfaat minimal 1'),
  categoryMetadata: z.record(z.string(), z.unknown()).optional().default({}),
  submitImmediately: z.boolean().optional().default(true),
})

const reviseSubmissionSchema = z.object({
  organizationName: z.string().trim().min(2).max(160).optional(),
  title: z.string().trim().min(5).max(180).optional(),
  background: z.string().trim().min(20).max(4000).optional(),
  location: z.string().trim().min(5).max(240).optional(),
  region: z.string().trim().min(2).max(80).optional(),
  requestedAmountIdr: z.coerce.number().int().min(0).optional(),
  requestedQuantity: z.coerce.number().int().min(1).optional(),
  targetBeneficiaries: z.coerce.number().int().min(1).optional(),
  categoryMetadata: z.record(z.string(), z.unknown()).optional(),
  resubmit: z.boolean().optional().default(true),
  revisionNote: z.string().trim().max(500).optional(),
})

export type CreateSubmissionInput = z.input<typeof createSubmissionSchema>
export type ReviseSubmissionInput = z.input<typeof reviseSubmissionSchema>

export interface ConvertApprovedOverrides {
  title?: string
  description?: string
  region?: string
  year?: number
  totalBeneficiaries?: number
  coverImageUrl?: string | null
  note?: string
  detail?: Record<string, unknown>
  /**
   * Subset of HANDOVER_PROOF attachment IDs chosen by Admin to publish on the public transparency board.
   * Any handover proof not listed here remains strictly PRIVATE (UU PDP).
   */
  publicProofAttachmentIds?: string[]
}

export interface HandoverProofFileInput {
  buffer: Buffer
  originalFilename: string
  mimeType: string
}

export interface UploadSubmissionAttachmentInput {
  buffer: Buffer
  originalFilename: string
  mimeType: string
  kind: AttachmentKind
  requestedVisibility?: AttachmentVisibility
}

/**
 * Single Responsibility Principle (SRP):
 * Governs community CSR submission lifecycle, state machine transitions, audit logging,
 * secure attachment handling, and atomic 1-click APPROVED -> PUBLISHED conversion.
 */
export class SubmissionWorkflowService {
  constructor(
    private readonly applicantPort: ApplicantSubmissionPort,
    private readonly adminPort: AdminReviewAndCatalogPort,
    private readonly registry: CsrCategoryRegistry,
    private readonly storage: FileStoragePort,
    private readonly notifier: NotifierPort,
  ) {}

  async createSubmission(
    applicant: SessionUser,
    rawInput: CreateSubmissionInput,
  ): Promise<CsrSubmissionDto> {
    if (applicant.isSuspended) {
      throw new ForbiddenError('Akun Anda sedang ditangguhkan dan tidak dapat membuat pengajuan baru.')
    }

    const parsed = createSubmissionSchema.safeParse(rawInput)
    if (!parsed.success) {
      throw new ValidationError(
        'Formulir pengajuan CSR belum valid.',
        parsed.error.flatten().fieldErrors,
      )
    }

    const data = parsed.data
    if (data.categoryCode === 'MEAL_SCHEDULE') {
      throw new ValidationError(
        'Kategori Pembagian Nasi Kotak dikelola terjadwal langsung oleh Tim CSR dan tidak dibuka melalui formulir pengajuan.',
      )
    }
    const year = new Date().getFullYear()
    const seq = await this.applicantPort.getNextSubmissionSequence(year)
    const submissionCode = `CSR-${year}-${String(seq).padStart(4, '0')}`
    const initialStatus: SubmissionStatus = data.submitImmediately ? 'SUBMITTED' : 'DRAFT'

    const submission = await this.applicantPort.createSubmission({
      id: randomUUID(),
      submissionCode,
      applicantUserId: applicant.id,
      organizationName: data.organizationName,
      categoryCode: data.categoryCode,
      title: data.title,
      background: data.background,
      location: data.location,
      region: data.region,
      requestedAmountIdr: data.requestedAmountIdr,
      requestedQuantity: data.requestedQuantity,
      targetBeneficiaries: data.targetBeneficiaries,
      categoryMetadata: data.categoryMetadata,
      status: initialStatus,
      initialNote:
        initialStatus === 'SUBMITTED'
          ? 'Pengajuan CSR dikirim oleh pemohon.'
          : 'Draf pengajuan CSR disimpan oleh pemohon.',
    })

    if (initialStatus === 'SUBMITTED') {
      await this.notifier.notifySubmissionStatusChanged({
        submissionId: submission.id,
        submissionCode: submission.submissionCode,
        submissionTitle: submission.title,
        recipientEmail: submission.applicantEmail,
        recipientPhone: submission.applicantPhone,
        recipientName: submission.applicantName,
        fromStatus: null,
        toStatus: 'SUBMITTED',
        note: 'Pengajuan berhasil diterima dalam antrean review Tim CSR Digitek Perkasa.',
        occurredAt: new Date().toISOString(),
      })
    }

    return submission
  }

  async submitDraft(applicant: SessionUser, submissionId: string): Promise<CsrSubmissionDto> {
    return this.transitionStatus(
      applicant,
      submissionId,
      'SUBMITTED',
      'Pengajuan dikirim dari draf oleh pemohon.',
    )
  }

  async reviseSubmission(
    applicant: SessionUser,
    submissionId: string,
    rawInput: ReviseSubmissionInput,
  ): Promise<CsrSubmissionDto> {
    const existing = await this.applicantPort.getSubmissionById(submissionId)
    if (!existing) {
      throw new NotFoundError('Pengajuan CSR tidak ditemukan.')
    }
    if (existing.applicantUserId !== applicant.id && applicant.role !== 'ADMIN') {
      throw new ForbiddenError('Anda hanya dapat mengubah pengajuan milik akun Anda sendiri.')
    }
    if (existing.status !== 'DRAFT' && existing.status !== 'REVISION_REQUESTED') {
      throw new InvalidTransitionError(existing.status, 'SUBMITTED')
    }

    const parsed = reviseSubmissionSchema.safeParse(rawInput)
    if (!parsed.success) {
      throw new ValidationError(
        'Data revisi pengajuan tidak valid.',
        parsed.error.flatten().fieldErrors,
      )
    }

    const { resubmit, revisionNote, ...updateFields } = parsed.data
    let updated = await this.applicantPort.updateSubmission(submissionId, updateFields)

    if (resubmit) {
      updated = await this.transitionStatus(
        applicant,
        submissionId,
        'SUBMITTED',
        revisionNote || 'Pemohon telah memperbarui data/dokumen dan mengirim ulang pengajuan.',
      )
    }

    return updated
  }

  async transitionStatus(
    actor: SessionUser,
    submissionId: string,
    toStatus: SubmissionStatus,
    note?: string | null,
  ): Promise<CsrSubmissionDto> {
    const existing = await this.adminPort.getSubmissionById(submissionId)
    if (!existing) {
      throw new NotFoundError('Pengajuan CSR tidak ditemukan.')
    }

    // Strict RBAC for workflow actions
    const isApplicantSubmitAction =
      actor.role === 'APPLICANT' &&
      existing.applicantUserId === actor.id &&
      toStatus === 'SUBMITTED' &&
      (existing.status === 'DRAFT' || existing.status === 'REVISION_REQUESTED')

    const isApplicantProofSubmitAction =
      actor.role === 'APPLICANT' &&
      existing.applicantUserId === actor.id &&
      existing.status === 'FUNDS_RELEASED' &&
      toStatus === 'PROOF_SUBMITTED'

    if (actor.role !== 'ADMIN' && !isApplicantSubmitAction && !isApplicantProofSubmitAction) {
      throw new ForbiddenError('Anda tidak berwenang mengubah status pengajuan ini.')
    }

    if (!canTransition(existing.status, toStatus)) {
      throw new InvalidTransitionError(existing.status, toStatus)
    }

    const cleanNote = note?.trim() || null
    const isProofReuploadRequest =
      existing.status === 'PROOF_SUBMITTED' && toStatus === 'FUNDS_RELEASED'

    // Hard guard: Admin CANNOT transition APPROVED -> FUNDS_RELEASED without uploading >= 1 FUND_RELEASE_PROOF
    if (existing.status === 'APPROVED' && toStatus === 'FUNDS_RELEASED') {
      const hasFundReleaseProof = existing.attachments.some(
        (att) => att.kind === 'FUND_RELEASE_PROOF',
      )
      if (!hasFundReleaseProof) {
        throw new ValidationError(
          'Admin wajib mengunggah minimal 1 foto/berkas bukti pencairan dana sebelum mengubah status ke Dana Cair.',
        )
      }
    }

    if (
      (toStatus === 'REVISION_REQUESTED' || toStatus === 'REJECTED' || isProofReuploadRequest) &&
      !cleanNote
    ) {
      throw new ValidationError(
        isProofReuploadRequest
          ? 'Catatan audit wajib diisi saat meminta pemohon mengunggah ulang bukti penyerahan.'
          : `Catatan audit wajib diisi saat mengubah status ke ${toStatus}.`,
      )
    }

    const updated = await this.adminPort.transitionSubmissionStatus({
      submissionId: existing.id,
      actorUserId: actor.id,
      fromStatus: existing.status,
      toStatus,
      note: cleanNote,
      logId: randomUUID(),
    })

    await this.notifier.notifySubmissionStatusChanged({
      submissionId: updated.id,
      submissionCode: updated.submissionCode,
      submissionTitle: updated.title,
      recipientEmail: updated.applicantEmail,
      recipientPhone: updated.applicantPhone,
      recipientName: updated.applicantName,
      fromStatus: existing.status,
      toStatus,
      note: cleanNote,
      occurredAt: new Date().toISOString(),
    })

    return updated
  }

  /**
   * Admin uploads mandatory fund release proof (transfer receipt / handover photo) to transition APPROVED -> FUNDS_RELEASED.
   * Stored PRIVATE (UU PDP) and visible to both Admin and the Applicant on /pengajuan via 15-minute Signed URL.
   */
  async releaseFundsWithProof(
    adminUser: SessionUser,
    submissionId: string,
    files: HandoverProofFileInput[],
    note?: string | null,
  ): Promise<CsrSubmissionDto> {
    if (adminUser.role !== 'ADMIN') {
      throw new ForbiddenError('Hanya Admin Tim CSR yang dapat mencairkan dana pengajuan.')
    }
    const existing = await this.adminPort.getSubmissionById(submissionId)
    if (!existing) {
      throw new NotFoundError('Pengajuan CSR tidak ditemukan.')
    }
    if (existing.status !== 'APPROVED') {
      throw new InvalidTransitionError(existing.status, 'FUNDS_RELEASED')
    }
    if (!files || files.length === 0) {
      throw new ValidationError(
        'Admin wajib mengunggah minimal 1 foto/berkas bukti pencairan dana sebelum mengubah status ke Dana Cair.',
      )
    }

    for (const file of files) {
      await this.uploadSubmissionAttachment(adminUser, submissionId, {
        buffer: file.buffer,
        originalFilename: file.originalFilename,
        mimeType: file.mimeType,
        kind: 'FUND_RELEASE_PROOF',
        requestedVisibility: 'PRIVATE',
      })
    }

    return this.transitionStatus(
      adminUser,
      submissionId,
      'FUNDS_RELEASED',
      note?.trim() ||
        'Dana telah dicairkan dan foto bukti pencairan telah dikirim ke dashboard pemohon. Silakan unggah bukti penyerahan bantuan.',
    )
  }

  /**
   * Admin uploads or re-verifies fund release proof on submissions that have already been released or disbursed
   * (FUNDS_RELEASED, PROOF_SUBMITTED, DISBURSED) — e.g. historical or skipped records like CSR-2026-0009.
   */
  async reverifyFundReleaseProof(
    adminUser: SessionUser,
    submissionId: string,
    files: HandoverProofFileInput[],
    note?: string | null,
  ): Promise<CsrSubmissionDto> {
    if (adminUser.role !== 'ADMIN') {
      throw new ForbiddenError(
        'Hanya Admin Tim CSR yang dapat memverifikasi ulang bukti pencairan dana.',
      )
    }
    const existing = await this.adminPort.getSubmissionById(submissionId)
    if (!existing) {
      throw new NotFoundError('Pengajuan CSR tidak ditemukan.')
    }
    const allowedStatuses: readonly SubmissionStatus[] = [
      'FUNDS_RELEASED',
      'PROOF_SUBMITTED',
      'DISBURSED',
    ]
    if (!allowedStatuses.includes(existing.status)) {
      throw new ValidationError(
        'Verifikasi ulang bukti pencairan dana hanya berlaku untuk pengajuan berstatus Dana Cair, Verifikasi Bukti, atau Tersalurkan.',
      )
    }
    if (!files || files.length === 0) {
      throw new ValidationError(
        'Minimal 1 foto/berkas bukti pencairan dana wajib diunggah untuk verifikasi ulang.',
      )
    }

    for (const file of files) {
      await this.uploadSubmissionAttachment(adminUser, submissionId, {
        buffer: file.buffer,
        originalFilename: file.originalFilename,
        mimeType: file.mimeType,
        kind: 'FUND_RELEASE_PROOF',
        requestedVisibility: 'PRIVATE',
      })
    }

    const cleanNote =
      note?.trim() ||
      'Verifikasi ulang: Admin telah melampirkan foto bukti pencairan dana ke akun pemohon.'

    const updated = await this.adminPort.transitionSubmissionStatus({
      submissionId: existing.id,
      actorUserId: adminUser.id,
      fromStatus: existing.status,
      toStatus: existing.status,
      note: cleanNote,
      logId: randomUUID(),
    })

    await this.notifier.notifySubmissionStatusChanged({
      submissionId: updated.id,
      submissionCode: updated.submissionCode,
      submissionTitle: updated.title,
      recipientEmail: updated.applicantEmail,
      recipientPhone: updated.applicantPhone,
      recipientName: updated.applicantName,
      fromStatus: existing.status,
      toStatus: existing.status,
      note: cleanNote,
      occurredAt: new Date().toISOString(),
    })

    return updated
  }

  /**
   * Applicant (representative) uploads mandatory handover proof after funds/aid are released.
   * All uploaded proof files default to PRIVATE (UU PDP); Admin decides which proof files are published.
   */
  async submitHandoverProof(
    applicant: SessionUser,
    submissionId: string,
    files: HandoverProofFileInput[],
    note?: string | null,
  ): Promise<CsrSubmissionDto> {
    const existing = await this.applicantPort.getSubmissionById(submissionId)
    if (!existing) {
      throw new NotFoundError('Pengajuan CSR tidak ditemukan.')
    }
    if (existing.applicantUserId !== applicant.id) {
      throw new ForbiddenError('Hanya pemohon (wakil) pemilik pengajuan yang dapat mengunggah bukti penyerahan.')
    }
    if (existing.status !== 'FUNDS_RELEASED') {
      throw new InvalidTransitionError(existing.status, 'PROOF_SUBMITTED')
    }
    if (!files || files.length === 0) {
      throw new ValidationError(
        'Minimal 1 berkas bukti penyerahan bantuan (foto atau berita acara PDF) wajib dilampirkan.',
      )
    }

    for (const file of files) {
      await this.uploadSubmissionAttachment(applicant, submissionId, {
        buffer: file.buffer,
        originalFilename: file.originalFilename,
        mimeType: file.mimeType,
        kind: 'HANDOVER_PROOF',
        requestedVisibility: 'PRIVATE',
      })
    }

    return this.transitionStatus(
      applicant,
      submissionId,
      'PROOF_SUBMITTED',
      note?.trim() ||
        'Pemohon telah melampirkan bukti penyerahan bantuan untuk diverifikasi Tim CSR.',
    )
  }

  /**
   * 1-Click Atomic Verification & Publication:
   * PROOF_SUBMITTED submission (with verified HANDOVER_PROOF) -> PUBLISHED csr_record + DISBURSED.
   * Admin explicitly selects which HANDOVER_PROOF attachment IDs become PUBLIC; unselected proofs stay PRIVATE.
   */
  async convertApprovedToPublicRecord(
    submissionId: string,
    adminUser: SessionUser,
    overrides?: ConvertApprovedOverrides,
  ): Promise<{
    record: CsrFullRecord
    publicItem: PublicCsrItem
    submission: CsrSubmissionDto
  }> {
    if (adminUser.role !== 'ADMIN') {
      throw new ForbiddenError('Hanya Admin Tim CSR yang dapat mengonversi pengajuan ke papan publik.')
    }

    const existing = await this.adminPort.getSubmissionById(submissionId)
    if (!existing) {
      throw new NotFoundError('Pengajuan CSR tidak ditemukan.')
    }
    if (existing.convertedRecordId) {
      throw new ConflictError('Pengajuan ini sudah pernah dikonversi ke papan penyaluran CSR.')
    }
    if (existing.status !== 'PROOF_SUBMITTED' || !canTransition(existing.status, 'DISBURSED')) {
      throw new InvalidTransitionError(existing.status, 'DISBURSED')
    }

    const handoverProofs = existing.attachments.filter((att) => att.kind === 'HANDOVER_PROOF')
    if (handoverProofs.length === 0) {
      throw new ValidationError(
        'Bantuan tidak dapat dinyatakan tersalurkan sebelum pemohon melampirkan bukti penyerahan bantuan.',
      )
    }

    const selectedPublicIds = new Set(overrides?.publicProofAttachmentIds ?? [])
    const proofsToPublish = handoverProofs.filter((att) => selectedPublicIds.has(att.id))

    const handler = this.registry.get(existing.categoryCode)
    const validatedDetail = handler.buildExtensionFromSubmission(existing, overrides?.detail)

    const nowIso = new Date().toISOString()

    const recordId = randomUUID()
    const preparedPublicProofs: Array<{
      id: string
      originalFilename: string
      fileKey: string
      mimeType: string
      sizeBytes: number
    }> = []

    for (const proof of proofsToPublish) {
      const buffer = await this.storage.readFile(proof.visibility, proof.fileKey)
      const savedPublic = await this.storage.saveFile({
        buffer,
        originalFilename: proof.originalFilename,
        mimeType: proof.mimeType,
        visibility: 'PUBLIC',
        folder: `records/${recordId}`,
      })
      preparedPublicProofs.push({
        id: randomUUID(),
        originalFilename: savedPublic.originalFilename ?? proof.originalFilename,
        fileKey: savedPublic.fileKey,
        mimeType: savedPublic.mimeType,
        sizeBytes: savedPublic.sizeBytes,
      })
    }

    const firstPublicImage = preparedPublicProofs.find((p) => p.mimeType.startsWith('image/'))
    const resolvedCoverImage =
      overrides?.coverImageUrl !== undefined
        ? overrides.coverImageUrl
        : firstPublicImage
          ? buildMediaSlugPath(firstPublicImage.id, nowIso)
          : null

    const { record, submission } = await this.adminPort.convertSubmissionToRecordAtomic({
      submissionId: existing.id,
      actorUserId: adminUser.id,
      logId: randomUUID(),
      note:
        overrides?.note?.trim() ||
        `Bukti penyerahan terverifikasi dan dipublikasikan ke laporan penyaluran CSR (${recordId}).`,
      recordInput: {
        id: recordId,
        categoryCode: existing.categoryCode,
        title: overrides?.title?.trim() || existing.title,
        description: overrides?.description?.trim() || existing.background,
        region: overrides?.region?.trim() || existing.region,
        year: overrides?.year ?? new Date().getFullYear(),
        status: 'PUBLISHED',
        totalBeneficiaries: overrides?.totalBeneficiaries ?? existing.targetBeneficiaries,
        coverImageUrl: resolvedCoverImage,
        publishedAt: nowIso,
        createdBy: adminUser.id,
        detail: validatedDetail,
      },
    })

    const savedPublicAttachments = await Promise.all(
      preparedPublicProofs.map((p) =>
        this.applicantPort.addAttachment({
          id: p.id,
          ownerType: 'RECORD',
          ownerId: record.id,
          kind: 'PUBLIC_DOC',
          visibility: 'PUBLIC',
          originalFilename: p.originalFilename,
          fileKey: p.fileKey,
          mimeType: p.mimeType,
          sizeBytes: p.sizeBytes,
          uploadedBy: adminUser.id,
        }),
      ),
    )

    await this.notifier.notifySubmissionStatusChanged({
      submissionId: submission.id,
      submissionCode: submission.submissionCode,
      submissionTitle: submission.title,
      recipientEmail: submission.applicantEmail,
      recipientPhone: submission.applicantPhone,
      recipientName: submission.applicantName,
      fromStatus: 'PROOF_SUBMITTED',
      toStatus: 'DISBURSED',
      note: 'Bukti penyerahan telah diverifikasi dan bantuan resmi tercatat tersalurkan pada laporan penyaluran CSR Digitek Perkasa.',
      occurredAt: nowIso,
    })

    const publicAttachmentDtos = savedPublicAttachments.map((att) => ({
      id: att.id,
      kind: att.kind,
      originalFilename: att.originalFilename,
      mimeType: att.mimeType,
      sizeBytes: att.sizeBytes,
      publicUrl: buildMediaSlugPath(att.id, att.createdAt),
      createdAt: att.createdAt,
    }))
    const publicItem = handler.serializePublicView(
      { ...record, attachments: savedPublicAttachments },
      publicAttachmentDtos,
    )
    return {
      record: { ...record, attachments: savedPublicAttachments },
      publicItem,
      submission,
    }
  }

  async getApplicantSubmissions(
    applicant: SessionUser,
    filter?: { status?: SubmissionStatus; category?: CsrCategoryCode },
  ): Promise<CsrSubmissionDto[]> {
    return await this.applicantPort.listSubmissionsByApplicant(applicant.id, filter)
  }

  async listAllSubmissionsForAdmin(
    adminUser: SessionUser,
    filter?: { status?: SubmissionStatus; category?: CsrCategoryCode; q?: string },
  ): Promise<CsrSubmissionDto[]> {
    if (adminUser.role !== 'ADMIN') {
      throw new ForbiddenError('Akses ditolak. Diperlukan hak akses Admin CSR.')
    }
    return await this.adminPort.listAllSubmissions(filter)
  }

  async getSubmissionForUser(actor: SessionUser, submissionId: string): Promise<CsrSubmissionDto> {
    const submission = await this.adminPort.getSubmissionById(submissionId)
    if (!submission) {
      throw new NotFoundError('Pengajuan CSR tidak ditemukan.')
    }
    if (actor.role !== 'ADMIN' && submission.applicantUserId !== actor.id) {
      throw new ForbiddenError('Anda tidak berhak melihat detail pengajuan ini.')
    }
    return submission
  }

  async uploadSubmissionAttachment(
    actor: SessionUser,
    submissionId: string,
    input: UploadSubmissionAttachmentInput,
  ): Promise<CsrMediaAttachmentDto> {
    const submission = await this.getSubmissionForUser(actor, submissionId)

    // UU PDP enforcement: proposals, identity docs, fund release proofs, and newly uploaded handover proofs are ALWAYS PRIVATE
    const enforcedVisibility: AttachmentVisibility =
      input.kind === 'IDENTITY_DOC' ||
      input.kind === 'PROPOSAL' ||
      input.kind === 'FUND_RELEASE_PROOF' ||
      input.kind === 'HANDOVER_PROOF'
        ? 'PRIVATE'
        : input.requestedVisibility ?? 'PRIVATE'

    const saved = await this.storage.saveFile({
      buffer: input.buffer,
      originalFilename: input.originalFilename,
      mimeType: input.mimeType,
      visibility: enforcedVisibility,
      folder: `submissions/${submission.id}`,
    })

    const attachment = await this.applicantPort.addAttachment({
      id: randomUUID(),
      ownerType: 'SUBMISSION',
      ownerId: submission.id,
      kind: input.kind,
      visibility: saved.visibility,
      originalFilename: saved.originalFilename ?? input.originalFilename,
      fileKey: saved.fileKey,
      mimeType: saved.mimeType,
      sizeBytes: saved.sizeBytes,
      uploadedBy: actor.id,
    })

    return {
      ...attachment,
      publicUrl: attachment.publicUrl ?? saved.publicUrl,
    }
  }

  async registerPreuploadedSubmissionAttachment(
    actor: SessionUser,
    submissionId: string,
    uploadToken: string,
    expectedKind?: AttachmentKind,
  ): Promise<CsrMediaAttachmentDto> {
    const submission = await this.getSubmissionForUser(actor, submissionId)
    const payload = this.storage.verifyUploadToken(uploadToken, actor.id)

    if (payload.ownerType !== 'SUBMISSION') {
      throw new ValidationError('Token unggahan berkas tidak cocok untuk pengajuan.')
    }
    if (expectedKind && payload.kind !== expectedKind) {
      throw new ValidationError(`Jenis berkas pada token (${payload.kind}) tidak sesuai (${expectedKind}).`)
    }
    if (payload.kind === 'FUND_RELEASE_PROOF' && actor.role !== 'ADMIN') {
      throw new ForbiddenError('Hanya Admin CSR yang dapat melampirkan bukti pencairan dana.')
    }

    const verified = this.storage.verifyUploadedObject
      ? await this.storage.verifyUploadedObject(payload.visibility, payload.fileKey)
      : { sizeBytes: 1 }

    const attachment = await this.applicantPort.addAttachment({
      id: randomUUID(),
      ownerType: 'SUBMISSION',
      ownerId: submission.id,
      kind: payload.kind,
      visibility: 'PRIVATE',
      originalFilename: payload.originalFilename,
      fileKey: payload.fileKey,
      mimeType: payload.mimeType,
      sizeBytes: verified.sizeBytes,
      uploadedBy: actor.id,
    })

    return attachment
  }

  async releaseFundsWithProofTokens(
    adminUser: SessionUser,
    submissionId: string,
    uploadTokens: string[],
    note?: string | null,
  ): Promise<CsrSubmissionDto> {
    if (adminUser.role !== 'ADMIN') {
      throw new ForbiddenError('Hanya Admin Tim CSR yang dapat mencairkan dana pengajuan.')
    }
    const existing = await this.adminPort.getSubmissionById(submissionId)
    if (!existing) {
      throw new NotFoundError('Pengajuan CSR tidak ditemukan.')
    }
    if (existing.status !== 'APPROVED') {
      throw new InvalidTransitionError(existing.status, 'FUNDS_RELEASED')
    }
    if (!uploadTokens || uploadTokens.length === 0) {
      throw new ValidationError(
        'Admin wajib mengunggah minimal 1 foto/berkas bukti pencairan dana sebelum mengubah status ke Dana Cair.',
      )
    }

    for (const token of uploadTokens) {
      await this.registerPreuploadedSubmissionAttachment(
        adminUser,
        submissionId,
        token,
        'FUND_RELEASE_PROOF',
      )
    }

    return this.transitionStatus(
      adminUser,
      submissionId,
      'FUNDS_RELEASED',
      note?.trim() ||
        'Dana telah dicairkan dan foto bukti pencairan telah dikirim ke dashboard pemohon. Silakan unggah bukti penyerahan bantuan.',
    )
  }

  async reverifyFundReleaseProofTokens(
    adminUser: SessionUser,
    submissionId: string,
    uploadTokens: string[],
    note?: string | null,
  ): Promise<CsrSubmissionDto> {
    if (adminUser.role !== 'ADMIN') {
      throw new ForbiddenError(
        'Hanya Admin Tim CSR yang dapat memverifikasi ulang bukti pencairan dana.',
      )
    }
    const existing = await this.adminPort.getSubmissionById(submissionId)
    if (!existing) {
      throw new NotFoundError('Pengajuan CSR tidak ditemukan.')
    }
    const allowedStatuses: readonly SubmissionStatus[] = [
      'FUNDS_RELEASED',
      'PROOF_SUBMITTED',
      'DISBURSED',
    ]
    if (!allowedStatuses.includes(existing.status)) {
      throw new ValidationError(
        'Verifikasi ulang bukti pencairan dana hanya berlaku untuk pengajuan berstatus Dana Cair, Verifikasi Bukti, atau Tersalurkan.',
      )
    }
    if (!uploadTokens || uploadTokens.length === 0) {
      throw new ValidationError(
        'Minimal 1 foto/berkas bukti pencairan dana wajib diunggah untuk verifikasi ulang.',
      )
    }

    for (const token of uploadTokens) {
      await this.registerPreuploadedSubmissionAttachment(
        adminUser,
        submissionId,
        token,
        'FUND_RELEASE_PROOF',
      )
    }

    const cleanNote =
      note?.trim() ||
      'Verifikasi ulang: Admin telah melampirkan foto bukti pencairan dana ke akun pemohon.'

    const updated = await this.adminPort.transitionSubmissionStatus({
      submissionId: existing.id,
      actorUserId: adminUser.id,
      fromStatus: existing.status,
      toStatus: existing.status,
      note: cleanNote,
      logId: randomUUID(),
    })

    await this.notifier.notifySubmissionStatusChanged({
      submissionId: updated.id,
      submissionCode: updated.submissionCode,
      submissionTitle: updated.title,
      recipientEmail: updated.applicantEmail,
      recipientPhone: updated.applicantPhone,
      recipientName: updated.applicantName,
      fromStatus: existing.status,
      toStatus: existing.status,
      note: cleanNote,
      occurredAt: new Date().toISOString(),
    })

    return updated
  }

  async submitHandoverProofTokens(
    applicant: SessionUser,
    submissionId: string,
    uploadTokens: string[],
    note?: string | null,
  ): Promise<CsrSubmissionDto> {
    const existing = await this.applicantPort.getSubmissionById(submissionId)
    if (!existing) {
      throw new NotFoundError('Pengajuan CSR tidak ditemukan.')
    }
    if (existing.applicantUserId !== applicant.id) {
      throw new ForbiddenError('Hanya pemohon (wakil) pemilik pengajuan yang dapat mengunggah bukti penyerahan.')
    }
    if (existing.status !== 'FUNDS_RELEASED') {
      throw new InvalidTransitionError(existing.status, 'PROOF_SUBMITTED')
    }
    if (!uploadTokens || uploadTokens.length === 0) {
      throw new ValidationError(
        'Minimal 1 berkas bukti penyerahan bantuan (foto atau berita acara PDF) wajib dilampirkan.',
      )
    }

    for (const token of uploadTokens) {
      await this.registerPreuploadedSubmissionAttachment(
        applicant,
        submissionId,
        token,
        'HANDOVER_PROOF',
      )
    }

    return this.transitionStatus(
      applicant,
      submissionId,
      'PROOF_SUBMITTED',
      note?.trim() ||
        'Pemohon telah melampirkan bukti penyerahan bantuan untuk diverifikasi Tim CSR.',
    )
  }

  async getAttachmentAccessUrl(
    actor: SessionUser,
    attachmentId: string,
    ttlSeconds = 900,
  ): Promise<{
    attachment: CsrMediaAttachmentDto
    url: string
    expiresAt: number | null
    token: string | null
  }> {
    const attachment = await this.applicantPort.getAttachmentById(attachmentId)
    if (!attachment) {
      throw new NotFoundError('Lampiran berkas tidak ditemukan.')
    }

    if (attachment.visibility === 'PUBLIC') {
      return {
        attachment,
        url: buildMediaSlugPath(attachment.id, attachment.createdAt),
        expiresAt: null,
        token: null,
      }
    }

    // PRIVATE attachment access control (Admin or Submission Owner only)
    if (actor.role !== 'ADMIN') {
      if (attachment.ownerType !== 'SUBMISSION') {
        throw new ForbiddenError('Berkas privat hanya dapat diakses oleh Admin CSR.')
      }
      const submission = await this.applicantPort.getSubmissionById(attachment.ownerId)
      if (!submission || submission.applicantUserId !== actor.id) {
        throw new ForbiddenError('Anda tidak berhak mengakses berkas privat ini.')
      }
    }

    const signed = this.storage.createSignedUrl(attachment.id, actor.id, ttlSeconds)
    const slugUrl = `${buildMediaSlugPath(attachment.id, attachment.createdAt)}?token=${encodeURIComponent(signed.token)}`
    return {
      attachment,
      url: slugUrl,
      expiresAt: signed.expiresAt,
      token: signed.token,
    }
  }

  async readAttachmentBySignedToken(
    attachmentId: string,
    token: string,
    expectedUserId?: string,
  ): Promise<{ attachment: CsrMediaAttachmentDto; buffer: Buffer }> {
    const attachment = await this.applicantPort.getAttachmentById(attachmentId)
    if (!attachment) {
      throw new NotFoundError('Lampiran berkas tidak ditemukan.')
    }

    if (attachment.visibility === 'PRIVATE') {
      const verified = this.storage.verifySignedToken(token, attachmentId, expectedUserId)
      if (!verified.valid) {
        throw new ForbiddenError(
          verified.reason || 'Tautan unduh sementara tidak valid atau telah kedaluwarsa.',
        )
      }
    }

    const buffer = await this.storage.readFile(attachment.visibility, attachment.fileKey)
    return { attachment, buffer }
  }

  async readAttachmentStreamBySignedToken(
    attachmentId: string,
    token: string,
    expectedUserId?: string,
  ): Promise<{ attachment: CsrMediaAttachmentDto; stream: ReadableStream<Uint8Array> }> {
    const attachment = await this.applicantPort.getAttachmentById(attachmentId)
    if (!attachment) {
      throw new NotFoundError('Lampiran berkas tidak ditemukan.')
    }

    if (attachment.visibility === 'PRIVATE') {
      const verified = this.storage.verifySignedToken(token, attachmentId, expectedUserId)
      if (!verified.valid) {
        throw new ForbiddenError(
          verified.reason || 'Tautan unduh sementara tidak valid atau telah kedaluwarsa.',
        )
      }
    }

    const stream = await this.storage.readFileStream(attachment.visibility, attachment.fileKey)
    return { attachment, stream }
  }
}

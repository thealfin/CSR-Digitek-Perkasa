import { randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { PublicTeacherSubsidyItem, SessionUser } from '../shared/types/csr'
import {
  ConflictError,
  ForbiddenError,
  InvalidTransitionError,
  ValidationError,
} from '../server/domain/ports/CsrPorts'
import {
  ALLOWED_TRANSITIONS,
  canTransition,
} from '../server/domain/services/SubmissionWorkflowService'
import { createContainer, type CsrContainer } from '../server/utils/container'

const SAMPLE_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
)
const SAMPLE_PDF_BUFFER = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF', 'utf8')

describe('Submission Workflow State Machine, Handover Proof Gate, Audit Logs & Selective Publication', () => {
  let tmpStorageDir: string
  let container: CsrContainer
  let admin: SessionUser
  let applicant: SessionUser
  let otherApplicant: SessionUser

  beforeEach(async () => {
    tmpStorageDir = mkdtempSync(join(tmpdir(), 'csr-workflow-test-'))
    const testApplicantPassword = randomBytes(16).toString('hex')
    container = await createContainer({
      memory: true,
      storageDir: tmpStorageDir,
      seed: true,
      seedCredentials: {
        adminPassword: randomBytes(16).toString('hex'),
        applicantPassword: testApplicantPassword,
      },
      silentNotifier: true,
    })

    admin = (await container.authService.demoSwitchRole('ADMIN')).user!
    applicant = (await container.authService.demoSwitchRole('APPLICANT')).user!
    otherApplicant = (
      await container.authService.register({
        fullName: 'H. Ridwan Lampung',
        email: 'dkm@masjidalfalah-lampung.or.id',
        phone: '081234567899',
        password: testApplicantPassword,
        applicantType: 'PENGURUS_MASJID',
        organizationName: 'DKM Masjid Al-Falah Bandar Lampung',
      })
    ).user
  })

  afterEach(async () => {
    await container.close()
    rmSync(tmpStorageDir, { recursive: true, force: true })
  })

  it('defines exact legal transitions in ALLOWED_TRANSITIONS / canTransition() including handover proof gate', () => {
    expect(canTransition('DRAFT', 'SUBMITTED')).toBe(true)
    expect(canTransition('SUBMITTED', 'UNDER_REVIEW')).toBe(true)
    expect(canTransition('UNDER_REVIEW', 'REVISION_REQUESTED')).toBe(true)
    expect(canTransition('UNDER_REVIEW', 'APPROVED')).toBe(true)
    expect(canTransition('UNDER_REVIEW', 'REJECTED')).toBe(true)
    expect(canTransition('REVISION_REQUESTED', 'SUBMITTED')).toBe(true)
    expect(canTransition('APPROVED', 'FUNDS_RELEASED')).toBe(true)
    expect(canTransition('APPROVED', 'REJECTED')).toBe(true)
    expect(canTransition('FUNDS_RELEASED', 'PROOF_SUBMITTED')).toBe(true)
    expect(canTransition('PROOF_SUBMITTED', 'DISBURSED')).toBe(true)
    expect(canTransition('PROOF_SUBMITTED', 'FUNDS_RELEASED')).toBe(true)

    // Illegal shortcuts & terminal state transitions (cannot mark DISBURSED without proof!)
    expect(canTransition('DRAFT', 'APPROVED')).toBe(false)
    expect(canTransition('DRAFT', 'UNDER_REVIEW')).toBe(false)
    expect(canTransition('SUBMITTED', 'APPROVED')).toBe(false)
    expect(canTransition('REVISION_REQUESTED', 'APPROVED')).toBe(false)
    expect(canTransition('APPROVED', 'DISBURSED')).toBe(false)
    expect(canTransition('FUNDS_RELEASED', 'DISBURSED')).toBe(false)
    expect(canTransition('DISBURSED', 'REJECTED')).toBe(false)
    expect(canTransition('REJECTED', 'APPROVED')).toBe(false)
    expect(ALLOWED_TRANSITIONS.DISBURSED).toEqual([])
    expect(ALLOWED_TRANSITIONS.REJECTED).toEqual([])
  })

  it('executes full lifecycle including FUNDS_RELEASED -> PROOF_SUBMITTED -> Admin selective public/private proof -> DISBURSED', async () => {
    const { submissionWorkflowService, publicCatalogService } = container

    // 1. Create as DRAFT
    const draft = await submissionWorkflowService.createSubmission(applicant, {
      categoryCode: 'TEACHER_SUBSIDY',
      organizationName: 'Pesantren Al-Hikmah Bandung',
      title: 'Pengajuan Subsidi Pengajar Tahfidz 2026',
      background:
        'Kami mengajukan dukungan tunjangan bulanan untuk tenaga pengajar tahfidz yang membina santri dhuafa.',
      location: 'Jl. Cibiru Indah No. 18, Bandung',
      region: 'Kota Bandung',
      requestedAmountIdr: 18000000,
      requestedQuantity: 1,
      targetBeneficiaries: 55,
      categoryMetadata: {
        honorific: 'Ust.',
        teacherFullName: 'Zainal Abidin Malik',
        institutionName: 'Pesantren Al-Hikmah Bandung',
        teachingField: 'Tahfidz Al-Quran',
        subsidyPeriod: 'Mei - Desember 2026',
        subsidyScheme: 'Tunjangan Bulanan Pengajar',
        monthlyAmountIdr: 1500000,
      },
      submitImmediately: false,
    })
    expect(draft.status).toBe('DRAFT')

    // 2. DRAFT -> SUBMITTED -> UNDER_REVIEW -> REVISION_REQUESTED -> SUBMITTED -> UNDER_REVIEW -> APPROVED
    await submissionWorkflowService.submitDraft(applicant, draft.id)
    await submissionWorkflowService.transitionStatus(
      admin,
      draft.id,
      'UNDER_REVIEW',
      'Proposal mulai diverifikasi tim CSR.',
    )

    await expect(
      submissionWorkflowService.transitionStatus(admin, draft.id, 'REVISION_REQUESTED', '   '),
    ).rejects.toThrow(ValidationError)

    await submissionWorkflowService.transitionStatus(
      admin,
      draft.id,
      'REVISION_REQUESTED',
      'Mohon lengkapi rincian jumlah santri aktif per kelas.',
    )

    await submissionWorkflowService.reviseSubmission(applicant, draft.id, {
      targetBeneficiaries: 60,
      revisionNote: 'Jumlah santri aktif telah diperbarui menjadi 60 santri.',
      resubmit: true,
    })

    await submissionWorkflowService.transitionStatus(
      admin,
      draft.id,
      'UNDER_REVIEW',
      'Pemeriksaan ulang pasca revisi.',
    )
    const approved = await submissionWorkflowService.transitionStatus(
      admin,
      draft.id,
      'APPROVED',
      'Disetujui komite CSR Digitek Perkasa.',
    )
    expect(approved.status).toBe('APPROVED')

    // Direct conversion from APPROVED (before funds released & proof uploaded) is BLOCKED
    await expect(
      submissionWorkflowService.convertApprovedToPublicRecord(draft.id, admin),
    ).rejects.toThrow(InvalidTransitionError)

    // 3. Admin CANNOT skip fund-release proof when moving APPROVED -> FUNDS_RELEASED
    await expect(
      submissionWorkflowService.transitionStatus(
        admin,
        draft.id,
        'FUNDS_RELEASED',
        'Mencoba cairkan tanpa bukti',
      ),
    ).rejects.toThrow(ValidationError)

    // Empty files & non-Admin are rejected on releaseFundsWithProof
    await expect(
      submissionWorkflowService.releaseFundsWithProof(admin, draft.id, [], 'Tanpa berkas'),
    ).rejects.toThrow(ValidationError)
    await expect(
      submissionWorkflowService.releaseFundsWithProof(applicant, draft.id, [
        { buffer: SAMPLE_PNG_BUFFER, originalFilename: 'slip.png', mimeType: 'image/png' },
      ]),
    ).rejects.toThrow(ForbiddenError)

    // Admin releases funds WITH mandatory fund-release proof: APPROVED -> FUNDS_RELEASED
    const released = await submissionWorkflowService.releaseFundsWithProof(
      admin,
      draft.id,
      [
        {
          buffer: SAMPLE_PNG_BUFFER,
          originalFilename: 'Slip-Transfer-Pencairan-CSR.png',
          mimeType: 'image/png',
        },
      ],
      'Dana dicairkan ke rekening pengurus. Mohon lampirkan bukti penyerahan.',
    )
    expect(released.status).toBe('FUNDS_RELEASED')
    const fundReleaseProofs = released.attachments.filter((a) => a.kind === 'FUND_RELEASE_PROOF')
    expect(fundReleaseProofs).toHaveLength(1)
    expect(fundReleaseProofs[0]?.visibility).toBe('PRIVATE')

    // Applicant (owner) can open Admin's fund-release proof via Signed URL, while otherApplicant is blocked
    const applicantSigned = await submissionWorkflowService.getAttachmentAccessUrl(
      applicant,
      fundReleaseProofs[0]!.id,
    )
    expect(applicantSigned.token).toBeTruthy()
    expect(applicantSigned.url).toMatch(/^\/media\/\d{2}\/\d{2}\/.*\?token=/)
    await expect(
      submissionWorkflowService.getAttachmentAccessUrl(otherApplicant, fundReleaseProofs[0]!.id),
    ).rejects.toThrow(ForbiddenError)

    // Direct conversion from FUNDS_RELEASED without handover proof is BLOCKED
    await expect(
      submissionWorkflowService.convertApprovedToPublicRecord(draft.id, admin),
    ).rejects.toThrow(InvalidTransitionError)

    // Empty files & wrong applicant are rejected
    await expect(
      submissionWorkflowService.submitHandoverProof(applicant, draft.id, [], 'Tanpa berkas'),
    ).rejects.toThrow(ValidationError)
    await expect(
      submissionWorkflowService.submitHandoverProof(otherApplicant, draft.id, [
        { buffer: SAMPLE_PNG_BUFFER, originalFilename: 'foto.png', mimeType: 'image/png' },
      ]),
    ).rejects.toThrow(ForbiddenError)

    // 4. Applicant uploads 2 handover proof files (default strictly PRIVATE) -> PROOF_SUBMITTED
    const proofSubmitted = await submissionWorkflowService.submitHandoverProof(
      applicant,
      draft.id,
      [
        {
          buffer: SAMPLE_PNG_BUFFER,
          originalFilename: 'Foto-Serah-Terima-Pengajar.png',
          mimeType: 'image/png',
        },
        {
          buffer: SAMPLE_PDF_BUFFER,
          originalFilename: 'Kuitansi-Pribadi-Pengajar.pdf',
          mimeType: 'application/pdf',
        },
      ],
      'Dana telah diserahkan kepada pengajar penerima manfaat.',
    )
    expect(proofSubmitted.status).toBe('PROOF_SUBMITTED')
    const proofAttachments = proofSubmitted.attachments.filter((a) => a.kind === 'HANDOVER_PROOF')
    expect(proofAttachments).toHaveLength(2)
    expect(proofAttachments.every((a) => a.visibility === 'PRIVATE')).toBe(true)

    // 5. Admin requests proof re-upload (note is mandatory) -> FUNDS_RELEASED -> Applicant re-submits -> PROOF_SUBMITTED
    await expect(
      submissionWorkflowService.transitionStatus(admin, draft.id, 'FUNDS_RELEASED', '   '),
    ).rejects.toThrow(ValidationError)

    const reuploadRequested = await submissionWorkflowService.transitionStatus(
      admin,
      draft.id,
      'FUNDS_RELEASED',
      'Mohon lampirkan berita acara yang sudah ditandatangani kepala pesantren.',
    )
    expect(reuploadRequested.status).toBe('FUNDS_RELEASED')

    const proofResubmitted = await submissionWorkflowService.submitHandoverProof(
      applicant,
      draft.id,
      [
        {
          buffer: SAMPLE_PDF_BUFFER,
          originalFilename: 'Berita-Acara-Tertandatangani.pdf',
          mimeType: 'application/pdf',
        },
      ],
      'Berita acara bertandatangan telah diunggah.',
    )
    expect(proofResubmitted.status).toBe('PROOF_SUBMITTED')

    const allProofs = proofResubmitted.attachments.filter((a) => a.kind === 'HANDOVER_PROOF')
    const photoProof = allProofs.find((a) => a.originalFilename === 'Foto-Serah-Terima-Pengajar.png')!
    const privateReceiptProof = allProofs.find((a) => a.originalFilename === 'Kuitansi-Pribadi-Pengajar.pdf')!
    expect(photoProof).toBeDefined()
    expect(privateReceiptProof).toBeDefined()

    // 6. Admin verifies & converts, selecting ONLY photoProof to be PUBLIC while keeping privateReceiptProof PRIVATE
    const converted = await submissionWorkflowService.convertApprovedToPublicRecord(draft.id, admin, {
      publicProofAttachmentIds: [photoProof.id],
    })
    expect(converted.submission.status).toBe('DISBURSED')
    expect(converted.submission.convertedRecordId).toBe(converted.record.id)
    expect(converted.record.status).toBe('PUBLISHED')

    // Only the selected proof was published to the public record
    const publicItem = converted.publicItem as PublicTeacherSubsidyItem
    expect(publicItem.publicAttachments).toHaveLength(1)
    expect(publicItem.publicAttachments[0]?.originalFilename).toBe('Foto-Serah-Terima-Pengajar.png')
    expect(publicItem.publicAttachments[0]?.publicUrl).toMatch(/^\/media\/\d{2}\/\d{2}\//)
    expect(JSON.stringify(publicItem)).not.toContain('Kuitansi-Pribadi-Pengajar.pdf')

    // Public item remains strictly UU PDP masked
    expect(publicItem.maskedTeacherName).toBe('Ust. Z. A. M***')
    expect(JSON.stringify(publicItem)).not.toContain('Zainal Abidin Malik')
    expect(Object.prototype.hasOwnProperty.call(publicItem, 'monthlyAmountIdr')).toBe(false)

    // Public catalog reflects the published record & its chosen public proof
    const catalogHit = (await publicCatalogService.getPublicRecordDetail(
      converted.record.id,
    )) as PublicTeacherSubsidyItem
    expect(catalogHit.id).toBe(converted.record.id)
    expect(catalogHit.publicAttachments).toHaveLength(1)

    // Audit trail captures every single step in chronological order
    const statusesInAuditTrail = converted.submission.logs.map((l) => l.toStatus)
    expect(statusesInAuditTrail).toEqual([
      'DRAFT',
      'SUBMITTED',
      'UNDER_REVIEW',
      'REVISION_REQUESTED',
      'SUBMITTED',
      'UNDER_REVIEW',
      'APPROVED',
      'FUNDS_RELEASED',
      'PROOF_SUBMITTED',
      'FUNDS_RELEASED',
      'PROOF_SUBMITTED',
      'DISBURSED',
    ])

    // Double conversion is blocked with ConflictError
    await expect(
      submissionWorkflowService.convertApprovedToPublicRecord(draft.id, admin),
    ).rejects.toThrow(ConflictError)

    // Terminal state DISBURSED -> REJECTED throws InvalidTransitionError
    await expect(
      submissionWorkflowService.transitionStatus(admin, draft.id, 'REJECTED', 'Tidak boleh ditolak'),
    ).rejects.toThrow(InvalidTransitionError)
  })

  it('supports UNDER_REVIEW -> REJECTED with mandatory note and blocks further transitions', async () => {
    const { submissionWorkflowService } = container

    const sub = await submissionWorkflowService.createSubmission(applicant, {
      categoryCode: 'SARPRAS_ASSET',
      organizationName: 'Pesantren Al-Hikmah Bandung',
      title: 'Pengajuan Peralatan Multimedia Kelas',
      background:
        'Pengajuan perangkat proyektor dan layar presentasi untuk ruang kelas madrasah tsanawiyah.',
      location: 'Bandung Timur',
      region: 'Kota Bandung',
      requestedAmountIdr: 25000000,
      requestedQuantity: 3,
      targetBeneficiaries: 120,
      submitImmediately: true,
    })

    await submissionWorkflowService.transitionStatus(admin, sub.id, 'UNDER_REVIEW', 'Mulai review')

    await expect(
      submissionWorkflowService.transitionStatus(admin, sub.id, 'REJECTED', ''),
    ).rejects.toThrow(ValidationError)

    const rejected = await submissionWorkflowService.transitionStatus(
      admin,
      sub.id,
      'REJECTED',
      'Anggaran sarpras periode berjalan sudah terpenuhi.',
    )
    expect(rejected.status).toBe('REJECTED')

    await expect(
      submissionWorkflowService.transitionStatus(admin, sub.id, 'APPROVED', 'Coba buka lagi'),
    ).rejects.toThrow(InvalidTransitionError)
  })

  it('rejects illegal state jumps and enforces strict RBAC on transitions, proof upload, and conversion', async () => {
    const { submissionWorkflowService } = container

    const draft = await submissionWorkflowService.createSubmission(applicant, {
      categoryCode: 'QURBAN_ANIMAL',
      organizationName: 'Pesantren Al-Hikmah Bandung',
      title: 'Pengajuan Hewan Qurban Pesantren',
      background:
        'Permohonan hewan qurban untuk penyaluran daging qurban bersama santri dan warga sekitar pesantren.',
      location: 'Bandung Barat',
      region: 'Kab. Bandung Barat',
      requestedAmountIdr: 25000000,
      requestedQuantity: 2,
      targetBeneficiaries: 200,
      submitImmediately: false,
    })

    await expect(
      submissionWorkflowService.transitionStatus(admin, draft.id, 'APPROVED', 'Loncat langsung'),
    ).rejects.toThrow(InvalidTransitionError)

    await expect(
      submissionWorkflowService.convertApprovedToPublicRecord(draft.id, admin),
    ).rejects.toThrow(InvalidTransitionError)

    await expect(
      submissionWorkflowService.reviseSubmission(otherApplicant, draft.id, { title: 'Coba ubah milik orang lain' }),
    ).rejects.toThrow(ForbiddenError)

    await expect(
      submissionWorkflowService.submitDraft(otherApplicant, draft.id),
    ).rejects.toThrow(ForbiddenError)

    await submissionWorkflowService.submitDraft(applicant, draft.id)
    await expect(
      submissionWorkflowService.transitionStatus(applicant, draft.id, 'UNDER_REVIEW', 'Pemohon coba review'),
    ).rejects.toThrow(ForbiddenError)

    await submissionWorkflowService.transitionStatus(admin, draft.id, 'UNDER_REVIEW', 'Review admin')
    await submissionWorkflowService.transitionStatus(admin, draft.id, 'APPROVED', 'Disetujui admin')
    await submissionWorkflowService.releaseFundsWithProof(
      admin,
      draft.id,
      [{ buffer: SAMPLE_PNG_BUFFER, originalFilename: 'bukti-cair.png', mimeType: 'image/png' }],
      'Dana cair',
    )

    await submissionWorkflowService.submitHandoverProof(applicant, draft.id, [
      { buffer: SAMPLE_PNG_BUFFER, originalFilename: 'bukti.png', mimeType: 'image/png' },
    ])

    await expect(
      submissionWorkflowService.convertApprovedToPublicRecord(draft.id, applicant),
    ).rejects.toThrow(ForbiddenError)
  })

  it('supports Admin re-verification of fund-release proof on FUNDS_RELEASED, PROOF_SUBMITTED, and DISBURSED records', async () => {
    const { submissionWorkflowService } = container

    // Create and complete a submission through DISBURSED so we can verify re-verification on DISBURSED records
    const completedSub = await submissionWorkflowService.createSubmission(applicant, {
      categoryCode: 'SARPRAS_ASSET',
      organizationName: 'Pesantren Al-Hikmah Lampung',
      title: 'Pengajuan Lab Multimedia Metro',
      background: 'Pengadaan peralatan multimedia untuk kegiatan belajar mengajar santri di Kota Metro.',
      location: 'Metro Pusat, Kota Metro',
      region: 'Kota Metro',
      requestedAmountIdr: 15000000,
      requestedQuantity: 2,
      targetBeneficiaries: 80,
      submitImmediately: true,
    })
    await submissionWorkflowService.transitionStatus(admin, completedSub.id, 'UNDER_REVIEW', 'Review')
    await submissionWorkflowService.transitionStatus(admin, completedSub.id, 'APPROVED', 'Setuju')
    await submissionWorkflowService.releaseFundsWithProof(
      admin,
      completedSub.id,
      [{ buffer: SAMPLE_PNG_BUFFER, originalFilename: 'slip-awal.png', mimeType: 'image/png' }],
      'Dana dicairkan tahap awal.',
    )
    await submissionWorkflowService.submitHandoverProof(applicant, completedSub.id, [
      { buffer: SAMPLE_PNG_BUFFER, originalFilename: 'serah-terima.png', mimeType: 'image/png' },
    ])
    await submissionWorkflowService.convertApprovedToPublicRecord(completedSub.id, admin)

    const disbursedBefore = await submissionWorkflowService.getSubmissionForUser(admin, completedSub.id)
    expect(disbursedBefore.status).toBe('DISBURSED')
    expect(disbursedBefore.attachments.filter((a) => a.kind === 'FUND_RELEASE_PROOF')).toHaveLength(1)

    // Non-admin and empty files rejected
    await expect(
      submissionWorkflowService.reverifyFundReleaseProof(applicant, completedSub.id, [
        { buffer: SAMPLE_PNG_BUFFER, originalFilename: 'slip.png', mimeType: 'image/png' },
      ]),
    ).rejects.toThrow(ForbiddenError)
    await expect(
      submissionWorkflowService.reverifyFundReleaseProof(admin, completedSub.id, []),
    ).rejects.toThrow(ValidationError)

    // Admin re-verifies fund release proof on DISBURSED record
    const disbursedAfter = await submissionWorkflowService.reverifyFundReleaseProof(
      admin,
      completedSub.id,
      [
        {
          buffer: SAMPLE_PNG_BUFFER,
          originalFilename: 'Verifikasi-Ulang-Bukti-Cair-Lampung.png',
          mimeType: 'image/png',
        },
      ],
      'Melengkapi bukti pencairan dana untuk arsip audit.',
    )
    expect(disbursedAfter.status).toBe('DISBURSED')
    const proofs = disbursedAfter.attachments.filter((a) => a.kind === 'FUND_RELEASE_PROOF')
    expect(proofs).toHaveLength(2)
    expect(proofs.every((p) => p.visibility === 'PRIVATE')).toBe(true)
    expect(disbursedAfter.logs[disbursedAfter.logs.length - 1]?.fromStatus).toBe('DISBURSED')
    expect(disbursedAfter.logs[disbursedAfter.logs.length - 1]?.toStatus).toBe('DISBURSED')

    // Rejects re-verify on statuses that have not released funds (e.g., SUBMITTED / APPROVED)
    const freshSub = await submissionWorkflowService.createSubmission(applicant, {
      categoryCode: 'SARPRAS_ASSET',
      organizationName: 'Pesantren Al-Hikmah Bandung',
      title: 'Pengajuan Ruang Belajar Baru',
      background: 'Kebutuhan renovasi ruang kelas yang rusak untuk kegiatan belajar santri harian.',
      location: 'Bandung',
      region: 'Kota Bandung',
      requestedAmountIdr: 12000000,
      requestedQuantity: 1,
      targetBeneficiaries: 40,
      submitImmediately: true,
    })
    await expect(
      submissionWorkflowService.reverifyFundReleaseProof(admin, freshSub.id, [
        { buffer: SAMPLE_PNG_BUFFER, originalFilename: 'slip.png', mimeType: 'image/png' },
      ]),
    ).rejects.toThrow(ValidationError)
  })

  it('rejects MEAL_SCHEDULE submissions and keeps destination bank account private to applicant & admin', async () => {
    const { submissionWorkflowService, publicCatalogService } = container

    await expect(
      submissionWorkflowService.createSubmission(applicant, {
        categoryCode: 'MEAL_SCHEDULE',
        organizationName: 'Pesantren Al-Hikmah Lampung',
        title: 'Pengajuan Nasi Kotak Jumat',
        background: 'Permohonan nasi kotak rutin Jumat untuk santri dan warga sekitar masjid.',
        location: 'Way Halim, Bandar Lampung',
        region: 'Kota Bandar Lampung',
        requestedAmountIdr: 3000000,
        requestedQuantity: 100,
        targetBeneficiaries: 100,
        submitImmediately: true,
      }),
    ).rejects.toThrow(ValidationError)

    const sub = await submissionWorkflowService.createSubmission(applicant, {
      categoryCode: 'LAZIS_CONTRIBUTION',
      organizationName: 'LAZIS Al-Hikmah Lampung',
      title: 'Penyaluran Zakat Pendidikan Dhuafa',
      background: 'Penyaluran bantuan biaya sekolah untuk anak yatim dan keluarga prasejahtera di Way Halim.',
      location: 'Way Halim, Bandar Lampung',
      region: 'Kota Bandar Lampung',
      requestedAmountIdr: 15000000,
      requestedQuantity: 1,
      targetBeneficiaries: 30,
      categoryMetadata: {
        bankName: 'Bank Syariah Indonesia (BSI)',
        bankAccountNumber: '7123456789',
        bankAccountHolder: 'Yayasan Al-Hikmah Lampung',
      },
      submitImmediately: true,
    })

    const forAdmin = await submissionWorkflowService.getSubmissionForUser(admin, sub.id)
    expect(forAdmin.categoryMetadata?.bankName).toBe('Bank Syariah Indonesia (BSI)')
    expect(forAdmin.categoryMetadata?.bankAccountNumber).toBe('7123456789')
    expect(forAdmin.categoryMetadata?.bankAccountHolder).toBe('Yayasan Al-Hikmah Lampung')

    await submissionWorkflowService.transitionStatus(admin, sub.id, 'UNDER_REVIEW', 'Review')
    await submissionWorkflowService.transitionStatus(admin, sub.id, 'APPROVED', 'Setuju')
    await submissionWorkflowService.releaseFundsWithProof(
      admin,
      sub.id,
      [{ buffer: SAMPLE_PNG_BUFFER, originalFilename: 'slip.png', mimeType: 'image/png' }],
      'Dana dicairkan ke rekening yayasan.',
    )
    await submissionWorkflowService.submitHandoverProof(applicant, sub.id, [
      { buffer: SAMPLE_PNG_BUFFER, originalFilename: 'serah-terima.png', mimeType: 'image/png' },
    ])
    const converted = await submissionWorkflowService.convertApprovedToPublicRecord(sub.id, admin)
    const publicDetail = await publicCatalogService.getPublicRecordDetail(converted.record.id)
    expect(JSON.stringify(publicDetail)).not.toContain('7123456789')
  })
})

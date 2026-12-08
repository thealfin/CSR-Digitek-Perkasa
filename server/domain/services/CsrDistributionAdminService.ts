import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import type {
  AdminApplicantDto,
  AdminOverviewDto,
  CsrCategoryCode,
  CsrFullRecord,
  CsrMediaAttachmentDto,
  RecordPublishStatus,
  SessionUser,
} from '../../../shared/types/csr'
import type { CsrCategoryRegistry } from '../categories/CsrCategoryRegistry'
import {
  ForbiddenError,
  NotFoundError,
  ValidationError,
  type AdminReviewAndCatalogPort,
  type FileStoragePort,
  type StoredUserRecord,
  type UserAccountPort,
} from '../ports/CsrPorts'
import type { PublicCsrCatalogService } from './PublicCsrCatalogService'

const createRecordBaseSchema = z.object({
  categoryCode: z.enum([
    'TEACHER_SUBSIDY',
    'STUDENT_SCHOLARSHIP',
    'SARPRAS_ASSET',
    'MEAL_SCHEDULE',
    'QURBAN_ANIMAL',
    'LAZIS_CONTRIBUTION',
  ]),
  title: z.string().trim().min(4, 'Judul program minimal 4 karakter').max(180),
  description: z.string().trim().min(10, 'Deskripsi program minimal 10 karakter').max(3000),
  region: z.string().trim().min(2, 'Wilayah/kota wajib diisi').max(80),
  year: z.coerce.number().int().min(2020).max(2100),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).default('DRAFT'),
  totalBeneficiaries: z.coerce.number().int().min(0).default(1),
  coverImageUrl: z.string().trim().max(300).nullable().optional().default(null),
  detail: z.record(z.string(), z.unknown()),
})

const updateRecordBaseSchema = z.object({
  title: z.string().trim().min(4).max(180).optional(),
  description: z.string().trim().min(10).max(3000).optional(),
  region: z.string().trim().min(2).max(80).optional(),
  year: z.coerce.number().int().min(2020).max(2100).optional(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).optional(),
  totalBeneficiaries: z.coerce.number().int().min(0).optional(),
  coverImageUrl: z.string().trim().max(300).nullable().optional(),
  detail: z.record(z.string(), z.unknown()).optional(),
})

export type AdminCreateRecordInput = z.input<typeof createRecordBaseSchema>
export type AdminUpdateRecordInput = z.input<typeof updateRecordBaseSchema>

function toSessionUser(user: StoredUserRecord): SessionUser {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    role: user.role,
    applicantType: user.applicantType,
    organizationName: user.organizationName,
    isVerified: user.isVerified,
    isSuspended: user.isSuspended,
    createdAt: user.createdAt,
  }
}

/**
 * Single Responsibility Principle (SRP):
 * Handles Admin CRUD & publication toggles across all 5 CSR categories via CsrCategoryRegistry,
 * dashboard overview KPIs, and applicant moderation.
 */
export class CsrDistributionAdminService {
  constructor(
    private readonly adminPort: AdminReviewAndCatalogPort,
    private readonly userPort: UserAccountPort,
    private readonly registry: CsrCategoryRegistry,
    private readonly publicCatalogService: PublicCsrCatalogService,
    private readonly storage: FileStoragePort,
  ) {}

  private assertAdmin(actor: SessionUser): void {
    if (actor.role !== 'ADMIN') {
      throw new ForbiddenError('Akses ditolak. Fitur ini khusus Admin Tim CSR Digitek.')
    }
  }

  async getOverview(adminUser: SessionUser): Promise<AdminOverviewDto> {
    this.assertAdmin(adminUser)
    const [stats, metrics, allSubmissions] = await Promise.all([
      this.adminPort.getAdminStatsSummary(),
      this.publicCatalogService.getImpactMetrics(),
      this.adminPort.listAllSubmissions(),
    ])
    const recentSubmissions = allSubmissions.slice(0, 6)

    return {
      ...stats,
      metrics,
      recentSubmissions,
    }
  }

  async listRecords(
    adminUser: SessionUser,
    filter?: {
      category?: CsrCategoryCode
      status?: RecordPublishStatus
      year?: number
      q?: string
    },
  ): Promise<CsrFullRecord[]> {
    this.assertAdmin(adminUser)
    return await this.adminPort.listAllRecords(filter)
  }

  async getRecordById(adminUser: SessionUser, id: string): Promise<CsrFullRecord> {
    this.assertAdmin(adminUser)
    const record = await this.adminPort.getRecordById(id)
    if (!record) {
      throw new NotFoundError('Data penyaluran CSR tidak ditemukan.')
    }
    return record
  }

  async createRecord(
    adminUser: SessionUser,
    rawInput: AdminCreateRecordInput,
  ): Promise<CsrFullRecord> {
    this.assertAdmin(adminUser)

    const parsed = createRecordBaseSchema.safeParse(rawInput)
    if (!parsed.success) {
      throw new ValidationError(
        'Data program CSR tidak valid.',
        parsed.error.flatten().fieldErrors,
      )
    }

    const data = parsed.data
    const handler = this.registry.get(data.categoryCode)
    const validatedDetail = handler.validatePayload(data.detail)

    return await this.adminPort.createRecord({
      id: randomUUID(),
      categoryCode: data.categoryCode,
      title: data.title,
      description: data.description,
      region: data.region,
      year: data.year,
      status: data.status,
      totalBeneficiaries: data.totalBeneficiaries,
      coverImageUrl: data.coverImageUrl,
      publishedAt: data.status === 'PUBLISHED' ? new Date().toISOString() : null,
      createdBy: adminUser.id,
      detail: validatedDetail,
    })
  }

  async updateRecord(
    adminUser: SessionUser,
    id: string,
    rawInput: AdminUpdateRecordInput,
  ): Promise<CsrFullRecord> {
    this.assertAdmin(adminUser)

    const existing = await this.adminPort.getRecordById(id)
    if (!existing) {
      throw new NotFoundError('Data penyaluran CSR tidak ditemukan.')
    }

    const parsed = updateRecordBaseSchema.safeParse(rawInput)
    if (!parsed.success) {
      throw new ValidationError(
        'Data pembaruan program CSR tidak valid.',
        parsed.error.flatten().fieldErrors,
      )
    }

    const data = parsed.data
    let validatedDetail: Record<string, unknown> | undefined
    if (data.detail) {
      const handler = this.registry.get(existing.categoryCode)
      const mergedDetail = { ...existing.detail, ...data.detail }
      validatedDetail = handler.validatePayload(mergedDetail) as Record<string, unknown>
    }

    const nextStatus = data.status ?? existing.status
    const nextPublishedAt =
      nextStatus === 'PUBLISHED' && !existing.publishedAt
        ? new Date().toISOString()
        : existing.publishedAt

    return await this.adminPort.updateRecord(id, {
      title: data.title,
      description: data.description,
      region: data.region,
      year: data.year,
      status: data.status,
      totalBeneficiaries: data.totalBeneficiaries,
      coverImageUrl: data.coverImageUrl,
      publishedAt: nextPublishedAt,
      detail: validatedDetail as never,
    })
  }

  async updateRecordStatus(
    adminUser: SessionUser,
    id: string,
    status: RecordPublishStatus,
  ): Promise<CsrFullRecord> {
    this.assertAdmin(adminUser)
    if (!['DRAFT', 'PUBLISHED', 'ARCHIVED'].includes(status)) {
      throw new ValidationError(`Status publikasi tidak valid: ${status}`)
    }
    const existing = await this.adminPort.getRecordById(id)
    if (!existing) {
      throw new NotFoundError('Data penyaluran CSR tidak ditemukan.')
    }
    return await this.adminPort.updateRecordStatus(id, status)
  }

  async deleteRecord(adminUser: SessionUser, id: string): Promise<void> {
    this.assertAdmin(adminUser)
    const existing = await this.adminPort.getRecordById(id)
    if (!existing) {
      throw new NotFoundError('Data penyaluran CSR tidak ditemukan.')
    }
    const attachments = await this.adminPort.listAttachmentsByOwner('RECORD', id)
    await this.adminPort.deleteRecord(id)
    // Clean up orphaned objects from Cloudflare R2 / storage
    if (attachments.length > 0) {
      await Promise.allSettled(
        attachments.map((att) => this.storage.deleteFile(att.visibility, att.fileKey)),
      )
    }
  }

  private async cleanupPreviousRecordCoverPhotos(
    recordId: string,
    keepAttachmentId: string,
  ): Promise<void> {
    const existing = await this.adminPort.listAttachmentsByOwner('RECORD', recordId)
    const stale = existing.filter(
      (att) =>
        att.id !== keepAttachmentId &&
        att.kind === 'PUBLIC_DOC' &&
        att.mimeType.startsWith('image/'),
    )
    if (stale.length === 0) return
    await Promise.allSettled(
      stale.map(async (att) => {
        await this.adminPort.deleteAttachment(att.id)
        await this.storage.deleteFile(att.visibility, att.fileKey)
      }),
    )
  }

  async uploadPublicRecordPhoto(
    adminUser: SessionUser,
    recordId: string,
    file: { buffer: Buffer; originalFilename: string; mimeType: string },
    replaceExistingPhoto = false,
  ): Promise<CsrMediaAttachmentDto> {
    this.assertAdmin(adminUser)
    const existing = await this.adminPort.getRecordById(recordId)
    if (!existing) {
      throw new NotFoundError('Data penyaluran CSR tidak ditemukan.')
    }

    const saved = await this.storage.saveFile({
      buffer: file.buffer,
      originalFilename: file.originalFilename,
      mimeType: file.mimeType,
      visibility: 'PUBLIC',
      folder: `records/${recordId}`,
    })

    const attachment = await this.adminPort.addAttachment({
      id: randomUUID(),
      ownerType: 'RECORD',
      ownerId: recordId,
      kind: 'PUBLIC_DOC',
      visibility: 'PUBLIC',
      originalFilename: saved.originalFilename ?? file.originalFilename,
      fileKey: saved.fileKey,
      mimeType: saved.mimeType,
      sizeBytes: saved.sizeBytes,
      uploadedBy: adminUser.id,
    })

    if (replaceExistingPhoto) {
      await this.cleanupPreviousRecordCoverPhotos(recordId, attachment.id)
    }

    return {
      ...attachment,
      publicUrl: attachment.publicUrl ?? saved.publicUrl,
    }
  }

  async registerPreuploadedRecordPhoto(
    adminUser: SessionUser,
    recordId: string,
    uploadToken: string,
    replaceExistingPhoto = false,
  ): Promise<CsrMediaAttachmentDto> {
    this.assertAdmin(adminUser)
    const existing = await this.adminPort.getRecordById(recordId)
    if (!existing) {
      throw new NotFoundError('Data penyaluran CSR tidak ditemukan.')
    }

    const payload = this.storage.verifyUploadToken(uploadToken, adminUser.id)
    if (payload.ownerType !== 'RECORD' || payload.visibility !== 'PUBLIC') {
      throw new ValidationError('Token unggahan foto program tidak sesuai dengan tujuan publik.')
    }

    const verified = this.storage.verifyUploadedObject
      ? await this.storage.verifyUploadedObject(payload.visibility, payload.fileKey)
      : { sizeBytes: 1 }

    const attachment = await this.adminPort.addAttachment({
      id: randomUUID(),
      ownerType: 'RECORD',
      ownerId: recordId,
      kind: 'PUBLIC_DOC',
      visibility: 'PUBLIC',
      originalFilename: payload.originalFilename,
      fileKey: payload.fileKey,
      mimeType: payload.mimeType,
      sizeBytes: verified.sizeBytes,
      uploadedBy: adminUser.id,
    })

    if (replaceExistingPhoto) {
      await this.cleanupPreviousRecordCoverPhotos(recordId, attachment.id)
    }

    return attachment
  }

  async listApplicants(adminUser: SessionUser): Promise<AdminApplicantDto[]> {
    this.assertAdmin(adminUser)
    return await this.userPort.listApplicants()
  }

  async moderateApplicant(
    adminUser: SessionUser,
    userId: string,
    patch: { isVerified?: boolean; isSuspended?: boolean },
  ): Promise<SessionUser> {
    this.assertAdmin(adminUser)
    if (userId === adminUser.id && patch.isSuspended) {
      throw new ValidationError('Admin tidak dapat menangguhkan akunnya sendiri.')
    }

    const target = await this.userPort.findUserById(userId)
    if (!target) {
      throw new NotFoundError('Akun pengguna tidak ditemukan.')
    }

    const updated = await this.userPort.updateUserModeration(userId, patch)
    return toSessionUser(updated)
  }
}

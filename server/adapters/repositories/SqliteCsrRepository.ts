import { randomUUID } from 'node:crypto'
import { and, asc, count, desc, eq, inArray, like, or, sql, type SQL } from 'drizzle-orm'
import {
  csrLazisContributions,
  csrMealSchedules,
  csrMediaAttachments,
  csrQurbanAnimals,
  csrRecords,
  csrSarprasAssets,
  csrSubmissionLogs,
  csrSubmissions,
  csrTeacherSubsidies,
  users,
  type DrizzleDatabase,
} from '../../../database/index'
import type {
  AdminApplicantDto,
  AdminCategoryBreakdown,
  ApplicantType,
  AttachmentKind,
  AttachmentVisibility,
  CsrCategoryCode,
  CsrCategoryDetailMap,
  CsrFullRecord,
  CsrMediaAttachmentDto,
  CsrSubmissionDto,
  CsrSubmissionLogDto,
  LazisContributionDetail,
  MealScheduleDetail,
  PublicCatalogFilter,
  QurbanAnimalDetail,
  RecordPublishStatus,
  SarprasAssetDetail,
  SubmissionStatus,
  TeacherSubsidyDetail,
  UserRole,
} from '../../../shared/types/csr'
import { CSR_CATEGORY_CODES } from '../../../shared/types/csr'
import { buildMediaSlugPath } from '../../../shared/utils/mediaSlug'
import {
  NotFoundError,
  type AdminReviewAndCatalogPort,
  type AdminStatsSummary,
  type ApplicantSubmissionPort,
  type AtomicConvertSubmissionInput,
  type CreateAttachmentRecordInput,
  type CreateCsrRecordInput,
  type CreateSubmissionRecordInput,
  type CreateUserInput,
  type PublicCsrReaderPort,
  type StoredUserRecord,
  type TransitionRecordInput,
  type UpdateCsrRecordInput,
  type UpdateSubmissionRecordInput,
  type UpdateUserProfileInput,
  type UserAccountPort,
} from '../../domain/ports/CsrPorts'

type UserRow = typeof users.$inferSelect
type CsrRecordRow = typeof csrRecords.$inferSelect
type AttachmentRow = typeof csrMediaAttachments.$inferSelect

interface SubmissionJoinRow {
  submission: typeof csrSubmissions.$inferSelect
  applicantName: string
  applicantEmail: string
  applicantPhone: string
  applicantType: ApplicantType | null
}

function mapUserRow(row: UserRow): StoredUserRecord {
  return {
    id: row.id,
    fullName: row.fullName,
    email: row.email,
    phone: row.phone,
    passwordHash: row.passwordHash,
    role: row.role as UserRole,
    applicantType: (row.applicantType as ApplicantType | null) ?? null,
    organizationName: row.organizationName,
    isVerified: Boolean(row.isVerified),
    isSuspended: Boolean(row.isSuspended),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

function mapAttachmentRow(row: AttachmentRow): CsrMediaAttachmentDto {
  return {
    id: row.id,
    ownerType: row.ownerType as 'RECORD' | 'SUBMISSION',
    ownerId: row.ownerId,
    kind: row.kind as AttachmentKind,
    visibility: row.visibility as AttachmentVisibility,
    originalFilename: row.originalFilename,
    fileKey: row.fileKey,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    uploadedBy: row.uploadedBy,
    createdAt: row.createdAt,
    publicUrl: row.visibility === 'PUBLIC' ? buildMediaSlugPath(row.id, row.createdAt) : null,
  }
}

export class SqliteCsrRepository
  implements
    PublicCsrReaderPort,
    ApplicantSubmissionPort,
    AdminReviewAndCatalogPort,
    UserAccountPort
{
  constructor(private readonly db: DrizzleDatabase) {}

  // ============================================================================
  // Detail Extension Helpers
  // ============================================================================

  private async insertDetailRow<C extends CsrCategoryCode>(
    executor: DrizzleDatabase,
    categoryCode: C,
    recordId: string,
    detail: Omit<CsrCategoryDetailMap[C], 'recordId'>,
  ): Promise<void> {
    switch (categoryCode) {
      case 'TEACHER_SUBSIDY': {
        const d = detail as Omit<TeacherSubsidyDetail, 'recordId'>
        await executor
          .insert(csrTeacherSubsidies)
          .values({
            recordId,
            honorific: d.honorific,
            teacherFullName: d.teacherFullName,
            institutionName: d.institutionName,
            teachingField: d.teachingField,
            subsidyPeriod: d.subsidyPeriod,
            subsidyStatus: d.subsidyStatus,
            subsidyScheme: d.subsidyScheme,
            monthlyAmountIdr: d.monthlyAmountIdr,
          })
          .run()
        return
      }
      case 'SARPRAS_ASSET': {
        const d = detail as Omit<SarprasAssetDetail, 'recordId'>
        await executor
          .insert(csrSarprasAssets)
          .values({
            recordId,
            itemName: d.itemName,
            unitCount: d.unitCount,
            assetCategory: d.assetCategory,
            recipientInstitution: d.recipientInstitution,
            handoverDate: d.handoverDate,
            conditionStatus: d.conditionStatus,
            documentationUrl: d.documentationUrl,
          })
          .run()
        return
      }
      case 'MEAL_SCHEDULE': {
        const d = detail as Omit<MealScheduleDetail, 'recordId'>
        await executor
          .insert(csrMealSchedules)
          .values({
            recordId,
            batchName: d.batchName,
            scheduledDate: d.scheduledDate,
            scheduledTime: d.scheduledTime,
            distributionPoint: d.distributionPoint,
            targetAudience: d.targetAudience,
            plannedPortions: d.plannedPortions,
            realizedPortions: d.realizedPortions,
            scheduleStatus: d.scheduleStatus,
            documentationUrl: d.documentationUrl,
          })
          .run()
        return
      }
      case 'QURBAN_ANIMAL': {
        const d = detail as Omit<QurbanAnimalDetail, 'recordId'>
        await executor
          .insert(csrQurbanAnimals)
          .values({
            recordId,
            hijriYear: d.hijriYear,
            animalType: d.animalType,
            animalCount: d.animalCount,
            weightClass: d.weightClass,
            distributionLocation: d.distributionLocation,
            estimatedPackages: d.estimatedPackages,
            documentationUrl: d.documentationUrl,
          })
          .run()
        return
      }
      case 'LAZIS_CONTRIBUTION': {
        const d = detail as Omit<LazisContributionDetail, 'recordId'>
        await executor
          .insert(csrLazisContributions)
          .values({
            recordId,
            lazisName: d.lazisName,
            programType: d.programType,
            amountIdr: d.amountIdr,
            disbursedAt: d.disbursedAt,
            receiptReference: d.receiptReference,
            isVerified: d.isVerified ? 1 : 0,
          })
          .run()
        return
      }
    }
  }

  private async replaceDetailRow<C extends CsrCategoryCode>(
    executor: DrizzleDatabase,
    categoryCode: C,
    recordId: string,
    detail: Omit<CsrCategoryDetailMap[C], 'recordId'>,
  ): Promise<void> {
    switch (categoryCode) {
      case 'TEACHER_SUBSIDY':
        await executor
          .delete(csrTeacherSubsidies)
          .where(eq(csrTeacherSubsidies.recordId, recordId))
          .run()
        break
      case 'SARPRAS_ASSET':
        await executor
          .delete(csrSarprasAssets)
          .where(eq(csrSarprasAssets.recordId, recordId))
          .run()
        break
      case 'MEAL_SCHEDULE':
        await executor
          .delete(csrMealSchedules)
          .where(eq(csrMealSchedules.recordId, recordId))
          .run()
        break
      case 'QURBAN_ANIMAL':
        await executor
          .delete(csrQurbanAnimals)
          .where(eq(csrQurbanAnimals.recordId, recordId))
          .run()
        break
      case 'LAZIS_CONTRIBUTION':
        await executor
          .delete(csrLazisContributions)
          .where(eq(csrLazisContributions.recordId, recordId))
          .run()
        break
    }

    await this.insertDetailRow(executor, categoryCode, recordId, detail)
  }

  private async loadDetailForRecord<C extends CsrCategoryCode>(
    categoryCode: C,
    recordId: string,
  ): Promise<CsrCategoryDetailMap[C] | null> {
    switch (categoryCode) {
      case 'TEACHER_SUBSIDY': {
        const row = await this.db
          .select()
          .from(csrTeacherSubsidies)
          .where(eq(csrTeacherSubsidies.recordId, recordId))
          .get()
        if (!row) return null
        return {
          recordId: row.recordId,
          honorific: row.honorific,
          teacherFullName: row.teacherFullName,
          institutionName: row.institutionName,
          teachingField: row.teachingField,
          subsidyPeriod: row.subsidyPeriod,
          subsidyStatus: row.subsidyStatus as TeacherSubsidyDetail['subsidyStatus'],
          subsidyScheme: row.subsidyScheme,
          monthlyAmountIdr: row.monthlyAmountIdr,
        } as CsrCategoryDetailMap[C]
      }
      case 'SARPRAS_ASSET': {
        const row = await this.db
          .select()
          .from(csrSarprasAssets)
          .where(eq(csrSarprasAssets.recordId, recordId))
          .get()
        if (!row) return null
        return {
          recordId: row.recordId,
          itemName: row.itemName,
          unitCount: row.unitCount,
          assetCategory: row.assetCategory,
          recipientInstitution: row.recipientInstitution,
          handoverDate: row.handoverDate,
          conditionStatus: row.conditionStatus as SarprasAssetDetail['conditionStatus'],
          documentationUrl: row.documentationUrl ?? null,
        } as CsrCategoryDetailMap[C]
      }
      case 'MEAL_SCHEDULE': {
        const row = await this.db
          .select()
          .from(csrMealSchedules)
          .where(eq(csrMealSchedules.recordId, recordId))
          .get()
        if (!row) return null
        return {
          recordId: row.recordId,
          batchName: row.batchName,
          scheduledDate: row.scheduledDate,
          scheduledTime: row.scheduledTime,
          distributionPoint: row.distributionPoint,
          targetAudience: row.targetAudience,
          plannedPortions: row.plannedPortions,
          realizedPortions: row.realizedPortions,
          scheduleStatus: row.scheduleStatus as MealScheduleDetail['scheduleStatus'],
          documentationUrl: row.documentationUrl ?? null,
        } as CsrCategoryDetailMap[C]
      }
      case 'QURBAN_ANIMAL': {
        const row = await this.db
          .select()
          .from(csrQurbanAnimals)
          .where(eq(csrQurbanAnimals.recordId, recordId))
          .get()
        if (!row) return null
        return {
          recordId: row.recordId,
          hijriYear: row.hijriYear,
          animalType: row.animalType as QurbanAnimalDetail['animalType'],
          animalCount: row.animalCount,
          weightClass: row.weightClass,
          distributionLocation: row.distributionLocation,
          estimatedPackages: row.estimatedPackages,
          documentationUrl: row.documentationUrl ?? null,
        } as CsrCategoryDetailMap[C]
      }
      case 'LAZIS_CONTRIBUTION': {
        const row = await this.db
          .select()
          .from(csrLazisContributions)
          .where(eq(csrLazisContributions.recordId, recordId))
          .get()
        if (!row) return null
        return {
          recordId: row.recordId,
          lazisName: row.lazisName,
          programType: row.programType,
          amountIdr: row.amountIdr,
          disbursedAt: row.disbursedAt,
          receiptReference: row.receiptReference,
          isVerified: Boolean(row.isVerified),
        } as CsrCategoryDetailMap[C]
      }
    }
  }

  private async hydrateRecord(row: CsrRecordRow): Promise<CsrFullRecord | null> {
    const categoryCode = row.categoryCode as CsrCategoryCode
    const [detail, attachments] = await Promise.all([
      this.loadDetailForRecord(categoryCode, row.id),
      this.listAttachmentsByOwner('RECORD', row.id),
    ])
    if (!detail) return null
    return {
      id: row.id,
      categoryCode,
      title: row.title,
      description: row.description,
      region: row.region,
      year: row.year,
      status: row.status as RecordPublishStatus,
      totalBeneficiaries: row.totalBeneficiaries,
      coverImageUrl: row.coverImageUrl,
      publishedAt: row.publishedAt,
      createdBy: row.createdBy,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      detail,
      attachments,
    } as CsrFullRecord
  }

  private async hydrateSubmission(row: SubmissionJoinRow): Promise<CsrSubmissionDto> {
    const s = row.submission
    const [attachments, logRows] = await Promise.all([
      this.listAttachmentsByOwner('SUBMISSION', s.id),
      this.db
        .select({
          id: csrSubmissionLogs.id,
          submissionId: csrSubmissionLogs.submissionId,
          actorUserId: csrSubmissionLogs.actorUserId,
          actorName: users.fullName,
          actorRole: users.role,
          fromStatus: csrSubmissionLogs.fromStatus,
          toStatus: csrSubmissionLogs.toStatus,
          note: csrSubmissionLogs.note,
          createdAt: csrSubmissionLogs.createdAt,
        })
        .from(csrSubmissionLogs)
        .innerJoin(users, eq(users.id, csrSubmissionLogs.actorUserId))
        .where(eq(csrSubmissionLogs.submissionId, s.id))
        .orderBy(asc(csrSubmissionLogs.createdAt), sql`csr_submission_logs.rowid ASC`)
        .all(),
    ])

    let parsedMeta: Record<string, unknown> = {}
    try {
      parsedMeta = JSON.parse(s.categoryMetadataJson || '{}') as Record<string, unknown>
    } catch {
      parsedMeta = {}
    }

    const logs: CsrSubmissionLogDto[] = logRows.map((l) => ({
      id: l.id,
      submissionId: l.submissionId,
      actorUserId: l.actorUserId,
      actorName: l.actorName,
      actorRole: l.actorRole as UserRole,
      fromStatus: (l.fromStatus as SubmissionStatus | null) ?? null,
      toStatus: l.toStatus as SubmissionStatus,
      note: l.note,
      createdAt: l.createdAt,
    }))

    return {
      id: s.id,
      submissionCode: s.submissionCode,
      applicantUserId: s.applicantUserId,
      applicantName: row.applicantName,
      applicantEmail: row.applicantEmail,
      applicantPhone: row.applicantPhone,
      applicantType: row.applicantType ?? 'PERORANGAN',
      organizationName: s.organizationName,
      categoryCode: s.categoryCode as CsrCategoryCode,
      title: s.title,
      background: s.background,
      location: s.location,
      region: s.region,
      requestedAmountIdr: s.requestedAmountIdr,
      requestedQuantity: s.requestedQuantity,
      targetBeneficiaries: s.targetBeneficiaries,
      categoryMetadata: parsedMeta,
      status: s.status as SubmissionStatus,
      adminNote: s.adminNote,
      convertedRecordId: s.convertedRecordId,
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
      attachments,
      logs,
    }
  }

  // ============================================================================
  // PublicCsrReaderPort
  // ============================================================================

  async listPublishedRecords(
    filter?: Pick<PublicCatalogFilter, 'category' | 'year' | 'region'>,
  ): Promise<CsrFullRecord[]> {
    const conditions: SQL[] = [eq(csrRecords.status, 'PUBLISHED')]

    if (filter?.category) {
      conditions.push(eq(csrRecords.categoryCode, filter.category))
    }
    if (filter?.year) {
      conditions.push(eq(csrRecords.year, Number(filter.year)))
    }
    if (filter?.region && filter.region.trim() !== '') {
      conditions.push(sql`LOWER(${csrRecords.region}) = LOWER(${filter.region.trim()})`)
    }

    const rows = await this.db
      .select()
      .from(csrRecords)
      .where(and(...conditions))
      .orderBy(
        sql`COALESCE(${csrRecords.publishedAt}, ${csrRecords.createdAt}) DESC`,
        desc(csrRecords.createdAt),
      )
      .all()

    const hydrated = await Promise.all(rows.map((row) => this.hydrateRecord(row)))
    return hydrated.filter((item): item is CsrFullRecord => item !== null)
  }

  async getPublishedRecordById(id: string): Promise<CsrFullRecord | null> {
    const row = await this.db
      .select()
      .from(csrRecords)
      .where(and(eq(csrRecords.id, id), eq(csrRecords.status, 'PUBLISHED')))
      .get()
    if (!row) return null
    return await this.hydrateRecord(row)
  }

  async listAllPublishedRecordsForMetrics(): Promise<CsrFullRecord[]> {
    return await this.listPublishedRecords()
  }

  async getPublicCatalogFacets(): Promise<{ years: number[]; regions: string[] }> {
    const [yearRows, regionRows] = await Promise.all([
      this.db
        .selectDistinct({ year: csrRecords.year })
        .from(csrRecords)
        .where(eq(csrRecords.status, 'PUBLISHED'))
        .orderBy(desc(csrRecords.year))
        .all(),
      this.db
        .selectDistinct({ region: csrRecords.region })
        .from(csrRecords)
        .where(eq(csrRecords.status, 'PUBLISHED'))
        .orderBy(asc(csrRecords.region))
        .all(),
    ])

    return {
      years: yearRows.map((r) => r.year),
      regions: regionRows.map((r) => r.region),
    }
  }

  // ============================================================================
  // ApplicantSubmissionPort & Admin Submission Methods
  // ============================================================================

  async getNextSubmissionSequence(year: number): Promise<number> {
    const row = await this.db
      .select({ cnt: count() })
      .from(csrSubmissions)
      .where(like(csrSubmissions.submissionCode, `CSR-${year}-%`))
      .get()
    return (row?.cnt ?? 0) + 1
  }

  async createSubmission(input: CreateSubmissionRecordInput): Promise<CsrSubmissionDto> {
    const now = new Date().toISOString()
    await this.db.transaction(async (tx) => {
      await tx
        .insert(csrSubmissions)
        .values({
          id: input.id,
          submissionCode: input.submissionCode,
          applicantUserId: input.applicantUserId,
          organizationName: input.organizationName,
          categoryCode: input.categoryCode,
          title: input.title,
          background: input.background,
          location: input.location,
          region: input.region,
          requestedAmountIdr: input.requestedAmountIdr,
          requestedQuantity: input.requestedQuantity,
          targetBeneficiaries: input.targetBeneficiaries,
          categoryMetadataJson: JSON.stringify(input.categoryMetadata ?? {}),
          status: input.status,
          adminNote: null,
          convertedRecordId: null,
          createdAt: now,
          updatedAt: now,
        })
        .run()

      await tx
        .insert(csrSubmissionLogs)
        .values({
          id: randomUUID(),
          submissionId: input.id,
          actorUserId: input.applicantUserId,
          fromStatus: null,
          toStatus: input.status,
          note: input.initialNote ?? null,
          createdAt: now,
        })
        .run()
    })

    const created = await this.getSubmissionById(input.id)
    if (!created) {
      throw new NotFoundError('Gagal membaca pengajuan setelah penyimpanan.')
    }
    return created
  }

  async updateSubmission(id: string, input: UpdateSubmissionRecordInput): Promise<CsrSubmissionDto> {
    const existing = await this.getSubmissionById(id)
    if (!existing) {
      throw new NotFoundError('Pengajuan CSR tidak ditemukan.')
    }

    const now = new Date().toISOString()
    const nextMeta =
      input.categoryMetadata !== undefined
        ? { ...existing.categoryMetadata, ...input.categoryMetadata }
        : existing.categoryMetadata

    await this.db
      .update(csrSubmissions)
      .set({
        organizationName: input.organizationName ?? existing.organizationName,
        title: input.title ?? existing.title,
        background: input.background ?? existing.background,
        location: input.location ?? existing.location,
        region: input.region ?? existing.region,
        requestedAmountIdr: input.requestedAmountIdr ?? existing.requestedAmountIdr,
        requestedQuantity: input.requestedQuantity ?? existing.requestedQuantity,
        targetBeneficiaries: input.targetBeneficiaries ?? existing.targetBeneficiaries,
        categoryMetadataJson: JSON.stringify(nextMeta),
        updatedAt: now,
      })
      .where(eq(csrSubmissions.id, id))
      .run()

    const updated = await this.getSubmissionById(id)
    if (!updated) throw new NotFoundError('Pengajuan CSR tidak ditemukan.')
    return updated
  }

  async getSubmissionById(id: string): Promise<CsrSubmissionDto | null> {
    const row = await this.db
      .select({
        submission: csrSubmissions,
        applicantName: users.fullName,
        applicantEmail: users.email,
        applicantPhone: users.phone,
        applicantType: users.applicantType,
      })
      .from(csrSubmissions)
      .innerJoin(users, eq(users.id, csrSubmissions.applicantUserId))
      .where(eq(csrSubmissions.id, id))
      .get()
    if (!row) return null
    return await this.hydrateSubmission(row as SubmissionJoinRow)
  }

  async listSubmissionsByApplicant(
    applicantUserId: string,
    filter?: { status?: SubmissionStatus; category?: CsrCategoryCode },
  ): Promise<CsrSubmissionDto[]> {
    const conditions: SQL[] = [eq(csrSubmissions.applicantUserId, applicantUserId)]

    if (filter?.status) {
      conditions.push(eq(csrSubmissions.status, filter.status))
    }
    if (filter?.category) {
      conditions.push(eq(csrSubmissions.categoryCode, filter.category))
    }

    const rows = await this.db
      .select({
        submission: csrSubmissions,
        applicantName: users.fullName,
        applicantEmail: users.email,
        applicantPhone: users.phone,
        applicantType: users.applicantType,
      })
      .from(csrSubmissions)
      .innerJoin(users, eq(users.id, csrSubmissions.applicantUserId))
      .where(and(...conditions))
      .orderBy(desc(csrSubmissions.updatedAt), desc(csrSubmissions.createdAt))
      .all()

    return await Promise.all(rows.map((row) => this.hydrateSubmission(row as SubmissionJoinRow)))
  }

  async listAllSubmissions(filter?: {
    status?: SubmissionStatus
    category?: CsrCategoryCode
    q?: string
  }): Promise<CsrSubmissionDto[]> {
    const conditions: SQL[] = []

    if (filter?.status) {
      conditions.push(eq(csrSubmissions.status, filter.status))
    }
    if (filter?.category) {
      conditions.push(eq(csrSubmissions.categoryCode, filter.category))
    }
    if (filter?.q && filter.q.trim() !== '') {
      const pattern = `%${filter.q.trim().toLowerCase()}%`
      const searchCond = or(
        sql`LOWER(${csrSubmissions.title}) LIKE ${pattern}`,
        sql`LOWER(${csrSubmissions.submissionCode}) LIKE ${pattern}`,
        sql`LOWER(${csrSubmissions.organizationName}) LIKE ${pattern}`,
        sql`LOWER(${csrSubmissions.region}) LIKE ${pattern}`,
        sql`LOWER(${users.fullName}) LIKE ${pattern}`,
      )
      if (searchCond) conditions.push(searchCond)
    }

    const baseQuery = this.db
      .select({
        submission: csrSubmissions,
        applicantName: users.fullName,
        applicantEmail: users.email,
        applicantPhone: users.phone,
        applicantType: users.applicantType,
      })
      .from(csrSubmissions)
      .innerJoin(users, eq(users.id, csrSubmissions.applicantUserId))

    const rows =
      conditions.length > 0
        ? await baseQuery
            .where(and(...conditions))
            .orderBy(desc(csrSubmissions.updatedAt), desc(csrSubmissions.createdAt))
            .all()
        : await baseQuery
            .orderBy(desc(csrSubmissions.updatedAt), desc(csrSubmissions.createdAt))
            .all()

    return await Promise.all(rows.map((row) => this.hydrateSubmission(row as SubmissionJoinRow)))
  }

  async transitionSubmissionStatus(input: TransitionRecordInput): Promise<CsrSubmissionDto> {
    const now = new Date().toISOString()
    await this.db.transaction(async (tx) => {
      const isSameStatusLog = input.fromStatus === input.toStatus
      const nextAdminNote = isSameStatusLog
        ? undefined
        : input.toStatus === 'REVISION_REQUESTED' ||
            input.toStatus === 'REJECTED' ||
            input.toStatus === 'APPROVED' ||
            input.toStatus === 'FUNDS_RELEASED' ||
            input.toStatus === 'UNDER_REVIEW' ||
            input.toStatus === 'DISBURSED'
          ? (input.note ?? null)
          : input.toStatus === 'PROOF_SUBMITTED'
            ? null
            : undefined

      if (nextAdminNote !== undefined) {
        await tx
          .update(csrSubmissions)
          .set({ status: input.toStatus, adminNote: nextAdminNote, updatedAt: now })
          .where(eq(csrSubmissions.id, input.submissionId))
          .run()
      } else {
        await tx
          .update(csrSubmissions)
          .set({ status: input.toStatus, updatedAt: now })
          .where(eq(csrSubmissions.id, input.submissionId))
          .run()
      }

      await tx
        .insert(csrSubmissionLogs)
        .values({
          id: input.logId,
          submissionId: input.submissionId,
          actorUserId: input.actorUserId,
          fromStatus: input.fromStatus,
          toStatus: input.toStatus,
          note: input.note ?? null,
          createdAt: now,
        })
        .run()
    })

    const updated = await this.getSubmissionById(input.submissionId)
    if (!updated) throw new NotFoundError('Pengajuan CSR tidak ditemukan.')
    return updated
  }

  // ============================================================================
  // AdminReviewAndCatalogPort — Records & Atomic Conversion
  // ============================================================================

  async listAllRecords(filter?: {
    category?: CsrCategoryCode
    status?: RecordPublishStatus
    year?: number
    q?: string
  }): Promise<CsrFullRecord[]> {
    const conditions: SQL[] = []

    if (filter?.category) {
      conditions.push(eq(csrRecords.categoryCode, filter.category))
    }
    if (filter?.status) {
      conditions.push(eq(csrRecords.status, filter.status))
    }
    if (filter?.year) {
      conditions.push(eq(csrRecords.year, Number(filter.year)))
    }
    if (filter?.q && filter.q.trim() !== '') {
      const pattern = `%${filter.q.trim().toLowerCase()}%`
      const searchCond = or(
        sql`LOWER(${csrRecords.title}) LIKE ${pattern}`,
        sql`LOWER(${csrRecords.description}) LIKE ${pattern}`,
        sql`LOWER(${csrRecords.region}) LIKE ${pattern}`,
      )
      if (searchCond) conditions.push(searchCond)
    }

    const baseQuery = this.db.select().from(csrRecords)
    const rows =
      conditions.length > 0
        ? await baseQuery
            .where(and(...conditions))
            .orderBy(desc(csrRecords.updatedAt), desc(csrRecords.createdAt))
            .all()
        : await baseQuery.orderBy(desc(csrRecords.updatedAt), desc(csrRecords.createdAt)).all()

    const hydrated = await Promise.all(rows.map((row) => this.hydrateRecord(row)))
    return hydrated.filter((item): item is CsrFullRecord => item !== null)
  }

  async getRecordById(id: string): Promise<CsrFullRecord | null> {
    const row = await this.db.select().from(csrRecords).where(eq(csrRecords.id, id)).get()
    if (!row) return null
    return await this.hydrateRecord(row)
  }

  async createRecord<C extends CsrCategoryCode>(
    input: CreateCsrRecordInput<C>,
  ): Promise<CsrFullRecord<C>> {
    const now = new Date().toISOString()
    await this.db.transaction(async (tx) => {
      await tx
        .insert(csrRecords)
        .values({
          id: input.id,
          categoryCode: input.categoryCode,
          title: input.title,
          description: input.description,
          region: input.region,
          year: input.year,
          status: input.status,
          totalBeneficiaries: input.totalBeneficiaries,
          coverImageUrl: input.coverImageUrl,
          publishedAt: input.publishedAt,
          createdBy: input.createdBy,
          createdAt: now,
          updatedAt: now,
        })
        .run()

      await this.insertDetailRow(
        tx as unknown as DrizzleDatabase,
        input.categoryCode,
        input.id,
        input.detail,
      )
    })

    const created = await this.getRecordById(input.id)
    if (!created) throw new NotFoundError('Gagal memuat data penyaluran CSR yang baru dibuat.')
    return created as CsrFullRecord<C>
  }

  async updateRecord<C extends CsrCategoryCode>(
    id: string,
    input: UpdateCsrRecordInput<C>,
  ): Promise<CsrFullRecord<C>> {
    const existing = await this.getRecordById(id)
    if (!existing) throw new NotFoundError('Data penyaluran CSR tidak ditemukan.')

    const now = new Date().toISOString()
    await this.db.transaction(async (tx) => {
      await tx
        .update(csrRecords)
        .set({
          title: input.title ?? existing.title,
          description: input.description ?? existing.description,
          region: input.region ?? existing.region,
          year: input.year ?? existing.year,
          status: input.status ?? existing.status,
          totalBeneficiaries: input.totalBeneficiaries ?? existing.totalBeneficiaries,
          coverImageUrl:
            input.coverImageUrl !== undefined ? input.coverImageUrl : existing.coverImageUrl,
          publishedAt: input.publishedAt !== undefined ? input.publishedAt : existing.publishedAt,
          updatedAt: now,
        })
        .where(eq(csrRecords.id, id))
        .run()

      if (input.detail) {
        await this.replaceDetailRow(
          tx as unknown as DrizzleDatabase,
          existing.categoryCode as C,
          id,
          input.detail,
        )
      }
    })

    const updated = await this.getRecordById(id)
    if (!updated) throw new NotFoundError('Data penyaluran CSR tidak ditemukan.')
    return updated as CsrFullRecord<C>
  }

  async updateRecordStatus(id: string, status: RecordPublishStatus): Promise<CsrFullRecord> {
    const existing = await this.getRecordById(id)
    if (!existing) throw new NotFoundError('Data penyaluran CSR tidak ditemukan.')

    const now = new Date().toISOString()
    const publishedAt = status === 'PUBLISHED' ? (existing.publishedAt ?? now) : existing.publishedAt
    await this.db
      .update(csrRecords)
      .set({ status, publishedAt, updatedAt: now })
      .where(eq(csrRecords.id, id))
      .run()

    const updated = await this.getRecordById(id)
    if (!updated) throw new NotFoundError('Data penyaluran CSR tidak ditemukan.')
    return updated
  }

  async deleteRecord(id: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx
        .delete(csrMediaAttachments)
        .where(
          and(eq(csrMediaAttachments.ownerType, 'RECORD'), eq(csrMediaAttachments.ownerId, id)),
        )
        .run()
      await tx.delete(csrRecords).where(eq(csrRecords.id, id)).run()
    })
  }

  async convertSubmissionToRecordAtomic<C extends CsrCategoryCode>(
    input: AtomicConvertSubmissionInput<C>,
  ): Promise<{ record: CsrFullRecord<C>; submission: CsrSubmissionDto }> {
    const now = new Date().toISOString()
    await this.db.transaction(async (tx) => {
      const rec = input.recordInput
      await tx
        .insert(csrRecords)
        .values({
          id: rec.id,
          categoryCode: rec.categoryCode,
          title: rec.title,
          description: rec.description,
          region: rec.region,
          year: rec.year,
          status: rec.status,
          totalBeneficiaries: rec.totalBeneficiaries,
          coverImageUrl: rec.coverImageUrl,
          publishedAt: rec.publishedAt ?? now,
          createdBy: rec.createdBy,
          createdAt: now,
          updatedAt: now,
        })
        .run()

      await this.insertDetailRow(
        tx as unknown as DrizzleDatabase,
        rec.categoryCode,
        rec.id,
        rec.detail,
      )

      await tx
        .update(csrSubmissions)
        .set({
          status: 'DISBURSED',
          convertedRecordId: rec.id,
          adminNote: input.note ?? null,
          updatedAt: now,
        })
        .where(eq(csrSubmissions.id, input.submissionId))
        .run()

      await tx
        .insert(csrSubmissionLogs)
        .values({
          id: input.logId,
          submissionId: input.submissionId,
          actorUserId: input.actorUserId,
          fromStatus: 'PROOF_SUBMITTED',
          toStatus: 'DISBURSED',
          note: input.note ?? null,
          createdAt: now,
        })
        .run()
    })

    const [record, submission] = await Promise.all([
      this.getRecordById(input.recordInput.id),
      this.getSubmissionById(input.submissionId),
    ])
    if (!record || !submission) {
      throw new NotFoundError('Gagal menyelesaikan konversi pengajuan menjadi data publik.')
    }
    return {
      record: record as CsrFullRecord<C>,
      submission,
    }
  }

  async getAdminStatsSummary(): Promise<AdminStatsSummary> {
    const monthPrefix = new Date().toISOString().slice(0, 7)

    const [
      submissionsThisMonthRow,
      pendingReviewRow,
      approvedAwaitingRow,
      totalSubmissionsRow,
      publishedRecordsRow,
      draftRecordsRow,
      activeApplicantsRow,
      breakdownRows,
    ] = await Promise.all([
      this.db
        .select({ cnt: count() })
        .from(csrSubmissions)
        .where(like(csrSubmissions.createdAt, `${monthPrefix}%`))
        .get(),
      this.db
        .select({ cnt: count() })
        .from(csrSubmissions)
        .where(inArray(csrSubmissions.status, ['SUBMITTED', 'UNDER_REVIEW', 'PROOF_SUBMITTED']))
        .get(),
      this.db
        .select({ cnt: count() })
        .from(csrSubmissions)
        .where(inArray(csrSubmissions.status, ['APPROVED', 'FUNDS_RELEASED', 'PROOF_SUBMITTED']))
        .get(),
      this.db.select({ cnt: count() }).from(csrSubmissions).get(),
      this.db
        .select({ cnt: count() })
        .from(csrRecords)
        .where(eq(csrRecords.status, 'PUBLISHED'))
        .get(),
      this.db
        .select({ cnt: count() })
        .from(csrRecords)
        .where(eq(csrRecords.status, 'DRAFT'))
        .get(),
      this.db
        .select({ cnt: count() })
        .from(users)
        .where(and(eq(users.role, 'APPLICANT'), eq(users.isSuspended, 0)))
        .get(),
      this.db
        .select({
          categoryCode: csrRecords.categoryCode,
          publishedCount: sql<number>`SUM(CASE WHEN ${csrRecords.status} = 'PUBLISHED' THEN 1 ELSE 0 END)`,
          draftCount: sql<number>`SUM(CASE WHEN ${csrRecords.status} = 'DRAFT' THEN 1 ELSE 0 END)`,
          archivedCount: sql<number>`SUM(CASE WHEN ${csrRecords.status} = 'ARCHIVED' THEN 1 ELSE 0 END)`,
          totalBeneficiaries: sql<number>`SUM(CASE WHEN ${csrRecords.status} = 'PUBLISHED' THEN ${csrRecords.totalBeneficiaries} ELSE 0 END)`,
        })
        .from(csrRecords)
        .groupBy(csrRecords.categoryCode)
        .all(),
    ])

    const breakdownMap = new Map(breakdownRows.map((r) => [r.categoryCode as CsrCategoryCode, r]))
    const categoryBreakdown: AdminCategoryBreakdown[] = CSR_CATEGORY_CODES.map((code) => {
      const row = breakdownMap.get(code)
      return {
        categoryCode: code,
        publishedCount: Number(row?.publishedCount ?? 0),
        draftCount: Number(row?.draftCount ?? 0),
        archivedCount: Number(row?.archivedCount ?? 0),
        totalBeneficiaries: Number(row?.totalBeneficiaries ?? 0),
      }
    })

    return {
      submissionsThisMonth: submissionsThisMonthRow?.cnt ?? 0,
      pendingReviewCount: pendingReviewRow?.cnt ?? 0,
      approvedAwaitingDisbursementCount: approvedAwaitingRow?.cnt ?? 0,
      totalSubmissions: totalSubmissionsRow?.cnt ?? 0,
      publishedRecordsCount: publishedRecordsRow?.cnt ?? 0,
      draftRecordsCount: draftRecordsRow?.cnt ?? 0,
      activeApplicantsCount: activeApplicantsRow?.cnt ?? 0,
      categoryBreakdown,
    }
  }

  // ============================================================================
  // Attachments
  // ============================================================================

  async addAttachment(input: CreateAttachmentRecordInput): Promise<CsrMediaAttachmentDto> {
    const now = new Date().toISOString()
    await this.db
      .insert(csrMediaAttachments)
      .values({
        id: input.id,
        ownerType: input.ownerType,
        ownerId: input.ownerId,
        kind: input.kind,
        visibility: input.visibility,
        originalFilename: input.originalFilename,
        fileKey: input.fileKey,
        mimeType: input.mimeType,
        sizeBytes: input.sizeBytes,
        uploadedBy: input.uploadedBy,
        createdAt: now,
      })
      .run()

    const saved = await this.getAttachmentById(input.id)
    if (!saved) throw new NotFoundError('Gagal menyimpan metadata lampiran.')
    return saved
  }

  async getAttachmentById(id: string): Promise<CsrMediaAttachmentDto | null> {
    const row = await this.db
      .select()
      .from(csrMediaAttachments)
      .where(eq(csrMediaAttachments.id, id))
      .get()
    if (!row) return null
    return mapAttachmentRow(row)
  }

  async listAttachmentsByOwner(
    ownerType: 'RECORD' | 'SUBMISSION',
    ownerId: string,
  ): Promise<CsrMediaAttachmentDto[]> {
    const rows = await this.db
      .select()
      .from(csrMediaAttachments)
      .where(
        and(eq(csrMediaAttachments.ownerType, ownerType), eq(csrMediaAttachments.ownerId, ownerId)),
      )
      .orderBy(asc(csrMediaAttachments.createdAt))
      .all()
    return rows.map(mapAttachmentRow)
  }

  // ============================================================================
  // UserAccountPort
  // ============================================================================

  async findUserByEmail(email: string): Promise<StoredUserRecord | null> {
    const row = await this.db
      .select()
      .from(users)
      .where(sql`LOWER(${users.email}) = LOWER(${email.trim()})`)
      .get()
    return row ? mapUserRow(row) : null
  }

  async findUserById(id: string): Promise<StoredUserRecord | null> {
    const row = await this.db.select().from(users).where(eq(users.id, id)).get()
    return row ? mapUserRow(row) : null
  }

  async createUser(input: CreateUserInput): Promise<StoredUserRecord> {
    const now = new Date().toISOString()
    await this.db
      .insert(users)
      .values({
        id: input.id,
        fullName: input.fullName,
        email: input.email.toLowerCase(),
        phone: input.phone,
        passwordHash: input.passwordHash,
        role: input.role,
        applicantType: input.applicantType,
        organizationName: input.organizationName,
        isVerified: input.isVerified ? 1 : 0,
        isSuspended: 0,
        createdAt: now,
        updatedAt: now,
      })
      .run()
    const created = await this.findUserById(input.id)
    if (!created) throw new NotFoundError('Gagal membuat akun pengguna.')
    return created
  }

  async updateUserProfile(id: string, input: UpdateUserProfileInput): Promise<StoredUserRecord> {
    const existing = await this.findUserById(id)
    if (!existing) throw new NotFoundError('Akun pengguna tidak ditemukan.')

    const now = new Date().toISOString()
    await this.db
      .update(users)
      .set({
        fullName: input.fullName ?? existing.fullName,
        phone: input.phone ?? existing.phone,
        applicantType:
          input.applicantType !== undefined ? input.applicantType : existing.applicantType,
        organizationName:
          input.organizationName !== undefined ? input.organizationName : existing.organizationName,
        updatedAt: now,
      })
      .where(eq(users.id, id))
      .run()

    const updated = await this.findUserById(id)
    if (!updated) throw new NotFoundError('Akun pengguna tidak ditemukan.')
    return updated
  }

  async listApplicants(): Promise<AdminApplicantDto[]> {
    const rows = await this.db
      .select({
        user: users,
        submissionCount: count(csrSubmissions.id),
        approvedCount: sql<number>`SUM(CASE WHEN ${csrSubmissions.status} IN ('APPROVED', 'DISBURSED') THEN 1 ELSE 0 END)`,
      })
      .from(users)
      .leftJoin(csrSubmissions, eq(csrSubmissions.applicantUserId, users.id))
      .where(eq(users.role, 'APPLICANT'))
      .groupBy(users.id)
      .orderBy(desc(users.createdAt))
      .all()

    return rows.map((row) => ({
      id: row.user.id,
      fullName: row.user.fullName,
      email: row.user.email,
      phone: row.user.phone,
      role: row.user.role as UserRole,
      applicantType: (row.user.applicantType as ApplicantType | null) ?? null,
      organizationName: row.user.organizationName,
      isVerified: Boolean(row.user.isVerified),
      isSuspended: Boolean(row.user.isSuspended),
      createdAt: row.user.createdAt,
      submissionCount: Number(row.submissionCount ?? 0),
      approvedCount: Number(row.approvedCount ?? 0),
    }))
  }

  async updateUserModeration(
    id: string,
    input: { isVerified?: boolean; isSuspended?: boolean },
  ): Promise<StoredUserRecord> {
    const existing = await this.findUserById(id)
    if (!existing) throw new NotFoundError('Akun pengguna tidak ditemukan.')

    const now = new Date().toISOString()
    await this.db
      .update(users)
      .set({
        isVerified:
          input.isVerified !== undefined ? (input.isVerified ? 1 : 0) : existing.isVerified ? 1 : 0,
        isSuspended:
          input.isSuspended !== undefined
            ? input.isSuspended
              ? 1
              : 0
            : existing.isSuspended
              ? 1
              : 0,
        updatedAt: now,
      })
      .where(eq(users.id, id))
      .run()

    const updated = await this.findUserById(id)
    if (!updated) throw new NotFoundError('Akun pengguna tidak ditemukan.')
    return updated
  }
}

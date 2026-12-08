import { sql } from 'drizzle-orm'
import { index, integer, pgTable, text } from 'drizzle-orm/pg-core'

export const users = pgTable('users', {
  id: text('id').primaryKey(),
  neonAuthUserId: text('neon_auth_user_id').unique(),
  fullName: text('full_name').notNull(),
  email: text('email').notNull().unique(),
  phone: text('phone').notNull(),
  passwordHash: text('password_hash').notNull(),
  role: text('role').$type<'GUEST' | 'APPLICANT' | 'ADMIN'>().notNull(),
  applicantType: text('applicant_type').$type<
    'PERORANGAN' | 'LEMBAGA_PENDIDIKAN' | 'PENGURUS_MASJID' | 'KOMUNITAS' | 'YAYASAN'
  >(),
  organizationName: text('organization_name'),
  isVerified: integer('is_verified').notNull().default(1),
  isSuspended: integer('is_suspended').notNull().default(0),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

export const csrRecords = pgTable(
  'csr_records',
  {
    id: text('id').primaryKey(),
    categoryCode: text('category_code')
      .$type<
        | 'TEACHER_SUBSIDY'
        | 'STUDENT_SCHOLARSHIP'
        | 'SARPRAS_ASSET'
        | 'MEAL_SCHEDULE'
        | 'QURBAN_ANIMAL'
        | 'LAZIS_CONTRIBUTION'
      >()
      .notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    region: text('region').notNull(),
    year: integer('year').notNull(),
    status: text('status').$type<'DRAFT' | 'PUBLISHED' | 'ARCHIVED'>().notNull(),
    totalBeneficiaries: integer('total_beneficiaries').notNull().default(0),
    coverImageUrl: text('cover_image_url'),
    publishedAt: text('published_at'),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    index('idx_csr_records_category_status').on(table.categoryCode, table.status),
    index('idx_csr_records_year_region').on(table.year, table.region),
  ],
)

export const csrTeacherSubsidies = pgTable('csr_teacher_subsidies', {
  recordId: text('record_id')
    .primaryKey()
    .references(() => csrRecords.id, { onDelete: 'cascade' }),
  honorific: text('honorific').notNull(),
  teacherFullName: text('teacher_full_name').notNull(),
  institutionName: text('institution_name').notNull(),
  teachingField: text('teaching_field').notNull(),
  subsidyPeriod: text('subsidy_period').notNull(),
  subsidyStatus: text('subsidy_status').$type<'AKTIF' | 'SELESAI'>().notNull(),
  subsidyScheme: text('subsidy_scheme').notNull(),
  monthlyAmountIdr: integer('monthly_amount_idr').notNull().default(0),
})

export const csrStudentScholarships = pgTable('csr_student_scholarships', {
  recordId: text('record_id')
    .primaryKey()
    .references(() => csrRecords.id, { onDelete: 'cascade' }),
  honorific: text('honorific').notNull(),
  studentFullName: text('student_full_name').notNull(),
  universityName: text('university_name').notNull(),
  studyProgram: text('study_program').notNull(),
  educationLevel: text('education_level').$type<'D3' | 'D4' | 'S1' | 'S2' | 'S3'>().notNull(),
  fundingType: text('funding_type').$type<'LUMP_SUM' | 'PER_SEMESTER'>().notNull(),
  amountIdr: integer('amount_idr').notNull().default(0),
  semesterCount: integer('semester_count').notNull().default(1),
  totalDisbursedIdr: integer('total_disbursed_idr').notNull().default(0),
  academicPeriod: text('academic_period').notNull(),
  scholarshipStatus: text('scholarship_status').$type<'AKTIF' | 'LULUS' | 'SELESAI'>().notNull(),
  documentationUrl: text('documentation_url'),
})

export const csrSarprasAssets = pgTable('csr_sarpras_assets', {
  recordId: text('record_id')
    .primaryKey()
    .references(() => csrRecords.id, { onDelete: 'cascade' }),
  itemName: text('item_name').notNull(),
  unitCount: integer('unit_count').notNull(),
  assetCategory: text('asset_category').notNull(),
  recipientInstitution: text('recipient_institution').notNull(),
  handoverDate: text('handover_date').notNull(),
  conditionStatus: text('condition_status')
    .$type<'BARU' | 'BAIK' | 'RENOVASI_SELESAI'>()
    .notNull(),
  documentationUrl: text('documentation_url'),
})

export const csrMealSchedules = pgTable('csr_meal_schedules', {
  recordId: text('record_id')
    .primaryKey()
    .references(() => csrRecords.id, { onDelete: 'cascade' }),
  batchName: text('batch_name').notNull(),
  scheduledDate: text('scheduled_date').notNull(),
  scheduledTime: text('scheduled_time').notNull(),
  distributionPoint: text('distribution_point').notNull(),
  targetAudience: text('target_audience').notNull(),
  plannedPortions: integer('planned_portions').notNull(),
  realizedPortions: integer('realized_portions').notNull().default(0),
  scheduleStatus: text('schedule_status')
    .$type<'AKAN_DATANG' | 'BERLANGSUNG' | 'SELESAI'>()
    .notNull(),
  documentationUrl: text('documentation_url'),
})

export const csrQurbanAnimals = pgTable('csr_qurban_animals', {
  recordId: text('record_id')
    .primaryKey()
    .references(() => csrRecords.id, { onDelete: 'cascade' }),
  hijriYear: text('hijri_year').notNull(),
  animalType: text('animal_type').$type<'SAPI' | 'KAMBING' | 'DOMBA'>().notNull(),
  animalCount: integer('animal_count').notNull(),
  weightClass: text('weight_class').notNull(),
  distributionLocation: text('distribution_location').notNull(),
  estimatedPackages: integer('estimated_packages').notNull(),
  documentationUrl: text('documentation_url'),
})

export const csrLazisContributions = pgTable('csr_lazis_contributions', {
  recordId: text('record_id')
    .primaryKey()
    .references(() => csrRecords.id, { onDelete: 'cascade' }),
  lazisName: text('lazis_name').notNull(),
  programType: text('program_type').notNull(),
  amountIdr: integer('amount_idr').notNull(),
  disbursedAt: text('disbursed_at').notNull(),
  receiptReference: text('receipt_reference').notNull(),
  isVerified: integer('is_verified').notNull().default(1),
})

export const csrSubmissions = pgTable(
  'csr_submissions',
  {
    id: text('id').primaryKey(),
    submissionCode: text('submission_code').notNull().unique(),
    applicantUserId: text('applicant_user_id')
      .notNull()
      .references(() => users.id),
    organizationName: text('organization_name').notNull(),
    categoryCode: text('category_code')
      .$type<
        | 'TEACHER_SUBSIDY'
        | 'STUDENT_SCHOLARSHIP'
        | 'SARPRAS_ASSET'
        | 'MEAL_SCHEDULE'
        | 'QURBAN_ANIMAL'
        | 'LAZIS_CONTRIBUTION'
      >()
      .notNull(),
    title: text('title').notNull(),
    background: text('background').notNull(),
    location: text('location').notNull(),
    region: text('region').notNull(),
    requestedAmountIdr: integer('requested_amount_idr').notNull().default(0),
    requestedQuantity: integer('requested_quantity').notNull().default(1),
    targetBeneficiaries: integer('target_beneficiaries').notNull().default(1),
    categoryMetadataJson: text('category_metadata_json').notNull().default(sql`'{}'`),
    status: text('status')
      .$type<
        | 'DRAFT'
        | 'SUBMITTED'
        | 'UNDER_REVIEW'
        | 'REVISION_REQUESTED'
        | 'APPROVED'
        | 'FUNDS_RELEASED'
        | 'PROOF_SUBMITTED'
        | 'DISBURSED'
        | 'REJECTED'
      >()
      .notNull(),
    adminNote: text('admin_note'),
    convertedRecordId: text('converted_record_id').references(() => csrRecords.id, {
      onDelete: 'set null',
    }),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    index('idx_csr_submissions_applicant').on(table.applicantUserId),
    index('idx_csr_submissions_status').on(table.status, table.categoryCode),
  ],
)

export const csrSubmissionLogs = pgTable(
  'csr_submission_logs',
  {
    id: text('id').primaryKey(),
    submissionId: text('submission_id')
      .notNull()
      .references(() => csrSubmissions.id, { onDelete: 'cascade' }),
    actorUserId: text('actor_user_id')
      .notNull()
      .references(() => users.id),
    fromStatus: text('from_status').$type<
      | 'DRAFT'
      | 'SUBMITTED'
      | 'UNDER_REVIEW'
      | 'REVISION_REQUESTED'
      | 'APPROVED'
      | 'FUNDS_RELEASED'
      | 'PROOF_SUBMITTED'
      | 'DISBURSED'
      | 'REJECTED'
    >(),
    toStatus: text('to_status')
      .$type<
        | 'DRAFT'
        | 'SUBMITTED'
        | 'UNDER_REVIEW'
        | 'REVISION_REQUESTED'
        | 'APPROVED'
        | 'FUNDS_RELEASED'
        | 'PROOF_SUBMITTED'
        | 'DISBURSED'
        | 'REJECTED'
      >()
      .notNull(),
    note: text('note'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('idx_csr_submission_logs_submission').on(table.submissionId)],
)

export const csrMediaAttachments = pgTable(
  'csr_media_attachments',
  {
    id: text('id').primaryKey(),
    ownerType: text('owner_type').$type<'RECORD' | 'SUBMISSION'>().notNull(),
    ownerId: text('owner_id').notNull(),
    kind: text('kind')
      .$type<
        | 'PROPOSAL'
        | 'FIELD_PHOTO'
        | 'IDENTITY_DOC'
        | 'FUND_RELEASE_PROOF'
        | 'HANDOVER_PROOF'
        | 'PUBLIC_DOC'
      >()
      .notNull(),
    visibility: text('visibility').$type<'PUBLIC' | 'PRIVATE'>().notNull(),
    originalFilename: text('original_filename').notNull(),
    fileKey: text('file_key').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    uploadedBy: text('uploaded_by')
      .notNull()
      .references(() => users.id),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('idx_csr_media_owner').on(table.ownerType, table.ownerId)],
)

export const schema = {
  users,
  csrRecords,
  csrTeacherSubsidies,
  csrStudentScholarships,
  csrSarprasAssets,
  csrMealSchedules,
  csrQurbanAnimals,
  csrLazisContributions,
  csrSubmissions,
  csrSubmissionLogs,
  csrMediaAttachments,
}

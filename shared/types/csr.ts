// ============================================================================
// CSR Digitek Perkasa — Shared Domain Types & DTOs (Pragmatic SOLID / LSP)
// ============================================================================

export type UserRole = 'GUEST' | 'APPLICANT' | 'ADMIN'

export type ApplicantType =
  | 'PERORANGAN'
  | 'LEMBAGA_PENDIDIKAN'
  | 'PENGURUS_MASJID'
  | 'KOMUNITAS'
  | 'YAYASAN'

export type CsrCategoryCode =
  | 'TEACHER_SUBSIDY'
  | 'STUDENT_SCHOLARSHIP'
  | 'SARPRAS_ASSET'
  | 'MEAL_SCHEDULE'
  | 'QURBAN_ANIMAL'
  | 'LAZIS_CONTRIBUTION'

export type RecordPublishStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'

export type SubmissionStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'REVISION_REQUESTED'
  | 'APPROVED'
  | 'FUNDS_RELEASED'
  | 'PROOF_SUBMITTED'
  | 'DISBURSED'
  | 'REJECTED'

export type AttachmentKind =
  | 'PROPOSAL'
  | 'FIELD_PHOTO'
  | 'IDENTITY_DOC'
  | 'FUND_RELEASE_PROOF'
  | 'HANDOVER_PROOF'
  | 'PUBLIC_DOC'

export type AttachmentVisibility = 'PUBLIC' | 'PRIVATE'

export type TeacherSubsidyStatus = 'AKTIF' | 'SELESAI'
export type EducationLevel = 'D3' | 'D4' | 'S1' | 'S2' | 'S3'
export type ScholarshipFundingType = 'LUMP_SUM' | 'PER_SEMESTER'
export type ScholarshipStatus = 'AKTIF' | 'LULUS' | 'SELESAI'
export type MealScheduleStatus = 'AKAN_DATANG' | 'BERLANGSUNG' | 'SELESAI'
export type QurbanAnimalType = 'SAPI' | 'KAMBING' | 'DOMBA'
export type SarprasCondition = 'BARU' | 'BAIK' | 'RENOVASI_SELESAI'

// ============================================================================
// LSP Capability Interfaces (PRD Section 7.2.3)
// ============================================================================

export interface CsrBaseRecord {
  id: string
  categoryCode: CsrCategoryCode
  title: string
  description: string
  region: string
  year: number
  status: RecordPublishStatus
  totalBeneficiaries: number
  coverImageUrl: string | null
  publishedAt: string | null
  createdBy: string
  createdAt: string
  updatedAt: string
}

export interface SchedulableActivity {
  scheduledDate: string // ISO date YYYY-MM-DD
  scheduledTime: string // e.g. '11:30 - 13:30 WIB'
  scheduleStatus: MealScheduleStatus
}

export interface MonetaryContribution {
  amountIdr: number
  disbursedAt: string // ISO date YYYY-MM-DD
}

export interface PhysicalAssetItem {
  itemName: string
  unitCount: number
  recipientInstitution: string
}

// ============================================================================
// Internal Category Detail Extension Types (Admin & Persistence)
// ============================================================================

export interface TeacherSubsidyDetail {
  recordId: string
  honorific: string // e.g. 'Bpk.', 'Ibu', 'Ust.', 'Ustadzah'
  teacherFullName: string // PRIVATE — masked via UU PDP on public output
  institutionName: string
  teachingField: string
  subsidyPeriod: string
  subsidyStatus: TeacherSubsidyStatus
  subsidyScheme: string
  monthlyAmountIdr: number // PRIVATE — never exposed per-individual publicly
}

export interface StudentScholarshipDetail {
  recordId: string
  honorific: string // e.g. 'Sdr.', 'Sdri.', 'Bpk.', 'Ibu'
  studentFullName: string // PRIVATE — masked via UU PDP on public output
  universityName: string
  studyProgram: string
  educationLevel: EducationLevel
  fundingType: ScholarshipFundingType
  amountIdr: number // Nominal sekaligus (LUMP_SUM) atau nominal per semester (PER_SEMESTER)
  semesterCount: number // 1 untuk LUMP_SUM, >= 1 untuk PER_SEMESTER
  totalDisbursedIdr: number // amountIdr * semesterCount (PER_SEMESTER) atau amountIdr (LUMP_SUM)
  academicPeriod: string
  scholarshipStatus: ScholarshipStatus
  documentationUrl: string | null
}

export interface SarprasAssetDetail extends PhysicalAssetItem {
  recordId: string
  assetCategory: string
  handoverDate: string
  conditionStatus: SarprasCondition
  documentationUrl: string | null
}

export interface MealScheduleDetail extends SchedulableActivity {
  recordId: string
  batchName: string
  distributionPoint: string
  targetAudience: string
  plannedPortions: number
  realizedPortions: number
  documentationUrl: string | null
}

export interface QurbanAnimalDetail {
  recordId: string
  hijriYear: string
  animalType: QurbanAnimalType
  animalCount: number
  weightClass: string
  distributionLocation: string
  estimatedPackages: number
  documentationUrl: string | null
}

export interface LazisContributionDetail extends MonetaryContribution {
  recordId: string
  lazisName: string
  programType: string
  receiptReference: string // Redacted in public DTO
  isVerified: boolean
}

export interface CsrCategoryDetailMap {
  TEACHER_SUBSIDY: TeacherSubsidyDetail
  STUDENT_SCHOLARSHIP: StudentScholarshipDetail
  SARPRAS_ASSET: SarprasAssetDetail
  MEAL_SCHEDULE: MealScheduleDetail
  QURBAN_ANIMAL: QurbanAnimalDetail
  LAZIS_CONTRIBUTION: LazisContributionDetail
}

export type CsrCategoryDetail = CsrCategoryDetailMap[CsrCategoryCode]

export interface CsrFullRecord<C extends CsrCategoryCode = CsrCategoryCode> extends CsrBaseRecord {
  categoryCode: C
  detail: CsrCategoryDetailMap[C]
  attachments?: CsrMediaAttachmentDto[]
}

// ============================================================================
// Public Sanitized DTOs (UU PDP Compliant — Zero Personal PII Fields)
// ============================================================================

export interface CsrPublicAttachmentDto {
  id: string
  kind: AttachmentKind
  originalFilename: string
  mimeType: string
  sizeBytes: number
  publicUrl: string
  createdAt: string
}

export interface PublicCsrBase {
  id: string
  categoryCode: CsrCategoryCode
  title: string
  description: string
  region: string
  year: number
  totalBeneficiaries: number
  coverImageUrl: string | null
  publishedAt: string | null
  publicAttachments: CsrPublicAttachmentDto[]
}

export interface PublicTeacherSubsidyItem extends PublicCsrBase {
  categoryCode: 'TEACHER_SUBSIDY'
  maskedTeacherName: string
  institutionName: string
  teachingField: string
  subsidyPeriod: string
  subsidyStatus: TeacherSubsidyStatus
  subsidyScheme: string
}

export interface PublicStudentScholarshipItem extends PublicCsrBase {
  categoryCode: 'STUDENT_SCHOLARSHIP'
  maskedStudentName: string
  universityName: string
  studyProgram: string
  educationLevel: EducationLevel
  fundingType: ScholarshipFundingType
  amountIdr: number
  semesterCount: number
  totalDisbursedIdr: number
  academicPeriod: string
  scholarshipStatus: ScholarshipStatus
  documentationUrl: string | null
}

export interface PublicSarprasAssetItem extends PublicCsrBase, PhysicalAssetItem {
  categoryCode: 'SARPRAS_ASSET'
  assetCategory: string
  handoverDate: string
  conditionStatus: SarprasCondition
  documentationUrl: string | null
}

export interface PublicMealScheduleItem extends PublicCsrBase, SchedulableActivity {
  categoryCode: 'MEAL_SCHEDULE'
  batchName: string
  distributionPoint: string
  targetAudience: string
  plannedPortions: number
  realizedPortions: number
  documentationUrl: string | null
}

export interface PublicQurbanAnimalItem extends PublicCsrBase {
  categoryCode: 'QURBAN_ANIMAL'
  hijriYear: string
  animalType: QurbanAnimalType
  animalCount: number
  weightClass: string
  distributionLocation: string
  estimatedPackages: number
  documentationUrl: string | null
}

export interface PublicLazisContributionItem extends PublicCsrBase, MonetaryContribution {
  categoryCode: 'LAZIS_CONTRIBUTION'
  lazisName: string
  programType: string
  redactedReceiptRef: string
  isVerified: boolean
}

export type PublicCsrItem =
  | PublicTeacherSubsidyItem
  | PublicStudentScholarshipItem
  | PublicSarprasAssetItem
  | PublicMealScheduleItem
  | PublicQurbanAnimalItem
  | PublicLazisContributionItem

export interface PublicImpactMetrics {
  totalSubsidizedTeachers: number
  totalScholarshipRecipients: number
  totalSarprasUnits: number
  totalMealPortions: number
  totalQurbanAnimals: number
  totalLazisContributionIdr: number
  totalPrograms: number
  totalBeneficiaries: number
  lastUpdatedAt: string
}

export interface PublicCatalogFilter {
  category?: CsrCategoryCode
  year?: number
  region?: string
  status?: string
  q?: string
  page?: number
  pageSize?: number
}

export interface PublicCatalogResult {
  items: PublicCsrItem[]
  total: number
  page: number
  pageSize: number
  availableYears: number[]
  availableRegions: string[]
}

// ============================================================================
// Submission, Audit Log & Media Attachment DTOs
// ============================================================================

export interface CsrMediaAttachmentDto {
  id: string
  ownerType: 'RECORD' | 'SUBMISSION'
  ownerId: string
  kind: AttachmentKind
  visibility: AttachmentVisibility
  originalFilename: string
  fileKey: string
  mimeType: string
  sizeBytes: number
  uploadedBy: string
  createdAt: string
  publicUrl?: string | null
}

export interface CsrSubmissionLogDto {
  id: string
  submissionId: string
  actorUserId: string
  actorName: string
  actorRole: UserRole
  fromStatus: SubmissionStatus | null
  toStatus: SubmissionStatus
  note: string | null
  createdAt: string
}

export interface CsrSubmissionDto {
  id: string
  submissionCode: string
  applicantUserId: string
  applicantName: string
  applicantEmail: string
  applicantPhone: string
  applicantType: ApplicantType
  organizationName: string
  categoryCode: CsrCategoryCode
  title: string
  background: string
  location: string
  region: string
  requestedAmountIdr: number
  requestedQuantity: number
  targetBeneficiaries: number
  categoryMetadata: Record<string, unknown>
  status: SubmissionStatus
  adminNote: string | null
  convertedRecordId: string | null
  createdAt: string
  updatedAt: string
  attachments: CsrMediaAttachmentDto[]
  logs: CsrSubmissionLogDto[]
}

// ============================================================================
// Auth, User & Admin Overview DTOs
// ============================================================================

export interface SessionUser {
  id: string
  fullName: string
  email: string
  phone: string
  role: UserRole
  applicantType: ApplicantType | null
  organizationName: string | null
  isVerified: boolean
  isSuspended: boolean
  createdAt: string
}

export interface AdminApplicantDto extends SessionUser {
  submissionCount: number
  approvedCount: number
}

export interface AdminCategoryBreakdown {
  categoryCode: CsrCategoryCode
  publishedCount: number
  draftCount: number
  archivedCount: number
  totalBeneficiaries: number
}

export interface AdminOverviewDto {
  submissionsThisMonth: number
  pendingReviewCount: number
  approvedAwaitingDisbursementCount: number
  totalSubmissions: number
  publishedRecordsCount: number
  draftRecordsCount: number
  activeApplicantsCount: number
  metrics: PublicImpactMetrics
  categoryBreakdown: AdminCategoryBreakdown[]
  recentSubmissions: CsrSubmissionDto[]
}

// ============================================================================
// Shared Metadata & Labels (Indonesian)
// ============================================================================

export interface CsrCategoryMeta {
  code: CsrCategoryCode
  label: string
  shortLabel: string
  description: string
  icon: string // Lucide icon name
  accentClass: string
  softBgClass: string
  unitLabel: string
}

export const CSR_CATEGORIES: Record<CsrCategoryCode, CsrCategoryMeta> = {
  TEACHER_SUBSIDY: {
    code: 'TEACHER_SUBSIDY',
    label: 'Subsidi Tenaga Pengajar',
    shortLabel: 'Pengajar',
    description:
      'Tunjangan berkala bagi guru honorer, ustadz, dan tenaga pendidik di sekolah, madrasah, serta pesantren.',
    icon: 'GraduationCap',
    accentClass: 'text-sky-700',
    softBgClass: 'bg-sky-50 border-sky-200',
    unitLabel: 'Pengajar',
  },
  STUDENT_SCHOLARSHIP: {
    code: 'STUDENT_SCHOLARSHIP',
    label: 'Beasiswa Mahasiswa',
    shortLabel: 'Beasiswa',
    description:
      'Bantuan biaya pendidikan tinggi (D3, D4, S1, S2, hingga S3) dengan skema nominal sekaligus maupun per semester.',
    icon: 'Award',
    accentClass: 'text-cyan-700',
    softBgClass: 'bg-cyan-50 border-cyan-200',
    unitLabel: 'Mahasiswa',
  },
  SARPRAS_ASSET: {
    code: 'SARPRAS_ASSET',
    label: 'Sarana & Prasarana Pendidikan',
    shortLabel: 'Sarpras',
    description:
      'Pengadaan perangkat belajar seperti komputer, proyektor, perabot kelas, hingga renovasi ruang pendidikan.',
    icon: 'Monitor',
    accentClass: 'text-indigo-700',
    softBgClass: 'bg-indigo-50 border-indigo-200',
    unitLabel: 'Unit',
  },
  MEAL_SCHEDULE: {
    code: 'MEAL_SCHEDULE',
    label: 'Pembagian Nasi Kotak',
    shortLabel: 'Nasi Kotak',
    description:
      'Agenda Jumat Berkah dan penyaluran makanan siap santap bagi warga sekitar serta pekerja harian.',
    icon: 'Utensils',
    accentClass: 'text-emerald-700',
    softBgClass: 'bg-emerald-50 border-emerald-200',
    unitLabel: 'Porsi',
  },
  QURBAN_ANIMAL: {
    code: 'QURBAN_ANIMAL',
    label: 'Penyaluran Hewan Qurban',
    shortLabel: 'Qurban',
    description:
      'Distribusi sapi, kambing, dan domba qurban ke masjid, pesantren, dan wilayah membutuhkan setiap Idul Adha.',
    icon: 'HeartHandshake',
    accentClass: 'text-amber-700',
    softBgClass: 'bg-amber-50 border-amber-200',
    unitLabel: 'Ekor',
  },
  LAZIS_CONTRIBUTION: {
    code: 'LAZIS_CONTRIBUTION',
    label: 'Penyaluran melalui LAZIS',
    shortLabel: 'LAZIS',
    description:
      'Penyaluran zakat perusahaan, infak, dan dana tanggap bencana melalui lembaga amil zakat resmi.',
    icon: 'Landmark',
    accentClass: 'text-teal-700',
    softBgClass: 'bg-teal-50 border-teal-200',
    unitLabel: 'Rupiah',
  },
}

export const CSR_CATEGORY_CODES: readonly CsrCategoryCode[] = [
  'TEACHER_SUBSIDY',
  'STUDENT_SCHOLARSHIP',
  'SARPRAS_ASSET',
  'MEAL_SCHEDULE',
  'QURBAN_ANIMAL',
  'LAZIS_CONTRIBUTION',
] as const

/** Categories open for direct applicant submissions (MEAL_SCHEDULE is managed directly by Tim CSR). */
export const APPLICANT_SUBMISSION_CATEGORIES: readonly CsrCategoryCode[] = [
  'TEACHER_SUBSIDY',
  'STUDENT_SCHOLARSHIP',
  'SARPRAS_ASSET',
  'QURBAN_ANIMAL',
  'LAZIS_CONTRIBUTION',
] as const

/** Submission categories where an item/animal unit quantity input applies. */
export const QUANTITY_ENABLED_SUBMISSION_CATEGORIES: readonly CsrCategoryCode[] = [
  'SARPRAS_ASSET',
  'QURBAN_ANIMAL',
] as const

export const EDUCATION_LEVELS: readonly EducationLevel[] = ['D3', 'D4', 'S1', 'S2', 'S3'] as const

export const EDUCATION_LEVEL_LABELS: Record<EducationLevel, string> = {
  D3: 'Diploma 3 (D3)',
  D4: 'Sarjana Terapan (D4)',
  S1: 'Sarjana (S1)',
  S2: 'Magister (S2)',
  S3: 'Doktor (S3)',
}

export const SCHOLARSHIP_FUNDING_LABELS: Record<ScholarshipFundingType, string> = {
  LUMP_SUM: 'Nominal Sekaligus',
  PER_SEMESTER: 'Per Semester',
}

export const APPLICANT_TYPE_LABELS: Record<ApplicantType, string> = {
  PERORANGAN: 'Perorangan',
  LEMBAGA_PENDIDIKAN: 'Lembaga Pendidikan (Sekolah, Madrasah, atau Pesantren)',
  PENGURUS_MASJID: 'Pengurus Masjid / DKM',
  KOMUNITAS: 'Komunitas Masyarakat',
  YAYASAN: 'Yayasan Sosial',
}

export const SUBMISSION_STATUS_LABELS: Record<
  SubmissionStatus,
  { label: string; description: string; tone: 'neutral' | 'info' | 'warning' | 'success' | 'danger' }
> = {
  DRAFT: {
    label: 'Draf',
    description: 'Permohonan tersimpan sebagai draf dan belum dikirim ke Tim CSR.',
    tone: 'neutral',
  },
  SUBMITTED: {
    label: 'Diterima',
    description: 'Permohonan sudah tercatat dan menunggu giliran pemeriksaan Tim CSR.',
    tone: 'info',
  },
  UNDER_REVIEW: {
    label: 'Dalam Peninjauan',
    description: 'Tim CSR sedang memeriksa proposal, data lapangan, dan dokumen pendukung.',
    tone: 'info',
  },
  REVISION_REQUESTED: {
    label: 'Perlu Perbaikan',
    description: 'Tim CSR meminta perbaikan data atau tambahan dokumen sebelum evaluasi dilanjutkan.',
    tone: 'warning',
  },
  APPROVED: {
    label: 'Disetujui',
    description: 'Permohonan disetujui dan dijadwalkan untuk pencairan dana atau pengiriman bantuan.',
    tone: 'success',
  },
  FUNDS_RELEASED: {
    label: 'Dana Cair · Unggah Bukti',
    description:
      'Dana atau bantuan telah dicairkan. Unggah bukti serah terima kepada penerima untuk menyelesaikan verifikasi.',
    tone: 'warning',
  },
  PROOF_SUBMITTED: {
    label: 'Verifikasi Bukti',
    description:
      'Bukti serah terima telah kami terima dan sedang diperiksa Tim CSR sebelum dicatat sebagai tersalurkan.',
    tone: 'info',
  },
  DISBURSED: {
    label: 'Tersalurkan',
    description: 'Penyaluran selesai diverifikasi dan tercatat di laporan publik CSR perusahaan.',
    tone: 'success',
  },
  REJECTED: {
    label: 'Belum Disetujui',
    description: 'Permohonan belum dapat dipenuhi pada periode alokasi saat ini.',
    tone: 'danger',
  },
}

export const RECORD_STATUS_LABELS: Record<
  RecordPublishStatus,
  { label: string; tone: 'neutral' | 'success' | 'warning' }
> = {
  DRAFT: { label: 'Draf', tone: 'warning' },
  PUBLISHED: { label: 'Dipublikasikan', tone: 'success' },
  ARCHIVED: { label: 'Diarsipkan', tone: 'neutral' },
}

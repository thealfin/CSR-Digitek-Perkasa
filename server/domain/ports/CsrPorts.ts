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
  PublicCatalogFilter,
  RecordPublishStatus,
  SubmissionStatus,
  UserRole,
} from '../../../shared/types/csr'

// ============================================================================
// Typed Domain Errors (mapped cleanly to HTTP status codes by API routes)
// ============================================================================

export class DomainError extends Error {
  readonly statusCode: number
  readonly code: string
  readonly details?: unknown

  constructor(message: string, statusCode = 400, code = 'DOMAIN_ERROR', details?: unknown) {
    super(message)
    this.name = new.target.name
    this.statusCode = statusCode
    this.code = code
    this.details = details
  }
}

export class ValidationError extends DomainError {
  constructor(message: string, details?: unknown) {
    super(message, 400, 'VALIDATION_ERROR', details)
  }
}

export class InvalidTransitionError extends DomainError {
  constructor(fromStatus: SubmissionStatus, toStatus: SubmissionStatus) {
    super(
      `Transisi status tidak diizinkan dari ${fromStatus} ke ${toStatus}.`,
      400,
      'INVALID_STATUS_TRANSITION',
      { fromStatus, toStatus },
    )
  }
}

export class UnauthorizedError extends DomainError {
  constructor(message = 'Autentikasi diperlukan untuk mengakses sumber daya ini.') {
    super(message, 401, 'UNAUTHORIZED')
  }
}

export class ForbiddenError extends DomainError {
  constructor(message = 'Anda tidak memiliki hak akses untuk tindakan ini.') {
    super(message, 403, 'FORBIDDEN')
  }
}

export class NotFoundError extends DomainError {
  constructor(message = 'Data yang diminta tidak ditemukan.') {
    super(message, 404, 'NOT_FOUND')
  }
}

export class ConflictError extends DomainError {
  constructor(message: string) {
    super(message, 409, 'CONFLICT')
  }
}

// ============================================================================
// Port Input / Output Records
// ============================================================================

export interface StoredUserRecord {
  id: string
  neonAuthUserId?: string | null
  fullName: string
  email: string
  phone: string
  passwordHash: string
  role: UserRole
  applicantType: ApplicantType | null
  organizationName: string | null
  isVerified: boolean
  isSuspended: boolean
  createdAt: string
  updatedAt: string
}

export interface CreateUserInput {
  id: string
  neonAuthUserId?: string | null
  fullName: string
  email: string
  phone: string
  passwordHash: string
  role: UserRole
  applicantType: ApplicantType | null
  organizationName: string | null
  isVerified: boolean
}

export interface UpdateUserProfileInput {
  fullName?: string
  phone?: string
  applicantType?: ApplicantType | null
  organizationName?: string | null
}

export interface CreateCsrRecordInput<C extends CsrCategoryCode = CsrCategoryCode> {
  id: string
  categoryCode: C
  title: string
  description: string
  region: string
  year: number
  status: RecordPublishStatus
  totalBeneficiaries: number
  coverImageUrl: string | null
  publishedAt: string | null
  createdBy: string
  detail: Omit<CsrCategoryDetailMap[C], 'recordId'>
}

export interface UpdateCsrRecordInput<C extends CsrCategoryCode = CsrCategoryCode> {
  title?: string
  description?: string
  region?: string
  year?: number
  status?: RecordPublishStatus
  totalBeneficiaries?: number
  coverImageUrl?: string | null
  publishedAt?: string | null
  detail?: Omit<CsrCategoryDetailMap[C], 'recordId'>
}

export interface CreateSubmissionRecordInput {
  id: string
  submissionCode: string
  applicantUserId: string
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
  initialNote?: string | null
}

export interface UpdateSubmissionRecordInput {
  organizationName?: string
  title?: string
  background?: string
  location?: string
  region?: string
  requestedAmountIdr?: number
  requestedQuantity?: number
  targetBeneficiaries?: number
  categoryMetadata?: Record<string, unknown>
}

export interface TransitionRecordInput {
  submissionId: string
  actorUserId: string
  fromStatus: SubmissionStatus
  toStatus: SubmissionStatus
  note?: string | null
  logId: string
}

export interface AtomicConvertSubmissionInput<C extends CsrCategoryCode = CsrCategoryCode> {
  submissionId: string
  actorUserId: string
  logId: string
  note?: string | null
  recordInput: CreateCsrRecordInput<C>
}

export interface CreateAttachmentRecordInput {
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
}

export interface AdminStatsSummary {
  submissionsThisMonth: number
  pendingReviewCount: number
  approvedAwaitingDisbursementCount: number
  totalSubmissions: number
  publishedRecordsCount: number
  draftRecordsCount: number
  activeApplicantsCount: number
  categoryBreakdown: AdminCategoryBreakdown[]
}

export interface SaveFileInput {
  buffer: Buffer
  originalFilename: string
  mimeType: string
  visibility: AttachmentVisibility
  folder?: string
}

export interface SavedFileResult {
  fileKey: string
  sizeBytes: number
  mimeType: string
  originalFilename?: string
  visibility: AttachmentVisibility
  publicUrl: string | null
}

export interface SignedUrlResult {
  token: string
  expiresAt: number
  url: string
}

export interface SignedTokenVerification {
  valid: boolean
  attachmentId?: string
  userId?: string
  expiresAt?: number
  reason?: string
}

export interface PresignedUploadInput {
  userId: string
  originalFilename: string
  mimeType: string
  sizeBytes: number
  visibility: AttachmentVisibility
  kind: AttachmentKind
  ownerType: 'RECORD' | 'SUBMISSION'
}

export interface UploadTokenPayload {
  userId: string
  fileKey: string
  visibility: AttachmentVisibility
  kind: AttachmentKind
  ownerType: 'RECORD' | 'SUBMISSION'
  originalFilename: string
  mimeType: string
  exp: number
}

export interface PresignedUploadResult {
  uploadUrl: string
  method: 'PUT'
  headers: Record<string, string>
  fileKey: string
  uploadToken: string
  expiresAt: number
}

export interface SubmissionNotificationEvent {
  submissionId: string
  submissionCode: string
  submissionTitle: string
  recipientEmail: string
  recipientPhone: string
  recipientName: string
  fromStatus: SubmissionStatus | null
  toStatus: SubmissionStatus
  note?: string | null
  occurredAt: string
}

// ============================================================================
// Interface Segregation Principle (ISP) Ports — PRD Section 7.2.4
// ============================================================================

export interface PublicCsrReaderPort {
  listPublishedRecords(
    filter?: Pick<PublicCatalogFilter, 'category' | 'year' | 'region'>,
  ): Promise<CsrFullRecord[]>
  getPublishedRecordById(id: string): Promise<CsrFullRecord | null>
  listAllPublishedRecordsForMetrics(): Promise<CsrFullRecord[]>
  getPublicCatalogFacets(): Promise<{ years: number[]; regions: string[] }>
}

export interface ApplicantSubmissionPort {
  createSubmission(input: CreateSubmissionRecordInput): Promise<CsrSubmissionDto>
  updateSubmission(id: string, input: UpdateSubmissionRecordInput): Promise<CsrSubmissionDto>
  getSubmissionById(id: string): Promise<CsrSubmissionDto | null>
  listSubmissionsByApplicant(
    applicantUserId: string,
    filter?: { status?: SubmissionStatus; category?: CsrCategoryCode },
  ): Promise<CsrSubmissionDto[]>
  transitionSubmissionStatus(input: TransitionRecordInput): Promise<CsrSubmissionDto>
  addAttachment(input: CreateAttachmentRecordInput): Promise<CsrMediaAttachmentDto>
  getAttachmentById(id: string): Promise<CsrMediaAttachmentDto | null>
  listAttachmentsByOwner(
    ownerType: 'RECORD' | 'SUBMISSION',
    ownerId: string,
  ): Promise<CsrMediaAttachmentDto[]>
  getNextSubmissionSequence(year: number): Promise<number>
}

export interface AdminReviewAndCatalogPort {
  listAllSubmissions(filter?: {
    status?: SubmissionStatus
    category?: CsrCategoryCode
    q?: string
  }): Promise<CsrSubmissionDto[]>
  getSubmissionById(id: string): Promise<CsrSubmissionDto | null>
  transitionSubmissionStatus(input: TransitionRecordInput): Promise<CsrSubmissionDto>
  listAllRecords(filter?: {
    category?: CsrCategoryCode
    status?: RecordPublishStatus
    year?: number
    q?: string
  }): Promise<CsrFullRecord[]>
  getRecordById(id: string): Promise<CsrFullRecord | null>
  createRecord<C extends CsrCategoryCode>(input: CreateCsrRecordInput<C>): Promise<CsrFullRecord<C>>
  updateRecord<C extends CsrCategoryCode>(
    id: string,
    input: UpdateCsrRecordInput<C>,
  ): Promise<CsrFullRecord<C>>
  updateRecordStatus(id: string, status: RecordPublishStatus): Promise<CsrFullRecord>
  deleteRecord(id: string): Promise<void>
  convertSubmissionToRecordAtomic<C extends CsrCategoryCode>(
    input: AtomicConvertSubmissionInput<C>,
  ): Promise<{ record: CsrFullRecord<C>; submission: CsrSubmissionDto }>
  getAdminStatsSummary(): Promise<AdminStatsSummary>
  addAttachment(input: CreateAttachmentRecordInput): Promise<CsrMediaAttachmentDto>
  getAttachmentById(id: string): Promise<CsrMediaAttachmentDto | null>
  listAttachmentsByOwner(
    ownerType: 'RECORD' | 'SUBMISSION',
    ownerId: string,
  ): Promise<CsrMediaAttachmentDto[]>
  deleteAttachment(id: string): Promise<void>
}

export interface UserAccountPort {
  findUserByEmail(email: string): Promise<StoredUserRecord | null>
  findUserById(id: string): Promise<StoredUserRecord | null>
  createUser(input: CreateUserInput): Promise<StoredUserRecord>
  updateUserProfile(id: string, input: UpdateUserProfileInput): Promise<StoredUserRecord>
  listApplicants(): Promise<AdminApplicantDto[]>
  updateUserModeration(
    id: string,
    input: { isVerified?: boolean; isSuspended?: boolean },
  ): Promise<StoredUserRecord>
  linkNeonAuthUser(id: string, neonAuthUserId: string): Promise<void>
}

export interface FileStoragePort {
  readonly supportsDirectUpload: boolean
  saveFile(input: SaveFileInput): Promise<SavedFileResult>
  readFile(visibility: AttachmentVisibility, fileKey: string): Promise<Buffer>
  readFileStream(visibility: AttachmentVisibility, fileKey: string): Promise<ReadableStream<Uint8Array>>
  deleteFile(visibility: AttachmentVisibility, fileKey: string): Promise<void>
  createSignedUrl(attachmentId: string, userId: string, ttlSeconds?: number): SignedUrlResult
  verifySignedToken(
    token: string,
    expectedAttachmentId: string,
    expectedUserId?: string,
  ): SignedTokenVerification
  getPublicUrl(fileKey: string): string
  createPresignedUpload?(input: PresignedUploadInput): Promise<PresignedUploadResult>
  verifyUploadedObject?(
    visibility: AttachmentVisibility,
    fileKey: string,
  ): Promise<{ sizeBytes: number; contentType?: string }>
  signUploadToken(payload: Omit<UploadTokenPayload, 'exp'>, ttlSeconds?: number): string
  verifyUploadToken(token: string, expectedUserId: string): UploadTokenPayload
}

export interface NotifierPort {
  notifySubmissionStatusChanged(event: SubmissionNotificationEvent): Promise<void>
  getSentNotifications?(): SubmissionNotificationEvent[]
}

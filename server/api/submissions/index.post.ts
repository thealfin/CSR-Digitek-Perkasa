import type { AttachmentKind, CsrCategoryCode } from '../../../shared/types/csr'
import { ValidationError } from '../../domain/ports/CsrPorts'
import { getContainer, toHttpError } from '../../utils/container'
import { RateLimitExceededError, submissionRateLimiter } from '../../utils/rateLimiter'

interface UploadedPart {
  kind: AttachmentKind
  buffer: Buffer
  originalFilename: string
  mimeType: string
}

const FILE_FIELD_TO_KIND: Record<string, AttachmentKind> = {
  proposal: 'PROPOSAL',
  fieldPhoto: 'FIELD_PHOTO',
  identityDoc: 'IDENTITY_DOC',
}

function inferMimeType(filename: string, provided?: string): string {
  if (provided && provided !== 'application/octet-stream') return provided
  const lower = filename.toLowerCase()
  if (lower.endsWith('.pdf')) return 'application/pdf'
  if (lower.endsWith('.docx')) {
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  }
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg'
  if (lower.endsWith('.png')) return 'image/png'
  if (lower.endsWith('.webp')) return 'image/webp'
  return provided || 'application/octet-stream'
}

function parseBool(value: unknown, fallback: boolean): boolean {
  if (typeof value === 'boolean') return value
  if (typeof value === 'string') {
    const lower = value.trim().toLowerCase()
    if (lower === 'true' || lower === '1') return true
    if (lower === 'false' || lower === '0') return false
  }
  return fallback
}

function parseMetadata(raw: unknown, beneficiaryGroup?: string): Record<string, unknown> {
  let base: Record<string, unknown> = {}
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    base = { ...(raw as Record<string, unknown>) }
  } else if (typeof raw === 'string' && raw.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        base = parsed as Record<string, unknown>
      }
    } catch {
      // ignore invalid JSON metadata string
    }
  }
  if (beneficiaryGroup && !base.beneficiaryGroup) {
    base.beneficiaryGroup = beneficiaryGroup
  }
  return base
}

export default defineEventHandler(async (event) => {
  try {
    const { authService, submissionWorkflowService } = await getContainer()
    const user = await authService.requireSession(event)

    const ip = getRequestIP(event, { xForwardedFor: true }) || 'unknown'
    submissionRateLimiter.consumeOrThrow(`submission:${user.id}:${ip}`)

    const contentType = getRequestHeader(event, 'content-type') || ''
    const rawFields: Record<string, unknown> = {}
    const uploadedFiles: UploadedPart[] = []

    if (contentType.includes('multipart/form-data')) {
      const parts = await readMultipartFormData(event)
      if (!parts || parts.length === 0) {
        throw new ValidationError('Form data pengajuan tidak boleh kosong.')
      }

      for (const part of parts) {
        if (!part.name) continue
        const fileKind = FILE_FIELD_TO_KIND[part.name]
        if (fileKind && part.filename && part.data && part.data.byteLength > 0) {
          uploadedFiles.push({
            kind: fileKind,
            buffer: Buffer.from(part.data),
            originalFilename: part.filename,
            mimeType: inferMimeType(part.filename, part.type),
          })
        } else if (!part.filename) {
          rawFields[part.name] = part.data.toString('utf8')
        }
      }
    } else {
      const body = await readBody<Record<string, unknown> | null>(event)
      if (!body || typeof body !== 'object') {
        throw new ValidationError('Body permintaan pengajuan tidak valid.')
      }
      Object.assign(rawFields, body)
    }

    const beneficiaryGroup =
      typeof rawFields.beneficiaryGroup === 'string' ? rawFields.beneficiaryGroup.trim() : undefined
    const organizationName =
      (typeof rawFields.organizationName === 'string' && rawFields.organizationName.trim()) ||
      beneficiaryGroup ||
      user.organizationName ||
      user.fullName
    const background =
      (typeof rawFields.background === 'string' && rawFields.background.trim()) ||
      (typeof rawFields.description === 'string' ? rawFields.description.trim() : '')
    const location =
      (typeof rawFields.location === 'string' && rawFields.location.trim()) ||
      (typeof rawFields.fullAddress === 'string' ? rawFields.fullAddress.trim() : '')

    const submitImmediately = parseBool(
      rawFields.submitNow !== undefined ? rawFields.submitNow : rawFields.submitImmediately,
      true,
    )

    const created = await submissionWorkflowService.createSubmission(user, {
      categoryCode: String(rawFields.categoryCode || '') as CsrCategoryCode,
      organizationName,
      title: String(rawFields.title || ''),
      background,
      location,
      region: String(rawFields.region || ''),
      requestedAmountIdr:
        rawFields.requestedAmountIdr !== undefined && rawFields.requestedAmountIdr !== ''
          ? Number(rawFields.requestedAmountIdr)
          : 0,
      requestedQuantity:
        rawFields.requestedQuantity !== undefined && rawFields.requestedQuantity !== ''
          ? Number(rawFields.requestedQuantity)
          : 1,
      targetBeneficiaries:
        rawFields.targetBeneficiaries !== undefined && rawFields.targetBeneficiaries !== ''
          ? Number(rawFields.targetBeneficiaries)
          : 0,
      categoryMetadata: parseMetadata(rawFields.categoryMetadata, beneficiaryGroup),
      submitImmediately,
    })

    const uploadTokens = Array.isArray(rawFields.uploadTokens)
      ? rawFields.uploadTokens.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
      : []

    for (const token of uploadTokens) {
      await submissionWorkflowService.registerPreuploadedSubmissionAttachment(
        user,
        created.id,
        token,
      )
    }

    for (const file of uploadedFiles) {
      await submissionWorkflowService.uploadSubmissionAttachment(user, created.id, {
        buffer: file.buffer,
        originalFilename: file.originalFilename,
        mimeType: file.mimeType,
        kind: file.kind,
        requestedVisibility: 'PRIVATE',
      })
    }

    const submission = await submissionWorkflowService.getSubmissionForUser(user, created.id)
    return { submission }
  } catch (err) {
    if (err instanceof RateLimitExceededError) {
      setResponseHeader(event, 'Retry-After', err.retryAfterSeconds)
    }
    try {
      toHttpError(err)
    } catch (mapped: unknown) {
      const httpErr = mapped as { statusCode?: number; statusMessage?: string; message?: string; data?: unknown }
      if (httpErr?.statusCode) {
        throw createError({
          statusCode: httpErr.statusCode,
          statusMessage: httpErr.statusMessage || httpErr.message || 'Error',
          message: httpErr.message || httpErr.statusMessage || 'Error',
          data: httpErr.data,
        })
      }
      throw mapped
    }
  }
})

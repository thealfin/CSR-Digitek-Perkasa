import type { AttachmentKind } from '../../../shared/types/csr'
import { ValidationError } from '../../domain/ports/CsrPorts'
import { getContainer, toHttpError } from '../../utils/container'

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

function parseOptionalMetadata(
  raw: unknown,
  beneficiaryGroup?: string,
): Record<string, unknown> | undefined {
  let base: Record<string, unknown> | undefined
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    base = { ...(raw as Record<string, unknown>) }
  } else if (typeof raw === 'string' && raw.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        base = parsed as Record<string, unknown>
      }
    } catch {
      // ignore malformed JSON
    }
  }
  if (beneficiaryGroup) {
    base = { ...(base ?? {}), beneficiaryGroup }
  }
  return base
}

export default defineEventHandler(async (event) => {
  try {
    const { authService, submissionWorkflowService } = await getContainer()
    const user = await authService.requireSession(event)

    const id = getRouterParam(event, 'id')
    if (!id) {
      throw new ValidationError('ID pengajuan tidak ditemukan.')
    }

    const contentType = getRequestHeader(event, 'content-type') || ''
    const rawFields: Record<string, unknown> = {}
    const uploadedFiles: UploadedPart[] = []

    if (contentType.includes('multipart/form-data')) {
      const parts = await readMultipartFormData(event)
      if (!parts || parts.length === 0) {
        throw new ValidationError('Form data pembaruan pengajuan tidak boleh kosong.')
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
        throw new ValidationError('Body pembaruan pengajuan tidak valid.')
      }
      Object.assign(rawFields, body)
    }

    const beneficiaryGroup =
      typeof rawFields.beneficiaryGroup === 'string' && rawFields.beneficiaryGroup.trim()
        ? rawFields.beneficiaryGroup.trim()
        : undefined
    const organizationName =
      typeof rawFields.organizationName === 'string' && rawFields.organizationName.trim()
        ? rawFields.organizationName.trim()
        : beneficiaryGroup
    const background =
      typeof rawFields.background === 'string' && rawFields.background.trim()
        ? rawFields.background.trim()
        : typeof rawFields.description === 'string' && rawFields.description.trim()
          ? rawFields.description.trim()
          : undefined
    const location =
      typeof rawFields.location === 'string' && rawFields.location.trim()
        ? rawFields.location.trim()
        : typeof rawFields.fullAddress === 'string' && rawFields.fullAddress.trim()
          ? rawFields.fullAddress.trim()
          : undefined

    const shouldSubmit =
      rawFields.submitNow !== undefined
        ? parseBool(rawFields.submitNow, false)
        : rawFields.resubmit !== undefined
          ? parseBool(rawFields.resubmit, false)
          : false

    const revisionNote =
      typeof rawFields.revisionNote === 'string' && rawFields.revisionNote.trim()
        ? rawFields.revisionNote.trim()
        : undefined

    // 1. Validate ownership, DRAFT/REVISION_REQUESTED state, and update fields without transitioning yet
    await submissionWorkflowService.reviseSubmission(user, id, {
      organizationName,
      title: typeof rawFields.title === 'string' && rawFields.title.trim() ? rawFields.title.trim() : undefined,
      background,
      location,
      region: typeof rawFields.region === 'string' && rawFields.region.trim() ? rawFields.region.trim() : undefined,
      requestedAmountIdr:
        rawFields.requestedAmountIdr !== undefined && rawFields.requestedAmountIdr !== ''
          ? Number(rawFields.requestedAmountIdr)
          : undefined,
      requestedQuantity:
        rawFields.requestedQuantity !== undefined && rawFields.requestedQuantity !== ''
          ? Number(rawFields.requestedQuantity)
          : undefined,
      targetBeneficiaries:
        rawFields.targetBeneficiaries !== undefined && rawFields.targetBeneficiaries !== ''
          ? Number(rawFields.targetBeneficiaries)
          : undefined,
      categoryMetadata: parseOptionalMetadata(rawFields.categoryMetadata, beneficiaryGroup),
      resubmit: false,
      revisionNote,
    })

    // 2. Register pre-uploaded R2 files and/or upload multipart replacement attachments
    const uploadTokens = Array.isArray(rawFields.uploadTokens)
      ? rawFields.uploadTokens.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
      : []

    for (const token of uploadTokens) {
      await submissionWorkflowService.registerPreuploadedSubmissionAttachment(user, id, token)
    }

    for (const file of uploadedFiles) {
      await submissionWorkflowService.uploadSubmissionAttachment(user, id, {
        buffer: file.buffer,
        originalFilename: file.originalFilename,
        mimeType: file.mimeType,
        kind: file.kind,
        requestedVisibility: 'PRIVATE',
      })
    }

    // 3. Optionally transition DRAFT / REVISION_REQUESTED -> SUBMITTED
    if (shouldSubmit) {
      await submissionWorkflowService.transitionStatus(
        user,
        id,
        'SUBMITTED',
        revisionNote || 'Pemohon telah memperbarui data/dokumen dan mengirim ulang pengajuan.',
      )
    }

    const submission = await submissionWorkflowService.getSubmissionForUser(user, id)
    return { submission }
  } catch (err) {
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

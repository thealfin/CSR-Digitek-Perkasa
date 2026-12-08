import type { AttachmentKind, AttachmentVisibility } from '../../../shared/types/csr'
import { ForbiddenError, ValidationError } from '../../domain/ports/CsrPorts'
import { getContainer, toHttpError } from '../../utils/container'

const VALID_KINDS = new Set<AttachmentKind>([
  'PROPOSAL',
  'FIELD_PHOTO',
  'IDENTITY_DOC',
  'FUND_RELEASE_PROOF',
  'HANDOVER_PROOF',
  'PUBLIC_DOC',
])

const ADMIN_ONLY_KINDS = new Set<AttachmentKind>(['FUND_RELEASE_PROOF', 'PUBLIC_DOC'])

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

export default defineEventHandler(async (event) => {
  try {
    const { authService, storage } = await getContainer()
    const user = await authService.requireSession(event)

    const body = await readBody<{
      originalFilename?: string
      mimeType?: string
      sizeBytes?: number
      kind?: string
      ownerType?: string
    } | null>(event)

    if (!body || typeof body !== 'object') {
      throw new ValidationError('Permintaan presigned upload tidak valid.')
    }

    const originalFilename = String(body.originalFilename || '').trim()
    if (!originalFilename) {
      throw new ValidationError('Nama berkas wajib diisi.')
    }

    const kind = String(body.kind || '').trim().toUpperCase() as AttachmentKind
    if (!VALID_KINDS.has(kind)) {
      throw new ValidationError(`Jenis lampiran tidak valid: ${kind || '(kosong)'}.`)
    }

    const ownerType =
      String(body.ownerType || '').trim().toUpperCase() === 'RECORD' ? 'RECORD' : 'SUBMISSION'

    if ((ADMIN_ONLY_KINDS.has(kind) || ownerType === 'RECORD') && user.role !== 'ADMIN') {
      throw new ForbiddenError('Hanya Admin Tim CSR yang berhak mengunggah jenis berkas ini.')
    }

    // Strict UU PDP visibility rule: only Admin PUBLIC_DOC for RECORD is PUBLIC; all submission/proof docs are PRIVATE
    const visibility: AttachmentVisibility =
      ownerType === 'RECORD' && kind === 'PUBLIC_DOC' && user.role === 'ADMIN'
        ? 'PUBLIC'
        : 'PRIVATE'

    const mimeType = inferMimeType(originalFilename, body.mimeType)
    const sizeBytes = Number(body.sizeBytes ?? 0)

    if (!storage.supportsDirectUpload || !storage.createPresignedUpload) {
      return { mode: 'multipart' as const }
    }

    const presigned = await storage.createPresignedUpload({
      userId: user.id,
      originalFilename,
      mimeType,
      sizeBytes,
      visibility,
      kind,
      ownerType,
    })

    return {
      mode: 'r2' as const,
      ...presigned,
    }
  } catch (err) {
    try {
      toHttpError(err)
    } catch (mapped: unknown) {
      const httpErr = mapped as {
        statusCode?: number
        statusMessage?: string
        message?: string
        data?: unknown
      }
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

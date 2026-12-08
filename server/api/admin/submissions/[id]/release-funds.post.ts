import { ValidationError } from '../../../../domain/ports/CsrPorts'
import type { HandoverProofFileInput } from '../../../../domain/services/SubmissionWorkflowService'
import { getContainer, toHttpError } from '../../../../utils/container'

const ALLOWED_FILE_FIELDS = new Set(['proof', 'fundReleaseProof', 'files', 'file'])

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
    const { authService, submissionWorkflowService } = await getContainer()
    const admin = await authService.requireAdmin(event)

    const id = getRouterParam(event, 'id')
    if (!id) {
      throw new ValidationError('ID pengajuan tidak ditemukan.')
    }

    const contentType = getRequestHeader(event, 'content-type') || ''
    if (!contentType.includes('multipart/form-data')) {
      const body = await readBody<{ uploadTokens?: string[]; note?: string } | null>(event)
      const tokens = Array.isArray(body?.uploadTokens)
        ? body.uploadTokens.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        : []
      const note = typeof body?.note === 'string' && body.note.trim() ? body.note.trim() : null
      const submission = await submissionWorkflowService.releaseFundsWithProofTokens(
        admin,
        id,
        tokens,
        note,
      )
      return { submission }
    }

    const parts = await readMultipartFormData(event)
    if (!parts || parts.length === 0) {
      throw new ValidationError(
        'Foto atau berkas bukti pencairan dana wajib diunggah sebelum mencairkan dana.',
      )
    }

    const files: HandoverProofFileInput[] = []
    let note: string | null = null

    for (const part of parts) {
      if (!part.name) continue
      if (
        part.filename &&
        part.data &&
        part.data.byteLength > 0 &&
        ALLOWED_FILE_FIELDS.has(part.name)
      ) {
        files.push({
          buffer: Buffer.from(part.data),
          originalFilename: part.filename,
          mimeType: inferMimeType(part.filename, part.type),
        })
      } else if (!part.filename && part.name === 'note') {
        const parsed = part.data.toString('utf8').trim()
        if (parsed) note = parsed
      }
    }

    const submission = await submissionWorkflowService.releaseFundsWithProof(
      admin,
      id,
      files,
      note,
    )

    return { submission }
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

import { ForbiddenError, NotFoundError, ValidationError } from '../../../../domain/ports/CsrPorts'
import { getContainer, toHttpError } from '../../../../utils/container'

function firstQueryString(value: unknown): string | undefined {
  if (Array.isArray(value)) {
    return typeof value[0] === 'string' ? value[0].trim() : undefined
  }
  return typeof value === 'string' ? value.trim() : undefined
}

function sanitizeFilename(name: string): string {
  return name.replace(/["\\\r\n]/g, '_')
}

/**
 * Custom domain media slug route:
 * GET /media/{MM}/{DD}/{id}
 * Production example: https://csr.digitalteknologiperkasa.com/media/12/03/{id}
 *
 * - PUBLIC attachments: served directly from Cloudflare R2 (or local storage fallback).
 * - PRIVATE attachments (UU PDP): require active session + valid 15-minute HMAC `?token=...`.
 */
export default defineEventHandler(async (event) => {
  try {
    const month = getRouterParam(event, 'month')
    const day = getRouterParam(event, 'day')
    const id = getRouterParam(event, 'id')

    if (!month || !/^(0[1-9]|1[0-2])$/.test(month) || !day || !/^(0[1-9]|[12]\d|3[01])$/.test(day)) {
      throw new ValidationError('Format slug tanggal media tidak valid (gunakan /media/MM/DD/id).')
    }
    if (!id) {
      throw new ValidationError('ID berkas media tidak ditemukan.')
    }

    const { authService, repository, storage, submissionWorkflowService } = await getContainer()
    const attachment = await repository.getAttachmentById(id)
    if (!attachment) {
      throw new NotFoundError('Berkas media tidak ditemukan.')
    }

    if (attachment.visibility === 'PUBLIC') {
      const stream = await storage.readFileStream('PUBLIC', attachment.fileKey)
      setResponseHeader(event, 'Content-Type', attachment.mimeType)
      setResponseHeader(
        event,
        'Content-Disposition',
        `inline; filename="${sanitizeFilename(attachment.originalFilename)}"`,
      )
      setResponseHeader(event, 'Cache-Control', 'public, max-age=3600')
      setResponseHeader(event, 'X-Content-Type-Options', 'nosniff')
      return sendStream(event, stream)
    }

    // PRIVATE media: strictly enforce session + 15-minute signed token (UU PDP)
    const user = await authService.requireSession(event)
    const query = getQuery(event)
    const rawToken = firstQueryString(query.token)
    const rawExp = firstQueryString(query.exp)
    const rawSig = firstQueryString(query.sig)

    let signedToken = ''
    if (rawToken) {
      signedToken = rawToken
    } else if (rawExp && rawSig) {
      signedToken = Buffer.from(`${id}:${rawExp}:${user.id}:${rawSig}`, 'utf8').toString('base64url')
    } else {
      throw new ForbiddenError(
        'Berkas privat memerlukan tautan sementara yang sah (maksimal 15 menit).',
      )
    }

    const { stream } = await submissionWorkflowService.readAttachmentStreamBySignedToken(
      id,
      signedToken,
      user.id,
    )

    setResponseHeader(event, 'Content-Type', attachment.mimeType)
    setResponseHeader(
      event,
      'Content-Disposition',
      `inline; filename="${sanitizeFilename(attachment.originalFilename)}"`,
    )
    setResponseHeader(event, 'Cache-Control', 'private, no-store, max-age=0')
    setResponseHeader(event, 'X-Content-Type-Options', 'nosniff')

    return sendStream(event, stream)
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

import { ForbiddenError, ValidationError } from '../../../domain/ports/CsrPorts'
import { getContainer, toHttpError } from '../../../utils/container'

function firstQueryString(value: unknown): string | undefined {
  if (Array.isArray(value)) {
    return typeof value[0] === 'string' ? value[0].trim() : undefined
  }
  return typeof value === 'string' ? value.trim() : undefined
}

function sanitizeFilename(name: string): string {
  return name.replace(/["\\\r\n]/g, '_')
}

export default defineEventHandler(async (event) => {
  try {
    const { authService, submissionWorkflowService } = await getContainer()
    const user = await authService.requireSession(event)

    const id = getRouterParam(event, 'id')
    if (!id) {
      throw new ValidationError('ID berkas tidak ditemukan.')
    }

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
      throw new ForbiddenError('Tautan unduh sementara tidak valid atau parameter tanda tangan tidak lengkap.')
    }

    const { attachment, stream } = await submissionWorkflowService.readAttachmentStreamBySignedToken(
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

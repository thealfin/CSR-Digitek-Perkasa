import { ForbiddenError, NotFoundError, ValidationError } from '../../../domain/ports/CsrPorts'
import { getContainer, toHttpError } from '../../../utils/container'

function sanitizeFilename(name: string): string {
  return name.replace(/["\\\r\n]/g, '_')
}

export default defineEventHandler(async (event) => {
  try {
    const id = getRouterParam(event, 'id')
    if (!id) {
      throw new ValidationError('ID berkas tidak ditemukan.')
    }

    const { repository, storage } = await getContainer()
    const attachment = await repository.getAttachmentById(id)
    if (!attachment) {
      throw new NotFoundError('Berkas publik tidak ditemukan.')
    }

    if (attachment.visibility !== 'PUBLIC') {
      throw new ForbiddenError('Berkas privat tidak dapat diakses melalui endpoint publik.')
    }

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

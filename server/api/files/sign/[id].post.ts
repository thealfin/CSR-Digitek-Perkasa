import { buildMediaSlugPath } from '../../../../shared/utils/mediaSlug'
import { MAX_SIGNED_URL_TTL_SECONDS } from '../../../adapters/storage/LocalFileStorageAdapter'
import { ValidationError } from '../../../domain/ports/CsrPorts'
import { getContainer, toHttpError } from '../../../utils/container'

export default defineEventHandler(async (event) => {
  try {
    const { authService, submissionWorkflowService } = await getContainer()
    const user = await authService.requireSession(event)

    const id = getRouterParam(event, 'id')
    if (!id) {
      throw new ValidationError('ID berkas tidak ditemukan.')
    }

    let requestedTtl = MAX_SIGNED_URL_TTL_SECONDS
    try {
      const body = await readBody<{ ttlSeconds?: number } | null>(event)
      if (body && typeof body.ttlSeconds === 'number' && Number.isFinite(body.ttlSeconds)) {
        requestedTtl = Math.min(MAX_SIGNED_URL_TTL_SECONDS, Math.max(1, Math.floor(body.ttlSeconds)))
      }
    } catch {
      // Optional body — default to 15 minutes
    }

    const access = await submissionWorkflowService.getAttachmentAccessUrl(user, id, requestedTtl)
    const mediaSlug = buildMediaSlugPath(access.attachment.id, access.attachment.createdAt)

    if (access.attachment.visibility === 'PUBLIC') {
      return {
        url: mediaSlug,
        expiresAt: null,
        expiresInSeconds: 0,
      }
    }

    const expiresAt = access.expiresAt ?? Math.floor(Date.now() / 1000) + requestedTtl
    const expiresInSeconds = Math.max(0, expiresAt - Math.floor(Date.now() / 1000))
    const url = `${mediaSlug}?token=${encodeURIComponent(access.token ?? '')}`

    return {
      url,
      expiresAt,
      expiresInSeconds,
    }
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

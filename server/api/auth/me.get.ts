import { getContainer, toHttpError } from '../../utils/container'

export default defineEventHandler(async (event) => {
  try {
    setResponseHeader(event, 'Cache-Control', 'no-store, no-cache, must-revalidate')
    const { authService } = await getContainer()
    const user = await authService.getSessionUser(event)
    return { user }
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

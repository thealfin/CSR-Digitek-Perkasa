import { ValidationError } from '../../domain/ports/CsrPorts'
import { getContainer, toHttpError } from '../../utils/container'
import { authRateLimiter, RateLimitExceededError } from '../../utils/rateLimiter'

export default defineEventHandler(async (event) => {
  try {
    const ip = getRequestIP(event, { xForwardedFor: true }) || 'unknown'
    authRateLimiter.consumeOrThrow(`login:${ip}`)

    const body = await readBody<{ email?: string; password?: string } | null>(event)
    if (!body || typeof body !== 'object') {
      throw new ValidationError('Body permintaan login tidak valid.')
    }

    const { authService } = await getContainer()
    const { user, token } = await authService.login({
      email: body.email ?? '',
      password: body.password ?? '',
    })

    authService.setSessionCookie(event, token)
    return { user }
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

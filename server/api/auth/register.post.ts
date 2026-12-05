import type { ApplicantType } from '../../../shared/types/csr'
import { ValidationError } from '../../domain/ports/CsrPorts'
import { getContainer, toHttpError } from '../../utils/container'
import { authRateLimiter, RateLimitExceededError } from '../../utils/rateLimiter'

export default defineEventHandler(async (event) => {
  try {
    const ip = getRequestIP(event, { xForwardedFor: true }) || 'unknown'
    authRateLimiter.consumeOrThrow(`register:${ip}`)

    const body = await readBody<{
      fullName?: string
      email?: string
      phone?: string
      password?: string
      applicantType?: ApplicantType
      organizationName?: string
    } | null>(event)

    if (!body || typeof body !== 'object') {
      throw new ValidationError('Body permintaan pendaftaran tidak valid.')
    }

    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : ''
    const organizationName =
      typeof body.organizationName === 'string' && body.organizationName.trim().length >= 2
        ? body.organizationName.trim()
        : fullName || 'Perorangan'

    const { authService } = await getContainer()
    const { user, token } = await authService.register({
      fullName,
      email: body.email ?? '',
      phone: body.phone ?? '',
      password: body.password ?? '',
      applicantType: (body.applicantType ?? 'PERORANGAN') as ApplicantType,
      organizationName,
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

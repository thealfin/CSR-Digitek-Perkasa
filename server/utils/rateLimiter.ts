import { DomainError } from '../domain/ports/CsrPorts'

export interface RateLimitResult {
  allowed: boolean
  remaining: number
  resetAt: number
  retryAfterSeconds: number
}

export class RateLimitExceededError extends DomainError {
  readonly retryAfterSeconds: number

  constructor(retryAfterSeconds: number) {
    super(
      `Terlalu banyak permintaan. Silakan coba lagi dalam ${retryAfterSeconds} detik.`,
      429,
      'RATE_LIMIT_EXCEEDED',
      { retryAfterSeconds },
    )
    this.retryAfterSeconds = retryAfterSeconds
  }
}

/**
 * Lightweight in-memory sliding-window rate limiter (PRD Section 9).
 * Protects auth (login/register) and community submission endpoints from spam/abuse.
 */
export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, number[]>()

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number,
  ) {}

  check(key: string, nowMs = Date.now()): RateLimitResult {
    const windowStart = nowMs - this.windowMs
    const timestamps = (this.buckets.get(key) ?? []).filter((ts) => ts > windowStart)

    if (timestamps.length >= this.maxRequests) {
      const oldest = timestamps[0] ?? nowMs
      const resetAt = oldest + this.windowMs
      const retryAfterSeconds = Math.max(1, Math.ceil((resetAt - nowMs) / 1000))
      this.buckets.set(key, timestamps)
      return {
        allowed: false,
        remaining: 0,
        resetAt,
        retryAfterSeconds,
      }
    }

    timestamps.push(nowMs)
    this.buckets.set(key, timestamps)
    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - timestamps.length),
      resetAt: nowMs + this.windowMs,
      retryAfterSeconds: 0,
    }
  }

  consumeOrThrow(key: string, nowMs = Date.now()): RateLimitResult {
    const result = this.check(key, nowMs)
    if (!result.allowed) {
      throw new RateLimitExceededError(result.retryAfterSeconds)
    }
    return result
  }

  reset(key?: string): void {
    if (key) {
      this.buckets.delete(key)
    } else {
      this.buckets.clear()
    }
  }
}

export const authRateLimiter = new SlidingWindowRateLimiter(20, 60_000) // 20 req / min per IP
export const submissionRateLimiter = new SlidingWindowRateLimiter(15, 60_000) // 15 req / min per user/IP

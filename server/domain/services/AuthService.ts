import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import type {
  ApplicantType,
  SessionUser,
  UserRole,
} from '../../../shared/types/csr'
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
  type StoredUserRecord,
  type UpdateUserProfileInput,
  type UserAccountPort,
} from '../ports/CsrPorts'

/**
 * Minimal structural interface compatible with H3Event in Nitro AND lightweight mocks in Vitest
 * without requiring a direct runtime import of transitive package `h3`.
 */
export interface HttpEventLike {
  node?: {
    req?: {
      headers?: Record<string, string | string[] | undefined>
      socket?: unknown
    }
    res?: {
      getHeader?: (name: string) => string | number | string[] | undefined
      setHeader?: (name: string, value: string | string[]) => unknown
    }
  }
}

function isHttpsRequest(event: HttpEventLike): boolean {
  const forwardedProto = event.node?.req?.headers?.['x-forwarded-proto']
  const protoStr = Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto
  if (typeof protoStr === 'string' && protoStr.split(',')[0]?.trim().toLowerCase() === 'https') {
    return true
  }
  const socket = event.node?.req?.socket as { encrypted?: boolean } | undefined
  return Boolean(socket?.encrypted)
}

function parseCookieHeader(cookieHeader: string | string[] | undefined): Record<string, string> {
  const raw = Array.isArray(cookieHeader) ? cookieHeader.join('; ') : cookieHeader ?? ''
  const result: Record<string, string> = {}
  if (!raw) return result
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=')
    if (idx <= 0) continue
    const key = part.slice(0, idx).trim()
    const val = part.slice(idx + 1).trim()
    if (key) {
      try {
        result[key] = decodeURIComponent(val)
      } catch {
        result[key] = val
      }
    }
  }
  return result
}

function appendSetCookieHeader(event: HttpEventLike, serializedCookie: string): void {
  const res = event.node?.res
  if (!res?.setHeader) return
  const existing = res.getHeader?.('Set-Cookie')
  if (!existing) {
    res.setHeader('Set-Cookie', serializedCookie)
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, serializedCookie])
  } else {
    res.setHeader('Set-Cookie', [String(existing), serializedCookie])
  }
}

export const SESSION_COOKIE_NAME = 'csr_session'
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7 // 7 days

export const DEMO_ADMIN_EMAIL =
  (process.env.CSR_SEED_ADMIN_EMAIL || 'admin@digitekperkasa.com').trim().toLowerCase()
export const DEMO_APPLICANT_EMAIL =
  (process.env.CSR_SEED_APPLICANT_EMAIL || 'pesantren@alhikmah.or.id').trim().toLowerCase()

const registerSchema = z.object({
  fullName: z.string().trim().min(3, 'Nama lengkap minimal 3 karakter').max(120),
  email: z.string().trim().email('Format email tidak valid').toLowerCase(),
  phone: z
    .string()
    .trim()
    .min(9, 'Nomor WhatsApp minimal 9 digit')
    .max(25)
    .regex(/^[+0-9\s-]+$/, 'Nomor WhatsApp hanya boleh berisi angka'),
  password: z.string().min(8, 'Password minimal 8 karakter').max(128),
  applicantType: z.enum([
    'PERORANGAN',
    'LEMBAGA_PENDIDIKAN',
    'PENGURUS_MASJID',
    'KOMUNITAS',
    'YAYASAN',
  ]),
  organizationName: z.string().trim().min(2, 'Nama lembaga/komunitas wajib diisi').max(160),
})

const loginSchema = z.object({
  email: z.string().trim().email('Format email tidak valid').toLowerCase(),
  password: z.string().min(1, 'Password wajib diisi'),
})

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(3).max(120).optional(),
  phone: z
    .string()
    .trim()
    .min(9)
    .max(25)
    .regex(/^[+0-9\s-]+$/)
    .optional(),
  applicantType: z
    .enum(['PERORANGAN', 'LEMBAGA_PENDIDIKAN', 'PENGURUS_MASJID', 'KOMUNITAS', 'YAYASAN'])
    .optional(),
  organizationName: z.string().trim().min(2).max(160).optional(),
})

export type RegisterInput = z.input<typeof registerSchema>
export type LoginInput = z.input<typeof loginSchema>

interface SessionPayload {
  uid: string
  role: UserRole
  iat: number
  exp: number
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  const derived = scryptSync(password, salt, 64).toString('hex')
  return `${salt}:${derived}`
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':')
  if (parts.length !== 2) return false
  const [salt, keyHex] = parts
  if (!salt || !keyHex) return false

  try {
    const keyBuf = Buffer.from(keyHex, 'hex')
    const derivedBuf = scryptSync(password, salt, 64)
    if (keyBuf.length !== derivedBuf.length) return false
    return timingSafeEqual(keyBuf, derivedBuf)
  } catch {
    return false
  }
}

export function toSessionUser(record: StoredUserRecord): SessionUser {
  return {
    id: record.id,
    fullName: record.fullName,
    email: record.email,
    phone: record.phone,
    role: record.role,
    applicantType: record.applicantType,
    organizationName: record.organizationName,
    isVerified: record.isVerified,
    isSuspended: record.isSuspended,
    createdAt: record.createdAt,
  }
}

function resolveNeonAuthOrigin(baseUrl: string): string {
  const configured = process.env.NUXT_PUBLIC_SITE_URL?.trim()
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, '')
  }
  try {
    return new URL(baseUrl).origin
  } catch {
    return 'http://localhost:3000'
  }
}

export async function neonAuthSignUp(
  baseUrl: string,
  input: { email: string; password: string; name: string },
): Promise<{ userId: string | null; alreadyExists: boolean; error?: string }> {
  const endpoint = `${baseUrl.replace(/\/+$/, '')}/sign-up/email`
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: resolveNeonAuthOrigin(baseUrl),
    },
    body: JSON.stringify({
      email: input.email.trim().toLowerCase(),
      password: input.password,
      name: input.name.trim(),
    }),
  })
  const data = (await res.json().catch(() => null)) as
    | { user?: { id?: string }; code?: string; message?: string }
    | null

  if (res.ok && data?.user?.id) {
    return { userId: data.user.id, alreadyExists: false }
  }
  const msg = String(data?.message || data?.code || '').toLowerCase()
  if (res.status === 422 || res.status === 409 || msg.includes('exist') || msg.includes('already')) {
    return { userId: null, alreadyExists: true }
  }
  return { userId: null, alreadyExists: false, error: data?.message || `HTTP ${res.status}` }
}

export async function neonAuthSignIn(
  baseUrl: string,
  input: { email: string; password: string },
): Promise<{ ok: boolean; userId?: string; status: number }> {
  const endpoint = `${baseUrl.replace(/\/+$/, '')}/sign-in/email`
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: resolveNeonAuthOrigin(baseUrl),
    },
    body: JSON.stringify({
      email: input.email.trim().toLowerCase(),
      password: input.password,
    }),
  })
  const data = (await res.json().catch(() => null)) as { user?: { id?: string } } | null
  return { ok: res.ok, userId: data?.user?.id, status: res.status }
}

/**
 * Single Responsibility Principle (SRP):
 * Handles Neon Auth (Managed Better Auth) + scrypt credential hashing,
 * HMAC-SHA256 signed HTTP-only session cookies, registration, login, and server-side RBAC guards.
 */
export class AuthService {
  constructor(
    private readonly userPort: UserAccountPort,
    private readonly sessionSecret: string,
    private readonly neonAuthBaseUrl?: string,
  ) {}

  createSessionToken(userId: string, role: UserRole, ttlSeconds = SESSION_TTL_SECONDS): string {
    const nowSec = Math.floor(Date.now() / 1000)
    const payload: SessionPayload = {
      uid: userId,
      role,
      iat: nowSec,
      exp: nowSec + ttlSeconds,
    }
    const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
    const signature = createHmac('sha256', this.sessionSecret)
      .update(encodedPayload)
      .digest('base64url')
    return `${encodedPayload}.${signature}`
  }

  verifySessionToken(token: string | null | undefined): SessionPayload | null {
    if (!token || typeof token !== 'string') return null
    const parts = token.split('.')
    if (parts.length !== 2) return null
    const [encodedPayload, providedSig] = parts
    if (!encodedPayload || !providedSig) return null

    const expectedSig = createHmac('sha256', this.sessionSecret)
      .update(encodedPayload)
      .digest('base64url')

    const providedBuf = Buffer.from(providedSig)
    const expectedBuf = Buffer.from(expectedSig)
    if (providedBuf.length !== expectedBuf.length || !timingSafeEqual(providedBuf, expectedBuf)) {
      return null
    }

    try {
      const payload = JSON.parse(
        Buffer.from(encodedPayload, 'base64url').toString('utf8'),
      ) as SessionPayload
      if (!payload?.uid || !payload?.exp) return null
      if (payload.exp < Math.floor(Date.now() / 1000)) return null
      return payload
    } catch {
      return null
    }
  }

  async register(rawInput: RegisterInput): Promise<{ user: SessionUser; token: string }> {
    const parsed = registerSchema.safeParse(rawInput)
    if (!parsed.success) {
      throw new ValidationError(
        'Data pendaftaran belum lengkap atau tidak valid.',
        parsed.error.flatten().fieldErrors,
      )
    }

    const data = parsed.data
    const existing = await this.userPort.findUserByEmail(data.email)
    if (existing) {
      throw new ConflictError('Email tersebut sudah terdaftar. Silakan masuk menggunakan akun Anda.')
    }

    let neonAuthUserId: string | null = null
    if (this.neonAuthBaseUrl) {
      const authRes = await neonAuthSignUp(this.neonAuthBaseUrl, {
        email: data.email,
        password: data.password,
        name: data.fullName,
      })
      if (authRes.alreadyExists) {
        throw new ConflictError('Email tersebut sudah terdaftar di layanan autentikasi.')
      }
      if (!authRes.userId) {
        throw new ValidationError(`Pendaftaran Neon Auth gagal: ${authRes.error || 'tidak diketahui'}`)
      }
      neonAuthUserId = authRes.userId
    }

    const created = await this.userPort.createUser({
      id: neonAuthUserId ?? randomUUID(),
      neonAuthUserId,
      fullName: data.fullName,
      email: data.email,
      phone: data.phone,
      passwordHash: hashPassword(data.password),
      role: 'APPLICANT',
      applicantType: data.applicantType as ApplicantType,
      organizationName: data.organizationName,
      isVerified: true,
    })

    const user = toSessionUser(created)
    const token = this.createSessionToken(user.id, user.role)
    return { user, token }
  }

  async login(rawInput: LoginInput): Promise<{ user: SessionUser; token: string }> {
    const parsed = loginSchema.safeParse(rawInput)
    if (!parsed.success) {
      throw new ValidationError('Email atau password tidak valid.', parsed.error.flatten().fieldErrors)
    }

    const existing = await this.userPort.findUserByEmail(parsed.data.email)
    if (!existing) {
      throw new UnauthorizedError('Email atau password yang Anda masukkan salah.')
    }

    if (this.neonAuthBaseUrl) {
      const authRes = await neonAuthSignIn(this.neonAuthBaseUrl, {
        email: parsed.data.email,
        password: parsed.data.password,
      })
      if (!authRes.ok) {
        throw new UnauthorizedError('Email atau password yang Anda masukkan salah.')
      }
      if (authRes.userId && existing.neonAuthUserId !== authRes.userId) {
        await this.userPort.linkNeonAuthUser(existing.id, authRes.userId)
      }
    } else if (!verifyPassword(parsed.data.password, existing.passwordHash)) {
      throw new UnauthorizedError('Email atau password yang Anda masukkan salah.')
    }

    if (existing.isSuspended) {
      throw new ForbiddenError('Akun Anda sedang ditangguhkan. Hubungi Tim CSR Digitek Perkasa.')
    }

    const user = toSessionUser(existing)
    const token = this.createSessionToken(user.id, user.role)
    return { user, token }
  }

  async getSessionUserFromToken(token: string | null | undefined): Promise<SessionUser | null> {
    const payload = this.verifySessionToken(token)
    if (!payload) return null
    const stored = await this.userPort.findUserById(payload.uid)
    if (!stored || stored.isSuspended) return null
    return toSessionUser(stored)
  }

  /**
   * Internal test helper for unit/integration suites.
   */
  async demoSwitchRole(role: UserRole): Promise<{ user: SessionUser | null; token: string | null }> {
    if (role === 'GUEST') {
      return { user: null, token: null }
    }

    const targetEmail = role === 'ADMIN' ? DEMO_ADMIN_EMAIL : DEMO_APPLICANT_EMAIL
    const stored = await this.userPort.findUserByEmail(targetEmail)
    if (!stored) {
      throw new NotFoundError(`Akun demo untuk peran ${role} tidak ditemukan di database.`)
    }
    const user = toSessionUser(stored)
    const token = this.createSessionToken(user.id, user.role)
    return { user, token }
  }

  async updateProfile(userId: string, rawInput: UpdateUserProfileInput): Promise<SessionUser> {
    const parsed = updateProfileSchema.safeParse(rawInput)
    if (!parsed.success) {
      throw new ValidationError('Data profil tidak valid.', parsed.error.flatten().fieldErrors)
    }
    const updated = await this.userPort.updateUserProfile(userId, parsed.data)
    return toSessionUser(updated)
  }

  // ============================================================================
  // HTTP Cookie & RBAC Guard Helpers (H3Event-compatible without direct h3 dep)
  // ============================================================================

  setSessionCookie(event: HttpEventLike, token: string): void {
    const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toUTCString()
    const parts = [
      `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
      'Path=/',
      'HttpOnly',
      'SameSite=Lax',
      `Max-Age=${SESSION_TTL_SECONDS}`,
      `Expires=${expiresAt}`,
    ]
    if (isHttpsRequest(event)) {
      parts.push('Secure')
    }
    appendSetCookieHeader(event, parts.join('; '))
  }

  clearSessionCookie(event: HttpEventLike): void {
    const parts = [
      `${SESSION_COOKIE_NAME}=`,
      'Path=/',
      'HttpOnly',
      'SameSite=Lax',
      'Max-Age=0',
      'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
    ]
    if (isHttpsRequest(event)) {
      parts.push('Secure')
    }
    appendSetCookieHeader(event, parts.join('; '))
  }

  async getSessionUser(event: HttpEventLike): Promise<SessionUser | null> {
    const cookies = parseCookieHeader(event.node?.req?.headers?.cookie)
    const token = cookies[SESSION_COOKIE_NAME]
    return await this.getSessionUserFromToken(token)
  }

  async requireSession(event: HttpEventLike): Promise<SessionUser> {
    const user = await this.getSessionUser(event)
    if (!user) {
      throw new UnauthorizedError('Silakan login terlebih dahulu untuk mengakses fitur ini.')
    }
    if (user.isSuspended) {
      throw new ForbiddenError('Akun Anda sedang ditangguhkan.')
    }
    return user
  }

  async requireAdmin(event: HttpEventLike): Promise<SessionUser> {
    const user = await this.requireSession(event)
    if (user.role !== 'ADMIN') {
      throw new ForbiddenError('Akses ditolak. Endpoint ini hanya untuk Admin Tim CSR Digitek.')
    }
    return user
  }
}

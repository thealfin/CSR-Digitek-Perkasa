import { randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { SESSION_COOKIE_NAME, type HttpEventLike } from '../server/domain/services/AuthService'
import { createContainer, type CsrContainer } from '../server/utils/container'

function createMockHttpEvent(opts?: {
  cookieHeader?: string
  forwardedProto?: string
  encryptedSocket?: boolean
}) {
  const responseHeaders: Record<string, string | string[]> = {}
  const event: HttpEventLike = {
    node: {
      req: {
        headers: {
          ...(opts?.cookieHeader ? { cookie: opts.cookieHeader } : {}),
          ...(opts?.forwardedProto ? { 'x-forwarded-proto': opts.forwardedProto } : {}),
        },
        socket: {
          encrypted: Boolean(opts?.encryptedSocket),
        },
      },
      res: {
        getHeader: (name: string) => responseHeaders[name.toLowerCase()],
        setHeader: (name: string, value: string | string[]) => {
          responseHeaders[name.toLowerCase()] = value
        },
      },
    },
  }

  return {
    event,
    getSetCookie: (): string => {
      const raw = responseHeaders['set-cookie']
      return Array.isArray(raw) ? raw.join('; ') : String(raw || '')
    },
  }
}

describe('Auth Session Cookie Persistence (Admin CSR & Pemohon)', () => {
  let tmpDir: string
  let dbPath: string
  let sharedSecret: string
  let adminPassword: string
  let applicantPassword: string
  let container: CsrContainer

  beforeEach(async () => {
    tmpDir = mkdtempSync(join(tmpdir(), 'csr-auth-session-test-'))
    dbPath = join(tmpDir, 'session-test.sqlite')
    sharedSecret = randomBytes(32).toString('hex')
    adminPassword = randomBytes(16).toString('hex')
    applicantPassword = randomBytes(16).toString('hex')

    container = await createContainer({
      dbPath,
      storageDir: tmpDir,
      sessionSecret: sharedSecret,
      signedUrlSecret: randomBytes(32).toString('hex'),
      seed: true,
      seedCredentials: {
        adminPassword,
        applicantPassword,
      },
      silentNotifier: true,
    })
  })

  afterEach(() => {
    container.close()
    try {
      rmSync(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })
    } catch {
      // On Windows, libsql may hold the WAL handle briefly after close()
    }
  })

  it('sets persistent 7-day HttpOnly cookie without Secure on HTTP localhost and preserves ADMIN session across reload/restarts', async () => {
    const { user, token } = await container.authService.login({
      email: 'admin@digitekperkasa.com',
      password: adminPassword,
    })
    expect(user.role).toBe('ADMIN')

    const { event: loginEvent, getSetCookie } = createMockHttpEvent()
    container.authService.setSessionCookie(loginEvent, token)

    const setCookie = getSetCookie()
    expect(setCookie).toContain(`${SESSION_COOKIE_NAME}=`)
    expect(setCookie).toContain('Path=/')
    expect(setCookie).toContain('HttpOnly')
    expect(setCookie).toContain('SameSite=Lax')
    expect(setCookie).toContain('Max-Age=604800')
    expect(setCookie).toContain('Expires=')
    expect(setCookie).not.toContain('Secure')

    // Extract raw cookie pair as browser would send back on refresh
    const cookiePair = setCookie.split(';')[0]!

    // Simulate a fresh server instance / Nitro HMR reload with same NUXT_SESSION_SECRET
    container.close()
    container = await createContainer({
      dbPath,
      storageDir: tmpDir,
      sessionSecret: sharedSecret,
      signedUrlSecret: randomBytes(32).toString('hex'),
      seed: false,
      silentNotifier: true,
    })

    const { event: refreshEvent } = createMockHttpEvent({ cookieHeader: cookiePair })
    const restoredAdmin = await container.authService.requireAdmin(refreshEvent)
    expect(restoredAdmin.id).toBe(user.id)
    expect(restoredAdmin.role).toBe('ADMIN')
  })

  it('preserves APPLICANT session across refresh and adds Secure flag automatically on HTTPS', async () => {
    const { user, token } = await container.authService.login({
      email: 'pesantren@alhikmah.or.id',
      password: applicantPassword,
    })
    expect(user.role).toBe('APPLICANT')

    const { event: httpsEvent, getSetCookie } = createMockHttpEvent({
      forwardedProto: 'https',
    })
    container.authService.setSessionCookie(httpsEvent, token)

    const setCookie = getSetCookie()
    expect(setCookie).toContain('HttpOnly')
    expect(setCookie).toContain('SameSite=Lax')
    expect(setCookie).toContain('Max-Age=604800')
    expect(setCookie).toContain('Secure')

    const cookiePair = setCookie.split(';')[0]!
    const { event: refreshEvent } = createMockHttpEvent({ cookieHeader: cookiePair })
    const restoredApplicant = await container.authService.requireSession(refreshEvent)
    expect(restoredApplicant.id).toBe(user.id)
    expect(restoredApplicant.role).toBe('APPLICANT')
  })

  it('clears cookie cleanly on logout with Max-Age=0 and epoch Expires', () => {
    const { event: logoutEvent, getSetCookie } = createMockHttpEvent({
      encryptedSocket: true,
    })
    container.authService.clearSessionCookie(logoutEvent)

    const setCookie = getSetCookie()
    expect(setCookie).toContain(`${SESSION_COOKIE_NAME}=`)
    expect(setCookie).toContain('Max-Age=0')
    expect(setCookie).toContain('Expires=Thu, 01 Jan 1970 00:00:00 GMT')
    expect(setCookie).toContain('HttpOnly')
    expect(setCookie).toContain('Secure')
  })
})

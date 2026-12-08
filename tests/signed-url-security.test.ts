import { randomBytes } from 'node:crypto'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  LocalFileStorageAdapter,
  MAX_SIGNED_URL_TTL_SECONDS,
  MAX_UPLOAD_SIZE_BYTES,
} from '../server/adapters/storage/LocalFileStorageAdapter'
import { ForbiddenError, ValidationError } from '../server/domain/ports/CsrPorts'
import { createContainer } from '../server/utils/container'

describe('File Storage Security: MIME Whitelist, 5 MB Limit & HMAC-SHA256 Signed URLs', () => {
  let tmpDir: string
  let adapter: LocalFileStorageAdapter

  beforeEach(() => {
    tmpDir = mkdtempSync(join(tmpdir(), 'csr-signed-url-test-'))
    adapter = new LocalFileStorageAdapter(tmpDir, randomBytes(32).toString('hex'))
  })

  afterEach(() => {
    rmSync(tmpDir, { recursive: true, force: true })
  })

  describe('MIME Whitelist & Storage Separation', () => {
    const allowedCases = [
      { filename: 'proposal.pdf', mimeType: 'application/pdf', expectedExt: '.pdf' },
      {
        filename: 'rab.docx',
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        expectedExt: '.docx',
      },
      { filename: 'foto-lapangan.jpg', mimeType: 'image/jpeg', expectedExt: '.jpg' },
      { filename: 'dokumentasi.png', mimeType: 'image/png', expectedExt: '.png' },
      { filename: 'banner.webp', mimeType: 'image/webp', expectedExt: '.webp' },
    ]

    it.each(allowedCases)(
      'accepts allowed MIME type $mimeType ($filename) and stores in separated bucket',
      async ({ filename, mimeType, expectedExt }) => {
        const payload = Buffer.from(`valid-content-for-${filename}`, 'utf8')
        const saved = await adapter.saveFile({
          buffer: payload,
          originalFilename: filename,
          mimeType,
          visibility: 'PRIVATE',
          folder: 'submissions/test-001',
        })

        expect(saved.fileKey.endsWith(expectedExt)).toBe(true)
        expect(saved.visibility).toBe('PRIVATE')
        expect(saved.publicUrl).toBeNull()
        expect(existsSync(resolve(tmpDir, 'private', saved.fileKey))).toBe(true)
        expect(existsSync(resolve(tmpDir, 'public', saved.fileKey))).toBe(false)

        const readBack = await adapter.readFile('PRIVATE', saved.fileKey)
        expect(readBack.equals(payload)).toBe(true)
      },
    )

    const disallowedCases = [
      { filename: 'malware.exe', mimeType: 'application/x-msdownload' },
      { filename: 'payload.html', mimeType: 'text/html' },
      { filename: 'xss.js', mimeType: 'text/javascript' },
      { filename: 'script.js', mimeType: 'application/javascript' },
      { filename: 'shell.sh', mimeType: 'application/x-sh' },
      { filename: 'vector.svg', mimeType: 'image/svg+xml' },
    ]

    it.each(disallowedCases)(
      'rejects disallowed MIME type $mimeType ($filename) with ValidationError',
      async ({ filename, mimeType }) => {
        await expect(
          adapter.saveFile({
            buffer: Buffer.from('suspicious-payload'),
            originalFilename: filename,
            mimeType,
            visibility: 'PRIVATE',
          }),
        ).rejects.toThrow(ValidationError)
      },
    )

    it('rejects empty upload buffers', async () => {
      await expect(
        adapter.saveFile({
          buffer: Buffer.alloc(0),
          originalFilename: 'empty.pdf',
          mimeType: 'application/pdf',
          visibility: 'PRIVATE',
        }),
      ).rejects.toThrow(ValidationError)
    })
  })

  describe('5 MB Max File Size Enforcement', () => {
    it('accepts a file at exactly 5 MB (MAX_UPLOAD_SIZE_BYTES)', async () => {
      const exact5Mb = Buffer.alloc(MAX_UPLOAD_SIZE_BYTES, 0x41)
      const saved = await adapter.saveFile({
        buffer: exact5Mb,
        originalFilename: 'exact-5mb.pdf',
        mimeType: 'application/pdf',
        visibility: 'PUBLIC',
        folder: 'records/size-test',
      })
      expect(saved.sizeBytes).toBe(MAX_UPLOAD_SIZE_BYTES)
      expect(saved.publicUrl).toBeTruthy()
    })

    it('rejects a file exceeding 5 MB (MAX_UPLOAD_SIZE_BYTES + 1) with ValidationError', async () => {
      const over5Mb = Buffer.alloc(MAX_UPLOAD_SIZE_BYTES + 1, 0x41)
      await expect(
        adapter.saveFile({
          buffer: over5Mb,
          originalFilename: 'too-large.pdf',
          mimeType: 'application/pdf',
          visibility: 'PRIVATE',
        }),
      ).rejects.toThrow(ValidationError)
    })
  })

  describe('HMAC-SHA256 Temporary Signed URL Generation & Verification', () => {
    it('generates and verifies a valid Temporary Signed URL bound to attachmentId and userId', () => {
      const signed = adapter.createSignedUrl('att-private-001', 'usr-app-001', 600)
      expect(signed.token).toBeTruthy()
      expect(signed.url).toContain('att-private-001')

      const verified = adapter.verifySignedToken(signed.token, 'att-private-001', 'usr-app-001')
      expect(verified.valid).toBe(true)
      expect(verified.attachmentId).toBe('att-private-001')
      expect(verified.userId).toBe('usr-app-001')
    })

    it('clamps requested TTL strictly to MAX_SIGNED_URL_TTL_SECONDS (15 minutes / 900s)', () => {
      const beforeSec = Math.floor(Date.now() / 1000)
      const signed = adapter.createSignedUrl('att-private-002', 'usr-app-001', 86400)
      const afterSec = Math.floor(Date.now() / 1000)

      expect(signed.expiresAt).toBeLessThanOrEqual(afterSec + MAX_SIGNED_URL_TTL_SECONDS)
      expect(signed.expiresAt).toBeGreaterThanOrEqual(beforeSec + MAX_SIGNED_URL_TTL_SECONDS)
    })

    it('rejects expired tokens', () => {
      const signed = adapter.createSignedUrl('att-private-003', 'usr-app-001', 60)
      const decoded = Buffer.from(signed.token, 'base64url').toString('utf8')
      const [attId, , userId] = decoded.split(':')

      // Create an adapter and forge an expired token using the real secret via fake Date.now
      const originalDateNow = Date.now
      try {
        Date.now = () => originalDateNow() - 10 * 60 * 1000 // 10 minutes in the past
        const expiredSigned = adapter.createSignedUrl(attId!, userId!, 60) // expired 9 minutes ago
        Date.now = originalDateNow

        const verified = adapter.verifySignedToken(expiredSigned.token, attId!, userId!)
        expect(verified.valid).toBe(false)
        expect(verified.reason).toMatch(/kedaluwarsa/i)
      } finally {
        Date.now = originalDateNow
      }
    })

    it('rejects tampered signature, tampered expiry, wrong attachmentId, and wrong userId', () => {
      const signed = adapter.createSignedUrl('att-private-004', 'usr-owner-001', 300)
      const decoded = Buffer.from(signed.token, 'base64url').toString('utf8')
      const [attId, exp, userId, sig] = decoded.split(':')

      // 1. Tampered signature
      const badSig = sig!.slice(0, -2) + (sig!.endsWith('AA') ? 'BB' : 'AA')
      const tamperedSigToken = Buffer.from(`${attId}:${exp}:${userId}:${badSig}`, 'utf8').toString('base64url')
      expect(adapter.verifySignedToken(tamperedSigToken, attId!, userId!).valid).toBe(false)

      // 2. Tampered expiry (trying to extend TTL without valid HMAC)
      const extendedExp = Number(exp) + 3600
      const tamperedExpToken = Buffer.from(`${attId}:${extendedExp}:${userId}:${sig}`, 'utf8').toString('base64url')
      expect(adapter.verifySignedToken(tamperedExpToken, attId!, userId!).valid).toBe(false)

      // 3. Wrong attachmentId
      expect(adapter.verifySignedToken(signed.token, 'att-other-999', userId!).valid).toBe(false)

      // 4. Wrong userId
      expect(adapter.verifySignedToken(signed.token, attId!, 'usr-attacker-999').valid).toBe(false)
    })
  })

  describe('SubmissionWorkflowService Private Attachment RBAC & Signed Token Enforcement', () => {
    it('enforces PRIVATE visibility on PROPOSAL/IDENTITY_DOC and blocks unauthorized access', async () => {
      const testApplicantPassword = randomBytes(16).toString('hex')
      const container = await createContainer({
        memory: true,
        storageDir: tmpDir,
        seed: true,
        seedCredentials: {
          adminPassword: randomBytes(16).toString('hex'),
          applicantPassword: testApplicantPassword,
        },
        silentNotifier: true,
      })

      try {
        const admin = (await container.authService.demoSwitchRole('ADMIN')).user!
        const owner = (await container.authService.demoSwitchRole('APPLICANT')).user!
        const otherApplicant = (
          await container.authService.register({
            fullName: 'H. Ridwan Lampung',
            email: 'dkm@masjidalfalah-lampung.or.id',
            phone: '081234567899',
            password: testApplicantPassword,
            applicantType: 'PENGURUS_MASJID',
            organizationName: 'DKM Masjid Al-Falah Bandar Lampung',
          })
        ).user

        const submission = await container.submissionWorkflowService.createSubmission(owner, {
          categoryCode: 'SARPRAS_ASSET',
          organizationName: 'Pesantren Al-Hikmah Bandung',
          title: 'Pengajuan Lab Komputer dengan Proposal Privat',
          background:
            'Proposal resmi berisi rincian data penerima dan dokumen identitas penanggung jawab lembaga.',
          location: 'Bandung',
          region: 'Kota Bandung',
          requestedAmountIdr: 30000000,
          requestedQuantity: 5,
          targetBeneficiaries: 100,
          submitImmediately: true,
        })

        // Even if caller asks for PUBLIC on PROPOSAL, service forces PRIVATE (UU PDP)
        const pdfBytes = Buffer.from('%PDF-1.4\n% Private Proposal Content\n%%EOF', 'utf8')
        const uploaded = await container.submissionWorkflowService.uploadSubmissionAttachment(
          owner,
          submission.id,
          {
            buffer: pdfBytes,
            originalFilename: 'proposal-rahasia.pdf',
            mimeType: 'application/pdf',
            kind: 'PROPOSAL',
            requestedVisibility: 'PUBLIC',
          },
        )
        expect(uploaded.visibility).toBe('PRIVATE')
        expect(uploaded.publicUrl).toBeNull()

        // Other applicant cannot request a signed URL
        await expect(
          container.submissionWorkflowService.getAttachmentAccessUrl(otherApplicant, uploaded.id),
        ).rejects.toThrow(ForbiddenError)

        // Owner & Admin can generate signed URLs and read bytes
        const ownerAccess = await container.submissionWorkflowService.getAttachmentAccessUrl(owner, uploaded.id)
        expect(ownerAccess.token).toBeTruthy()
        expect(ownerAccess.url).toMatch(/^\/media\/\d{2}\/\d{2}\/.*\?token=/)
        const ownerRead = await container.submissionWorkflowService.readAttachmentBySignedToken(
          uploaded.id,
          ownerAccess.token!,
          owner.id,
        )
        expect(ownerRead.buffer.equals(pdfBytes)).toBe(true)

        // Another user cannot reuse owner's token
        await expect(
          container.submissionWorkflowService.readAttachmentBySignedToken(
            uploaded.id,
            ownerAccess.token!,
            otherApplicant.id,
          ),
        ).rejects.toThrow(ForbiddenError)

        // Admin gets their own valid signed URL
        const adminAccess = await container.submissionWorkflowService.getAttachmentAccessUrl(admin, uploaded.id)
        const adminRead = await container.submissionWorkflowService.readAttachmentBySignedToken(
          uploaded.id,
          adminAccess.token!,
          admin.id,
        )
        expect(adminRead.buffer.equals(pdfBytes)).toBe(true)
      } finally {
        await container.close()
      }
    })
  })
})

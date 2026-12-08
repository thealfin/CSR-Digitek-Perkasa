import { randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { S3Client } from '@aws-sdk/client-s3'
import { describe, expect, it } from 'vitest'
import { createDrizzleDatabase } from '../database/index'
import { MAX_UPLOAD_SIZE_BYTES } from '../server/adapters/storage/LocalFileStorageAdapter'
import { R2FileStorageAdapter } from '../server/adapters/storage/R2FileStorageAdapter'
import { ForbiddenError, ValidationError } from '../server/domain/ports/CsrPorts'
import { createContainer } from '../server/utils/container'
import {
  buildMediaObjectKey,
  buildMediaSlugPath,
  getMediaDateParts,
} from '../shared/utils/mediaSlug'

function createInMemoryMockS3Client() {
  const objects = new Map<string, { body: Buffer; contentType?: string }>()

  const client = {
    send: async (command: { constructor?: { name?: string }; input?: Record<string, unknown> }) => {
      const cmdName = command.constructor?.name || ''
      const input = command.input || {}
      const key = String(input.Key || '')

      if (cmdName === 'PutObjectCommand') {
        const rawBody = input.Body as Buffer | Uint8Array
        objects.set(key, {
          body: Buffer.from(rawBody),
          contentType: typeof input.ContentType === 'string' ? input.ContentType : undefined,
        })
        return {}
      }

      if (cmdName === 'GetObjectCommand') {
        const entry = objects.get(key)
        if (!entry) {
          const err = new Error('NoSuchKey') as Error & { name: string }
          err.name = 'NoSuchKey'
          throw err
        }
        return {
          Body: {
            transformToByteArray: async () => new Uint8Array(entry.body),
            transformToWebStream: () =>
              new ReadableStream<Uint8Array>({
                start(controller) {
                  controller.enqueue(new Uint8Array(entry.body))
                  controller.close()
                },
              }),
          },
        }
      }

      if (cmdName === 'HeadObjectCommand') {
        const entry = objects.get(key)
        if (!entry) {
          const err = new Error('NotFound') as Error & { name: string }
          err.name = 'NotFound'
          throw err
        }
        return {
          ContentLength: entry.body.byteLength,
          ContentType: entry.contentType,
        }
      }

      if (cmdName === 'DeleteObjectCommand') {
        objects.delete(key)
        return {}
      }

      throw new Error(`Unsupported mock S3 command: ${cmdName}`)
    },
  }

  return {
    objects,
    client: client as unknown as S3Client,
  }
}

describe('R2 Storage Adapter, Media Slug Format & PostgreSQL Schema Constraints', () => {
  it('formats /media/{MM}/{DD}/{id} in WIB (UTC+7) cleanly', () => {
    // 2026-06-05T18:30:00Z = 2026-06-06T01:30:00+07:00 (WIB rolls to June 6)
    const parts = getMediaDateParts('2026-06-05T18:30:00.000Z')
    expect(parts).toEqual({ month: '06', day: '06' })

    const slug = buildMediaSlugPath('att-abc-123', '2026-06-05T18:30:00.000Z')
    expect(slug).toBe('/media/06/06/att-abc-123')

    const key = buildMediaObjectKey('uuid-999', 'pdf', '2026-12-03T08:00:00.000Z')
    expect(key).toBe('media/12/03/uuid-999.pdf')
  })

  it('stores, reads, deletes, and signs PRIVATE & PUBLIC files in separated R2 prefixes', async () => {
    const mock = createInMemoryMockS3Client()
    const adapter = new R2FileStorageAdapter({
      endpoint: 'https://example.r2.cloudflarestorage.com',
      accessKeyId: 'test-key',
      secretAccessKey: 'test-secret',
      bucket: 'csr-digitek-perkasa',
      signedUrlSecret: randomBytes(32).toString('hex'),
      client: mock.client,
    })

    const privatePayload = Buffer.from('%PDF-1.4\nPrivate CSR Document\n%%EOF', 'utf8')
    const savedPrivate = await adapter.saveFile({
      buffer: privatePayload,
      originalFilename: 'ktp-pengurus.pdf',
      mimeType: 'application/pdf',
      visibility: 'PRIVATE',
    })

    expect(savedPrivate.fileKey).toMatch(/^media\/\d{2}\/\d{2}\/.+\.pdf$/)
    expect(savedPrivate.publicUrl).toBeNull()
    expect(mock.objects.has(`private/${savedPrivate.fileKey}`)).toBe(true)
    expect(mock.objects.has(`public/${savedPrivate.fileKey}`)).toBe(false)

    const readBack = await adapter.readFile('PRIVATE', savedPrivate.fileKey)
    expect(readBack.equals(privatePayload)).toBe(true)

    const signed = adapter.createSignedUrl('att-r2-001', 'usr-001', 900)
    expect(signed.url).toMatch(/^\/media\/\d{2}\/\d{2}\/att-r2-001\?token=/)
    expect(adapter.verifySignedToken(signed.token, 'att-r2-001', 'usr-001').valid).toBe(true)
    expect(adapter.verifySignedToken(signed.token, 'att-r2-001', 'usr-attacker').valid).toBe(false)

    await adapter.deleteFile('PRIVATE', savedPrivate.fileKey)
    expect(mock.objects.has(`private/${savedPrivate.fileKey}`)).toBe(false)

    await expect(
      adapter.saveFile({
        buffer: Buffer.from('<script>alert(1)</script>'),
        originalFilename: 'evil.html',
        mimeType: 'text/html',
        visibility: 'PUBLIC',
      }),
    ).rejects.toThrow(ValidationError)
  })

  it('initializes all 11 PostgreSQL tables cleanly with 6-category CHECK and ON DELETE CASCADE', async () => {
    const conn = await createDrizzleDatabase({ memory: true })
    try {
      await conn.init()
      const tables = await conn.queryRaw<{ table_name: string }>(
        `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name`,
      )
      expect(tables).toHaveLength(11)

      // Valid user + STUDENT_SCHOLARSHIP record succeeds
      await conn.execRaw(`
        INSERT INTO users (id, neon_auth_user_id, full_name, email, phone, password_hash, role, created_at, updated_at)
        VALUES ('u1', 'na-1', 'Admin', 'a@b.c', '08123456789', 'h', 'ADMIN', '2026-01-01', '2026-01-01');
        INSERT INTO csr_records (id, category_code, title, description, region, year, status, total_beneficiaries, created_by, created_at, updated_at)
        VALUES ('r1', 'STUDENT_SCHOLARSHIP', 'Beasiswa S1 Lampung', 'Desc', 'Kota Bandar Lampung', 2026, 'PUBLISHED', 1, 'u1', '2026-01-01', '2026-01-01');
        INSERT INTO csr_student_scholarships (record_id, honorific, student_full_name, university_name, study_program, education_level, funding_type, amount_idr, semester_count, total_disbursed_idr, academic_period, scholarship_status)
        VALUES ('r1', 'Sdr.', 'Budi Santoso', 'UNILA', 'Ilmu Komputer', 'S1', 'PER_SEMESTER', 4000000, 4, 16000000, '2026', 'AKTIF');
      `)

      // Invalid category is rejected by CHECK constraint
      await expect(
        conn.execRaw(`
          INSERT INTO csr_records (id, category_code, title, description, region, year, status, total_beneficiaries, created_by, created_at, updated_at)
          VALUES ('r-bad', 'INVALID_CATEGORY', 'Bad', 'Desc', 'Kota Metro', 2026, 'PUBLISHED', 1, 'u1', '2026-01-01', '2026-01-01');
        `),
      ).rejects.toThrow()

      // Deleting parent csr_records cascades to child detail table
      await conn.execRaw(`DELETE FROM csr_records WHERE id = 'r1'`)
      const remaining = await conn.queryRaw<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt FROM csr_student_scholarships WHERE record_id = 'r1'`,
      )
      expect(Number(remaining[0]?.cnt)).toBe(0)
    } finally {
      await conn.close()
    }
  })

  it('verifies HeadObject size limits, streams objects, and enforces HMAC uploadToken ownership', async () => {
    const mock = createInMemoryMockS3Client()
    const adapter = new R2FileStorageAdapter({
      endpoint: 'https://example.r2.cloudflarestorage.com',
      accessKeyId: 'test-key',
      secretAccessKey: 'test-secret',
      bucket: 'csr-digitek-perkasa',
      signedUrlSecret: randomBytes(32).toString('hex'),
      client: mock.client,
    })

    // 1. Streamed read
    const payload = Buffer.from('streamed-r2-bytes-content', 'utf8')
    const saved = await adapter.saveFile({
      buffer: payload,
      originalFilename: 'dokumen.pdf',
      mimeType: 'application/pdf',
      visibility: 'PUBLIC',
    })
    const stream = await adapter.readFileStream('PUBLIC', saved.fileKey)
    const reader = stream.getReader()
    const chunks: Uint8Array[] = []
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      if (value) chunks.push(value)
    }
    expect(Buffer.concat(chunks).equals(payload)).toBe(true)

    // 2. HeadObject verification & oversized auto-cleanup
    const verified = await adapter.verifyUploadedObject('PUBLIC', saved.fileKey)
    expect(verified.sizeBytes).toBe(payload.byteLength)

    const oversizedKey = 'media/12/05/too-big.pdf'
    mock.objects.set(`private/${oversizedKey}`, {
      body: Buffer.alloc(MAX_UPLOAD_SIZE_BYTES + 10, 0x42),
      contentType: 'application/pdf',
    })
    await expect(adapter.verifyUploadedObject('PRIVATE', oversizedKey)).rejects.toThrow(
      ValidationError,
    )
    // Oversized object is immediately deleted from R2
    expect(mock.objects.has(`private/${oversizedKey}`)).toBe(false)

    // 3. Upload token HMAC binding to userId
    const token = adapter.signUploadToken({
      userId: 'usr-admin-001',
      fileKey: saved.fileKey,
      visibility: 'PUBLIC',
      kind: 'PUBLIC_DOC',
      ownerType: 'RECORD',
      originalFilename: 'dokumen.pdf',
      mimeType: 'application/pdf',
    })
    const parsed = adapter.verifyUploadToken(token, 'usr-admin-001')
    expect(parsed.fileKey).toBe(saved.fileKey)
    expect(() => adapter.verifyUploadToken(token, 'usr-other-999')).toThrow(ForbiddenError)
  })

  it('cleans up stored attachment files when Admin deletes a CSR record (zero orphan objects)', async () => {
    const tmpDir = mkdtempSync(join(tmpdir(), 'csr-orphan-cleanup-test-'))
    const container = await createContainer({
      memory: true,
      storageDir: tmpDir,
      seed: true,
      seedCredentials: {
        adminPassword: randomBytes(16).toString('hex'),
        applicantPassword: randomBytes(16).toString('hex'),
      },
      silentNotifier: true,
    })

    try {
      const admin = (await container.authService.demoSwitchRole('ADMIN')).user!
      const record = await container.adminService.createRecord(admin, {
        categoryCode: 'STUDENT_SCHOLARSHIP',
        title: 'Beasiswa Uji Pembersihan Objek',
        description: 'Pengujian penghapusan berkas foto saat data penyaluran dihapus oleh admin.',
        region: 'Kota Bandung',
        year: 2026,
        status: 'PUBLISHED',
        totalBeneficiaries: 1,
        detail: {
          honorific: 'Sdr.',
          studentFullName: 'Fajar Nugroho',
          universityName: 'ITB',
          studyProgram: 'Informatika',
          educationLevel: 'S1',
          fundingType: 'LUMP_SUM',
          amountIdr: 5000000,
          semesterCount: 1,
          academicPeriod: '2026',
          scholarshipStatus: 'AKTIF',
        },
      })

      const photo = await container.adminService.uploadPublicRecordPhoto(admin, record.id, {
        buffer: Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
          'base64',
        ),
        originalFilename: 'beasiswa-foto.png',
        mimeType: 'image/png',
      })

      // Before delete: file exists in storage
      const bytesBefore = await container.storage.readFile('PUBLIC', photo.fileKey)
      expect(bytesBefore.byteLength).toBeGreaterThan(0)

      // Delete record -> attachment file must be removed from storage
      await container.adminService.deleteRecord(admin, record.id)
      await expect(container.storage.readFile('PUBLIC', photo.fileKey)).rejects.toThrow()
    } finally {
      await container.close()
      rmSync(tmpDir, { recursive: true, force: true })
    }
  })
})

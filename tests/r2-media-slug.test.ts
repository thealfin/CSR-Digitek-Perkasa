import { randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { S3Client } from '@aws-sdk/client-s3'
import { describe, expect, it } from 'vitest'
import { createDrizzleDatabase } from '../database/index'
import { R2FileStorageAdapter } from '../server/adapters/storage/R2FileStorageAdapter'
import { ValidationError } from '../server/domain/ports/CsrPorts'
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
          },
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

describe('R2 Storage Adapter, Media Slug Format & SQLite Baseline PRAGMAs', () => {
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

  it('applies mandatory SQLite baseline PRAGMAs on local file database (WAL, foreign_keys, busy_timeout)', async () => {
    const tmpDir = mkdtempSync(join(tmpdir(), 'csr-sqlite-pragma-test-'))
    const dbPath = join(tmpDir, 'pragma-check.sqlite')
    const conn = createDrizzleDatabase({ dbPath })
    try {
      await conn.init()
      const journalMode = await conn.client.execute('PRAGMA journal_mode')
      const foreignKeys = await conn.client.execute('PRAGMA foreign_keys')
      const busyTimeout = await conn.client.execute('PRAGMA busy_timeout')

      expect(String(journalMode.rows[0]?.[0]).toLowerCase()).toBe('wal')
      expect(Number(foreignKeys.rows[0]?.[0])).toBe(1)
      expect(Number(busyTimeout.rows[0]?.[0])).toBeGreaterThanOrEqual(5000)
    } finally {
      conn.close()
      try {
        rmSync(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })
      } catch {
        // On Windows, libsql may release the WAL file handle asynchronously
      }
    }
  })
})

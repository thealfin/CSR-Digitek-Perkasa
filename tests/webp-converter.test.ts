import { randomBytes } from 'node:crypto'
import type { S3Client } from '@aws-sdk/client-s3'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import {
  isConvertibleImageFile,
  isLargePdfFile,
  LARGE_PDF_THRESHOLD_BYTES,
  replaceFilenameExtensionWithWebp as replaceClientExtWithWebp,
} from '../app/utils/mediaConverter'
import { R2FileStorageAdapter } from '../server/adapters/storage/R2FileStorageAdapter'
import {
  convertImageBufferToWebp,
  replaceFilenameExtensionWithWebp,
} from '../server/utils/webpConverter'

function isValidWebpHeader(buf: Buffer): boolean {
  return (
    buf.byteLength >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  )
}

function createMockS3() {
  const objects = new Map<string, { body: Buffer; contentType?: string }>()
  const client = {
    send: async (command: { constructor?: { name?: string }; input?: Record<string, unknown> }) => {
      const cmdName = command.constructor?.name || ''
      const input = command.input || {}
      const key = String(input.Key || '')

      if (cmdName === 'PutObjectCommand') {
        objects.set(key, {
          body: Buffer.from(input.Body as Buffer | Uint8Array),
          contentType: typeof input.ContentType === 'string' ? input.ContentType : undefined,
        })
        return {}
      }
      if (cmdName === 'GetObjectCommand') {
        const entry = objects.get(key)
        if (!entry) throw Object.assign(new Error('NoSuchKey'), { name: 'NoSuchKey' })
        return {
          Body: {
            transformToByteArray: async () => new Uint8Array(entry.body),
          },
        }
      }
      return {}
    },
  }
  return { objects, client: client as unknown as S3Client }
}

describe('WebP Media Conversion Pipeline (Server Sharp & Client Rules)', () => {
  it('converts real PNG and JPEG buffers into smaller valid WebP images with .webp filename', async () => {
    const rawPng = await sharp({
      create: {
        width: 800,
        height: 600,
        channels: 4,
        background: { r: 13, g: 22, b: 48, alpha: 1 },
      },
    })
      .png({ compressionLevel: 0 })
      .toBuffer()

    const pngResult = await convertImageBufferToWebp(rawPng, 'image/png', 'foto-lapangan.PNG')
    expect(pngResult.converted).toBe(true)
    expect(pngResult.mimeType).toBe('image/webp')
    expect(pngResult.originalFilename).toBe('foto-lapangan.webp')
    expect(isValidWebpHeader(pngResult.buffer)).toBe(true)
    expect(pngResult.buffer.byteLength).toBeLessThan(rawPng.byteLength)

    const rawJpeg = await sharp({
      create: {
        width: 640,
        height: 480,
        channels: 3,
        background: { r: 2, g: 132, b: 199 },
      },
    })
      .jpeg({ quality: 95 })
      .toBuffer()

    const jpgResult = await convertImageBufferToWebp(rawJpeg, 'image/jpeg', 'bukti-cair.jpg')
    expect(jpgResult.converted).toBe(true)
    expect(jpgResult.mimeType).toBe('image/webp')
    expect(jpgResult.originalFilename).toBe('bukti-cair.webp')
    expect(isValidWebpHeader(jpgResult.buffer)).toBe(true)
  })

  it('safely passes through non-PNG/JPEG files and falls back gracefully on invalid synthetic buffers', async () => {
    const pdfBuf = Buffer.from('%PDF-1.4\nhello\n%%EOF', 'utf8')
    const pdfRes = await convertImageBufferToWebp(pdfBuf, 'application/pdf', 'proposal.pdf')
    expect(pdfRes.converted).toBe(false)
    expect(pdfRes.mimeType).toBe('application/pdf')
    expect(pdfRes.originalFilename).toBe('proposal.pdf')
    expect(pdfRes.buffer.equals(pdfBuf)).toBe(true)

    const syntheticPng = Buffer.from('not-a-real-png-buffer', 'utf8')
    const fallbackRes = await convertImageBufferToWebp(syntheticPng, 'image/png', 'dummy.png')
    expect(fallbackRes.converted).toBe(false)
    expect(fallbackRes.mimeType).toBe('image/png')
    expect(fallbackRes.originalFilename).toBe('dummy.png')
    expect(fallbackRes.buffer.equals(syntheticPng)).toBe(true)
  })

  it('stores valid PNG uploads in R2FileStorageAdapter.saveFile() as WebP with image/webp ContentType', async () => {
    const mock = createMockS3()
    const adapter = new R2FileStorageAdapter({
      endpoint: 'https://example.r2.cloudflarestorage.com',
      accessKeyId: 'test-key',
      secretAccessKey: 'test-secret',
      bucket: 'csr-digitek-perkasa',
      signedUrlSecret: randomBytes(32).toString('hex'),
      client: mock.client,
    })

    const validPng = await sharp({
      create: {
        width: 320,
        height: 240,
        channels: 4,
        background: { r: 0, g: 229, b: 255, alpha: 1 },
      },
    })
      .png()
      .toBuffer()

    const saved = await adapter.saveFile({
      buffer: validPng,
      originalFilename: 'dokumentasi-sarpras.png',
      mimeType: 'image/png',
      visibility: 'PUBLIC',
    })

    expect(saved.mimeType).toBe('image/webp')
    expect(saved.originalFilename).toBe('dokumentasi-sarpras.webp')
    expect(saved.fileKey).toMatch(/^media\/\d{2}\/\d{2}\/.+\.webp$/)

    const stored = mock.objects.get(`public/${saved.fileKey}`)
    expect(stored).toBeDefined()
    expect(stored?.contentType).toBe('image/webp')
    expect(isValidWebpHeader(stored!.body)).toBe(true)
  })

  it('evaluates client conversion predicates and filename replacement rules accurately', () => {
    expect(LARGE_PDF_THRESHOLD_BYTES).toBe(1024 * 1024)
    expect(replaceFilenameExtensionWithWebp('scan.berkas.JPG')).toBe('scan.berkas.webp')
    expect(replaceClientExtWithWebp('proposal-besar.pdf')).toBe('proposal-besar.webp')

    expect(isConvertibleImageFile({ name: 'a.png', type: 'image/png' })).toBe(true)
    expect(isConvertibleImageFile({ name: 'b.JPG', type: '' })).toBe(true)
    expect(isConvertibleImageFile({ name: 'c.webp', type: 'image/webp' })).toBe(false)
    expect(isConvertibleImageFile({ name: 'd.pdf', type: 'application/pdf' })).toBe(false)

    expect(
      isLargePdfFile({
        name: 'scan.pdf',
        type: 'application/pdf',
        size: LARGE_PDF_THRESHOLD_BYTES + 1,
      }),
    ).toBe(true)
    expect(
      isLargePdfFile({
        name: 'ringkas.pdf',
        type: 'application/pdf',
        size: LARGE_PDF_THRESHOLD_BYTES,
      }),
    ).toBe(false)
    expect(
      isLargePdfFile({
        name: 'proposal.docx',
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        size: 3 * 1024 * 1024,
      }),
    ).toBe(false)
  })
})

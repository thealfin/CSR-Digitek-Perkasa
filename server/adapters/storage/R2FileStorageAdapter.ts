import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import { extname } from 'node:path'
import { Readable } from 'node:stream'
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import type { AttachmentVisibility } from '../../../shared/types/csr'
import { buildMediaObjectKey, buildMediaSlugPath } from '../../../shared/utils/mediaSlug'
import {
  ForbiddenError,
  NotFoundError,
  ValidationError,
  type FileStoragePort,
  type PresignedUploadInput,
  type PresignedUploadResult,
  type SavedFileResult,
  type SaveFileInput,
  type SignedTokenVerification,
  type SignedUrlResult,
  type UploadTokenPayload,
} from '../../domain/ports/CsrPorts'
import {
  ALLOWED_MIME_TYPES,
  MAX_SIGNED_URL_TTL_SECONDS,
  MAX_UPLOAD_SIZE_BYTES,
} from './LocalFileStorageAdapter'
import { convertImageBufferToWebp } from '../../utils/webpConverter'

const MIME_TO_EXTENSION: Record<string, string> = {
  'application/pdf': '.pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
}

export interface R2StorageConfig {
  endpoint: string
  accessKeyId: string
  secretAccessKey: string
  bucket: string
  signedUrlSecret: string
  client?: S3Client
}

async function streamToBuffer(body: unknown): Promise<Buffer> {
  if (!body) return Buffer.alloc(0)
  if (Buffer.isBuffer(body)) return body
  if (body instanceof Uint8Array) return Buffer.from(body)
  if (typeof (body as { transformToByteArray?: () => Promise<Uint8Array> }).transformToByteArray === 'function') {
    const bytes = await (body as { transformToByteArray: () => Promise<Uint8Array> }).transformToByteArray()
    return Buffer.from(bytes)
  }
  const chunks: Buffer[] = []
  for await (const chunk of body as AsyncIterable<Uint8Array | string>) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : Buffer.from(chunk))
  }
  return Buffer.concat(chunks)
}

/**
 * Cloudflare R2 (S3-compatible) adapter implementing FileStoragePort.
 * Stores objects cleanly under `public/media/{MM}/{DD}/{uuid}.{ext}` and
 * `private/media/{MM}/{DD}/{uuid}.{ext}` while enforcing UU PDP MIME/size checks
 * and HMAC-SHA256 15-minute signed tokens for private media access.
 */
export class R2FileStorageAdapter implements FileStoragePort {
  readonly supportsDirectUpload = true
  private readonly s3: S3Client
  private readonly bucket: string
  private readonly signedUrlSecret: string

  constructor(config: R2StorageConfig) {
    this.bucket = config.bucket
    this.signedUrlSecret = config.signedUrlSecret
    this.s3 =
      config.client ??
      new S3Client({
        region: 'auto',
        endpoint: config.endpoint,
        credentials: {
          accessKeyId: config.accessKeyId,
          secretAccessKey: config.secretAccessKey,
        },
        requestChecksumCalculation: 'WHEN_REQUIRED',
        responseChecksumValidation: 'WHEN_REQUIRED',
      })
  }

  private toR2Key(visibility: AttachmentVisibility, fileKey: string): string {
    const cleanKey = fileKey.replace(/^\/+/, '').replace(/\.\./g, '')
    const prefix = visibility === 'PUBLIC' ? 'public' : 'private'
    if (cleanKey.startsWith(`${prefix}/`)) return cleanKey
    return `${prefix}/${cleanKey}`
  }

  async saveFile(input: SaveFileInput): Promise<SavedFileResult> {
    if (!ALLOWED_MIME_TYPES.has(input.mimeType)) {
      throw new ValidationError(
        `Tipe berkas tidak diizinkan (${input.mimeType}). Hanya PDF, DOCX, JPG, PNG, dan WebP yang diperbolehkan.`,
      )
    }

    if (!input.buffer || input.buffer.byteLength === 0) {
      throw new ValidationError('Berkas unggahan kosong.')
    }

    if (input.buffer.byteLength > MAX_UPLOAD_SIZE_BYTES) {
      throw new ValidationError(
        `Ukuran berkas melebihi batas maksimal 5 MB (${(input.buffer.byteLength / (1024 * 1024)).toFixed(2)} MB).`,
      )
    }

    const optimized = await convertImageBufferToWebp(
      input.buffer,
      input.mimeType,
      input.originalFilename,
    )

    const expectedExt =
      MIME_TO_EXTENSION[optimized.mimeType] || extname(optimized.originalFilename) || '.bin'
    const fileId = randomUUID()
    const fileKey = buildMediaObjectKey(fileId, expectedExt)
    const r2Key = this.toR2Key(input.visibility, fileKey)

    await this.s3.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: r2Key,
        Body: optimized.buffer,
        ContentType: optimized.mimeType,
      }),
    )

    return {
      fileKey,
      sizeBytes: optimized.buffer.byteLength,
      mimeType: optimized.mimeType,
      originalFilename: optimized.originalFilename,
      visibility: input.visibility,
      publicUrl: input.visibility === 'PUBLIC' ? this.getPublicUrl(fileKey) : null,
    }
  }

  async readFile(visibility: AttachmentVisibility, fileKey: string): Promise<Buffer> {
    const r2Key = this.toR2Key(visibility, fileKey)
    try {
      const response = await this.s3.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: r2Key,
        }),
      )
      return await streamToBuffer(response.Body)
    } catch (err: unknown) {
      const code = (err as { name?: string; $metadata?: { httpStatusCode?: number } })?.name
      const status = (err as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode
      if (code === 'NoSuchKey' || code === 'NotFound' || status === 404) {
        throw new NotFoundError('Berkas tidak ditemukan pada penyimpanan Cloudflare R2.')
      }
      throw err
    }
  }

  async readFileStream(
    visibility: AttachmentVisibility,
    fileKey: string,
  ): Promise<ReadableStream<Uint8Array>> {
    const r2Key = this.toR2Key(visibility, fileKey)
    try {
      const response = await this.s3.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: r2Key,
        }),
      )
      const body = response.Body as
        | {
            transformToWebStream?: () => ReadableStream<Uint8Array>
            transformToByteArray?: () => Promise<Uint8Array>
          }
        | Readable
        | Buffer
        | Uint8Array
        | undefined

      if (!body) {
        throw new NotFoundError('Konten berkas pada Cloudflare R2 kosong.')
      }
      if (typeof (body as { transformToWebStream?: () => ReadableStream<Uint8Array> }).transformToWebStream === 'function') {
        return (body as { transformToWebStream: () => ReadableStream<Uint8Array> }).transformToWebStream()
      }
      if (body instanceof Readable) {
        return Readable.toWeb(body) as ReadableStream<Uint8Array>
      }
      const buf = await streamToBuffer(body)
      return new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new Uint8Array(buf))
          controller.close()
        },
      })
    } catch (err: unknown) {
      if (err instanceof NotFoundError) throw err
      const code = (err as { name?: string; $metadata?: { httpStatusCode?: number } })?.name
      const status = (err as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode
      if (code === 'NoSuchKey' || code === 'NotFound' || status === 404) {
        throw new NotFoundError('Berkas tidak ditemukan pada penyimpanan Cloudflare R2.')
      }
      throw err
    }
  }

  async createPresignedUpload(input: PresignedUploadInput): Promise<PresignedUploadResult> {
    if (!ALLOWED_MIME_TYPES.has(input.mimeType)) {
      throw new ValidationError(
        `Tipe berkas tidak diizinkan (${input.mimeType}). Hanya PDF, DOCX, JPG, PNG, dan WebP yang diperbolehkan.`,
      )
    }
    if (!Number.isFinite(input.sizeBytes) || input.sizeBytes <= 0) {
      throw new ValidationError('Ukuran berkas unggahan tidak valid atau kosong.')
    }
    if (input.sizeBytes > MAX_UPLOAD_SIZE_BYTES) {
      throw new ValidationError(
        `Ukuran berkas melebihi batas maksimal 5 MB (${(input.sizeBytes / (1024 * 1024)).toFixed(2)} MB).`,
      )
    }

    const expectedExt = MIME_TO_EXTENSION[input.mimeType] || extname(input.originalFilename) || '.bin'
    const fileId = randomUUID()
    const fileKey = buildMediaObjectKey(fileId, expectedExt)
    const r2Key = this.toR2Key(input.visibility, fileKey)
    const ttlSeconds = 300 // 5 minutes for browser PUT
    const expiresAt = Math.floor(Date.now() / 1000) + ttlSeconds

    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: r2Key,
      ContentType: input.mimeType,
    })

    const uploadUrl = await getSignedUrl(this.s3, command, { expiresIn: ttlSeconds })
    const uploadToken = this.signUploadToken(
      {
        userId: input.userId,
        fileKey,
        visibility: input.visibility,
        kind: input.kind,
        ownerType: input.ownerType,
        originalFilename: input.originalFilename,
        mimeType: input.mimeType,
      },
      600,
    )

    return {
      uploadUrl,
      method: 'PUT',
      headers: {
        'Content-Type': input.mimeType,
      },
      fileKey,
      uploadToken,
      expiresAt,
    }
  }

  async verifyUploadedObject(
    visibility: AttachmentVisibility,
    fileKey: string,
  ): Promise<{ sizeBytes: number; contentType?: string }> {
    const r2Key = this.toR2Key(visibility, fileKey)
    try {
      const head = await this.s3.send(
        new HeadObjectCommand({
          Bucket: this.bucket,
          Key: r2Key,
        }),
      )
      const sizeBytes = Number(head.ContentLength ?? 0)
      if (sizeBytes <= 0) {
        await this.deleteFile(visibility, fileKey)
        throw new ValidationError('Berkas yang diunggah ke Cloudflare R2 kosong.')
      }
      if (sizeBytes > MAX_UPLOAD_SIZE_BYTES) {
        await this.deleteFile(visibility, fileKey)
        throw new ValidationError(
          `Ukuran berkas (${(sizeBytes / (1024 * 1024)).toFixed(2)} MB) melebihi batas maksimal 5 MB dan telah dibatalkan.`,
        )
      }
      return {
        sizeBytes,
        contentType: head.ContentType,
      }
    } catch (err: unknown) {
      if (err instanceof ValidationError) throw err
      const code = (err as { name?: string; $metadata?: { httpStatusCode?: number } })?.name
      const status = (err as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode
      if (code === 'NotFound' || code === 'NoSuchKey' || status === 404) {
        throw new ValidationError(
          'Berkas belum selesai diunggah ke Cloudflare R2. Silakan coba kirim ulang.',
        )
      }
      throw err
    }
  }

  signUploadToken(payload: Omit<UploadTokenPayload, 'exp'>, ttlSeconds = 600): string {
    const exp = Math.floor(Date.now() / 1000) + Math.min(900, Math.max(30, ttlSeconds))
    const encodedPayload = Buffer.from(JSON.stringify({ ...payload, exp }), 'utf8').toString('base64url')
    const sig = createHmac('sha256', this.signedUrlSecret)
      .update(`upload:${encodedPayload}`)
      .digest('base64url')
    return `${encodedPayload}.${sig}`
  }

  verifyUploadToken(token: string, expectedUserId: string): UploadTokenPayload {
    if (!token || typeof token !== 'string' || !token.includes('.')) {
      throw new ValidationError('Token unggahan berkas tidak valid.')
    }
    const [encodedPayload, providedSig] = token.split('.')
    if (!encodedPayload || !providedSig) {
      throw new ValidationError('Struktur token unggahan berkas tidak lengkap.')
    }
    const expectedSig = createHmac('sha256', this.signedUrlSecret)
      .update(`upload:${encodedPayload}`)
      .digest('base64url')
    const providedBuf = Buffer.from(providedSig)
    const expectedBuf = Buffer.from(expectedSig)
    if (providedBuf.length !== expectedBuf.length || !timingSafeEqual(providedBuf, expectedBuf)) {
      throw new ForbiddenError('Tanda tangan token unggahan berkas tidak sah.')
    }
    let parsed: UploadTokenPayload
    try {
      parsed = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as UploadTokenPayload
    } catch {
      throw new ValidationError('Payload token unggahan berkas rusak.')
    }
    if (parsed.userId !== expectedUserId) {
      throw new ForbiddenError('Token unggahan berkas bukan milik akun Anda.')
    }
    if (!Number.isFinite(parsed.exp) || parsed.exp < Math.floor(Date.now() / 1000)) {
      throw new ValidationError('Token unggahan berkas telah kedaluwarsa. Silakan unggah ulang.')
    }
    return parsed
  }

  async deleteFile(visibility: AttachmentVisibility, fileKey: string): Promise<void> {
    const r2Key = this.toR2Key(visibility, fileKey)
    try {
      await this.s3.send(
        new DeleteObjectCommand({
          Bucket: this.bucket,
          Key: r2Key,
        }),
      )
    } catch {
      // Ignore missing objects on cleanup
    }
  }

  getPublicUrl(fileKey: string): string {
    return `/api/uploads/public/${encodeURIComponent(fileKey)}`
  }

  createSignedUrl(
    attachmentId: string,
    userId: string,
    ttlSeconds = MAX_SIGNED_URL_TTL_SECONDS,
  ): SignedUrlResult {
    const clampedTtl = Math.min(Math.max(1, Math.floor(ttlSeconds)), MAX_SIGNED_URL_TTL_SECONDS)
    const expiresAt = Math.floor(Date.now() / 1000) + clampedTtl
    const payload = `${attachmentId}:${expiresAt}:${userId}`
    const sig = createHmac('sha256', this.signedUrlSecret).update(payload).digest('base64url')
    const token = Buffer.from(`${payload}:${sig}`, 'utf8').toString('base64url')

    return {
      token,
      expiresAt,
      url: `${buildMediaSlugPath(attachmentId)}?token=${encodeURIComponent(token)}`,
    }
  }

  verifySignedToken(
    token: string,
    expectedAttachmentId: string,
    expectedUserId?: string,
  ): SignedTokenVerification {
    if (!token || typeof token !== 'string') {
      return { valid: false, reason: 'Token tanda tangan kosong.' }
    }

    let decoded: string
    try {
      decoded = Buffer.from(token, 'base64url').toString('utf8')
    } catch {
      return { valid: false, reason: 'Format token tidak valid.' }
    }

    const parts = decoded.split(':')
    if (parts.length !== 4) {
      return { valid: false, reason: 'Struktur token tidak valid.' }
    }

    const [attachmentId, expStr, userId, providedSig] = parts
    if (!attachmentId || !expStr || !userId || !providedSig) {
      return { valid: false, reason: 'Payload token tidak lengkap.' }
    }

    const expiresAt = Number(expStr)
    if (!Number.isFinite(expiresAt)) {
      return { valid: false, reason: 'Waktu kedaluwarsa token tidak valid.' }
    }

    if (attachmentId !== expectedAttachmentId) {
      return { valid: false, reason: 'Token tidak cocok dengan ID berkas.' }
    }

    if (expectedUserId && userId !== expectedUserId) {
      return { valid: false, reason: 'Token tidak cocok dengan identitas pengguna.' }
    }

    const payload = `${attachmentId}:${expStr}:${userId}`
    const expectedSig = createHmac('sha256', this.signedUrlSecret)
      .update(payload)
      .digest('base64url')

    const providedBuf = Buffer.from(providedSig)
    const expectedBuf = Buffer.from(expectedSig)
    if (providedBuf.length !== expectedBuf.length || !timingSafeEqual(providedBuf, expectedBuf)) {
      return { valid: false, reason: 'Tanda tangan HMAC tidak valid.' }
    }

    const nowSec = Math.floor(Date.now() / 1000)
    if (nowSec > expiresAt) {
      return { valid: false, reason: 'Tautan unduh sementara telah kedaluwarsa (maks. 15 menit).' }
    }

    return {
      valid: true,
      attachmentId,
      userId,
      expiresAt,
    }
  }
}

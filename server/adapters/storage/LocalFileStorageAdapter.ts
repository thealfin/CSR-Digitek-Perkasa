import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import { createReadStream, existsSync, mkdirSync } from 'node:fs'
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { extname, normalize, relative, resolve } from 'node:path'
import { Readable } from 'node:stream'
import type { AttachmentVisibility } from '../../../shared/types/csr'
import {
  ForbiddenError,
  NotFoundError,
  ValidationError,
  type FileStoragePort,
  type SavedFileResult,
  type SaveFileInput,
  type SignedTokenVerification,
  type SignedUrlResult,
  type UploadTokenPayload,
} from '../../domain/ports/CsrPorts'

export const ALLOWED_MIME_TYPES = new Set<string>([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/jpeg',
  'image/png',
  'image/webp',
])

const MIME_TO_EXTENSION: Record<string, string> = {
  'application/pdf': '.pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
}

export const MAX_UPLOAD_SIZE_BYTES = 5 * 1024 * 1024 // 5 MB (PRD Section 9)
export const MAX_SIGNED_URL_TTL_SECONDS = 15 * 60 // 15 minutes (PRD Section 9)

function sanitizeSegment(input: string): string {
  return input
    .replace(/[^a-zA-Z0-9/_-]/g, '')
    .replace(/\.{2,}/g, '')
    .replace(/^\/+|\/+$/g, '')
}

/**
 * Dependency Inversion Adapter implementing FileStoragePort.
 * Separates storage/public/ and storage/private/ on disk and issues HMAC-SHA256 Temporary Signed URLs.
 */
export class LocalFileStorageAdapter implements FileStoragePort {
  readonly supportsDirectUpload = false
  private readonly publicDir: string
  private readonly privateDir: string

  constructor(
    private readonly baseDir: string,
    private readonly signedUrlSecret: string,
  ) {
    this.publicDir = resolve(baseDir, 'public')
    this.privateDir = resolve(baseDir, 'private')
    mkdirSync(this.publicDir, { recursive: true })
    mkdirSync(this.privateDir, { recursive: true })
  }

  private resolveSafePath(visibility: AttachmentVisibility, fileKey: string): string {
    const rootDir = visibility === 'PUBLIC' ? this.publicDir : this.privateDir
    const normalizedKey = normalize(fileKey).replace(/^(\.\.(\/|\\|$))+/, '')
    const fullPath = resolve(rootDir, normalizedKey)
    const rel = relative(rootDir, fullPath)
    if (rel.startsWith('..') || rel.includes('..')) {
      throw new ValidationError('Path berkas tidak valid.')
    }
    return fullPath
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
      throw new ValidationError('Ukuran berkas melebihi batas maksimal 5 MB.')
    }

    const safeExt = MIME_TO_EXTENSION[input.mimeType] || extname(input.originalFilename).toLowerCase() || '.bin'
    const folder = input.folder ? sanitizeSegment(input.folder) : 'uploads'
    const fileName = `${Date.now()}-${randomUUID().slice(0, 8)}${safeExt}`
    const fileKey = folder ? `${folder}/${fileName}` : fileName

    const fullPath = this.resolveSafePath(input.visibility, fileKey)
    await mkdir(resolve(fullPath, '..'), { recursive: true })
    await writeFile(fullPath, input.buffer)

    return {
      fileKey,
      sizeBytes: input.buffer.byteLength,
      mimeType: input.mimeType,
      visibility: input.visibility,
      publicUrl: input.visibility === 'PUBLIC' ? this.getPublicUrl(fileKey) : null,
    }
  }

  async readFile(visibility: AttachmentVisibility, fileKey: string): Promise<Buffer> {
    const fullPath = this.resolveSafePath(visibility, fileKey)
    try {
      return await readFile(fullPath)
    } catch {
      throw new NotFoundError('Berkas fisik tidak ditemukan di penyimpanan.')
    }
  }

  async readFileStream(
    visibility: AttachmentVisibility,
    fileKey: string,
  ): Promise<ReadableStream<Uint8Array>> {
    const fullPath = this.resolveSafePath(visibility, fileKey)
    if (!existsSync(fullPath)) {
      throw new NotFoundError('Berkas fisik tidak ditemukan di penyimpanan.')
    }
    return Readable.toWeb(createReadStream(fullPath)) as ReadableStream<Uint8Array>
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
    const fullPath = this.resolveSafePath(visibility, fileKey)
    try {
      await unlink(fullPath)
    } catch {
      // Ignore already-deleted files
    }
  }

  getPublicUrl(fileKey: string): string {
    const encoded = fileKey
      .split('/')
      .map((segment) => encodeURIComponent(segment))
      .join('/')
    return `/api/uploads/public/${encoded}`
  }

  /**
   * Generates a Temporary Signed URL using HMAC-SHA256 over `${attachmentId}:${expiresAt}:${userId}`.
   * Enforces PRD Section 9 max TTL of 15 minutes (900 seconds).
   */
  createSignedUrl(
    attachmentId: string,
    userId: string,
    ttlSeconds = MAX_SIGNED_URL_TTL_SECONDS,
  ): SignedUrlResult {
    const clampedTtl = Math.min(MAX_SIGNED_URL_TTL_SECONDS, Math.max(1, Math.floor(ttlSeconds)))
    const expiresAt = Math.floor(Date.now() / 1000) + clampedTtl
    const payload = `${attachmentId}:${expiresAt}:${userId}`
    const signature = createHmac('sha256', this.signedUrlSecret).update(payload).digest('base64url')
    const token = Buffer.from(`${payload}:${signature}`, 'utf8').toString('base64url')

    return {
      token,
      expiresAt,
      url: `/api/uploads/${encodeURIComponent(attachmentId)}/download?token=${encodeURIComponent(token)}`,
    }
  }

  verifySignedToken(
    token: string,
    expectedAttachmentId: string,
    expectedUserId?: string,
  ): SignedTokenVerification {
    if (!token || typeof token !== 'string') {
      return { valid: false, reason: 'Token tanda tangan tidak ditemukan.' }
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

    const [attachmentId, expiresAtRaw, userId, providedSig] = parts
    if (!attachmentId || !expiresAtRaw || !userId || !providedSig) {
      return { valid: false, reason: 'Komponen token tidak lengkap.' }
    }

    const expiresAt = Number(expiresAtRaw)
    if (!Number.isFinite(expiresAt)) {
      return { valid: false, reason: 'Waktu kedaluwarsa token tidak valid.' }
    }

    const expectedPayload = `${attachmentId}:${expiresAtRaw}:${userId}`
    const expectedSig = createHmac('sha256', this.signedUrlSecret)
      .update(expectedPayload)
      .digest('base64url')

    const providedBuf = Buffer.from(providedSig)
    const expectedBuf = Buffer.from(expectedSig)
    if (providedBuf.length !== expectedBuf.length || !timingSafeEqual(providedBuf, expectedBuf)) {
      return { valid: false, reason: 'Tanda tangan token tidak sah atau telah dimodifikasi.' }
    }

    if (attachmentId !== expectedAttachmentId) {
      return { valid: false, reason: 'Token tidak cocok dengan ID berkas.' }
    }

    if (expectedUserId && userId !== expectedUserId) {
      return { valid: false, reason: 'Token tidak cocok dengan pengguna yang mengakses.' }
    }

    if (expiresAt < Math.floor(Date.now() / 1000)) {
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

import type { CsrCategoryCode, RecordPublishStatus } from '../../../../shared/types/csr'
import { buildMediaSlugPath } from '../../../../shared/utils/mediaSlug'
import { ValidationError } from '../../../domain/ports/CsrPorts'
import { getContainer, toHttpError } from '../../../utils/container'

const CATEGORIES_WITH_DOC_URL = new Set<CsrCategoryCode>([
  'STUDENT_SCHOLARSHIP',
  'SARPRAS_ASSET',
  'MEAL_SCHEDULE',
  'QURBAN_ANIMAL',
])

const BASE_RECORD_KEYS = new Set([
  'categoryCode',
  'title',
  'description',
  'region',
  'year',
  'status',
  'totalBeneficiaries',
  'coverImageUrl',
  'detail',
  'photo',
  'coverImage',
  'documentation',
  'photoUploadToken',
])

function inferMimeType(filename: string, provided?: string): string {
  if (provided && provided !== 'application/octet-stream') return provided
  const lower = filename.toLowerCase()
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg'
  if (lower.endsWith('.png')) return 'image/png'
  if (lower.endsWith('.webp')) return 'image/webp'
  if (lower.endsWith('.pdf')) return 'application/pdf'
  return provided || 'application/octet-stream'
}

function normalizeDetail(raw: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = { ...raw }
  if (typeof result.isVerified === 'string') {
    result.isVerified = result.isVerified.toLowerCase() === 'true' || result.isVerified === '1'
  }
  return result
}

export default defineEventHandler(async (event) => {
  try {
    const { authService, adminService } = await getContainer()
    const admin = await authService.requireAdmin(event)

    const id = getRouterParam(event, 'id')
    if (!id) {
      throw new ValidationError('ID program CSR tidak ditemukan.')
    }

    const existing = await adminService.getRecordById(admin, id)

    const contentType = getRequestHeader(event, 'content-type') || ''
    const rawFields: Record<string, unknown> = {}
    let photoFile: { buffer: Buffer; originalFilename: string; mimeType: string } | null = null

    if (contentType.includes('multipart/form-data')) {
      const parts = await readMultipartFormData(event)
      if (!parts || parts.length === 0) {
        throw new ValidationError('Form data pembaruan program CSR tidak boleh kosong.')
      }
      for (const part of parts) {
        if (!part.name) continue
        if (
          (part.name === 'photo' || part.name === 'coverImage' || part.name === 'documentation') &&
          part.filename &&
          part.data &&
          part.data.byteLength > 0
        ) {
          photoFile = {
            buffer: Buffer.from(part.data),
            originalFilename: part.filename,
            mimeType: inferMimeType(part.filename, part.type),
          }
        } else if (!part.filename) {
          rawFields[part.name] = part.data.toString('utf8')
        }
      }
    } else {
      const body = await readBody<Record<string, unknown> | null>(event)
      if (!body || typeof body !== 'object') {
        throw new ValidationError('Body pembaruan program CSR tidak valid.')
      }
      Object.assign(rawFields, body)
    }

    let detail: Record<string, unknown> | undefined
    if (rawFields.detail && typeof rawFields.detail === 'object' && !Array.isArray(rawFields.detail)) {
      detail = normalizeDetail(rawFields.detail as Record<string, unknown>)
    } else if (typeof rawFields.detail === 'string' && rawFields.detail.trim().startsWith('{')) {
      try {
        const parsed = JSON.parse(rawFields.detail)
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          detail = normalizeDetail(parsed as Record<string, unknown>)
        }
      } catch {
        throw new ValidationError('Format JSON detail kategori CSR tidak valid.')
      }
    } else {
      const collected: Record<string, unknown> = {}
      for (const [k, v] of Object.entries(rawFields)) {
        if (!BASE_RECORD_KEYS.has(k)) {
          collected[k] = v
        }
      }
      if (Object.keys(collected).length > 0) {
        detail = normalizeDetail(collected)
      }
    }

    let coverImageUrl: string | null | undefined = undefined
    if (rawFields.coverImageUrl !== undefined) {
      coverImageUrl =
        typeof rawFields.coverImageUrl === 'string' && rawFields.coverImageUrl.trim()
          ? rawFields.coverImageUrl.trim()
          : null
    }

    const photoUploadToken =
      typeof rawFields.photoUploadToken === 'string' && rawFields.photoUploadToken.trim()
        ? rawFields.photoUploadToken.trim()
        : null

    if (photoUploadToken || photoFile) {
      const attachment = photoUploadToken
        ? await adminService.registerPreuploadedRecordPhoto(admin, id, photoUploadToken, true)
        : await adminService.uploadPublicRecordPhoto(admin, id, photoFile!, true)
      const photoUrl = buildMediaSlugPath(attachment.id, attachment.createdAt)
      coverImageUrl = photoUrl
      if (CATEGORIES_WITH_DOC_URL.has(existing.categoryCode)) {
        detail = { ...(detail ?? {}), documentationUrl: photoUrl }
      }
    }

    await adminService.updateRecord(admin, id, {
      title:
        typeof rawFields.title === 'string' && rawFields.title.trim()
          ? rawFields.title.trim()
          : undefined,
      description:
        typeof rawFields.description === 'string' && rawFields.description.trim()
          ? rawFields.description.trim()
          : undefined,
      region:
        typeof rawFields.region === 'string' && rawFields.region.trim()
          ? rawFields.region.trim()
          : undefined,
      year:
        rawFields.year !== undefined && rawFields.year !== ''
          ? Number(rawFields.year)
          : undefined,
      status:
        typeof rawFields.status === 'string' && rawFields.status.trim()
          ? (rawFields.status.trim().toUpperCase() as RecordPublishStatus)
          : undefined,
      totalBeneficiaries:
        rawFields.totalBeneficiaries !== undefined && rawFields.totalBeneficiaries !== ''
          ? Number(rawFields.totalBeneficiaries)
          : undefined,
      coverImageUrl,
      detail,
    })

    const record = await adminService.getRecordById(admin, id)
    return { record }
  } catch (err) {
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

import type { AttachmentKind } from '#shared/types/csr'
import { optimizeFileForR2Upload } from './mediaConverter'

const MAX_FINAL_UPLOAD_BYTES = 5 * 1024 * 1024

export type DirectUploadResult =
  | { mode: 'r2'; uploadToken: string }
  | { mode: 'multipart'; file: File }

interface PresignApiResponse {
  mode: 'r2' | 'multipart'
  uploadUrl?: string
  method?: 'PUT'
  headers?: Record<string, string>
  uploadToken?: string
}

function inferClientMimeType(file: File): string {
  if (file.type && file.type !== 'application/octet-stream') return file.type
  const lower = file.name.toLowerCase()
  if (lower.endsWith('.pdf')) return 'application/pdf'
  if (lower.endsWith('.docx')) {
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  }
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg'
  if (lower.endsWith('.png')) return 'image/png'
  if (lower.endsWith('.webp')) return 'image/webp'
  return 'application/octet-stream'
}

/**
 * Optimizes eligible uploads to WebP in the browser, then uploads directly
 * to Cloudflare R2 using a short-lived presigned PUT URL (bypassing the 4.5 MB
 * Vercel Serverless request body cap).
 * Automatically falls back to `{ mode: 'multipart', file }` when the server runs on local storage.
 */
export async function uploadFileDirectToR2(
  file: File,
  options: {
    kind: AttachmentKind
    ownerType: 'RECORD' | 'SUBMISSION'
  },
): Promise<DirectUploadResult> {
  const { file: readyFile } = await optimizeFileForR2Upload(file)

  if (readyFile.size > MAX_FINAL_UPLOAD_BYTES) {
    throw new Error(
      `Ukuran berkas "${readyFile.name}" (${(readyFile.size / (1024 * 1024)).toFixed(2)} MB) masih melebihi batas maksimal 5 MB setelah optimasi. Silakan perkecil berkas terlebih dahulu.`,
    )
  }

  const mimeType = inferClientMimeType(readyFile)
  const presign = await $fetch<PresignApiResponse>('/api/uploads/presign', {
    method: 'POST',
    credentials: 'same-origin',
    body: {
      originalFilename: readyFile.name,
      mimeType,
      sizeBytes: readyFile.size,
      kind: options.kind,
      ownerType: options.ownerType,
    },
  })

  if (presign.mode !== 'r2' || !presign.uploadUrl || !presign.uploadToken) {
    return { mode: 'multipart', file: readyFile }
  }

  const putRes = await fetch(presign.uploadUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': mimeType,
      ...(presign.headers ?? {}),
    },
    body: readyFile,
  })

  if (!putRes.ok) {
    throw new Error(
      `Gagal mengunggah berkas "${readyFile.name}" ke penyimpanan Cloudflare R2 (HTTP ${putRes.status}).`,
    )
  }

  return {
    mode: 'r2',
    uploadToken: presign.uploadToken,
  }
}

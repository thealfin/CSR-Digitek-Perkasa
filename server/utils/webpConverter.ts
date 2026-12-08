import sharp from 'sharp'

export const SERVER_IMAGE_MAX_DIMENSION = 1920
export const SERVER_IMAGE_WEBP_QUALITY = 82

export interface ServerWebpConversionResult {
  buffer: Buffer
  mimeType: string
  originalFilename: string
  converted: boolean
}

export function replaceFilenameExtensionWithWebp(filename: string): string {
  const trimmed = filename.trim() || 'upload'
  const base = trimmed.replace(/\.[^/.]+$/, '')
  return `${base}.webp`
}

/**
 * Converts PNG and JPEG buffers to lightweight WebP on the server (used as fallback
 * for multipart uploads, CLI seed assets, and legacy local storage migration).
 * Safely falls back to the original buffer if sharp cannot decode synthetic test payloads.
 */
export async function convertImageBufferToWebp(
  buffer: Buffer,
  mimeType: string,
  originalFilename: string,
): Promise<ServerWebpConversionResult> {
  const normalizedMime = mimeType.toLowerCase()
  if (normalizedMime !== 'image/png' && normalizedMime !== 'image/jpeg') {
    return {
      buffer,
      mimeType,
      originalFilename,
      converted: false,
    }
  }

  try {
    const webpBuffer = await sharp(buffer)
      .rotate()
      .resize({
        width: SERVER_IMAGE_MAX_DIMENSION,
        height: SERVER_IMAGE_MAX_DIMENSION,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: SERVER_IMAGE_WEBP_QUALITY })
      .toBuffer()

    if (!webpBuffer || webpBuffer.byteLength === 0) {
      return {
        buffer,
        mimeType,
        originalFilename,
        converted: false,
      }
    }

    return {
      buffer: webpBuffer,
      mimeType: 'image/webp',
      originalFilename: replaceFilenameExtensionWithWebp(originalFilename),
      converted: true,
    }
  } catch {
    return {
      buffer,
      mimeType,
      originalFilename,
      converted: false,
    }
  }
}

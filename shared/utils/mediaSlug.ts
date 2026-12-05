/**
 * Generates the custom-domain media slug path:
 * `/media/{MM}/{DD}/{attachmentId}`
 * Example in production: `https://csr.digitalteknologiperkasa.com/media/12/03/{id}`
 */
export function getMediaDateParts(isoDate?: string | null): { month: string; day: string } {
  const date = isoDate ? new Date(isoDate) : new Date()
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date
  // Use WIB (UTC+7) so folder month/day matches Indonesian calendar dates
  const wib = new Date(safeDate.getTime() + 7 * 60 * 60 * 1000)
  const month = String(wib.getUTCMonth() + 1).padStart(2, '0')
  const day = String(wib.getUTCDate()).padStart(2, '0')
  return { month, day }
}

export function buildMediaSlugPath(attachmentId: string, createdAtIso?: string | null): string {
  const { month, day } = getMediaDateParts(createdAtIso)
  return `/media/${month}/${day}/${attachmentId}`
}

export function buildMediaObjectKey(
  attachmentId: string,
  extension: string,
  createdAtIso?: string | null,
): string {
  const { month, day } = getMediaDateParts(createdAtIso)
  const ext = extension.startsWith('.') ? extension.toLowerCase() : extension ? `.${extension.toLowerCase()}` : ''
  return `media/${month}/${day}/${attachmentId}${ext}`
}

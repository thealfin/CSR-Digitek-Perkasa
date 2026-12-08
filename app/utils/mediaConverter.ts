export const IMAGE_MAX_DIMENSION = 1920
export const IMAGE_WEBP_QUALITY = 0.82
export const LARGE_PDF_THRESHOLD_BYTES = 1 * 1024 * 1024 // 1 MB
export const PDF_MAX_RENDER_PAGES = 10
export const PDF_TARGET_WIDTH = 1440
export const PDF_MAX_CANVAS_HEIGHT = 16000
export const PDF_WEBP_QUALITY = 0.8

export interface ConvertedUploadFile {
  file: File
  converted: boolean
  originalSize: number
  optimizedSize: number
  reason:
    | 'image-to-webp'
    | 'large-pdf-to-webp'
    | 'passthrough'
    | 'fallback-original'
}

export function replaceFilenameExtensionWithWebp(filename: string): string {
  const trimmed = filename.trim() || 'upload'
  const replaced = trimmed.replace(/\.[^/.]+$/, '')
  return `${replaced}.webp`
}

export function isConvertibleImageFile(file: { name: string; type?: string }): boolean {
  const mime = (file.type || '').toLowerCase()
  if (mime === 'image/png' || mime === 'image/jpeg' || mime === 'image/jpg') {
    return true
  }
  const lower = file.name.toLowerCase()
  return lower.endsWith('.png') || lower.endsWith('.jpg') || lower.endsWith('.jpeg')
}

export function isLargePdfFile(file: { name: string; type?: string; size: number }): boolean {
  const mime = (file.type || '').toLowerCase()
  const isPdf = mime === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
  return isPdf && file.size > LARGE_PDF_THRESHOLD_BYTES
}

function canvasToWebpBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/webp', quality)
  })
}

async function convertImageToWebpClient(file: File): Promise<ConvertedUploadFile> {
  try {
    const { default: imageCompression } = await import('browser-image-compression')
    const compressedBlob = await imageCompression(file, {
      fileType: 'image/webp',
      maxWidthOrHeight: IMAGE_MAX_DIMENSION,
      initialQuality: IMAGE_WEBP_QUALITY,
      useWebWorker: true,
    })

    if (!compressedBlob || compressedBlob.size <= 0) {
      return {
        file,
        converted: false,
        originalSize: file.size,
        optimizedSize: file.size,
        reason: 'fallback-original',
      }
    }

    const webpFilename = replaceFilenameExtensionWithWebp(file.name)
    const webpFile = new File([compressedBlob], webpFilename, {
      type: 'image/webp',
      lastModified: Date.now(),
    })

    return {
      file: webpFile,
      converted: true,
      originalSize: file.size,
      optimizedSize: webpFile.size,
      reason: 'image-to-webp',
    }
  } catch {
    return {
      file,
      converted: false,
      originalSize: file.size,
      optimizedSize: file.size,
      reason: 'fallback-original',
    }
  }
}

async function convertLargePdfToWebpClient(file: File): Promise<ConvertedUploadFile> {
  const fallback: ConvertedUploadFile = {
    file,
    converted: false,
    originalSize: file.size,
    optimizedSize: file.size,
    reason: 'fallback-original',
  }

  if (typeof document === 'undefined') {
    return fallback
  }

  try {
    const [pdfjsLib, workerModule] = await Promise.all([
      import('pdfjs-dist'),
      import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
    ])

    pdfjsLib.GlobalWorkerOptions.workerSrc = workerModule.default

    const data = new Uint8Array(await file.arrayBuffer())
    const loadingTask = pdfjsLib.getDocument({ data })
    const pdfDoc = await loadingTask.promise

    try {
      const pageCount = pdfDoc.numPages
      if (pageCount <= 0 || pageCount > PDF_MAX_RENDER_PAGES) {
        return fallback
      }

      const pageGap = 16
      const renderedPages: Array<{
        page: Awaited<ReturnType<typeof pdfDoc.getPage>>
        viewport: { width: number; height: number }
      }> = []
      let maxWidth = 0
      let totalHeight = 0

      for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
        const page = await pdfDoc.getPage(pageNum)
        const baseViewport = page.getViewport({ scale: 1 })
        const scale = Math.min(2, PDF_TARGET_WIDTH / Math.max(1, baseViewport.width))
        const viewport = page.getViewport({ scale })
        maxWidth = Math.max(maxWidth, Math.ceil(viewport.width))
        totalHeight += Math.ceil(viewport.height)
        if (pageNum < pageCount) totalHeight += pageGap
        renderedPages.push({ page, viewport })
      }

      if (maxWidth <= 0 || totalHeight <= 0 || totalHeight > PDF_MAX_CANVAS_HEIGHT) {
        return fallback
      }

      const combinedCanvas = document.createElement('canvas')
      combinedCanvas.width = maxWidth
      combinedCanvas.height = totalHeight
      const combinedCtx = combinedCanvas.getContext('2d')
      if (!combinedCtx) {
        return fallback
      }

      combinedCtx.fillStyle = '#FFFFFF'
      combinedCtx.fillRect(0, 0, maxWidth, totalHeight)

      let offsetY = 0
      for (let idx = 0; idx < renderedPages.length; idx++) {
        const { page, viewport } = renderedPages[idx]!
        const pageCanvas = document.createElement('canvas')
        pageCanvas.width = Math.ceil(viewport.width)
        pageCanvas.height = Math.ceil(viewport.height)
        const pageCtx = pageCanvas.getContext('2d')
        if (!pageCtx) return fallback

        pageCtx.fillStyle = '#FFFFFF'
        pageCtx.fillRect(0, 0, pageCanvas.width, pageCanvas.height)

        await page.render({
          canvas: pageCanvas,
          canvasContext: pageCtx,
          viewport: viewport as Parameters<typeof page.render>[0]['viewport'],
        }).promise

        const offsetX = Math.floor((maxWidth - pageCanvas.width) / 2)
        combinedCtx.drawImage(pageCanvas, offsetX, offsetY)
        offsetY += pageCanvas.height

        if (idx < renderedPages.length - 1) {
          combinedCtx.fillStyle = '#E2E8F0'
          combinedCtx.fillRect(0, offsetY + Math.floor(pageGap / 2), maxWidth, 1)
          offsetY += pageGap
        }
      }

      const webpBlob = await canvasToWebpBlob(combinedCanvas, PDF_WEBP_QUALITY)
      if (!webpBlob || webpBlob.size <= 0 || webpBlob.size >= file.size) {
        return fallback
      }

      const webpFile = new File([webpBlob], replaceFilenameExtensionWithWebp(file.name), {
        type: 'image/webp',
        lastModified: Date.now(),
      })

      return {
        file: webpFile,
        converted: true,
        originalSize: file.size,
        optimizedSize: webpFile.size,
        reason: 'large-pdf-to-webp',
      }
    } finally {
      await loadingTask.destroy()
    }
  } catch {
    return fallback
  }
}

/**
 * Optimizes uploads in the browser before requesting a Cloudflare R2 presigned PUT URL:
 * - PNG / JPG / JPEG -> WebP (max 1920px, quality 0.82)
 * - PDF > 1 MB -> vertical WebP render (up to 10 pages, width 1440px, quality 0.80)
 * - PDF <= 1 MB, WebP, DOCX -> passed through untouched
 */
export async function optimizeFileForR2Upload(file: File): Promise<ConvertedUploadFile> {
  if (typeof window === 'undefined') {
    return {
      file,
      converted: false,
      originalSize: file.size,
      optimizedSize: file.size,
      reason: 'passthrough',
    }
  }

  if (isConvertibleImageFile(file)) {
    return await convertImageToWebpClient(file)
  }

  if (isLargePdfFile(file)) {
    return await convertLargePdfToWebpClient(file)
  }

  return {
    file,
    converted: false,
    originalSize: file.size,
    optimizedSize: file.size,
    reason: 'passthrough',
  }
}

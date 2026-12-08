import { existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { extname, join, relative, resolve } from 'node:path'
import {
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import {
  convertImageBufferToWebp,
  replaceFilenameExtensionWithWebp,
} from '../server/utils/webpConverter'
import { loadEnvFileIfPresent } from './index'

const ARCHIVE_PREFIX = 'archive/legacy-storage'

function inferMimeFromExt(ext: string): string {
  switch (ext.toLowerCase()) {
    case '.png':
      return 'image/png'
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg'
    case '.webp':
      return 'image/webp'
    case '.pdf':
      return 'application/pdf'
    case '.docx':
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    default:
      return 'application/octet-stream'
  }
}

function walkFilesRecursive(dirPath: string): string[] {
  if (!existsSync(dirPath)) return []
  const results: string[] = []
  for (const entry of readdirSync(dirPath)) {
    const full = join(dirPath, entry)
    const st = statSync(full)
    if (st.isDirectory()) {
      results.push(...walkFilesRecursive(full))
    } else if (st.isFile()) {
      results.push(full)
    }
  }
  return results.sort()
}

function parseCliArgs(argv: string[]): { targetDir: string; keepLocal: boolean } {
  let targetDir = resolve(process.cwd(), 'storage')
  let keepLocal = false

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--keep-local') {
      keepLocal = true
    } else if (arg === '--dir' && argv[i + 1]) {
      targetDir = resolve(argv[i + 1]!)
      i++
    } else if (arg?.startsWith('--dir=')) {
      targetDir = resolve(arg.slice('--dir='.length))
    }
  }

  return { targetDir, keepLocal }
}

function formatKb(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} KB`
}

async function migrateLocalStorageToR2() {
  loadEnvFileIfPresent()
  const { targetDir, keepLocal } = parseCliArgs(process.argv.slice(2))

  const endpoint = process.env.NUXT_R2_ENDPOINT?.trim()
  const accessKeyId = process.env.NUXT_R2_ACCESS_KEY_ID?.trim()
  const secretAccessKey = process.env.NUXT_R2_SECRET_ACCESS_KEY?.trim()
  const bucket = process.env.NUXT_R2_BUCKET?.trim()

  if (!endpoint || !accessKeyId || !secretAccessKey || !bucket) {
    throw new Error(
      'Konfigurasi R2 tidak lengkap. Pastikan NUXT_R2_ENDPOINT, NUXT_R2_ACCESS_KEY_ID, NUXT_R2_SECRET_ACCESS_KEY, dan NUXT_R2_BUCKET terisi di .env.',
    )
  }

  const files = walkFilesRecursive(targetDir)
  if (files.length === 0) {
    console.log(`[r2:migrate-local-storage] Tidak ada berkas di "${targetDir}".`)
    return
  }

  const s3 = new S3Client({
    region: 'auto',
    endpoint,
    credentials: { accessKeyId, secretAccessKey },
  })

  console.log(
    `[r2:migrate-local-storage] Menemukan ${files.length} berkas di "${targetDir}" → s3://${bucket}/${ARCHIVE_PREFIX}/`,
  )

  let uploadedCount = 0
  let verifiedCount = 0
  let webpConvertedCount = 0
  let totalOriginalBytes = 0
  let totalUploadedBytes = 0

  for (const fullPath of files) {
    const relPosix = relative(targetDir, fullPath).replace(/\\/g, '/')
    const originalBuffer = readFileSync(fullPath)
    const ext = extname(relPosix).toLowerCase()
    const rawMime = inferMimeFromExt(ext)

    totalOriginalBytes += originalBuffer.byteLength

    let uploadBuffer: Buffer = originalBuffer
    let uploadMime = rawMime
    let targetRel = relPosix
    let convertedToWebp = false

    if (rawMime === 'image/png' || rawMime === 'image/jpeg') {
      const result = await convertImageBufferToWebp(originalBuffer, rawMime, relPosix)
      if (result.converted) {
        uploadBuffer = result.buffer
        uploadMime = result.mimeType
        targetRel = replaceFilenameExtensionWithWebp(relPosix)
        convertedToWebp = true
        webpConvertedCount++
      }
    }

    const r2Key = `${ARCHIVE_PREFIX}/${targetRel}`

    await s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: r2Key,
        Body: uploadBuffer,
        ContentType: uploadMime,
        Metadata: {
          'legacy-source-path': relPosix,
          'converted-webp': convertedToWebp ? 'true' : 'false',
        },
      }),
    )
    uploadedCount++

    const head = await s3.send(
      new HeadObjectCommand({
        Bucket: bucket,
        Key: r2Key,
      }),
    )
    const verifiedBytes = Number(head.ContentLength ?? 0)
    if (verifiedBytes <= 0 || verifiedBytes !== uploadBuffer.byteLength) {
      throw new Error(
        `Verifikasi HeadObject gagal untuk "${r2Key}" (expected=${uploadBuffer.byteLength}, actual=${verifiedBytes}).`,
      )
    }
    verifiedCount++
    totalUploadedBytes += verifiedBytes

    const savedPct =
      originalBuffer.byteLength > 0
        ? (((originalBuffer.byteLength - verifiedBytes) / originalBuffer.byteLength) * 100).toFixed(1)
        : '0.0'
    console.log(
      `  ✓ ${relPosix} → ${r2Key} (${formatKb(originalBuffer.byteLength)} → ${formatKb(verifiedBytes)}, ${convertedToWebp ? `WebP -${savedPct}%` : uploadMime})`,
    )
  }

  if (uploadedCount !== files.length || verifiedCount !== files.length) {
    throw new Error(
      `Migrasi tidak lengkap (uploaded=${uploadedCount}, verified=${verifiedCount}, total=${files.length}). Folder lokal TIDAK dihapus.`,
    )
  }

  let deletedLocal = false
  let remainingLocalFiles = files.length

  if (!keepLocal) {
    for (const entry of readdirSync(targetDir)) {
      rmSync(join(targetDir, entry), { recursive: true, force: true })
    }
    deletedLocal = true
    remainingLocalFiles = walkFilesRecursive(targetDir).length
  }

  // Verify active prefixes remain untouched
  const [publicList, privateList] = await Promise.all([
    s3.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: 'public/', MaxKeys: 10 })),
    s3.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: 'private/', MaxKeys: 10 })),
  ])

  const overallSavedPct =
    totalOriginalBytes > 0
      ? (((totalOriginalBytes - totalUploadedBytes) / totalOriginalBytes) * 100).toFixed(1)
      : '0.0'

  console.log(
    '[r2:migrate-local-storage] RINGKASAN:',
    JSON.stringify(
      {
        targetDir,
        bucket,
        archivePrefix: ARCHIVE_PREFIX,
        totalFiles: files.length,
        uploadedCount,
        verifiedCount,
        webpConvertedCount,
        totalOriginalBytes,
        totalUploadedBytes,
        savedPercent: `${overallSavedPct}%`,
        deletedLocal,
        remainingLocalFiles,
        activeR2PublicCount: publicList.Contents?.length ?? 0,
        activeR2PrivateCount: privateList.Contents?.length ?? 0,
      },
      null,
      2,
    ),
  )
}

migrateLocalStorageToR2().catch((err) => {
  console.error('[r2:migrate-local-storage] Gagal:', err)
  process.exit(1)
})

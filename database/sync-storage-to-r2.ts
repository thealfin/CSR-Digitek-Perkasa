import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { createDrizzleDatabase, loadEnvFileIfPresent } from './index'
import { csrMediaAttachments } from './schema'

async function syncLocalStorageToR2() {
  loadEnvFileIfPresent()

  const endpoint = process.env.NUXT_R2_ENDPOINT?.trim()
  const accessKeyId = process.env.NUXT_R2_ACCESS_KEY_ID?.trim()
  const secretAccessKey = process.env.NUXT_R2_SECRET_ACCESS_KEY?.trim()
  const bucket = process.env.NUXT_R2_BUCKET?.trim()
  const tursoUrl = process.env.NUXT_TURSO_DATABASE_URL?.trim()
  const tursoAuthToken = process.env.NUXT_TURSO_AUTH_TOKEN?.trim()

  if (!endpoint || !accessKeyId || !secretAccessKey || !bucket) {
    throw new Error('Kredensial NUXT_R2_* dan NUXT_R2_BUCKET wajib diisi di .env.')
  }

  const s3 = new S3Client({
    region: 'auto',
    endpoint,
    credentials: { accessKeyId, secretAccessKey },
  })

  const conn = createDrizzleDatabase(
    tursoUrl && tursoAuthToken ? { tursoUrl, tursoAuthToken } : undefined,
  )
  const storageDir = resolve(process.cwd(), process.env.NUXT_STORAGE_DIR || 'storage')

  try {
    await conn.init()
    const attachments = await conn.db.select().from(csrMediaAttachments).all()

    let uploaded = 0
    let skipped = 0
    let missingLocal = 0

    for (const att of attachments) {
      const prefix = att.visibility === 'PUBLIC' ? 'public' : 'private'
      const cleanKey = att.fileKey.replace(/^\/+/, '')
      const r2Key = cleanKey.startsWith(`${prefix}/`) ? cleanKey : `${prefix}/${cleanKey}`
      const localPath = resolve(storageDir, prefix, cleanKey)

      // Check if object already exists in R2
      try {
        await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: r2Key }))
        skipped++
        continue
      } catch {
        // Not in R2 yet
      }

      if (!existsSync(localPath)) {
        missingLocal++
        console.warn(`[r2:sync] File lokal tidak ditemukan untuk ${att.id}: ${localPath}`)
        continue
      }

      const buffer = readFileSync(localPath)
      await s3.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: r2Key,
          Body: buffer,
          ContentType: att.mimeType,
        }),
      )
      uploaded++
    }

    console.log(
      `[r2:sync] Selesai (${bucket}): ${uploaded} diunggah, ${skipped} sudah ada, ${missingLocal} tidak ditemukan lokal (total ${attachments.length} lampiran).`,
    )
  } finally {
    conn.close()
  }
}

syncLocalStorageToR2().catch((err) => {
  console.error('[r2:sync] Gagal:', err)
  process.exit(1)
})

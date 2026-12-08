import { resolve } from 'node:path'
import { R2FileStorageAdapter } from '../server/adapters/storage/R2FileStorageAdapter'
import { createDrizzleDatabase, loadEnvFileIfPresent } from './index'
import { seedDatabase } from './seed'

async function runCli() {
  loadEnvFileIfPresent()
  const conn = await createDrizzleDatabase()
  try {
    await conn.init()

    const r2Endpoint = process.env.NUXT_R2_ENDPOINT?.trim()
    const r2AccessKeyId = process.env.NUXT_R2_ACCESS_KEY_ID?.trim()
    const r2SecretAccessKey = process.env.NUXT_R2_SECRET_ACCESS_KEY?.trim()
    const r2Bucket = process.env.NUXT_R2_BUCKET?.trim()
    const signedUrlSecret =
      process.env.NUXT_SIGNED_URL_SECRET?.trim() || 'dev-seed-signed-url-secret'

    const storage =
      r2Endpoint && r2AccessKeyId && r2SecretAccessKey && r2Bucket
        ? new R2FileStorageAdapter({
            endpoint: r2Endpoint,
            accessKeyId: r2AccessKeyId,
            secretAccessKey: r2SecretAccessKey,
            bucket: r2Bucket,
            signedUrlSecret,
          })
        : undefined

    const storageDir = process.env.NUXT_STORAGE_DIR || resolve(process.cwd(), 'storage')
    const neonAuthBaseUrl = process.env.NEON_AUTH_BASE_URL?.trim() || undefined

    const summary = await seedDatabase(
      conn.db,
      storageDir,
      undefined,
      storage,
      neonAuthBaseUrl,
      conn.queryRaw,
    )
    console.log(
      `[db:seed] Selesai (Lampung 1/kategori, storage=${storage ? 'R2' : 'local'}):`,
      JSON.stringify(summary),
    )
  } finally {
    await conn.close()
  }
}

runCli().catch((err) => {
  console.error('[db:seed] Gagal:', err)
  process.exit(1)
})

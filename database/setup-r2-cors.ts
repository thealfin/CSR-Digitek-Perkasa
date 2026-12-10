import { GetBucketCorsCommand, PutBucketCorsCommand, S3Client } from '@aws-sdk/client-s3'
import { loadEnvFileIfPresent } from './index'

async function setupR2Cors() {
  loadEnvFileIfPresent()

  const endpoint = process.env.NUXT_R2_ENDPOINT?.trim()
  const accessKeyId = process.env.NUXT_R2_ACCESS_KEY_ID?.trim()
  const secretAccessKey = process.env.NUXT_R2_SECRET_ACCESS_KEY?.trim()
  const bucket = process.env.NUXT_R2_BUCKET?.trim()

  if (!endpoint || !accessKeyId || !secretAccessKey || !bucket) {
    throw new Error(
      'Variabel NUXT_R2_ENDPOINT, NUXT_R2_ACCESS_KEY_ID, NUXT_R2_SECRET_ACCESS_KEY, dan NUXT_R2_BUCKET wajib diisi di .env.',
    )
  }

  const extraOrigins = (process.env.NUXT_R2_CORS_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean)

  const siteUrl = (process.env.NUXT_PUBLIC_SITE_URL || '').trim().replace(/\/+$/, '')
  const allowedOrigins = Array.from(
    new Set([
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      'https://csr-digitekperkasa.vercel.app',
      'https://csr.digitalteknologiperkasa.com',
      ...(siteUrl ? [siteUrl] : []),
      ...extraOrigins,
    ]),
  )

  const s3 = new S3Client({
    region: 'auto',
    endpoint,
    credentials: { accessKeyId, secretAccessKey },
  })

  console.log(`[r2:setup-cors] Mengonfigurasi aturan CORS untuk bucket "${bucket}"...`)
  await s3.send(
    new PutBucketCorsCommand({
      Bucket: bucket,
      CORSConfiguration: {
        CORSRules: [
          {
            ID: 'digitek-csr-direct-upload',
            AllowedOrigins: allowedOrigins,
            AllowedMethods: ['PUT', 'GET', 'HEAD'],
            AllowedHeaders: ['*'],
            ExposeHeaders: ['ETag', 'Content-Length', 'Content-Type'],
            MaxAgeSeconds: 3600,
          },
        ],
      },
    }),
  )

  const verified = await s3.send(new GetBucketCorsCommand({ Bucket: bucket }))
  console.log('[r2:setup-cors] Konfigurasi CORS R2 terverifikasi:')
  console.log(JSON.stringify(verified.CORSRules, null, 2))
}

setupR2Cors().catch((err) => {
  console.error('[r2:setup-cors] Gagal:', err)
  process.exit(1)
})

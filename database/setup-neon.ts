import {
  DeleteObjectsCommand,
  GetBucketCorsCommand,
  ListObjectsV2Command,
  S3Client,
} from '@aws-sdk/client-s3'
import { createDrizzleDatabase, loadEnvFileIfPresent } from './index'
import { ensureBaseUsers } from './seed'

async function cleanR2Bucket(): Promise<{
  configured: boolean
  deletedCount: number
  remainingCount: number
  corsRuleCount: number
}> {
  const endpoint = process.env.NUXT_R2_ENDPOINT?.trim()
  const accessKeyId = process.env.NUXT_R2_ACCESS_KEY_ID?.trim()
  const secretAccessKey = process.env.NUXT_R2_SECRET_ACCESS_KEY?.trim()
  const bucket = process.env.NUXT_R2_BUCKET?.trim()

  if (!endpoint || !accessKeyId || !secretAccessKey || !bucket) {
    return { configured: false, deletedCount: 0, remainingCount: 0, corsRuleCount: 0 }
  }

  const s3 = new S3Client({
    region: 'auto',
    endpoint,
    credentials: { accessKeyId, secretAccessKey },
  })

  let deletedCount = 0
  let continuationToken: string | undefined

  do {
    const listed = await s3.send(
      new ListObjectsV2Command({
        Bucket: bucket,
        ContinuationToken: continuationToken,
      }),
    )
    const keys = (listed.Contents ?? [])
      .map((obj) => obj.Key)
      .filter((k): k is string => Boolean(k))

    if (keys.length > 0) {
      await s3.send(
        new DeleteObjectsCommand({
          Bucket: bucket,
          Delete: {
            Objects: keys.map((Key) => ({ Key })),
            Quiet: true,
          },
        }),
      )
      deletedCount += keys.length
    }

    continuationToken = listed.IsTruncated ? listed.NextContinuationToken : undefined
  } while (continuationToken)

  const afterList = await s3.send(new ListObjectsV2Command({ Bucket: bucket, MaxKeys: 10 }))
  const remainingCount = afterList.Contents?.length ?? 0

  let corsRuleCount = 0
  try {
    const cors = await s3.send(new GetBucketCorsCommand({ Bucket: bucket }))
    corsRuleCount = cors.CORSRules?.length ?? 0
  } catch {
    corsRuleCount = 0
  }

  return { configured: true, deletedCount, remainingCount, corsRuleCount }
}

async function setupNeon() {
  loadEnvFileIfPresent()

  console.log('[db:setup-neon] 1/4 Menginisialisasi 11 tabel PostgreSQL di Neon...')
  const conn = await createDrizzleDatabase()
  try {
    await conn.init()

    console.log('[db:setup-neon] 2/4 Membersihkan objek dummy lama di Cloudflare R2...')
    const r2 = await cleanR2Bucket()

    console.log('[db:setup-neon] 3/4 Menyinkronkan akun Admin & Pemohon ke Neon Auth + public.users...')
    const neonAuthBaseUrl = process.env.NEON_AUTH_BASE_URL?.trim() || undefined
    if (!neonAuthBaseUrl) {
      throw new Error('NEON_AUTH_BASE_URL wajib diisi di .env agar akun disinkronkan ke Neon Auth.')
    }
    const syncedUsers = await ensureBaseUsers(conn.db, undefined, neonAuthBaseUrl, conn.queryRaw)

    console.log('[db:setup-neon] 4/4 Verifikasi struktur tabel dan status akhir...')
    const tables = await conn.queryRaw<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name`,
    )
    const counts = await conn.queryRaw<{
      users_count: string
      linked_auth_count: string
      records_count: string
      submissions_count: string
      attachments_count: string
    }>(`
      SELECT
        (SELECT COUNT(*) FROM public.users)::text AS users_count,
        (SELECT COUNT(*) FROM public.users WHERE neon_auth_user_id IS NOT NULL)::text AS linked_auth_count,
        (SELECT COUNT(*) FROM public.csr_records)::text AS records_count,
        (SELECT COUNT(*) FROM public.csr_submissions)::text AS submissions_count,
        (SELECT COUNT(*) FROM public.csr_media_attachments)::text AS attachments_count
    `)

    console.log(
      '[db:setup-neon] RINGKASAN:',
      JSON.stringify(
        {
          publicTablesCount: tables.length,
          publicTables: tables.map((t) => t.table_name),
          counts: counts[0],
          neonAuth: {
            adminEmail: syncedUsers.adminEmail,
            adminLinked: Boolean(syncedUsers.adminNeonAuthId),
            applicantEmail: syncedUsers.applicantEmail,
            applicantLinked: Boolean(syncedUsers.applicantNeonAuthId),
          },
          r2,
        },
        null,
        2,
      ),
    )
  } finally {
    await conn.close()
  }
}

setupNeon().catch((err) => {
  console.error('[db:setup-neon] Gagal:', err)
  process.exit(1)
})

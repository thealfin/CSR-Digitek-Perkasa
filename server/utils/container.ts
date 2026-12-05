import { randomBytes } from 'node:crypto'
import { resolve } from 'node:path'
import {
  createDrizzleDatabase,
  DEFAULT_DB_PATH,
  loadEnvFileIfPresent,
  type DrizzleDatabase,
  type LibSqlClient,
} from '../../database/index'
import { seedDatabase, type SeedCredentials, type SeedSummary } from '../../database/seed'
import { LogNotifierAdapter } from '../adapters/notifications/LogNotifierAdapter'
import { SqliteCsrRepository } from '../adapters/repositories/SqliteCsrRepository'
import { LocalFileStorageAdapter } from '../adapters/storage/LocalFileStorageAdapter'
import { R2FileStorageAdapter } from '../adapters/storage/R2FileStorageAdapter'
import {
  createDefaultCsrCategoryRegistry,
  type CsrCategoryRegistry,
} from '../domain/categories/CsrCategoryRegistry'
import { DomainError, type FileStoragePort, type NotifierPort } from '../domain/ports/CsrPorts'
import { AuthService } from '../domain/services/AuthService'
import { CsrDistributionAdminService } from '../domain/services/CsrDistributionAdminService'
import { PublicCsrCatalogService } from '../domain/services/PublicCsrCatalogService'
import { SubmissionWorkflowService } from '../domain/services/SubmissionWorkflowService'

export interface ContainerOptions {
  dbPath?: string
  tursoUrl?: string
  tursoAuthToken?: string
  storageDir?: string
  useLocalStorage?: boolean
  sessionSecret?: string
  signedUrlSecret?: string
  seed?: boolean
  seedCredentials?: SeedCredentials
  silentNotifier?: boolean
}

const globalForCsr = globalThis as typeof globalThis & {
  __csrEphemeralSessionSecret?: string
  __csrEphemeralSignedUrlSecret?: string
  __csrSingletonContainerPromise?: Promise<CsrContainer> | null
}

function resolveSecret(
  explicit: string | undefined,
  envNames: string[],
  kind: 'session' | 'signedUrl',
): string {
  if (explicit) return explicit
  loadEnvFileIfPresent()
  for (const name of envNames) {
    const val = process.env[name]?.trim()
    if (val) return val
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      `Variabel lingkungan ${envNames[0]} wajib dikonfigurasi di .env pada mode produksi.`,
    )
  }
  if (kind === 'session') {
    globalForCsr.__csrEphemeralSessionSecret ??= randomBytes(32).toString('hex')
    return globalForCsr.__csrEphemeralSessionSecret
  }
  globalForCsr.__csrEphemeralSignedUrlSecret ??= randomBytes(32).toString('hex')
  return globalForCsr.__csrEphemeralSignedUrlSecret
}

export interface CsrContainer {
  db: DrizzleDatabase
  client: LibSqlClient
  isRemoteDb: boolean
  isR2Storage: boolean
  seedSummary: SeedSummary | null
  repository: SqliteCsrRepository
  storage: FileStoragePort
  notifier: NotifierPort
  categoryRegistry: CsrCategoryRegistry
  publicCatalogService: PublicCsrCatalogService
  submissionWorkflowService: SubmissionWorkflowService
  adminService: CsrDistributionAdminService
  authService: AuthService
  close: () => void
}

/**
 * Factory for creating an isolated Composition Root.
 * - Uses `:memory:` + LocalFileStorageAdapter in Vitest when `dbPath: ':memory:'` is passed.
 * - Uses Turso (`@libsql/client`) automatically when `NUXT_TURSO_DATABASE_URL` + `NUXT_TURSO_AUTH_TOKEN` are set.
 * - Uses Cloudflare R2 (`R2FileStorageAdapter`) automatically when `NUXT_R2_*` credentials + `NUXT_R2_BUCKET` are set.
 */
export async function createContainer(options: ContainerOptions = {}): Promise<CsrContainer> {
  loadEnvFileIfPresent()

  const explicitLocalDb = Boolean(options.dbPath) && !options.tursoUrl
  const tursoUrl = explicitLocalDb
    ? undefined
    : (options.tursoUrl ?? process.env.NUXT_TURSO_DATABASE_URL?.trim())
  const tursoAuthToken = explicitLocalDb
    ? undefined
    : (options.tursoAuthToken ?? process.env.NUXT_TURSO_AUTH_TOKEN?.trim())

  const dbPath =
    options.dbPath ??
    process.env.NUXT_DB_PATH ??
    process.env.CSR_DB_PATH ??
    resolve(process.cwd(), DEFAULT_DB_PATH)
  const storageDir =
    options.storageDir ??
    process.env.NUXT_STORAGE_DIR ??
    process.env.CSR_STORAGE_DIR ??
    resolve(process.cwd(), 'storage')

  const sessionSecret = resolveSecret(
    options.sessionSecret,
    ['NUXT_SESSION_SECRET', 'CSR_SESSION_SECRET'],
    'session',
  )
  const signedUrlSecret = resolveSecret(
    options.signedUrlSecret,
    ['NUXT_SIGNED_URL_SECRET', 'CSR_SIGNED_URL_SECRET'],
    'signedUrl',
  )

  const connection = createDrizzleDatabase(
    tursoUrl && tursoAuthToken ? { tursoUrl, tursoAuthToken } : { dbPath },
  )
  await connection.init()

  const seedSummary =
    options.seed !== false
      ? await seedDatabase(connection.db, storageDir, options.seedCredentials)
      : null

  const r2Endpoint = process.env.NUXT_R2_ENDPOINT?.trim()
  const r2AccessKeyId = process.env.NUXT_R2_ACCESS_KEY_ID?.trim()
  const r2SecretAccessKey = process.env.NUXT_R2_SECRET_ACCESS_KEY?.trim()
  const r2Bucket = process.env.NUXT_R2_BUCKET?.trim()

  const useR2 =
    !explicitLocalDb &&
    !options.useLocalStorage &&
    !options.storageDir &&
    Boolean(r2Endpoint && r2AccessKeyId && r2SecretAccessKey && r2Bucket)

  const storage: FileStoragePort = useR2
    ? new R2FileStorageAdapter({
        endpoint: r2Endpoint!,
        accessKeyId: r2AccessKeyId!,
        secretAccessKey: r2SecretAccessKey!,
        bucket: r2Bucket!,
        signedUrlSecret,
      })
    : new LocalFileStorageAdapter(storageDir, signedUrlSecret)

  const repository = new SqliteCsrRepository(connection.db)
  const notifier = new LogNotifierAdapter(Boolean(options.silentNotifier))
  const categoryRegistry = createDefaultCsrCategoryRegistry()

  const publicCatalogService = new PublicCsrCatalogService(repository, categoryRegistry, storage)
  const submissionWorkflowService = new SubmissionWorkflowService(
    repository,
    repository,
    categoryRegistry,
    storage,
    notifier,
  )
  const adminService = new CsrDistributionAdminService(
    repository,
    repository,
    categoryRegistry,
    publicCatalogService,
    storage,
  )
  const authService = new AuthService(repository, sessionSecret)

  return {
    db: connection.db,
    client: connection.client,
    isRemoteDb: connection.isRemote,
    isR2Storage: useR2,
    seedSummary,
    repository,
    storage,
    notifier,
    categoryRegistry,
    publicCatalogService,
    submissionWorkflowService,
    adminService,
    authService,
    close: () => {
      connection.close()
    },
  }
}

/**
 * Singleton Composition Root used by Nitro API endpoints.
 * Anchored on `globalThis` so concurrent cold-start requests and HMR reloads share one pool.
 */
export async function getContainer(): Promise<CsrContainer> {
  if (!globalForCsr.__csrSingletonContainerPromise) {
    globalForCsr.__csrSingletonContainerPromise = createContainer().catch((err) => {
      globalForCsr.__csrSingletonContainerPromise = null
      throw err
    })
  }
  return await globalForCsr.__csrSingletonContainerPromise
}

export async function resetContainer(): Promise<void> {
  if (globalForCsr.__csrSingletonContainerPromise) {
    try {
      const container = await globalForCsr.__csrSingletonContainerPromise
      container.close()
    } finally {
      globalForCsr.__csrSingletonContainerPromise = null
    }
  }
}

/**
 * Maps typed DomainError instances cleanly to H3/Nitro-compatible HTTP errors
 * without requiring a direct runtime import of transitive package `h3`.
 */
export function toHttpError(err: unknown): never {
  if (err instanceof DomainError) {
    const httpErr = new Error(err.message) as Error & {
      statusCode: number
      statusMessage: string
      data: { code: string; message: string; details?: unknown }
    }
    httpErr.statusCode = err.statusCode
    httpErr.statusMessage = err.message
    httpErr.data = {
      code: err.code,
      message: err.message,
      details: err.details,
    }
    throw httpErr
  }
  throw err
}

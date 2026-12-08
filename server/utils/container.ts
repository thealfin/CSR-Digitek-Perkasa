import { randomBytes } from 'node:crypto'
import { resolve } from 'node:path'
import {
  createDrizzleDatabase,
  loadEnvFileIfPresent,
  type DatabaseConnection,
  type DrizzleDatabase,
} from '../../database/index'
import { seedDatabase, type SeedCredentials, type SeedSummary } from '../../database/seed'
import { LogNotifierAdapter } from '../adapters/notifications/LogNotifierAdapter'
import { PostgresCsrRepository } from '../adapters/repositories/PostgresCsrRepository'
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
  /** Use PGlite in-memory PostgreSQL (Vitest isolation). */
  memory?: boolean
  databaseUrl?: string
  neonAuthBaseUrl?: string | null
  storageDir?: string
  useLocalStorage?: boolean
  sessionSecret?: string
  signedUrlSecret?: string
  /** Explicitly opt-in to seeding (default false so runtime never injects dummy rows). */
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
  connection: DatabaseConnection
  isRemoteDb: boolean
  isR2Storage: boolean
  seedSummary: SeedSummary | null
  repository: PostgresCsrRepository
  storage: FileStoragePort
  notifier: NotifierPort
  categoryRegistry: CsrCategoryRegistry
  publicCatalogService: PublicCsrCatalogService
  submissionWorkflowService: SubmissionWorkflowService
  adminService: CsrDistributionAdminService
  authService: AuthService
  close: () => Promise<void>
}

export async function createContainer(options: ContainerOptions = {}): Promise<CsrContainer> {
  loadEnvFileIfPresent()

  const isMemory = Boolean(options.memory)
  const databaseUrl = isMemory
    ? undefined
    : (options.databaseUrl ?? process.env.DATABASE_URL?.trim() ?? process.env.POSTGRES_URL?.trim())

  const neonAuthBaseUrl =
    options.neonAuthBaseUrl !== undefined
      ? (options.neonAuthBaseUrl || undefined)
      : isMemory
        ? undefined
        : process.env.NEON_AUTH_BASE_URL?.trim() || undefined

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

  const r2Endpoint = process.env.NUXT_R2_ENDPOINT?.trim()
  const r2AccessKeyId = process.env.NUXT_R2_ACCESS_KEY_ID?.trim()
  const r2SecretAccessKey = process.env.NUXT_R2_SECRET_ACCESS_KEY?.trim()
  const r2Bucket = process.env.NUXT_R2_BUCKET?.trim()
  const hasCompleteR2 = Boolean(r2Endpoint && r2AccessKeyId && r2SecretAccessKey && r2Bucket)

  const isVercelOrProductionRuntime =
    (process.env.VERCEL === '1' || process.env.NODE_ENV === 'production') &&
    !isMemory &&
    !options.useLocalStorage &&
    !options.storageDir

  if (isVercelOrProductionRuntime && !databaseUrl) {
    throw new Error('Konfigurasi produksi tidak lengkap: DATABASE_URL (Neon PostgreSQL) wajib diisi.')
  }
  if (isVercelOrProductionRuntime && !hasCompleteR2) {
    throw new Error(
      'Konfigurasi produksi tidak lengkap: NUXT_R2_ENDPOINT, NUXT_R2_ACCESS_KEY_ID, NUXT_R2_SECRET_ACCESS_KEY, dan NUXT_R2_BUCKET wajib diisi.',
    )
  }

  const connection = await createDrizzleDatabase(isMemory ? { memory: true } : { databaseUrl })
  await connection.init()

  const useR2 = !isMemory && !options.useLocalStorage && !options.storageDir && hasCompleteR2

  const storage: FileStoragePort = useR2
    ? new R2FileStorageAdapter({
        endpoint: r2Endpoint!,
        accessKeyId: r2AccessKeyId!,
        secretAccessKey: r2SecretAccessKey!,
        bucket: r2Bucket!,
        signedUrlSecret,
      })
    : new LocalFileStorageAdapter(storageDir, signedUrlSecret)

  const seedSummary =
    options.seed === true
      ? await seedDatabase(connection.db, storageDir, options.seedCredentials, storage, neonAuthBaseUrl)
      : null

  const repository = new PostgresCsrRepository(connection.db)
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
  const authService = new AuthService(repository, sessionSecret, neonAuthBaseUrl)

  return {
    db: connection.db,
    connection,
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
    close: async () => {
      await connection.close()
    },
  }
}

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
      await container.close()
    } finally {
      globalForCsr.__csrSingletonContainerPromise = null
    }
  }
}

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

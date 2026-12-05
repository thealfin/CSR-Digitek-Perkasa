import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createClient, type Client } from '@libsql/client'
import { drizzle, type LibSQLDatabase } from 'drizzle-orm/libsql'
import * as schema from './schema'

export type LibSqlClient = Client
export type DrizzleDatabase = LibSQLDatabase<typeof schema>

export interface DatabaseConnection {
  client: LibSqlClient
  db: DrizzleDatabase
  isRemote: boolean
  isMemory: boolean
  init: () => Promise<void>
  close: () => void
}

export interface DatabaseConnectOptions {
  dbPath?: string
  tursoUrl?: string
  tursoAuthToken?: string
}

export function loadEnvFileIfPresent(): void {
  const envPath = resolve(process.cwd(), '.env')
  if (!existsSync(envPath)) return
  const content = readFileSync(envPath, 'utf8')
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const eqIndex = line.indexOf('=')
    if (eqIndex <= 0) continue
    const key = line.slice(0, eqIndex).trim()
    let val = line.slice(eqIndex + 1).trim()
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1)
    }
    if (key && process.env[key] === undefined) {
      process.env[key] = val
    }
  }
}

export const BOOTSTRAP_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('GUEST', 'APPLICANT', 'ADMIN')),
  applicant_type TEXT CHECK (applicant_type IS NULL OR applicant_type IN ('PERORANGAN', 'LEMBAGA_PENDIDIKAN', 'PENGURUS_MASJID', 'KOMUNITAS', 'YAYASAN')),
  organization_name TEXT,
  is_verified INTEGER NOT NULL DEFAULT 1,
  is_suspended INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS csr_records (
  id TEXT PRIMARY KEY,
  category_code TEXT NOT NULL CHECK (category_code IN ('TEACHER_SUBSIDY', 'SARPRAS_ASSET', 'MEAL_SCHEDULE', 'QURBAN_ANIMAL', 'LAZIS_CONTRIBUTION')),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  region TEXT NOT NULL,
  year INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
  total_beneficiaries INTEGER NOT NULL DEFAULT 0,
  cover_image_url TEXT,
  published_at TEXT,
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_csr_records_category_status ON csr_records(category_code, status);
CREATE INDEX IF NOT EXISTS idx_csr_records_year_region ON csr_records(year, region);

CREATE TABLE IF NOT EXISTS csr_teacher_subsidies (
  record_id TEXT PRIMARY KEY REFERENCES csr_records(id) ON DELETE CASCADE,
  honorific TEXT NOT NULL,
  teacher_full_name TEXT NOT NULL,
  institution_name TEXT NOT NULL,
  teaching_field TEXT NOT NULL,
  subsidy_period TEXT NOT NULL,
  subsidy_status TEXT NOT NULL CHECK (subsidy_status IN ('AKTIF', 'SELESAI')),
  subsidy_scheme TEXT NOT NULL,
  monthly_amount_idr INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS csr_sarpras_assets (
  record_id TEXT PRIMARY KEY REFERENCES csr_records(id) ON DELETE CASCADE,
  item_name TEXT NOT NULL,
  unit_count INTEGER NOT NULL DEFAULT 1,
  asset_category TEXT NOT NULL,
  recipient_institution TEXT NOT NULL,
  handover_date TEXT NOT NULL,
  condition_status TEXT NOT NULL CHECK (condition_status IN ('BARU', 'BAIK', 'RENOVASI_SELESAI')),
  documentation_url TEXT
);

CREATE TABLE IF NOT EXISTS csr_meal_schedules (
  record_id TEXT PRIMARY KEY REFERENCES csr_records(id) ON DELETE CASCADE,
  batch_name TEXT NOT NULL,
  scheduled_date TEXT NOT NULL,
  scheduled_time TEXT NOT NULL,
  distribution_point TEXT NOT NULL,
  target_audience TEXT NOT NULL,
  planned_portions INTEGER NOT NULL DEFAULT 0,
  realized_portions INTEGER NOT NULL DEFAULT 0,
  schedule_status TEXT NOT NULL CHECK (schedule_status IN ('AKAN_DATANG', 'BERLANGSUNG', 'SELESAI')),
  documentation_url TEXT
);

CREATE TABLE IF NOT EXISTS csr_qurban_animals (
  record_id TEXT PRIMARY KEY REFERENCES csr_records(id) ON DELETE CASCADE,
  hijri_year TEXT NOT NULL,
  animal_type TEXT NOT NULL CHECK (animal_type IN ('SAPI', 'KAMBING', 'DOMBA')),
  animal_count INTEGER NOT NULL DEFAULT 1,
  weight_class TEXT NOT NULL,
  distribution_location TEXT NOT NULL,
  estimated_packages INTEGER NOT NULL DEFAULT 0,
  documentation_url TEXT
);

CREATE TABLE IF NOT EXISTS csr_lazis_contributions (
  record_id TEXT PRIMARY KEY REFERENCES csr_records(id) ON DELETE CASCADE,
  lazis_name TEXT NOT NULL,
  program_type TEXT NOT NULL,
  amount_idr INTEGER NOT NULL DEFAULT 0,
  disbursed_at TEXT NOT NULL,
  receipt_reference TEXT NOT NULL,
  is_verified INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS csr_submissions (
  id TEXT PRIMARY KEY,
  submission_code TEXT NOT NULL UNIQUE,
  applicant_user_id TEXT NOT NULL REFERENCES users(id),
  organization_name TEXT NOT NULL,
  category_code TEXT NOT NULL CHECK (category_code IN ('TEACHER_SUBSIDY', 'SARPRAS_ASSET', 'MEAL_SCHEDULE', 'QURBAN_ANIMAL', 'LAZIS_CONTRIBUTION')),
  title TEXT NOT NULL,
  background TEXT NOT NULL,
  location TEXT NOT NULL,
  region TEXT NOT NULL,
  requested_amount_idr INTEGER NOT NULL DEFAULT 0,
  requested_quantity INTEGER NOT NULL DEFAULT 1,
  target_beneficiaries INTEGER NOT NULL DEFAULT 1,
  category_metadata_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL CHECK (status IN ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'REVISION_REQUESTED', 'APPROVED', 'FUNDS_RELEASED', 'PROOF_SUBMITTED', 'DISBURSED', 'REJECTED')),
  admin_note TEXT,
  converted_record_id TEXT REFERENCES csr_records(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_csr_submissions_applicant ON csr_submissions(applicant_user_id, status);
CREATE INDEX IF NOT EXISTS idx_csr_submissions_status ON csr_submissions(status, created_at);

CREATE TABLE IF NOT EXISTS csr_submission_logs (
  id TEXT PRIMARY KEY,
  submission_id TEXT NOT NULL REFERENCES csr_submissions(id) ON DELETE CASCADE,
  actor_user_id TEXT NOT NULL REFERENCES users(id),
  from_status TEXT,
  to_status TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_csr_submission_logs_submission ON csr_submission_logs(submission_id);

CREATE TABLE IF NOT EXISTS csr_media_attachments (
  id TEXT PRIMARY KEY,
  owner_type TEXT NOT NULL CHECK (owner_type IN ('RECORD', 'SUBMISSION')),
  owner_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('PROPOSAL', 'FIELD_PHOTO', 'IDENTITY_DOC', 'FUND_RELEASE_PROOF', 'HANDOVER_PROOF', 'PUBLIC_DOC')),
  visibility TEXT NOT NULL CHECK (visibility IN ('PUBLIC', 'PRIVATE')),
  original_filename TEXT NOT NULL,
  file_key TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  uploaded_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_csr_media_owner ON csr_media_attachments(owner_type, owner_id);
`

export const DEFAULT_DB_PATH = 'database/csr_digitek.sqlite'

export function createDrizzleDatabase(
  input: string | DatabaseConnectOptions = DEFAULT_DB_PATH,
): DatabaseConnection {
  const opts: DatabaseConnectOptions = typeof input === 'string' ? { dbPath: input } : input
  const rawDbPath = opts.dbPath
  const isMemory = rawDbPath === ':memory:'

  let url: string
  let authToken: string | undefined
  let isRemote = false

  if (isMemory) {
    url = ':memory:'
  } else if (opts.tursoUrl && /^libsql:\/\/|^https?:\/\//i.test(opts.tursoUrl)) {
    url = opts.tursoUrl.trim()
    authToken = opts.tursoAuthToken?.trim()
    isRemote = true
  } else if (rawDbPath && /^libsql:\/\/|^https?:\/\//i.test(rawDbPath)) {
    url = rawDbPath.trim()
    authToken = opts.tursoAuthToken?.trim()
    isRemote = true
  } else {
    const filePath = resolve(rawDbPath || DEFAULT_DB_PATH)
    mkdirSync(dirname(filePath), { recursive: true })
    url = pathToFileURL(filePath).href
  }

  const client = createClient(authToken ? { url, authToken } : { url })
  const db = drizzle(client, { schema })

  let initialized = false
  const init = async (): Promise<void> => {
    if (initialized) return
    await client.execute('PRAGMA foreign_keys = ON')
    if (!isMemory && !isRemote) {
      // Production-grade SQLite baseline PRAGMAs (konsultan-sqlite-engineer)
      await client.execute('PRAGMA journal_mode = WAL')
      await client.execute('PRAGMA busy_timeout = 5000')
      await client.execute('PRAGMA synchronous = NORMAL')
      await client.execute('PRAGMA cache_size = -20000')
      await client.execute('PRAGMA temp_store = MEMORY')
    }
    await client.executeMultiple(BOOTSTRAP_SCHEMA_SQL)
    initialized = true
  }

  return {
    client,
    db,
    isRemote,
    isMemory,
    init,
    close: () => {
      client.close()
    },
  }
}

export * from './schema'

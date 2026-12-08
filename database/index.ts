import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { neonConfig, Pool } from '@neondatabase/serverless'
import { drizzle as drizzleNeon } from 'drizzle-orm/neon-serverless'
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core'
import * as schema from './schema'

export type DrizzleDatabase = PgDatabase<PgQueryResultHKT, typeof schema>

export interface DatabaseConnection {
  db: DrizzleDatabase
  isRemote: boolean
  isMemory: boolean
  execRaw: (sqlText: string) => Promise<void>
  queryRaw: <T extends Record<string, unknown> = Record<string, unknown>>(
    sqlText: string,
    params?: unknown[],
  ) => Promise<T[]>
  init: () => Promise<void>
  close: () => Promise<void>
}

export interface DatabaseConnectOptions {
  databaseUrl?: string
  memory?: boolean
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
    if (!/^[A-Z0-9_]+$/i.test(key)) continue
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
  neon_auth_user_id TEXT UNIQUE,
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

ALTER TABLE users ADD COLUMN IF NOT EXISTS neon_auth_user_id TEXT UNIQUE;

CREATE TABLE IF NOT EXISTS csr_records (
  id TEXT PRIMARY KEY,
  category_code TEXT NOT NULL CHECK (category_code IN ('TEACHER_SUBSIDY', 'STUDENT_SCHOLARSHIP', 'SARPRAS_ASSET', 'MEAL_SCHEDULE', 'QURBAN_ANIMAL', 'LAZIS_CONTRIBUTION')),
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

CREATE TABLE IF NOT EXISTS csr_student_scholarships (
  record_id TEXT PRIMARY KEY REFERENCES csr_records(id) ON DELETE CASCADE,
  honorific TEXT NOT NULL,
  student_full_name TEXT NOT NULL,
  university_name TEXT NOT NULL,
  study_program TEXT NOT NULL,
  education_level TEXT NOT NULL CHECK (education_level IN ('D3', 'D4', 'S1', 'S2', 'S3')),
  funding_type TEXT NOT NULL CHECK (funding_type IN ('LUMP_SUM', 'PER_SEMESTER')),
  amount_idr INTEGER NOT NULL DEFAULT 0,
  semester_count INTEGER NOT NULL DEFAULT 1,
  total_disbursed_idr INTEGER NOT NULL DEFAULT 0,
  academic_period TEXT NOT NULL,
  scholarship_status TEXT NOT NULL CHECK (scholarship_status IN ('AKTIF', 'LULUS', 'SELESAI')),
  documentation_url TEXT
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
  category_code TEXT NOT NULL CHECK (category_code IN ('TEACHER_SUBSIDY', 'STUDENT_SCHOLARSHIP', 'SARPRAS_ASSET', 'MEAL_SCHEDULE', 'QURBAN_ANIMAL', 'LAZIS_CONTRIBUTION')),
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

CREATE INDEX IF NOT EXISTS idx_csr_submissions_applicant ON csr_submissions(applicant_user_id);
CREATE INDEX IF NOT EXISTS idx_csr_submissions_status ON csr_submissions(status, category_code);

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

export async function createDrizzleDatabase(
  opts: DatabaseConnectOptions = {},
): Promise<DatabaseConnection> {
  if (opts.memory) {
    // Dynamic import keeps PGlite strictly in Vitest and out of production server bundles
    const [{ PGlite }, { drizzle: drizzlePglite }] = await Promise.all([
      import('@electric-sql/pglite'),
      import('drizzle-orm/pglite'),
    ])
    const client = new PGlite()
    const db = drizzlePglite(client, { schema }) as unknown as DrizzleDatabase
    let initialized = false

    return {
      db,
      isRemote: false,
      isMemory: true,
      execRaw: async (sqlText: string) => {
        await client.exec(sqlText)
      },
      queryRaw: async <T extends Record<string, unknown>>(sqlText: string, params: unknown[] = []) => {
        const res = await client.query<T>(sqlText, params)
        return res.rows
      },
      init: async () => {
        if (initialized) return
        await client.exec(BOOTSTRAP_SCHEMA_SQL)
        initialized = true
      },
      close: async () => {
        await client.close()
      },
    }
  }

  loadEnvFileIfPresent()
  const databaseUrl = (opts.databaseUrl ?? process.env.DATABASE_URL ?? process.env.POSTGRES_URL ?? '').trim()
  if (!databaseUrl) {
    throw new Error('DATABASE_URL (Neon PostgreSQL) wajib diisi di .env.')
  }

  // Node 22+ and Vercel Serverless provide global WebSocket natively for Neon Pool transactions
  if (typeof globalThis.WebSocket !== 'undefined' && !neonConfig.webSocketConstructor) {
    neonConfig.webSocketConstructor = globalThis.WebSocket
  }

  const pool = new Pool({ connectionString: databaseUrl })
  const db = drizzleNeon(pool, { schema }) as unknown as DrizzleDatabase
  let initialized = false

  return {
    db,
    isRemote: true,
    isMemory: false,
    execRaw: async (sqlText: string) => {
      await pool.query(sqlText)
    },
    queryRaw: async <T extends Record<string, unknown>>(sqlText: string, params: unknown[] = []) => {
      const res = await pool.query<T>(sqlText, params)
      return res.rows
    },
    init: async () => {
      if (initialized) return
      await pool.query(BOOTSTRAP_SCHEMA_SQL)
      initialized = true
    },
    close: async () => {
      await pool.end()
    },
  }
}

export * from './schema'

import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import Database from 'better-sqlite3'
import { createDrizzleDatabase, DEFAULT_DB_PATH, loadEnvFileIfPresent } from './index'

const ORDERED_TABLES = [
  'users',
  'csr_records',
  'csr_teacher_subsidies',
  'csr_sarpras_assets',
  'csr_meal_schedules',
  'csr_qurban_animals',
  'csr_lazis_contributions',
  'csr_submissions',
  'csr_submission_logs',
  'csr_media_attachments',
] as const

async function importLocalSqliteToTurso() {
  loadEnvFileIfPresent()

  const tursoUrl = process.env.NUXT_TURSO_DATABASE_URL?.trim()
  const tursoAuthToken = process.env.NUXT_TURSO_AUTH_TOKEN?.trim()
  if (!tursoUrl || !tursoAuthToken) {
    throw new Error('NUXT_TURSO_DATABASE_URL dan NUXT_TURSO_AUTH_TOKEN wajib diisi di .env.')
  }

  const localPath = resolve(process.cwd(), process.env.NUXT_DB_PATH || DEFAULT_DB_PATH)
  if (!existsSync(localPath)) {
    throw new Error(`Database SQLite lokal tidak ditemukan di: ${localPath}`)
  }

  const localSqlite = new Database(localPath, { readonly: true })
  const remote = createDrizzleDatabase({ tursoUrl, tursoAuthToken })

  try {
    console.log(`[db:import-turso] Inisialisasi skema 10 tabel di Turso (${tursoUrl})...`)
    await remote.init()

    const statements: Array<{ sql: string; args: unknown[] }> = []
    const localCounts: Record<string, number> = {}

    for (const table of ORDERED_TABLES) {
      const rows = localSqlite.prepare(`SELECT * FROM ${table}`).all() as Array<
        Record<string, unknown>
      >
      localCounts[table] = rows.length
      if (rows.length === 0) continue

      const cols = Object.keys(rows[0]!)
      const placeholders = cols.map(() => '?').join(', ')
      const sqlStmt = `INSERT OR REPLACE INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})`

      for (const row of rows) {
        statements.push({
          sql: sqlStmt,
          args: cols.map((c) => row[c] ?? null),
        })
      }
    }

    console.log(`[db:import-turso] Mengirim ${statements.length} baris ke Turso dalam batch...`)
    if (statements.length > 0) {
      await remote.client.batch(statements as never, 'write')
    }

    console.log('[db:import-turso] Verifikasi jumlah baris Lokal vs Turso:')
    let allMatch = true
    for (const table of ORDERED_TABLES) {
      const res = await remote.client.execute(`SELECT COUNT(*) AS cnt FROM ${table}`)
      const remoteCount = Number(res.rows[0]?.cnt ?? 0)
      const localCount = localCounts[table] ?? 0
      const ok = remoteCount >= localCount
      if (!ok) allMatch = false
      console.log(`  - ${table.padEnd(26)} lokal=${localCount} | turso=${remoteCount} ${ok ? 'OK' : 'MISMATCH'}`)
    }

    if (!allMatch) {
      throw new Error('Jumlah baris di Turso tidak cocok dengan SQLite lokal.')
    }

    console.log('[db:import-turso] Selesai! Seluruh skema & data lokal berhasil diimpor ke Turso.')
  } finally {
    localSqlite.close()
    remote.close()
  }
}

importLocalSqliteToTurso().catch((err) => {
  console.error('[db:import-turso] Gagal:', err)
  process.exit(1)
})

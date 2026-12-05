import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'drizzle-kit'

// Load .env when Drizzle Kit CLI runs (`pnpm db:studio`, `db:push`, `db:generate`, `db:migrate`)
const envPath = resolve(process.cwd(), '.env')
if (existsSync(envPath)) {
  for (const rawLine of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const eqIndex = line.indexOf('=')
    if (eqIndex <= 0) continue
    const key = line.slice(0, eqIndex).trim()
    let val = line.slice(eqIndex + 1).trim()
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1)
    }
    if (key && process.env[key] === undefined) {
      process.env[key] = val
    }
  }
}

const tursoUrl = process.env.NUXT_TURSO_DATABASE_URL?.trim()
const tursoToken = process.env.NUXT_TURSO_AUTH_TOKEN?.trim()

export default defineConfig(
  tursoUrl && tursoToken
    ? {
        dialect: 'turso',
        schema: './database/schema.ts',
        out: './database/migrations',
        dbCredentials: {
          url: tursoUrl,
          authToken: tursoToken,
        },
      }
    : {
        dialect: 'sqlite',
        schema: './database/schema.ts',
        out: './database/migrations',
        dbCredentials: {
          url: process.env.NUXT_DB_PATH || './database/csr_digitek.sqlite',
        },
      },
)

# CSR Digitek Perkasa

Portal resmi transparansi penyaluran program Corporate Social Responsibility (CSR) internal **PT. Digital Teknologi Perkasa** dan portal pengajuan bantuan masyarakat pada 5 kategori program (Subsidi Tenaga Pengajar, Aset Sarpras Pendidikan, Jadwal Nasi Kotak, Hewan Qurban, dan Kontribusi LAZIS).

## Struktur Proyek

```text
├── app/                     # Nuxt 4 Frontend (halaman Guest, Pengajuan, Admin, Auth & Pinia stores)
├── database/                # Seluruh konfigurasi & data SQLite + Drizzle ORM
│   ├── csr_digitek.sqlite   # File database SQLite lokal (diabaikan git)
│   ├── drizzle.config.ts    # Konfigurasi Drizzle Kit & Drizzle Studio
│   ├── index.ts             # Factory koneksi better-sqlite3 + Drizzle ORM
│   ├── schema.ts            # Definisi skema 10 tabel CSR & index
│   ├── seed.ts              # Seeder awal (users, 5 pilar program, 7 status pengajuan)
│   └── migrations/          # File migrasi SQL hasil drizzle-kit generate
├── server/                  # Nitro API, Domain Services (Hexagonal/SOLID), & Adapters
├── shared/                  # Tipe domain bersama & formatter (UU PDP masking, Rupiah, tanggal)
├── storage/                 # Penyimpanan berkas publik & privat (Signed URL HMAC-SHA256 15 menit)
├── tests/                   # Suite pengujian Vitest (39 tests)
└── .archify/                # Diagram interaktif arsitektur & siklus hidup pengajuan (HTML)
```

## Menjalankan Proyek

```bash
# 1. Pasang dependensi
pnpm install

# 2. Salin template environment & isi kredensial lokal
cp .env.example .env

# 3. Seed database SQLite lokal (otomatis juga berjalan saat server pertama kali aktif)
pnpm db:seed

# 4. Jalankan aplikasi Nuxt
pnpm dev
```

## Kredensial & Variabel Lingkungan (`.env`)

Seluruh secret kriptografi dan kredensial awal disimpan di `.env` (diabaikan oleh `.gitignore`). Gunakan `.env.example` sebagai acuan saat menyiapkan lingkungan baru (`NUXT_SESSION_SECRET`, `NUXT_SIGNED_URL_SECRET`, `NUXT_DB_PATH`, `NUXT_STORAGE_DIR`, serta kredensial seed `CSR_SEED_*`).

## Manajemen Database SQLite (Drizzle ORM & Drizzle Studio UI)

Seluruh skema dan database SQLite tersimpan di folder `database/`. Untuk melihat dan mengedit isi tabel secara visual melalui browser:

```bash
pnpm db:studio
```

Perintah database lainnya:

| Perintah | Fungsi |
| :--- | :--- |
| `pnpm db:studio` | Membuka UI Drizzle Studio untuk melihat, memfilter, dan mengedit data SQLite |
| `pnpm db:generate` | Menghasilkan file migrasi SQL baru dari `database/schema.ts` ke `database/migrations/` |
| `pnpm db:push` | Menyinkronkan perubahan skema langsung ke `database/csr_digitek.sqlite` |
| `pnpm db:migrate` | Menjalankan migrasi SQL ke database |
| `pnpm db:seed` | Mengisi data awal jika database masih kosong |

## Akun Awal (Seed)

Kredensial akun awal mengikuti variabel `CSR_SEED_ADMIN_*` dan `CSR_SEED_APPLICANT_*` di file `.env` lokal Anda dan digunakan untuk masuk melalui formulir email & kata sandi di halaman `/masuk`.

## Pengujian & Build

```bash
pnpm test       # Menjalankan 40 unit & integration tests (Vitest + SQLite :memory:)
pnpm typecheck  # Pemeriksaan tipe TypeScript & Vue
pnpm build      # Build produksi Nuxt
```

## Diagram Arsitektur (Archify)

Diagram interaktif HTML (tervalidasi terhadap kode aktual) tersedia di folder `.archify/`:
- **Arsitektur Sistem**: `.archify/architecture-digitek-csr-20261202-131400/digitek-csr.html`
- **Siklus Hidup Pengajuan**: `.archify/lifecycle-submission-workflow-20261202-142600/submission-workflow.html`

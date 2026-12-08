# CSR Digitek Perkasa — Portal Transparansi & Pengajuan Bantuan CSR

Portal resmi pelaporan penyaluran **Corporate Social Responsibility (CSR)** internal dan layanan pengajuan bantuan masyarakat milik **PT. Digital Teknologi Perkasa** (Bandar Lampung).

Seluruh program dibiayai penuh dari anggaran CSR internal perusahaan — **tidak menghimpun donasi publik** dan **bebas biaya pengurusan** — dengan dua komitmen utama: akuntabilitas terbuka kepada masyarakat serta perlindungan data pribadi sesuai **UU Pelindungan Data Pribadi (UU PDP)**.

---

## Ringkasan Fitur Utama

### 1. Enam Kategori Program CSR Terbuka (`/program-csr`)
1. **Subsidi Tenaga Pengajar (`TEACHER_SUBSIDY`)** — Tunjangan pengajar non-ASN pada sekolah, madrasah, dan pesantren. Nama lengkap disamarkan menjadi inisial dan nominal individu tidak dipublikasikan.
2. **Beasiswa Mahasiswa (`STUDENT_SCHOLARSHIP`)** — Dukungan pendidikan jenjang `D3`, `D4`, `S1`, `S2`, hingga `S3` (skema per semester maupun sekaligus). Nama mahasiswa disamarkan, sedangkan jenjang, skema, dan nominal ditampilkan terbuka.
3. **Sarana & Prasarana Pendidikan (`SARPRAS_ASSET`)** — Hibah perangkat komputer, proyektor, furnitur, dan renovasi fasilitas belajar beserta dokumentasi serah terima.
4. **Pembagian Nasi Kotak (`MEAL_SCHEDULE`)** — Jadwal kegiatan Jumat Berkah, titik lokasi pembagian, serta capaian realisasi porsi.
5. **Penyaluran Hewan Qurban (`QURBAN_ANIMAL`)** — Pencatatan hewan qurban (`SAPI`, `KAMBING`, `DOMBA`), kelas bobot, tahun Hijriah, dan estimasi paket daging.
6. **Penyaluran melalui LAZIS (`LAZIS_CONTRIBUTION`)** — Zakat perusahaan, infak, dan tanggap bencana melalui lembaga amil resmi disertai nomor tanda terima yang disamarkan sebagian.

Setiap kategori mendukung pencarian, filter (tahun, wilayah, status/jenjang), serta ekspor **CSV** tanpa data pribadi (Zero-PII).

### 2. Alur Pengajuan Bantuan 7 Tahap & Gate Bukti Wajib (`/pengajuan` & `/admin`)
```text
DRAFT ──▶ SUBMITTED ──▶ UNDER_REVIEW ──┬──▶ REVISION_REQUESTED ──▶ SUBMITTED
                                        ├──▶ REJECTED
                                        └──▶ APPROVED
                                                │ (Wajib unggah bukti pencairan dana oleh Admin)
                                                ▼
                                         FUNDS_RELEASED
                                                │ (Wajib unggah bukti serah terima oleh Pemohon)
                                                ▼
                                        PROOF_SUBMITTED
                                                │ (Admin verifikasi & pilih bukti Publik vs Privat)
                                                ▼
                                           DISBURSED (Otomatis tercatat di laporan publik)
```
- **Wajib Bukti Pencairan (`FUND_RELEASE_PROOF`):** Admin tidak dapat mengubah status ke `FUNDS_RELEASED` tanpa melampirkan bukti pencairan dana (tersimpan `PRIVATE` dan langsung dapat dilihat pemohon melalui tautan sementara 15 menit). Tersedia pula fitur verifikasi ulang foto bukti cair.
- **Wajib Bukti Penyerahan (`HANDOVER_PROOF`):** Bantuan tidak dapat berstatus `DISBURSED` maupun dipublikasikan sebelum pemohon mengunggah bukti serah terima dan Admin memverifikasi berkas mana yang boleh tampil di publik (`PUBLIC`) dan mana yang tetap rahasia (`PRIVATE`).

### 3. Keamanan & Perlindungan Data (UU PDP)
- **Zero-PII di Laporan Publik:** Penyamaran otomatis nama perorangan (`maskPersonalName`) dan redaksi nomor bukti setor (`redactReceiptRef`).
- **Signed URL HMAC-SHA256 15 Menit:** Berkas privat (`PROPOSAL`, `IDENTITY_DOC`, `FUND_RELEASE_PROOF`, `HANDOVER_PROOF`) disimpan di prefix `private/` Cloudflare R2 dan dilayani melalui `/media/{MM}/{DD}/{id}?token=...` dengan header `Cache-Control: private, no-store` dan verifikasi kepemilikan sesi.
- **Persistensi Sesi Cookie `HttpOnly`:** Autentikasi terhubung ke **Neon Auth** (Managed Better Auth) dengan cookie `csr_session` bertanda tangan HMAC-SHA256 (masa berlaku 7 hari, hidrasi SSR otomatis via `app/plugins/auth.ts`).

### 4. Pipeline Optimasi Media WebP & Cloudflare R2
- **Client-Side (`app/utils/mediaConverter.ts` + `directUpload.ts`):** Gambar `PNG`/`JPG`/`JPEG` otomatis dikonversi ke `WebP` (maks. `1920px`, kualitas `0.82`) dan `PDF > 1 MB` dirender menjadi `.webp` vertikal ringan (maks. 10 halaman) di browser sebelum diunggah langsung ke **Cloudflare R2** lewat Presigned PUT URL (bebas batas payload 4,5 MB Vercel Serverless).
- **Server-Side Fallback (`server/utils/webpConverter.ts` + `R2FileStorageAdapter.ts`):** Jalur multipart & seeding otomatis mengonversi `PNG`/`JPEG` ke `WebP` dengan `sharp`.
- **Streaming & Pembersihan Objek Yatim:** Rute `/media/{MM}/{DD}/{id}` melakukan streaming langsung dari R2 (`sendStream`), dan penghapusan record otomatis menghapus objek terkait di R2.

### 5. Pengalaman Pengguna Modern
- **Halaman Penuh Per Menu:** `/` (Beranda), `/program-csr`, `/tata-kelola`, `/tentang-digitek`, `/pengajuan`, `/admin`, `/admin/pengajuan/[id]`, `/masuk`, `/daftar`.
- **Page Reload Checkpoint (`app/composables/usePageCheckpoint.ts`):** Menyimpan checkpoint tampilan terakhir (tab, filter, pilihan item, snapshot cache publik, dan posisi scroll) di `sessionStorage` agar reload browser kembali ke titik terakhir (dibersihkan otomatis saat logout).
- **PWA Khusus Pemohon:** `manifest.webmanifest`, `sw.js` (`NetworkOnly` untuk seluruh rute privat/API), penyimpanan draf & berkas offline di IndexedDB per akun, serta tombol kamera langsung.
- **Smooth Scroll & Scroll Reveal:** Integrasi `Lenis` + `GSAP` dan animasi scroll `.reveal`, `.reveal-top`, `.reveal-left`, `.reveal-right` (menghormati `prefers-reduced-motion`).

---

## Arsitektur Sistem

Proyek ini menerapkan **Hexagonal Architecture (Ports & Adapters)** dan prinsip **SOLID** di atas Nuxt 3 (compatibility v4) + Nitro server:

```mermaid
flowchart TB
    subgraph Client["Frontend — Nuxt 3/4 + Vue 3 + Tailwind CSS v4 + Pinia"]
        Pages["Pages: /, /program-csr, /tata-kelola, /tentang-digitek, /pengajuan, /admin"]
        WebP["Client Media Converter (browser-image-compression & pdfjs-dist)"]
        CP["Page Checkpoint (sessionStorage) & Offline Draft (IndexedDB)"]
    end

    subgraph Server["Backend — Nitro Server (Hexagonal / Ports & Adapters)"]
        API["server/api/* & server/routes/media/[month]/[day]/[id]"]
        Services["Domain Services: Auth, PublicCatalog, SubmissionWorkflow, AdminDistribution"]
        Registry["CsrCategoryRegistry (6 Strategy Handlers)"]
        Ports["Domain Ports (Repository, FileStorage, Notifier)"]
        Adapters["Adapters: PostgresCsrRepository, R2FileStorageAdapter (+Sharp), LocalFileStorageAdapter"]
    end

    subgraph Infra["Cloud Infrastructure"]
        NeonDB[("Neon PostgreSQL (11 Tabel, Drizzle ORM)")]
        NeonAuth["Neon Auth (Managed Better Auth)"]
        R2[("Cloudflare R2 (public/ & private/ + archive/)")]
    end

    Pages --> API
    Pages --> WebP
    WebP -->|"Presigned PUT (WebP)"| R2
    API --> Services
    Services --> Registry
    Services --> Ports
    Ports --> Adapters
    Adapters --> NeonDB
    Services --> NeonAuth
    Adapters --> R2
```

### Skema Database (11 Tabel PostgreSQL di `database/schema.ts`)
1. `users` (termasuk tautan `neon_auth_user_id`)
2. `csr_records` (induk publikasi 6 kategori)
3. `csr_teacher_subsidies`
4. `csr_student_scholarships`
5. `csr_sarpras_assets`
6. `csr_meal_schedules`
7. `csr_qurban_animals`
8. `csr_lazis_contributions`
9. `csr_submissions`
10. `csr_submission_logs` (jejak audit setiap transisi status)
11. `csr_media_attachments` (metadata lampiran publik & privat)

---

## Struktur Direktori

```text
├── app/
│   ├── assets/css/              # Design system Tailwind v4 (Navy & Cyan Digitek + scroll reveal)
│   ├── components/
│   │   ├── admin/               # Panel Admin (Sidebar, KPI, Review Queue, Record Manager & Modal)
│   │   ├── applicant/           # Formulir pengajuan, tracker 7 tahap, riwayat pemohon
│   │   ├── common/              # BrandArrowIcon, FileDropzone, StatusBadge
│   │   ├── layout/              # PublicNavbar (GSAP morph & drawer), PublicFooter
│   │   └── public/categories/   # 6 papan transparansi kategori CSR
│   ├── composables/             # usePageCheckpoint, useOfflineSubmissionDraft, usePwaInstall
│   ├── layouts/                 # Layout default publik
│   ├── pages/                   # /, /program-csr, /tata-kelola, /tentang-digitek, /pengajuan,
│   │                            # /masuk, /daftar, /admin, /admin/pengajuan/[id]
│   ├── plugins/                 # auth.ts (SSR hydration), smooth-scroll, scroll-reveal, pwa
│   ├── stores/                  # Pinia stores: auth, publicCsr, submission, adminCsr
│   └── utils/                   # mediaConverter.ts (WebP), directUpload.ts (R2 presigned PUT)
├── database/
│   ├── drizzle.config.ts        # Konfigurasi Drizzle Kit & Drizzle Studio (PostgreSQL)
│   ├── index.ts                 # Koneksi @neondatabase/serverless Pool & PGlite (Vitest)
│   ├── schema.ts                # Skema Drizzle pg-core 11 tabel & index
│   ├── seed.ts                  # Modul library seeder (Lampung 1/kategori + 1 pengajuan)
│   ├── seed-cli.ts              # CLI entrypoint untuk `pnpm db:seed`
│   ├── setup-neon.ts            # Inisialisasi tabel Neon, sinkron Neon Auth & bersihkan R2
│   ├── setup-r2-cors.ts         # Pengaturan aturan CORS bucket Cloudflare R2
│   ├── migrate-local-storage-to-r2.ts # Migrasi & arsip WebP berkas lokal ke R2
│   └── seed-assets/             # Aset gambar dokumentasi untuk seeding
├── public/
│   ├── icons/arrow web csr/     # 6 aset SVG ikon panah brand Digitek (navy, putih, cyan)
│   ├── images/                  # Logo resmi digitek.webp & digitek-putih.webp
│   ├── manifest.webmanifest     # Manifest PWA khusus pemohon
│   └── sw.js                    # Service Worker (NetworkOnly untuk rute sensitif UU PDP)
├── server/
│   ├── adapters/
│   │   ├── notifications/       # LogNotifierAdapter
│   │   ├── repositories/        # PostgresCsrRepository (Drizzle ORM + transaksi interaktif)
│   │   └── storage/             # R2FileStorageAdapter & LocalFileStorageAdapter (fallback test)
│   ├── api/                     # 28 endpoint REST Nitro (public, auth, submissions, admin, files, uploads)
│   ├── domain/
│   │   ├── categories/          # CsrCategoryRegistry & 6 Category Handlers
│   │   ├── ports/               # Interface Segregation Ports & Domain Errors
│   │   └── services/            # AuthService, PublicCsrCatalogService, SubmissionWorkflowService,
│   │                            # CsrDistributionAdminService
│   ├── routes/media/            # Streaming publik & privat /media/{MM}/{DD}/{id}
│   └── utils/                   # container.ts (DI Singleton), rateLimiter.ts, webpConverter.ts
├── shared/
│   ├── types/csr.ts             # Tipe domain, label kategori & status, state machine transitions
│   └── utils/                   # formatters.ts (UU PDP masking, Rupiah, tanggal), mediaSlug.ts
├── tests/                       # 8 file pengujian Vitest + PGlite in-memory (57 tests)
├── nuxt.config.ts               # Konfigurasi Nuxt 3/4, runtimeConfig, Google Fonts
├── pnpm-workspace.yaml          # Konfigurasi build scripts & peer rules pnpm v12
└── vitest.config.ts             # Konfigurasi Vitest
```

---

## Stack Teknologi

| Lapisan | Teknologi |
| :--- | :--- |
| **Framework & UI** | Nuxt 3 (`compatibilityVersion: 4`), Vue 3, TypeScript, Tailwind CSS v4, Pinia, Lucide Icons, Lenis, GSAP |
| **Database & ORM** | Neon PostgreSQL (`@neondatabase/serverless`), Drizzle ORM (`drizzle-orm/pg-core`), Drizzle Kit & Studio |
| **Autentikasi** | Neon Auth (Managed Better Auth) + Cookie `HttpOnly` HMAC-SHA256 |
| **Object Storage** | Cloudflare R2 (`@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`) |
| **Optimasi Media** | `browser-image-compression`, `pdfjs-dist` (client-side), `sharp` (server-side & CLI) |
| **Pengujian** | Vitest + `@electric-sql/pglite` (in-memory PostgreSQL) |

---

## Menjalankan Proyek Secara Lokal

### Prasyarat
- Node.js `>= 20`
- `pnpm` (`v10+` / `v12`)
- Akun & kredensial **Neon PostgreSQL**, **Neon Auth**, dan **Cloudflare R2**

### Langkah Setup
```bash
# 1. Pasang dependensi
pnpm install

# 2. Salin template environment lalu isi variabel rahasia pada .env
cp .env.example .env

# 3. Inisialisasi 11 tabel PostgreSQL di Neon & sinkronisasi akun dasar ke Neon Auth
pnpm db:setup-neon

# 4. Pasang aturan CORS pada bucket Cloudflare R2 (untuk direct browser PUT upload)
pnpm r2:setup-cors

# 5. (Opsional) Isi data contoh 1 program per kategori (6 kategori) + 1 pengajuan wilayah Lampung
pnpm db:seed

# 6. Jalankan development server
pnpm dev
```

### Daftar Variabel Lingkungan (`.env`)
Gunakan [`.env.example`](./.env.example) sebagai acuan (jangan pernah commit `.env`):
- `NUXT_SESSION_SECRET`, `NUXT_SIGNED_URL_SECRET` — secret acak minimal 32 karakter
- `NUXT_PUBLIC_SITE_URL` — URL publik situs (mis. `http://localhost:3000` atau domain produksi)
- `DATABASE_URL`, `DATABASE_URL_UNPOOLED` — koneksi Neon PostgreSQL
- `NEON_AUTH_BASE_URL` — endpoint Managed Better Auth dari Neon Console
- `NUXT_R2_ENDPOINT`, `NUXT_R2_ACCESS_KEY_ID`, `NUXT_R2_SECRET_ACCESS_KEY`, `NUXT_R2_BUCKET` — kredensial Cloudflare R2
- `CSR_SEED_ADMIN_EMAIL`, `CSR_SEED_ADMIN_PASSWORD`, `CSR_SEED_APPLICANT_EMAIL`, `CSR_SEED_APPLICANT_PASSWORD` — kredensial akun awal untuk `db:setup-neon` / `db:seed`

---

## Perintah CLI

| Perintah | Fungsi |
| :--- | :--- |
| `pnpm dev` | Menjalankan server pengembangan Nuxt (`http://localhost:3000`) |
| `pnpm build` | Build produksi client, SSR, dan Nitro server (`.output/server/index.mjs`) |
| `pnpm typecheck` | Pemeriksaan tipe TypeScript & Vue (`nuxt typecheck`) |
| `pnpm test` | Menjalankan seluruh 8 suite pengujian Vitest + PGlite (**57 tests**) |
| `pnpm db:setup-neon` | Inisialisasi 11 tabel Neon, bersihkan objek dummy R2, & sinkron akun Neon Auth |
| `pnpm db:seed` | Mengisi data awal Lampung (6 kategori + 1 pengajuan) jika database masih kosong |
| `pnpm db:studio` | Membuka Drizzle Studio UI untuk inspeksi & pengelolaan tabel Neon PostgreSQL |
| `pnpm db:generate` / `db:push` / `db:migrate` | Manajemen skema & migrasi Drizzle Kit |
| `pnpm r2:setup-cors` | Mengonfigurasi aturan CORS (`PUT`, `GET`, `HEAD`) di bucket R2 |
| `pnpm r2:migrate-local-storage` | Mengonversi & memigrasi berkas lokal `storage/` ke arsip R2 (`archive/legacy-storage/`) |

---

## Lisensi & Kepemilikan

Hak cipta &copy; 2026 **PT. Digital Teknologi Perkasa** — Bandar Lampung.

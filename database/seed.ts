import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { count, eq } from 'drizzle-orm'
import { hashPassword } from '../server/domain/services/AuthService'
import { createDrizzleDatabase, DEFAULT_DB_PATH, type DrizzleDatabase } from './index'
import {
  csrLazisContributions,
  csrMealSchedules,
  csrMediaAttachments,
  csrQurbanAnimals,
  csrRecords,
  csrSarprasAssets,
  csrSubmissionLogs,
  csrSubmissions,
  csrTeacherSubsidies,
  users,
} from './schema'

export interface SeedCredentials {
  adminEmail?: string
  adminPassword?: string
  applicantEmail?: string
  applicantPassword?: string
}

export interface SeedSummary {
  seeded: boolean
  users: number
  publishedRecords: number
  draftRecords: number
  submissions: number
  attachments: number
}

export function loadLocalEnvIfPresent(): void {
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

function buildSamplePdfBuffer(title: string, subtitle: string): Buffer {
  const safeTitle = title.replace(/[()\\]/g, '')
  const safeSubtitle = subtitle.replace(/[()\\]/g, '')
  const stream = `BT /F1 14 Tf 50 750 Td (${safeTitle}) Tj 0 -24 Td /F1 11 Tf (${safeSubtitle}) Tj ET`
  const pdf = [
    '%PDF-1.4',
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj',
    `4 0 obj << /Length ${Buffer.byteLength(stream, 'utf8')} >> stream\n${stream}\nendstream endobj`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
    'xref',
    '0 6',
    '0000000000 65535 f ',
    '0000000009 00000 n ',
    '0000000058 00000 n ',
    '0000000115 00000 n ',
    '0000000241 00000 n ',
    '0000000410 00000 n ',
    'trailer << /Size 6 /Root 1 0 R >>',
    'startxref',
    '478',
    '%%EOF',
  ].join('\n')
  return Buffer.from(pdf, 'utf8')
}

const SAMPLE_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
)

function ensureSeedFile(
  storageDir: string,
  visibility: 'PUBLIC' | 'PRIVATE',
  fileKey: string,
  content: Buffer,
): number {
  const bucket = visibility === 'PUBLIC' ? 'public' : 'private'
  const fullPath = resolve(storageDir, bucket, fileKey)
  mkdirSync(dirname(fullPath), { recursive: true })
  if (!existsSync(fullPath)) {
    writeFileSync(fullPath, content)
  }
  return content.byteLength
}

export async function seedDatabase(
  db: DrizzleDatabase,
  storageDir: string,
  credentials?: SeedCredentials,
): Promise<SeedSummary> {
  const existingUsers = (await db.select({ cnt: count() }).from(users).get())?.cnt ?? 0
  if (existingUsers > 0) {
    const publishedRecords =
      (
        await db
          .select({ cnt: count() })
          .from(csrRecords)
          .where(eq(csrRecords.status, 'PUBLISHED'))
          .get()
      )?.cnt ?? 0
    const draftRecords =
      (
        await db
          .select({ cnt: count() })
          .from(csrRecords)
          .where(eq(csrRecords.status, 'DRAFT'))
          .get()
      )?.cnt ?? 0
    const submissions = (await db.select({ cnt: count() }).from(csrSubmissions).get())?.cnt ?? 0
    const attachments =
      (await db.select({ cnt: count() }).from(csrMediaAttachments).get())?.cnt ?? 0

    return {
      seeded: false,
      users: existingUsers,
      publishedRecords,
      draftRecords,
      submissions,
      attachments,
    }
  }

  loadLocalEnvIfPresent()

  const adminId = 'usr-admin-digitek-001'
  const appPesantrenId = 'usr-app-alhikmah-002'
  const appMasjidId = 'usr-app-alfalah-003'
  const appKomunitasId = 'usr-app-bekasi-004'
  const appYayasanId = 'usr-app-tunas-005'

  const adminEmail = (
    credentials?.adminEmail ||
    process.env.CSR_SEED_ADMIN_EMAIL ||
    'admin@digitekperkasa.com'
  )
    .trim()
    .toLowerCase()
  const adminPassword = credentials?.adminPassword || process.env.CSR_SEED_ADMIN_PASSWORD
  const applicantEmail = (
    credentials?.applicantEmail ||
    process.env.CSR_SEED_APPLICANT_EMAIL ||
    'pesantren@alhikmah.or.id'
  )
    .trim()
    .toLowerCase()
  const applicantPassword =
    credentials?.applicantPassword || process.env.CSR_SEED_APPLICANT_PASSWORD

  if (!adminPassword || !applicantPassword) {
    throw new Error(
      'Kredensial seed belum dikonfigurasi. Isi CSR_SEED_ADMIN_PASSWORD dan CSR_SEED_APPLICANT_PASSWORD di file .env (lihat .env.example).',
    )
  }

  const adminHash = hashPassword(adminPassword)
  const applicantHash = hashPassword(applicantPassword)

  await db.transaction(async (tx) => {
    // 1. Users (1 Admin + 4 Applicants)
    await tx.insert(users)
      .values([
        {
          id: adminId,
          fullName: 'Tim CSR PT. Digital Teknologi Perkasa',
          email: adminEmail,
          phone: '081122334455',
          passwordHash: adminHash,
          role: 'ADMIN',
          applicantType: null,
          organizationName: 'PT. Digital Teknologi Perkasa',
          isVerified: 1,
          isSuspended: 0,
          createdAt: '2025-01-05T02:00:00.000Z',
          updatedAt: '2025-01-05T02:00:00.000Z',
        },
        {
          id: appPesantrenId,
          fullName: 'Ust. Ahmad Fauzi',
          email: applicantEmail,
          phone: '081234567801',
          passwordHash: applicantHash,
          role: 'APPLICANT',
          applicantType: 'LEMBAGA_PENDIDIKAN',
          organizationName: 'Pesantren Al-Hikmah Bandung',
          isVerified: 1,
          isSuspended: 0,
          createdAt: '2025-03-12T04:10:00.000Z',
          updatedAt: '2025-03-12T04:10:00.000Z',
        },
        {
          id: appMasjidId,
          fullName: 'H. Ridwan Kamiluddin',
          email: 'dkm@masjidalfalah.or.id',
          phone: '081234567802',
          passwordHash: applicantHash,
          role: 'APPLICANT',
          applicantType: 'PENGURUS_MASJID',
          organizationName: 'DKM Masjid Al-Falah Bekasi',
          isVerified: 1,
          isSuspended: 0,
          createdAt: '2025-04-18T06:20:00.000Z',
          updatedAt: '2025-04-18T06:20:00.000Z',
        },
        {
          id: appKomunitasId,
          fullName: 'Rina Kusuma Dewi',
          email: 'komunitas@berbagibekasi.id',
          phone: '081234567803',
          passwordHash: applicantHash,
          role: 'APPLICANT',
          applicantType: 'KOMUNITAS',
          organizationName: 'Komunitas Berbagi Bekasi',
          isVerified: 1,
          isSuspended: 0,
          createdAt: '2025-08-02T03:00:00.000Z',
          updatedAt: '2025-08-02T03:00:00.000Z',
        },
        {
          id: appYayasanId,
          fullName: 'Bambang Sutrisno',
          email: 'yayasan@tunasbangsa.or.id',
          phone: '081234567804',
          passwordHash: applicantHash,
          role: 'APPLICANT',
          applicantType: 'YAYASAN',
          organizationName: 'Yayasan Pendidikan Tunas Bangsa Bogor',
          isVerified: 0,
          isSuspended: 0,
          createdAt: '2026-01-14T08:15:00.000Z',
          updatedAt: '2026-01-14T08:15:00.000Z',
        },
      ])
      .run()

    // 2A. 6 Teacher Subsidies (PUBLISHED)
    const teacherSeeds = [
      {
        id: 'rec-teacher-001',
        title: 'Subsidi Pengajar Tahfidz & Fiqih Pesantren Al-Hikmah',
        description:
          'Program tunjangan bulanan tenaga pengajar non-ASN untuk mendukung kegiatan belajar santri yatim dan dhuafa di Kabupaten Bandung.',
        region: 'Bandung',
        year: 2026,
        beneficiaries: 45,
        publishedAt: '2026-01-20T03:00:00.000Z',
        honorific: 'Bpk.',
        fullName: 'Ahmad Rohim',
        institution: 'Pesantren Al-Hikmah Bandung',
        field: 'Tahfidz & Ilmu Fiqih',
        period: 'Januari - Desember 2026',
        status: 'AKTIF' as const,
        scheme: 'Tunjangan Bulanan Tetap',
        amount: 2000000,
      },
      {
        id: 'rec-teacher-002',
        title: 'Subsidi Guru Honorer Matematika MI Nurul Iman',
        description:
          'Dukungan kesejahteraan guru honorer bidang eksakta guna memperkuat literasi numerasi siswa madrasah ibtidaiyah di Bekasi Timur.',
        region: 'Bekasi',
        year: 2026,
        beneficiaries: 62,
        publishedAt: '2026-02-05T03:00:00.000Z',
        honorific: 'Ibu',
        fullName: 'Siti Nurhaliza',
        institution: 'MI Nurul Iman Bekasi',
        field: 'Matematika & Sains Dasar',
        period: 'Februari - Desember 2026',
        status: 'AKTIF' as const,
        scheme: 'Tunjangan Bulanan Tetap',
        amount: 1750000,
      },
      {
        id: 'rec-teacher-003',
        title: 'Subsidi Pengajar Bahasa Inggris & Literasi Digital',
        description:
          'Pendampingan operasional pengajar bahasa Inggris dan pengenalan komputer dasar bagi siswa MTs swasta di kawasan Bogor Barat.',
        region: 'Bogor',
        year: 2026,
        beneficiaries: 54,
        publishedAt: '2026-03-10T04:00:00.000Z',
        honorific: 'Ust.',
        fullName: 'Muhammad Fajar Hidayat',
        institution: 'MTs Darussalam Bogor',
        field: 'Bahasa Inggris & TIK',
        period: 'Maret - Desember 2026',
        status: 'AKTIF' as const,
        scheme: 'Tunjangan Pengajar + Modul Ajar',
        amount: 2250000,
      },
      {
        id: 'rec-teacher-004',
        title: 'Subsidi Guru PAUD & TK Inklusi Harapan Bangsa',
        description:
          'Bantuan tunjangan rutin bagi pendidik anak usia dini yang melayani keluarga pekerja sektor informal di Jakarta Selatan.',
        region: 'Jakarta Selatan',
        year: 2026,
        beneficiaries: 38,
        publishedAt: '2026-04-02T03:30:00.000Z',
        honorific: 'Ibu',
        fullName: 'Dewi Kartika Sari',
        institution: 'PAUD Inklusi Harapan Bangsa',
        field: 'Pendidikan Anak Usia Dini',
        period: 'April - Desember 2026',
        status: 'AKTIF' as const,
        scheme: 'Tunjangan Bulanan Tetap',
        amount: 1800000,
      },
      {
        id: 'rec-teacher-005',
        title: 'Subsidi Pengajar Pemrograman Dasar SMK Bina Karya',
        description:
          'Program dukungan praktisi pengajar rekayasa perangkat lunak untuk kelas vokasi di Depok sepanjang tahun ajaran 2025.',
        region: 'Depok',
        year: 2025,
        beneficiaries: 70,
        publishedAt: '2025-02-15T04:00:00.000Z',
        honorific: 'Bpk.',
        fullName: 'Hendra Wijaya Kusuma',
        institution: 'SMK Bina Karya Depok',
        field: 'Rekayasa Perangkat Lunak',
        period: 'Januari - Desember 2025',
        status: 'SELESAI' as const,
        scheme: 'Insentif Praktisi Vokasi',
        amount: 2500000,
      },
      {
        id: 'rec-teacher-006',
        title: 'Subsidi Guru Baca Tulis Al-Quran TPA Al-Ikhlas',
        description:
          'Penyaluran insentif bulanan bagi pengajar sore TPA Al-Ikhlas Yogyakarta periode tahun 2025.',
        region: 'Yogyakarta',
        year: 2025,
        beneficiaries: 48,
        publishedAt: '2025-03-01T04:00:00.000Z',
        honorific: 'Ibu',
        fullName: 'Nurul Aini',
        institution: 'TPA Al-Ikhlas Sleman Yogyakarta',
        field: 'Baca Tulis Al-Quran',
        period: 'Januari - Desember 2025',
        status: 'SELESAI' as const,
        scheme: 'Tunjangan Bulanan Tetap',
        amount: 1500000,
      },
    ]

    for (const t of teacherSeeds) {
      await tx.insert(csrRecords)
        .values({
          id: t.id,
          categoryCode: 'TEACHER_SUBSIDY',
          title: t.title,
          description: t.description,
          region: t.region,
          year: t.year,
          status: 'PUBLISHED',
          totalBeneficiaries: t.beneficiaries,
          coverImageUrl: null,
          publishedAt: t.publishedAt,
          createdBy: adminId,
          createdAt: t.publishedAt,
          updatedAt: t.publishedAt,
        })
        .run()
      await tx.insert(csrTeacherSubsidies)
        .values({
          recordId: t.id,
          honorific: t.honorific,
          teacherFullName: t.fullName,
          institutionName: t.institution,
          teachingField: t.field,
          subsidyPeriod: t.period,
          subsidyStatus: t.status,
          subsidyScheme: t.scheme,
          monthlyAmountIdr: t.amount,
        })
        .run()
    }

    // 2B. 6 Sarpras Assets (PUBLISHED)
    const sarprasSeeds = [
      {
        id: 'rec-sarpras-001',
        title: 'Hibah 12 Unit Komputer Lab TIK Pesantren Al-Hikmah',
        description:
          'Penyerahan paket lengkap komputer desktop, monitor IPS, dan jaringan LAN untuk laboratorium literasi digital santri.',
        region: 'Bandung',
        year: 2026,
        beneficiaries: 180,
        publishedAt: '2026-02-18T05:00:00.000Z',
        itemName: 'Komputer Desktop Lab Pendidikan + Monitor 22"',
        units: 12,
        category: 'Perangkat Komputer',
        institution: 'Pesantren Al-Hikmah Bandung',
        handoverDate: '2026-02-16',
        condition: 'BARU' as const,
        photo: '/images/sarpras-lab-komputer.png',
      },
      {
        id: 'rec-sarpras-002',
        title: 'Bantuan 4 Unit Proyektor LCD & Layar Kelas MTs Al-Munawwarah',
        description:
          'Pengadaan proyektor presentasi dan sound system ruang kelas agar pembelajaran visual lebih interaktif.',
        region: 'Bekasi',
        year: 2026,
        beneficiaries: 220,
        publishedAt: '2026-03-22T05:00:00.000Z',
        itemName: 'Proyektor LCD Full HD & Layar Tripod',
        units: 4,
        category: 'Proyektor & Audio',
        institution: 'MTs Al-Munawwarah Bekasi',
        handoverDate: '2026-03-20',
        condition: 'BARU' as const,
        photo: '/images/sarpras-proyektor.png',
      },
      {
        id: 'rec-sarpras-003',
        title: 'Pengadaan 30 Set Meja & Kursi Belajar SD Islam Terpadu Cendekia',
        description:
          'Peremajaan furnitur ruang kelas ergonomis untuk menggantikan meja kayu lama yang sudah rusak.',
        region: 'Bogor',
        year: 2026,
        beneficiaries: 90,
        publishedAt: '2026-04-28T06:00:00.000Z',
        itemName: 'Meja & Kursi Belajar Ergonomis Siswa',
        units: 30,
        category: 'Furnitur Kelas',
        institution: 'SDIT Cendekia Bogor',
        handoverDate: '2026-04-25',
        condition: 'BARU' as const,
        photo: '/images/sarpras-lab-komputer.png',
      },
      {
        id: 'rec-sarpras-004',
        title: 'Renovasi Atap & Perpustakaan Madrasah Diniyah Al-Ihsan',
        description:
          'Perbaikan plafon anti-bocor, rak buku bacaan, serta pencahayaan LED untuk ruang baca santri.',
        region: 'Depok',
        year: 2026,
        beneficiaries: 135,
        publishedAt: '2026-06-14T04:00:00.000Z',
        itemName: 'Paket Renovasi Ruang Perpustakaan & 6 Rak Buku',
        units: 1,
        category: 'Renovasi Ruang',
        institution: 'Madrasah Diniyah Al-Ihsan Depok',
        handoverDate: '2026-06-12',
        condition: 'RENOVASI_SELESAI' as const,
        photo: '/images/sarpras-proyektor.png',
      },
      {
        id: 'rec-sarpras-005',
        title: 'Hibah 8 Unit Laptop Praktik Coding SMK Muhammadiyah',
        description:
          'Dukungan perangkat praktik pemrograman web bagi siswa jurusan RPL dari keluarga prasejahtera.',
        region: 'Surabaya',
        year: 2025,
        beneficiaries: 110,
        publishedAt: '2025-07-19T05:00:00.000Z',
        itemName: 'Laptop Praktik Pemrograman RAM 16GB SSD',
        units: 8,
        category: 'Perangkat Komputer',
        institution: 'SMK Muhammadiyah 2 Surabaya',
        handoverDate: '2025-07-17',
        condition: 'BARU' as const,
        photo: '/images/sarpras-lab-komputer.png',
      },
      {
        id: 'rec-sarpras-006',
        title: 'Bantuan 5 Unit Proyektor & Papan Tulis Interaktif Madrasah Semarang',
        description:
          'Fasilitas multimedia ruang belajar untuk mendukung kurikulum merdeka di wilayah Semarang Utara.',
        region: 'Semarang',
        year: 2025,
        beneficiaries: 195,
        publishedAt: '2025-10-08T05:00:00.000Z',
        itemName: 'Proyektor Kelas & Papan Tulis Kaca',
        units: 5,
        category: 'Proyektor & Audio',
        institution: 'MA Al-Fattah Semarang',
        handoverDate: '2025-10-05',
        condition: 'BAIK' as const,
        photo: '/images/sarpras-proyektor.png',
      },
    ]

    for (const s of sarprasSeeds) {
      await tx.insert(csrRecords)
        .values({
          id: s.id,
          categoryCode: 'SARPRAS_ASSET',
          title: s.title,
          description: s.description,
          region: s.region,
          year: s.year,
          status: 'PUBLISHED',
          totalBeneficiaries: s.beneficiaries,
          coverImageUrl: s.photo,
          publishedAt: s.publishedAt,
          createdBy: adminId,
          createdAt: s.publishedAt,
          updatedAt: s.publishedAt,
        })
        .run()
      await tx.insert(csrSarprasAssets)
        .values({
          recordId: s.id,
          itemName: s.itemName,
          unitCount: s.units,
          assetCategory: s.category,
          recipientInstitution: s.institution,
          handoverDate: s.handoverDate,
          conditionStatus: s.condition,
          documentationUrl: s.photo,
        })
        .run()
    }

    // 2C. 6 Meal Schedules (PUBLISHED)
    const mealSeeds = [
      {
        id: 'rec-meal-001',
        title: 'Jumat Berkah Batch #42 — Masjid Al-Falah Bekasi',
        description:
          'Pembagian paket nasi kotak bergizi lengkap dengan buah dan air mineral usai sholat Jumat bagi pekerja harian dan warga sekitar.',
        region: 'Bekasi',
        year: 2026,
        beneficiaries: 350,
        publishedAt: '2026-11-28T05:00:00.000Z',
        batch: 'Jumat Berkah Batch #42',
        date: '2026-12-04',
        time: '11:30 - 13:30 WIB',
        point: 'Halaman Masjid Al-Falah, Bekasi Barat',
        target: 'Pengemudi ojek online, pekerja harian & warga dhuafa',
        planned: 350,
        realized: 0,
        status: 'AKAN_DATANG' as const,
        photo: '/images/nasi-kotak-jumat.png',
      },
      {
        id: 'rec-meal-002',
        title: 'Jumat Berkah Batch #43 — Kawasan Stasiun Depok Baru',
        description:
          'Agenda rutin penyaluran makanan siap santap untuk petugas kebersihan, buruh harian, dan lansia di sekitar Depok Baru.',
        region: 'Depok',
        year: 2026,
        beneficiaries: 300,
        publishedAt: '2026-11-29T05:00:00.000Z',
        batch: 'Jumat Berkah Batch #43',
        date: '2026-12-11',
        time: '11:45 - 13:30 WIB',
        point: 'Selasar Masjid Al-Mujahidin, Depok Baru',
        target: 'Petugas kebersihan & masyarakat prasejahtera',
        planned: 300,
        realized: 0,
        status: 'AKAN_DATANG' as const,
        photo: '/images/nasi-kotak-jumat.png',
      },
      {
        id: 'rec-meal-003',
        title: 'Jumat Berkah Batch #41 — Pasar Minggu Jakarta Selatan',
        description:
          'Distribusi langsung nasi kotak hangat yang sedang berjalan bersama relawan lokal dan pengurus RW setempat.',
        region: 'Jakarta Selatan',
        year: 2026,
        beneficiaries: 400,
        publishedAt: '2026-12-01T02:00:00.000Z',
        batch: 'Jumat Berkah Batch #41',
        date: '2026-12-01',
        time: '11:00 - 14:00 WIB',
        point: 'Posko Warga RW 04 Pasar Minggu, Jakarta Selatan',
        target: 'Pedagang kaki lima, buruh angkut & lansia',
        planned: 400,
        realized: 280,
        status: 'BERLANGSUNG' as const,
        photo: '/images/nasi-kotak-jumat.png',
      },
      {
        id: 'rec-meal-004',
        title: 'Jumat Berkah Batch #40 — Cicendo Bandung',
        description:
          'Penyaluran 450 porsi nasi kotak sehat ke panti asuhan dan keluarga pasien rawat jalan RS sekitar Cicendo.',
        region: 'Bandung',
        year: 2026,
        beneficiaries: 450,
        publishedAt: '2026-11-20T07:00:00.000Z',
        batch: 'Jumat Berkah Batch #40',
        date: '2026-11-20',
        time: '11:30 - 13:15 WIB',
        point: 'Masjid Al-Istiqomah Cicendo, Bandung',
        target: 'Keluarga pasien dhuafa & anak yatim',
        planned: 450,
        realized: 450,
        status: 'SELESAI' as const,
        photo: '/images/nasi-kotak-jumat.png',
      },
      {
        id: 'rec-meal-005',
        title: 'Berbagi Pangan Ramadhan Batch #32 — Bogor Tengah',
        description:
          'Pembagian paket buka puasa dan nasi kotak lengkap sepanjang pekan terakhir Ramadhan 1447 H.',
        region: 'Bogor',
        year: 2026,
        beneficiaries: 600,
        publishedAt: '2026-03-27T11:00:00.000Z',
        batch: 'Berbagi Pangan Ramadhan #32',
        date: '2026-03-27',
        time: '16:30 - 18:15 WIB',
        point: 'Alun-Alun & Masjid Agung Bogor',
        target: 'Musafir, pekerja harian & warga kurang mampu',
        planned: 600,
        realized: 620,
        status: 'SELESAI' as const,
        photo: '/images/nasi-kotak-jumat.png',
      },
      {
        id: 'rec-meal-006',
        title: 'Jumat Berkah Akhir Tahun 2025 — Wonokromo Surabaya',
        description:
          'Penyaluran 500 paket makanan bergizi akhir tahun bagi warga bantaran rel dan pekerja informal Surabaya.',
        region: 'Surabaya',
        year: 2025,
        beneficiaries: 500,
        publishedAt: '2025-12-19T07:00:00.000Z',
        batch: 'Jumat Berkah Batch #24',
        date: '2025-12-19',
        time: '11:30 - 13:30 WIB',
        point: 'Masjid Al-Ikhlas Wonokromo, Surabaya',
        target: 'Warga prasejahtera & pekerja informal',
        planned: 500,
        realized: 500,
        status: 'SELESAI' as const,
        photo: '/images/nasi-kotak-jumat.png',
      },
    ]

    for (const m of mealSeeds) {
      await tx.insert(csrRecords)
        .values({
          id: m.id,
          categoryCode: 'MEAL_SCHEDULE',
          title: m.title,
          description: m.description,
          region: m.region,
          year: m.year,
          status: 'PUBLISHED',
          totalBeneficiaries: m.beneficiaries,
          coverImageUrl: m.photo,
          publishedAt: m.publishedAt,
          createdBy: adminId,
          createdAt: m.publishedAt,
          updatedAt: m.publishedAt,
        })
        .run()
      await tx.insert(csrMealSchedules)
        .values({
          recordId: m.id,
          batchName: m.batch,
          scheduledDate: m.date,
          scheduledTime: m.time,
          distributionPoint: m.point,
          targetAudience: m.target,
          plannedPortions: m.planned,
          realizedPortions: m.realized,
          scheduleStatus: m.status,
          documentationUrl: m.photo,
        })
        .run()
    }

    // 2D. 4 Qurban Animals (PUBLISHED)
    const qurbanSeeds = [
      {
        id: 'rec-qurban-001',
        title: 'Penyaluran 3 Ekor Sapi Qurban 1447 H — Masjid Al-Falah & Desa Binaan',
        description:
          'Penyembelihan dan distribusi daging qurban higienis menggunakan besek bambu ramah lingkungan untuk warga Bekasi dan sekitarnya.',
        region: 'Bekasi',
        year: 2026,
        beneficiaries: 450,
        publishedAt: '2026-05-29T06:00:00.000Z',
        hijri: '1447 H',
        type: 'SAPI' as const,
        count: 3,
        weight: 'Sapi Limousin & PO (~420-480 kg/ekor)',
        location: 'Masjid Al-Falah Bekasi & Desa Muara Gembong',
        packages: 450,
        photo: '/images/qurban-distribusi.png',
      },
      {
        id: 'rec-qurban-002',
        title: 'Distribusi 8 Ekor Domba Qurban 1447 H — Pesantren Pelosok Bandung Barat',
        description:
          'Penyaluran domba qurban sehat bersertifikat SKKH bagi santri dan warga desa pegunungan yang minim pequrban.',
        region: 'Bandung',
        year: 2026,
        beneficiaries: 240,
        publishedAt: '2026-05-29T07:00:00.000Z',
        hijri: '1447 H',
        type: 'DOMBA' as const,
        count: 8,
        weight: 'Domba Garut Kelas A (~35-40 kg/ekor)',
        location: 'Pesantren Al-Hikmah & Desa Cililin, Bandung Barat',
        packages: 240,
        photo: '/images/qurban-distribusi.png',
      },
      {
        id: 'rec-qurban-003',
        title: 'Penyaluran 2 Ekor Sapi Qurban 1446 H — Gunungkidul Yogyakarta',
        description:
          'Program Tebar Qurban Nusantara PT. Digital Teknologi Perkasa ke desa pelosok Gunungkidul pada Idul Adha 1446 H.',
        region: 'Yogyakarta',
        year: 2025,
        beneficiaries: 310,
        publishedAt: '2025-06-08T06:00:00.000Z',
        hijri: '1446 H',
        type: 'SAPI' as const,
        count: 2,
        weight: 'Sapi Jawa Super (~400 kg/ekor)',
        location: 'Masjid Al-Barokah, Kecamatan Rongkop, Gunungkidul',
        packages: 310,
        photo: '/images/qurban-distribusi.png',
      },
      {
        id: 'rec-qurban-004',
        title: 'Distribusi 6 Ekor Kambing Qurban 1446 H — Bogor Timur',
        description:
          'Penyaluran kambing qurban untuk warga kurang mampu di sekitar kawasan Cariu dan Jonggol, Kabupaten Bogor.',
        region: 'Bogor',
        year: 2025,
        beneficiaries: 180,
        publishedAt: '2025-06-08T08:00:00.000Z',
        hijri: '1446 H',
        type: 'KAMBING' as const,
        count: 6,
        weight: 'Kambing Jawa Randu (~32-36 kg/ekor)',
        location: 'Masjid Nurul Huda, Jonggol, Bogor',
        packages: 180,
        photo: '/images/qurban-distribusi.png',
      },
    ]

    for (const q of qurbanSeeds) {
      await tx.insert(csrRecords)
        .values({
          id: q.id,
          categoryCode: 'QURBAN_ANIMAL',
          title: q.title,
          description: q.description,
          region: q.region,
          year: q.year,
          status: 'PUBLISHED',
          totalBeneficiaries: q.beneficiaries,
          coverImageUrl: q.photo,
          publishedAt: q.publishedAt,
          createdBy: adminId,
          createdAt: q.publishedAt,
          updatedAt: q.publishedAt,
        })
        .run()
      await tx.insert(csrQurbanAnimals)
        .values({
          recordId: q.id,
          hijriYear: q.hijri,
          animalType: q.type,
          animalCount: q.count,
          weightClass: q.weight,
          distributionLocation: q.location,
          estimatedPackages: q.packages,
          documentationUrl: q.photo,
        })
        .run()
    }

    // 2E. 4 LAZIS Contributions (PUBLISHED)
    const lazisSeeds = [
      {
        id: 'rec-lazis-001',
        title: 'Penyaluran Zakat Perusahaan Semester I 2026 melalui BAZNAS RI',
        description:
          'Kontribusi zakat korporasi PT. Digital Teknologi Perkasa untuk program beasiswa santri dan pemberdayaan UMKM mustahik.',
        region: 'Jakarta Selatan',
        year: 2026,
        beneficiaries: 320,
        publishedAt: '2026-06-25T05:00:00.000Z',
        lazis: 'BAZNAS RI',
        program: 'Zakat Perusahaan',
        amount: 75000000,
        disbursedAt: '2026-06-24',
        receipt: 'BAZNAS-2026-0098412',
      },
      {
        id: 'rec-lazis-002',
        title: 'Dana Tanggap Bencana Banjir Jawa Tengah via LAZISMU',
        description:
          'Bantuan logistik darurat, air bersih, dan paket kesehatan bagi warga terdampak banjir rob dan luapan sungai di Semarang.',
        region: 'Semarang',
        year: 2026,
        beneficiaries: 260,
        publishedAt: '2026-02-12T06:00:00.000Z',
        lazis: 'LAZISMU',
        program: 'Tanggap Bencana',
        amount: 35000000,
        disbursedAt: '2026-02-11',
        receipt: 'LAZISMU-2026-0041928',
      },
      {
        id: 'rec-lazis-003',
        title: 'Infak Pendidikan Anak Yatim bersama Dompet Dhuafa',
        description:
          'Dukungan perlengkapan sekolah dan paket nutrisi bagi anak yatim piatu binaan Dompet Dhuafa wilayah Jabodetabek.',
        region: 'Jakarta Selatan',
        year: 2026,
        beneficiaries: 150,
        publishedAt: '2026-04-10T04:00:00.000Z',
        lazis: 'Dompet Dhuafa',
        program: 'Infak Pendidikan',
        amount: 40000000,
        disbursedAt: '2026-04-09',
        receipt: 'DD-2026-0077315',
      },
      {
        id: 'rec-lazis-004',
        title: 'Sedekah Pangan & Layanan Kesehatan Keliling via Rumah Zakat',
        description:
          'Kolaborasi layanan pemeriksaan kesehatan gratis dan paket sembako untuk lansia dhuafa wilayah Bandung Raya 2025.',
        region: 'Bandung',
        year: 2025,
        beneficiaries: 280,
        publishedAt: '2025-11-15T05:00:00.000Z',
        lazis: 'Rumah Zakat',
        program: 'Sedekah Pangan & Kesehatan',
        amount: 50000000,
        disbursedAt: '2025-11-14',
        receipt: 'RZ-2025-0061294',
      },
    ]

    for (const l of lazisSeeds) {
      await tx.insert(csrRecords)
        .values({
          id: l.id,
          categoryCode: 'LAZIS_CONTRIBUTION',
          title: l.title,
          description: l.description,
          region: l.region,
          year: l.year,
          status: 'PUBLISHED',
          totalBeneficiaries: l.beneficiaries,
          coverImageUrl: null,
          publishedAt: l.publishedAt,
          createdBy: adminId,
          createdAt: l.publishedAt,
          updatedAt: l.publishedAt,
        })
        .run()
      await tx.insert(csrLazisContributions)
        .values({
          recordId: l.id,
          lazisName: l.lazis,
          programType: l.program,
          amountIdr: l.amount,
          disbursedAt: l.disbursedAt,
          receiptReference: l.receipt,
          isVerified: 1,
        })
        .run()
    }

    // 2F. 1 Draft Record
    await tx.insert(csrRecords)
      .values({
        id: 'rec-draft-001',
        categoryCode: 'SARPRAS_ASSET',
        title: 'Draf Pengadaan 10 Unit Komputer Madrasah Al-Mubarok',
        description:
          'Rencana pengadaan komputer praktik semester genap yang masih menunggu verifikasi berita acara serah terima.',
        region: 'Bogor',
        year: 2026,
        status: 'DRAFT',
        totalBeneficiaries: 120,
        coverImageUrl: '/images/sarpras-lab-komputer.png',
        publishedAt: null,
        createdBy: adminId,
        createdAt: '2026-11-30T05:00:00.000Z',
        updatedAt: '2026-11-30T05:00:00.000Z',
      })
      .run()
    await tx.insert(csrSarprasAssets)
      .values({
        recordId: 'rec-draft-001',
        itemName: 'Komputer Praktik Siswa (Draf)',
        unitCount: 10,
        assetCategory: 'Perangkat Komputer',
        recipientInstitution: 'Madrasah Al-Mubarok Bogor',
        handoverDate: '2026-12-20',
        conditionStatus: 'BARU',
        documentationUrl: '/images/sarpras-lab-komputer.png',
      })
      .run()

    // 3. Seed 7 Community Submissions covering all 7 workflow statuses
    await tx.insert(csrSubmissions)
      .values([
        {
          id: 'sub-001-approved',
          submissionCode: 'CSR-2026-0001',
          applicantUserId: appPesantrenId,
          organizationName: 'Pesantren Al-Hikmah Bandung',
          categoryCode: 'SARPRAS_ASSET',
          title: 'Pengadaan 6 Unit Proyektor & Layar Ruang Kelas Tahfidz',
          background:
            'Ruang kelas tahfidz dan pelajaran umum di Pesantren Al-Hikmah Bandung saat ini melayani 210 santri tanpa media pembelajaran visual. Bantuan 6 unit proyektor akan meningkatkan efektivitas pembelajaran kitab dan literasi digital.',
          location: 'Jl. Cibiru Indah No. 45, Kec. Cibiru, Kota Bandung',
          region: 'Bandung',
          requestedAmountIdr: 36000000,
          requestedQuantity: 6,
          targetBeneficiaries: 210,
          categoryMetadataJson: JSON.stringify({
            itemName: 'Proyektor LCD Kelas & Layar Dinding',
            unitCount: 6,
            assetCategory: 'Proyektor & Audio',
            recipientInstitution: 'Pesantren Al-Hikmah Bandung',
            conditionStatus: 'BARU',
          }),
          status: 'APPROVED',
          adminNote:
            'Proposal lengkap, survei lapangan lolos verifikasi, dan anggaran disetujui oleh Komite CSR Q4 2026. Siap dicatat ke papan penyaluran.',
          convertedRecordId: null,
          createdAt: '2026-11-10T03:00:00.000Z',
          updatedAt: '2026-11-26T08:00:00.000Z',
        },
        {
          id: 'sub-002-review',
          submissionCode: 'CSR-2026-0002',
          applicantUserId: appMasjidId,
          organizationName: 'DKM Masjid Al-Falah Bekasi',
          categoryCode: 'MEAL_SCHEDULE',
          title: 'Program Jumat Berkah 500 Porsi Nasi Kotak Desember 2026',
          background:
            'DKM Masjid Al-Falah mengajukan dukungan 500 porsi nasi kotak bergizi untuk pekerja harian, jamaah dhuafa, dan warga terdampak kenaikan harga pangan di sekitar Bekasi Barat.',
          location: 'Jl. Patriot No. 18, Jakasampurna, Bekasi Barat',
          region: 'Bekasi',
          requestedAmountIdr: 12500000,
          requestedQuantity: 500,
          targetBeneficiaries: 500,
          categoryMetadataJson: JSON.stringify({
            batchName: 'Jumat Berkah Spesial Akhir Tahun Al-Falah',
            scheduledDate: '2026-12-18',
            scheduledTime: '11:30 - 13:30 WIB',
            distributionPoint: 'Halaman Masjid Al-Falah, Bekasi Barat',
            targetAudience: 'Pekerja harian & warga kurang mampu',
            plannedPortions: 500,
            scheduleStatus: 'AKAN_DATANG',
          }),
          status: 'UNDER_REVIEW',
          adminNote:
            'Sedang dilakukan verifikasi jadwal dapur umum dan kecukupan kapasitas distribusi.',
          convertedRecordId: null,
          createdAt: '2026-11-22T05:00:00.000Z',
          updatedAt: '2026-11-27T06:00:00.000Z',
        },
        {
          id: 'sub-003-submitted',
          submissionCode: 'CSR-2026-0003',
          applicantUserId: appPesantrenId,
          organizationName: 'Pesantren Al-Hikmah Bandung',
          categoryCode: 'TEACHER_SUBSIDY',
          title: 'Usulan Subsidi Pengajar Bahasa Arab & Kitab Kuning 2027',
          background:
            'Mengajukan dukungan tunjangan bulanan untuk 1 tenaga pengajar senior bidang Bahasa Arab yang telah mengabdi selama 7 tahun mendampingi santri tingkat Tsanawiyah.',
          location: 'Jl. Cibiru Indah No. 45, Kec. Cibiru, Kota Bandung',
          region: 'Bandung',
          requestedAmountIdr: 24000000,
          requestedQuantity: 1,
          targetBeneficiaries: 55,
          categoryMetadataJson: JSON.stringify({
            honorific: 'Ust.',
            teacherFullName: 'Zainal Abidin',
            institutionName: 'Pesantren Al-Hikmah Bandung',
            teachingField: 'Bahasa Arab & Nahwu Shorof',
            subsidyPeriod: 'Januari - Desember 2027',
            subsidyScheme: 'Tunjangan Bulanan Tetap',
            monthlyAmountIdr: 2000000,
          }),
          status: 'SUBMITTED',
          adminNote: null,
          convertedRecordId: null,
          createdAt: '2026-11-29T07:30:00.000Z',
          updatedAt: '2026-11-29T07:30:00.000Z',
        },
        {
          id: 'sub-004-revision',
          submissionCode: 'CSR-2026-0004',
          applicantUserId: appPesantrenId,
          organizationName: 'Pesantren Al-Hikmah Bandung',
          categoryCode: 'QURBAN_ANIMAL',
          title: 'Pengajuan 2 Ekor Sapi Qurban 1448 H untuk Desa Binaan Cibiru',
          background:
            'Permohonan penyaluran hewan qurban untuk 300 kepala keluarga dhuafa di sekitar pesantren dan desa binaan lereng Manglayang.',
          location: 'Desa Cilengkrang & Cibiru, Bandung',
          region: 'Bandung',
          requestedAmountIdr: 48000000,
          requestedQuantity: 2,
          targetBeneficiaries: 300,
          categoryMetadataJson: JSON.stringify({
            hijriYear: '1448 H',
            animalType: 'SAPI',
            animalCount: 2,
            weightClass: 'Sapi Lokal ~400 kg',
            distributionLocation: 'Pesantren Al-Hikmah & Desa Cilengkrang',
            estimatedPackages: 300,
          }),
          status: 'REVISION_REQUESTED',
          adminNote:
            'Mohon lengkapi surat pengantar dari RT/RW setempat dan daftar estimasi KK penerima manfaat pada lampiran proposal.',
          convertedRecordId: null,
          createdAt: '2026-11-12T04:00:00.000Z',
          updatedAt: '2026-11-24T09:00:00.000Z',
        },
        {
          id: 'sub-005-disbursed',
          submissionCode: 'CSR-2026-0005',
          applicantUserId: appPesantrenId,
          organizationName: 'Pesantren Al-Hikmah Bandung',
          categoryCode: 'SARPRAS_ASSET',
          title: 'Permohonan 12 Unit Komputer Lab TIK Santri Al-Hikmah',
          background:
            'Pengadaan laboratorium komputer untuk mendukung pelatihan keterampilan digital dan ujian berbasis komputer bagi santri.',
          location: 'Jl. Cibiru Indah No. 45, Kota Bandung',
          region: 'Bandung',
          requestedAmountIdr: 78000000,
          requestedQuantity: 12,
          targetBeneficiaries: 180,
          categoryMetadataJson: JSON.stringify({
            itemName: 'Komputer Desktop Lab Pendidikan + Monitor 22"',
            unitCount: 12,
            assetCategory: 'Perangkat Komputer',
            recipientInstitution: 'Pesantren Al-Hikmah Bandung',
          }),
          status: 'DISBURSED',
          adminNote:
            'Bantuan telah diserahterimakan dan dipublikasikan pada papan transparansi CSR (rec-sarpras-001).',
          convertedRecordId: 'rec-sarpras-001',
          createdAt: '2026-01-08T03:00:00.000Z',
          updatedAt: '2026-02-18T05:00:00.000Z',
        },
        {
          id: 'sub-006-draft',
          submissionCode: 'CSR-2026-0006',
          applicantUserId: appKomunitasId,
          organizationName: 'Komunitas Berbagi Bekasi',
          categoryCode: 'MEAL_SCHEDULE',
          title: 'Draf Paket Makan Siang Relawan & Lansia Tambun',
          background:
            'Rencana pengajuan pembagian 250 porsi nasi kotak untuk lansia sebatang kara di wilayah Tambun Selatan pada awal Januari 2027.',
          location: 'Kec. Tambun Selatan, Kabupaten Bekasi',
          region: 'Bekasi',
          requestedAmountIdr: 6250000,
          requestedQuantity: 250,
          targetBeneficiaries: 250,
          categoryMetadataJson: JSON.stringify({
            batchName: 'Berbagi Sehat Lansia Tambun',
            plannedPortions: 250,
          }),
          status: 'DRAFT',
          adminNote: null,
          convertedRecordId: null,
          createdAt: '2026-11-30T06:00:00.000Z',
          updatedAt: '2026-11-30T06:00:00.000Z',
        },
        {
          id: 'sub-007-rejected',
          submissionCode: 'CSR-2026-0007',
          applicantUserId: appYayasanId,
          organizationName: 'Yayasan Pendidikan Tunas Bangsa Bogor',
          categoryCode: 'LAZIS_CONTRIBUTION',
          title: 'Permohonan Dana Sponsorship Event Komersial Tahunan',
          background:
            'Permohonan dukungan dana untuk penyelenggaraan bazar dan konser musik umum tingkat kecamatan.',
          location: 'Kec. Cibinong, Kabupaten Bogor',
          region: 'Bogor',
          requestedAmountIdr: 50000000,
          requestedQuantity: 1,
          targetBeneficiaries: 400,
          categoryMetadataJson: JSON.stringify({ programType: 'Event Umum' }),
          status: 'REJECTED',
          adminNote:
            'Mohon maaf, program CSR Digitek Perkasa diprioritaskan untuk bantuan sosial langsung, pendidikan, dan penyaluran melalui badan LAZIS terakreditasi sesuai pedoman CSR.',
          convertedRecordId: null,
          createdAt: '2026-10-15T04:00:00.000Z',
          updatedAt: '2026-10-22T07:00:00.000Z',
        },
        {
          id: 'sub-008-funds-released',
          submissionCode: 'CSR-2026-0008',
          applicantUserId: appPesantrenId,
          organizationName: 'Pesantren Al-Hikmah Bandung',
          categoryCode: 'MEAL_SCHEDULE',
          title: 'Dukungan 300 Porsi Nasi Kotak Santri & Warga Cibiru',
          background:
            'Penyaluran paket nasi kotak bergizi bagi santri penghafal Al-Quran dan pekerja harian di sekitar Kecamatan Cibiru.',
          location: 'Jl. Cibiru Indah No. 45, Kec. Cibiru, Kota Bandung',
          region: 'Bandung',
          requestedAmountIdr: 7500000,
          requestedQuantity: 300,
          targetBeneficiaries: 300,
          categoryMetadataJson: JSON.stringify({
            batchName: 'Jumat Berkah Al-Hikmah Cibiru',
            scheduledDate: '2026-12-05',
            scheduledTime: '11:30 - 13:30 WIB',
            distributionPoint: 'Halaman Pesantren Al-Hikmah Bandung',
            targetAudience: 'Santri & warga dhuafa Cibiru',
            plannedPortions: 300,
            scheduleStatus: 'SELESAI',
          }),
          status: 'FUNDS_RELEASED',
          adminNote:
            'Dana Rp 7.500.000 telah dicairkan ke rekening pengurus. Mohon unggah foto penyerahan dan berita acara penerima setelah distribusi selesai.',
          convertedRecordId: null,
          createdAt: '2026-11-18T03:00:00.000Z',
          updatedAt: '2026-11-28T06:00:00.000Z',
        },
        {
          id: 'sub-009-proof-submitted',
          submissionCode: 'CSR-2026-0009',
          applicantUserId: appPesantrenId,
          organizationName: 'Pesantren Al-Hikmah Bandung',
          categoryCode: 'SARPRAS_ASSET',
          title: 'Pengadaan 20 Set Meja Belajar & Rak Al-Quran Asrama Santri',
          background:
            'Peremajaan meja belajar lipat dan rak kitab untuk 80 santri asrama tingkat ibtidaiyah dan tsanawiyah.',
          location: 'Jl. Cibiru Indah No. 45, Kec. Cibiru, Kota Bandung',
          region: 'Bandung',
          requestedAmountIdr: 16000000,
          requestedQuantity: 20,
          targetBeneficiaries: 80,
          categoryMetadataJson: JSON.stringify({
            itemName: 'Meja Belajar Kayu & Rak Kitab Asrama',
            unitCount: 20,
            assetCategory: 'Furnitur Kelas',
            recipientInstitution: 'Pesantren Al-Hikmah Bandung',
            conditionStatus: 'BARU',
          }),
          status: 'PROOF_SUBMITTED',
          adminNote:
            'Bukti serah terima telah diunggah pemohon. Menunggu verifikasi akhir Tim CSR dan pemilihan lampiran publik/privat.',
          convertedRecordId: null,
          createdAt: '2026-11-05T03:00:00.000Z',
          updatedAt: '2026-11-29T09:00:00.000Z',
        },
      ])
      .run()

    await tx.insert(csrSubmissionLogs)
      .values([
        {
          id: 'log-s1-1',
          submissionId: 'sub-001-approved',
          actorUserId: appPesantrenId,
          fromStatus: null,
          toStatus: 'SUBMITTED',
          note: 'Pengajuan CSR dikirim oleh pemohon.',
          createdAt: '2026-11-10T03:00:00.000Z',
        },
        {
          id: 'log-s1-2',
          submissionId: 'sub-001-approved',
          actorUserId: adminId,
          fromStatus: 'SUBMITTED',
          toStatus: 'UNDER_REVIEW',
          note: 'Dokumen proposal dan surat pengantar mulai ditinjau Tim CSR.',
          createdAt: '2026-11-14T04:00:00.000Z',
        },
        {
          id: 'log-s1-3',
          submissionId: 'sub-001-approved',
          actorUserId: adminId,
          fromStatus: 'UNDER_REVIEW',
          toStatus: 'APPROVED',
          note: 'Disetujui penuh untuk realisasi 6 unit proyektor kelas.',
          createdAt: '2026-11-26T08:00:00.000Z',
        },
        {
          id: 'log-s2-1',
          submissionId: 'sub-002-review',
          actorUserId: appMasjidId,
          fromStatus: null,
          toStatus: 'SUBMITTED',
          note: 'Pengajuan dikirim oleh DKM Masjid Al-Falah.',
          createdAt: '2026-11-22T05:00:00.000Z',
        },
        {
          id: 'log-s2-2',
          submissionId: 'sub-002-review',
          actorUserId: adminId,
          fromStatus: 'SUBMITTED',
          toStatus: 'UNDER_REVIEW',
          note: 'Masuk tahap evaluasi lapangan dan penjadwalan logistik.',
          createdAt: '2026-11-27T06:00:00.000Z',
        },
        {
          id: 'log-s3-1',
          submissionId: 'sub-003-submitted',
          actorUserId: appPesantrenId,
          fromStatus: null,
          toStatus: 'SUBMITTED',
          note: 'Pengajuan baru dikirim untuk periode 2027.',
          createdAt: '2026-11-29T07:30:00.000Z',
        },
        {
          id: 'log-s4-1',
          submissionId: 'sub-004-revision',
          actorUserId: appPesantrenId,
          fromStatus: null,
          toStatus: 'SUBMITTED',
          note: 'Pengajuan hewan qurban dikirim.',
          createdAt: '2026-11-12T04:00:00.000Z',
        },
        {
          id: 'log-s4-2',
          submissionId: 'sub-004-revision',
          actorUserId: adminId,
          fromStatus: 'SUBMITTED',
          toStatus: 'UNDER_REVIEW',
          note: 'Review berkas tahap awal.',
          createdAt: '2026-11-18T03:00:00.000Z',
        },
        {
          id: 'log-s4-3',
          submissionId: 'sub-004-revision',
          actorUserId: adminId,
          fromStatus: 'UNDER_REVIEW',
          toStatus: 'REVISION_REQUESTED',
          note: 'Mohon lengkapi surat pengantar dari RT/RW setempat dan daftar estimasi KK penerima manfaat pada lampiran proposal.',
          createdAt: '2026-11-24T09:00:00.000Z',
        },
        {
          id: 'log-s5-1',
          submissionId: 'sub-005-disbursed',
          actorUserId: appPesantrenId,
          fromStatus: null,
          toStatus: 'SUBMITTED',
          note: 'Pengajuan dikirim oleh Pesantren Al-Hikmah.',
          createdAt: '2026-01-08T03:00:00.000Z',
        },
        {
          id: 'log-s5-2',
          submissionId: 'sub-005-disbursed',
          actorUserId: adminId,
          fromStatus: 'SUBMITTED',
          toStatus: 'UNDER_REVIEW',
          note: 'Verifikasi spesifikasi perangkat dan kesiapan ruang lab.',
          createdAt: '2026-01-14T04:00:00.000Z',
        },
        {
          id: 'log-s5-3',
          submissionId: 'sub-005-disbursed',
          actorUserId: adminId,
          fromStatus: 'UNDER_REVIEW',
          toStatus: 'APPROVED',
          note: 'Disetujui 12 unit komputer lengkap beserta instalasi jaringan.',
          createdAt: '2026-01-25T07:00:00.000Z',
        },
        {
          id: 'log-s5-3b',
          submissionId: 'sub-005-disbursed',
          actorUserId: adminId,
          fromStatus: 'APPROVED',
          toStatus: 'FUNDS_RELEASED',
          note: 'Pengadaan dan penyerahan 12 unit komputer ke pengurus pesantren telah selesai.',
          createdAt: '2026-02-12T04:00:00.000Z',
        },
        {
          id: 'log-s5-3c',
          submissionId: 'sub-005-disbursed',
          actorUserId: appPesantrenId,
          fromStatus: 'FUNDS_RELEASED',
          toStatus: 'PROOF_SUBMITTED',
          note: 'Berita acara dan foto serah terima ruang lab TIK telah diunggah oleh pengurus.',
          createdAt: '2026-02-16T08:00:00.000Z',
        },
        {
          id: 'log-s5-4',
          submissionId: 'sub-005-disbursed',
          actorUserId: adminId,
          fromStatus: 'PROOF_SUBMITTED',
          toStatus: 'DISBURSED',
          note: 'Bukti penyerahan terverifikasi dan dikonversi menjadi entri publik rec-sarpras-001.',
          createdAt: '2026-02-18T05:00:00.000Z',
        },
        {
          id: 'log-s6-1',
          submissionId: 'sub-006-draft',
          actorUserId: appKomunitasId,
          fromStatus: null,
          toStatus: 'DRAFT',
          note: 'Draf pengajuan disimpan oleh pemohon.',
          createdAt: '2026-11-30T06:00:00.000Z',
        },
        {
          id: 'log-s7-1',
          submissionId: 'sub-007-rejected',
          actorUserId: appYayasanId,
          fromStatus: null,
          toStatus: 'SUBMITTED',
          note: 'Pengajuan dikirim oleh pemohon.',
          createdAt: '2026-10-15T04:00:00.000Z',
        },
        {
          id: 'log-s7-2',
          submissionId: 'sub-007-rejected',
          actorUserId: adminId,
          fromStatus: 'SUBMITTED',
          toStatus: 'UNDER_REVIEW',
          note: 'Pemeriksaan kesesuaian ruang lingkup kategori CSR.',
          createdAt: '2026-10-18T03:00:00.000Z',
        },
        {
          id: 'log-s7-3',
          submissionId: 'sub-007-rejected',
          actorUserId: adminId,
          fromStatus: 'UNDER_REVIEW',
          toStatus: 'REJECTED',
          note: 'Tidak termasuk ruang lingkup penyaluran CSR pendidikan/sosial langsung atau lembaga LAZIS resmi.',
          createdAt: '2026-10-22T07:00:00.000Z',
        },
        {
          id: 'log-s8-1',
          submissionId: 'sub-008-funds-released',
          actorUserId: appPesantrenId,
          fromStatus: null,
          toStatus: 'SUBMITTED',
          note: 'Pengajuan dukungan nasi kotak santri dikirim.',
          createdAt: '2026-11-18T03:00:00.000Z',
        },
        {
          id: 'log-s8-2',
          submissionId: 'sub-008-funds-released',
          actorUserId: adminId,
          fromStatus: 'SUBMITTED',
          toStatus: 'UNDER_REVIEW',
          note: 'Verifikasi jadwal dan kapasitas dapur umum.',
          createdAt: '2026-11-21T04:00:00.000Z',
        },
        {
          id: 'log-s8-3',
          submissionId: 'sub-008-funds-released',
          actorUserId: adminId,
          fromStatus: 'UNDER_REVIEW',
          toStatus: 'APPROVED',
          note: 'Disetujui untuk 300 porsi nasi kotak.',
          createdAt: '2026-11-25T05:00:00.000Z',
        },
        {
          id: 'log-s8-4',
          submissionId: 'sub-008-funds-released',
          actorUserId: adminId,
          fromStatus: 'APPROVED',
          toStatus: 'FUNDS_RELEASED',
          note: 'Dana Rp 7.500.000 telah dicairkan. Menunggu bukti penyerahan dari pemohon.',
          createdAt: '2026-11-28T06:00:00.000Z',
        },
        {
          id: 'log-s9-1',
          submissionId: 'sub-009-proof-submitted',
          actorUserId: appPesantrenId,
          fromStatus: null,
          toStatus: 'SUBMITTED',
          note: 'Pengajuan meja belajar asrama santri dikirim.',
          createdAt: '2026-11-05T03:00:00.000Z',
        },
        {
          id: 'log-s9-2',
          submissionId: 'sub-009-proof-submitted',
          actorUserId: adminId,
          fromStatus: 'SUBMITTED',
          toStatus: 'UNDER_REVIEW',
          note: 'Evaluasi spesifikasi furnitur dan daftar santri.',
          createdAt: '2026-11-09T04:00:00.000Z',
        },
        {
          id: 'log-s9-3',
          submissionId: 'sub-009-proof-submitted',
          actorUserId: adminId,
          fromStatus: 'UNDER_REVIEW',
          toStatus: 'APPROVED',
          note: 'Disetujui penuh 20 set meja belajar dan rak kitab.',
          createdAt: '2026-11-15T05:00:00.000Z',
        },
        {
          id: 'log-s9-4',
          submissionId: 'sub-009-proof-submitted',
          actorUserId: adminId,
          fromStatus: 'APPROVED',
          toStatus: 'FUNDS_RELEASED',
          note: 'Dana pengadaan dicairkan ke pengurus Pesantren Al-Hikmah.',
          createdAt: '2026-11-20T06:00:00.000Z',
        },
        {
          id: 'log-s9-5',
          submissionId: 'sub-009-proof-submitted',
          actorUserId: appPesantrenId,
          fromStatus: 'FUNDS_RELEASED',
          toStatus: 'PROOF_SUBMITTED',
          note: '20 set meja belajar telah diterima dan dipasang di asrama santri. Foto serah terima dan berita acara terlampir.',
          createdAt: '2026-11-29T09:00:00.000Z',
        },
      ])
      .run()

    // 4. Media Attachments + Physical Sample Files
    const proposalPdf1 = buildSamplePdfBuffer(
      'Proposal Pengadaan Proyektor Kelas - Pesantren Al-Hikmah',
      'Dokumen Internal CSR Digitek Perkasa (PRIVATE - Temporary Signed URL Only)',
    )
    const idDocPdf1 = buildSamplePdfBuffer(
      'Surat Pengantar & Legalitas Lembaga - Pesantren Al-Hikmah',
      'Dokumen Verifikasi Identitas (PRIVATE - UU PDP Protected)',
    )
    const proposalPdf2 = buildSamplePdfBuffer(
      'Proposal Jumat Berkah 500 Porsi - DKM Masjid Al-Falah Bekasi',
      'Dokumen Pengajuan CSR Digitek Perkasa (PRIVATE)',
    )
    const publicBeritaAcara = buildSamplePdfBuffer(
      'Berita Acara Serah Terima 12 Komputer Lab TIK - CSR Digitek Perkasa',
      'Dokumen Publik Transparansi Penyaluran CSR (PUBLIC)',
    )
    const handoverProofPdf9 = buildSamplePdfBuffer(
      'Berita Acara Penyerahan 20 Set Meja Belajar - Pesantren Al-Hikmah',
      'Bukti Penyerahan Bantuan CSR (PRIVATE - Menunggu Verifikasi & Opsi Publikasi Admin)',
    )

    const size1 = ensureSeedFile(
      storageDir,
      'PRIVATE',
      'submissions/sub-001-approved/proposal-proyektor-alhikmah.pdf',
      proposalPdf1,
    )
    const size2 = ensureSeedFile(
      storageDir,
      'PRIVATE',
      'submissions/sub-001-approved/surat-legalitas-alhikmah.pdf',
      idDocPdf1,
    )
    const size3 = ensureSeedFile(
      storageDir,
      'PRIVATE',
      'submissions/sub-001-approved/foto-ruang-kelas.png',
      SAMPLE_PNG_BUFFER,
    )
    const size4 = ensureSeedFile(
      storageDir,
      'PRIVATE',
      'submissions/sub-002-review/proposal-jumat-berkah-alfalah.pdf',
      proposalPdf2,
    )
    const size5 = ensureSeedFile(
      storageDir,
      'PUBLIC',
      'records/rec-sarpras-001/berita-acara-serah-terima.pdf',
      publicBeritaAcara,
    )
    const size6 = ensureSeedFile(
      storageDir,
      'PRIVATE',
      'submissions/sub-009-proof-submitted/berita-acara-meja-belajar.pdf',
      handoverProofPdf9,
    )
    const size7 = ensureSeedFile(
      storageDir,
      'PRIVATE',
      'submissions/sub-009-proof-submitted/foto-serah-terima-meja.png',
      SAMPLE_PNG_BUFFER,
    )

    await tx.insert(csrMediaAttachments)
      .values([
        {
          id: 'att-sub1-proposal',
          ownerType: 'SUBMISSION',
          ownerId: 'sub-001-approved',
          kind: 'PROPOSAL',
          visibility: 'PRIVATE',
          originalFilename: 'Proposal-Proyektor-Pesantren-AlHikmah.pdf',
          fileKey: 'submissions/sub-001-approved/proposal-proyektor-alhikmah.pdf',
          mimeType: 'application/pdf',
          sizeBytes: size1,
          uploadedBy: appPesantrenId,
          createdAt: '2026-11-10T03:01:00.000Z',
        },
        {
          id: 'att-sub1-identity',
          ownerType: 'SUBMISSION',
          ownerId: 'sub-001-approved',
          kind: 'IDENTITY_DOC',
          visibility: 'PRIVATE',
          originalFilename: 'Surat-Pengantar-Legalitas-AlHikmah.pdf',
          fileKey: 'submissions/sub-001-approved/surat-legalitas-alhikmah.pdf',
          mimeType: 'application/pdf',
          sizeBytes: size2,
          uploadedBy: appPesantrenId,
          createdAt: '2026-11-10T03:02:00.000Z',
        },
        {
          id: 'att-sub1-photo',
          ownerType: 'SUBMISSION',
          ownerId: 'sub-001-approved',
          kind: 'FIELD_PHOTO',
          visibility: 'PRIVATE',
          originalFilename: 'Foto-Kondisi-Ruang-Kelas.png',
          fileKey: 'submissions/sub-001-approved/foto-ruang-kelas.png',
          mimeType: 'image/png',
          sizeBytes: size3,
          uploadedBy: appPesantrenId,
          createdAt: '2026-11-10T03:03:00.000Z',
        },
        {
          id: 'att-sub2-proposal',
          ownerType: 'SUBMISSION',
          ownerId: 'sub-002-review',
          kind: 'PROPOSAL',
          visibility: 'PRIVATE',
          originalFilename: 'Proposal-Jumat-Berkah-Masjid-AlFalah.pdf',
          fileKey: 'submissions/sub-002-review/proposal-jumat-berkah-alfalah.pdf',
          mimeType: 'application/pdf',
          sizeBytes: size4,
          uploadedBy: appMasjidId,
          createdAt: '2026-11-22T05:01:00.000Z',
        },
        {
          id: 'att-rec1-public-ba',
          ownerType: 'RECORD',
          ownerId: 'rec-sarpras-001',
          kind: 'PUBLIC_DOC',
          visibility: 'PUBLIC',
          originalFilename: 'Berita-Acara-Serah-Terima-Lab-TIK.pdf',
          fileKey: 'records/rec-sarpras-001/berita-acara-serah-terima.pdf',
          mimeType: 'application/pdf',
          sizeBytes: size5,
          uploadedBy: adminId,
          createdAt: '2026-02-18T05:05:00.000Z',
        },
        {
          id: 'att-sub9-proof-pdf',
          ownerType: 'SUBMISSION',
          ownerId: 'sub-009-proof-submitted',
          kind: 'HANDOVER_PROOF',
          visibility: 'PRIVATE',
          originalFilename: 'Berita-Acara-Serah-Terima-Meja-Belajar.pdf',
          fileKey: 'submissions/sub-009-proof-submitted/berita-acara-meja-belajar.pdf',
          mimeType: 'application/pdf',
          sizeBytes: size6,
          uploadedBy: appPesantrenId,
          createdAt: '2026-11-29T08:55:00.000Z',
        },
        {
          id: 'att-sub9-proof-photo',
          ownerType: 'SUBMISSION',
          ownerId: 'sub-009-proof-submitted',
          kind: 'HANDOVER_PROOF',
          visibility: 'PRIVATE',
          originalFilename: 'Foto-Serah-Terima-Meja-Santri.png',
          fileKey: 'submissions/sub-009-proof-submitted/foto-serah-terima-meja.png',
          mimeType: 'image/png',
          sizeBytes: size7,
          uploadedBy: appPesantrenId,
          createdAt: '2026-11-29T08:57:00.000Z',
        },
      ])
      .run()
  })

  return {
    seeded: true,
    users: 5,
    publishedRecords: 26,
    draftRecords: 1,
    submissions: 9,
    attachments: 7,
  }
}

// Standalone CLI execution via `pnpm db:seed`
const isDirectCli =
  process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))

if (isDirectCli) {
  loadLocalEnvIfPresent()
  const tursoUrl = process.env.NUXT_TURSO_DATABASE_URL?.trim()
  const tursoAuthToken = process.env.NUXT_TURSO_AUTH_TOKEN?.trim()
  const dbPath = process.env.NUXT_DB_PATH || resolve(process.cwd(), DEFAULT_DB_PATH)
  const storageDir = process.env.NUXT_STORAGE_DIR || resolve(process.cwd(), 'storage')
  const conn = createDrizzleDatabase(
    tursoUrl && tursoAuthToken ? { tursoUrl, tursoAuthToken } : { dbPath },
  )
  ;(async () => {
    try {
      await conn.init()
      const summary = await seedDatabase(conn.db, storageDir)
      const label = conn.isRemote ? tursoUrl : dbPath
      console.log(
        summary.seeded
          ? `[db:seed] Seeded ${label} (${summary.users} users, ${summary.publishedRecords} published records, ${summary.submissions} submissions).`
          : `[db:seed] Database already seeded (${label}: ${summary.users} users, ${summary.publishedRecords} published records).`,
      )
    } finally {
      conn.close()
    }
  })().catch((err) => {
    console.error('[db:seed] Gagal:', err)
    process.exit(1)
  })
}

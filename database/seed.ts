import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, resolve } from 'node:path'
import { count, eq } from 'drizzle-orm'
import type { FileStoragePort } from '../server/domain/ports/CsrPorts'
import {
  hashPassword,
  neonAuthSignIn,
  neonAuthSignUp,
} from '../server/domain/services/AuthService'
import { buildMediaSlugPath } from '../shared/utils/mediaSlug'
import {
  loadEnvFileIfPresent,
  type DatabaseConnection,
  type DrizzleDatabase,
} from './index'
import {
  csrLazisContributions,
  csrMealSchedules,
  csrMediaAttachments,
  csrQurbanAnimals,
  csrRecords,
  csrSarprasAssets,
  csrStudentScholarships,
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

export interface BaseUsersResult {
  adminId: string
  adminEmail: string
  adminNeonAuthId: string | null
  applicantId: string
  applicantEmail: string
  applicantNeonAuthId: string | null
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

function loadSeedAssetBuffer(assetFilename: string): Buffer {
  const assetPath = resolve(process.cwd(), 'database', 'seed-assets', assetFilename)
  if (existsSync(assetPath)) {
    return readFileSync(assetPath)
  }
  return SAMPLE_PNG_BUFFER
}

function ensureLocalSeedFile(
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

async function syncUserToNeonAuth(
  neonAuthBaseUrl: string,
  input: { email: string; password: string; name: string },
  queryRaw?: DatabaseConnection['queryRaw'],
): Promise<string> {
  // 1. Check if account already exists and matches password
  const signInFirst = await neonAuthSignIn(neonAuthBaseUrl, {
    email: input.email,
    password: input.password,
  })
  if (signInFirst.ok && signInFirst.userId) {
    return signInFirst.userId
  }

  // 2. Otherwise register account in Neon Auth
  const signUpRes = await neonAuthSignUp(neonAuthBaseUrl, input)
  if (signUpRes.userId) {
    const verify = await neonAuthSignIn(neonAuthBaseUrl, {
      email: input.email,
      password: input.password,
    })
    if (!verify.ok) {
      throw new Error(
        `Akun ${input.email} berhasil dibuat di Neon Auth, tetapi verifikasi login gagal (HTTP ${verify.status}).`,
      )
    }
    return signUpRes.userId
  }

  // 3. Account existed in neon_auth.user (e.g. from previous run) — look up its ID
  if (signUpRes.alreadyExists && queryRaw) {
    const rows = await queryRaw<{ id: string }>(
      `SELECT id FROM neon_auth."user" WHERE LOWER(email) = LOWER($1) LIMIT 1`,
      [input.email],
    )
    if (rows[0]?.id) {
      return rows[0].id
    }
  }

  throw new Error(
    `Sinkronisasi Neon Auth gagal untuk ${input.email}: ${signUpRes.error || 'tidak diketahui'}`,
  )
}

/**
 * Ensures the 2 base accounts (1 Admin CSR + 1 Applicant Lampung) exist in `public.users`
 * and are synced to Neon Auth when `neonAuthBaseUrl` is configured.
 */
export async function ensureBaseUsers(
  db: DrizzleDatabase,
  credentials?: SeedCredentials,
  neonAuthBaseUrl?: string,
  queryRaw?: DatabaseConnection['queryRaw'],
): Promise<BaseUsersResult> {
  loadEnvFileIfPresent()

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

  const adminName = 'Tim CSR PT. Digital Teknologi Perkasa'
  const applicantName = 'Ust. Ahmad Fauzi'

  let adminNeonAuthId: string | null = null
  let applicantNeonAuthId: string | null = null

  if (neonAuthBaseUrl) {
    adminNeonAuthId = await syncUserToNeonAuth(
      neonAuthBaseUrl,
      { email: adminEmail, password: adminPassword, name: adminName },
      queryRaw,
    )
    applicantNeonAuthId = await syncUserToNeonAuth(
      neonAuthBaseUrl,
      { email: applicantEmail, password: applicantPassword, name: applicantName },
      queryRaw,
    )
  }

  const now = new Date().toISOString()
  const adminHash = hashPassword(adminPassword)
  const applicantHash = hashPassword(applicantPassword)

  const [adminRow] = await db
    .insert(users)
    .values({
      id: 'usr-admin-digitek-001',
      neonAuthUserId: adminNeonAuthId,
      fullName: adminName,
      email: adminEmail,
      phone: '081122334455',
      passwordHash: adminHash,
      role: 'ADMIN',
      applicantType: null,
      organizationName: 'PT. Digital Teknologi Perkasa',
      isVerified: 1,
      isSuspended: 0,
      createdAt: '2026-01-05T02:00:00.000Z',
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: users.email,
      set: {
        neonAuthUserId: adminNeonAuthId,
        fullName: adminName,
        passwordHash: adminHash,
        role: 'ADMIN',
        organizationName: 'PT. Digital Teknologi Perkasa',
        isVerified: 1,
        isSuspended: 0,
        updatedAt: now,
      },
    })
    .returning({ id: users.id })

  const [applicantRow] = await db
    .insert(users)
    .values({
      id: 'usr-app-alhikmah-002',
      neonAuthUserId: applicantNeonAuthId,
      fullName: applicantName,
      email: applicantEmail,
      phone: '081234567801',
      passwordHash: applicantHash,
      role: 'APPLICANT',
      applicantType: 'LEMBAGA_PENDIDIKAN',
      organizationName: 'Pesantren Al-Hikmah Lampung',
      isVerified: 1,
      isSuspended: 0,
      createdAt: '2026-01-12T04:10:00.000Z',
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: users.email,
      set: {
        neonAuthUserId: applicantNeonAuthId,
        fullName: applicantName,
        passwordHash: applicantHash,
        role: 'APPLICANT',
        applicantType: 'LEMBAGA_PENDIDIKAN',
        organizationName: 'Pesantren Al-Hikmah Lampung',
        isVerified: 1,
        isSuspended: 0,
        updatedAt: now,
      },
    })
    .returning({ id: users.id })

  return {
    adminId: adminRow!.id,
    adminEmail,
    adminNeonAuthId,
    applicantId: applicantRow!.id,
    applicantEmail,
    applicantNeonAuthId,
  }
}

/**
 * Seeds exactly 1 dummy CSR record per category (6 total) + 1 submission sample,
 * with all locations set across cities/regencies in Provinsi Lampung.
 */
export async function seedDatabase(
  db: DrizzleDatabase,
  storageDir: string,
  credentials?: SeedCredentials,
  storage?: FileStoragePort,
  neonAuthBaseUrl?: string,
  queryRaw?: DatabaseConnection['queryRaw'],
): Promise<SeedSummary> {
  const baseUsers = await ensureBaseUsers(db, credentials, neonAuthBaseUrl, queryRaw)

  const [existingRecordsRow] = await db.select({ cnt: count() }).from(csrRecords)
  if (Number(existingRecordsRow?.cnt ?? 0) > 0) {
    const [usersRow] = await db.select({ cnt: count() }).from(users)
    const [pubRow] = await db
      .select({ cnt: count() })
      .from(csrRecords)
      .where(eq(csrRecords.status, 'PUBLISHED'))
    const [draftRow] = await db
      .select({ cnt: count() })
      .from(csrRecords)
      .where(eq(csrRecords.status, 'DRAFT'))
    const [subRow] = await db.select({ cnt: count() }).from(csrSubmissions)
    const [attRow] = await db.select({ cnt: count() }).from(csrMediaAttachments)

    return {
      seeded: false,
      users: Number(usersRow?.cnt ?? 0),
      publishedRecords: Number(pubRow?.cnt ?? 0),
      draftRecords: Number(draftRow?.cnt ?? 0),
      submissions: Number(subRow?.cnt ?? 0),
      attachments: Number(attRow?.cnt ?? 0),
    }
  }

  const { adminId, applicantId } = baseUsers

  // Pre-upload static seed assets outside DB transaction so R2 I/O never stalls Postgres tx
  const assetSpecs = [
    { recordId: 'rec-sarpras-001', asset: 'sarpras-lab-komputer.png', createdAt: '2026-02-18T05:00:00.000Z' },
    { recordId: 'rec-meal-001', asset: 'nasi-kotak-jumat.png', createdAt: '2026-03-14T05:00:00.000Z' },
    { recordId: 'rec-qurban-001', asset: 'qurban-distribusi.png', createdAt: '2026-06-07T04:00:00.000Z' },
  ] as const

  const uploadedPhotos = new Map<
    string,
    {
      attId: string
      assetName: string
      mimeType: string
      fileKey: string
      sizeBytes: number
      slug: string
      createdAt: string
    }
  >()

  for (const spec of assetSpecs) {
    const buf = loadSeedAssetBuffer(spec.asset)
    let assetName = basename(spec.asset)
    let mimeType = 'image/png'
    let fileKey: string
    let sizeBytes: number
    if (storage) {
      const saved = await storage.saveFile({
        buffer: buf,
        originalFilename: assetName,
        mimeType: 'image/png',
        visibility: 'PUBLIC',
        folder: 'seed-assets',
      })
      fileKey = saved.fileKey
      sizeBytes = saved.sizeBytes
      mimeType = saved.mimeType
      if (saved.originalFilename) {
        assetName = saved.originalFilename
      }
    } else {
      fileKey = `seed-assets/${assetName}`
      sizeBytes = ensureLocalSeedFile(storageDir, 'PUBLIC', fileKey, buf)
    }
    const attId = `att-photo-${spec.recordId}`
    uploadedPhotos.set(spec.recordId, {
      attId,
      assetName,
      mimeType,
      fileKey,
      sizeBytes,
      slug: buildMediaSlugPath(attId, spec.createdAt),
      createdAt: spec.createdAt,
    })
  }

  // Prepare 1 private proposal PDF for the single sample submission
  const proposalPdf = buildSamplePdfBuffer(
    'Proposal Bantuan Sarpras Pendidikan - Lampung Timur',
    'Diajukan oleh Pesantren Al-Hikmah Lampung (CSR-2026-0001)',
  )
  let proposalFileKey: string
  let proposalSizeBytes: number
  if (storage) {
    const saved = await storage.saveFile({
      buffer: proposalPdf,
      originalFilename: 'Proposal-Lab-Komputer-Lampung-Timur.pdf',
      mimeType: 'application/pdf',
      visibility: 'PRIVATE',
      folder: 'submissions/sub-001-lampung',
    })
    proposalFileKey = saved.fileKey
    proposalSizeBytes = saved.sizeBytes
  } else {
    proposalFileKey = 'submissions/sub-001-lampung/proposal.pdf'
    proposalSizeBytes = ensureLocalSeedFile(storageDir, 'PRIVATE', proposalFileKey, proposalPdf)
  }

  await db.transaction(async (tx) => {
    // 1. TEACHER_SUBSIDY — Kota Bandar Lampung
    await tx.insert(csrRecords).values({
      id: 'rec-teacher-001',
      categoryCode: 'TEACHER_SUBSIDY',
      title: 'Subsidi Pengajar Tahfidz & Fiqih Pesantren Al-Hikmah Lampung',
      description:
        'Program tunjangan bulanan tenaga pengajar non-ASN untuk mendukung kegiatan belajar santri yatim dan dhuafa di Kota Bandar Lampung.',
      region: 'Kota Bandar Lampung',
      year: 2026,
      status: 'PUBLISHED',
      totalBeneficiaries: 45,
      coverImageUrl: null,
      publishedAt: '2026-01-20T03:00:00.000Z',
      createdBy: adminId,
      createdAt: '2026-01-20T03:00:00.000Z',
      updatedAt: '2026-01-20T03:00:00.000Z',
    })
    await tx.insert(csrTeacherSubsidies).values({
      recordId: 'rec-teacher-001',
      honorific: 'Bpk.',
      teacherFullName: 'Ahmad Rohim',
      institutionName: 'Pesantren Al-Hikmah Bandar Lampung',
      teachingField: 'Tahfidz & Ilmu Fiqih',
      subsidyPeriod: 'Januari - Desember 2026',
      subsidyStatus: 'AKTIF',
      subsidyScheme: 'Tunjangan Bulanan Tetap',
      monthlyAmountIdr: 2000000,
    })

    // 2. STUDENT_SCHOLARSHIP — Kota Metro
    await tx.insert(csrRecords).values({
      id: 'rec-scholarship-001',
      categoryCode: 'STUDENT_SCHOLARSHIP',
      title: 'Beasiswa S1 Teknik Informatika Mahasiswa Lampung',
      description:
        'Dukungan biaya pendidikan per semester bagi mahasiswa berprestasi dari keluarga prasejahtera di Kota Metro dan sekitarnya.',
      region: 'Kota Metro',
      year: 2026,
      status: 'PUBLISHED',
      totalBeneficiaries: 1,
      coverImageUrl: null,
      publishedAt: '2026-02-10T04:00:00.000Z',
      createdBy: adminId,
      createdAt: '2026-02-10T04:00:00.000Z',
      updatedAt: '2026-02-10T04:00:00.000Z',
    })
    await tx.insert(csrStudentScholarships).values({
      recordId: 'rec-scholarship-001',
      honorific: 'Sdr.',
      studentFullName: 'Rizky Ramadhan Saputra',
      universityName: 'Institut Teknologi Sumatera (ITERA)',
      studyProgram: 'Teknik Informatika',
      educationLevel: 'S1',
      fundingType: 'PER_SEMESTER',
      amountIdr: 4000000,
      semesterCount: 4,
      totalDisbursedIdr: 16000000,
      academicPeriod: 'Tahun Akademik 2025/2026',
      scholarshipStatus: 'AKTIF',
      documentationUrl: null,
    })

    // 3. SARPRAS_ASSET — Kabupaten Lampung Selatan
    const sarprasPhoto = uploadedPhotos.get('rec-sarpras-001')!
    await tx.insert(csrRecords).values({
      id: 'rec-sarpras-001',
      categoryCode: 'SARPRAS_ASSET',
      title: 'Hibah 12 Unit Komputer Lab TIK Madrasah Kalianda',
      description:
        'Penyerahan paket lengkap komputer desktop, monitor IPS, dan jaringan LAN untuk laboratorium literasi digital santri di Lampung Selatan.',
      region: 'Kabupaten Lampung Selatan',
      year: 2026,
      status: 'PUBLISHED',
      totalBeneficiaries: 180,
      coverImageUrl: sarprasPhoto.slug,
      publishedAt: sarprasPhoto.createdAt,
      createdBy: adminId,
      createdAt: sarprasPhoto.createdAt,
      updatedAt: sarprasPhoto.createdAt,
    })
    await tx.insert(csrSarprasAssets).values({
      recordId: 'rec-sarpras-001',
      itemName: 'Komputer Desktop Lab Pendidikan + Monitor 22"',
      unitCount: 12,
      assetCategory: 'Perangkat Komputer',
      recipientInstitution: 'MTs Al-Hikmah Kalianda Lampung Selatan',
      handoverDate: '2026-02-16',
      conditionStatus: 'BARU',
      documentationUrl: sarprasPhoto.slug,
    })
    await tx.insert(csrMediaAttachments).values({
      id: sarprasPhoto.attId,
      ownerType: 'RECORD',
      ownerId: 'rec-sarpras-001',
      kind: 'PUBLIC_DOC',
      visibility: 'PUBLIC',
      originalFilename: sarprasPhoto.assetName,
      fileKey: sarprasPhoto.fileKey,
      mimeType: sarprasPhoto.mimeType,
      sizeBytes: sarprasPhoto.sizeBytes,
      uploadedBy: adminId,
      createdAt: sarprasPhoto.createdAt,
    })

    // 4. MEAL_SCHEDULE — Kabupaten Pesawaran
    const mealPhoto = uploadedPhotos.get('rec-meal-001')!
    await tx.insert(csrRecords).values({
      id: 'rec-meal-001',
      categoryCode: 'MEAL_SCHEDULE',
      title: 'Jumat Berkah Batch #01 — Masjid Al-Falah Gedong Tataan',
      description:
        'Pembagian paket nasi kotak bergizi lengkap dengan buah dan air mineral usai sholat Jumat bagi pekerja harian dan warga Kabupaten Pesawaran.',
      region: 'Kabupaten Pesawaran',
      year: 2026,
      status: 'PUBLISHED',
      totalBeneficiaries: 350,
      coverImageUrl: mealPhoto.slug,
      publishedAt: mealPhoto.createdAt,
      createdBy: adminId,
      createdAt: mealPhoto.createdAt,
      updatedAt: mealPhoto.createdAt,
    })
    await tx.insert(csrMealSchedules).values({
      recordId: 'rec-meal-001',
      batchName: 'Jumat Berkah Batch #01',
      scheduledDate: '2026-03-20',
      scheduledTime: '11:30 - 13:30 WIB',
      distributionPoint: 'Halaman Masjid Al-Falah, Gedong Tataan, Pesawaran',
      targetAudience: 'Pekerja harian, pengemudi & warga dhuafa Pesawaran',
      plannedPortions: 350,
      realizedPortions: 350,
      scheduleStatus: 'SELESAI',
      documentationUrl: mealPhoto.slug,
    })
    await tx.insert(csrMediaAttachments).values({
      id: mealPhoto.attId,
      ownerType: 'RECORD',
      ownerId: 'rec-meal-001',
      kind: 'PUBLIC_DOC',
      visibility: 'PUBLIC',
      originalFilename: mealPhoto.assetName,
      fileKey: mealPhoto.fileKey,
      mimeType: mealPhoto.mimeType,
      sizeBytes: mealPhoto.sizeBytes,
      uploadedBy: adminId,
      createdAt: mealPhoto.createdAt,
    })

    // 5. QURBAN_ANIMAL — Kabupaten Pringsewu
    const qurbanPhoto = uploadedPhotos.get('rec-qurban-001')!
    await tx.insert(csrRecords).values({
      id: 'rec-qurban-001',
      categoryCode: 'QURBAN_ANIMAL',
      title: 'Penyaluran Hewan Qurban 1447 H — Kecamatan Sukoharjo Pringsewu',
      description:
        'Penyaluran daging qurban segar untuk warga dhuafa dan santri di wilayah Kabupaten Pringsewu.',
      region: 'Kabupaten Pringsewu',
      year: 2026,
      status: 'PUBLISHED',
      totalBeneficiaries: 160,
      coverImageUrl: qurbanPhoto.slug,
      publishedAt: qurbanPhoto.createdAt,
      createdBy: adminId,
      createdAt: qurbanPhoto.createdAt,
      updatedAt: qurbanPhoto.createdAt,
    })
    await tx.insert(csrQurbanAnimals).values({
      recordId: 'rec-qurban-001',
      hijriYear: '1447 H',
      animalType: 'SAPI',
      animalCount: 1,
      weightClass: '450 kg (Grade A)',
      distributionLocation: 'Masjid Jami Al-Ikhlas, Sukoharjo, Pringsewu',
      estimatedPackages: 160,
      documentationUrl: qurbanPhoto.slug,
    })
    await tx.insert(csrMediaAttachments).values({
      id: qurbanPhoto.attId,
      ownerType: 'RECORD',
      ownerId: 'rec-qurban-001',
      kind: 'PUBLIC_DOC',
      visibility: 'PUBLIC',
      originalFilename: qurbanPhoto.assetName,
      fileKey: qurbanPhoto.fileKey,
      mimeType: qurbanPhoto.mimeType,
      sizeBytes: qurbanPhoto.sizeBytes,
      uploadedBy: adminId,
      createdAt: qurbanPhoto.createdAt,
    })

    // 6. LAZIS_CONTRIBUTION — Kabupaten Lampung Tengah
    await tx.insert(csrRecords).values({
      id: 'rec-lazis-001',
      categoryCode: 'LAZIS_CONTRIBUTION',
      title: 'Zakat Perusahaan untuk Beasiswa & Ekonomi Umat Lampung Tengah',
      description:
        'Penyaluran zakat korporasi melalui BAZNAS Provinsi Lampung untuk pemberdayaan masyarakat di Kabupaten Lampung Tengah.',
      region: 'Kabupaten Lampung Tengah',
      year: 2026,
      status: 'PUBLISHED',
      totalBeneficiaries: 120,
      coverImageUrl: null,
      publishedAt: '2026-04-12T04:00:00.000Z',
      createdBy: adminId,
      createdAt: '2026-04-12T04:00:00.000Z',
      updatedAt: '2026-04-12T04:00:00.000Z',
    })
    await tx.insert(csrLazisContributions).values({
      recordId: 'rec-lazis-001',
      lazisName: 'BAZNAS Provinsi Lampung',
      programType: 'Zakat Perusahaan',
      amountIdr: 25000000,
      disbursedAt: '2026-04-10',
      receiptReference: 'BAZNAS-LPG-2026-00412',
      isVerified: 1,
    })

    // 7. 1 Sample Submission — Kabupaten Lampung Timur
    const subCreatedAt = '2026-05-01T06:00:00.000Z'
    await tx.insert(csrSubmissions).values({
      id: 'sub-001-lampung',
      submissionCode: 'CSR-2026-0001',
      applicantUserId: applicantId,
      organizationName: 'Pesantren Al-Hikmah Lampung',
      categoryCode: 'SARPRAS_ASSET',
      title: 'Pengajuan 5 Unit Komputer Laboratorium Santri Sukadana',
      background:
        'Pengadaan perangkat komputer praktik TIK untuk santri tingkat MTs dan MA di Kabupaten Lampung Timur.',
      location: 'Jl. Lintas Timur Sukadana, Lampung Timur',
      region: 'Kabupaten Lampung Timur',
      requestedAmountIdr: 35000000,
      requestedQuantity: 5,
      targetBeneficiaries: 95,
      categoryMetadataJson: JSON.stringify({
        itemName: 'Komputer Desktop Lab Pendidikan',
        assetCategory: 'Perangkat Komputer',
        recipientInstitution: 'Pesantren Al-Hikmah Lampung Timur',
      }),
      status: 'SUBMITTED',
      adminNote: null,
      convertedRecordId: null,
      createdAt: subCreatedAt,
      updatedAt: subCreatedAt,
    })
    await tx.insert(csrSubmissionLogs).values({
      id: 'log-sub-001-a',
      submissionId: 'sub-001-lampung',
      actorUserId: applicantId,
      fromStatus: null,
      toStatus: 'SUBMITTED',
      note: 'Pengajuan awal dikirim oleh pemohon.',
      createdAt: subCreatedAt,
    })
    await tx.insert(csrMediaAttachments).values({
      id: 'att-sub-001-proposal',
      ownerType: 'SUBMISSION',
      ownerId: 'sub-001-lampung',
      kind: 'PROPOSAL',
      visibility: 'PRIVATE',
      originalFilename: 'Proposal-Lab-Komputer-Lampung-Timur.pdf',
      fileKey: proposalFileKey,
      mimeType: 'application/pdf',
      sizeBytes: proposalSizeBytes,
      uploadedBy: applicantId,
      createdAt: subCreatedAt,
    })
  })

  return {
    seeded: true,
    users: 2,
    publishedRecords: 6,
    draftRecords: 0,
    submissions: 1,
    attachments: 4,
  }
}

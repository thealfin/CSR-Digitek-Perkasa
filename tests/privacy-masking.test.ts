import { randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  CSR_CATEGORY_CODES,
  type PublicLazisContributionItem,
  type PublicStudentScholarshipItem,
  type PublicTeacherSubsidyItem,
} from '../shared/types/csr'
import { maskPersonalName, redactReceiptRef } from '../shared/utils/formatters'
import { createContainer, type CsrContainer } from '../server/utils/container'

describe('UU PDP Privacy Masking & Public Zero-PII Guarantees', () => {
  describe('maskPersonalName()', () => {
    it('masks multi-word personal names with honorific preserved', () => {
      expect(maskPersonalName('Bpk.', 'Ahmad Rohim')).toBe('Bpk. A. R***')
      expect(maskPersonalName('Ibu', 'Siti Nurhaliza Rahmawati')).toBe('Ibu S. N. R***')
      expect(maskPersonalName('Ust.', 'Muhammad Fajar Hidayat')).toBe('Ust. M. F. H***')
    })

    it('masks single-word names cleanly', () => {
      expect(maskPersonalName('Ibu', 'Siti')).toBe('Ibu S***')
      expect(maskPersonalName('Ustadzah', 'Aisyah')).toBe('Ustadzah A***')
    })

    it('normalizes extra whitespace and lowercase initials', () => {
      expect(maskPersonalName('  Ust.  ', '   muhammad   fajar    hidayat  ')).toBe('Ust. M. F. H***')
      expect(maskPersonalName('', '  budi   santoso ')).toBe('B. S***')
    })

    it('handles empty or whitespace-only names safely', () => {
      expect(maskPersonalName('Bpk.', '')).toBe('Bpk. ***')
      expect(maskPersonalName('Ibu', '    ')).toBe('Ibu ***')
      expect(maskPersonalName('', '   ')).toBe('***')
    })
  })

  describe('redactReceiptRef()', () => {
    it('redacts middle section of dash-delimited receipt references', () => {
      expect(redactReceiptRef('BAZNAS-2026-0098412')).toBe('BAZNAS-2026-****412')
      expect(redactReceiptRef('DD-ZIS-2026-88419')).toBe('DD-ZIS-2026-****419')
    })

    it('redacts non-delimited alphanumeric references', () => {
      expect(redactReceiptRef('REC987654321')).toBe('REC9****321')
    })

    it('handles short and empty receipt references safely', () => {
      expect(redactReceiptRef('AB1234')).toBe('AB***')
      expect(redactReceiptRef('   ')).toBe('***')
    })
  })

  describe('PublicCsrCatalogService.getPublicCatalog() & exportPublicCsv() zero-PII enforcement', () => {
    let tmpStorageDir: string
    let container: CsrContainer

    const CANARY_TEACHER_NAME = 'Hendra Kusuma Pradipta'
    const CANARY_MONTHLY_AMOUNT = 2345678
    const CANARY_RECEIPT_REF = 'LAZIS-2026-987654321'
    const CANARY_STUDENT_NAME = 'Dharma Putra Mahendra'

    beforeAll(async () => {
      tmpStorageDir = mkdtempSync(join(tmpdir(), 'csr-privacy-test-'))
      container = await createContainer({
        memory: true,
        storageDir: tmpStorageDir,
        seed: true,
        seedCredentials: {
          adminPassword: randomBytes(16).toString('hex'),
          applicantPassword: randomBytes(16).toString('hex'),
        },
        silentNotifier: true,
      })

      const admin = (await container.authService.demoSwitchRole('ADMIN')).user!

      // Insert a canary TEACHER_SUBSIDY record to verify strict UU PDP sanitization
      await container.adminService.createRecord(admin, {
        categoryCode: 'TEACHER_SUBSIDY',
        title: 'Subsidi Canary Pengajar Madrasah Terpadu',
        description: 'Program subsidi guru honorer untuk pengujian kepatuhan privasi UU PDP.',
        region: 'Kota Bandung',
        year: 2026,
        status: 'PUBLISHED',
        totalBeneficiaries: 45,
        detail: {
          honorific: 'Bpk.',
          teacherFullName: CANARY_TEACHER_NAME,
          institutionName: 'MI Al-Mubarok Bandung',
          teachingField: 'Matematika & Sains',
          subsidyPeriod: 'Semester Genap 2026',
          subsidyStatus: 'AKTIF',
          subsidyScheme: 'Tunjangan Bulanan Pengajar',
          monthlyAmountIdr: CANARY_MONTHLY_AMOUNT,
        },
      })

      // Insert a canary LAZIS_CONTRIBUTION record to verify receipt reference redaction
      await container.adminService.createRecord(admin, {
        categoryCode: 'LAZIS_CONTRIBUTION',
        title: 'Zakat Korporasi Canary Pendidikan',
        description: 'Penyaluran zakat perusahaan untuk program beasiswa terpadu.',
        region: 'DKI Jakarta',
        year: 2026,
        status: 'PUBLISHED',
        totalBeneficiaries: 120,
        detail: {
          lazisName: 'BAZNAS Pusat',
          programType: 'Zakat Perusahaan',
          amountIdr: 25000000,
          disbursedAt: '2026-04-10',
          receiptReference: CANARY_RECEIPT_REF,
          isVerified: true,
        },
      })

      // Insert a canary STUDENT_SCHOLARSHIP record: name must be masked while nominal & level are public
      await container.adminService.createRecord(admin, {
        categoryCode: 'STUDENT_SCHOLARSHIP',
        title: 'Beasiswa Doktoral Canary Pendidikan Digital',
        description: 'Program beasiswa S3 untuk pengujian penyamaran nama dan transparansi nominal.',
        region: 'Kota Surabaya',
        year: 2026,
        status: 'PUBLISHED',
        totalBeneficiaries: 1,
        detail: {
          honorific: 'Sdr.',
          studentFullName: CANARY_STUDENT_NAME,
          universityName: 'ITS Surabaya',
          studyProgram: 'Teknik Informatika',
          educationLevel: 'S3',
          fundingType: 'PER_SEMESTER',
          amountIdr: 7500000,
          semesterCount: 4,
          academicPeriod: 'Tahun Akademik 2025/2026',
          scholarshipStatus: 'AKTIF',
        },
      })
    })

    afterAll(async () => {
      await container.close()
      rmSync(tmpStorageDir, { recursive: true, force: true })
    })

    it('never exposes PII keys or raw values across all 5 categories in getPublicCatalog()', async () => {
      const forbiddenKeys = [
        'teacherFullName',
        'studentFullName',
        'monthlyAmountIdr',
        'receiptReference',
        'phone',
        'email',
        'nik',
        'applicantPhone',
        'applicantEmail',
        'passwordHash',
      ]

      const admin = (await container.authService.demoSwitchRole('ADMIN')).user!
      const rawTeacherRecords = await container.adminService.listRecords(admin, {
        category: 'TEACHER_SUBSIDY',
        status: 'PUBLISHED',
      })
      const rawTeacherNames = rawTeacherRecords.map((r) => (r.detail as { teacherFullName: string }).teacherFullName)
      const applicants = await container.adminService.listApplicants(admin)

      for (const category of CSR_CATEGORY_CODES) {
        const result = await container.publicCatalogService.getPublicCatalog({ category, pageSize: 100 })
        expect(result.items.length).toBeGreaterThan(0)

        for (const item of result.items) {
          for (const key of forbiddenKeys) {
            expect(Object.prototype.hasOwnProperty.call(item, key)).toBe(false)
          }
        }

        const serialized = JSON.stringify(result.items)
        expect(serialized).not.toContain(CANARY_TEACHER_NAME)
        expect(serialized).not.toContain(CANARY_STUDENT_NAME)
        expect(serialized).not.toContain(String(CANARY_MONTHLY_AMOUNT))
        expect(serialized).not.toContain(CANARY_RECEIPT_REF)

        for (const fullName of rawTeacherNames) {
          expect(serialized).not.toContain(fullName)
        }
        for (const applicant of applicants) {
          expect(serialized).not.toContain(applicant.email)
          expect(serialized).not.toContain(applicant.phone)
        }
      }

      // Verify positive masking on our canary records
      const teacherItems = (
        await container.publicCatalogService.getPublicCatalog({
          category: 'TEACHER_SUBSIDY',
          q: 'Canary',
        })
      ).items as PublicTeacherSubsidyItem[]
      expect(teacherItems).toHaveLength(1)
      expect(teacherItems[0]?.maskedTeacherName).toBe('Bpk. H. K. P***')

      const lazisItems = (
        await container.publicCatalogService.getPublicCatalog({
          category: 'LAZIS_CONTRIBUTION',
          q: 'Canary',
        })
      ).items as PublicLazisContributionItem[]
      expect(lazisItems).toHaveLength(1)
      expect(lazisItems[0]?.redactedReceiptRef).toBe('LAZIS-2026-****321')

      const scholarshipItems = (
        await container.publicCatalogService.getPublicCatalog({
          category: 'STUDENT_SCHOLARSHIP',
          q: 'Canary',
        })
      ).items as PublicStudentScholarshipItem[]
      expect(scholarshipItems).toHaveLength(1)
      expect(scholarshipItems[0]?.maskedStudentName).toBe('Sdr. D. P. M***')
      expect(scholarshipItems[0]?.educationLevel).toBe('S3')
      expect(scholarshipItems[0]?.amountIdr).toBe(7500000)
      expect(scholarshipItems[0]?.totalDisbursedIdr).toBe(30000000)
    })

    it('never leaks PII or raw sensitive fields in exportPublicCsv()', async () => {
      const csv = await container.publicCatalogService.exportPublicCsv()

      // Starts with UTF-8 BOM
      expect(csv.startsWith('\uFEFF')).toBe(true)

      // Contains masked teacher name, masked student name & redacted receipt ref
      expect(csv).toContain('Bpk. H. K. P***')
      expect(csv).toContain('Sdr. D. P. M***')
      expect(csv).toContain('LAZIS-2026-****321')

      // Never contains raw canary PII
      expect(csv).not.toContain(CANARY_TEACHER_NAME)
      expect(csv).not.toContain(CANARY_STUDENT_NAME)
      expect(csv).not.toContain(String(CANARY_MONTHLY_AMOUNT))
      expect(csv).not.toContain(CANARY_RECEIPT_REF)

      // Never contains seeded teacher full names or applicant contacts
      const admin = (await container.authService.demoSwitchRole('ADMIN')).user!
      const rawTeachers = await container.adminService.listRecords(admin, {
        category: 'TEACHER_SUBSIDY',
        status: 'PUBLISHED',
      })
      for (const rec of rawTeachers) {
        const detail = rec.detail as { teacherFullName: string }
        expect(csv).not.toContain(detail.teacherFullName)
      }

      const applicants = await container.adminService.listApplicants(admin)
      for (const applicant of applicants) {
        expect(csv).not.toContain(applicant.email)
        expect(csv).not.toContain(applicant.phone)
      }

      // Never contains raw column headers for sensitive fields
      const headerLine = csv.split('\r\n')[0] ?? ''
      expect(headerLine.toLowerCase()).not.toContain('nik')
      expect(headerLine.toLowerCase()).not.toContain('email')
      expect(headerLine.toLowerCase()).not.toContain('phone')
      expect(headerLine.toLowerCase()).not.toContain('monthlyamount')
    })
  })
})

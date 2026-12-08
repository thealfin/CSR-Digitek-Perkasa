import { describe, expect, it } from 'vitest'
import {
  CSR_CATEGORY_CODES,
  type CsrCategoryCode,
  type CsrFullRecord,
  type PublicLazisContributionItem,
  type PublicMealScheduleItem,
  type PublicQurbanAnimalItem,
  type PublicSarprasAssetItem,
  type PublicStudentScholarshipItem,
  type PublicTeacherSubsidyItem,
} from '../shared/types/csr'
import {
  createDefaultCsrCategoryRegistry,
  CsrCategoryRegistry,
} from '../server/domain/categories/CsrCategoryRegistry'
import { LazisContributionHandler } from '../server/domain/categories/LazisContributionHandler'
import { MealScheduleHandler } from '../server/domain/categories/MealScheduleHandler'
import { QurbanAnimalHandler } from '../server/domain/categories/QurbanAnimalHandler'
import { SarprasAssetHandler } from '../server/domain/categories/SarprasAssetHandler'
import { StudentScholarshipHandler } from '../server/domain/categories/StudentScholarshipHandler'
import { TeacherSubsidyHandler } from '../server/domain/categories/TeacherSubsidyHandler'
import { ValidationError } from '../server/domain/ports/CsrPorts'

function makeBaseRecord(categoryCode: CsrCategoryCode, overrides: Partial<CsrFullRecord> = {}) {
  return {
    id: `rec-${categoryCode.toLowerCase()}-1`,
    categoryCode,
    title: `Program ${categoryCode}`,
    description: 'Deskripsi program penyaluran CSR Digitek Perkasa untuk masyarakat.',
    region: 'Kota Bekasi',
    year: 2026,
    status: 'PUBLISHED' as const,
    totalBeneficiaries: 50,
    coverImageUrl: null,
    publishedAt: '2026-03-10T07:00:00.000Z',
    createdBy: 'usr-admin-001',
    createdAt: '2026-03-01T07:00:00.000Z',
    updatedAt: '2026-03-10T07:00:00.000Z',
    ...overrides,
  }
}

describe('CsrCategoryRegistry & 6 OCP Category Handlers', () => {
  it('registers all 6 default handlers and rejects unknown category codes', () => {
    const registry = createDefaultCsrCategoryRegistry()
    expect(registry.getAll()).toHaveLength(6)
    for (const code of CSR_CATEGORY_CODES) {
      expect(registry.has(code)).toBe(true)
      expect(registry.get(code).code).toBe(code)
    }
    expect(registry.has('UNKNOWN_CATEGORY')).toBe(false)
    expect(() => registry.get('UNKNOWN_CATEGORY' as CsrCategoryCode)).toThrow(ValidationError)

    // Empty registry supports OCP registration
    const fresh = new CsrCategoryRegistry()
    expect(fresh.getAll()).toHaveLength(0)
    fresh.register(new TeacherSubsidyHandler())
    expect(fresh.has('TEACHER_SUBSIDY')).toBe(true)
  })

  describe('1. TeacherSubsidyHandler (TEACHER_SUBSIDY)', () => {
    const handler = new TeacherSubsidyHandler()

    it('validates valid payloads and rejects invalid payloads', () => {
      const valid = handler.validatePayload({
        honorific: 'Bpk.',
        teacherFullName: 'Ahmad Rohim',
        institutionName: 'MI Al-Falah Bekasi',
        teachingField: 'Bahasa Indonesia',
        subsidyPeriod: 'Januari - Juni 2026',
        subsidyStatus: 'AKTIF',
        subsidyScheme: 'Tunjangan Bulanan',
        monthlyAmountIdr: '1500000',
      })
      expect(valid.monthlyAmountIdr).toBe(1500000)
      expect(valid.subsidyStatus).toBe('AKTIF')

      expect(() =>
        handler.validatePayload({
          honorific: '',
          teacherFullName: 'A',
          institutionName: '',
          monthlyAmountIdr: -500,
        }),
      ).toThrow(ValidationError)
    })

    it('serializes sanitized public view with masked name and computes impact accurately', () => {
      const rec1: CsrFullRecord<'TEACHER_SUBSIDY'> = {
        ...makeBaseRecord('TEACHER_SUBSIDY', { id: 't-1', totalBeneficiaries: 35 }),
        categoryCode: 'TEACHER_SUBSIDY',
        detail: {
          recordId: 't-1',
          honorific: 'Bpk.',
          teacherFullName: 'Ahmad Rohim',
          institutionName: 'MI Al-Falah',
          teachingField: 'Matematika',
          subsidyPeriod: 'Semester 1 2026',
          subsidyStatus: 'AKTIF',
          subsidyScheme: 'Tunjangan Bulanan',
          monthlyAmountIdr: 1500000,
        },
      }
      const rec2: CsrFullRecord<'TEACHER_SUBSIDY'> = {
        ...makeBaseRecord('TEACHER_SUBSIDY', { id: 't-2', totalBeneficiaries: 40 }),
        categoryCode: 'TEACHER_SUBSIDY',
        detail: {
          recordId: 't-2',
          honorific: 'Ibu',
          teacherFullName: 'Siti Aminah',
          institutionName: 'MTs Al-Hikmah',
          teachingField: 'IPA',
          subsidyPeriod: 'Semester 1 2026',
          subsidyStatus: 'SELESAI',
          subsidyScheme: 'Tunjangan Bulanan',
          monthlyAmountIdr: 1750000,
        },
      }

      const publicView = handler.serializePublicView(rec1, []) as PublicTeacherSubsidyItem
      expect(publicView.maskedTeacherName).toBe('Bpk. A. R***')
      expect('teacherFullName' in publicView).toBe(false)
      expect('monthlyAmountIdr' in publicView).toBe(false)

      const impact = handler.computeImpact([rec1, rec2])
      expect(impact).toEqual({
        metricKey: 'totalSubsidizedTeachers',
        value: 2,
        beneficiaries: 75,
      })
    })
  })

  describe('2. SarprasAssetHandler (SARPRAS_ASSET)', () => {
    const handler = new SarprasAssetHandler()

    it('validates payloads, serializes public view, and sums unitCount in computeImpact()', () => {
      const valid = handler.validatePayload({
        itemName: 'Komputer All-in-One Lab',
        unitCount: '15',
        assetCategory: 'Perangkat IT',
        recipientInstitution: 'SMK Nusantara Bekasi',
        handoverDate: '2026-02-20',
        conditionStatus: 'BARU',
        documentationUrl: '/images/sarpras-lab-komputer.png',
      })
      expect(valid.unitCount).toBe(15)

      expect(() =>
        handler.validatePayload({
          itemName: 'X',
          unitCount: 0,
          assetCategory: '',
          recipientInstitution: '',
          handoverDate: '',
          conditionStatus: 'RUSAK',
        }),
      ).toThrow(ValidationError)

      const rec1: CsrFullRecord<'SARPRAS_ASSET'> = {
        ...makeBaseRecord('SARPRAS_ASSET', { id: 's-1', totalBeneficiaries: 200 }),
        categoryCode: 'SARPRAS_ASSET',
        detail: { recordId: 's-1', ...valid },
      }
      const rec2: CsrFullRecord<'SARPRAS_ASSET'> = {
        ...makeBaseRecord('SARPRAS_ASSET', { id: 's-2', totalBeneficiaries: 150 }),
        categoryCode: 'SARPRAS_ASSET',
        detail: {
          recordId: 's-2',
          itemName: 'Meja & Kursi Kelas',
          unitCount: 25,
          assetCategory: 'Furnitur Kelas',
          recipientInstitution: 'SDN Harapan',
          handoverDate: '2026-03-01',
          conditionStatus: 'BAIK',
          documentationUrl: null,
        },
      }

      const publicView = handler.serializePublicView(rec1, []) as PublicSarprasAssetItem
      expect(publicView.itemName).toBe('Komputer All-in-One Lab')
      expect(publicView.coverImageUrl).toBe('/images/sarpras-lab-komputer.png')

      expect(handler.computeImpact([rec1, rec2])).toEqual({
        metricKey: 'totalSarprasUnits',
        value: 40,
        beneficiaries: 350,
      })
    })
  })

  describe('3. MealScheduleHandler (MEAL_SCHEDULE)', () => {
    const handler = new MealScheduleHandler()

    it('validates payloads, serializes public view, and sums realizedPortions in computeImpact()', () => {
      const valid = handler.validatePayload({
        batchName: 'Jumat Berkah Batch #12',
        scheduledDate: '2026-04-03',
        scheduledTime: '11:30 - 13:30 WIB',
        distributionPoint: 'Masjid Al-Falah Bekasi',
        targetAudience: 'Pekerja harian & dhuafa',
        plannedPortions: '300',
        realizedPortions: '285',
        scheduleStatus: 'SELESAI',
      })
      expect(valid.plannedPortions).toBe(300)
      expect(valid.realizedPortions).toBe(285)

      expect(() =>
        handler.validatePayload({
          batchName: 'A',
          scheduledDate: '',
          scheduledTime: '',
          distributionPoint: '',
          targetAudience: '',
          plannedPortions: 0,
          scheduleStatus: 'INVALID_STATUS',
        }),
      ).toThrow(ValidationError)

      const rec1: CsrFullRecord<'MEAL_SCHEDULE'> = {
        ...makeBaseRecord('MEAL_SCHEDULE', { id: 'm-1', totalBeneficiaries: 285 }),
        categoryCode: 'MEAL_SCHEDULE',
        detail: { recordId: 'm-1', ...valid },
      }
      const rec2: CsrFullRecord<'MEAL_SCHEDULE'> = {
        ...makeBaseRecord('MEAL_SCHEDULE', { id: 'm-2', totalBeneficiaries: 200 }),
        categoryCode: 'MEAL_SCHEDULE',
        detail: {
          recordId: 'm-2',
          batchName: 'Jumat Berkah Batch #13',
          scheduledDate: '2026-04-10',
          scheduledTime: '11:30 - 13:30 WIB',
          distributionPoint: 'Terminal Bekasi',
          targetAudience: 'Pengemudi ojek & warga',
          plannedPortions: 250,
          realizedPortions: 0,
          scheduleStatus: 'AKAN_DATANG',
          documentationUrl: null,
        },
      }

      const publicView = handler.serializePublicView(rec1, []) as PublicMealScheduleItem
      expect(publicView.batchName).toBe('Jumat Berkah Batch #12')
      expect(publicView.scheduleStatus).toBe('SELESAI')

      expect(handler.computeImpact([rec1, rec2])).toEqual({
        metricKey: 'totalMealPortions',
        value: 285,
        beneficiaries: 485,
      })
    })
  })

  describe('4. QurbanAnimalHandler (QURBAN_ANIMAL)', () => {
    const handler = new QurbanAnimalHandler()

    it('validates payloads, serializes public view, and sums animalCount in computeImpact()', () => {
      const valid = handler.validatePayload({
        hijriYear: '1447 H',
        animalType: 'SAPI',
        animalCount: '3',
        weightClass: 'Limousin 450-500 kg',
        distributionLocation: 'Pesantren Al-Hikmah Bandung',
        estimatedPackages: '450',
      })
      expect(valid.animalCount).toBe(3)
      expect(valid.estimatedPackages).toBe(450)

      expect(() =>
        handler.validatePayload({
          hijriYear: '14',
          animalType: 'UNTA',
          animalCount: 0,
          weightClass: '',
          distributionLocation: '',
          estimatedPackages: 0,
        }),
      ).toThrow(ValidationError)

      const rec1: CsrFullRecord<'QURBAN_ANIMAL'> = {
        ...makeBaseRecord('QURBAN_ANIMAL', { id: 'q-1', totalBeneficiaries: 450 }),
        categoryCode: 'QURBAN_ANIMAL',
        detail: { recordId: 'q-1', ...valid },
      }
      const rec2: CsrFullRecord<'QURBAN_ANIMAL'> = {
        ...makeBaseRecord('QURBAN_ANIMAL', { id: 'q-2', totalBeneficiaries: 180 }),
        categoryCode: 'QURBAN_ANIMAL',
        detail: {
          recordId: 'q-2',
          hijriYear: '1447 H',
          animalType: 'KAMBING',
          animalCount: 8,
          weightClass: 'Kambing Jawa 30-35 kg',
          distributionLocation: 'Desa Sukamaju Garut',
          estimatedPackages: 180,
          documentationUrl: null,
        },
      }

      const publicView = handler.serializePublicView(rec1, []) as PublicQurbanAnimalItem
      expect(publicView.hijriYear).toBe('1447 H')
      expect(publicView.animalType).toBe('SAPI')

      expect(handler.computeImpact([rec1, rec2])).toEqual({
        metricKey: 'totalQurbanAnimals',
        value: 11,
        beneficiaries: 630,
      })
    })
  })

  describe('5. LazisContributionHandler (LAZIS_CONTRIBUTION)', () => {
    const handler = new LazisContributionHandler()

    it('validates payloads, redacts receiptReference on public view, and sums amountIdr in computeImpact()', () => {
      const valid = handler.validatePayload({
        lazisName: 'BAZNAS Nasional',
        programType: 'Zakat Perusahaan',
        amountIdr: '75000000',
        disbursedAt: '2026-03-15',
        receiptReference: 'BAZNAS-2026-0098412',
        isVerified: true,
      })
      expect(valid.amountIdr).toBe(75000000)

      expect(() =>
        handler.validatePayload({
          lazisName: 'B',
          programType: '',
          amountIdr: 50000, // below Rp 100.000 minimum
          disbursedAt: '',
          receiptReference: '12',
        }),
      ).toThrow(ValidationError)

      const rec1: CsrFullRecord<'LAZIS_CONTRIBUTION'> = {
        ...makeBaseRecord('LAZIS_CONTRIBUTION', { id: 'l-1', totalBeneficiaries: 300 }),
        categoryCode: 'LAZIS_CONTRIBUTION',
        detail: { recordId: 'l-1', ...valid },
      }
      const rec2: CsrFullRecord<'LAZIS_CONTRIBUTION'> = {
        ...makeBaseRecord('LAZIS_CONTRIBUTION', { id: 'l-2', totalBeneficiaries: 220 }),
        categoryCode: 'LAZIS_CONTRIBUTION',
        detail: {
          recordId: 'l-2',
          lazisName: 'Dompet Dhuafa',
          programType: 'Tanggap Bencana',
          amountIdr: 50000000,
          disbursedAt: '2026-03-20',
          receiptReference: 'DD-2026-0045123',
          isVerified: true,
        },
      }

      const publicView = handler.serializePublicView(rec1, []) as PublicLazisContributionItem
      expect(publicView.redactedReceiptRef).toBe('BAZNAS-2026-****412')
      expect('receiptReference' in publicView).toBe(false)

      expect(handler.computeImpact([rec1, rec2])).toEqual({
        metricKey: 'totalLazisContributionIdr',
        value: 125000000,
        beneficiaries: 520,
      })
    })
  })

  describe('6. StudentScholarshipHandler (STUDENT_SCHOLARSHIP)', () => {
    const handler = new StudentScholarshipHandler()

    it('validates D3–S3 payloads, computes PER_SEMESTER vs LUMP_SUM totals, and rejects invalid inputs', () => {
      const perSemester = handler.validatePayload({
        honorific: 'Sdri.',
        studentFullName: 'Nadia Azzahra Putri',
        universityName: 'Institut Teknologi Bandung',
        studyProgram: 'Teknik Informatika',
        educationLevel: 'S1',
        fundingType: 'PER_SEMESTER',
        amountIdr: '4000000',
        semesterCount: '4',
        academicPeriod: 'Tahun Akademik 2025/2026',
        scholarshipStatus: 'AKTIF',
      })
      expect(perSemester.educationLevel).toBe('S1')
      expect(perSemester.totalDisbursedIdr).toBe(16000000)

      const lumpSum = handler.validatePayload({
        honorific: 'Bpk.',
        studentFullName: 'Hendra Wijaya',
        universityName: 'Universitas Indonesia',
        studyProgram: 'Ilmu Komputer',
        educationLevel: 'S3',
        fundingType: 'LUMP_SUM',
        amountIdr: 15000000,
        semesterCount: 6, // normalized to 1 for LUMP_SUM
        academicPeriod: '2026',
        scholarshipStatus: 'LULUS',
      })
      expect(lumpSum.semesterCount).toBe(1)
      expect(lumpSum.totalDisbursedIdr).toBe(15000000)

      expect(() =>
        handler.validatePayload({
          honorific: 'Sdr.',
          studentFullName: 'Budi',
          universityName: 'UNJ',
          studyProgram: 'TI',
          educationLevel: 'SMA', // invalid level
          fundingType: 'LUMP_SUM',
          amountIdr: 50000,
          academicPeriod: '2026',
        }),
      ).toThrow(ValidationError)
    })

    it('masks student personal name while keeping nominal, scheme, and level transparent on public view', () => {
      const rec1: CsrFullRecord<'STUDENT_SCHOLARSHIP'> = {
        ...makeBaseRecord('STUDENT_SCHOLARSHIP', { id: 'sc-1', totalBeneficiaries: 1 }),
        categoryCode: 'STUDENT_SCHOLARSHIP',
        detail: {
          recordId: 'sc-1',
          honorific: 'Sdri.',
          studentFullName: 'Nadia Azzahra Putri',
          universityName: 'Politeknik Negeri Jakarta',
          studyProgram: 'Teknik Informatika',
          educationLevel: 'D4',
          fundingType: 'PER_SEMESTER',
          amountIdr: 3500000,
          semesterCount: 4,
          totalDisbursedIdr: 14000000,
          academicPeriod: 'Tahun Akademik 2025/2026',
          scholarshipStatus: 'AKTIF',
          documentationUrl: '/media/12/05/att-sc-1',
        },
      }
      const rec2: CsrFullRecord<'STUDENT_SCHOLARSHIP'> = {
        ...makeBaseRecord('STUDENT_SCHOLARSHIP', { id: 'sc-2', totalBeneficiaries: 1 }),
        categoryCode: 'STUDENT_SCHOLARSHIP',
        detail: {
          recordId: 'sc-2',
          honorific: 'Ibu',
          studentFullName: 'Aulia Rahmawati',
          universityName: 'Universitas Negeri Jakarta',
          studyProgram: 'Teknologi Pendidikan',
          educationLevel: 'S2',
          fundingType: 'LUMP_SUM',
          amountIdr: 12000000,
          semesterCount: 1,
          totalDisbursedIdr: 12000000,
          academicPeriod: 'Semester Genap 2026',
          scholarshipStatus: 'LULUS',
          documentationUrl: null,
        },
      }

      const publicView = handler.serializePublicView(rec1, []) as PublicStudentScholarshipItem
      expect(publicView.maskedStudentName).toBe('Sdri. N. A. P***')
      expect('studentFullName' in publicView).toBe(false)
      expect(publicView.educationLevel).toBe('D4')
      expect(publicView.amountIdr).toBe(3500000)
      expect(publicView.totalDisbursedIdr).toBe(14000000)

      expect(handler.matchesPublicFilter(publicView, { status: 'D4' })).toBe(true)
      expect(handler.matchesPublicFilter(publicView, { status: 'PER_SEMESTER' })).toBe(true)
      expect(handler.matchesPublicFilter(publicView, { status: 'S3' })).toBe(false)

      const csv = handler.toCsvRow(publicView)
      expect(csv.ringkasanDetail).toContain('Sdri. N. A. P***')
      expect(csv.ringkasanDetail).not.toContain('Nadia Azzahra Putri')
      expect(csv.ringkasanDetail).toContain('D4')

      expect(handler.computeImpact([rec1, rec2])).toEqual({
        metricKey: 'totalScholarshipRecipients',
        value: 2,
        beneficiaries: 2,
      })
    })
  })
})

import { z } from 'zod'
import type {
  CsrFullRecord,
  CsrPublicAttachmentDto,
  CsrSubmissionDto,
  PublicCatalogFilter,
  PublicTeacherSubsidyItem,
  TeacherSubsidyDetail,
} from '../../../shared/types/csr'
import { CSR_CATEGORIES } from '../../../shared/types/csr'
import { maskPersonalName } from '../../../shared/utils/formatters'
import { ValidationError } from '../ports/CsrPorts'
import type {
  CategoryImpactResult,
  CsrCategoryHandler,
  PublicCsvRow,
} from './CsrCategoryHandler'

const teacherSubsidyPayloadSchema = z.object({
  honorific: z.string().trim().min(1, 'Sapaan wajib diisi (contoh: Bpk., Ibu, Ust.)').max(20),
  teacherFullName: z.string().trim().min(2, 'Nama lengkap pengajar wajib diisi').max(120),
  institutionName: z.string().trim().min(2, 'Nama lembaga pendidikan wajib diisi').max(160),
  teachingField: z.string().trim().min(2, 'Bidang ajar wajib diisi').max(120),
  subsidyPeriod: z.string().trim().min(3, 'Periode subsidi wajib diisi').max(80),
  subsidyStatus: z.enum(['AKTIF', 'SELESAI']).default('AKTIF'),
  subsidyScheme: z.string().trim().min(3, 'Skema subsidi wajib diisi').max(120),
  monthlyAmountIdr: z.coerce.number().int().min(0, 'Nominal subsidi tidak boleh negatif'),
})

export class TeacherSubsidyHandler
  implements CsrCategoryHandler<'TEACHER_SUBSIDY', PublicTeacherSubsidyItem>
{
  readonly code = 'TEACHER_SUBSIDY' as const

  validatePayload(input: unknown): Omit<TeacherSubsidyDetail, 'recordId'> {
    const parsed = teacherSubsidyPayloadSchema.safeParse(input)
    if (!parsed.success) {
      throw new ValidationError(
        'Data detail subsidi tenaga pengajar tidak valid.',
        parsed.error.flatten().fieldErrors,
      )
    }
    return parsed.data
  }

  serializePublicView(
    record: CsrFullRecord<'TEACHER_SUBSIDY'>,
    publicAttachments: CsrPublicAttachmentDto[],
  ): PublicTeacherSubsidyItem {
    const { detail } = record
    // UU PDP Compliance: strictly mask teacher name and omit individual monthlyAmountIdr
    return {
      id: record.id,
      categoryCode: 'TEACHER_SUBSIDY',
      title: record.title,
      description: record.description,
      region: record.region,
      year: record.year,
      totalBeneficiaries: record.totalBeneficiaries,
      coverImageUrl: record.coverImageUrl,
      publishedAt: record.publishedAt,
      publicAttachments,
      maskedTeacherName: maskPersonalName(detail.honorific, detail.teacherFullName),
      institutionName: detail.institutionName,
      teachingField: detail.teachingField,
      subsidyPeriod: detail.subsidyPeriod,
      subsidyStatus: detail.subsidyStatus,
      subsidyScheme: detail.subsidyScheme,
    }
  }

  computeImpact(records: CsrFullRecord<'TEACHER_SUBSIDY'>[]): CategoryImpactResult {
    const beneficiaries = records.reduce((sum, r) => sum + (r.totalBeneficiaries || 0), 0)
    return {
      metricKey: 'totalSubsidizedTeachers',
      value: records.length,
      beneficiaries,
    }
  }

  matchesPublicFilter(item: PublicTeacherSubsidyItem, filter: PublicCatalogFilter): boolean {
    if (filter.status && filter.status.trim() !== '') {
      const target = filter.status.trim().toUpperCase()
      if (item.subsidyStatus !== target && !item.subsidyPeriod.toUpperCase().includes(target)) {
        return false
      }
    }
    if (filter.q && filter.q.trim() !== '') {
      const q = filter.q.trim().toLowerCase()
      const haystack = [
        item.title,
        item.description,
        item.region,
        item.maskedTeacherName,
        item.institutionName,
        item.teachingField,
        item.subsidyPeriod,
        item.subsidyScheme,
      ]
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(q)) return false
    }
    return true
  }

  toCsvRow(item: PublicTeacherSubsidyItem): PublicCsvRow {
    return {
      id: item.id,
      kategori: CSR_CATEGORIES.TEACHER_SUBSIDY.label,
      judul: item.title,
      wilayah: item.region,
      tahun: item.year,
      penerimaManfaat: item.totalBeneficiaries,
      ringkasanDetail: `${item.maskedTeacherName} | ${item.institutionName} | ${item.teachingField} | ${item.subsidyPeriod} (${item.subsidyStatus})`,
      tanggalPublikasi: item.publishedAt ?? '-',
    }
  }

  buildExtensionFromSubmission(
    submission: CsrSubmissionDto,
    overrides?: Record<string, unknown>,
  ): Omit<TeacherSubsidyDetail, 'recordId'> {
    const meta = { ...submission.categoryMetadata, ...(overrides ?? {}) }
    const year = new Date().getFullYear()
    return this.validatePayload({
      honorific: meta.honorific || 'Bpk./Ibu',
      teacherFullName: meta.teacherFullName || submission.applicantName,
      institutionName: meta.institutionName || submission.organizationName || submission.location,
      teachingField: meta.teachingField || 'Pendidikan Umum & Keagamaan',
      subsidyPeriod: meta.subsidyPeriod || `Periode ${year}`,
      subsidyStatus: meta.subsidyStatus || 'AKTIF',
      subsidyScheme: meta.subsidyScheme || 'Tunjangan Bulanan Pengajar CSR',
      monthlyAmountIdr:
        meta.monthlyAmountIdr ??
        (submission.requestedAmountIdr > 0 ? Math.round(submission.requestedAmountIdr / 12) : 1500000),
    })
  }
}

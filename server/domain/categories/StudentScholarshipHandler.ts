import { z } from 'zod'
import type {
  CsrFullRecord,
  CsrPublicAttachmentDto,
  CsrSubmissionDto,
  PublicCatalogFilter,
  PublicStudentScholarshipItem,
  StudentScholarshipDetail,
} from '../../../shared/types/csr'
import { CSR_CATEGORIES, SCHOLARSHIP_FUNDING_LABELS } from '../../../shared/types/csr'
import { formatRupiah, maskPersonalName } from '../../../shared/utils/formatters'
import { ValidationError } from '../ports/CsrPorts'
import type {
  CategoryImpactResult,
  CsrCategoryHandler,
  PublicCsvRow,
} from './CsrCategoryHandler'

const studentScholarshipPayloadSchema = z.object({
  honorific: z.string().trim().min(1, 'Sapaan wajib diisi (contoh: Sdr., Sdri., Bpk., Ibu)').max(20),
  studentFullName: z.string().trim().min(2, 'Nama lengkap mahasiswa wajib diisi').max(120),
  universityName: z.string().trim().min(2, 'Nama perguruan tinggi wajib diisi').max(160),
  studyProgram: z.string().trim().min(2, 'Program studi wajib diisi').max(120),
  educationLevel: z.enum(['D3', 'D4', 'S1', 'S2', 'S3']),
  fundingType: z.enum(['LUMP_SUM', 'PER_SEMESTER']),
  amountIdr: z.coerce.number().int().min(100000, 'Nominal beasiswa minimal Rp 100.000'),
  semesterCount: z.coerce.number().int().min(1, 'Jumlah semester minimal 1').max(14, 'Jumlah semester maksimal 14').default(1),
  academicPeriod: z.string().trim().min(3, 'Periode akademik wajib diisi').max(80),
  scholarshipStatus: z.enum(['AKTIF', 'LULUS', 'SELESAI']).default('AKTIF'),
  documentationUrl: z.string().trim().max(300).nullable().optional().default(null),
})

export class StudentScholarshipHandler
  implements CsrCategoryHandler<'STUDENT_SCHOLARSHIP', PublicStudentScholarshipItem>
{
  readonly code = 'STUDENT_SCHOLARSHIP' as const

  validatePayload(input: unknown): Omit<StudentScholarshipDetail, 'recordId'> {
    const parsed = studentScholarshipPayloadSchema.safeParse(input)
    if (!parsed.success) {
      throw new ValidationError(
        'Data detail beasiswa mahasiswa tidak valid.',
        parsed.error.flatten().fieldErrors,
      )
    }
    const data = parsed.data
    const normalizedSemesters = data.fundingType === 'LUMP_SUM' ? 1 : data.semesterCount
    const totalDisbursedIdr =
      data.fundingType === 'PER_SEMESTER'
        ? data.amountIdr * normalizedSemesters
        : data.amountIdr

    return {
      honorific: data.honorific,
      studentFullName: data.studentFullName,
      universityName: data.universityName,
      studyProgram: data.studyProgram,
      educationLevel: data.educationLevel,
      fundingType: data.fundingType,
      amountIdr: data.amountIdr,
      semesterCount: normalizedSemesters,
      totalDisbursedIdr,
      academicPeriod: data.academicPeriod,
      scholarshipStatus: data.scholarshipStatus,
      documentationUrl: data.documentationUrl ?? null,
    }
  }

  serializePublicView(
    record: CsrFullRecord<'STUDENT_SCHOLARSHIP'>,
    publicAttachments: CsrPublicAttachmentDto[],
  ): PublicStudentScholarshipItem {
    const { detail } = record
    const firstPublicImage = publicAttachments.find((att) => att.mimeType.startsWith('image/'))
    const resolvedDocUrl =
      detail.documentationUrl ?? record.coverImageUrl ?? firstPublicImage?.publicUrl ?? null

    // UU PDP Compliance: mask student personal name while keeping level, funding scheme & nominal transparent
    return {
      id: record.id,
      categoryCode: 'STUDENT_SCHOLARSHIP',
      title: record.title,
      description: record.description,
      region: record.region,
      year: record.year,
      totalBeneficiaries: record.totalBeneficiaries,
      coverImageUrl: record.coverImageUrl ?? resolvedDocUrl,
      publishedAt: record.publishedAt,
      publicAttachments,
      maskedStudentName: maskPersonalName(detail.honorific, detail.studentFullName),
      universityName: detail.universityName,
      studyProgram: detail.studyProgram,
      educationLevel: detail.educationLevel,
      fundingType: detail.fundingType,
      amountIdr: detail.amountIdr,
      semesterCount: detail.semesterCount,
      totalDisbursedIdr: detail.totalDisbursedIdr,
      academicPeriod: detail.academicPeriod,
      scholarshipStatus: detail.scholarshipStatus,
      documentationUrl: resolvedDocUrl,
    }
  }

  computeImpact(records: CsrFullRecord<'STUDENT_SCHOLARSHIP'>[]): CategoryImpactResult {
    const beneficiaries = records.reduce((sum, r) => sum + (r.totalBeneficiaries || 1), 0)
    return {
      metricKey: 'totalScholarshipRecipients',
      value: records.length,
      beneficiaries,
    }
  }

  matchesPublicFilter(item: PublicStudentScholarshipItem, filter: PublicCatalogFilter): boolean {
    if (filter.status && filter.status.trim() !== '') {
      const target = filter.status.trim().toUpperCase()
      const matchesLevel = item.educationLevel === target
      const matchesFunding = item.fundingType === target
      const matchesStatus = item.scholarshipStatus === target
      if (!matchesLevel && !matchesFunding && !matchesStatus) {
        return false
      }
    }
    if (filter.q && filter.q.trim() !== '') {
      const q = filter.q.trim().toLowerCase()
      const haystack = [
        item.title,
        item.description,
        item.region,
        item.maskedStudentName,
        item.universityName,
        item.studyProgram,
        item.educationLevel,
        SCHOLARSHIP_FUNDING_LABELS[item.fundingType],
        item.academicPeriod,
        item.scholarshipStatus,
      ]
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(q)) return false
    }
    return true
  }

  toCsvRow(item: PublicStudentScholarshipItem): PublicCsvRow {
    const fundingSummary =
      item.fundingType === 'PER_SEMESTER'
        ? `${formatRupiah(item.amountIdr)}/semester x ${item.semesterCount} smt (Total ${formatRupiah(item.totalDisbursedIdr)})`
        : `${formatRupiah(item.amountIdr)} (Sekaligus)`

    return {
      id: item.id,
      kategori: CSR_CATEGORIES.STUDENT_SCHOLARSHIP.label,
      judul: item.title,
      wilayah: item.region,
      tahun: item.year,
      penerimaManfaat: item.totalBeneficiaries,
      ringkasanDetail: `${item.maskedStudentName} | ${item.educationLevel} ${item.studyProgram} - ${item.universityName} | ${fundingSummary} | ${item.academicPeriod} (${item.scholarshipStatus})`,
      tanggalPublikasi: item.publishedAt ?? '-',
    }
  }

  buildExtensionFromSubmission(
    submission: CsrSubmissionDto,
    overrides?: Record<string, unknown>,
  ): Omit<StudentScholarshipDetail, 'recordId'> {
    const meta = { ...submission.categoryMetadata, ...(overrides ?? {}) }
    const year = new Date().getFullYear()
    const rawLevel = String(meta.educationLevel || 'S1').toUpperCase()
    const educationLevel = (['D3', 'D4', 'S1', 'S2', 'S3'].includes(rawLevel) ? rawLevel : 'S1') as
      | 'D3'
      | 'D4'
      | 'S1'
      | 'S2'
      | 'S3'
    const rawFunding = String(meta.fundingType || 'PER_SEMESTER').toUpperCase()
    const fundingType = (rawFunding === 'LUMP_SUM' ? 'LUMP_SUM' : 'PER_SEMESTER') as
      | 'LUMP_SUM'
      | 'PER_SEMESTER'
    const semesterCount =
      fundingType === 'LUMP_SUM'
        ? 1
        : Math.max(1, Number(meta.semesterCount ?? submission.requestedQuantity ?? 2) || 1)
    const fallbackAmount =
      submission.requestedAmountIdr >= 100000
        ? fundingType === 'PER_SEMESTER'
          ? Math.max(100000, Math.round(submission.requestedAmountIdr / semesterCount))
          : submission.requestedAmountIdr
        : 3500000

    return this.validatePayload({
      honorific: meta.honorific || 'Sdr./Sdri.',
      studentFullName: meta.studentFullName || submission.applicantName,
      universityName: meta.universityName || submission.organizationName || submission.location,
      studyProgram: meta.studyProgram || 'Program Studi Sarjana',
      educationLevel,
      fundingType,
      amountIdr: meta.amountIdr ?? fallbackAmount,
      semesterCount,
      academicPeriod: meta.academicPeriod || `Tahun Akademik ${year}/${year + 1}`,
      scholarshipStatus: meta.scholarshipStatus || 'AKTIF',
      documentationUrl: meta.documentationUrl ?? null,
    })
  }
}

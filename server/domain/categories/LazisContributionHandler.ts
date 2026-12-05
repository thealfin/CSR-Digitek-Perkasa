import { z } from 'zod'
import type {
  CsrFullRecord,
  CsrPublicAttachmentDto,
  CsrSubmissionDto,
  LazisContributionDetail,
  PublicCatalogFilter,
  PublicLazisContributionItem,
} from '../../../shared/types/csr'
import { CSR_CATEGORIES } from '../../../shared/types/csr'
import { formatRupiah, redactReceiptRef } from '../../../shared/utils/formatters'
import { ValidationError } from '../ports/CsrPorts'
import type {
  CategoryImpactResult,
  CsrCategoryHandler,
  PublicCsvRow,
} from './CsrCategoryHandler'

const lazisContributionPayloadSchema = z.object({
  lazisName: z.string().trim().min(2, 'Nama badan/lembaga LAZIS wajib diisi').max(140),
  programType: z.string().trim().min(2, 'Jenis program/peruntukan wajib diisi').max(120),
  amountIdr: z.coerce.number().int().min(100000, 'Nilai kontribusi minimal Rp 100.000'),
  disbursedAt: z.string().trim().min(4, 'Tanggal penyaluran wajib diisi').max(30),
  receiptReference: z.string().trim().min(4, 'Nomor tanda terima wajib diisi').max(100),
  isVerified: z.boolean().default(true),
})

export class LazisContributionHandler
  implements CsrCategoryHandler<'LAZIS_CONTRIBUTION', PublicLazisContributionItem>
{
  readonly code = 'LAZIS_CONTRIBUTION' as const

  validatePayload(input: unknown): Omit<LazisContributionDetail, 'recordId'> {
    const parsed = lazisContributionPayloadSchema.safeParse(input)
    if (!parsed.success) {
      throw new ValidationError(
        'Data detail kontribusi LAZIS tidak valid.',
        parsed.error.flatten().fieldErrors,
      )
    }
    return parsed.data
  }

  serializePublicView(
    record: CsrFullRecord<'LAZIS_CONTRIBUTION'>,
    publicAttachments: CsrPublicAttachmentDto[],
  ): PublicLazisContributionItem {
    const { detail } = record
    return {
      id: record.id,
      categoryCode: 'LAZIS_CONTRIBUTION',
      title: record.title,
      description: record.description,
      region: record.region,
      year: record.year,
      totalBeneficiaries: record.totalBeneficiaries,
      coverImageUrl: record.coverImageUrl,
      publishedAt: record.publishedAt,
      publicAttachments,
      lazisName: detail.lazisName,
      programType: detail.programType,
      amountIdr: detail.amountIdr,
      disbursedAt: detail.disbursedAt,
      redactedReceiptRef: redactReceiptRef(detail.receiptReference),
      isVerified: detail.isVerified,
    }
  }

  computeImpact(records: CsrFullRecord<'LAZIS_CONTRIBUTION'>[]): CategoryImpactResult {
    const totalIdr = records.reduce((sum, r) => sum + (r.detail.amountIdr || 0), 0)
    const beneficiaries = records.reduce((sum, r) => sum + (r.totalBeneficiaries || 0), 0)
    return {
      metricKey: 'totalLazisContributionIdr',
      value: totalIdr,
      beneficiaries,
    }
  }

  matchesPublicFilter(item: PublicLazisContributionItem, filter: PublicCatalogFilter): boolean {
    if (filter.status && filter.status.trim() !== '') {
      const target = filter.status.trim().toLowerCase()
      const matchesLazis = item.lazisName.toLowerCase().includes(target)
      const matchesProgram = item.programType.toLowerCase().includes(target)
      if (!matchesLazis && !matchesProgram) return false
    }
    if (filter.q && filter.q.trim() !== '') {
      const q = filter.q.trim().toLowerCase()
      const haystack = [
        item.title,
        item.description,
        item.region,
        item.lazisName,
        item.programType,
        item.redactedReceiptRef,
      ]
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(q)) return false
    }
    return true
  }

  toCsvRow(item: PublicLazisContributionItem): PublicCsvRow {
    return {
      id: item.id,
      kategori: CSR_CATEGORIES.LAZIS_CONTRIBUTION.label,
      judul: item.title,
      wilayah: item.region,
      tahun: item.year,
      penerimaManfaat: item.totalBeneficiaries,
      ringkasanDetail: `${item.lazisName} | ${item.programType} | ${formatRupiah(item.amountIdr)} | Ref ${item.redactedReceiptRef}`,
      tanggalPublikasi: item.publishedAt ?? '-',
    }
  }

  buildExtensionFromSubmission(
    submission: CsrSubmissionDto,
    overrides?: Record<string, unknown>,
  ): Omit<LazisContributionDetail, 'recordId'> {
    const meta = { ...submission.categoryMetadata, ...(overrides ?? {}) }
    const today = new Date().toISOString().slice(0, 10)
    const year = new Date().getFullYear()
    return this.validatePayload({
      lazisName: meta.lazisName || submission.organizationName || 'BAZNAS Nasional',
      programType: meta.programType || 'Infak & Sedekah Sosial',
      amountIdr: meta.amountIdr ?? Math.max(100000, submission.requestedAmountIdr || 5000000),
      disbursedAt: meta.disbursedAt || today,
      receiptReference:
        meta.receiptReference || `DIGITEK-${year}-${submission.submissionCode.replace(/[^A-Z0-9]/gi, '')}`,
      isVerified: meta.isVerified !== undefined ? Boolean(meta.isVerified) : true,
    })
  }
}

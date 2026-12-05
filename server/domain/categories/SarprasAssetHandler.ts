import { z } from 'zod'
import type {
  CsrFullRecord,
  CsrPublicAttachmentDto,
  CsrSubmissionDto,
  PublicCatalogFilter,
  PublicSarprasAssetItem,
  SarprasAssetDetail,
} from '../../../shared/types/csr'
import { CSR_CATEGORIES } from '../../../shared/types/csr'
import { ValidationError } from '../ports/CsrPorts'
import type {
  CategoryImpactResult,
  CsrCategoryHandler,
  PublicCsvRow,
} from './CsrCategoryHandler'

const sarprasAssetPayloadSchema = z.object({
  itemName: z.string().trim().min(2, 'Nama aset sarpras wajib diisi').max(160),
  unitCount: z.coerce.number().int().min(1, 'Jumlah unit minimal 1'),
  assetCategory: z.string().trim().min(2, 'Kategori aset wajib diisi').max(100),
  recipientInstitution: z.string().trim().min(2, 'Lembaga penerima wajib diisi').max(160),
  handoverDate: z.string().trim().min(4, 'Tanggal serah terima wajib diisi').max(30),
  conditionStatus: z.enum(['BARU', 'BAIK', 'RENOVASI_SELESAI']).default('BARU'),
  documentationUrl: z.string().trim().max(300).nullable().optional().default(null),
})

export class SarprasAssetHandler
  implements CsrCategoryHandler<'SARPRAS_ASSET', PublicSarprasAssetItem>
{
  readonly code = 'SARPRAS_ASSET' as const

  validatePayload(input: unknown): Omit<SarprasAssetDetail, 'recordId'> {
    const parsed = sarprasAssetPayloadSchema.safeParse(input)
    if (!parsed.success) {
      throw new ValidationError(
        'Data detail aset sarpras tidak valid.',
        parsed.error.flatten().fieldErrors,
      )
    }
    return parsed.data
  }

  serializePublicView(
    record: CsrFullRecord<'SARPRAS_ASSET'>,
    publicAttachments: CsrPublicAttachmentDto[],
  ): PublicSarprasAssetItem {
    const { detail } = record
    return {
      id: record.id,
      categoryCode: 'SARPRAS_ASSET',
      title: record.title,
      description: record.description,
      region: record.region,
      year: record.year,
      totalBeneficiaries: record.totalBeneficiaries,
      coverImageUrl: record.coverImageUrl ?? detail.documentationUrl,
      publishedAt: record.publishedAt,
      publicAttachments,
      itemName: detail.itemName,
      unitCount: detail.unitCount,
      recipientInstitution: detail.recipientInstitution,
      assetCategory: detail.assetCategory,
      handoverDate: detail.handoverDate,
      conditionStatus: detail.conditionStatus,
      documentationUrl: detail.documentationUrl ?? record.coverImageUrl,
    }
  }

  computeImpact(records: CsrFullRecord<'SARPRAS_ASSET'>[]): CategoryImpactResult {
    const units = records.reduce((sum, r) => sum + (r.detail.unitCount || 0), 0)
    const beneficiaries = records.reduce((sum, r) => sum + (r.totalBeneficiaries || 0), 0)
    return {
      metricKey: 'totalSarprasUnits',
      value: units,
      beneficiaries,
    }
  }

  matchesPublicFilter(item: PublicSarprasAssetItem, filter: PublicCatalogFilter): boolean {
    if (filter.status && filter.status.trim() !== '') {
      const target = filter.status.trim().toLowerCase()
      const matchesCat = item.assetCategory.toLowerCase().includes(target)
      const matchesCond = item.conditionStatus.toLowerCase() === target
      if (!matchesCat && !matchesCond) return false
    }
    if (filter.q && filter.q.trim() !== '') {
      const q = filter.q.trim().toLowerCase()
      const haystack = [
        item.title,
        item.description,
        item.region,
        item.itemName,
        item.assetCategory,
        item.recipientInstitution,
      ]
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(q)) return false
    }
    return true
  }

  toCsvRow(item: PublicSarprasAssetItem): PublicCsvRow {
    return {
      id: item.id,
      kategori: CSR_CATEGORIES.SARPRAS_ASSET.label,
      judul: item.title,
      wilayah: item.region,
      tahun: item.year,
      penerimaManfaat: item.totalBeneficiaries,
      ringkasanDetail: `${item.itemName} (${item.unitCount} unit) | ${item.assetCategory} | ${item.recipientInstitution} | Serah terima ${item.handoverDate}`,
      tanggalPublikasi: item.publishedAt ?? '-',
    }
  }

  buildExtensionFromSubmission(
    submission: CsrSubmissionDto,
    overrides?: Record<string, unknown>,
  ): Omit<SarprasAssetDetail, 'recordId'> {
    const meta = { ...submission.categoryMetadata, ...(overrides ?? {}) }
    const today = new Date().toISOString().slice(0, 10)
    return this.validatePayload({
      itemName: meta.itemName || submission.title,
      unitCount: meta.unitCount ?? Math.max(1, submission.requestedQuantity || 1),
      assetCategory: meta.assetCategory || 'Perangkat & Sarana Belajar',
      recipientInstitution: meta.recipientInstitution || submission.organizationName || submission.location,
      handoverDate: meta.handoverDate || today,
      conditionStatus: meta.conditionStatus || 'BARU',
      documentationUrl: meta.documentationUrl ?? '/images/sarpras-lab-komputer.png',
    })
  }
}

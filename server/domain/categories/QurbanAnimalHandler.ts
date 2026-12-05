import { z } from 'zod'
import type {
  CsrFullRecord,
  CsrPublicAttachmentDto,
  CsrSubmissionDto,
  PublicCatalogFilter,
  PublicQurbanAnimalItem,
  QurbanAnimalDetail,
} from '../../../shared/types/csr'
import { CSR_CATEGORIES } from '../../../shared/types/csr'
import { ValidationError } from '../ports/CsrPorts'
import type {
  CategoryImpactResult,
  CsrCategoryHandler,
  PublicCsvRow,
} from './CsrCategoryHandler'

const qurbanAnimalPayloadSchema = z.object({
  hijriYear: z.string().trim().min(4, 'Tahun Hijriah wajib diisi (contoh: 1447 H)').max(20),
  animalType: z.enum(['SAPI', 'KAMBING', 'DOMBA']),
  animalCount: z.coerce.number().int().min(1, 'Jumlah hewan minimal 1 ekor'),
  weightClass: z.string().trim().min(2, 'Estimasi bobot/kelas hewan wajib diisi').max(120),
  distributionLocation: z.string().trim().min(2, 'Lokasi penyembelihan & distribusi wajib diisi').max(200),
  estimatedPackages: z.coerce.number().int().min(1, 'Estimasi paket daging minimal 1'),
  documentationUrl: z.string().trim().max(300).nullable().optional().default(null),
})

export class QurbanAnimalHandler
  implements CsrCategoryHandler<'QURBAN_ANIMAL', PublicQurbanAnimalItem>
{
  readonly code = 'QURBAN_ANIMAL' as const

  validatePayload(input: unknown): Omit<QurbanAnimalDetail, 'recordId'> {
    const parsed = qurbanAnimalPayloadSchema.safeParse(input)
    if (!parsed.success) {
      throw new ValidationError(
        'Data detail hewan qurban tidak valid.',
        parsed.error.flatten().fieldErrors,
      )
    }
    return parsed.data
  }

  serializePublicView(
    record: CsrFullRecord<'QURBAN_ANIMAL'>,
    publicAttachments: CsrPublicAttachmentDto[],
  ): PublicQurbanAnimalItem {
    const { detail } = record
    return {
      id: record.id,
      categoryCode: 'QURBAN_ANIMAL',
      title: record.title,
      description: record.description,
      region: record.region,
      year: record.year,
      totalBeneficiaries: record.totalBeneficiaries,
      coverImageUrl: record.coverImageUrl ?? detail.documentationUrl,
      publishedAt: record.publishedAt,
      publicAttachments,
      hijriYear: detail.hijriYear,
      animalType: detail.animalType,
      animalCount: detail.animalCount,
      weightClass: detail.weightClass,
      distributionLocation: detail.distributionLocation,
      estimatedPackages: detail.estimatedPackages,
      documentationUrl: detail.documentationUrl ?? record.coverImageUrl,
    }
  }

  computeImpact(records: CsrFullRecord<'QURBAN_ANIMAL'>[]): CategoryImpactResult {
    const animals = records.reduce((sum, r) => sum + (r.detail.animalCount || 0), 0)
    const beneficiaries = records.reduce((sum, r) => sum + (r.totalBeneficiaries || 0), 0)
    return {
      metricKey: 'totalQurbanAnimals',
      value: animals,
      beneficiaries,
    }
  }

  matchesPublicFilter(item: PublicQurbanAnimalItem, filter: PublicCatalogFilter): boolean {
    if (filter.status && filter.status.trim() !== '') {
      const target = filter.status.trim().toUpperCase()
      if (item.animalType !== target) return false
    }
    if (filter.q && filter.q.trim() !== '') {
      const q = filter.q.trim().toLowerCase()
      const haystack = [
        item.title,
        item.description,
        item.region,
        item.hijriYear,
        item.animalType,
        item.weightClass,
        item.distributionLocation,
      ]
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(q)) return false
    }
    return true
  }

  toCsvRow(item: PublicQurbanAnimalItem): PublicCsvRow {
    return {
      id: item.id,
      kategori: CSR_CATEGORIES.QURBAN_ANIMAL.label,
      judul: item.title,
      wilayah: item.region,
      tahun: item.year,
      penerimaManfaat: item.totalBeneficiaries,
      ringkasanDetail: `${item.animalCount} ekor ${item.animalType} (${item.weightClass}) | ${item.hijriYear} | ${item.distributionLocation} | ~${item.estimatedPackages} paket`,
      tanggalPublikasi: item.publishedAt ?? '-',
    }
  }

  buildExtensionFromSubmission(
    submission: CsrSubmissionDto,
    overrides?: Record<string, unknown>,
  ): Omit<QurbanAnimalDetail, 'recordId'> {
    const meta = { ...submission.categoryMetadata, ...(overrides ?? {}) }
    return this.validatePayload({
      hijriYear: meta.hijriYear || '1447 H',
      animalType: meta.animalType || 'SAPI',
      animalCount: meta.animalCount ?? Math.max(1, submission.requestedQuantity || 1),
      weightClass: meta.weightClass || 'Kelas Standar CSR Terverifikasi',
      distributionLocation: meta.distributionLocation || `${submission.organizationName}, ${submission.location}`,
      estimatedPackages: meta.estimatedPackages ?? Math.max(40, submission.targetBeneficiaries || 100),
      documentationUrl: meta.documentationUrl ?? '/images/qurban-distribusi.png',
    })
  }
}

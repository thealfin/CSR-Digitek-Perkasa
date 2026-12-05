import { z } from 'zod'
import type {
  CsrFullRecord,
  CsrPublicAttachmentDto,
  CsrSubmissionDto,
  MealScheduleDetail,
  PublicCatalogFilter,
  PublicMealScheduleItem,
} from '../../../shared/types/csr'
import { CSR_CATEGORIES } from '../../../shared/types/csr'
import { ValidationError } from '../ports/CsrPorts'
import type {
  CategoryImpactResult,
  CsrCategoryHandler,
  PublicCsvRow,
} from './CsrCategoryHandler'

const mealSchedulePayloadSchema = z.object({
  batchName: z.string().trim().min(2, 'Nama batch/kegiatan wajib diisi').max(140),
  scheduledDate: z.string().trim().min(4, 'Tanggal pelaksanaan wajib diisi').max(30),
  scheduledTime: z.string().trim().min(3, 'Jam pelaksanaan wajib diisi').max(60),
  distributionPoint: z.string().trim().min(2, 'Titik lokasi pembagian wajib diisi').max(200),
  targetAudience: z.string().trim().min(2, 'Target sasaran wajib diisi').max(160),
  plannedPortions: z.coerce.number().int().min(1, 'Rencana porsi minimal 1'),
  realizedPortions: z.coerce.number().int().min(0, 'Realisasi porsi minimal 0').default(0),
  scheduleStatus: z.enum(['AKAN_DATANG', 'BERLANGSUNG', 'SELESAI']).default('AKAN_DATANG'),
  documentationUrl: z.string().trim().max(300).nullable().optional().default(null),
})

export class MealScheduleHandler
  implements CsrCategoryHandler<'MEAL_SCHEDULE', PublicMealScheduleItem>
{
  readonly code = 'MEAL_SCHEDULE' as const

  validatePayload(input: unknown): Omit<MealScheduleDetail, 'recordId'> {
    const parsed = mealSchedulePayloadSchema.safeParse(input)
    if (!parsed.success) {
      throw new ValidationError(
        'Data detail jadwal pembagian nasi kotak tidak valid.',
        parsed.error.flatten().fieldErrors,
      )
    }
    return parsed.data
  }

  serializePublicView(
    record: CsrFullRecord<'MEAL_SCHEDULE'>,
    publicAttachments: CsrPublicAttachmentDto[],
  ): PublicMealScheduleItem {
    const { detail } = record
    return {
      id: record.id,
      categoryCode: 'MEAL_SCHEDULE',
      title: record.title,
      description: record.description,
      region: record.region,
      year: record.year,
      totalBeneficiaries: record.totalBeneficiaries,
      coverImageUrl: record.coverImageUrl ?? detail.documentationUrl,
      publishedAt: record.publishedAt,
      publicAttachments,
      batchName: detail.batchName,
      scheduledDate: detail.scheduledDate,
      scheduledTime: detail.scheduledTime,
      scheduleStatus: detail.scheduleStatus,
      distributionPoint: detail.distributionPoint,
      targetAudience: detail.targetAudience,
      plannedPortions: detail.plannedPortions,
      realizedPortions: detail.realizedPortions,
      documentationUrl: detail.documentationUrl ?? record.coverImageUrl,
    }
  }

  computeImpact(records: CsrFullRecord<'MEAL_SCHEDULE'>[]): CategoryImpactResult {
    const portions = records.reduce((sum, r) => sum + (r.detail.realizedPortions || 0), 0)
    const beneficiaries = records.reduce((sum, r) => sum + (r.totalBeneficiaries || 0), 0)
    return {
      metricKey: 'totalMealPortions',
      value: portions,
      beneficiaries,
    }
  }

  matchesPublicFilter(item: PublicMealScheduleItem, filter: PublicCatalogFilter): boolean {
    if (filter.status && filter.status.trim() !== '') {
      const target = filter.status.trim().toUpperCase()
      if (item.scheduleStatus !== target) return false
    }
    if (filter.q && filter.q.trim() !== '') {
      const q = filter.q.trim().toLowerCase()
      const haystack = [
        item.title,
        item.description,
        item.region,
        item.batchName,
        item.distributionPoint,
        item.targetAudience,
        item.scheduledDate,
      ]
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(q)) return false
    }
    return true
  }

  toCsvRow(item: PublicMealScheduleItem): PublicCsvRow {
    return {
      id: item.id,
      kategori: CSR_CATEGORIES.MEAL_SCHEDULE.label,
      judul: item.title,
      wilayah: item.region,
      tahun: item.year,
      penerimaManfaat: item.totalBeneficiaries,
      ringkasanDetail: `${item.batchName} | ${item.scheduledDate} ${item.scheduledTime} | ${item.distributionPoint} | Realisasi ${item.realizedPortions}/${item.plannedPortions} porsi (${item.scheduleStatus})`,
      tanggalPublikasi: item.publishedAt ?? '-',
    }
  }

  buildExtensionFromSubmission(
    submission: CsrSubmissionDto,
    overrides?: Record<string, unknown>,
  ): Omit<MealScheduleDetail, 'recordId'> {
    const meta = { ...submission.categoryMetadata, ...(overrides ?? {}) }
    const today = new Date().toISOString().slice(0, 10)
    const planned = Number(meta.plannedPortions ?? Math.max(50, submission.requestedQuantity || submission.targetBeneficiaries || 100))
    return this.validatePayload({
      batchName: meta.batchName || submission.title,
      scheduledDate: meta.scheduledDate || today,
      scheduledTime: meta.scheduledTime || '11:30 - 13:30 WIB',
      distributionPoint: meta.distributionPoint || submission.location,
      targetAudience: meta.targetAudience || `Warga & jamaah sekitar ${submission.organizationName}`,
      plannedPortions: planned,
      realizedPortions: meta.realizedPortions ?? planned,
      scheduleStatus: meta.scheduleStatus || 'SELESAI',
      documentationUrl: meta.documentationUrl ?? '/images/nasi-kotak-jumat.png',
    })
  }
}

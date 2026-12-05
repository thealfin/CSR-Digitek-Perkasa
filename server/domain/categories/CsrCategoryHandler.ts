import type {
  CsrCategoryCode,
  CsrCategoryDetailMap,
  CsrFullRecord,
  CsrPublicAttachmentDto,
  CsrSubmissionDto,
  PublicCatalogFilter,
  PublicCsrItem,
  PublicImpactMetrics,
} from '../../../shared/types/csr'

export type CategoryMetricKey = Exclude<
  keyof PublicImpactMetrics,
  'totalPrograms' | 'totalBeneficiaries' | 'lastUpdatedAt'
>

export interface CategoryImpactResult {
  metricKey: CategoryMetricKey
  value: number
  beneficiaries: number
}

export interface PublicCsvRow {
  id: string
  kategori: string
  judul: string
  wilayah: string
  tahun: number
  penerimaManfaat: number
  ringkasanDetail: string
  tanggalPublikasi: string
}

/**
 * Open-Closed Principle (OCP) Strategy Interface — PRD Section 7.2.2
 *
 * Adding a 6th CSR category (e.g. Scholarship) only requires implementing
 * this interface and registering it in CsrCategoryRegistry.
 */
export interface CsrCategoryHandler<
  C extends CsrCategoryCode = CsrCategoryCode,
  TPublicItem extends PublicCsrItem = PublicCsrItem,
> {
  readonly code: C

  /** Validate category-specific detail payload using Zod */
  validatePayload(input: unknown): Omit<CsrCategoryDetailMap[C], 'recordId'>

  /** Serialize an internal record into a strictly sanitized UU PDP public DTO */
  serializePublicView(
    record: CsrFullRecord<C>,
    publicAttachments: CsrPublicAttachmentDto[],
  ): TPublicItem

  /** Compute this category's live impact counter contribution */
  computeImpact(records: CsrFullRecord<C>[]): CategoryImpactResult

  /** Evaluate category-specific public filters without switch/if-else in services */
  matchesPublicFilter(item: TPublicItem, filter: PublicCatalogFilter): boolean

  /** Format a sanitized public item for UTF-8 CSV transparency export */
  toCsvRow(item: TPublicItem): PublicCsvRow

  /** Build validated category detail extension from an APPROVED submission (1-click convert) */
  buildExtensionFromSubmission(
    submission: CsrSubmissionDto,
    overrides?: Record<string, unknown>,
  ): Omit<CsrCategoryDetailMap[C], 'recordId'>
}

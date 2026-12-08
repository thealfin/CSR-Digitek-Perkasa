import type {
  CsrCategoryCode,
  CsrFullRecord,
  CsrMediaAttachmentDto,
  CsrPublicAttachmentDto,
  PublicCatalogFilter,
  PublicCatalogResult,
  PublicCsrItem,
  PublicImpactMetrics,
} from '../../../shared/types/csr'
import type { CsrCategoryRegistry } from '../categories/CsrCategoryRegistry'
import { NotFoundError, type FileStoragePort, type PublicCsrReaderPort } from '../ports/CsrPorts'

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '')
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

/**
 * Single Responsibility Principle (SRP):
 * Handles sanitized public read queries, live impact metrics, and zero-PII CSV export.
 */
export class PublicCsrCatalogService {
  constructor(
    private readonly reader: PublicCsrReaderPort,
    private readonly registry: CsrCategoryRegistry,
    private readonly storage: FileStoragePort,
  ) {}

  private mapPublicAttachments(attachments: CsrMediaAttachmentDto[] | undefined): CsrPublicAttachmentDto[] {
    if (!attachments || attachments.length === 0) return []
    return attachments
      .filter((att) => att.visibility === 'PUBLIC')
      .map((att) => ({
        id: att.id,
        kind: att.kind,
        originalFilename: att.originalFilename,
        mimeType: att.mimeType,
        sizeBytes: att.sizeBytes,
        publicUrl: att.publicUrl ?? this.storage.getPublicUrl(att.fileKey),
        createdAt: att.createdAt,
      }))
  }

  serializeRecord(record: CsrFullRecord): PublicCsrItem {
    const handler = this.registry.get(record.categoryCode)
    const publicAttachments = this.mapPublicAttachments(record.attachments)
    return handler.serializePublicView(record, publicAttachments)
  }

  async getImpactMetrics(): Promise<PublicImpactMetrics> {
    const publishedRecords = await this.reader.listAllPublishedRecordsForMetrics()
    const grouped = new Map<CsrCategoryCode, CsrFullRecord[]>()

    for (const record of publishedRecords) {
      const bucket = grouped.get(record.categoryCode)
      if (bucket) {
        bucket.push(record)
      } else {
        grouped.set(record.categoryCode, [record])
      }
    }

    const metrics: PublicImpactMetrics = {
      totalSubsidizedTeachers: 0,
      totalScholarshipRecipients: 0,
      totalSarprasUnits: 0,
      totalMealPortions: 0,
      totalQurbanAnimals: 0,
      totalLazisContributionIdr: 0,
      totalPrograms: publishedRecords.length,
      totalBeneficiaries: 0,
      lastUpdatedAt: new Date().toISOString(),
    }

    for (const handler of this.registry.getAll()) {
      const recordsForCategory = grouped.get(handler.code) ?? []
      const impact = handler.computeImpact(recordsForCategory)
      metrics[impact.metricKey] = impact.value
      metrics.totalBeneficiaries += impact.beneficiaries
    }

    return metrics
  }

  async getPublicCatalog(filter: PublicCatalogFilter = {}): Promise<PublicCatalogResult> {
    const page = Math.max(1, Number(filter.page) || 1)
    const pageSize = Math.min(100, Math.max(1, Number(filter.pageSize) || 24))

    const [rawRecords, facets] = await Promise.all([
      this.reader.listPublishedRecords({
        category: filter.category,
        year: filter.year,
        region: filter.region,
      }),
      this.reader.getPublicCatalogFacets(),
    ])

    const filteredItems: PublicCsrItem[] = []
    for (const record of rawRecords) {
      const handler = this.registry.get(record.categoryCode)
      const publicItem = handler.serializePublicView(
        record,
        this.mapPublicAttachments(record.attachments),
      )
      if (handler.matchesPublicFilter(publicItem, filter)) {
        filteredItems.push(publicItem)
      }
    }

    const total = filteredItems.length
    const startIndex = (page - 1) * pageSize
    const items = filteredItems.slice(startIndex, startIndex + pageSize)

    return {
      items,
      total,
      page,
      pageSize,
      availableYears: facets.years,
      availableRegions: facets.regions,
    }
  }

  async getPublicRecordDetail(id: string): Promise<PublicCsrItem> {
    const record = await this.reader.getPublishedRecordById(id)
    if (!record) {
      throw new NotFoundError('Data penyaluran CSR publik tidak ditemukan.')
    }
    return this.serializeRecord(record)
  }

  /**
   * Generates a UTF-8 CSV transparency summary strictly from sanitized public DTOs (zero PII).
   */
  async exportPublicCsv(filter: PublicCatalogFilter = {}): Promise<string> {
    const { items } = await this.getPublicCatalog({ ...filter, page: 1, pageSize: 1000 })
    const headers = [
      'ID',
      'Kategori',
      'Judul Program',
      'Wilayah',
      'Tahun',
      'Estimasi Penerima Manfaat',
      'Ringkasan Detail Penyaluran',
      'Tanggal Publikasi',
    ]

    const lines = [headers.map(escapeCsvCell).join(',')]
    for (const item of items) {
      const handler = this.registry.get(item.categoryCode)
      const row = handler.toCsvRow(item)
      lines.push(
        [
          row.id,
          row.kategori,
          row.judul,
          row.wilayah,
          row.tahun,
          row.penerimaManfaat,
          row.ringkasanDetail,
          row.tanggalPublikasi,
        ]
          .map(escapeCsvCell)
          .join(','),
      )
    }

    // UTF-8 BOM for clean display in Microsoft Excel & LibreOffice
    return `\uFEFF${lines.join('\r\n')}`
  }
}

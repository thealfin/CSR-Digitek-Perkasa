import { ref } from 'vue'
import { defineStore } from 'pinia'
import type {
  CsrCategoryCode,
  PublicCatalogFilter,
  PublicCatalogResult,
  PublicCsrItem,
  PublicImpactMetrics,
} from '#shared/types/csr'

export interface PublicSummaryResponse {
  metrics: PublicImpactMetrics
  filters: {
    years: number[]
    regions: string[]
  }
}

export interface PublicFilterState {
  year: number | ''
  region: string
  status: string
  q: string
}

function getScopedFetch() {
  if (import.meta.server) {
    try {
      return useRequestFetch()
    } catch {
      return $fetch
    }
  }
  return $fetch
}

export const usePublicCsrStore = defineStore('publicCsr', () => {
  const metrics = ref<PublicImpactMetrics | null>(null)
  const items = ref<PublicCsrItem[]>([])
  const total = ref(0)
  const page = ref(1)
  const pageSize = ref(24)
  const availableYears = ref<number[]>([])
  const availableRegions = ref<string[]>([])
  const activeCategory = ref<CsrCategoryCode>('TEACHER_SUBSIDY')
  const filters = ref<PublicFilterState>({
    year: '',
    region: '',
    status: '',
    q: '',
  })
  const loading = ref(false)
  const summaryLoading = ref(false)
  const error = ref<string | null>(null)

  function buildQueryParams(override?: Partial<PublicCatalogFilter>): Record<string, string | number> {
    const query: Record<string, string | number> = {}
    const category = override?.category ?? activeCategory.value
    const year = override?.year !== undefined ? override.year : filters.value.year
    const region = override?.region !== undefined ? override.region : filters.value.region
    const status = override?.status !== undefined ? override.status : filters.value.status
    const q = override?.q !== undefined ? override.q : filters.value.q

    if (category) query.category = category
    if (year !== '' && year !== undefined && Number(year) > 0) query.year = Number(year)
    if (region && region.trim() !== '') query.region = region.trim()
    if (status && status.trim() !== '') query.status = status.trim()
    if (q && q.trim() !== '') query.q = q.trim()
    if (override?.page) query.page = override.page
    if (override?.pageSize) query.pageSize = override.pageSize

    return query
  }

  async function fetchSummary(): Promise<PublicSummaryResponse | null> {
    summaryLoading.value = true
    error.value = null
    try {
      const fetcher = getScopedFetch()
      const data = await fetcher<PublicSummaryResponse>('/api/public/summary', {
        method: 'GET',
      })
      metrics.value = data.metrics
      if (data.filters?.years?.length) {
        availableYears.value = data.filters.years
      }
      if (data.filters?.regions?.length) {
        availableRegions.value = data.filters.regions
      }
      return data
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Gagal memuat ringkasan dampak CSR.'
      return null
    } finally {
      summaryLoading.value = false
    }
  }

  async function fetchCatalog(override?: Partial<PublicCatalogFilter>): Promise<PublicCatalogResult | null> {
    loading.value = true
    error.value = null
    try {
      const fetcher = getScopedFetch()
      const query = buildQueryParams(override)
      const data = await fetcher<PublicCatalogResult>('/api/public/catalog', {
        method: 'GET',
        query,
      })
      items.value = data.items
      total.value = data.total
      page.value = data.page
      pageSize.value = data.pageSize
      if (data.availableYears?.length) {
        availableYears.value = data.availableYears
      }
      if (data.availableRegions?.length) {
        availableRegions.value = data.availableRegions
      }
      return data
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Gagal memuat data penyaluran CSR.'
      items.value = []
      total.value = 0
      return null
    } finally {
      loading.value = false
    }
  }

  async function setCategory(category: CsrCategoryCode): Promise<void> {
    if (activeCategory.value === category && items.value.length > 0 && !error.value) {
      return
    }
    activeCategory.value = category
    filters.value.status = ''
    await fetchCatalog({ category, status: '', page: 1 })
  }

  async function resetFilters(): Promise<void> {
    filters.value = {
      year: '',
      region: '',
      status: '',
      q: '',
    }
    await fetchCatalog({ page: 1 })
  }

  function buildExportUrl(includeAllCategories = false): string {
    const params = new URLSearchParams()
    if (!includeAllCategories && activeCategory.value) {
      params.set('category', activeCategory.value)
    }
    if (filters.value.year !== '' && Number(filters.value.year) > 0) {
      params.set('year', String(filters.value.year))
    }
    if (filters.value.region.trim()) {
      params.set('region', filters.value.region.trim())
    }
    if (filters.value.status.trim()) {
      params.set('status', filters.value.status.trim())
    }
    if (filters.value.q.trim()) {
      params.set('q', filters.value.q.trim())
    }
    const qs = params.toString()
    return qs ? `/api/public/export-summary?${qs}` : '/api/public/export-summary'
  }

  return {
    metrics,
    items,
    total,
    page,
    pageSize,
    availableYears,
    availableRegions,
    activeCategory,
    filters,
    loading,
    summaryLoading,
    error,
    fetchSummary,
    fetchCatalog,
    setCategory,
    resetFilters,
    buildExportUrl,
  }
})

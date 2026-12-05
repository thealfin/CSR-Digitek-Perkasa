import { CSR_CATEGORY_CODES, type CsrCategoryCode, type PublicCatalogFilter } from '../../../shared/types/csr'
import { ValidationError } from '../../domain/ports/CsrPorts'
import { getContainer, toHttpError } from '../../utils/container'

function firstQueryString(value: unknown): string | undefined {
  if (Array.isArray(value)) {
    return typeof value[0] === 'string' ? value[0].trim() : undefined
  }
  return typeof value === 'string' ? value.trim() : undefined
}

export default defineEventHandler(async (event) => {
  try {
    const query = getQuery(event)
    const rawCategory = firstQueryString(query.category)
    const rawYear = firstQueryString(query.year)
    const rawRegion = firstQueryString(query.region)
    const rawStatus = firstQueryString(query.status)
    const rawQ = firstQueryString(query.q)
    const rawPage = firstQueryString(query.page)
    const rawPageSize = firstQueryString(query.pageSize)

    const filter: PublicCatalogFilter = {}

    if (rawCategory && rawCategory.toUpperCase() !== 'ALL') {
      const upper = rawCategory.toUpperCase() as CsrCategoryCode
      if (!CSR_CATEGORY_CODES.includes(upper)) {
        throw new ValidationError(`Kategori CSR tidak valid: ${rawCategory}`)
      }
      filter.category = upper
    }

    if (rawYear && rawYear.toUpperCase() !== 'ALL') {
      const parsedYear = Number(rawYear)
      if (!Number.isInteger(parsedYear) || parsedYear < 2000 || parsedYear > 2100) {
        throw new ValidationError(`Parameter tahun tidak valid: ${rawYear}`)
      }
      filter.year = parsedYear
    }

    if (rawRegion && rawRegion.toUpperCase() !== 'ALL') {
      filter.region = rawRegion
    }

    if (rawStatus && rawStatus.toUpperCase() !== 'ALL') {
      filter.status = rawStatus
    }

    if (rawQ) {
      filter.q = rawQ
    }

    if (rawPage) {
      const parsedPage = Number(rawPage)
      if (Number.isInteger(parsedPage) && parsedPage >= 1) {
        filter.page = parsedPage
      }
    }

    if (rawPageSize) {
      const parsedPageSize = Number(rawPageSize)
      if (Number.isInteger(parsedPageSize) && parsedPageSize >= 1) {
        filter.pageSize = parsedPageSize
      }
    }

    const { publicCatalogService } = await getContainer()
    return await publicCatalogService.getPublicCatalog(filter)
  } catch (err) {
    try {
      toHttpError(err)
    } catch (mapped: unknown) {
      const httpErr = mapped as { statusCode?: number; statusMessage?: string; message?: string; data?: unknown }
      if (httpErr?.statusCode) {
        throw createError({
          statusCode: httpErr.statusCode,
          statusMessage: httpErr.statusMessage || httpErr.message || 'Error',
          message: httpErr.message || httpErr.statusMessage || 'Error',
          data: httpErr.data,
        })
      }
      throw mapped
    }
  }
})

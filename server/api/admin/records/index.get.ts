import {
  CSR_CATEGORY_CODES,
  type CsrCategoryCode,
  type RecordPublishStatus,
} from '../../../../shared/types/csr'
import { getContainer, toHttpError } from '../../../utils/container'

const VALID_RECORD_STATUSES: readonly RecordPublishStatus[] = ['DRAFT', 'PUBLISHED', 'ARCHIVED']

function firstQueryString(value: unknown): string | undefined {
  if (Array.isArray(value)) {
    return typeof value[0] === 'string' ? value[0].trim() : undefined
  }
  return typeof value === 'string' ? value.trim() : undefined
}

export default defineEventHandler(async (event) => {
  try {
    const { authService, adminService } = await getContainer()
    const admin = await authService.requireAdmin(event)

    const query = getQuery(event)
    const rawCategory = firstQueryString(query.category)?.toUpperCase()
    const rawStatus = firstQueryString(query.status)?.toUpperCase()
    const rawYear = firstQueryString(query.year)
    const rawQ = firstQueryString(query.q)

    const filter: {
      category?: CsrCategoryCode
      status?: RecordPublishStatus
      year?: number
      q?: string
    } = {}

    if (
      rawCategory &&
      rawCategory !== 'ALL' &&
      CSR_CATEGORY_CODES.includes(rawCategory as CsrCategoryCode)
    ) {
      filter.category = rawCategory as CsrCategoryCode
    }
    if (
      rawStatus &&
      rawStatus !== 'ALL' &&
      VALID_RECORD_STATUSES.includes(rawStatus as RecordPublishStatus)
    ) {
      filter.status = rawStatus as RecordPublishStatus
    }
    if (rawYear && rawYear.toUpperCase() !== 'ALL') {
      const parsedYear = Number(rawYear)
      if (Number.isInteger(parsedYear)) {
        filter.year = parsedYear
      }
    }
    if (rawQ) {
      filter.q = rawQ
    }

    const records = await adminService.listRecords(admin, filter)
    return { records }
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

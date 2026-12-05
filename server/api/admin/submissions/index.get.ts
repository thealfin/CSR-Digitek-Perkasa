import {
  CSR_CATEGORY_CODES,
  type CsrCategoryCode,
  type SubmissionStatus,
} from '../../../../shared/types/csr'
import { getContainer, toHttpError } from '../../../utils/container'

const VALID_STATUSES: readonly SubmissionStatus[] = [
  'DRAFT',
  'SUBMITTED',
  'UNDER_REVIEW',
  'REVISION_REQUESTED',
  'APPROVED',
  'FUNDS_RELEASED',
  'PROOF_SUBMITTED',
  'DISBURSED',
  'REJECTED',
]

function firstQueryString(value: unknown): string | undefined {
  if (Array.isArray(value)) {
    return typeof value[0] === 'string' ? value[0].trim() : undefined
  }
  return typeof value === 'string' ? value.trim() : undefined
}

export default defineEventHandler(async (event) => {
  try {
    const { authService, submissionWorkflowService } = await getContainer()
    const admin = await authService.requireAdmin(event)

    const query = getQuery(event)
    const rawStatus = firstQueryString(query.status)?.toUpperCase()
    const rawCategory = firstQueryString(query.category)?.toUpperCase()
    const rawQ = firstQueryString(query.q)

    const filter: { status?: SubmissionStatus; category?: CsrCategoryCode; q?: string } = {}

    if (rawStatus && rawStatus !== 'ALL' && VALID_STATUSES.includes(rawStatus as SubmissionStatus)) {
      filter.status = rawStatus as SubmissionStatus
    }
    if (
      rawCategory &&
      rawCategory !== 'ALL' &&
      CSR_CATEGORY_CODES.includes(rawCategory as CsrCategoryCode)
    ) {
      filter.category = rawCategory as CsrCategoryCode
    }
    if (rawQ) {
      filter.q = rawQ
    }

    const submissions = await submissionWorkflowService.listAllSubmissionsForAdmin(admin, filter)
    return { submissions }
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

import {
  CSR_CATEGORY_CODES,
  type CsrCategoryCode,
  type SubmissionStatus,
} from '../../../shared/types/csr'
import { getContainer, toHttpError } from '../../utils/container'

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
    const user = await authService.requireSession(event)

    const query = getQuery(event)
    const rawStatus = firstQueryString(query.status)?.toUpperCase() as SubmissionStatus | undefined
    const rawCategory = firstQueryString(query.category)?.toUpperCase() as CsrCategoryCode | undefined

    const filter: { status?: SubmissionStatus; category?: CsrCategoryCode } = {}
    if (rawStatus && VALID_STATUSES.includes(rawStatus)) {
      filter.status = rawStatus
    }
    if (rawCategory && CSR_CATEGORY_CODES.includes(rawCategory)) {
      filter.category = rawCategory
    }

    const submissions = await submissionWorkflowService.getApplicantSubmissions(user, filter)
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

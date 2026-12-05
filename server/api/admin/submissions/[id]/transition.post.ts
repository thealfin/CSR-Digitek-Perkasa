import type { SubmissionStatus } from '../../../../../shared/types/csr'
import { ValidationError } from '../../../../domain/ports/CsrPorts'
import { getContainer, toHttpError } from '../../../../utils/container'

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

export default defineEventHandler(async (event) => {
  try {
    const { authService, submissionWorkflowService } = await getContainer()
    const admin = await authService.requireAdmin(event)

    const id = getRouterParam(event, 'id')
    if (!id) {
      throw new ValidationError('ID pengajuan tidak ditemukan.')
    }

    const body = await readBody<{ toStatus?: string; note?: string | null } | null>(event)
    const toStatus =
      typeof body?.toStatus === 'string'
        ? (body.toStatus.trim().toUpperCase() as SubmissionStatus)
        : null

    if (!toStatus || !VALID_STATUSES.includes(toStatus)) {
      throw new ValidationError('Status tujuan pengajuan tidak valid.')
    }

    const submission = await submissionWorkflowService.transitionStatus(
      admin,
      id,
      toStatus,
      body?.note ?? null,
    )

    return { submission }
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

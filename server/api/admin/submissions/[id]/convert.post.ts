import { ValidationError } from '../../../../domain/ports/CsrPorts'
import type { ConvertApprovedOverrides } from '../../../../domain/services/SubmissionWorkflowService'
import { getContainer, toHttpError } from '../../../../utils/container'

export default defineEventHandler(async (event) => {
  try {
    const { authService, submissionWorkflowService } = await getContainer()
    const admin = await authService.requireAdmin(event)

    const id = getRouterParam(event, 'id')
    if (!id) {
      throw new ValidationError('ID pengajuan tidak ditemukan.')
    }

    let overrides: ConvertApprovedOverrides | undefined
    try {
      const body = await readBody<
        ({ overrides?: ConvertApprovedOverrides } & ConvertApprovedOverrides) | null
      >(event)
      if (body && typeof body === 'object') {
        overrides = body.overrides ?? body
      }
    } catch {
      // Optional body
    }

    const { submission, record } = await submissionWorkflowService.convertApprovedToPublicRecord(
      id,
      admin,
      overrides,
    )

    return { submission, record }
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

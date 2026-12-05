import { ValidationError } from '../../../domain/ports/CsrPorts'
import { getContainer, toHttpError } from '../../../utils/container'

export default defineEventHandler(async (event) => {
  try {
    const { authService, submissionWorkflowService } = await getContainer()
    const admin = await authService.requireAdmin(event)

    const id = getRouterParam(event, 'id')
    if (!id) {
      throw new ValidationError('ID pengajuan tidak ditemukan.')
    }

    const submission = await submissionWorkflowService.getSubmissionForUser(admin, id)
    return { submission }
  } catch (err) {
    try {
      toHttpError(err)
    } catch (mapped: unknown) {
      const httpErr = mapped as {
        statusCode?: number
        statusMessage?: string
        message?: string
        data?: unknown
      }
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

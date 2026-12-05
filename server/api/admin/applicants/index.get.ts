import { getContainer, toHttpError } from '../../../utils/container'

export default defineEventHandler(async (event) => {
  try {
    const { authService, adminService } = await getContainer()
    const admin = await authService.requireAdmin(event)

    const applicants = await adminService.listApplicants(admin)
    return { applicants }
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

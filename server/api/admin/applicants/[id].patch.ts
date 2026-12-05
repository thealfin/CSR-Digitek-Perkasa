import type { AdminApplicantDto } from '../../../../shared/types/csr'
import { ValidationError } from '../../../domain/ports/CsrPorts'
import { getContainer, toHttpError } from '../../../utils/container'

export default defineEventHandler(async (event) => {
  try {
    const { authService, adminService } = await getContainer()
    const admin = await authService.requireAdmin(event)

    const id = getRouterParam(event, 'id')
    if (!id) {
      throw new ValidationError('ID akun pemohon tidak ditemukan.')
    }

    const body = await readBody<{
      isVerified?: boolean
      isActive?: boolean
      isSuspended?: boolean
    } | null>(event)

    if (!body || typeof body !== 'object') {
      throw new ValidationError('Body moderasi akun tidak valid.')
    }

    const patch: { isVerified?: boolean; isSuspended?: boolean } = {}
    if (typeof body.isVerified === 'boolean') {
      patch.isVerified = body.isVerified
    }
    if (typeof body.isSuspended === 'boolean') {
      patch.isSuspended = body.isSuspended
    } else if (typeof body.isActive === 'boolean') {
      patch.isSuspended = !body.isActive
    }

    if (patch.isVerified === undefined && patch.isSuspended === undefined) {
      throw new ValidationError('Minimal satu field (isVerified atau isActive/isSuspended) wajib dikirim.')
    }

    const updated = await adminService.moderateApplicant(admin, id, patch)
    const allApplicants = await adminService.listApplicants(admin)
    const applicant: AdminApplicantDto =
      allApplicants.find((item) => item.id === id) ?? {
        ...updated,
        submissionCount: 0,
        approvedCount: 0,
      }

    return { applicant }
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

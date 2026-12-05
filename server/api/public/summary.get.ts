import { getContainer, toHttpError } from '../../utils/container'

export default defineEventHandler(async () => {
  try {
    const { publicCatalogService, repository } = await getContainer()
    const [metrics, filters] = await Promise.all([
      publicCatalogService.getImpactMetrics(),
      repository.getPublicCatalogFacets(),
    ])

    return {
      metrics,
      filters,
    }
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

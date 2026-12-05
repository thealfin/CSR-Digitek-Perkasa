import { useAuthStore } from '~/stores/auth'

/**
 * Global SSR + Client auth session hydration plugin.
 * Captures `useRequestFetch()` synchronously BEFORE any `await` so the browser's
 * `csr_session` HttpOnly cookie is always forwarded on SSR page refreshes across
 * all routes (including `layout: false` admin routes).
 */
export default defineNuxtPlugin(async () => {
  const requestFetch = useRequestFetch()
  const authStore = useAuthStore()

  if (!authStore.initialized) {
    await authStore.fetchMe(requestFetch)
  }
})

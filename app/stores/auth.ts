import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { clearOfflineSubmissionDraft } from '~/composables/useOfflineSubmissionDraft'
import { clearUserScopedCheckpoints } from '~/composables/usePageCheckpoint'
import type { ApplicantType, SessionUser, UserRole } from '#shared/types/csr'

export interface LoginPayload {
  email: string
  password: string
}

export interface RegisterPayload {
  fullName: string
  email: string
  phone: string
  password: string
  applicantType: ApplicantType
  organizationName?: string
}

type ScopedFetch = ReturnType<typeof useRequestFetch>

function resolveFetch(fetcher?: ScopedFetch): ScopedFetch {
  if (fetcher) return fetcher
  if (import.meta.server) {
    try {
      return useRequestFetch()
    } catch {
      return $fetch
    }
  }
  return $fetch
}

export const useAuthStore = defineStore('auth', () => {
  const user = ref<SessionUser | null>(null)
  const loading = ref(false)
  const initialized = ref(false)

  const isAuthenticated = computed(() => user.value !== null)
  const isAdmin = computed(() => user.value?.role === 'ADMIN')
  const isApplicant = computed(() => user.value?.role === 'APPLICANT')
  const currentRole = computed<UserRole>(() => user.value?.role ?? 'GUEST')

  async function fetchMe(fetcher?: ScopedFetch): Promise<SessionUser | null> {
    loading.value = true
    try {
      const scopedFetch = resolveFetch(fetcher)
      const res = await scopedFetch<{ user: SessionUser | null }>('/api/auth/me', {
        method: 'GET',
        credentials: 'same-origin',
      })
      user.value = res?.user ?? null
      return user.value
    } catch {
      user.value = null
      return null
    } finally {
      initialized.value = true
      loading.value = false
    }
  }

  async function login(payload: LoginPayload): Promise<SessionUser> {
    loading.value = true
    try {
      const res = await $fetch<{ user: SessionUser }>('/api/auth/login', {
        method: 'POST',
        body: payload,
        credentials: 'same-origin',
      })
      user.value = res.user
      initialized.value = true
      return res.user
    } finally {
      loading.value = false
    }
  }

  async function register(payload: RegisterPayload): Promise<SessionUser> {
    loading.value = true
    try {
      const organizationName =
        payload.organizationName && payload.organizationName.trim().length >= 2
          ? payload.organizationName.trim()
          : payload.fullName.trim()

      const res = await $fetch<{ user: SessionUser }>('/api/auth/register', {
        method: 'POST',
        body: {
          ...payload,
          organizationName,
        },
        credentials: 'same-origin',
      })
      user.value = res.user
      initialized.value = true
      return res.user
    } finally {
      loading.value = false
    }
  }

  async function logout(): Promise<void> {
    loading.value = true
    const prevUserId = user.value?.id
    try {
      await $fetch<{ ok: boolean }>('/api/auth/logout', {
        method: 'POST',
        credentials: 'same-origin',
      })
      user.value = null
      initialized.value = true
      clearUserScopedCheckpoints()
      await clearOfflineSubmissionDraft(prevUserId)
    } finally {
      loading.value = false
    }
  }

  return {
    user,
    loading,
    initialized,
    isAuthenticated,
    isAdmin,
    isApplicant,
    currentRole,
    fetchMe,
    login,
    register,
    logout,
  }
})

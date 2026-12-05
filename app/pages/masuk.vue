<script setup lang="ts">
import { ref } from 'vue'
import { AlertCircle, Eye, EyeOff } from 'lucide-vue-next'
import type { UserRole } from '#shared/types/csr'
import { useAuthStore } from '~/stores/auth'

useSeoMeta({
  title: 'Masuk — CSR Digitek Perkasa | PT. Digital Teknologi Perkasa',
  description:
    'Masuk ke layanan pengajuan bantuan CSR atau ruang kerja Tim CSR PT. Digital Teknologi Perkasa.',
})

const authStore = useAuthStore()
const router = useRouter()
const route = useRoute()

const email = ref('')
const password = ref('')
const showPassword = ref(false)
const submitting = ref(false)
const errorMessage = ref<string | null>(null)

function resolveSafeRedirect(role: UserRole): string {
  const rawRedirect = typeof route.query.redirect === 'string' ? route.query.redirect : ''
  if (rawRedirect.startsWith('/') && !rawRedirect.startsWith('//')) {
    return rawRedirect
  }
  return role === 'ADMIN' ? '/admin' : '/pengajuan'
}

function extractApiError(err: unknown): string {
  if (err && typeof err === 'object') {
    const maybeErr = err as {
      data?: { statusMessage?: string; message?: string }
      statusMessage?: string
      message?: string
    }
    return (
      maybeErr.data?.statusMessage ||
      maybeErr.data?.message ||
      maybeErr.statusMessage ||
      maybeErr.message ||
      'Gagal masuk. Periksa kembali alamat email dan kata sandi Anda.'
    )
  }
  return 'Gagal masuk. Periksa kembali alamat email dan kata sandi Anda.'
}

async function handleLogin() {
  errorMessage.value = null

  if (!email.value.trim() || !password.value) {
    errorMessage.value = 'Alamat email dan kata sandi wajib diisi.'
    return
  }

  submitting.value = true
  try {
    const loggedInUser = await authStore.login({
      email: email.value.trim(),
      password: password.value,
    })
    await router.push(resolveSafeRedirect(loggedInUser.role))
  } catch (err) {
    errorMessage.value = extractApiError(err)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <section class="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
    <div class="mx-auto max-w-md">
      <div class="mb-6">
        <h1 class="font-display text-2xl font-semibold text-ink">
          Masuk ke layanan CSR
        </h1>
        <p class="mt-1.5 text-sm text-ink-muted">
          Gunakan akun terdaftar untuk mengelola pengajuan bantuan atau memeriksa antrean Tim CSR.
        </p>
      </div>

      <div class="rounded-xl border border-border bg-surface p-6">
        <div
          v-if="errorMessage"
          role="alert"
          class="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-danger-soft px-3.5 py-2.5 text-xs text-danger"
        >
          <AlertCircle class="mt-0.5 h-4 w-4 shrink-0" />
          <span>{{ errorMessage }}</span>
        </div>

        <form class="space-y-4" @submit.prevent="handleLogin">
          <div>
            <label for="login-email" class="mb-1.5 block text-sm font-medium text-ink">
              Email
            </label>
            <input
              id="login-email"
              v-model="email"
              type="email"
              autocomplete="email"
              required
              placeholder="nama@lembaga.or.id"
              class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none"
            />
          </div>

          <div>
            <label for="login-password" class="mb-1.5 block text-sm font-medium text-ink">
              Kata sandi
            </label>
            <div class="relative">
              <input
                id="login-password"
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                autocomplete="current-password"
                required
                placeholder="Masukkan kata sandi"
                class="w-full rounded-lg border border-border bg-surface py-2 pl-3 pr-10 text-sm text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none"
              />
              <button
                type="button"
                class="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-ink-subtle hover:text-ink"
                :aria-label="showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'"
                @click="showPassword = !showPassword"
              >
                <EyeOff v-if="showPassword" class="h-4 w-4" />
                <Eye v-else class="h-4 w-4" />
              </button>
            </div>
          </div>

          <button
            type="submit"
            :disabled="submitting"
            class="inline-flex w-full items-center justify-center rounded-lg bg-brand px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
          >
            {{ submitting ? 'Memeriksa akun...' : 'Masuk ke akun' }}
          </button>
        </form>

        <p class="mt-5 text-center text-xs text-ink-muted">
          Belum memiliki akun pemohon?
          <NuxtLink to="/daftar" class="font-medium text-brand-hover hover:underline">
            Daftar akun
          </NuxtLink>
        </p>
      </div>
    </div>
  </section>
</template>

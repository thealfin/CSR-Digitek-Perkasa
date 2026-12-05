<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { AlertCircle, Eye, EyeOff } from 'lucide-vue-next'
import { APPLICANT_TYPE_LABELS, type ApplicantType } from '#shared/types/csr'
import { useAuthStore } from '~/stores/auth'

useSeoMeta({
  title: 'Daftar Akun Pemohon — CSR Digitek Perkasa | PT. Digital Teknologi Perkasa',
  description:
    'Registrasi akun pemohon bantuan CSR PT. Digital Teknologi Perkasa untuk perorangan, lembaga pendidikan, pengurus masjid, komunitas, dan yayasan sosial.',
})

const authStore = useAuthStore()
const router = useRouter()

const applicantTypeOptions: Array<{ value: ApplicantType; label: string }> = (
  Object.keys(APPLICANT_TYPE_LABELS) as ApplicantType[]
).map((key) => ({
  value: key,
  label: APPLICANT_TYPE_LABELS[key],
}))

const form = reactive({
  fullName: '',
  email: '',
  phone: '',
  applicantType: 'LEMBAGA_PENDIDIKAN' as ApplicantType,
  organizationName: '',
  password: '',
})

const showPassword = ref(false)
const submitting = ref(false)
const errorMessage = ref<string | null>(null)
const fieldErrors = reactive<Record<string, string>>({})

const isIndividual = computed(() => form.applicantType === 'PERORANGAN')

function clearErrors() {
  errorMessage.value = null
  for (const key of Object.keys(fieldErrors)) {
    delete fieldErrors[key]
  }
}

function validateClient(): boolean {
  clearErrors()
  let valid = true

  if (form.fullName.trim().length < 3) {
    fieldErrors.fullName = 'Nama lengkap minimal 3 karakter.'
    valid = false
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  if (!emailRegex.test(form.email.trim())) {
    fieldErrors.email = 'Format alamat email tidak valid.'
    valid = false
  }

  const cleanPhone = form.phone.trim()
  if (cleanPhone.length < 9 || !/^[+0-9\s-]+$/.test(cleanPhone)) {
    fieldErrors.phone = 'Nomor WhatsApp minimal 9 digit dan hanya boleh berisi angka.'
    valid = false
  }

  if (!isIndividual.value && form.organizationName.trim().length < 2) {
    fieldErrors.organizationName = 'Nama lembaga / instansi / komunitas wajib diisi minimal 2 karakter.'
    valid = false
  }

  if (form.password.length < 8) {
    fieldErrors.password = 'Kata sandi minimal 8 karakter.'
    valid = false
  }

  return valid
}

function extractApiError(err: unknown): string {
  if (err && typeof err === 'object') {
    const maybeErr = err as {
      data?: { statusMessage?: string; message?: string; data?: Record<string, string[]> }
      statusMessage?: string
      message?: string
    }
    const serverFields = maybeErr.data?.data
    if (serverFields && typeof serverFields === 'object') {
      for (const [key, messages] of Object.entries(serverFields)) {
        if (Array.isArray(messages) && messages[0]) {
          fieldErrors[key] = messages[0]
        }
      }
    }
    return (
      maybeErr.data?.statusMessage ||
      maybeErr.data?.message ||
      maybeErr.statusMessage ||
      maybeErr.message ||
      'Registrasi gagal. Periksa kembali isian formulir Anda.'
    )
  }
  return 'Registrasi gagal. Periksa kembali isian formulir Anda.'
}

async function handleRegister() {
  if (!validateClient()) return

  submitting.value = true
  try {
    await authStore.register({
      fullName: form.fullName.trim(),
      email: form.email.trim().toLowerCase(),
      phone: form.phone.trim(),
      password: form.password,
      applicantType: form.applicantType,
      organizationName: isIndividual.value
        ? form.organizationName.trim() || form.fullName.trim()
        : form.organizationName.trim(),
    })
    await router.push('/pengajuan')
  } catch (err) {
    errorMessage.value = extractApiError(err)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <section class="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
    <div class="mx-auto max-w-lg">
      <div class="mb-6">
        <h1 class="font-display text-2xl font-semibold text-ink">
          Buat akun pemohon
        </h1>
        <p class="mt-1.5 text-sm text-ink-muted">
          Daftarkan akun untuk mengirim proposal bantuan CSR, menerima bukti pencairan, dan memantau status pemeriksaan.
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

        <form class="space-y-4" novalidate @submit.prevent="handleRegister">
          <div>
            <label for="reg-fullname" class="mb-1.5 block text-sm font-medium text-ink">
              Nama lengkap penanggung jawab <span class="text-danger">*</span>
            </label>
            <input
              id="reg-fullname"
              v-model="form.fullName"
              type="text"
              autocomplete="name"
              required
              placeholder="Contoh: Ust. Ahmad Fauzi"
              class="w-full rounded-lg border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none"
              :class="fieldErrors.fullName ? 'border-danger' : 'border-border'"
            />
            <p v-if="fieldErrors.fullName" class="mt-1 text-xs text-danger">
              {{ fieldErrors.fullName }}
            </p>
          </div>

          <div>
            <label for="reg-type" class="mb-1.5 block text-sm font-medium text-ink">
              Tipe pemohon <span class="text-danger">*</span>
            </label>
            <select
              id="reg-type"
              v-model="form.applicantType"
              class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
            >
              <option
                v-for="opt in applicantTypeOptions"
                :key="opt.value"
                :value="opt.value"
              >
                {{ opt.label }}
              </option>
            </select>
          </div>

          <div>
            <label for="reg-org" class="mb-1.5 block text-sm font-medium text-ink">
              {{ isIndividual ? 'Profesi / domisili singkat (opsional)' : 'Nama lembaga / masjid / komunitas' }}
              <span v-if="!isIndividual" class="text-danger">*</span>
            </label>
            <input
              id="reg-org"
              v-model="form.organizationName"
              type="text"
              :required="!isIndividual"
              :placeholder="
                isIndividual
                  ? 'Contoh: Guru Honorer Kab. Bandung'
                  : 'Contoh: Pesantren Al-Hikmah Bandung'
              "
              class="w-full rounded-lg border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none"
              :class="fieldErrors.organizationName ? 'border-danger' : 'border-border'"
            />
            <p v-if="fieldErrors.organizationName" class="mt-1 text-xs text-danger">
              {{ fieldErrors.organizationName }}
            </p>
          </div>

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label for="reg-email" class="mb-1.5 block text-sm font-medium text-ink">
                Email aktif <span class="text-danger">*</span>
              </label>
              <input
                id="reg-email"
                v-model="form.email"
                type="email"
                autocomplete="email"
                required
                placeholder="email@lembaga.or.id"
                class="w-full rounded-lg border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none"
                :class="fieldErrors.email ? 'border-danger' : 'border-border'"
              />
              <p v-if="fieldErrors.email" class="mt-1 text-xs text-danger">
                {{ fieldErrors.email }}
              </p>
            </div>

            <div>
              <label for="reg-phone" class="mb-1.5 block text-sm font-medium text-ink">
                No. WhatsApp <span class="text-danger">*</span>
              </label>
              <input
                id="reg-phone"
                v-model="form.phone"
                type="tel"
                autocomplete="tel"
                required
                placeholder="081234567890"
                class="w-full rounded-lg border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none"
                :class="fieldErrors.phone ? 'border-danger' : 'border-border'"
              />
              <p v-if="fieldErrors.phone" class="mt-1 text-xs text-danger">
                {{ fieldErrors.phone }}
              </p>
            </div>
          </div>

          <div>
            <label for="reg-password" class="mb-1.5 block text-sm font-medium text-ink">
              Kata sandi <span class="text-danger">*</span>
            </label>
            <div class="relative">
              <input
                id="reg-password"
                v-model="form.password"
                :type="showPassword ? 'text' : 'password'"
                autocomplete="new-password"
                required
                placeholder="Minimal 8 karakter"
                class="w-full rounded-lg border bg-surface py-2 pl-3 pr-10 text-sm text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none"
                :class="fieldErrors.password ? 'border-danger' : 'border-border'"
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
            <p v-if="fieldErrors.password" class="mt-1 text-xs text-danger">
              {{ fieldErrors.password }}
            </p>
          </div>

          <p class="text-xs leading-relaxed text-ink-subtle">
            Sesuai UU PDP, data kontak dan identitas hanya digunakan untuk pemeriksaan internal Tim CSR dan tidak diumumkan ke publik.
          </p>

          <button
            type="submit"
            :disabled="submitting"
            class="inline-flex w-full items-center justify-center rounded-lg bg-brand px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
          >
            {{ submitting ? 'Membuat akun...' : 'Buat akun pemohon' }}
          </button>
        </form>

        <p class="mt-5 text-center text-xs text-ink-muted">
          Sudah memiliki akun?
          <NuxtLink to="/masuk" class="font-medium text-brand-hover hover:underline">
            Masuk
          </NuxtLink>
        </p>
      </div>
    </div>
  </section>
</template>

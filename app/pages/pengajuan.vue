<script setup lang="ts">
import { CheckCircle2, Download, Plus, Smartphone, WifiOff, X } from 'lucide-vue-next'
import BrandArrowIcon from '~/components/common/BrandArrowIcon.vue'
import SubmissionFormCard from '~/components/applicant/SubmissionFormCard.vue'
import SubmissionHistoryList from '~/components/applicant/SubmissionHistoryList.vue'
import SubmissionStatusTracker from '~/components/applicant/SubmissionStatusTracker.vue'
import {
  clearOfflineSubmissionDraft,
  useOnlineStatus,
} from '~/composables/useOfflineSubmissionDraft'
import {
  isBrowserReloadNavigation,
  loadPageCheckpoint,
  savePageCheckpoint,
  useScrollCheckpoint,
} from '~/composables/usePageCheckpoint'
import { usePwaInstall } from '~/composables/usePwaInstall'
import { useAuthStore } from '~/stores/auth'
import { useSubmissionStore, type SubmissionFormPayload } from '~/stores/submission'
import type { CsrMediaAttachmentDto, CsrSubmissionDto } from '#shared/types/csr'

useSeoMeta({
  title: 'Pengajuan Bantuan CSR — PT. Digital Teknologi Perkasa',
  description:
    'Ajukan permohonan bantuan CSR langsung ke PT. Digital Teknologi Perkasa dan pantau setiap tahap pemeriksaan hingga pencairan dan penyaluran.',
})

const authStore = useAuthStore()
const submissionStore = useSubmissionStore()
const requestFetch = useRequestFetch()
const isOnline = useOnlineStatus()
const {
  canInstall,
  isInstalled,
  isIos,
  isDismissed,
  installing,
  promptInstall,
  dismissPrompt,
} = usePwaInstall()

const showApplicantPwaBanner = computed(
  () =>
    authStore.isApplicant &&
    !isInstalled.value &&
    !isDismissed.value &&
    (canInstall.value || isIos.value),
)

const viewMode = ref<'list' | 'form'>('list')
const editingSubmission = ref<CsrSubmissionDto | null>(null)
const signingAttachmentId = ref<string | null>(null)
const previewError = ref<string | null>(null)
const { restoreScrollCheckpoint } = useScrollCheckpoint(() => '/pengajuan')

interface PengajuanCheckpoint {
  viewMode: 'list' | 'form'
  selectedSubmissionId: string | null
  editingSubmissionId: string | null
}

function getPengajuanCheckpointKey(): string | null {
  return authStore.user?.id ? `pengajuan:${authStore.user.id}` : null
}

function persistPengajuanCheckpoint() {
  if (!import.meta.client) return
  const key = getPengajuanCheckpointKey()
  if (!key) return
  savePageCheckpoint<PengajuanCheckpoint>(
    key,
    {
      viewMode: viewMode.value,
      selectedSubmissionId: submissionStore.selectedSubmission?.id ?? null,
      editingSubmissionId: editingSubmission.value?.id ?? null,
    },
    { userScoped: true },
  )
}

function restorePengajuanCheckpoint() {
  if (!import.meta.client) return
  const key = getPengajuanCheckpointKey()
  if (!key) return
  const saved = loadPageCheckpoint<PengajuanCheckpoint>(key, { userScoped: true })
  if (!saved) return
  if (
    saved.selectedSubmissionId &&
    submissionStore.submissions.some((s) => s.id === saved.selectedSubmissionId)
  ) {
    submissionStore.selectSubmission(saved.selectedSubmissionId)
  }
  if (saved.viewMode === 'form') {
    if (saved.editingSubmissionId) {
      const target = submissionStore.submissions.find((s) => s.id === saved.editingSubmissionId)
      if (target) {
        editingSubmission.value = target
        viewMode.value = 'form'
      }
    } else {
      editingSubmission.value = null
      viewMode.value = 'form'
    }
  } else {
    editingSubmission.value = null
    viewMode.value = 'list'
  }
}

await useAsyncData('pengajuan-init', async () => {
  if (!authStore.initialized) {
    await authStore.fetchMe(requestFetch)
  }
  if (authStore.isAuthenticated) {
    await submissionStore.fetchMine(requestFetch)
  }
  return true
})

onMounted(() => {
  if (authStore.isAuthenticated) {
    restorePengajuanCheckpoint()
  }
  if (isBrowserReloadNavigation()) {
    restoreScrollCheckpoint()
  }
})

watch(
  () => authStore.user?.id,
  async (newUserId) => {
    editingSubmission.value = null
    viewMode.value = 'list'
    submissionStore.clearFeedback()
    if (newUserId) {
      await submissionStore.fetchMine()
      restorePengajuanCheckpoint()
    } else {
      submissionStore.reset()
    }
  },
)

function handleStartNew() {
  editingSubmission.value = null
  viewMode.value = 'form'
  submissionStore.clearFeedback()
  persistPengajuanCheckpoint()
}

function handleBackToList() {
  editingSubmission.value = null
  viewMode.value = 'list'
  submissionStore.clearFeedback()
  persistPengajuanCheckpoint()
}

function handleSelectSubmission(submission: CsrSubmissionDto) {
  submissionStore.selectSubmission(submission.id)
  persistPengajuanCheckpoint()
}

function handleEditOrRevise(submission: CsrSubmissionDto) {
  submissionStore.selectSubmission(submission.id)
  editingSubmission.value = submission
  viewMode.value = 'form'
  submissionStore.clearFeedback()
  persistPengajuanCheckpoint()
}

async function handleSubmitForm(payload: SubmissionFormPayload, editingId?: string) {
  const result = editingId
    ? await submissionStore.updateSubmission(editingId, payload)
    : await submissionStore.createSubmission(payload)

  if (result) {
    if (!editingId && authStore.user?.id) {
      await clearOfflineSubmissionDraft(authStore.user.id)
    }
    editingSubmission.value = null
    viewMode.value = 'list'
    persistPengajuanCheckpoint()
  }
}

async function handleUploadHandoverProof(payload: {
  submissionId: string
  files: File[]
  note: string
}) {
  await submissionStore.uploadHandoverProof(payload.submissionId, payload.files, payload.note)
}

async function handlePreviewAttachment(attachment: CsrMediaAttachmentDto) {
  previewError.value = null
  if (attachment.visibility === 'PUBLIC') {
    window.open(
      attachment.publicUrl || `/api/files/public/${attachment.id}`,
      '_blank',
      'noopener,noreferrer',
    )
    return
  }

  signingAttachmentId.value = attachment.id
  try {
    const signed = await submissionStore.requestSignedUrl(attachment.id)
    window.open(signed.url, '_blank', 'noopener,noreferrer')
  } catch {
    previewError.value = 'Gagal membuat tautan pratinjau aman untuk berkas tersebut.'
  } finally {
    signingAttachmentId.value = null
  }
}
</script>

<template>
  <div class="mx-auto w-full min-w-0 max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
    <!-- Guest Gate -->
    <section v-if="!authStore.isAuthenticated" class="mx-auto max-w-xl">
      <div class="rounded-xl border border-border border-t-2 border-t-navy-800 bg-surface p-6 sm:p-8">
        <p class="text-xs font-medium text-cyan-ink">
          Layanan pengajuan CSR
        </p>
        <h1 class="mt-2 font-display text-2xl font-semibold text-navy-900">
          Ajukan permohonan bantuan CSR secara langsung
        </h1>
        <p class="mt-2.5 text-sm leading-relaxed text-ink-muted">
          Seluruh proses pengajuan tidak dipungut biaya. Masuk atau buat akun pemohon untuk mengirim proposal, menerima bukti pencairan dana, dan memantau hasil pemeriksaan Tim CSR.
        </p>

        <div class="mt-6 flex flex-wrap items-center gap-3">
          <NuxtLink
            to="/masuk?redirect=/pengajuan"
            class="inline-flex items-center justify-center rounded-lg bg-navy-800 px-4 py-2.5 text-sm font-medium text-white hover:bg-navy-900"
          >
            Masuk ke akun
          </NuxtLink>
          <NuxtLink
            to="/daftar"
            class="inline-flex items-center justify-center rounded-lg border border-navy-800/25 bg-surface px-4 py-2.5 text-sm font-medium text-navy-900 hover:bg-navy-900/[0.04]"
          >
            Buat akun pemohon
          </NuxtLink>
        </div>

        <div class="mt-6 border-t border-border pt-5 text-xs text-ink-muted">
          <p class="font-medium text-ink">Berkas yang perlu disiapkan</p>
          <ul class="mt-2 space-y-1">
            <li>&middot; Proposal singkat kegiatan atau kebutuhan (PDF/DOCX, maks. 5 MB)</li>
            <li>&middot; Foto kondisi lokasi atau sarana saat ini (JPG/PNG/WebP)</li>
            <li>&middot; Identitas penanggung jawab atau legalitas lembaga (tersimpan privat sesuai UU PDP)</li>
          </ul>
        </div>
      </div>
    </section>

    <!-- Authenticated Applicant Workspace -->
    <div v-else class="min-w-0 space-y-6">
      <!-- Clean Page Header -->
      <header class="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div class="min-w-0">
          <h1 class="font-display text-2xl font-semibold text-navy-900">
            Pengajuan CSR
          </h1>
          <p class="mt-1 text-sm text-ink-muted">
            {{ authStore.user?.fullName }}
            <template v-if="authStore.user?.organizationName">
              &middot; {{ authStore.user.organizationName }}
            </template>
          </p>
          <div class="mt-3 flex flex-wrap items-center gap-5 text-xs text-ink-subtle tabular-nums">
            <span>
              <strong class="font-semibold text-ink">{{ submissionStore.submissions.length }}</strong>
              total
            </span>
            <span>
              <strong class="font-semibold text-ink">{{ submissionStore.draftCount }}</strong>
              draf
            </span>
            <span>
              <strong
                class="font-semibold"
                :class="submissionStore.revisionNeededCount > 0 ? 'text-warning' : 'text-ink'"
              >
                {{ submissionStore.revisionNeededCount }}
              </strong>
              perlu revisi
            </span>
            <span v-if="submissionStore.awaitingProofCount > 0">
              <strong class="font-semibold text-warning">
                {{ submissionStore.awaitingProofCount }}
              </strong>
              menunggu bukti serah terima
            </span>
          </div>
        </div>

        <div class="shrink-0">
          <button
            v-if="viewMode === 'list'"
            type="button"
            class="inline-flex items-center gap-1.5 rounded-lg bg-navy-800 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-navy-900"
            @click="handleStartNew"
          >
            <Plus class="h-4 w-4" />
            <span>Buat pengajuan baru</span>
          </button>

          <button
            v-else
            type="button"
            class="inline-flex items-center gap-1.5 rounded-lg border border-navy-800/25 bg-surface px-3.5 py-2 text-sm font-medium text-navy-900 transition-colors hover:bg-navy-900/[0.04]"
            @click="handleBackToList"
          >
            <BrandArrowIcon direction="left" variant="navy" class="h-4 w-4" />
            <span>Kembali ke daftar</span>
          </button>
        </div>
      </header>

      <!-- Offline Network Indicator -->
      <div
        v-if="!isOnline"
        class="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-warning-soft px-4 py-3 text-xs text-amber-900"
        role="status"
      >
        <WifiOff class="mt-0.5 h-4 w-4 shrink-0 text-warning" />
        <p>
          Koneksi internet sedang terputus. Anda tetap dapat menyiapkan draf pengajuan baru secara offline — data dan berkas akan tersimpan lokal hingga perangkat kembali terhubung.
        </p>
      </div>

      <!-- Applicant-Only PWA Install Banner -->
      <div
        v-if="showApplicantPwaBanner"
        class="flex flex-col gap-3 rounded-xl border border-border bg-surface px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
      >
        <div class="flex items-start gap-3">
          <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-canvas text-brand-hover">
            <Smartphone class="h-4 w-4" />
          </div>
          <div class="min-w-0">
            <p class="text-sm font-medium text-ink">
              Pasang Portal Pengajuan di layar utama
            </p>
            <p v-if="canInstall" class="mt-0.5 text-xs text-ink-muted">
              Akses formulir pengajuan lebih cepat dari perangkat Anda, simpan draf otomatis saat sinyal terbatas, dan ambil foto lapangan langsung dari kamera.
            </p>
            <p v-else class="mt-0.5 text-xs text-ink-muted">
              Di Safari iOS, ketuk tombol Bagikan lalu pilih <strong class="font-medium text-ink">Tambahkan ke Layar Utama</strong> untuk membuka portal seperti aplikasi.
            </p>
          </div>
        </div>

        <div class="flex shrink-0 items-center gap-2 self-end sm:self-center">
          <button
            v-if="canInstall"
            type="button"
            :disabled="installing"
            class="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3.5 py-2 text-xs font-medium text-white hover:bg-brand-hover disabled:opacity-60"
            @click="promptInstall"
          >
            <Download class="h-3.5 w-3.5" />
            <span>{{ installing ? 'Memasang...' : 'Pasang aplikasi' }}</span>
          </button>
          <button
            type="button"
            class="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-subtle hover:bg-subtle hover:text-ink"
            aria-label="Tutup saran pemasangan aplikasi"
            @click="dismissPrompt"
          >
            <X class="h-4 w-4" />
          </button>
        </div>
      </div>

      <!-- Feedback Banners -->
      <div
        v-if="submissionStore.successMessage"
        class="flex items-start justify-between gap-3 rounded-lg border border-emerald-200 bg-verified-soft px-4 py-3 text-sm text-verified"
        role="status"
      >
        <div class="flex items-start gap-2">
          <CheckCircle2 class="mt-0.5 h-4 w-4 shrink-0" />
          <p class="font-medium">{{ submissionStore.successMessage }}</p>
        </div>
        <button
          type="button"
          class="text-verified hover:opacity-75"
          aria-label="Tutup pesan"
          @click="submissionStore.clearFeedback()"
        >
          <X class="h-4 w-4" />
        </button>
      </div>

      <div
        v-if="previewError"
        class="flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-danger-soft px-4 py-3 text-sm text-danger"
        role="alert"
      >
        <p>{{ previewError }}</p>
        <button type="button" aria-label="Tutup pesan" @click="previewError = null">
          <X class="h-4 w-4" />
        </button>
      </div>

      <!-- Focused Form Mode -->
      <SubmissionFormCard
        v-if="viewMode === 'form'"
        :editing-submission="editingSubmission"
        :default-organization-name="authStore.user?.organizationName || authStore.user?.fullName || ''"
        :user-id="authStore.user?.id"
        :is-online="isOnline"
        :submitting="submissionStore.submitting"
        :error-message="submissionStore.error"
        @submit-form="handleSubmitForm"
        @cancel-edit="handleBackToList"
      />

      <!-- Focused Master-Detail List & Tracker Mode -->
      <div v-else class="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div class="min-w-0 lg:col-span-5">
          <SubmissionHistoryList
            :submissions="submissionStore.submissions"
            :selected-id="submissionStore.selectedSubmission?.id"
            :loading="submissionStore.loading"
            @select="handleSelectSubmission"
            @create-new="handleStartNew"
          />
        </div>

        <div class="min-w-0 lg:col-span-7">
          <SubmissionStatusTracker
            v-if="submissionStore.selectedSubmission"
            :submission="submissionStore.selectedSubmission"
            :signing-attachment-id="signingAttachmentId"
            :uploading-proof="submissionStore.submitting"
            :upload-error="submissionStore.error"
            @edit-draft="handleEditOrRevise"
            @revise="handleEditOrRevise"
            @preview-attachment="handlePreviewAttachment"
            @upload-handover-proof="handleUploadHandoverProof"
          />
          <div
            v-else
            class="rounded-xl border border-border bg-surface px-6 py-12 text-center text-sm text-ink-muted"
          >
            Pilih salah satu pengajuan di daftar sebelah kiri untuk melihat status pemeriksaan, bukti pencairan, dan riwayat catatan.
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

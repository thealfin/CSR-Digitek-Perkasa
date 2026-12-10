<script setup lang="ts">
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  ExternalLink,
  FileText,
  Globe,
  Loader2,
  Lock,
  LogOut,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Upload,
  X,
  XCircle,
} from 'lucide-vue-next'
import AdminSidebar, { type AdminTabKey } from '~/components/admin/AdminSidebar.vue'
import BrandArrowIcon from '~/components/common/BrandArrowIcon.vue'
import FileDropzone from '~/components/common/FileDropzone.vue'
import StatusBadge from '~/components/common/StatusBadge.vue'
import {
  isBrowserReloadNavigation,
  useScrollCheckpoint,
} from '~/composables/usePageCheckpoint'
import {
  APPLICANT_TYPE_LABELS,
  CSR_CATEGORIES,
  QUANTITY_ENABLED_SUBMISSION_CATEGORIES,
  type CsrMediaAttachmentDto,
  type CsrSubmissionDto,
  type SubmissionStatus,
} from '#shared/types/csr'
import {
  formatDateTimeID,
  formatNumberID,
  formatRupiah,
} from '#shared/utils/formatters'
import type { SignedUrlResponse } from '~/stores/adminCsr'

definePageMeta({
  layout: false,
})

const authStore = useAuthStore()
const adminStore = useAdminCsrStore()
const route = useRoute()
const router = useRouter()
const requestFetch = useRequestFetch()

const submissionId = computed(() => String(route.params.id || ''))
const submission = ref<CsrSubmissionDto | null>(null)
const loadingDetail = ref(false)
const loadError = ref<string | null>(null)
const { restoreScrollCheckpoint } = useScrollCheckpoint(() => route.path)

onMounted(() => {
  if (isBrowserReloadNavigation()) {
    restoreScrollCheckpoint()
  }
})

// Auditor workflow state
const auditorNote = ref('')
const localValidationError = ref<string | null>(null)
const selectedPublicProofIds = ref<string[]>([])

// Mandatory fund release proof (APPROVED -> FUNDS_RELEASED)
const releaseProofPrimary = ref<File | null>(null)
const releaseProofSecondary = ref<File | null>(null)

// Re-verify fund release proof (FUNDS_RELEASED | PROOF_SUBMITTED | DISBURSED)
const showReverifyForm = ref(false)
const reverifyProofPrimary = ref<File | null>(null)
const reverifyProofSecondary = ref<File | null>(null)
const reverifyNote = ref('')
const reverifyValidationError = ref<string | null>(null)

// Signed URL preview state
const signingId = ref<string | null>(null)
const signedMap = ref<Record<string, SignedUrlResponse>>({})
const activePreviewAttId = ref<string | null>(null)
const signError = ref<string | null>(null)

const copiedBankAccount = ref(false)
const bankInfo = computed(() => {
  const meta = submission.value?.categoryMetadata ?? {}
  const payoutMethod = meta.payoutMethod === 'EWALLET' ? 'EWALLET' : 'BANK'
  const bankName = typeof meta.bankName === 'string' ? meta.bankName.trim() : ''
  const bankAccountNumber =
    typeof meta.bankAccountNumber === 'string' ? meta.bankAccountNumber.trim() : ''
  const bankAccountHolder =
    typeof meta.bankAccountHolder === 'string' ? meta.bankAccountHolder.trim() : ''
  if (!bankName && !bankAccountNumber && !bankAccountHolder) return null
  return { payoutMethod, bankName, bankAccountNumber, bankAccountHolder }
})

const showSubmissionQuantity = computed(() =>
  submission.value
    ? QUANTITY_ENABLED_SUBMISSION_CATEGORIES.includes(submission.value.categoryCode)
    : false,
)

async function copyBankAccountNumber() {
  if (!bankInfo.value?.bankAccountNumber || typeof navigator === 'undefined') return
  try {
    await navigator.clipboard.writeText(bankInfo.value.bankAccountNumber)
    copiedBankAccount.value = true
    setTimeout(() => {
      copiedBankAccount.value = false
    }, 2000)
  } catch {
    // ignore clipboard restrictions
  }
}

const attachmentKindLabels: Record<string, string> = {
  PROPOSAL: 'Proposal',
  FIELD_PHOTO: 'Foto lapangan',
  IDENTITY_DOC: 'Identitas / legalitas',
  FUND_RELEASE_PROOF: 'Bukti pencairan dana (Admin)',
  HANDOVER_PROOF: 'Bukti penyerahan bantuan',
  PUBLIC_DOC: 'Dokumen publik',
}

async function loadPageData(fetcher?: ReturnType<typeof useRequestFetch>) {
  if (!submissionId.value) return
  loadingDetail.value = true
  loadError.value = null
  try {
    const [detail] = await Promise.all([
      adminStore.fetchSubmissionById(submissionId.value, fetcher),
      adminStore.overview ? Promise.resolve() : adminStore.fetchOverview(fetcher),
      adminStore.submissions.length > 0
        ? Promise.resolve()
        : adminStore.fetchSubmissions(undefined, fetcher),
      adminStore.applicants.length > 0 ? Promise.resolve() : adminStore.fetchApplicants(fetcher),
    ])
    submission.value = detail
    if (!detail) {
      loadError.value = adminStore.error || 'Pengajuan tidak ditemukan.'
    }
  } finally {
    loadingDetail.value = false
  }
}

await useAsyncData(
  () => `admin-submission-${submissionId.value}`,
  async () => {
    if (!authStore.initialized) {
      await authStore.fetchMe(requestFetch)
    }
    if (authStore.isAdmin) {
      await loadPageData(requestFetch)
    }
    return true
  },
  { watch: [submissionId] },
)

watch(
  () => authStore.isAdmin,
  async (isAdmin) => {
    if (isAdmin) {
      await loadPageData()
    } else {
      submission.value = null
      adminStore.reset()
    }
  },
)

const fundReleaseProofs = computed(() =>
  (submission.value?.attachments ?? []).filter((att) => att.kind === 'FUND_RELEASE_PROOF'),
)

const handoverProofAttachments = computed(() =>
  (submission.value?.attachments ?? []).filter((att) => att.kind === 'HANDOVER_PROOF'),
)

const supportsFundReleaseReverify = computed(() => {
  const st = submission.value?.status
  return st === 'FUNDS_RELEASED' || st === 'PROOF_SUBMITTED' || st === 'DISBURSED'
})

// Automatically expand re-verify upload form when historical record skipped fund release proof
watch(
  () => [submission.value?.id, submission.value?.status, fundReleaseProofs.value.length],
  () => {
    if (supportsFundReleaseReverify.value && fundReleaseProofs.value.length === 0) {
      showReverifyForm.value = true
    }
  },
  { immediate: true },
)

watch(
  () => submission.value?.id,
  () => {
    auditorNote.value = ''
    localValidationError.value = null
    selectedPublicProofIds.value = []
    releaseProofPrimary.value = null
    releaseProofSecondary.value = null
    reverifyProofPrimary.value = null
    reverifyProofSecondary.value = null
    reverifyNote.value = ''
    reverifyValidationError.value = null
    signedMap.value = {}
    activePreviewAttId.value = null
    signError.value = null
  },
)

useSeoMeta({
  title: () =>
    submission.value
      ? `Tinjauan ${submission.value.submissionCode} — Admin CSR Digitek`
      : 'Tinjauan Pengajuan — Admin CSR Digitek',
})

const categoryMeta = computed(() =>
  submission.value ? CSR_CATEGORIES[submission.value.categoryCode] : null,
)

const sortedLogs = computed(() =>
  submission.value
    ? [...submission.value.logs].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      )
    : [],
)

const pendingQueueCount = computed(
  () =>
    adminStore.submissions.filter(
      (s) =>
        s.status === 'SUBMITTED' ||
        s.status === 'UNDER_REVIEW' ||
        s.status === 'PROOF_SUBMITTED',
    ).length,
)

const totalRecordsCount = computed(() => {
  if (!adminStore.overview) return adminStore.records.length
  return (
    adminStore.overview.publishedRecordsCount + adminStore.overview.draftRecordsCount
  )
})

const releaseProofFiles = computed(() =>
  [releaseProofPrimary.value, releaseProofSecondary.value].filter((f): f is File => Boolean(f)),
)

const reverifyProofFiles = computed(() =>
  [reverifyProofPrimary.value, reverifyProofSecondary.value].filter((f): f is File => Boolean(f)),
)

function handleSidebarSelect(tab: AdminTabKey) {
  if (tab === 'overview') {
    void router.push('/admin')
  } else {
    void router.push({ path: '/admin', query: { tab } })
  }
}

async function handleLogout() {
  await authStore.logout()
  adminStore.reset()
  await router.push('/')
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB'
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function isImageMime(mime: string): boolean {
  return mime.startsWith('image/')
}

function isPdfMime(mime: string): boolean {
  return mime === 'application/pdf'
}

function toggleProofVisibility(attId: string) {
  if (selectedPublicProofIds.value.includes(attId)) {
    selectedPublicProofIds.value = selectedPublicProofIds.value.filter((id) => id !== attId)
  } else {
    selectedPublicProofIds.value = [...selectedPublicProofIds.value, attId]
  }
}

async function handleSignPreview(att: CsrMediaAttachmentDto) {
  signError.value = null
  signingId.value = att.id
  try {
    const signed = await adminStore.signAttachmentUrl(att.id)
    signedMap.value = {
      ...signedMap.value,
      [att.id]: signed,
    }
    activePreviewAttId.value = att.id
  } catch {
    signError.value = `Gagal membuat tautan pratinjau sementara untuk "${att.originalFilename}".`
  } finally {
    signingId.value = null
  }
}

async function handleTransition(toStatus: SubmissionStatus) {
  if (!submission.value) return
  localValidationError.value = null
  adminStore.clearFeedback()

  const isReuploadProof =
    submission.value.status === 'PROOF_SUBMITTED' && toStatus === 'FUNDS_RELEASED'

  if (
    (toStatus === 'REVISION_REQUESTED' || toStatus === 'REJECTED' || isReuploadProof) &&
    !auditorNote.value.trim()
  ) {
    localValidationError.value = isReuploadProof
      ? 'Catatan auditor wajib diisi saat meminta pemohon mengunggah ulang bukti penyerahan.'
      : toStatus === 'REVISION_REQUESTED'
        ? 'Catatan auditor wajib diisi saat meminta revisi.'
        : 'Catatan auditor wajib diisi sebagai alasan penolakan / pembatalan.'
    return
  }

  const updated = await adminStore.transitionSubmission(
    submission.value.id,
    toStatus,
    auditorNote.value.trim(),
  )
  if (updated) {
    submission.value = updated
    auditorNote.value = ''
  }
}

async function handleReleaseFundsWithProof() {
  if (!submission.value) return
  localValidationError.value = null
  adminStore.clearFeedback()

  if (releaseProofFiles.value.length === 0) {
    localValidationError.value =
      'Unggah minimal 1 foto atau berkas bukti pencairan dana sebelum mencairkan bantuan.'
    return
  }

  const updated = await adminStore.releaseFundsWithProof(
    submission.value.id,
    releaseProofFiles.value,
    auditorNote.value.trim(),
  )
  if (updated) {
    submission.value = updated
    releaseProofPrimary.value = null
    releaseProofSecondary.value = null
    auditorNote.value = ''
    showReverifyForm.value = false
  }
}

async function handleReverifyFundReleaseProof() {
  if (!submission.value) return
  reverifyValidationError.value = null
  adminStore.clearFeedback()

  if (reverifyProofFiles.value.length === 0) {
    reverifyValidationError.value =
      'Pilih minimal 1 foto atau dokumen PDF bukti pencairan dana untuk diverifikasi ulang.'
    return
  }

  const updated = await adminStore.reverifyFundReleaseProof(
    submission.value.id,
    reverifyProofFiles.value,
    reverifyNote.value.trim(),
  )
  if (updated) {
    submission.value = updated
    reverifyProofPrimary.value = null
    reverifyProofSecondary.value = null
    reverifyNote.value = ''
    showReverifyForm.value = false
  }
}

async function handleConvert() {
  if (!submission.value) return
  localValidationError.value = null
  adminStore.clearFeedback()

  const overrides: Record<string, unknown> = {
    publicProofAttachmentIds: [...selectedPublicProofIds.value],
  }
  if (auditorNote.value.trim()) {
    overrides.note = auditorNote.value.trim()
  }

  const res = await adminStore.convertSubmissionToRecord(submission.value.id, overrides)
  if (res) {
    submission.value = res.submission
    auditorNote.value = ''
    selectedPublicProofIds.value = []
  }
}
</script>

<template>
  <div class="flex min-h-screen flex-col overflow-x-clip bg-canvas text-ink">
    <!-- Navy Brand Admin Top Bar -->
    <header class="sticky top-0 z-30 w-full border-b border-white/10 bg-navy-900 text-white">
      <div class="flex h-14 w-full items-center justify-between gap-4 px-4 sm:px-6">
        <div class="flex min-w-0 items-center gap-2.5">
          <img
            src="/images/digitek-putih.webp"
            alt="Logo PT. Digital Teknologi Perkasa"
            class="h-6 w-auto shrink-0 object-contain"
          >
          <NuxtLink
            to="/admin"
            class="truncate font-display text-sm font-semibold text-white hover:text-cyan"
          >
            Admin CSR Digitek
          </NuxtLink>
        </div>

        <div class="flex shrink-0 items-center gap-4">
          <NuxtLink
            to="/"
            class="inline-flex items-center gap-1 text-xs font-medium text-slate-300 transition-colors hover:text-cyan"
          >
            <span>Halaman publik</span>
            <ExternalLink class="h-3.5 w-3.5" />
          </NuxtLink>

          <template v-if="authStore.isAuthenticated">
            <span class="hidden max-w-[180px] truncate border-l border-white/15 pl-4 text-xs text-slate-300 md:inline">
              {{ authStore.user?.fullName }}
            </span>
            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-navy-950/60 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-red-400/50 hover:bg-red-500/15 hover:text-red-200"
              title="Keluar"
              @click="handleLogout"
            >
              <LogOut class="h-3.5 w-3.5" />
              <span class="hidden sm:inline">Keluar</span>
            </button>
          </template>
        </div>
      </div>
    </header>

    <!-- Admin RBAC Gate (403) -->
    <main v-if="!authStore.isAdmin" class="flex flex-1 items-center justify-center px-4 py-12">
      <div class="w-full max-w-md rounded-xl border border-border bg-surface p-6 text-center sm:p-8">
        <ShieldAlert class="mx-auto h-6 w-6 text-danger" />
        <p class="mt-3 font-mono text-xs text-ink-subtle">403 &middot; Akses terbatas</p>
        <h1 class="mt-1 font-display text-xl font-semibold text-ink">
          Khusus Admin Tim CSR
        </h1>
        <p class="mt-2 text-sm leading-relaxed text-ink-muted">
          Halaman tinjauan pengajuan hanya dapat diakses akun berwenang dengan peran Admin Tim CSR.
        </p>

        <div class="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <NuxtLink
            :to="`/masuk?redirect=/admin/pengajuan/${submissionId}`"
            class="inline-flex items-center justify-center rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover"
          >
            Masuk akun admin
          </NuxtLink>
          <NuxtLink
            to="/"
            class="inline-flex items-center justify-center rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-subtle"
          >
            Kembali ke beranda
          </NuxtLink>
        </div>
      </div>
    </main>

    <!-- Authenticated Admin Workspace -->
    <div v-else class="flex flex-1 flex-col lg:flex-row">
      <AdminSidebar
        active-tab="queue"
        :pending-queue-count="pendingQueueCount"
        :published-records-count="totalRecordsCount"
        :applicants-count="adminStore.applicants.length"
        @select-tab="handleSidebarSelect"
      />

      <main class="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
        <div class="mx-auto max-w-6xl space-y-6">
          <!-- Back Navigation & Breadcrumb -->
          <div class="flex flex-wrap items-center justify-between gap-3">
            <NuxtLink
              to="/admin?tab=queue"
              class="inline-flex items-center gap-1.5 rounded-lg border border-navy-800/25 bg-surface px-3 py-1.5 text-xs font-medium text-navy-900 transition-colors hover:bg-navy-900/[0.04]"
            >
              <BrandArrowIcon direction="left" variant="navy" class="h-3.5 w-3.5" />
              <span>Kembali ke antrean</span>
            </NuxtLink>

            <nav aria-label="Breadcrumb" class="flex items-center gap-1.5 text-xs text-ink-subtle">
              <NuxtLink to="/admin?tab=queue" class="hover:text-ink">
                Antrean pengajuan
              </NuxtLink>
              <span>/</span>
              <span class="font-mono text-ink">
                {{ submission?.submissionCode || submissionId }}
              </span>
            </nav>
          </div>

          <!-- Global Feedback Banners -->
          <div
            v-if="adminStore.toastMessage"
            class="flex items-start justify-between gap-3 rounded-lg border border-emerald-200 bg-verified-soft px-4 py-3 text-sm text-verified"
          >
            <div class="flex items-start gap-2">
              <CheckCircle2 class="mt-0.5 h-4 w-4 shrink-0" />
              <p class="font-medium">{{ adminStore.toastMessage }}</p>
            </div>
            <button
              type="button"
              class="rounded p-0.5 hover:opacity-75"
              aria-label="Tutup notifikasi"
              @click="adminStore.clearFeedback()"
            >
              <X class="h-4 w-4" />
            </button>
          </div>

          <div
            v-if="adminStore.error"
            class="flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-danger-soft px-4 py-3 text-sm text-danger"
          >
            <p class="font-medium">{{ adminStore.error }}</p>
            <button
              type="button"
              class="rounded p-0.5 hover:opacity-75"
              aria-label="Tutup pesan galat"
              @click="adminStore.clearFeedback()"
            >
              <X class="h-4 w-4" />
            </button>
          </div>

          <!-- Loading State -->
          <div v-if="loadingDetail && !submission" class="space-y-4">
            <div class="h-24 animate-pulse rounded-xl border border-border bg-surface" />
            <div class="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div class="h-96 animate-pulse rounded-xl border border-border bg-surface lg:col-span-7" />
              <div class="h-80 animate-pulse rounded-xl border border-border bg-surface lg:col-span-5" />
            </div>
          </div>

          <!-- Not Found State -->
          <section
            v-else-if="!submission"
            class="rounded-xl border border-border bg-surface p-8 text-center"
          >
            <p class="font-display text-base font-semibold text-ink">
              Pengajuan tidak ditemukan
            </p>
            <p class="mt-1 text-sm text-ink-muted">
              {{ loadError || 'Data pengajuan tidak tersedia atau telah dihapus.' }}
            </p>
            <NuxtLink
              to="/admin?tab=queue"
              class="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-navy-800 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-navy-900"
            >
              <BrandArrowIcon direction="left" variant="white" class="h-3.5 w-3.5" />
              <span>Kembali ke antrean pengajuan</span>
            </NuxtLink>
          </section>

          <!-- Full Dedicated Review Content -->
          <template v-else>
            <!-- Submission Page Header -->
            <header class="rounded-xl border border-border bg-surface p-5 sm:p-6">
              <div class="flex flex-wrap items-center gap-2">
                <code class="rounded border border-border bg-canvas px-2 py-0.5 font-mono text-xs text-ink">
                  {{ submission.submissionCode }}
                </code>
                <StatusBadge :status="submission.status" />
                <span v-if="categoryMeta" class="text-xs text-ink-subtle">
                  {{ categoryMeta.label }}
                </span>
              </div>
              <h1 class="mt-2.5 font-display text-xl font-semibold text-ink sm:text-2xl">
                {{ submission.title }}
              </h1>
              <p class="mt-1 text-xs text-ink-muted tabular-nums">
                Diajukan {{ formatDateTimeID(submission.createdAt) }} &middot; Diperbarui {{ formatDateTimeID(submission.updatedAt) }}
              </p>
            </header>

            <!-- 2-Column Review Workspace -->
            <div class="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <!-- LEFT COLUMN: Proposal, Applicant, Attachments & Audit Trail -->
              <div class="min-w-0 space-y-6 lg:col-span-7">
                <!-- Applicant Identity (UU PDP Internal) -->
                <section class="rounded-xl border border-border bg-surface p-5">
                  <h2 class="text-xs font-medium text-ink-subtle">
                    Identitas pemohon (internal Tim CSR)
                  </h2>
                  <dl class="mt-3 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
                    <div>
                      <dt class="text-xs text-ink-subtle">Lembaga / instansi</dt>
                      <dd class="mt-0.5 font-medium text-ink">{{ submission.organizationName }}</dd>
                      <dd class="text-xs text-ink-muted">
                        {{ APPLICANT_TYPE_LABELS[submission.applicantType] }}
                      </dd>
                    </div>
                    <div>
                      <dt class="text-xs text-ink-subtle">Penanggung jawab</dt>
                      <dd class="mt-0.5 font-medium text-ink">{{ submission.applicantName }}</dd>
                      <dd class="text-xs text-ink-muted tabular-nums">
                        {{ submission.applicantEmail }} &middot; {{ submission.applicantPhone }}
                      </dd>
                    </div>
                  </dl>

                  <!-- Destination Payout Account (Bank or E-Wallet) -->
                  <div
                    v-if="bankInfo"
                    class="mt-4 rounded-lg border border-navy-800/15 bg-navy-900/[0.03] p-3.5"
                  >
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <div class="flex items-center gap-2">
                        <p class="text-xs font-semibold text-navy-900">
                          Tujuan pencairan dana
                        </p>
                        <span class="rounded bg-navy-900/10 px-2 py-0.5 text-[11px] font-medium text-navy-900">
                          {{ bankInfo.payoutMethod === 'EWALLET' ? 'E-Wallet' : 'Rekening Bank' }}
                        </span>
                      </div>
                      <button
                        v-if="bankInfo.bankAccountNumber"
                        type="button"
                        class="rounded-md border border-navy-800/20 bg-surface px-2.5 py-1 text-[11px] font-medium text-navy-900 hover:bg-navy-900 hover:text-white"
                        @click="copyBankAccountNumber"
                      >
                        {{
                          copiedBankAccount
                            ? 'Tersalin'
                            : bankInfo.payoutMethod === 'EWALLET'
                              ? 'Salin nomor e-wallet'
                              : 'Salin nomor rekening'
                        }}
                      </button>
                    </div>
                    <dl class="mt-2 grid grid-cols-1 gap-2 text-xs sm:grid-cols-3">
                      <div>
                        <dt class="text-ink-subtle">
                          {{ bankInfo.payoutMethod === 'EWALLET' ? 'Nama e-wallet' : 'Nama bank' }}
                        </dt>
                        <dd class="mt-0.5 font-medium text-ink">{{ bankInfo.bankName || '-' }}</dd>
                      </div>
                      <div>
                        <dt class="text-ink-subtle">
                          {{ bankInfo.payoutMethod === 'EWALLET' ? 'Nomor e-wallet' : 'Nomor rekening' }}
                        </dt>
                        <dd class="mt-0.5 font-mono font-semibold text-navy-900 tabular-nums">
                          {{ bankInfo.bankAccountNumber || '-' }}
                        </dd>
                      </div>
                      <div>
                        <dt class="text-ink-subtle">Atas nama</dt>
                        <dd class="mt-0.5 font-medium text-ink">{{ bankInfo.bankAccountHolder || '-' }}</dd>
                      </div>
                    </dl>
                  </div>
                </section>

                <!-- Proposal Details -->
                <section class="rounded-xl border border-border bg-surface p-5">
                  <h2 class="text-xs font-medium text-ink-subtle">Rincian proposal</h2>
                  <p class="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink">
                    {{ submission.background }}
                  </p>

                  <dl
                    class="mt-5 grid grid-cols-1 gap-4 border-y border-border py-4"
                    :class="showSubmissionQuantity ? 'sm:grid-cols-3' : 'sm:grid-cols-2'"
                  >
                    <div>
                      <dt class="text-xs text-ink-subtle">Estimasi dana</dt>
                      <dd class="mt-0.5 text-sm font-semibold text-ink tabular-nums">
                        {{ formatRupiah(submission.requestedAmountIdr) }}
                      </dd>
                    </div>
                    <div>
                      <dt class="text-xs text-ink-subtle">Target penerima</dt>
                      <dd class="mt-0.5 text-sm font-semibold text-ink tabular-nums">
                        {{ formatNumberID(submission.targetBeneficiaries) }} orang
                      </dd>
                    </div>
                    <div v-if="showSubmissionQuantity">
                      <dt class="text-xs text-ink-subtle">Kuantitas</dt>
                      <dd class="mt-0.5 text-sm font-semibold text-ink tabular-nums">
                        {{ formatNumberID(submission.requestedQuantity) }} {{ categoryMeta?.unitLabel }}
                      </dd>
                    </div>
                  </dl>

                  <p class="mt-3.5 text-xs text-ink-muted">
                    <span class="font-medium text-ink">{{ submission.region }}</span> &mdash; {{ submission.location }}
                  </p>
                </section>

                <!-- Attachments & Signed Preview -->
                <section class="rounded-xl border border-border bg-surface p-5">
                  <div class="flex items-center justify-between gap-2">
                    <h2 class="text-xs font-medium text-ink-subtle">
                      Lampiran berkas ({{ submission.attachments.length }})
                    </h2>
                    <span class="font-mono text-[11px] text-ink-subtle">Tautan sementara · 15 mnt</span>
                  </div>

                  <div
                    v-if="signError"
                    class="mt-3 rounded-lg border border-red-200 bg-danger-soft px-3 py-2 text-xs text-danger"
                  >
                    {{ signError }}
                  </div>

                  <p v-if="submission.attachments.length === 0" class="mt-3 text-xs text-ink-subtle">
                    Belum ada lampiran dokumen.
                  </p>

                  <div v-else class="mt-3 space-y-2.5">
                    <div
                      v-for="att in submission.attachments"
                      :key="att.id"
                      class="rounded-lg border border-border bg-canvas p-3.5"
                    >
                      <div class="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                        <div class="flex min-w-0 items-start gap-2.5">
                          <FileText class="mt-0.5 h-4 w-4 shrink-0 text-ink-subtle" />
                          <div class="min-w-0">
                            <p class="truncate text-xs font-medium text-ink">
                              {{ att.originalFilename }}
                            </p>
                            <p class="flex flex-wrap items-center gap-1.5 text-[11px] text-ink-subtle tabular-nums">
                              <span
                                :class="
                                  att.kind === 'FUND_RELEASE_PROOF'
                                    ? 'font-medium text-brand-hover'
                                    : att.kind === 'HANDOVER_PROOF'
                                      ? 'font-medium text-verified'
                                      : ''
                                "
                              >
                                {{ attachmentKindLabels[att.kind] || att.kind }}
                              </span>
                              <span>&middot;</span>
                              <span>{{ formatBytes(att.sizeBytes) }}</span>
                              <template v-if="att.visibility === 'PRIVATE'">
                                <span>&middot;</span>
                                <span class="inline-flex items-center gap-0.5">
                                  <Lock class="h-3 w-3" /> Privat
                                </span>
                              </template>
                              <template v-else>
                                <span>&middot;</span>
                                <span class="inline-flex items-center gap-0.5 text-brand-hover">
                                  <Globe class="h-3 w-3" /> Publik
                                </span>
                              </template>
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          :disabled="signingId === att.id"
                          class="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-subtle disabled:opacity-60"
                          @click="handleSignPreview(att)"
                        >
                          <Loader2 v-if="signingId === att.id" class="h-3.5 w-3.5 animate-spin" />
                          <Lock v-else class="h-3.5 w-3.5 text-ink-subtle" />
                          <span>Buka pratinjau</span>
                        </button>
                      </div>

                      <!-- Signed Preview Box -->
                      <div
                        v-if="signedMap[att.id]"
                        class="mt-3 rounded-lg border border-border bg-surface p-3"
                      >
                        <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span class="text-ink-subtle tabular-nums">
                            Aktif hingga {{ formatDateTimeID(signedMap[att.id]!.expiresAt) }}
                          </span>
                          <a
                            :href="signedMap[att.id]!.url"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="inline-flex items-center gap-1 font-medium text-brand-hover hover:underline"
                          >
                            <span>Buka di tab baru</span>
                            <ExternalLink class="h-3.5 w-3.5" />
                          </a>
                        </div>

                        <div
                          v-if="activePreviewAttId === att.id"
                          class="mt-2.5 overflow-hidden rounded-lg border border-border bg-canvas"
                        >
                          <img
                            v-if="isImageMime(att.mimeType)"
                            :src="signedMap[att.id]!.url"
                            :alt="att.originalFilename"
                            class="max-h-80 w-full object-contain"
                          >
                          <iframe
                            v-else-if="isPdfMime(att.mimeType)"
                            :src="signedMap[att.id]!.url"
                            :title="att.originalFilename"
                            class="h-80 w-full border-0"
                          />
                          <div v-else class="p-4 text-center text-xs text-ink-muted">
                            Gunakan tautan Buka di tab baru untuk melihat dokumen ini.
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </section>

                <!-- Audit Trail -->
                <section class="rounded-xl border border-border bg-surface p-5">
                  <h2 class="text-xs font-medium text-ink-subtle">
                    Riwayat audit ({{ sortedLogs.length }})
                  </h2>
                  <ol class="mt-3 space-y-3">
                    <li
                      v-for="log in sortedLogs"
                      :key="log.id"
                      class="border-l-2 border-border pl-3.5 text-xs"
                    >
                      <div class="flex flex-wrap items-center justify-between gap-2">
                        <div class="flex items-center gap-2">
                          <StatusBadge :status="log.toStatus" />
                          <span class="font-medium text-ink">{{ log.actorName }}</span>
                        </div>
                        <span class="text-[11px] text-ink-subtle tabular-nums">
                          {{ formatDateTimeID(log.createdAt) }}
                        </span>
                      </div>
                      <p v-if="log.note" class="mt-1 text-ink-muted">{{ log.note }}</p>
                    </li>
                  </ol>
                </section>
              </div>

              <!-- RIGHT COLUMN: Sticky Decision & Fund-Release Proof Verification -->
              <aside class="min-w-0 space-y-5 lg:col-span-5 lg:sticky lg:top-20 lg:self-start">
                <!-- Panel 1: Workflow Decision -->
                <section class="rounded-xl border border-border bg-surface p-5">
                  <h2 class="font-display text-sm font-semibold text-ink">
                    Keputusan &amp; tindak lanjut
                  </h2>

                  <div
                    v-if="localValidationError"
                    role="alert"
                    class="mt-3 rounded-lg border border-red-200 bg-danger-soft px-3 py-2 text-xs font-medium text-danger"
                  >
                    {{ localValidationError }}
                  </div>

                  <!-- DISBURSED -->
                  <div v-if="submission.status === 'DISBURSED'" class="mt-3 space-y-3">
                    <div class="rounded-lg border border-emerald-200 bg-verified-soft px-3.5 py-3 text-xs text-emerald-900">
                      <p class="font-medium text-verified">
                        Sudah tersalurkan dan tercatat di laporan publik
                      </p>
                      <p v-if="submission.convertedRecordId" class="mt-1 font-mono text-[11px] text-ink-subtle">
                        Nomor arsip: {{ submission.convertedRecordId }}
                      </p>
                    </div>
                    <NuxtLink
                      to="/program-csr"
                      class="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-subtle"
                    >
                      <span>Lihat laporan publik</span>
                      <ExternalLink class="h-3.5 w-3.5" />
                    </NuxtLink>
                  </div>

                  <!-- WAITING / TERMINAL -->
                  <div
                    v-else-if="
                      submission.status === 'REJECTED' ||
                        submission.status === 'DRAFT' ||
                        submission.status === 'REVISION_REQUESTED' ||
                        submission.status === 'FUNDS_RELEASED'
                    "
                    class="mt-3 rounded-lg border border-border bg-canvas px-3.5 py-3 text-xs leading-relaxed text-ink-muted"
                  >
                    <template v-if="submission.status === 'REVISION_REQUESTED'">
                      Menunggu pemohon memperbaiki berkas dan mengirim ulang pengajuan.
                    </template>
                    <template v-else-if="submission.status === 'FUNDS_RELEASED'">
                      Dana telah dicairkan. Menunggu pemohon (wakil) mengunggah bukti penyerahan bantuan kepada penerima sebelum dapat diverifikasi dan dinyatakan tersalurkan.
                    </template>
                    <template v-else-if="submission.status === 'DRAFT'">
                      Pengajuan masih berstatus draf di akun pemohon.
                    </template>
                    <template v-else>
                      Pengajuan telah ditutup dengan status Ditolak.
                    </template>
                  </div>

                  <!-- SUBMITTED / UNDER_REVIEW -->
                  <div
                    v-else-if="submission.status === 'SUBMITTED' || submission.status === 'UNDER_REVIEW'"
                    class="mt-3 space-y-3"
                  >
                    <div>
                      <label for="auditor-note" class="mb-1 block text-xs font-medium text-ink">
                        Catatan auditor
                        <span class="font-normal text-ink-subtle">(wajib untuk revisi atau tolak)</span>
                      </label>
                      <textarea
                        id="auditor-note"
                        v-model="auditorNote"
                        rows="3"
                        placeholder="Tulis hasil verifikasi atau instruksi perbaikan"
                        class="w-full rounded-lg border border-border bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-subtle focus:border-brand focus:bg-surface focus:outline-none"
                      />
                    </div>

                    <div v-if="submission.status === 'SUBMITTED'" class="flex justify-end">
                      <button
                        type="button"
                        :disabled="adminStore.mutating"
                        class="inline-flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white hover:bg-brand-hover disabled:opacity-60"
                        @click="handleTransition('UNDER_REVIEW')"
                      >
                        <Loader2 v-if="adminStore.mutating" class="h-3.5 w-3.5 animate-spin" />
                        <Play v-else class="h-3.5 w-3.5" />
                        <span>Mulai tinjau</span>
                      </button>
                    </div>

                    <div v-else class="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        :disabled="adminStore.mutating"
                        class="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-surface px-3.5 py-2 text-xs font-medium text-danger hover:bg-danger-soft disabled:opacity-60"
                        @click="handleTransition('REJECTED')"
                      >
                        <XCircle class="h-3.5 w-3.5" />
                        <span>Tolak</span>
                      </button>

                      <button
                        type="button"
                        :disabled="adminStore.mutating"
                        class="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-surface px-3.5 py-2 text-xs font-medium text-warning hover:bg-warning-soft disabled:opacity-60"
                        @click="handleTransition('REVISION_REQUESTED')"
                      >
                        <RotateCcw class="h-3.5 w-3.5" />
                        <span>Minta revisi</span>
                      </button>

                      <button
                        type="button"
                        :disabled="adminStore.mutating"
                        class="inline-flex items-center gap-1.5 rounded-lg bg-verified px-4 py-2 text-xs font-medium text-white hover:opacity-90 disabled:opacity-60"
                        @click="handleTransition('APPROVED')"
                      >
                        <Loader2 v-if="adminStore.mutating" class="h-3.5 w-3.5 animate-spin" />
                        <CheckCircle2 v-else class="h-3.5 w-3.5" />
                        <span>Setujui</span>
                      </button>
                    </div>
                  </div>

                  <!-- APPROVED -> Mandatory Fund Release Proof Upload -->
                  <form
                    v-else-if="submission.status === 'APPROVED'"
                    class="mt-3 space-y-4"
                    @submit.prevent="handleReleaseFundsWithProof"
                  >
                    <p class="text-xs leading-relaxed text-ink-muted">
                      Unggah minimal 1 foto atau dokumen bukti pencairan dana untuk memindahkan status ke <strong class="font-medium text-ink">Dana cair</strong>. Berkas ini langsung tampil di akun pemohon sebagai dasar penyaluran dan pengunggahan bukti serah terima.
                    </p>

                    <div class="space-y-3">
                      <FileDropzone
                        v-model="releaseProofPrimary"
                        label="Foto bukti cair dana *"
                        hint="Foto slip transfer / kuitansi / serah terima dana (JPG, PNG, WebP, PDF · maks. 5 MB)"
                        accept=".jpg,.jpeg,.png,.webp,.pdf"
                        :max-size-mb="5"
                        :is-private="true"
                      />

                      <FileDropzone
                        v-model="releaseProofSecondary"
                        label="Bukti cair tambahan (opsional)"
                        hint="Dokumentasi tambahan atau lampiran PDF (maks. 5 MB)"
                        accept=".jpg,.jpeg,.png,.webp,.pdf"
                        :max-size-mb="5"
                        :is-private="true"
                      />
                    </div>

                    <div>
                      <label for="release-note" class="mb-1 block text-xs font-medium text-ink">
                        Catatan pencairan / pembatalan
                        <span class="font-normal text-ink-subtle">(wajib jika membatalkan)</span>
                      </label>
                      <textarea
                        id="release-note"
                        v-model="auditorNote"
                        rows="2"
                        placeholder="Contoh: Dana telah ditransfer ke rekening lembaga pada tanggal hari ini"
                        class="w-full rounded-lg border border-border bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-subtle focus:border-brand focus:bg-surface focus:outline-none"
                      />
                    </div>

                    <div class="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <button
                        type="button"
                        :disabled="adminStore.mutating"
                        class="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-surface px-3.5 py-2 text-xs font-medium text-danger hover:bg-danger-soft disabled:opacity-60"
                        @click="handleTransition('REJECTED')"
                      >
                        <XCircle class="h-3.5 w-3.5" />
                        <span>Batalkan</span>
                      </button>

                      <button
                        type="submit"
                        :disabled="adminStore.mutating || releaseProofFiles.length === 0"
                        class="inline-flex items-center justify-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Loader2 v-if="adminStore.mutating" class="h-3.5 w-3.5 animate-spin" />
                        <Banknote v-else class="h-3.5 w-3.5" />
                        <span>Cairkan dana &amp; kirim bukti</span>
                      </button>
                    </div>
                  </form>

                  <!-- PROOF_SUBMITTED -> Visibility selection + Verify & Publish -->
                  <div v-else-if="submission.status === 'PROOF_SUBMITTED'" class="mt-3 space-y-3.5">
                    <div class="rounded-lg border border-border bg-canvas p-3">
                      <p class="text-xs font-medium text-ink">
                        Visibilitas bukti penyerahan saat dipublikasikan
                      </p>
                      <p class="mt-0.5 text-[11px] text-ink-subtle">
                        Pilih berkas bukti yang ingin ditampilkan pada laporan publik. Berkas yang tidak dipilih tetap tersimpan privat (UU PDP).
                      </p>

                      <ul v-if="handoverProofAttachments.length > 0" class="mt-2.5 divide-y divide-border">
                        <li
                          v-for="proof in handoverProofAttachments"
                          :key="proof.id"
                          class="flex items-center justify-between gap-3 py-2 text-xs"
                        >
                          <label :for="`pub-proof-${proof.id}`" class="flex min-w-0 cursor-pointer items-center gap-2">
                            <input
                              :id="`pub-proof-${proof.id}`"
                              type="checkbox"
                              :checked="selectedPublicProofIds.includes(proof.id)"
                              class="h-3.5 w-3.5 rounded border-border accent-brand"
                              @change="toggleProofVisibility(proof.id)"
                            >
                            <span class="truncate text-ink">{{ proof.originalFilename }}</span>
                          </label>
                          <span
                            class="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium"
                            :class="
                              selectedPublicProofIds.includes(proof.id)
                                ? 'bg-brand-soft text-brand-hover'
                                : 'bg-subtle text-ink-subtle'
                            "
                          >
                            <Globe v-if="selectedPublicProofIds.includes(proof.id)" class="h-3 w-3" />
                            <Lock v-else class="h-3 w-3" />
                            <span>{{ selectedPublicProofIds.includes(proof.id) ? 'Publik' : 'Privat' }}</span>
                          </span>
                        </li>
                      </ul>
                      <p v-else class="mt-2 text-xs text-danger">
                        Belum ditemukan berkas bukti penyerahan pada pengajuan ini.
                      </p>
                    </div>

                    <div>
                      <label for="verify-note" class="mb-1 block text-xs font-medium text-ink">
                        Catatan verifikasi
                        <span class="font-normal text-ink-subtle">(wajib jika meminta bukti ulang)</span>
                      </label>
                      <textarea
                        id="verify-note"
                        v-model="auditorNote"
                        rows="2"
                        placeholder="Tulis catatan verifikasi atau alasan permintaan unggah ulang bukti"
                        class="w-full rounded-lg border border-border bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-subtle focus:border-brand focus:bg-surface focus:outline-none"
                      />
                    </div>

                    <div class="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <button
                        type="button"
                        :disabled="adminStore.mutating"
                        class="inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-200 bg-surface px-3.5 py-2 text-xs font-medium text-warning hover:bg-warning-soft disabled:opacity-60"
                        @click="handleTransition('FUNDS_RELEASED')"
                      >
                        <RotateCcw class="h-3.5 w-3.5" />
                        <span>Minta bukti ulang</span>
                      </button>

                      <button
                        type="button"
                        :disabled="adminStore.mutating || handoverProofAttachments.length === 0"
                        class="inline-flex items-center justify-center gap-1.5 rounded-lg bg-verified px-4 py-2 text-xs font-medium text-white hover:opacity-90 disabled:opacity-60"
                        @click="handleConvert"
                      >
                        <Loader2 v-if="adminStore.mutating" class="h-3.5 w-3.5 animate-spin" />
                        <CheckCircle2 v-else class="h-3.5 w-3.5" />
                        <span>Verifikasi &amp; publikasikan</span>
                      </button>
                    </div>
                  </div>
                </section>

                <!-- Panel 2: Fund-Release Proof Status & Re-Verification (ALL FUNDS_RELEASED / PROOF_SUBMITTED / DISBURSED) -->
                <section
                  v-if="supportsFundReleaseReverify"
                  class="rounded-xl border border-border bg-surface p-5"
                >
                  <div class="flex items-start justify-between gap-3">
                    <div>
                      <h2 class="font-display text-sm font-semibold text-ink">
                        Bukti pencairan dana (Admin)
                      </h2>
                      <p class="mt-0.5 text-xs text-ink-muted">
                        Bukti pencairan dikirim ke akun pemohon secara privat melalui tautan sementara 15 menit.
                      </p>
                    </div>
                  </div>

                  <!-- Missing Warning for Skipped Historical Records (e.g. CSR-2026-0009) -->
                  <div
                    v-if="fundReleaseProofs.length === 0"
                    class="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-warning-soft px-3.5 py-2.5 text-xs text-amber-900"
                  >
                    <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                    <p>
                      Bukti pencairan dana belum terlampir pada riwayat ini. Unggah foto bukti pencairan agar arsip lengkap dan langsung tampil di akun pemohon.
                    </p>
                  </div>

                  <!-- Existing Fund Release Proof Files -->
                  <ul
                    v-else
                    class="mt-3 divide-y divide-border rounded-lg border border-border bg-canvas"
                  >
                    <li
                      v-for="proof in fundReleaseProofs"
                      :key="proof.id"
                      class="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                    >
                      <div class="min-w-0">
                        <p class="truncate font-medium text-ink">{{ proof.originalFilename }}</p>
                        <p class="text-[11px] text-ink-subtle tabular-nums">
                          {{ formatBytes(proof.sizeBytes) }} &middot; {{ formatDateTimeID(proof.createdAt) }}
                        </p>
                      </div>
                      <button
                        type="button"
                        :disabled="signingId === proof.id"
                        class="shrink-0 rounded-md border border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink hover:bg-subtle disabled:opacity-60"
                        @click="handleSignPreview(proof)"
                      >
                        {{ signingId === proof.id ? 'Membuka...' : 'Pratinjau' }}
                      </button>
                    </li>
                  </ul>

                  <!-- Toggle Re-verify Button -->
                  <div class="mt-3.5">
                    <button
                      type="button"
                      class="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-border bg-surface px-3.5 py-2 text-xs font-medium text-ink hover:bg-subtle"
                      @click="showReverifyForm = !showReverifyForm"
                    >
                      <RefreshCw class="h-3.5 w-3.5" />
                      <span>
                        {{
                          showReverifyForm
                            ? 'Tutup formulir verifikasi ulang'
                            : 'Verifikasi ulang foto bukti cair dana'
                        }}
                      </span>
                    </button>
                  </div>

                  <!-- Re-verify Upload Form -->
                  <form
                    v-if="showReverifyForm"
                    class="mt-4 space-y-3 border-t border-border pt-4"
                    @submit.prevent="handleReverifyFundReleaseProof"
                  >
                    <div
                      v-if="reverifyValidationError"
                      role="alert"
                      class="rounded-lg border border-red-200 bg-danger-soft px-3 py-2 text-xs font-medium text-danger"
                    >
                      {{ reverifyValidationError }}
                    </div>

                    <FileDropzone
                      v-model="reverifyProofPrimary"
                      label="Foto bukti cair dana *"
                      hint="Foto slip transfer / bukti pencairan dana (JPG, PNG, WebP, PDF · maks. 5 MB)"
                      accept=".jpg,.jpeg,.png,.webp,.pdf"
                      :max-size-mb="5"
                      :is-private="true"
                    />

                    <FileDropzone
                      v-model="reverifyProofSecondary"
                      label="Bukti tambahan (opsional)"
                      hint="Lampiran bukti pencairan tambahan (maks. 5 MB)"
                      accept=".jpg,.jpeg,.png,.webp,.pdf"
                      :max-size-mb="5"
                      :is-private="true"
                    />

                    <div>
                      <label for="reverify-note" class="mb-1 block text-xs font-medium text-ink">
                        Catatan verifikasi ulang (opsional)
                      </label>
                      <input
                        id="reverify-note"
                        v-model="reverifyNote"
                        type="text"
                        placeholder="Contoh: Verifikasi ulang bukti transfer bank tanggal 2 Des 2026"
                        class="w-full rounded-lg border border-border bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-subtle focus:border-brand focus:bg-surface focus:outline-none"
                      >
                    </div>

                    <button
                      type="submit"
                      :disabled="adminStore.mutating || reverifyProofFiles.length === 0"
                      class="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Loader2 v-if="adminStore.mutating" class="h-3.5 w-3.5 animate-spin" />
                      <Upload v-else class="h-3.5 w-3.5" />
                      <span>
                        {{
                          adminStore.mutating
                            ? 'Mengunggah bukti...'
                            : 'Simpan & kirim bukti cair ke pemohon'
                        }}
                      </span>
                    </button>
                  </form>
                </section>
              </aside>
            </div>
          </template>
        </div>
      </main>
    </div>
  </div>
</template>

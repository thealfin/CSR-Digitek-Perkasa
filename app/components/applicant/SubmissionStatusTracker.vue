<script setup lang="ts">
import {
  AlertTriangle,
  Banknote,
  Check,
  ExternalLink,
  FileText,
  Loader2,
  Lock,
  PencilLine,
  RotateCcw,
  Upload,
  XCircle,
} from 'lucide-vue-next'
import FileDropzone from '~/components/common/FileDropzone.vue'
import StatusBadge from '~/components/common/StatusBadge.vue'
import { useSubmissionStore } from '~/stores/submission'
import {
  CSR_CATEGORIES,
  SUBMISSION_STATUS_LABELS,
  type CsrMediaAttachmentDto,
  type CsrSubmissionDto,
  type SubmissionStatus,
} from '#shared/types/csr'
import {
  formatDateTimeID,
  formatNumberID,
  formatRupiah,
} from '#shared/utils/formatters'

const props = defineProps<{
  submission: CsrSubmissionDto
  signingAttachmentId?: string | null
  uploadingProof?: boolean
  uploadError?: string | null
}>()

const emit = defineEmits<{
  editDraft: [submission: CsrSubmissionDto]
  revise: [submission: CsrSubmissionDto]
  previewAttachment: [attachment: CsrMediaAttachmentDto]
  uploadHandoverProof: [payload: { submissionId: string; files: File[]; note: string }]
}>()

interface StepItem {
  key: string
  label: string
}

const STEPS: StepItem[] = [
  { key: 'DRAFT', label: 'Draf' },
  { key: 'SUBMITTED', label: 'Diajukan' },
  { key: 'UNDER_REVIEW', label: 'Ditinjau' },
  { key: 'REVISION_REQUESTED', label: 'Revisi' },
  { key: 'APPROVED', label: 'Disetujui' },
  { key: 'HANDOVER_PROOF', label: 'Bukti serah' },
  { key: 'DISBURSED', label: 'Tersalur' },
]

const statusOrder: Record<SubmissionStatus, number> = {
  DRAFT: 0,
  SUBMITTED: 1,
  UNDER_REVIEW: 2,
  REVISION_REQUESTED: 3,
  APPROVED: 4,
  FUNDS_RELEASED: 5,
  PROOF_SUBMITTED: 5,
  DISBURSED: 6,
  REJECTED: 2,
}

const currentIndex = computed(() => statusOrder[props.submission.status] ?? 0)
const isRejected = computed(() => props.submission.status === 'REJECTED')
const hadRevision = computed(
  () =>
    props.submission.status === 'REVISION_REQUESTED' ||
    props.submission.logs.some((l) => l.toStatus === 'REVISION_REQUESTED'),
)

function getStepState(step: StepItem, idx: number): 'done' | 'current' | 'skipped' | 'upcoming' | 'warning' {
  const status = props.submission.status

  if (isRejected.value) {
    if (idx < 2) return 'done'
    if (idx === 2) return 'current'
    return 'upcoming'
  }

  if (step.key === 'REVISION_REQUESTED') {
    if (status === 'REVISION_REQUESTED') return 'warning'
    if (currentIndex.value > 3) {
      return hadRevision.value ? 'done' : 'skipped'
    }
    return 'upcoming'
  }

  if (step.key === 'HANDOVER_PROOF') {
    if (status === 'FUNDS_RELEASED') return 'warning'
    if (status === 'PROOF_SUBMITTED') return 'current'
    if (idx < currentIndex.value) return 'done'
    return 'upcoming'
  }

  if (status === step.key) return 'current'
  if (idx < currentIndex.value) return 'done'
  return 'upcoming'
}

const categoryMeta = computed(() => CSR_CATEGORIES[props.submission.categoryCode])
const statusMeta = computed(() => SUBMISSION_STATUS_LABELS[props.submission.status])

const chronologicalLogs = computed(() =>
  [...props.submission.logs].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  ),
)

const attachmentKindLabels: Record<string, string> = {
  PROPOSAL: 'Proposal',
  FIELD_PHOTO: 'Foto lapangan',
  IDENTITY_DOC: 'Identitas / legalitas',
  FUND_RELEASE_PROOF: 'Bukti pencairan dana (Tim CSR)',
  HANDOVER_PROOF: 'Bukti penyerahan bantuan',
  PUBLIC_DOC: 'Dokumen publik',
}

const submissionStore = useSubmissionStore()

const fundReleaseProofs = computed(() =>
  props.submission.attachments.filter((att) => att.kind === 'FUND_RELEASE_PROOF'),
)

const applicantAttachments = computed(() =>
  props.submission.attachments.filter((att) => att.kind !== 'FUND_RELEASE_PROOF'),
)

const bankInfo = computed(() => {
  const meta = props.submission.categoryMetadata ?? {}
  const payoutMethod = meta.payoutMethod === 'EWALLET' ? 'EWALLET' : 'BANK'
  const bankName = typeof meta.bankName === 'string' ? meta.bankName.trim() : ''
  const bankAccountNumber =
    typeof meta.bankAccountNumber === 'string' ? meta.bankAccountNumber.trim() : ''
  const bankAccountHolder =
    typeof meta.bankAccountHolder === 'string' ? meta.bankAccountHolder.trim() : ''
  if (!bankName && !bankAccountNumber && !bankAccountHolder) return null
  return { payoutMethod, bankName, bankAccountNumber, bankAccountHolder }
})

const signingFundProofId = ref<string | null>(null)
const fundProofSignedMap = ref<Record<string, { url: string; expiresAt: string }>>({})
const activeFundProofPreviewId = ref<string | null>(null)
const fundProofSignError = ref<string | null>(null)

function isImageMime(mime: string): boolean {
  return mime.startsWith('image/')
}

function isPdfMime(mime: string): boolean {
  return mime === 'application/pdf'
}

async function handleSignFundReleaseProof(att: CsrMediaAttachmentDto, silent = false) {
  if (!silent) fundProofSignError.value = null
  signingFundProofId.value = att.id
  try {
    const signed = await submissionStore.requestSignedUrl(att.id)
    fundProofSignedMap.value = {
      ...fundProofSignedMap.value,
      [att.id]: { url: signed.url, expiresAt: signed.expiresAt },
    }
    activeFundProofPreviewId.value = att.id
  } catch {
    if (!silent) {
      fundProofSignError.value = `Gagal membuka pratinjau bukti pencairan "${att.originalFilename}".`
    }
  } finally {
    if (signingFundProofId.value === att.id) {
      signingFundProofId.value = null
    }
  }
}

async function autoLoadFundReleaseProofPreviews() {
  if (!import.meta.client) return
  const proofs = fundReleaseProofs.value
  if (proofs.length === 0) return
  for (const proof of proofs) {
    if (!fundProofSignedMap.value[proof.id]) {
      await handleSignFundReleaseProof(proof, true)
    }
  }
}

watch(
  () => [props.submission.id, fundReleaseProofs.value.map((p) => p.id).join(',')],
  () => {
    void autoLoadFundReleaseProofPreviews()
  },
  { immediate: true },
)

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB'
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

// Handover proof upload state (only active when status === 'FUNDS_RELEASED')
const primaryProofFile = ref<File | null>(null)
const secondaryProofFile = ref<File | null>(null)
const handoverNote = ref('')
const localProofError = ref<string | null>(null)

watch(
  () => [props.submission.id, props.submission.status],
  () => {
    primaryProofFile.value = null
    secondaryProofFile.value = null
    handoverNote.value = ''
    localProofError.value = null
    fundProofSignedMap.value = {}
    activeFundProofPreviewId.value = null
    fundProofSignError.value = null
  },
)

function handleSubmitHandoverProof() {
  localProofError.value = null
  const files = [primaryProofFile.value, secondaryProofFile.value].filter(
    (f): f is File => Boolean(f),
  )
  if (files.length === 0) {
    localProofError.value = 'Lampirkan minimal 1 berkas bukti penyerahan bantuan (foto atau berita acara PDF).'
    return
  }

  emit('uploadHandoverProof', {
    submissionId: props.submission.id,
    files,
    note: handoverNote.value.trim(),
  })
}
</script>

<template>
  <section class="min-w-0 overflow-hidden rounded-xl border border-border bg-surface p-5 sm:p-6">
    <!-- Header -->
    <div class="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-start sm:justify-between">
      <div class="min-w-0 flex-1 space-y-1.5">
        <div class="flex flex-wrap items-center gap-2">
          <code class="rounded border border-border bg-canvas px-2 py-0.5 font-mono text-xs text-ink">
            {{ submission.submissionCode }}
          </code>
          <StatusBadge :status="submission.status" />
          <span class="text-xs text-ink-subtle">{{ categoryMeta.shortLabel }}</span>
        </div>
        <h2 class="break-words font-display text-lg font-semibold text-ink">
          {{ submission.title }}
        </h2>
        <p class="text-xs text-ink-muted">
          {{ submission.organizationName }} &middot; {{ submission.region }}
        </p>
      </div>

      <div class="shrink-0">
        <button
          v-if="submission.status === 'DRAFT'"
          type="button"
          class="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3.5 py-2 text-xs font-medium text-white hover:bg-brand-hover"
          @click="emit('editDraft', submission)"
        >
          <PencilLine class="h-3.5 w-3.5" />
          <span>Lanjutkan draf</span>
        </button>
        <button
          v-if="submission.status === 'REVISION_REQUESTED'"
          type="button"
          class="inline-flex items-center gap-1.5 rounded-lg bg-warning px-3.5 py-2 text-xs font-medium text-white hover:opacity-90"
          @click="emit('revise', submission)"
        >
          <RotateCcw class="h-3.5 w-3.5" />
          <span>Perbaiki &amp; kirim ulang</span>
        </button>
      </div>
    </div>

    <!-- Key Numbers -->
    <dl class="mt-4 grid grid-cols-1 gap-4 border-b border-border pb-5 sm:grid-cols-3">
      <div>
        <dt class="text-xs text-ink-subtle">Estimasi anggaran</dt>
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
      <div>
        <dt class="text-xs text-ink-subtle">Pembaruan terakhir</dt>
        <dd class="mt-0.5 text-sm text-ink tabular-nums">
          {{ formatDateTimeID(submission.updatedAt) }}
        </dd>
      </div>
    </dl>

    <!-- Destination Bank Account Summary -->
    <div
      v-if="bankInfo"
      class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-navy-800/15 bg-navy-900/[0.03] px-4 py-3 text-xs"
    >
      <div>
        <span class="font-medium text-ink-subtle">
          {{ bankInfo.payoutMethod === 'EWALLET' ? 'E-Wallet tujuan pencairan:' : 'Rekening tujuan pencairan:' }}
        </span>
        <span class="ml-1.5 font-semibold text-navy-900">{{ bankInfo.bankName }}</span>
        <span class="mx-1.5 text-ink-subtle">&middot;</span>
        <span class="font-mono font-semibold text-navy-900 tabular-nums">{{ bankInfo.bankAccountNumber }}</span>
        <span v-if="bankInfo.bankAccountHolder" class="ml-1.5 text-ink-muted">
          (a.n. {{ bankInfo.bankAccountHolder }})
        </span>
      </div>
      <span class="inline-flex items-center gap-1 text-[11px] text-ink-subtle">
        <Lock class="h-3 w-3" /> Privat (UU PDP)
      </span>
    </div>

    <!-- 7-Step Progress -->
    <div class="mt-5">
      <div class="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h3 class="text-xs font-medium text-ink">Tahapan pemeriksaan &amp; penyaluran</h3>
        <p class="text-xs text-ink-muted">{{ statusMeta.description }}</p>
      </div>

      <div class="overflow-x-auto pb-1">
        <ol class="grid min-w-[490px] grid-cols-7 gap-1 sm:min-w-0">
          <li
            v-for="(step, idx) in STEPS"
            :key="step.key"
            class="relative flex flex-col items-center text-center"
          >
            <div
              v-if="idx < STEPS.length - 1"
              class="absolute top-3.5 left-1/2 h-px w-full -translate-y-1/2"
              :class="!isRejected && idx < currentIndex ? 'bg-verified' : 'bg-border'"
            />

            <div
              class="relative z-10 flex h-7 w-7 items-center justify-center rounded-full border text-xs font-medium"
              :class="{
                'border-verified bg-verified text-white': getStepState(step, idx) === 'done',
                'border-brand bg-brand text-white': getStepState(step, idx) === 'current' && !isRejected,
                'border-danger bg-danger text-white': getStepState(step, idx) === 'current' && isRejected,
                'border-warning bg-warning text-white': getStepState(step, idx) === 'warning',
                'border-dashed border-border bg-canvas text-ink-subtle': getStepState(step, idx) === 'skipped',
                'border-border bg-surface text-ink-subtle': getStepState(step, idx) === 'upcoming',
              }"
            >
              <Check v-if="getStepState(step, idx) === 'done'" class="h-3.5 w-3.5" />
              <AlertTriangle v-else-if="getStepState(step, idx) === 'warning'" class="h-3.5 w-3.5" />
              <XCircle v-else-if="getStepState(step, idx) === 'current' && isRejected" class="h-3.5 w-3.5" />
              <span v-else class="tabular-nums">{{ idx + 1 }}</span>
            </div>

            <span
              class="mt-1.5 text-[11px] font-medium leading-tight"
              :class="{
                'text-ink': getStepState(step, idx) === 'done' || getStepState(step, idx) === 'current',
                'text-warning': getStepState(step, idx) === 'warning',
                'text-ink-subtle': getStepState(step, idx) === 'upcoming' || getStepState(step, idx) === 'skipped',
              }"
            >
              {{ step.label }}
            </span>
          </li>
        </ol>
      </div>
    </div>

    <!-- Contextual Note -->
    <div
      v-if="submission.adminNote || submission.status === 'DISBURSED' || submission.status === 'PROOF_SUBMITTED'"
      class="mt-5 rounded-lg border px-4 py-3 text-xs leading-relaxed"
      :class="
        submission.status === 'REVISION_REQUESTED' || submission.status === 'FUNDS_RELEASED'
          ? 'border-amber-200 bg-warning-soft text-amber-900'
          : submission.status === 'REJECTED'
            ? 'border-red-200 bg-danger-soft text-red-900'
            : submission.status === 'DISBURSED'
              ? 'border-emerald-200 bg-verified-soft text-emerald-900'
              : submission.status === 'PROOF_SUBMITTED'
                ? 'border-brand-border bg-brand-soft text-ink'
                : 'border-border bg-canvas text-ink-muted'
      "
    >
      <p class="font-medium text-ink">
        {{
          submission.status === 'REVISION_REQUESTED'
            ? 'Catatan perbaikan dari Tim CSR'
            : submission.status === 'FUNDS_RELEASED'
              ? 'Dana telah dicairkan — unggah bukti serah terima'
              : submission.status === 'PROOF_SUBMITTED'
                ? 'Bukti serah terima sedang diperiksa'
                : submission.status === 'REJECTED'
                  ? 'Keterangan keputusan Tim CSR'
                  : submission.status === 'DISBURSED'
                    ? 'Penyaluran selesai diverifikasi'
                    : 'Catatan Tim CSR'
        }}
      </p>
      <p class="mt-1">
        {{
          submission.adminNote ||
            (submission.status === 'PROOF_SUBMITTED'
              ? 'Bukti penyerahan bantuan telah kami terima. Tim CSR sedang memeriksanya sebelum mencatat penyaluran ke laporan publik.'
              : 'Realisasi bantuan telah dicatat di laporan penyaluran publik PT. Digital Teknologi Perkasa.')
        }}
      </p>
      <NuxtLink
        v-if="submission.status === 'DISBURSED'"
        to="/program-csr"
        class="mt-2 inline-flex items-center gap-1 font-medium text-verified hover:underline"
      >
        <span>Lihat di laporan publik</span>
        <ExternalLink class="h-3.5 w-3.5" />
      </NuxtLink>
    </div>

    <!-- Fund-Release Proof from Admin Tim CSR (Auto-previewed) -->
    <div
      v-if="fundReleaseProofs.length > 0 || submission.status === 'FUNDS_RELEASED'"
      class="mt-5 rounded-xl border border-emerald-200 border-t-2 border-t-verified bg-verified-soft/40 p-4 sm:p-5"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <Banknote class="h-4 w-4 shrink-0 text-verified" />
          <h3 class="font-display text-sm font-semibold text-navy-900">
            Bukti pencairan / transfer dana dari Tim CSR
          </h3>
        </div>
        <span class="font-mono text-[11px] text-ink-subtle">Tautan sementara · 15 mnt</span>
      </div>

      <div
        v-if="fundProofSignError"
        class="mt-3 rounded-lg border border-red-200 bg-danger-soft px-3 py-2 text-xs text-danger"
      >
        {{ fundProofSignError }}
      </div>

      <p v-if="fundReleaseProofs.length === 0" class="mt-2 text-xs text-ink-muted">
        Tim CSR belum melampirkan bukti pencairan dana untuk permohonan ini. Bukti transfer akan langsung tampil di sini segera setelah diunggah.
      </p>

      <div v-else class="mt-3 space-y-3">
        <div
          v-for="proof in fundReleaseProofs"
          :key="proof.id"
          class="rounded-lg border border-border bg-surface p-3.5"
        >
          <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div class="flex min-w-0 items-start gap-2.5">
              <FileText class="mt-0.5 h-4 w-4 shrink-0 text-verified" />
              <div class="min-w-0">
                <p class="truncate text-xs font-semibold text-navy-900">
                  {{ proof.originalFilename }}
                </p>
                <p class="flex flex-wrap items-center gap-1.5 text-[11px] text-ink-subtle tabular-nums">
                  <span>{{ formatBytes(proof.sizeBytes) }}</span>
                  <span>&middot;</span>
                  <span>{{ formatDateTimeID(proof.createdAt) }}</span>
                  <span>&middot;</span>
                  <span class="inline-flex items-center gap-0.5"><Lock class="h-3 w-3" /> Privat</span>
                </p>
              </div>
            </div>

            <div class="flex shrink-0 items-center gap-2">
              <a
                v-if="fundProofSignedMap[proof.id]"
                :href="fundProofSignedMap[proof.id]!.url"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex items-center gap-1 rounded-lg bg-navy-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-navy-900"
              >
                <span>Buka ukuran penuh</span>
                <ExternalLink class="h-3.5 w-3.5" />
              </a>
              <button
                v-else
                type="button"
                :disabled="signingFundProofId === proof.id"
                class="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-border bg-canvas px-3 py-1.5 text-xs font-medium text-ink hover:bg-subtle disabled:opacity-60"
                @click="handleSignFundReleaseProof(proof)"
              >
                <Loader2 v-if="signingFundProofId === proof.id" class="h-3.5 w-3.5 animate-spin" />
                <Lock v-else class="h-3.5 w-3.5 text-ink-subtle" />
                <span>Muat pratinjau</span>
              </button>
            </div>
          </div>

          <div
            v-if="fundProofSignedMap[proof.id]"
            class="mt-3 overflow-hidden rounded-lg border border-border bg-canvas"
          >
            <img
              v-if="isImageMime(proof.mimeType)"
              :src="fundProofSignedMap[proof.id]!.url"
              :alt="proof.originalFilename"
              class="max-h-80 w-full bg-surface object-contain"
            >
            <iframe
              v-else-if="isPdfMime(proof.mimeType)"
              :src="fundProofSignedMap[proof.id]!.url"
              :title="proof.originalFilename"
              class="h-80 w-full border-0 bg-surface"
            />
            <div v-else class="p-4 text-center text-xs text-ink-muted">
              Gunakan tombol Buka ukuran penuh untuk melihat dokumen ini.
            </div>
            <div class="flex items-center justify-between border-t border-border px-3 py-1.5 text-[11px] text-ink-subtle tabular-nums">
              <span>Tautan aman aktif hingga {{ formatDateTimeID(fundProofSignedMap[proof.id]!.expiresAt) }}</span>
              <button
                type="button"
                class="font-medium text-navy-900 hover:underline"
                @click="handleSignFundReleaseProof(proof)"
              >
                Perbarui tautan
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Mandatory Handover Proof Upload Panel (only when FUNDS_RELEASED) -->
    <form
      v-if="submission.status === 'FUNDS_RELEASED'"
      class="mt-5 space-y-4 rounded-xl border border-border bg-canvas p-4 sm:p-5"
      @submit.prevent="handleSubmitHandoverProof"
    >
      <div>
        <h3 class="font-display text-sm font-semibold text-ink">
          Unggah bukti serah terima bantuan
        </h3>
        <p class="mt-1 text-xs text-ink-muted">
          Bantuan baru dicatat tersalurkan setelah Anda melampirkan bukti penyerahan kepada penerima manfaat dan diperiksa oleh Tim CSR.
        </p>
      </div>

      <div
        v-if="localProofError || uploadError"
        role="alert"
        class="rounded-lg border border-red-200 bg-danger-soft px-3.5 py-2.5 text-xs text-danger"
      >
        {{ localProofError || uploadError }}
      </div>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FileDropzone
          v-model="primaryProofFile"
          label="Bukti penyerahan utama *"
          hint="Foto serah terima atau berita acara PDF (maks. 5 MB)"
          accept=".jpg,.jpeg,.png,.webp,.pdf"
          capture="environment"
          :max-size-mb="5"
          :is-private="true"
        />

        <FileDropzone
          v-model="secondaryProofFile"
          label="Bukti tambahan (opsional)"
          hint="Foto dokumentasi tambahan atau kuitansi PDF (maks. 5 MB)"
          accept=".jpg,.jpeg,.png,.webp,.pdf"
          capture="environment"
          :max-size-mb="5"
          :is-private="true"
        />
      </div>

      <div>
        <label for="handover-note" class="mb-1 block text-xs font-medium text-ink">
          Catatan penyerahan (opsional)
        </label>
        <input
          id="handover-note"
          v-model="handoverNote"
          type="text"
          placeholder="Contoh: Bantuan telah disalurkan kepada 300 penerima di halaman pesantren"
          class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none"
        >
      </div>

      <div class="flex items-center justify-between gap-3">
        <p class="text-[11px] text-ink-subtle">
          Berkas disimpan privat secara bawaan. Tim CSR menentukan dokumentasi yang layak ditampilkan di laporan publik.
        </p>
        <button
          type="submit"
          :disabled="uploadingProof"
          class="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white hover:bg-brand-hover disabled:opacity-60"
        >
          <Loader2 v-if="uploadingProof" class="h-3.5 w-3.5 animate-spin" />
          <Upload v-else class="h-3.5 w-3.5" />
          <span>{{ uploadingProof ? 'Mengunggah...' : 'Kirim bukti penyerahan' }}</span>
        </button>
      </div>
    </form>

    <!-- Attachments -->
    <div class="mt-6 border-t border-border pt-5">
      <h3 class="text-xs font-medium text-ink">
        Dokumen terlampir ({{ applicantAttachments.length }})
      </h3>
      <p v-if="applicantAttachments.length === 0" class="mt-2 text-xs text-ink-subtle">
        Belum ada dokumen yang diunggah.
      </p>
      <ul v-else class="mt-2.5 divide-y divide-border rounded-lg border border-border bg-canvas">
        <li
          v-for="att in applicantAttachments"
          :key="att.id"
          class="flex items-center justify-between gap-3 px-3.5 py-2.5"
        >
          <div class="flex min-w-0 items-center gap-2.5">
            <FileText class="h-4 w-4 shrink-0 text-ink-subtle" />
            <div class="min-w-0">
              <p class="truncate text-xs font-medium text-ink">{{ att.originalFilename }}</p>
              <p class="flex items-center gap-1.5 text-[11px] text-ink-subtle tabular-nums">
                <span>{{ attachmentKindLabels[att.kind] || att.kind }}</span>
                <span>&middot;</span>
                <span>{{ formatBytes(att.sizeBytes) }}</span>
                <template v-if="att.visibility === 'PRIVATE'">
                  <span>&middot;</span>
                  <span class="inline-flex items-center gap-0.5"><Lock class="h-3 w-3" /> Privat</span>
                </template>
              </p>
            </div>
          </div>
          <button
            type="button"
            :disabled="signingAttachmentId === att.id"
            class="shrink-0 rounded-md border border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink hover:bg-subtle disabled:opacity-50"
            @click="emit('previewAttachment', att)"
          >
            {{ signingAttachmentId === att.id ? 'Membuka...' : 'Buka' }}
          </button>
        </li>
      </ul>
    </div>

    <!-- Audit Trail -->
    <div class="mt-6 border-t border-border pt-5">
      <h3 class="text-xs font-medium text-ink">
        Riwayat status ({{ chronologicalLogs.length }})
      </h3>
      <ol v-if="chronologicalLogs.length > 0" class="mt-3 space-y-3">
        <li
          v-for="log in chronologicalLogs"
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
          <p v-if="log.note" class="mt-1 text-ink-muted">
            {{ log.note }}
          </p>
        </li>
      </ol>
      <p v-else class="mt-2 text-xs text-ink-subtle">
        Belum ada catatan riwayat perubahan status.
      </p>
    </div>
  </section>
</template>

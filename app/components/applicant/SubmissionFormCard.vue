<script setup lang="ts">
import { AlertTriangle, HardDrive, Loader2, Save, Send, Trash2, WifiOff } from 'lucide-vue-next'
import FileDropzone from '~/components/common/FileDropzone.vue'
import {
  clearOfflineSubmissionDraft,
  loadOfflineSubmissionDraft,
  saveOfflineSubmissionDraft,
} from '~/composables/useOfflineSubmissionDraft'
import {
  APPLICANT_SUBMISSION_CATEGORIES,
  CSR_CATEGORIES,
  EDUCATION_LEVELS,
  EDUCATION_LEVEL_LABELS,
  QUANTITY_ENABLED_SUBMISSION_CATEGORIES,
  SCHOLARSHIP_FUNDING_LABELS,
  type CsrCategoryCode,
  type CsrSubmissionDto,
  type EducationLevel,
  type ScholarshipFundingType,
} from '#shared/types/csr'
import { formatDateTimeID, formatIdrInput, terbilangRupiah } from '#shared/utils/formatters'
import type { SubmissionFormPayload } from '~/stores/submission'

const props = withDefaults(
  defineProps<{
    editingSubmission?: CsrSubmissionDto | null
    defaultOrganizationName?: string
    userId?: string
    isOnline?: boolean
    submitting?: boolean
    errorMessage?: string | null
  }>(),
  {
    editingSubmission: null,
    defaultOrganizationName: '',
    userId: '',
    isOnline: true,
    submitting: false,
    errorMessage: null,
  },
)

const emit = defineEmits<{
  submitForm: [payload: SubmissionFormPayload, editingId?: string]
  cancelEdit: []
}>()

const isEditMode = computed(() => Boolean(props.editingSubmission))
const isReviseMode = computed(() => props.editingSubmission?.status === 'REVISION_REQUESTED')

const form = reactive({
  categoryCode: 'SARPRAS_ASSET' as CsrCategoryCode,
  organizationName: '',
  title: '',
  description: '',
  region: '',
  fullAddress: '',
  requestedAmountIdr: 0,
  requestedQuantity: null as number | null,
  targetBeneficiaries: null as number | null,
  beneficiaryGroup: '',
  revisionNote: '',
  scholarshipEducationLevel: 'S1' as EducationLevel,
  scholarshipUniversityName: '',
  scholarshipStudyProgram: '',
  scholarshipFundingType: 'PER_SEMESTER' as ScholarshipFundingType,
  scholarshipSemesterCount: null as number | null,
  payoutMethod: 'BANK' as 'BANK' | 'EWALLET',
  bankName: '',
  bankAccountNumber: '',
  bankAccountHolder: '',
})

const proposalFile = ref<File | null>(null)
const fieldPhotoFile = ref<File | null>(null)
const identityDocFile = ref<File | null>(null)
const validationError = ref<string | null>(null)
const formattedBudget = ref('')
const localDraftSavedAt = ref<string | null>(null)
const isHydrating = ref(false)
let draftSaveTimer: ReturnType<typeof setTimeout> | null = null

const budgetTerbilang = computed(() => terbilangRupiah(form.requestedAmountIdr))

function onBudgetInput(event: Event) {
  const target = event.target as HTMLInputElement
  const { display, numericValue } = formatIdrInput(target.value)
  formattedBudget.value = display
  form.requestedAmountIdr = numericValue
  if (target.value !== display) {
    target.value = display
  }
}

function findExistingFilename(kind: 'PROPOSAL' | 'FIELD_PHOTO' | 'IDENTITY_DOC'): string | undefined {
  const att = props.editingSubmission?.attachments.find((a) => a.kind === kind)
  return att?.originalFilename
}

function resetBlankForm() {
  form.categoryCode = 'SARPRAS_ASSET'
  form.organizationName = props.defaultOrganizationName || ''
  form.title = ''
  form.description = ''
  form.region = ''
  form.fullAddress = ''
  form.requestedAmountIdr = 0
  formattedBudget.value = ''
  form.requestedQuantity = null
  form.targetBeneficiaries = null
  form.beneficiaryGroup = ''
  form.revisionNote = ''
  form.scholarshipEducationLevel = 'S1'
  form.scholarshipUniversityName = ''
  form.scholarshipStudyProgram = ''
  form.scholarshipFundingType = 'PER_SEMESTER'
  form.scholarshipSemesterCount = null
  form.payoutMethod = 'BANK'
  form.bankName = ''
  form.bankAccountNumber = ''
  form.bankAccountHolder = ''
  proposalFile.value = null
  fieldPhotoFile.value = null
  identityDocFile.value = null
}

function hasDraftContent(): boolean {
  return Boolean(
    form.title.trim() ||
      form.description.trim() ||
      form.region.trim() ||
      form.fullAddress.trim() ||
      form.requestedAmountIdr > 0 ||
      form.beneficiaryGroup.trim() ||
      form.bankName.trim() ||
      form.bankAccountNumber.trim() ||
      form.bankAccountHolder.trim() ||
      proposalFile.value ||
      fieldPhotoFile.value ||
      identityDocFile.value,
  )
}

async function hydrateForm() {
  isHydrating.value = true
  validationError.value = null
  localDraftSavedAt.value = null
  proposalFile.value = null
  fieldPhotoFile.value = null
  identityDocFile.value = null

  try {
    if (props.editingSubmission) {
      const s = props.editingSubmission
      form.categoryCode = s.categoryCode
      form.organizationName = s.organizationName || props.defaultOrganizationName || ''
      form.title = s.title
      form.description = s.background
      form.region = s.region
      form.fullAddress = s.location
      form.requestedAmountIdr = s.requestedAmountIdr
      formattedBudget.value = s.requestedAmountIdr > 0 ? formatIdrInput(String(s.requestedAmountIdr)).display : ''
      form.requestedQuantity = s.requestedQuantity || 1
      form.targetBeneficiaries = s.targetBeneficiaries || 1
      form.beneficiaryGroup = String(
        (s.categoryMetadata?.beneficiaryGroup as string | undefined) || '',
      )
      form.scholarshipEducationLevel = (
        ['D3', 'D4', 'S1', 'S2', 'S3'].includes(String(s.categoryMetadata?.educationLevel || ''))
          ? s.categoryMetadata.educationLevel
          : 'S1'
      ) as EducationLevel
      form.scholarshipUniversityName = String(
        (s.categoryMetadata?.universityName as string | undefined) || '',
      )
      form.scholarshipStudyProgram = String(
        (s.categoryMetadata?.studyProgram as string | undefined) || '',
      )
      form.scholarshipFundingType = (
        s.categoryMetadata?.fundingType === 'LUMP_SUM' ? 'LUMP_SUM' : 'PER_SEMESTER'
      ) as ScholarshipFundingType
      form.scholarshipSemesterCount = Math.max(
        1,
        Number(s.categoryMetadata?.semesterCount || 2) || 1,
      )
      form.payoutMethod = s.categoryMetadata?.payoutMethod === 'EWALLET' ? 'EWALLET' : 'BANK'
      form.bankName = String((s.categoryMetadata?.bankName as string | undefined) || '')
      form.bankAccountNumber = String(
        (s.categoryMetadata?.bankAccountNumber as string | undefined) || '',
      )
      form.bankAccountHolder = String(
        (s.categoryMetadata?.bankAccountHolder as string | undefined) || '',
      )
      form.revisionNote = ''
      return
    }

    resetBlankForm()

    if (import.meta.client && props.userId) {
      const saved = await loadOfflineSubmissionDraft(props.userId)
      if (saved) {
        form.categoryCode = APPLICANT_SUBMISSION_CATEGORIES.includes(saved.form.categoryCode)
          ? saved.form.categoryCode
          : 'SARPRAS_ASSET'
        form.organizationName = saved.form.organizationName || props.defaultOrganizationName || ''
        form.title = saved.form.title
        form.description = saved.form.description
        form.region = saved.form.region
        form.fullAddress = saved.form.fullAddress
        form.requestedAmountIdr = saved.form.requestedAmountIdr
        formattedBudget.value =
          saved.form.requestedAmountIdr > 0
            ? formatIdrInput(String(saved.form.requestedAmountIdr)).display
            : ''
        form.requestedQuantity = saved.form.requestedQuantity > 0 ? saved.form.requestedQuantity : null
        form.targetBeneficiaries = saved.form.targetBeneficiaries > 0 ? saved.form.targetBeneficiaries : null
        form.beneficiaryGroup = saved.form.beneficiaryGroup
        form.scholarshipEducationLevel = saved.form.scholarshipEducationLevel || 'S1'
        form.scholarshipUniversityName = saved.form.scholarshipUniversityName || ''
        form.scholarshipStudyProgram = saved.form.scholarshipStudyProgram || ''
        form.scholarshipFundingType = saved.form.scholarshipFundingType || 'PER_SEMESTER'
        form.scholarshipSemesterCount =
          saved.form.scholarshipSemesterCount && saved.form.scholarshipSemesterCount > 0
            ? saved.form.scholarshipSemesterCount
            : null
        form.payoutMethod = saved.form.payoutMethod === 'EWALLET' ? 'EWALLET' : 'BANK'
        form.bankName = saved.form.bankName || ''
        form.bankAccountNumber = saved.form.bankAccountNumber || ''
        form.bankAccountHolder = saved.form.bankAccountHolder || ''
        proposalFile.value = saved.proposalFile ?? null
        fieldPhotoFile.value = saved.fieldPhotoFile ?? null
        identityDocFile.value = saved.identityDocFile ?? null
        localDraftSavedAt.value = saved.updatedAt
      }
    }
  } finally {
    isHydrating.value = false
  }
}

function scheduleLocalDraftSave() {
  if (!import.meta.client || isEditMode.value || !props.userId || isHydrating.value) return
  if (draftSaveTimer) clearTimeout(draftSaveTimer)

  draftSaveTimer = setTimeout(async () => {
    if (!props.userId || isEditMode.value) return
    if (!hasDraftContent()) {
      return
    }
    const updatedAt = new Date().toISOString()
    const ok = await saveOfflineSubmissionDraft({
      userId: props.userId,
      form: {
        categoryCode: form.categoryCode,
        organizationName: form.organizationName,
        title: form.title,
        description: form.description,
        region: form.region,
        fullAddress: form.fullAddress,
        requestedAmountIdr: form.requestedAmountIdr,
        requestedQuantity: Number(form.requestedQuantity) || 0,
        targetBeneficiaries: Number(form.targetBeneficiaries) || 0,
        beneficiaryGroup: form.beneficiaryGroup,
        scholarshipEducationLevel: form.scholarshipEducationLevel,
        scholarshipUniversityName: form.scholarshipUniversityName,
        scholarshipStudyProgram: form.scholarshipStudyProgram,
        scholarshipFundingType: form.scholarshipFundingType,
        scholarshipSemesterCount: Number(form.scholarshipSemesterCount) || 0,
        payoutMethod: form.payoutMethod,
        bankName: form.bankName,
        bankAccountNumber: form.bankAccountNumber,
        bankAccountHolder: form.bankAccountHolder,
      },
      proposalFile: proposalFile.value,
      fieldPhotoFile: fieldPhotoFile.value,
      identityDocFile: identityDocFile.value,
      updatedAt,
    })
    if (ok) {
      localDraftSavedAt.value = updatedAt
    }
  }, 450)
}

async function handleClearLocalDraft() {
  if (draftSaveTimer) {
    clearTimeout(draftSaveTimer)
    draftSaveTimer = null
  }
  if (props.userId) {
    await clearOfflineSubmissionDraft(props.userId)
  }
  isHydrating.value = true
  resetBlankForm()
  localDraftSavedAt.value = null
  isHydrating.value = false
}

onBeforeUnmount(() => {
  if (draftSaveTimer) {
    clearTimeout(draftSaveTimer)
  }
})

watch(
  () => [props.editingSubmission?.id, props.editingSubmission?.updatedAt, props.defaultOrganizationName, props.userId],
  () => {
    void hydrateForm()
  },
  { immediate: true },
)

watch(
  () => [
    form.categoryCode,
    form.organizationName,
    form.title,
    form.description,
    form.region,
    form.fullAddress,
    form.requestedAmountIdr,
    form.requestedQuantity,
    form.targetBeneficiaries,
    form.beneficiaryGroup,
    form.scholarshipEducationLevel,
    form.scholarshipUniversityName,
    form.scholarshipStudyProgram,
    form.scholarshipFundingType,
    form.scholarshipSemesterCount,
    form.payoutMethod,
    form.bankName,
    form.bankAccountNumber,
    form.bankAccountHolder,
    proposalFile.value,
    fieldPhotoFile.value,
    identityDocFile.value,
  ],
  () => {
    scheduleLocalDraftSave()
  },
)

const selectedCategoryMeta = computed(() => CSR_CATEGORIES[form.categoryCode])
const showQuantityField = computed(() =>
  QUANTITY_ENABLED_SUBMISSION_CATEGORIES.includes(form.categoryCode),
)

function validateClient(submitNow: boolean): boolean {
  validationError.value = null
  if (form.organizationName.trim().length < 2) {
    validationError.value = 'Nama lembaga / komunitas / pemohon minimal 2 karakter.'
    return false
  }
  if (form.title.trim().length < 5) {
    validationError.value = 'Judul pengajuan minimal 5 karakter.'
    return false
  }
  if (form.description.trim().length < 20) {
    validationError.value = 'Deskripsi latar belakang & kebutuhan minimal 20 karakter.'
    return false
  }
  if (form.region.trim().length < 2) {
    validationError.value = 'Wilayah / Kota wajib diisi.'
    return false
  }
  if (form.fullAddress.trim().length < 5) {
    validationError.value = 'Alamat lengkap lokasi penyaluran minimal 5 karakter.'
    return false
  }
  if (!Number.isFinite(Number(form.targetBeneficiaries)) || Number(form.targetBeneficiaries) < 1) {
    validationError.value = 'Target penerima manfaat minimal 1 orang.'
    return false
  }
  if (submitNow) {
    const isEwallet = form.payoutMethod === 'EWALLET'
    if (form.bankName.trim().length < 2) {
      validationError.value = isEwallet
        ? 'Nama e-wallet tujuan pencairan wajib diisi.'
        : 'Nama bank tujuan pencairan wajib diisi.'
      return false
    }
    const cleanAccount = form.bankAccountNumber.replace(/[\s-]/g, '')
    if (!/^[0-9]{6,24}$/.test(cleanAccount)) {
      validationError.value = isEwallet
        ? 'Nomor e-wallet / HP tujuan wajib diisi (6–24 digit angka).'
        : 'Nomor rekening tujuan wajib diisi (6–24 digit angka).'
      return false
    }
    if (form.bankAccountHolder.trim().length < 2) {
      validationError.value = isEwallet
        ? 'Nama pemilik akun e-wallet wajib diisi.'
        : 'Nama pemilik rekening tujuan wajib diisi.'
      return false
    }
  }
  return true
}

function handleAction(submitNow: boolean) {
  if (!validateClient(submitNow)) return

  const categoryMetadata: Record<string, unknown> = {}
  if (form.bankName.trim() || form.bankAccountNumber.trim() || form.bankAccountHolder.trim()) {
    categoryMetadata.payoutMethod = form.payoutMethod
  }
  if (form.bankName.trim()) categoryMetadata.bankName = form.bankName.trim()
  if (form.bankAccountNumber.trim()) {
    categoryMetadata.bankAccountNumber = form.bankAccountNumber.trim()
  }
  if (form.bankAccountHolder.trim()) {
    categoryMetadata.bankAccountHolder = form.bankAccountHolder.trim()
  }
  if (form.categoryCode === 'STUDENT_SCHOLARSHIP') {
    categoryMetadata.educationLevel = form.scholarshipEducationLevel
    categoryMetadata.universityName =
      form.scholarshipUniversityName.trim() || form.organizationName.trim()
    categoryMetadata.studyProgram = form.scholarshipStudyProgram.trim() || 'Program Studi'
    categoryMetadata.fundingType = form.scholarshipFundingType
    categoryMetadata.semesterCount =
      form.scholarshipFundingType === 'LUMP_SUM'
        ? 1
        : Math.max(1, Number(form.scholarshipSemesterCount) || 1)
  }

  const payload: SubmissionFormPayload = {
    categoryCode: form.categoryCode,
    organizationName: form.organizationName.trim(),
    title: form.title.trim(),
    description: form.description.trim(),
    region: form.region.trim(),
    fullAddress: form.fullAddress.trim(),
    requestedAmountIdr: Math.max(0, Number(form.requestedAmountIdr) || 0),
    requestedQuantity: showQuantityField.value
      ? Math.max(1, Number(form.requestedQuantity) || 1)
      : 1,
    targetBeneficiaries: Math.max(1, Number(form.targetBeneficiaries) || 1),
    beneficiaryGroup: form.beneficiaryGroup.trim(),
    categoryMetadata,
    submitNow,
    revisionNote: form.revisionNote.trim() || undefined,
    proposalFile: proposalFile.value,
    fieldPhotoFile: fieldPhotoFile.value,
    identityDocFile: identityDocFile.value,
  }

  emit('submitForm', payload, props.editingSubmission?.id)
}
</script>

<template>
  <section class="rounded-xl border border-border bg-surface p-5 sm:p-6">
    <!-- Header -->
    <div class="border-b border-border pb-4">
      <h2 class="font-display text-lg font-semibold text-ink">
        <template v-if="isReviseMode">
          Perbaiki pengajuan ({{ editingSubmission?.submissionCode }})
        </template>
        <template v-else-if="isEditMode">
          Lanjutkan draf ({{ editingSubmission?.submissionCode }})
        </template>
        <template v-else>
          Formulir pengajuan bantuan CSR
        </template>
      </h2>
      <p class="mt-1 text-sm text-ink-muted">
        Isi rincian kebutuhan dan lampirkan berkas pendukung agar Tim CSR dapat memeriksa permohonan Anda.
      </p>
    </div>

    <!-- Local Draft Persistence Notice -->
    <div
      v-if="!isEditMode && localDraftSavedAt"
      class="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-canvas px-3.5 py-2 text-xs text-ink-muted"
    >
      <div class="flex items-center gap-2">
        <HardDrive class="h-3.5 w-3.5 shrink-0 text-brand-hover" />
        <span>
          Isian dan lampiran tersimpan otomatis di perangkat ini ({{ formatDateTimeID(localDraftSavedAt) }}).
        </span>
      </div>
      <button
        type="button"
        class="inline-flex items-center gap-1 font-medium text-ink-subtle hover:text-danger"
        @click="handleClearLocalDraft"
      >
        <Trash2 class="h-3.5 w-3.5" />
        <span>Hapus draf lokal</span>
      </button>
    </div>

    <!-- Offline Mode Notice -->
    <div
      v-if="!isOnline"
      class="mt-4 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-warning-soft px-4 py-3 text-xs text-amber-900"
      role="status"
    >
      <WifiOff class="mt-0.5 h-4 w-4 shrink-0 text-warning" />
      <p>
        Perangkat sedang offline. Anda tetap dapat melengkapi formulir dan melampirkan berkas; semua perubahan tersimpan lokal di perangkat ini hingga koneksi kembali.
      </p>
    </div>

    <!-- Revision Banner -->
    <div
      v-if="isReviseMode && editingSubmission?.adminNote"
      class="mt-4 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-warning-soft px-4 py-3 text-sm text-amber-900"
    >
      <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0 text-warning" />
      <div>
        <p class="font-medium">Catatan revisi Tim CSR</p>
        <p class="mt-0.5 text-amber-800">{{ editingSubmission.adminNote }}</p>
      </div>
    </div>

    <!-- Error Banner -->
    <div
      v-if="validationError || errorMessage"
      class="mt-4 rounded-lg border border-red-200 bg-danger-soft px-4 py-3 text-sm text-danger"
      role="alert"
    >
      {{ validationError || errorMessage }}
    </div>

    <!-- Form Body -->
    <form class="mt-5 space-y-5" @submit.prevent="handleAction(true)">
      <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <label for="sub-category" class="mb-1.5 block text-sm font-medium text-ink">
            Kategori program <span class="text-danger">*</span>
          </label>
          <select
            id="sub-category"
            v-model="form.categoryCode"
            :disabled="isEditMode"
            class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none disabled:bg-canvas disabled:text-ink-muted"
          >
            <option
              v-for="code in APPLICANT_SUBMISSION_CATEGORIES"
              :key="code"
              :value="code"
            >
              {{ CSR_CATEGORIES[code].label }}
            </option>
          </select>
          <p class="mt-1 text-xs text-ink-subtle">
            {{ selectedCategoryMeta.description }}
          </p>
        </div>

        <div>
          <label for="sub-org" class="mb-1.5 block text-sm font-medium text-ink">
            Nama lembaga / komunitas <span class="text-danger">*</span>
          </label>
          <input
            id="sub-org"
            v-model="form.organizationName"
            type="text"
            required
            placeholder="Masukkan nama lembaga atau komunitas, misal: Pesantren Al-Hikmah Lampung"
            class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none"
          >
        </div>
      </div>

      <div>
        <label for="sub-title" class="mb-1.5 block text-sm font-medium text-ink">
          Judul pengajuan <span class="text-danger">*</span>
        </label>
        <input
          id="sub-title"
          v-model="form.title"
          type="text"
          required
          placeholder="Masukkan judul pengajuan, misal: Pengadaan Komputer Lab Belajar"
          class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none"
        >
      </div>

      <div>
        <label for="sub-desc" class="mb-1.5 block text-sm font-medium text-ink">
          Latar belakang &amp; kebutuhan <span class="text-danger">*</span>
        </label>
        <textarea
          id="sub-desc"
          v-model="form.description"
          rows="4"
          required
          placeholder="Uraikan kondisi saat ini, urgensi kebutuhan, serta rencana pemanfaatan bantuan (min. 20 karakter)"
          class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none"
        />
      </div>

      <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <label for="sub-region" class="mb-1.5 block text-sm font-medium text-ink">
            Wilayah / kota <span class="text-danger">*</span>
          </label>
          <input
            id="sub-region"
            v-model="form.region"
            type="text"
            required
            placeholder="Masukkan nama wilayah, misal: Way Halim, Bandar Lampung"
            class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-navy-800 focus:outline-none"
          >
        </div>

        <div>
          <label for="sub-address" class="mb-1.5 block text-sm font-medium text-ink">
            Alamat lokasi penyaluran <span class="text-danger">*</span>
          </label>
          <input
            id="sub-address"
            v-model="form.fullAddress"
            type="text"
            required
            placeholder="Masukkan alamat lengkap lokasi, misal: Jl. Sultan Agung No. 12, Way Halim"
            class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-navy-800 focus:outline-none"
          >
        </div>
      </div>

      <div
        class="grid grid-cols-1 gap-4 sm:grid-cols-2"
        :class="showQuantityField ? 'lg:grid-cols-4' : 'lg:grid-cols-3'"
      >
        <div>
          <label for="sub-amount" class="mb-1.5 block text-sm font-medium text-ink">
            Estimasi anggaran (IDR)
          </label>
          <div class="relative">
            <span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-medium text-ink-subtle">
              Rp
            </span>
            <input
              id="sub-amount"
              :value="formattedBudget"
              type="text"
              inputmode="decimal"
              autocomplete="off"
              placeholder="Masukkan estimasi, misal: 25.000.000"
              class="w-full rounded-lg border border-border bg-surface py-2 pl-9 pr-3 text-sm text-ink tabular-nums placeholder:text-ink-subtle focus:border-navy-800 focus:outline-none"
              @input="onBudgetInput"
            >
          </div>
          <p v-if="budgetTerbilang" class="mt-1 text-[11px] leading-snug text-ink-muted">
            {{ budgetTerbilang }}
          </p>
        </div>

        <div v-if="showQuantityField">
          <label for="sub-qty" class="mb-1.5 block text-sm font-medium text-ink">
            Jumlah ({{ selectedCategoryMeta.unitLabel }})
          </label>
          <input
            id="sub-qty"
            v-model.number="form.requestedQuantity"
            type="number"
            min="1"
            placeholder="Masukkan jumlah, misal: 5"
            class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink tabular-nums placeholder:text-ink-subtle focus:border-navy-800 focus:outline-none"
          >
        </div>

        <div>
          <label for="sub-beneficiaries" class="mb-1.5 block text-sm font-medium text-ink">
            Target penerima <span class="text-danger">*</span>
          </label>
          <input
            id="sub-beneficiaries"
            v-model.number="form.targetBeneficiaries"
            type="number"
            min="1"
            required
            placeholder="Masukkan jumlah target, misal: 120"
            class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink tabular-nums placeholder:text-ink-subtle focus:border-navy-800 focus:outline-none"
          >
        </div>

        <div>
          <label for="sub-group" class="mb-1.5 block text-sm font-medium text-ink">
            Kelompok sasaran
          </label>
          <input
            id="sub-group"
            v-model="form.beneficiaryGroup"
            type="text"
            placeholder="Masukkan kelompok sasaran, misal: Santri atau warga sekitar"
            class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-navy-800 focus:outline-none"
          >
        </div>
      </div>

      <!-- Contextual Scholarship Fields -->
      <div
        v-if="form.categoryCode === 'STUDENT_SCHOLARSHIP'"
        class="space-y-4 rounded-xl border border-border bg-canvas p-4"
      >
        <div>
          <h3 class="font-display text-sm font-semibold text-ink">
            Rincian Beasiswa Mahasiswa
          </h3>
          <p class="mt-0.5 text-xs text-ink-muted">
            Lengkapi jenjang pendidikan (D3, D4, S1, S2, atau S3) serta skema bantuan yang diajukan.
          </p>
        </div>

        <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label for="sub-sch-univ" class="mb-1.5 block text-sm font-medium text-ink">
              Perguruan tinggi / kampus <span class="text-danger">*</span>
            </label>
            <input
              id="sub-sch-univ"
              v-model="form.scholarshipUniversityName"
              type="text"
              placeholder="Masukkan nama kampus, misal: Universitas Lampung"
              class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-navy-800 focus:outline-none"
            >
          </div>
          <div>
            <label for="sub-sch-prodi" class="mb-1.5 block text-sm font-medium text-ink">
              Program studi / jurusan <span class="text-danger">*</span>
            </label>
            <input
              id="sub-sch-prodi"
              v-model="form.scholarshipStudyProgram"
              type="text"
              placeholder="Masukkan program studi, misal: Ilmu Komputer"
              class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-navy-800 focus:outline-none"
            >
          </div>
        </div>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label for="sub-sch-level" class="mb-1.5 block text-sm font-medium text-ink">
              Jenjang pendidikan <span class="text-danger">*</span>
            </label>
            <select
              id="sub-sch-level"
              v-model="form.scholarshipEducationLevel"
              class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
            >
              <option v-for="lvl in EDUCATION_LEVELS" :key="lvl" :value="lvl">
                {{ EDUCATION_LEVEL_LABELS[lvl] }}
              </option>
            </select>
          </div>
          <div>
            <label for="sub-sch-funding" class="mb-1.5 block text-sm font-medium text-ink">
              Skema bantuan <span class="text-danger">*</span>
            </label>
            <select
              id="sub-sch-funding"
              v-model="form.scholarshipFundingType"
              class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
            >
              <option value="PER_SEMESTER">{{ SCHOLARSHIP_FUNDING_LABELS.PER_SEMESTER }}</option>
              <option value="LUMP_SUM">{{ SCHOLARSHIP_FUNDING_LABELS.LUMP_SUM }}</option>
            </select>
          </div>
          <div v-if="form.scholarshipFundingType === 'PER_SEMESTER'">
            <label for="sub-sch-semesters" class="mb-1.5 block text-sm font-medium text-ink">
              Jumlah semester
            </label>
            <input
              id="sub-sch-semesters"
              v-model.number="form.scholarshipSemesterCount"
              type="number"
              min="1"
              max="14"
              placeholder="Masukkan jumlah semester, misal: 2"
              class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink tabular-nums placeholder:text-ink-subtle focus:border-navy-800 focus:outline-none"
            >
          </div>
        </div>
      </div>

      <div v-if="isReviseMode">
        <label for="sub-rev-note" class="mb-1.5 block text-sm font-medium text-ink">
          Catatan perbaikan
        </label>
        <input
          id="sub-rev-note"
          v-model="form.revisionNote"
          type="text"
          placeholder="Ringkasan perbaikan yang telah dilengkapi"
          class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none"
        >
      </div>

      <!-- Payout Destination: Bank Account or E-Wallet (Private UU PDP) -->
      <div class="space-y-4 rounded-xl border border-border bg-canvas p-4 sm:p-5">
        <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 class="font-display text-sm font-semibold text-navy-900">
              Tujuan pencairan dana <span class="text-danger">*</span>
            </h3>
            <p class="mt-0.5 text-xs text-ink-muted">
              Pilih metode penerimaan dana bila pengajuan disetujui. Data disimpan privat sesuai UU PDP dan tidak pernah tampil di laporan publik.
            </p>
          </div>

          <div
            class="inline-flex shrink-0 rounded-lg border border-border bg-surface p-1 text-xs font-medium"
            role="radiogroup"
            aria-label="Metode tujuan pencairan dana"
          >
            <button
              type="button"
              role="radio"
              :aria-checked="form.payoutMethod === 'BANK'"
              :class="[
                'rounded-md px-3 py-1.5 transition',
                form.payoutMethod === 'BANK'
                  ? 'bg-navy-900 text-white'
                  : 'text-ink-muted hover:text-navy-900',
              ]"
              @click="form.payoutMethod = 'BANK'"
            >
              Rekening Bank
            </button>
            <button
              type="button"
              role="radio"
              :aria-checked="form.payoutMethod === 'EWALLET'"
              :class="[
                'rounded-md px-3 py-1.5 transition',
                form.payoutMethod === 'EWALLET'
                  ? 'bg-navy-900 text-white'
                  : 'text-ink-muted hover:text-navy-900',
              ]"
              @click="form.payoutMethod = 'EWALLET'"
            >
              E-Wallet
            </button>
          </div>
        </div>

        <div class="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label for="sub-bank-name" class="mb-1.5 block text-sm font-medium text-ink">
              {{ form.payoutMethod === 'EWALLET' ? 'Nama e-wallet' : 'Nama bank' }}
              <span class="text-danger">*</span>
            </label>
            <input
              id="sub-bank-name"
              v-model="form.bankName"
              type="text"
              :placeholder="
                form.payoutMethod === 'EWALLET'
                  ? 'Masukkan nama e-wallet, misal: DANA / OVO / GoPay'
                  : 'Masukkan nama bank, misal: BSI / BRI / Mandiri'
              "
              class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-navy-800 focus:outline-none"
            >
          </div>

          <div>
            <label for="sub-bank-number" class="mb-1.5 block text-sm font-medium text-ink">
              {{ form.payoutMethod === 'EWALLET' ? 'Nomor e-wallet / HP' : 'Nomor rekening tujuan' }}
              <span class="text-danger">*</span>
            </label>
            <input
              id="sub-bank-number"
              v-model="form.bankAccountNumber"
              type="text"
              inputmode="numeric"
              autocomplete="off"
              :placeholder="
                form.payoutMethod === 'EWALLET'
                  ? 'Masukkan nomor e-wallet, misal: 081234567890'
                  : 'Masukkan nomor rekening, misal: 7123456789'
              "
              class="w-full rounded-lg border border-border bg-surface px-3 py-2 font-mono text-sm text-ink placeholder:font-sans placeholder:text-ink-subtle focus:border-navy-800 focus:outline-none"
            >
          </div>

          <div>
            <label for="sub-bank-holder" class="mb-1.5 block text-sm font-medium text-ink">
              {{ form.payoutMethod === 'EWALLET' ? 'Nama pemilik akun e-wallet' : 'Nama pemilik rekening' }}
              <span class="text-danger">*</span>
            </label>
            <input
              id="sub-bank-holder"
              v-model="form.bankAccountHolder"
              type="text"
              :placeholder="
                form.payoutMethod === 'EWALLET'
                  ? 'Masukkan nama terdaftar di akun e-wallet'
                  : 'Masukkan nama sesuai buku tabungan'
              "
              class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-navy-800 focus:outline-none"
            >
          </div>
        </div>
      </div>

      <!-- Document Dropzones -->
      <div class="space-y-4 rounded-xl border border-border bg-canvas p-4 sm:p-5">
        <div>
          <h3 class="font-display text-sm font-semibold text-ink">
            Dokumen pendukung (maks. 5 MB per berkas)
          </h3>
          <p class="mt-0.5 text-xs text-ink-muted">
            Proposal dan dokumen identitas disimpan privat sesuai UU PDP dan hanya dibuka Tim CSR melalui tautan sementara 15 menit.
          </p>
        </div>

        <div class="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <FileDropzone
            v-model="proposalFile"
            label="Proposal singkat"
            hint="PDF atau DOCX (maks. 5 MB)"
            accept=".pdf,.docx"
            :max-size-mb="5"
            :existing-filename="findExistingFilename('PROPOSAL')"
          />

          <FileDropzone
            v-model="fieldPhotoFile"
            label="Foto lapangan"
            hint="JPG, PNG, atau WebP (maks. 5 MB)"
            accept=".jpg,.jpeg,.png,.webp"
            capture="environment"
            :max-size-mb="5"
            :existing-filename="findExistingFilename('FIELD_PHOTO')"
          />

          <FileDropzone
            v-model="identityDocFile"
            label="Identitas / legalitas"
            hint="KTP pengurus / SK lembaga"
            accept=".pdf,.jpg,.jpeg,.png,.webp"
            :max-size-mb="5"
            :is-private="true"
            :existing-filename="findExistingFilename('IDENTITY_DOC')"
          />
        </div>
      </div>

      <!-- Actions -->
      <div class="flex flex-col-reverse gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-end">
        <button
          type="button"
          class="rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-ink-muted hover:text-ink"
          @click="emit('cancelEdit')"
        >
          Batal
        </button>

        <button
          v-if="!isReviseMode"
          type="button"
          :disabled="submitting || !isOnline"
          class="inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-subtle disabled:opacity-60"
          @click="handleAction(false)"
        >
          <Loader2 v-if="submitting" class="h-4 w-4 animate-spin" />
          <Save v-else class="h-4 w-4 text-ink-muted" />
          <span>Simpan draf</span>
        </button>

        <button
          type="submit"
          :disabled="submitting || !isOnline"
          class="inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
          :class="isReviseMode ? 'bg-warning hover:opacity-90' : 'bg-navy-800 hover:bg-navy-900'"
        >
          <Loader2 v-if="submitting" class="h-4 w-4 animate-spin" />
          <Send v-else class="h-4 w-4" />
          <span>{{ isReviseMode ? 'Kirim ulang revisi' : 'Kirim pengajuan' }}</span>
        </button>
      </div>
    </form>
  </section>
</template>

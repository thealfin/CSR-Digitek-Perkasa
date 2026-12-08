<script setup lang="ts">
import {
  Loader2,
  Save,
  ShieldCheck,
  X,
} from 'lucide-vue-next'
import FileDropzone from '~/components/common/FileDropzone.vue'
import {
  CSR_CATEGORIES,
  CSR_CATEGORY_CODES,
  EDUCATION_LEVELS,
  EDUCATION_LEVEL_LABELS,
  SCHOLARSHIP_FUNDING_LABELS,
  type CsrCategoryCode,
  type CsrFullRecord,
  type EducationLevel,
  type LazisContributionDetail,
  type MealScheduleDetail,
  type MealScheduleStatus,
  type QurbanAnimalDetail,
  type QurbanAnimalType,
  type RecordPublishStatus,
  type SarprasAssetDetail,
  type SarprasCondition,
  type ScholarshipFundingType,
  type ScholarshipStatus,
  type StudentScholarshipDetail,
  type TeacherSubsidyDetail,
  type TeacherSubsidyStatus,
} from '#shared/types/csr'
import { formatRupiah, maskPersonalName, redactReceiptRef } from '#shared/utils/formatters'
import type { AdminRecordPayload } from '~/stores/adminCsr'

const props = defineProps<{
  open: boolean
  initialCategory: CsrCategoryCode
  editingRecord?: CsrFullRecord | null
  mutating?: boolean
}>()

const emit = defineEmits<{
  close: []
  save: [payload: AdminRecordPayload, editingId?: string]
}>()

const isEdit = computed(() => Boolean(props.editingRecord))
const currentYear = new Date().getFullYear()

type OptionalNumber = number | null

function toNumberOrNull(val: OptionalNumber | string | undefined): number | null {
  if (val === null || val === undefined || val === '') return null
  const num = Number(val)
  return Number.isFinite(num) ? num : null
}

const base = reactive({
  categoryCode: 'TEACHER_SUBSIDY' as CsrCategoryCode,
  title: '',
  description: '',
  region: '',
  year: currentYear as OptionalNumber,
  status: 'PUBLISHED' as RecordPublishStatus,
  totalBeneficiaries: null as OptionalNumber,
  coverImageUrl: '' as string,
})

const teacherDetail = reactive({
  honorific: 'Bpk.',
  teacherFullName: '',
  institutionName: '',
  teachingField: '',
  subsidyPeriod: '',
  subsidyStatus: 'AKTIF' as TeacherSubsidyStatus,
  subsidyScheme: '',
  monthlyAmountIdr: null as OptionalNumber,
})

const scholarshipDetail = reactive({
  honorific: 'Sdr.',
  studentFullName: '',
  universityName: '',
  studyProgram: '',
  educationLevel: 'S1' as EducationLevel,
  fundingType: 'PER_SEMESTER' as ScholarshipFundingType,
  amountIdr: null as OptionalNumber,
  semesterCount: null as OptionalNumber,
  academicPeriod: '',
  scholarshipStatus: 'AKTIF' as ScholarshipStatus,
  documentationUrl: '',
})

const sarprasDetail = reactive({
  itemName: '',
  unitCount: null as OptionalNumber,
  assetCategory: '',
  recipientInstitution: '',
  handoverDate: '',
  conditionStatus: 'BARU' as SarprasCondition,
  documentationUrl: '',
})

const mealDetail = reactive({
  batchName: '',
  scheduledDate: '',
  scheduledTime: '',
  distributionPoint: '',
  targetAudience: '',
  plannedPortions: null as OptionalNumber,
  realizedPortions: null as OptionalNumber,
  scheduleStatus: 'AKAN_DATANG' as MealScheduleStatus,
  documentationUrl: '',
})

const qurbanDetail = reactive({
  hijriYear: '',
  animalType: 'SAPI' as QurbanAnimalType,
  animalCount: null as OptionalNumber,
  weightClass: '',
  distributionLocation: '',
  estimatedPackages: null as OptionalNumber,
  documentationUrl: '',
})

const lazisDetail = reactive({
  lazisName: '',
  programType: '',
  amountIdr: null as OptionalNumber,
  disbursedAt: '',
  receiptReference: '',
  isVerified: true,
})

const photoFile = ref<File | null>(null)
const formError = ref<string | null>(null)

function hydrate() {
  formError.value = null
  photoFile.value = null

  if (props.editingRecord) {
    const rec = props.editingRecord
    base.categoryCode = rec.categoryCode
    base.title = rec.title
    base.description = rec.description
    base.region = rec.region
    base.year = rec.year
    base.status = rec.status
    base.totalBeneficiaries = rec.totalBeneficiaries
    base.coverImageUrl = rec.coverImageUrl || ''

    if (rec.categoryCode === 'TEACHER_SUBSIDY') {
      const d = rec.detail as TeacherSubsidyDetail
      Object.assign(teacherDetail, {
        honorific: d.honorific,
        teacherFullName: d.teacherFullName,
        institutionName: d.institutionName,
        teachingField: d.teachingField,
        subsidyPeriod: d.subsidyPeriod,
        subsidyStatus: d.subsidyStatus,
        subsidyScheme: d.subsidyScheme,
        monthlyAmountIdr: d.monthlyAmountIdr,
      })
    } else if (rec.categoryCode === 'STUDENT_SCHOLARSHIP') {
      const d = rec.detail as StudentScholarshipDetail
      Object.assign(scholarshipDetail, {
        honorific: d.honorific,
        studentFullName: d.studentFullName,
        universityName: d.universityName,
        studyProgram: d.studyProgram,
        educationLevel: d.educationLevel,
        fundingType: d.fundingType,
        amountIdr: d.amountIdr,
        semesterCount: d.semesterCount,
        academicPeriod: d.academicPeriod,
        scholarshipStatus: d.scholarshipStatus,
        documentationUrl: d.documentationUrl || rec.coverImageUrl || '',
      })
    } else if (rec.categoryCode === 'SARPRAS_ASSET') {
      const d = rec.detail as SarprasAssetDetail
      Object.assign(sarprasDetail, {
        itemName: d.itemName,
        unitCount: d.unitCount,
        assetCategory: d.assetCategory,
        recipientInstitution: d.recipientInstitution,
        handoverDate: d.handoverDate,
        conditionStatus: d.conditionStatus,
        documentationUrl: d.documentationUrl || rec.coverImageUrl || '',
      })
    } else if (rec.categoryCode === 'MEAL_SCHEDULE') {
      const d = rec.detail as MealScheduleDetail
      Object.assign(mealDetail, {
        batchName: d.batchName,
        scheduledDate: d.scheduledDate,
        scheduledTime: d.scheduledTime,
        distributionPoint: d.distributionPoint,
        targetAudience: d.targetAudience,
        plannedPortions: d.plannedPortions,
        realizedPortions: d.realizedPortions,
        scheduleStatus: d.scheduleStatus,
        documentationUrl: d.documentationUrl || rec.coverImageUrl || '',
      })
    } else if (rec.categoryCode === 'QURBAN_ANIMAL') {
      const d = rec.detail as QurbanAnimalDetail
      Object.assign(qurbanDetail, {
        hijriYear: d.hijriYear,
        animalType: d.animalType,
        animalCount: d.animalCount,
        weightClass: d.weightClass,
        distributionLocation: d.distributionLocation,
        estimatedPackages: d.estimatedPackages,
        documentationUrl: d.documentationUrl || rec.coverImageUrl || '',
      })
    } else if (rec.categoryCode === 'LAZIS_CONTRIBUTION') {
      const d = rec.detail as LazisContributionDetail
      Object.assign(lazisDetail, {
        lazisName: d.lazisName,
        programType: d.programType,
        amountIdr: d.amountIdr,
        disbursedAt: d.disbursedAt,
        receiptReference: d.receiptReference,
        isVerified: d.isVerified,
      })
    }
  } else {
    base.categoryCode = props.initialCategory
    base.title = ''
    base.description = ''
    base.region = ''
    base.year = currentYear
    base.status = 'PUBLISHED'
    base.totalBeneficiaries = null
    base.coverImageUrl = ''

    Object.assign(teacherDetail, {
      honorific: 'Bpk.',
      teacherFullName: '',
      institutionName: '',
      teachingField: '',
      subsidyPeriod: '',
      subsidyStatus: 'AKTIF',
      subsidyScheme: '',
      monthlyAmountIdr: null,
    })
    Object.assign(scholarshipDetail, {
      honorific: 'Sdr.',
      studentFullName: '',
      universityName: '',
      studyProgram: '',
      educationLevel: 'S1',
      fundingType: 'PER_SEMESTER',
      amountIdr: null,
      semesterCount: null,
      academicPeriod: '',
      scholarshipStatus: 'AKTIF',
      documentationUrl: '',
    })
    Object.assign(sarprasDetail, {
      itemName: '',
      unitCount: null,
      assetCategory: '',
      recipientInstitution: '',
      handoverDate: '',
      conditionStatus: 'BARU',
      documentationUrl: '',
    })
    Object.assign(mealDetail, {
      batchName: '',
      scheduledDate: '',
      scheduledTime: '',
      distributionPoint: '',
      targetAudience: '',
      plannedPortions: null,
      realizedPortions: null,
      scheduleStatus: 'AKAN_DATANG',
      documentationUrl: '',
    })
    Object.assign(qurbanDetail, {
      hijriYear: '',
      animalType: 'SAPI',
      animalCount: null,
      weightClass: '',
      distributionLocation: '',
      estimatedPackages: null,
      documentationUrl: '',
    })
    Object.assign(lazisDetail, {
      lazisName: '',
      programType: '',
      amountIdr: null,
      disbursedAt: '',
      receiptReference: '',
      isVerified: true,
    })
  }
}

watch(
  () => [props.open, props.editingRecord?.id, props.initialCategory],
  () => {
    if (props.open) hydrate()
  },
  { immediate: true },
)

const maskedTeacherPreview = computed(() => {
  const fullName = teacherDetail.teacherFullName.trim()
  if (!fullName) return 'Pratinjau muncul setelah nama diisi'
  return maskPersonalName(teacherDetail.honorific, fullName)
})

const maskedStudentPreview = computed(() => {
  const fullName = scholarshipDetail.studentFullName.trim()
  if (!fullName) return 'Pratinjau muncul setelah nama diisi'
  return maskPersonalName(scholarshipDetail.honorific, fullName)
})

const scholarshipTotalPreview = computed(() => {
  const amount = Math.max(0, toNumberOrNull(scholarshipDetail.amountIdr) ?? 0)
  const semesters =
    scholarshipDetail.fundingType === 'PER_SEMESTER'
      ? Math.max(0, toNumberOrNull(scholarshipDetail.semesterCount) ?? 0)
      : 1
  return amount * semesters
})

const redactedReceiptPreview = computed(() => {
  const refCode = lazisDetail.receiptReference.trim()
  if (!refCode) return 'Pratinjau muncul setelah nomor diisi'
  return redactReceiptRef(refCode)
})

function buildCategoryDetail(): Record<string, unknown> {
  switch (base.categoryCode) {
    case 'TEACHER_SUBSIDY':
      return {
        honorific: teacherDetail.honorific.trim(),
        teacherFullName: teacherDetail.teacherFullName.trim(),
        institutionName: teacherDetail.institutionName.trim(),
        teachingField: teacherDetail.teachingField.trim(),
        subsidyPeriod: teacherDetail.subsidyPeriod.trim(),
        subsidyStatus: teacherDetail.subsidyStatus,
        subsidyScheme: teacherDetail.subsidyScheme.trim(),
        monthlyAmountIdr: Math.max(0, toNumberOrNull(teacherDetail.monthlyAmountIdr) ?? 0),
      }
    case 'STUDENT_SCHOLARSHIP': {
      const normalizedSemesters =
        scholarshipDetail.fundingType === 'LUMP_SUM'
          ? 1
          : Math.max(1, toNumberOrNull(scholarshipDetail.semesterCount) ?? 1)
      return {
        honorific: scholarshipDetail.honorific.trim(),
        studentFullName: scholarshipDetail.studentFullName.trim(),
        universityName: scholarshipDetail.universityName.trim(),
        studyProgram: scholarshipDetail.studyProgram.trim(),
        educationLevel: scholarshipDetail.educationLevel,
        fundingType: scholarshipDetail.fundingType,
        amountIdr: Math.max(0, toNumberOrNull(scholarshipDetail.amountIdr) ?? 0),
        semesterCount: normalizedSemesters,
        academicPeriod: scholarshipDetail.academicPeriod.trim(),
        scholarshipStatus: scholarshipDetail.scholarshipStatus,
        documentationUrl: scholarshipDetail.documentationUrl.trim() || null,
      }
    }
    case 'SARPRAS_ASSET':
      return {
        itemName: sarprasDetail.itemName.trim(),
        unitCount: Math.max(1, toNumberOrNull(sarprasDetail.unitCount) ?? 1),
        assetCategory: sarprasDetail.assetCategory.trim(),
        recipientInstitution: sarprasDetail.recipientInstitution.trim(),
        handoverDate: sarprasDetail.handoverDate.trim(),
        conditionStatus: sarprasDetail.conditionStatus,
        documentationUrl: sarprasDetail.documentationUrl.trim() || null,
      }
    case 'MEAL_SCHEDULE':
      return {
        batchName: mealDetail.batchName.trim(),
        scheduledDate: mealDetail.scheduledDate.trim(),
        scheduledTime: mealDetail.scheduledTime.trim(),
        distributionPoint: mealDetail.distributionPoint.trim(),
        targetAudience: mealDetail.targetAudience.trim(),
        plannedPortions: Math.max(1, toNumberOrNull(mealDetail.plannedPortions) ?? 1),
        realizedPortions: Math.max(0, toNumberOrNull(mealDetail.realizedPortions) ?? 0),
        scheduleStatus: mealDetail.scheduleStatus,
        documentationUrl: mealDetail.documentationUrl.trim() || null,
      }
    case 'QURBAN_ANIMAL':
      return {
        hijriYear: qurbanDetail.hijriYear.trim(),
        animalType: qurbanDetail.animalType,
        animalCount: Math.max(1, toNumberOrNull(qurbanDetail.animalCount) ?? 1),
        weightClass: qurbanDetail.weightClass.trim(),
        distributionLocation: qurbanDetail.distributionLocation.trim(),
        estimatedPackages: Math.max(1, toNumberOrNull(qurbanDetail.estimatedPackages) ?? 1),
        documentationUrl: qurbanDetail.documentationUrl.trim() || null,
      }
    case 'LAZIS_CONTRIBUTION':
      return {
        lazisName: lazisDetail.lazisName.trim(),
        programType: lazisDetail.programType.trim(),
        amountIdr: Math.max(0, toNumberOrNull(lazisDetail.amountIdr) ?? 0),
        disbursedAt: lazisDetail.disbursedAt.trim(),
        receiptReference: lazisDetail.receiptReference.trim(),
        isVerified: Boolean(lazisDetail.isVerified),
      }
  }
}

function handleSubmit() {
  formError.value = null
  if (base.title.trim().length < 4) {
    formError.value = 'Judul program minimal 4 karakter.'
    return
  }
  if (base.description.trim().length < 10) {
    formError.value = 'Deskripsi program minimal 10 karakter.'
    return
  }
  if (base.region.trim().length < 2) {
    formError.value = 'Wilayah / kota wajib diisi.'
    return
  }

  if (base.categoryCode === 'STUDENT_SCHOLARSHIP') {
    const amt = toNumberOrNull(scholarshipDetail.amountIdr)
    if (!amt || amt < 100000) {
      formError.value = 'Nominal beasiswa minimal Rp 100.000.'
      return
    }
    if (scholarshipDetail.fundingType === 'PER_SEMESTER') {
      const sem = toNumberOrNull(scholarshipDetail.semesterCount)
      if (!sem || sem < 1) {
        formError.value = 'Jumlah semester minimal 1.'
        return
      }
    }
  } else if (base.categoryCode === 'SARPRAS_ASSET') {
    const units = toNumberOrNull(sarprasDetail.unitCount)
    if (!units || units < 1) {
      formError.value = 'Jumlah unit aset minimal 1.'
      return
    }
  } else if (base.categoryCode === 'MEAL_SCHEDULE') {
    const planned = toNumberOrNull(mealDetail.plannedPortions)
    if (!planned || planned < 1) {
      formError.value = 'Rencana porsi minimal 1.'
      return
    }
  } else if (base.categoryCode === 'QURBAN_ANIMAL') {
    const cnt = toNumberOrNull(qurbanDetail.animalCount)
    const pkg = toNumberOrNull(qurbanDetail.estimatedPackages)
    if (!cnt || cnt < 1 || !pkg || pkg < 1) {
      formError.value = 'Jumlah ekor dan estimasi paket daging wajib diisi minimal 1.'
      return
    }
  } else if (base.categoryCode === 'LAZIS_CONTRIBUTION') {
    const amt = toNumberOrNull(lazisDetail.amountIdr)
    if (!amt || amt < 100000) {
      formError.value = 'Nominal penyaluran LAZIS minimal Rp 100.000.'
      return
    }
  }

  let coverImageUrl: string | null = base.coverImageUrl.trim() || null
  if (!coverImageUrl) {
    if (base.categoryCode === 'STUDENT_SCHOLARSHIP') coverImageUrl = scholarshipDetail.documentationUrl || null
    if (base.categoryCode === 'SARPRAS_ASSET') coverImageUrl = sarprasDetail.documentationUrl || null
    if (base.categoryCode === 'MEAL_SCHEDULE') coverImageUrl = mealDetail.documentationUrl || null
    if (base.categoryCode === 'QURBAN_ANIMAL') coverImageUrl = qurbanDetail.documentationUrl || null
  }

  const payload: AdminRecordPayload = {
    categoryCode: base.categoryCode,
    title: base.title.trim(),
    description: base.description.trim(),
    region: base.region.trim(),
    year: toNumberOrNull(base.year) ?? currentYear,
    status: base.status,
    totalBeneficiaries: Math.max(0, toNumberOrNull(base.totalBeneficiaries) ?? 0),
    coverImageUrl,
    detail: buildCategoryDetail(),
    photoFile: photoFile.value,
  }

  emit('save', payload, props.editingRecord?.id)
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Form Data Penyaluran CSR"
    >
      <!-- Backdrop -->
      <div class="fixed inset-0 bg-slate-900/40" @click="emit('close')" />

      <!-- Modal Card -->
      <div class="relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl border border-border bg-surface shadow-xl">
        <!-- Header -->
        <header class="flex items-center justify-between gap-3 border-b border-border px-5 py-4 sm:px-6">
          <div>
            <h2 class="font-display text-lg font-bold text-ink">
              {{ isEdit ? 'Ubah Data Penyaluran CSR' : 'Tambah Data Penyaluran CSR Baru' }}
            </h2>
            <p class="mt-0.5 text-xs text-ink-muted">
              Kategori: <strong class="text-ink">{{ CSR_CATEGORIES[base.categoryCode].label }}</strong>
            </p>
          </div>
          <button
            type="button"
            class="rounded-lg border border-border bg-canvas p-2 text-ink-muted hover:text-ink"
            aria-label="Tutup modal"
            @click="emit('close')"
          >
            <X class="h-4 w-4" />
          </button>
        </header>

        <!-- Scrollable Form Body -->
        <form
          id="admin-record-form"
          class="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6"
          @submit.prevent="handleSubmit"
        >
          <div
            v-if="formError"
            class="rounded-lg border border-red-200 bg-danger-soft px-4 py-2.5 text-xs font-medium text-danger"
            role="alert"
          >
            {{ formError }}
          </div>

          <!-- Base Record Fields -->
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label for="rec-category" class="mb-1 block text-xs font-semibold text-ink">
                Kategori CSR
              </label>
              <select
                id="rec-category"
                v-model="base.categoryCode"
                :disabled="isEdit"
                class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand disabled:bg-canvas disabled:text-ink-muted"
              >
                <option v-for="code in CSR_CATEGORY_CODES" :key="code" :value="code">
                  {{ CSR_CATEGORIES[code].label }}
                </option>
              </select>
            </div>

            <div>
              <label for="rec-status" class="mb-1 block text-xs font-semibold text-ink">
                Status Publikasi
              </label>
              <select
                id="rec-status"
                v-model="base.status"
                class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand"
              >
                <option value="PUBLISHED">Dipublikasikan (Tampil Publik)</option>
                <option value="DRAFT">Draf (Internal)</option>
                <option value="ARCHIVED">Diarsipkan</option>
              </select>
            </div>
          </div>

          <div>
            <label for="rec-title" class="mb-1 block text-xs font-semibold text-ink">
              Judul Program <span class="text-danger">*</span>
            </label>
            <input
              id="rec-title"
              v-model="base.title"
              type="text"
              required
              placeholder="Masukkan judul program CSR, misal: Bantuan Komputer Lab Madrasah"
              class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-navy-800 focus:outline-none"
            >
          </div>

          <div>
            <label for="rec-desc" class="mb-1 block text-xs font-semibold text-ink">
              Deskripsi Singkat Program <span class="text-danger">*</span>
            </label>
            <textarea
              id="rec-desc"
              v-model="base.description"
              rows="2"
              required
              placeholder="Masukkan ringkasan realisasi program yang akan ditampilkan secara terbuka kepada publik"
              class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-navy-800 focus:outline-none"
            />
          </div>

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label for="rec-region" class="mb-1 block text-xs font-semibold text-ink">
                Wilayah / Kota <span class="text-danger">*</span>
              </label>
              <input
                id="rec-region"
                v-model="base.region"
                type="text"
                required
                placeholder="Masukkan nama wilayah, misal: Way Halim, Bandar Lampung"
                class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-navy-800 focus:outline-none"
              >
            </div>

            <div>
              <label for="rec-year" class="mb-1 block text-xs font-semibold text-ink">
                Tahun <span class="text-danger">*</span>
              </label>
              <input
                id="rec-year"
                v-model.number="base.year"
                type="number"
                min="2020"
                max="2100"
                required
                placeholder="Masukkan tahun, misal: 2026"
                class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink tabular-nums placeholder:text-ink-subtle focus:border-navy-800 focus:outline-none"
              >
            </div>

            <div>
              <label for="rec-beneficiaries" class="mb-1 block text-xs font-semibold text-ink">
                Penerima Manfaat
              </label>
              <input
                id="rec-beneficiaries"
                v-model.number="base.totalBeneficiaries"
                type="number"
                min="0"
                placeholder="Masukkan jumlah penerima, misal: 25"
                class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink tabular-nums placeholder:text-ink-subtle focus:border-navy-800 focus:outline-none"
              >
            </div>
          </div>

          <!-- DYNAMIC CATEGORY DETAIL FIELDS -->
          <div class="space-y-4 rounded-xl border border-border bg-canvas p-4">
            <h3 class="text-xs font-bold uppercase tracking-wider text-ink-subtle">
              Detail Khusus: {{ CSR_CATEGORIES[base.categoryCode].label }}
            </h3>

            <!-- 1. TEACHER_SUBSIDY -->
            <template v-if="base.categoryCode === 'TEACHER_SUBSIDY'">
              <div class="rounded-lg border border-emerald-200 bg-verified-soft px-3.5 py-2.5 text-xs text-emerald-900">
                <div class="flex items-center gap-1.5 font-semibold">
                  <ShieldCheck class="h-4 w-4 text-verified" />
                  Pratinjau Penyamaran UU PDP Publik:
                  <span class="rounded bg-white px-2 py-0.5 font-mono text-ink">
                    {{ maskedTeacherPreview }}
                  </span>
                </div>
                <p class="mt-1 text-[11px] text-emerald-800">
                  Nama lengkap dan nominal tunjangan bulanan hanya tersimpan di basis data internal dan tidak pernah ditampilkan pada laporan publik.
                </p>
              </div>

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Sapaan</label>
                  <select
                    v-model="teacherDetail.honorific"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
                  >
                    <option value="Bpk.">Bpk.</option>
                    <option value="Ibu">Ibu</option>
                    <option value="Ust.">Ust.</option>
                    <option value="Ustadzah">Ustadzah</option>
                  </select>
                </div>
                <div class="sm:col-span-2">
                  <label class="mb-1 block text-xs font-semibold text-ink">Nama Lengkap Pengajar (Privat)</label>
                  <input
                    v-model="teacherDetail.teacherFullName"
                    type="text"
                    required
                    placeholder="Masukkan nama lengkap pengajar, misal: Ahmad Rohim"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle"
                  >
                </div>
              </div>

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Lembaga / Sekolah / Pesantren</label>
                  <input
                    v-model="teacherDetail.institutionName"
                    type="text"
                    required
                    placeholder="Masukkan nama lembaga, misal: Madrasah Al-Hikmah"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle"
                  >
                </div>
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Bidang Ajar</label>
                  <input
                    v-model="teacherDetail.teachingField"
                    type="text"
                    required
                    placeholder="Masukkan bidang ajar, misal: Tahfidz & Bahasa Arab"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle"
                  >
                </div>
              </div>

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Periode Subsidi</label>
                  <input
                    v-model="teacherDetail.subsidyPeriod"
                    type="text"
                    required
                    placeholder="Masukkan periode subsidi, misal: Semester I 2026"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle"
                  >
                </div>
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Status Subsidi</label>
                  <select
                    v-model="teacherDetail.subsidyStatus"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
                  >
                    <option value="AKTIF">AKTIF</option>
                    <option value="SELESAI">SELESAI</option>
                  </select>
                </div>
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Nominal Bulanan (Privat IDR)</label>
                  <input
                    v-model.number="teacherDetail.monthlyAmountIdr"
                    type="number"
                    min="0"
                    step="50000"
                    placeholder="Masukkan nominal bulanan, misal: 1500000"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink tabular-nums placeholder:text-ink-subtle"
                  >
                </div>
              </div>

              <div>
                <label class="mb-1 block text-xs font-semibold text-ink">Skema Subsidi</label>
                <input
                  v-model="teacherDetail.subsidyScheme"
                  type="text"
                  required
                  placeholder="Masukkan skema subsidi, misal: Tunjangan Bulanan Pengajar"
                  class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle"
                >
              </div>
            </template>

            <!-- 2. SARPRAS_ASSET -->
            <template v-else-if="base.categoryCode === 'SARPRAS_ASSET'">
              <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div class="sm:col-span-2">
                  <label class="mb-1 block text-xs font-semibold text-ink">Nama Aset Sarpras</label>
                  <input
                    v-model="sarprasDetail.itemName"
                    type="text"
                    required
                    placeholder="Masukkan nama aset, misal: Komputer Desktop & Meja Lab"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle"
                  >
                </div>
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Jumlah Unit</label>
                  <input
                    v-model.number="sarprasDetail.unitCount"
                    type="number"
                    min="1"
                    required
                    placeholder="Masukkan jumlah unit, misal: 5"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink tabular-nums placeholder:text-ink-subtle"
                  >
                </div>
              </div>

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Kategori Aset</label>
                  <input
                    v-model="sarprasDetail.assetCategory"
                    type="text"
                    required
                    placeholder="Masukkan kategori aset, misal: Perangkat Komputer atau Furnitur"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle"
                  >
                </div>
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Lembaga Penerima</label>
                  <input
                    v-model="sarprasDetail.recipientInstitution"
                    type="text"
                    required
                    placeholder="Masukkan nama lembaga penerima, misal: MTs Al-Hikmah Kalianda"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle"
                  >
                </div>
              </div>

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Tanggal Serah Terima</label>
                  <input
                    v-model="sarprasDetail.handoverDate"
                    type="date"
                    required
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
                  >
                </div>
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Kondisi Aset</label>
                  <select
                    v-model="sarprasDetail.conditionStatus"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
                  >
                    <option value="BARU">BARU</option>
                    <option value="BAIK">BAIK</option>
                    <option value="RENOVASI_SELESAI">RENOVASI SELESAI</option>
                  </select>
                </div>
              </div>
            </template>

            <!-- 3. MEAL_SCHEDULE -->
            <template v-else-if="base.categoryCode === 'MEAL_SCHEDULE'">
              <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Nama Batch / Kegiatan</label>
                  <input
                    v-model="mealDetail.batchName"
                    type="text"
                    required
                    placeholder="Masukkan nama kegiatan, misal: Jumat Berkah Batch #01"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle"
                  >
                </div>
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Status Jadwal</label>
                  <select
                    v-model="mealDetail.scheduleStatus"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
                  >
                    <option value="AKAN_DATANG">AKAN DATANG</option>
                    <option value="BERLANGSUNG">BERLANGSUNG</option>
                    <option value="SELESAI">SELESAI</option>
                  </select>
                </div>
              </div>

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Tanggal Pelaksanaan</label>
                  <input
                    v-model="mealDetail.scheduledDate"
                    type="date"
                    required
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
                  >
                </div>
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Jam Pelaksanaan</label>
                  <input
                    v-model="mealDetail.scheduledTime"
                    type="text"
                    required
                    placeholder="Masukkan rentang jam, misal: 11:30 - 13:30 WIB"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle"
                  >
                </div>
              </div>

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Titik Lokasi Pembagian</label>
                  <input
                    v-model="mealDetail.distributionPoint"
                    type="text"
                    required
                    placeholder="Masukkan titik lokasi, misal: Masjid Al-Falah Gedong Tataan"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle"
                  >
                </div>
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Target Sasaran</label>
                  <input
                    v-model="mealDetail.targetAudience"
                    type="text"
                    required
                    placeholder="Masukkan kelompok penerima, misal: Pekerja harian & warga sekitar"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle"
                  >
                </div>
              </div>

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Rencana Porsi</label>
                  <input
                    v-model.number="mealDetail.plannedPortions"
                    type="number"
                    min="1"
                    required
                    placeholder="Masukkan jumlah porsi rencana, misal: 150"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink tabular-nums placeholder:text-ink-subtle"
                  >
                </div>
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Realisasi Porsi</label>
                  <input
                    v-model.number="mealDetail.realizedPortions"
                    type="number"
                    min="0"
                    placeholder="Masukkan jumlah porsi terealisasi, misal: 150"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink tabular-nums placeholder:text-ink-subtle"
                  >
                </div>
              </div>
            </template>

            <!-- 4. QURBAN_ANIMAL -->
            <template v-else-if="base.categoryCode === 'QURBAN_ANIMAL'">
              <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Tahun Hijriah</label>
                  <input
                    v-model="qurbanDetail.hijriYear"
                    type="text"
                    required
                    placeholder="Masukkan tahun hijriah, misal: 1447 H"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle"
                  >
                </div>
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Jenis Hewan</label>
                  <select
                    v-model="qurbanDetail.animalType"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
                  >
                    <option value="SAPI">SAPI</option>
                    <option value="KAMBING">KAMBING</option>
                    <option value="DOMBA">DOMBA</option>
                  </select>
                </div>
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Jumlah Ekor</label>
                  <input
                    v-model.number="qurbanDetail.animalCount"
                    type="number"
                    min="1"
                    required
                    placeholder="Masukkan jumlah ekor, misal: 1"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink tabular-nums placeholder:text-ink-subtle"
                  >
                </div>
              </div>

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Kelas Bobot / Spesifikasi</label>
                  <input
                    v-model="qurbanDetail.weightClass"
                    type="text"
                    required
                    placeholder="Masukkan bobot hewan qurban, misal: Bobot 450-500 kg"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle"
                  >
                </div>
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Estimasi Paket Daging</label>
                  <input
                    v-model.number="qurbanDetail.estimatedPackages"
                    type="number"
                    min="1"
                    required
                    placeholder="Masukkan perkiraan paket daging, misal: 160"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink tabular-nums placeholder:text-ink-subtle"
                  >
                </div>
              </div>

              <div>
                <label class="mb-1 block text-xs font-semibold text-ink">Lokasi Penyembelihan &amp; Distribusi</label>
                <input
                  v-model="qurbanDetail.distributionLocation"
                  type="text"
                  required
                  placeholder="Masukkan lokasi distribusi, misal: Masjid Al-Ikhlas Sukoharjo"
                  class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle"
                >
              </div>
            </template>

            <!-- 5. LAZIS_CONTRIBUTION -->
            <template v-else-if="base.categoryCode === 'LAZIS_CONTRIBUTION'">
              <div class="rounded-lg border border-emerald-200 bg-verified-soft px-3.5 py-2.5 text-xs text-emerald-900">
                <div class="flex flex-wrap items-center gap-1.5 font-semibold">
                  <ShieldCheck class="h-4 w-4 text-verified" />
                  Pratinjau Redaksi Nomor Tanda Terima Publik:
                  <span class="rounded bg-white px-2 py-0.5 font-mono text-ink">
                    {{ redactedReceiptPreview }}
                  </span>
                </div>
              </div>

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Nama Badan LAZIS Mitra</label>
                  <input
                    v-model="lazisDetail.lazisName"
                    type="text"
                    required
                    placeholder="Masukkan nama lembaga LAZIS, misal: BAZNAS Provinsi Lampung"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle"
                  >
                </div>
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Jenis Program / Peruntukan</label>
                  <input
                    v-model="lazisDetail.programType"
                    type="text"
                    required
                    placeholder="Masukkan jenis penyaluran, misal: Zakat Perusahaan"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle"
                  >
                </div>
              </div>

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Nominal Penyaluran (IDR)</label>
                  <input
                    v-model.number="lazisDetail.amountIdr"
                    type="number"
                    min="100000"
                    step="100000"
                    required
                    placeholder="Masukkan nominal (Rp), misal: 25000000"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink tabular-nums placeholder:text-ink-subtle"
                  >
                </div>
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Tanggal Penyaluran</label>
                  <input
                    v-model="lazisDetail.disbursedAt"
                    type="date"
                    required
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
                  >
                </div>
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">No. Tanda Terima Resmi</label>
                  <input
                    v-model="lazisDetail.receiptReference"
                    type="text"
                    required
                    placeholder="Masukkan nomor bukti setor, misal: BAZNAS-LPG-2026-00412"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 font-mono text-sm text-ink placeholder:font-sans placeholder:text-ink-subtle"
                  >
                </div>
              </div>

              <label class="inline-flex items-center gap-2 text-xs font-medium text-ink">
                <input
                  v-model="lazisDetail.isVerified"
                  type="checkbox"
                  class="h-4 w-4 rounded border-border text-brand"
                >
                Tandai bukti setor &amp; penyaluran telah terverifikasi resmi
              </label>
            </template>

            <!-- 6. STUDENT_SCHOLARSHIP -->
            <template v-else-if="base.categoryCode === 'STUDENT_SCHOLARSHIP'">
              <div class="rounded-lg border border-emerald-200 bg-verified-soft px-3.5 py-2.5 text-xs text-emerald-900">
                <div class="flex flex-wrap items-center gap-1.5 font-semibold">
                  <ShieldCheck class="h-4 w-4 text-verified" />
                  Pratinjau Penyamaran Nama Publik (UU PDP):
                  <span class="rounded bg-white px-2 py-0.5 font-mono text-ink">
                    {{ maskedStudentPreview }}
                  </span>
                </div>
                <p class="mt-1 text-[11px] text-emerald-800">
                  Nama lengkap mahasiswa disamarkan otomatis; jenjang, skema, dan nominal beasiswa ditampilkan terbuka di halaman publik.
                </p>
              </div>

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Sapaan</label>
                  <select
                    v-model="scholarshipDetail.honorific"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
                  >
                    <option value="Sdr.">Sdr.</option>
                    <option value="Sdri.">Sdri.</option>
                    <option value="Bpk.">Bpk.</option>
                    <option value="Ibu">Ibu</option>
                  </select>
                </div>
                <div class="sm:col-span-3">
                  <label class="mb-1 block text-xs font-semibold text-ink">Nama Lengkap Mahasiswa (Privat)</label>
                  <input
                    v-model="scholarshipDetail.studentFullName"
                    type="text"
                    required
                    placeholder="Masukkan nama lengkap mahasiswa, misal: Nadia Azzahra Putri"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle"
                  >
                </div>
              </div>

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Perguruan Tinggi / Kampus</label>
                  <input
                    v-model="scholarshipDetail.universityName"
                    type="text"
                    required
                    placeholder="Masukkan nama kampus, misal: Universitas Lampung"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle"
                  >
                </div>
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Program Studi / Jurusan</label>
                  <input
                    v-model="scholarshipDetail.studyProgram"
                    type="text"
                    required
                    placeholder="Masukkan program studi, misal: Teknik Informatika"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle"
                  >
                </div>
              </div>

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Jenjang Pendidikan</label>
                  <select
                    v-model="scholarshipDetail.educationLevel"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
                  >
                    <option v-for="lvl in EDUCATION_LEVELS" :key="lvl" :value="lvl">
                      {{ EDUCATION_LEVEL_LABELS[lvl] }}
                    </option>
                  </select>
                </div>
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Skema Penyaluran</label>
                  <select
                    v-model="scholarshipDetail.fundingType"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
                  >
                    <option value="PER_SEMESTER">{{ SCHOLARSHIP_FUNDING_LABELS.PER_SEMESTER }}</option>
                    <option value="LUMP_SUM">{{ SCHOLARSHIP_FUNDING_LABELS.LUMP_SUM }}</option>
                  </select>
                </div>
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Status Beasiswa</label>
                  <select
                    v-model="scholarshipDetail.scholarshipStatus"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
                  >
                    <option value="AKTIF">Aktif</option>
                    <option value="LULUS">Lulus</option>
                    <option value="SELESAI">Selesai</option>
                  </select>
                </div>
              </div>

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">
                    {{ scholarshipDetail.fundingType === 'PER_SEMESTER' ? 'Nominal per Semester (IDR)' : 'Nominal Sekaligus (IDR)' }}
                  </label>
                  <input
                    v-model.number="scholarshipDetail.amountIdr"
                    type="number"
                    min="100000"
                    step="100000"
                    required
                    placeholder="Masukkan nominal (Rp), misal: 3500000"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink tabular-nums placeholder:text-ink-subtle"
                  >
                </div>
                <div v-if="scholarshipDetail.fundingType === 'PER_SEMESTER'">
                  <label class="mb-1 block text-xs font-semibold text-ink">Jumlah Semester</label>
                  <input
                    v-model.number="scholarshipDetail.semesterCount"
                    type="number"
                    min="1"
                    max="14"
                    required
                    placeholder="Masukkan jumlah semester, misal: 2"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink tabular-nums placeholder:text-ink-subtle"
                  >
                </div>
                <div :class="scholarshipDetail.fundingType === 'PER_SEMESTER' ? '' : 'sm:col-span-2'">
                  <label class="mb-1 block text-xs font-semibold text-ink">Periode Akademik</label>
                  <input
                    v-model="scholarshipDetail.academicPeriod"
                    type="text"
                    required
                    placeholder="Masukkan periode akademik, misal: Tahun Akademik 2026/2027"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle"
                  >
                </div>
              </div>

              <p class="rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink-muted tabular-nums">
                Total penyaluran tercatat:
                <strong class="font-semibold text-navy-900">{{ formatRupiah(scholarshipTotalPreview) }}</strong>
                <template v-if="scholarshipDetail.fundingType === 'PER_SEMESTER' && (scholarshipDetail.amountIdr ?? 0) > 0 && (scholarshipDetail.semesterCount ?? 0) > 0">
                  ({{ formatRupiah(scholarshipDetail.amountIdr ?? 0) }} &times; {{ scholarshipDetail.semesterCount }} semester)
                </template>
                <template v-else-if="scholarshipDetail.fundingType === 'LUMP_SUM'">
                  (nominal sekaligus)
                </template>
              </p>
            </template>

            <!-- Photo Upload to Cloudflare R2 for ALL 6 CSR Categories -->
            <div class="space-y-2.5 pt-1">
              <div
                v-if="base.coverImageUrl && !photoFile"
                class="flex items-center gap-3 rounded-lg border border-border bg-surface p-2.5"
              >
                <img
                  :src="base.coverImageUrl"
                  alt="Pratinjau foto tersimpan di R2"
                  class="h-12 w-16 shrink-0 rounded border border-border object-cover"
                >
                <div class="min-w-0 text-xs">
                  <p class="font-medium text-ink">Foto dokumentasi tersimpan di Cloudflare R2</p>
                  <p class="truncate font-mono text-[11px] text-ink-subtle">{{ base.coverImageUrl }}</p>
                </div>
              </div>
              <FileDropzone
                v-model="photoFile"
                label="Foto Dokumentasi Publik (Opsional)"
                hint="Unggah foto dokumentasi (JPG/PNG/WebP, maks. 5 MB). Disimpan di Cloudflare R2 dan dilayani via /media/MM/DD/id."
                accept=".jpg,.jpeg,.png,.webp"
                :max-size-mb="5"
                :existing-filename="base.coverImageUrl || undefined"
              />
            </div>
          </div>
        </form>

        <!-- Modal Footer -->
        <footer class="flex items-center justify-end gap-2.5 border-t border-border bg-canvas px-5 py-3.5 sm:px-6">
          <button
            type="button"
            class="rounded-lg border border-border bg-surface px-4 py-2 text-xs font-semibold text-ink-muted hover:text-ink"
            @click="emit('close')"
          >
            Batal
          </button>
          <button
            type="submit"
            form="admin-record-form"
            :disabled="mutating"
            class="inline-flex items-center gap-1.5 rounded-lg bg-navy-800 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-navy-900 disabled:opacity-60"
          >
            <Loader2 v-if="mutating" class="h-4 w-4 animate-spin" />
            <Save v-else class="h-4 w-4" />
            {{ isEdit ? 'Simpan Perubahan' : 'Simpan Program CSR' }}
          </button>
        </footer>
      </div>
    </div>
  </Teleport>
</template>

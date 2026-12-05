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
  type CsrCategoryCode,
  type CsrFullRecord,
  type LazisContributionDetail,
  type MealScheduleDetail,
  type MealScheduleStatus,
  type QurbanAnimalDetail,
  type QurbanAnimalType,
  type RecordPublishStatus,
  type SarprasAssetDetail,
  type SarprasCondition,
  type TeacherSubsidyDetail,
  type TeacherSubsidyStatus,
} from '#shared/types/csr'
import { maskPersonalName, redactReceiptRef } from '#shared/utils/formatters'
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
const todayIso = new Date().toISOString().slice(0, 10)
const currentYear = new Date().getFullYear()

const base = reactive({
  categoryCode: 'TEACHER_SUBSIDY' as CsrCategoryCode,
  title: '',
  description: '',
  region: '',
  year: currentYear,
  status: 'PUBLISHED' as RecordPublishStatus,
  totalBeneficiaries: 25,
  coverImageUrl: '' as string,
})

const teacherDetail = reactive({
  honorific: 'Bpk.',
  teacherFullName: '',
  institutionName: '',
  teachingField: '',
  subsidyPeriod: `Semester I ${currentYear}`,
  subsidyStatus: 'AKTIF' as TeacherSubsidyStatus,
  subsidyScheme: 'Tunjangan Bulanan Pengajar CSR',
  monthlyAmountIdr: 1500000,
})

const sarprasDetail = reactive({
  itemName: '',
  unitCount: 5,
  assetCategory: 'Perangkat Komputer & Lab',
  recipientInstitution: '',
  handoverDate: todayIso,
  conditionStatus: 'BARU' as SarprasCondition,
  documentationUrl: '/images/sarpras-lab-komputer.png',
})

const mealDetail = reactive({
  batchName: '',
  scheduledDate: todayIso,
  scheduledTime: '11:30 - 13:30 WIB',
  distributionPoint: '',
  targetAudience: 'Jamaah & warga sekitar',
  plannedPortions: 150,
  realizedPortions: 0,
  scheduleStatus: 'AKAN_DATANG' as MealScheduleStatus,
  documentationUrl: '/images/nasi-kotak-jumat.png',
})

const qurbanDetail = reactive({
  hijriYear: '1447 H',
  animalType: 'SAPI' as QurbanAnimalType,
  animalCount: 1,
  weightClass: 'Bobot 450-500 kg (Kelas A)',
  distributionLocation: '',
  estimatedPackages: 180,
  documentationUrl: '/images/qurban-distribusi.png',
})

const lazisDetail = reactive({
  lazisName: 'BAZNAS Nasional',
  programType: 'Zakat Perusahaan & Beasiswa',
  amountIdr: 25000000,
  disbursedAt: todayIso,
  receiptReference: `BAZNAS-${currentYear}-001234`,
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
    } else if (rec.categoryCode === 'SARPRAS_ASSET') {
      const d = rec.detail as SarprasAssetDetail
      Object.assign(sarprasDetail, {
        itemName: d.itemName,
        unitCount: d.unitCount,
        assetCategory: d.assetCategory,
        recipientInstitution: d.recipientInstitution,
        handoverDate: d.handoverDate,
        conditionStatus: d.conditionStatus,
        documentationUrl: d.documentationUrl || rec.coverImageUrl || '/images/sarpras-lab-komputer.png',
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
        documentationUrl: d.documentationUrl || rec.coverImageUrl || '/images/nasi-kotak-jumat.png',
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
        documentationUrl: d.documentationUrl || rec.coverImageUrl || '/images/qurban-distribusi.png',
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
    base.totalBeneficiaries = 25
    base.coverImageUrl = ''

    Object.assign(teacherDetail, {
      honorific: 'Bpk.',
      teacherFullName: '',
      institutionName: '',
      teachingField: '',
      subsidyPeriod: `Semester I ${currentYear}`,
      subsidyStatus: 'AKTIF',
      subsidyScheme: 'Tunjangan Bulanan Pengajar CSR',
      monthlyAmountIdr: 1500000,
    })
    Object.assign(sarprasDetail, {
      itemName: '',
      unitCount: 5,
      assetCategory: 'Perangkat Komputer & Lab',
      recipientInstitution: '',
      handoverDate: todayIso,
      conditionStatus: 'BARU',
      documentationUrl: '/images/sarpras-lab-komputer.png',
    })
    Object.assign(mealDetail, {
      batchName: '',
      scheduledDate: todayIso,
      scheduledTime: '11:30 - 13:30 WIB',
      distributionPoint: '',
      targetAudience: 'Jamaah & warga sekitar',
      plannedPortions: 150,
      realizedPortions: 0,
      scheduleStatus: 'AKAN_DATANG',
      documentationUrl: '/images/nasi-kotak-jumat.png',
    })
    Object.assign(qurbanDetail, {
      hijriYear: '1447 H',
      animalType: 'SAPI',
      animalCount: 1,
      weightClass: 'Bobot 450-500 kg (Kelas A)',
      distributionLocation: '',
      estimatedPackages: 180,
      documentationUrl: '/images/qurban-distribusi.png',
    })
    Object.assign(lazisDetail, {
      lazisName: 'BAZNAS Nasional',
      programType: 'Zakat Perusahaan & Beasiswa',
      amountIdr: 25000000,
      disbursedAt: todayIso,
      receiptReference: `BAZNAS-${currentYear}-001234`,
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

const maskedTeacherPreview = computed(() =>
  maskPersonalName(teacherDetail.honorific, teacherDetail.teacherFullName || 'Ahmad Rohim'),
)

const redactedReceiptPreview = computed(() =>
  redactReceiptRef(lazisDetail.receiptReference || `BAZNAS-${currentYear}-001234`),
)

const supportsPhotoUpload = computed(
  () =>
    base.categoryCode === 'SARPRAS_ASSET' ||
    base.categoryCode === 'MEAL_SCHEDULE' ||
    base.categoryCode === 'QURBAN_ANIMAL',
)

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
        monthlyAmountIdr: Number(teacherDetail.monthlyAmountIdr) || 0,
      }
    case 'SARPRAS_ASSET':
      return {
        itemName: sarprasDetail.itemName.trim(),
        unitCount: Math.max(1, Number(sarprasDetail.unitCount) || 1),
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
        plannedPortions: Math.max(1, Number(mealDetail.plannedPortions) || 1),
        realizedPortions: Math.max(0, Number(mealDetail.realizedPortions) || 0),
        scheduleStatus: mealDetail.scheduleStatus,
        documentationUrl: mealDetail.documentationUrl.trim() || null,
      }
    case 'QURBAN_ANIMAL':
      return {
        hijriYear: qurbanDetail.hijriYear.trim(),
        animalType: qurbanDetail.animalType,
        animalCount: Math.max(1, Number(qurbanDetail.animalCount) || 1),
        weightClass: qurbanDetail.weightClass.trim(),
        distributionLocation: qurbanDetail.distributionLocation.trim(),
        estimatedPackages: Math.max(1, Number(qurbanDetail.estimatedPackages) || 1),
        documentationUrl: qurbanDetail.documentationUrl.trim() || null,
      }
    case 'LAZIS_CONTRIBUTION':
      return {
        lazisName: lazisDetail.lazisName.trim(),
        programType: lazisDetail.programType.trim(),
        amountIdr: Math.max(100000, Number(lazisDetail.amountIdr) || 100000),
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

  let coverImageUrl: string | null = base.coverImageUrl.trim() || null
  if (!coverImageUrl) {
    if (base.categoryCode === 'SARPRAS_ASSET') coverImageUrl = sarprasDetail.documentationUrl || null
    if (base.categoryCode === 'MEAL_SCHEDULE') coverImageUrl = mealDetail.documentationUrl || null
    if (base.categoryCode === 'QURBAN_ANIMAL') coverImageUrl = qurbanDetail.documentationUrl || null
  }

  const payload: AdminRecordPayload = {
    categoryCode: base.categoryCode,
    title: base.title.trim(),
    description: base.description.trim(),
    region: base.region.trim(),
    year: Number(base.year) || currentYear,
    status: base.status,
    totalBeneficiaries: Math.max(0, Number(base.totalBeneficiaries) || 0),
    coverImageUrl,
    detail: buildCategoryDetail(),
    photoFile: supportsPhotoUpload.value ? photoFile.value : null,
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
              placeholder="Contoh: Bantuan 8 Unit Komputer Lab Madrasah Al-Falah"
              class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand"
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
              placeholder="Ringkasan realisasi program yang akan ditampilkan secara transparan kepada publik..."
              class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand"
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
                placeholder="Jakarta Selatan"
                class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand"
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
                class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink tabular-nums focus:border-brand"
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
                class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink tabular-nums focus:border-brand"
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
                    placeholder="Contoh: Ahmad Rohim"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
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
                    placeholder="Madrasah Al-Hikmah"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
                  >
                </div>
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Bidang Ajar</label>
                  <input
                    v-model="teacherDetail.teachingField"
                    type="text"
                    required
                    placeholder="Tahfidz & Bahasa Arab / Matematika"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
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
                    placeholder="Semester I 2026"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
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
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink tabular-nums"
                  >
                </div>
              </div>

              <div>
                <label class="mb-1 block text-xs font-semibold text-ink">Skema Subsidi</label>
                <input
                  v-model="teacherDetail.subsidyScheme"
                  type="text"
                  required
                  placeholder="Tunjangan Bulanan Pengajar CSR"
                  class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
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
                    placeholder="PC Desktop Core i5 & Meja Lab"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
                  >
                </div>
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Jumlah Unit</label>
                  <input
                    v-model.number="sarprasDetail.unitCount"
                    type="number"
                    min="1"
                    required
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink tabular-nums"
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
                    placeholder="Perangkat Komputer / Proyektor / Furnitur"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
                  >
                </div>
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Lembaga Penerima</label>
                  <input
                    v-model="sarprasDetail.recipientInstitution"
                    type="text"
                    required
                    placeholder="MTs Nurul Iman Depok"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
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
                    placeholder="Jumat Berkah Batch #24"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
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
                    placeholder="11:30 - 13:30 WIB"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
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
                    placeholder="Masjid Raya Al-Ikhlas & Sekitar Stasiun"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
                  >
                </div>
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Target Sasaran</label>
                  <input
                    v-model="mealDetail.targetAudience"
                    type="text"
                    required
                    placeholder="Pekerja harian, ojol, & warga sekitar"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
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
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink tabular-nums"
                  >
                </div>
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Realisasi Porsi</label>
                  <input
                    v-model.number="mealDetail.realizedPortions"
                    type="number"
                    min="0"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink tabular-nums"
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
                    placeholder="1447 H"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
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
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink tabular-nums"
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
                    placeholder="Bobot 450-500 kg (Kelas A)"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
                  >
                </div>
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Estimasi Paket Daging</label>
                  <input
                    v-model.number="qurbanDetail.estimatedPackages"
                    type="number"
                    min="1"
                    required
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink tabular-nums"
                  >
                </div>
              </div>

              <div>
                <label class="mb-1 block text-xs font-semibold text-ink">Lokasi Penyembelihan &amp; Distribusi</label>
                <input
                  v-model="qurbanDetail.distributionLocation"
                  type="text"
                  required
                  placeholder="Masjid Jami Al-Barokah & Desa Binaan Bogor"
                  class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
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
                    placeholder="BAZNAS / LAZISMU / Dompet Dhuafa"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
                  >
                </div>
                <div>
                  <label class="mb-1 block text-xs font-semibold text-ink">Jenis Program / Peruntukan</label>
                  <input
                    v-model="lazisDetail.programType"
                    type="text"
                    required
                    placeholder="Zakat Perusahaan / Infak Tanggap Bencana"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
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
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink tabular-nums"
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
                    placeholder="BAZNAS-2026-0098412"
                    class="w-full rounded-lg border border-border bg-surface px-3 py-2 font-mono text-sm text-ink"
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

            <!-- Photo Upload for Sarpras, Meal, Qurban -->
            <div v-if="supportsPhotoUpload" class="pt-1">
              <FileDropzone
                v-model="photoFile"
                label="Foto Dokumentasi Publik (Opsional)"
                hint="Unggah foto baru (JPG/PNG/WebP, maks. 5 MB) atau gunakan dokumentasi bawaan."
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
            class="inline-flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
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

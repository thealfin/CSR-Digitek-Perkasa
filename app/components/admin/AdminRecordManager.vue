<script setup lang="ts">
import { Database, Pencil, Plus, Search, Trash2 } from 'lucide-vue-next'
import {
  CSR_CATEGORIES,
  CSR_CATEGORY_CODES,
  RECORD_STATUS_LABELS,
  type CsrCategoryCode,
  type CsrFullRecord,
  type LazisContributionDetail,
  type MealScheduleDetail,
  type QurbanAnimalDetail,
  type RecordPublishStatus,
  type SarprasAssetDetail,
  type StudentScholarshipDetail,
  type TeacherSubsidyDetail,
} from '#shared/types/csr'
import {
  formatDateID,
  formatNumberID,
  formatRupiah,
  maskPersonalName,
  redactReceiptRef,
} from '#shared/utils/formatters'

const props = defineProps<{
  records: CsrFullRecord[]
  activeCategory: CsrCategoryCode
  initialStatus?: RecordPublishStatus | ''
  initialQuery?: string
  loading?: boolean
  mutating?: boolean
}>()

const emit = defineEmits<{
  changeCategory: [category: CsrCategoryCode]
  filterChange: [filters: { category: CsrCategoryCode; status: RecordPublishStatus | ''; q: string }]
  createNew: [category: CsrCategoryCode]
  editRecord: [record: CsrFullRecord]
  changeStatus: [payload: { id: string; status: RecordPublishStatus }]
  deleteRecord: [id: string]
}>()

const statusFilter = ref<RecordPublishStatus | ''>(props.initialStatus ?? '')
const searchQuery = ref(props.initialQuery ?? '')
const confirmingDeleteId = ref<string | null>(null)
const syncingExternalFilters = ref(false)

watch(
  () => [props.initialStatus, props.initialQuery] as const,
  ([nextStatus, nextQuery]) => {
    const normalizedStatus = nextStatus ?? ''
    const normalizedQuery = nextQuery ?? ''
    if (statusFilter.value === normalizedStatus && searchQuery.value === normalizedQuery) return
    syncingExternalFilters.value = true
    statusFilter.value = normalizedStatus
    searchQuery.value = normalizedQuery
    syncingExternalFilters.value = false
  },
)

let searchTimer: ReturnType<typeof setTimeout> | null = null

function emitFilters(cat?: CsrCategoryCode) {
  emit('filterChange', {
    category: cat ?? props.activeCategory,
    status: statusFilter.value,
    q: searchQuery.value.trim(),
  })
}

function selectCategory(cat: CsrCategoryCode) {
  confirmingDeleteId.value = null
  emit('changeCategory', cat)
  emitFilters(cat)
}

watch(statusFilter, () => {
  if (syncingExternalFilters.value) return
  emitFilters()
})
watch(searchQuery, () => {
  if (syncingExternalFilters.value) return
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => emitFilters(), 250)
})

const STATUS_OPTIONS: RecordPublishStatus[] = ['DRAFT', 'PUBLISHED', 'ARCHIVED']

function statusDotClass(status: RecordPublishStatus): string {
  if (status === 'PUBLISHED') return 'bg-verified'
  if (status === 'DRAFT') return 'bg-warning'
  return 'bg-ink-subtle'
}

function getCategoryHighlight(record: CsrFullRecord): { primary: string; secondary: string } {
  switch (record.categoryCode) {
    case 'TEACHER_SUBSIDY': {
      const d = record.detail as TeacherSubsidyDetail
      return {
        primary: `${maskPersonalName(d.honorific, d.teacherFullName)} (${d.institutionName})`,
        secondary: `${d.teachingField} · ${d.subsidyPeriod}`,
      }
    }
    case 'STUDENT_SCHOLARSHIP': {
      const d = record.detail as StudentScholarshipDetail
      const fundingText =
        d.fundingType === 'PER_SEMESTER'
          ? `${formatRupiah(d.amountIdr)}/smt × ${d.semesterCount} smt`
          : `${formatRupiah(d.amountIdr)} (Sekaligus)`
      return {
        primary: `[${d.educationLevel}] ${maskPersonalName(d.honorific, d.studentFullName)} — ${d.universityName}`,
        secondary: `${d.studyProgram} · ${fundingText}`,
      }
    }
    case 'SARPRAS_ASSET': {
      const d = record.detail as SarprasAssetDetail
      return {
        primary: `${d.itemName} (${formatNumberID(d.unitCount)} unit)`,
        secondary: `${d.recipientInstitution} · ${d.assetCategory}`,
      }
    }
    case 'MEAL_SCHEDULE': {
      const d = record.detail as MealScheduleDetail
      return {
        primary: `${d.batchName} — ${formatDateID(d.scheduledDate)}`,
        secondary: `${formatNumberID(d.realizedPortions)}/${formatNumberID(d.plannedPortions)} porsi`,
      }
    }
    case 'QURBAN_ANIMAL': {
      const d = record.detail as QurbanAnimalDetail
      return {
        primary: `${formatNumberID(d.animalCount)} ekor ${d.animalType.toLowerCase()} (${d.hijriYear})`,
        secondary: `${d.weightClass} · ~${formatNumberID(d.estimatedPackages)} paket`,
      }
    }
    case 'LAZIS_CONTRIBUTION': {
      const d = record.detail as LazisContributionDetail
      return {
        primary: `${d.lazisName} — ${formatRupiah(d.amountIdr)}`,
        secondary: `${d.programType} · ${redactReceiptRef(d.receiptReference)}`,
      }
    }
  }
}

function handleStatusChange(recordId: string, event: Event) {
  const val = (event.target as HTMLSelectElement).value as RecordPublishStatus
  emit('changeStatus', { id: recordId, status: val })
}

function confirmDelete(id: string) {
  confirmingDeleteId.value = null
  emit('deleteRecord', id)
}
</script>

<template>
  <section class="overflow-hidden rounded-xl border border-border bg-surface">
    <!-- Header & Controls -->
    <div class="border-b border-border px-5 pt-5">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 class="font-display text-lg font-semibold text-navy-900">
            Data penyaluran CSR
          </h2>
          <p class="mt-0.5 text-xs text-ink-muted">
            Catatan berstatus Dipublikasikan tampil langsung pada halaman laporan publik perusahaan.
          </p>
        </div>

        <button
          type="button"
          class="inline-flex shrink-0 items-center justify-center gap-1.5 self-start rounded-lg bg-navy-800 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-navy-900 sm:self-auto"
          @click="emit('createNew', activeCategory)"
        >
          <Plus class="h-4 w-4" />
          <span>Tambah data</span>
        </button>
      </div>

      <!-- Category Underline Tabs -->
      <div class="mt-4 -mb-px flex gap-1 overflow-x-auto">
        <button
          v-for="code in CSR_CATEGORY_CODES"
          :key="code"
          type="button"
          class="shrink-0 rounded-t-md border-b-2 px-3 py-2.5 text-xs whitespace-nowrap transition-colors"
          :class="
            activeCategory === code
              ? 'border-navy-900 bg-navy-900/[0.05] font-semibold text-navy-900'
              : 'border-transparent font-medium text-ink-muted hover:text-navy-800'
          "
          @click="selectCategory(code)"
        >
          {{ CSR_CATEGORIES[code].shortLabel }}
        </button>
      </div>
    </div>

    <!-- Filter Row -->
    <div class="flex flex-col gap-3 border-b border-border bg-canvas/50 px-5 py-3.5 sm:flex-row sm:items-center">
      <div class="relative flex-1">
        <Search class="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
        <input
          v-model="searchQuery"
          type="search"
          placeholder="Cari judul, lembaga, atau wilayah"
          class="w-full rounded-lg border border-border bg-surface py-1.5 pr-3 pl-9 text-sm text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none"
        >
      </div>

      <select
        v-model="statusFilter"
        aria-label="Filter status publikasi"
        class="rounded-lg border border-border bg-surface px-3 py-1.5 text-sm text-ink focus:border-brand focus:outline-none"
      >
        <option value="">Semua status</option>
        <option v-for="st in STATUS_OPTIONS" :key="st" :value="st">
          {{ RECORD_STATUS_LABELS[st].label }}
        </option>
      </select>
    </div>

    <!-- Loading -->
    <div v-if="loading" class="divide-y divide-border">
      <div v-for="n in 4" :key="n" class="space-y-2 p-5">
        <div class="h-4 w-1/2 rounded bg-subtle" />
        <div class="h-3.5 w-3/4 rounded bg-subtle" />
      </div>
    </div>

    <!-- Empty -->
    <div v-else-if="records.length === 0" class="px-6 py-12 text-center">
      <Database class="mx-auto h-5 w-5 text-ink-subtle" />
      <p class="mt-3 text-sm font-medium text-ink">
        Belum ada data pada kategori ini
      </p>
      <p class="mt-1 text-xs text-ink-muted">
        Tambahkan data penyaluran baru atau ubah filter pencarian.
      </p>
    </div>

    <!-- Mobile Card View -->
    <ul v-else class="divide-y divide-border md:hidden">
      <li
        v-for="rec in records"
        :key="rec.id"
        class="space-y-3 p-4"
      >
        <div>
          <p class="text-sm font-medium text-ink">{{ rec.title }}</p>
          <p class="mt-0.5 text-xs text-ink-subtle tabular-nums">
            {{ rec.region }} &middot; {{ rec.year }} &middot; {{ formatNumberID(rec.totalBeneficiaries) }} penerima
          </p>
        </div>

        <div class="text-xs text-ink-muted">
          <p class="font-medium text-ink">{{ getCategoryHighlight(rec).primary }}</p>
          <p class="mt-0.5">{{ getCategoryHighlight(rec).secondary }}</p>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          <div class="inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-2.5 py-1">
            <span class="h-1.5 w-1.5 rounded-full" :class="statusDotClass(rec.status)" />
            <select
              :value="rec.status"
              :disabled="mutating"
              aria-label="Ubah status publikasi"
              class="bg-transparent text-xs font-medium text-ink focus:outline-none"
              @change="handleStatusChange(rec.id, $event)"
            >
              <option v-for="st in STATUS_OPTIONS" :key="st" :value="st">
                {{ RECORD_STATUS_LABELS[st].label }}
              </option>
            </select>
          </div>

          <div class="flex items-center gap-1.5">
            <button
              type="button"
              class="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink hover:bg-subtle"
              @click="emit('editRecord', rec)"
            >
              <Pencil class="h-3.5 w-3.5 text-ink-subtle" />
              <span>Ubah</span>
            </button>

            <template v-if="confirmingDeleteId === rec.id">
              <button
                type="button"
                :disabled="mutating"
                class="rounded-lg bg-danger px-2.5 py-1 text-xs font-medium text-white"
                @click="confirmDelete(rec.id)"
              >
                Konfirmasi
              </button>
              <button
                type="button"
                class="rounded-lg border border-border px-2 py-1 text-xs text-ink-muted"
                @click="confirmingDeleteId = null"
              >
                Batal
              </button>
            </template>
            <button
              v-else
              type="button"
              class="inline-flex items-center justify-center rounded-lg border border-border p-1.5 text-ink-muted hover:border-red-200 hover:bg-danger-soft hover:text-danger"
              aria-label="Hapus data"
              @click="confirmingDeleteId = rec.id"
            >
              <Trash2 class="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </li>
    </ul>

    <!-- Desktop Table (Zero Double Status Badge + Select) -->
    <div v-if="!loading && records.length > 0" class="hidden overflow-x-auto md:block">
      <table class="w-full border-collapse text-left text-sm">
        <thead>
          <tr class="border-b border-navy-800 bg-navy-900 text-xs font-medium text-slate-100">
            <th class="px-5 py-3">Program</th>
            <th class="px-5 py-3">Detail kategori</th>
            <th class="px-5 py-3 text-right">Penerima</th>
            <th class="px-5 py-3">Status</th>
            <th class="px-5 py-3 text-right">Aksi</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-border">
          <tr
            v-for="rec in records"
            :key="rec.id"
            class="hover:bg-canvas/70"
          >
            <td class="max-w-xs px-5 py-3.5 align-top">
              <p class="font-medium text-ink">{{ rec.title }}</p>
              <p class="mt-0.5 text-xs text-ink-subtle tabular-nums">
                {{ rec.region }} &middot; {{ rec.year }}
              </p>
            </td>

            <td class="max-w-sm px-5 py-3.5 align-top">
              <p class="text-xs font-medium text-ink">{{ getCategoryHighlight(rec).primary }}</p>
              <p class="mt-0.5 text-xs text-ink-muted">{{ getCategoryHighlight(rec).secondary }}</p>
            </td>

            <td class="whitespace-nowrap px-5 py-3.5 text-right align-top font-medium text-ink tabular-nums">
              {{ formatNumberID(rec.totalBeneficiaries) }}
            </td>

            <td class="whitespace-nowrap px-5 py-3.5 align-top">
              <div class="inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-2.5 py-1">
                <span class="h-1.5 w-1.5 shrink-0 rounded-full" :class="statusDotClass(rec.status)" />
                <select
                  :value="rec.status"
                  :disabled="mutating"
                  aria-label="Ubah status publikasi"
                  class="bg-transparent text-xs font-medium text-ink focus:outline-none"
                  @change="handleStatusChange(rec.id, $event)"
                >
                  <option v-for="st in STATUS_OPTIONS" :key="st" :value="st">
                    {{ RECORD_STATUS_LABELS[st].label }}
                  </option>
                </select>
              </div>
            </td>

            <td class="whitespace-nowrap px-5 py-3.5 text-right align-top">
              <div class="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  class="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-subtle"
                  @click="emit('editRecord', rec)"
                >
                  <Pencil class="h-3.5 w-3.5 text-ink-subtle" />
                  <span>Ubah</span>
                </button>

                <template v-if="confirmingDeleteId === rec.id">
                  <button
                    type="button"
                    :disabled="mutating"
                    class="rounded-lg bg-danger px-2.5 py-1.5 text-xs font-medium text-white hover:opacity-90"
                    @click="confirmDelete(rec.id)"
                  >
                    Konfirmasi
                  </button>
                  <button
                    type="button"
                    class="rounded-lg border border-border px-2 py-1.5 text-xs text-ink-muted"
                    @click="confirmingDeleteId = null"
                  >
                    Batal
                  </button>
                </template>
                <button
                  v-else
                  type="button"
                  class="inline-flex items-center justify-center rounded-lg border border-border bg-surface p-1.5 text-ink-muted hover:border-red-200 hover:bg-danger-soft hover:text-danger"
                  aria-label="Hapus data"
                  @click="confirmingDeleteId = rec.id"
                >
                  <Trash2 class="h-3.5 w-3.5" />
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

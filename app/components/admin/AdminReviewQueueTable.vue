<script setup lang="ts">
import { Inbox, Search } from 'lucide-vue-next'
import StatusBadge from '~/components/common/StatusBadge.vue'
import {
  APPLICANT_TYPE_LABELS,
  CSR_CATEGORIES,
  CSR_CATEGORY_CODES,
  SUBMISSION_STATUS_LABELS,
  type CsrCategoryCode,
  type CsrSubmissionDto,
  type SubmissionStatus,
} from '#shared/types/csr'
import { formatDateID, formatRupiah } from '#shared/utils/formatters'

const props = defineProps<{
  submissions: CsrSubmissionDto[]
  initialStatus?: SubmissionStatus | ''
  initialCategory?: CsrCategoryCode | ''
  initialQuery?: string
  loading?: boolean
}>()

const emit = defineEmits<{
  filterChange: [filters: { status: SubmissionStatus | ''; category: CsrCategoryCode | ''; q: string }]
}>()

const statusFilter = ref<SubmissionStatus | ''>(props.initialStatus ?? '')
const categoryFilter = ref<CsrCategoryCode | ''>(props.initialCategory ?? '')
const searchQuery = ref(props.initialQuery ?? '')
const syncingExternalFilters = ref(false)

watch(
  () => [props.initialStatus, props.initialCategory, props.initialQuery] as const,
  ([nextStatus, nextCat, nextQuery]) => {
    const s = nextStatus ?? ''
    const c = nextCat ?? ''
    const q = nextQuery ?? ''
    if (statusFilter.value === s && categoryFilter.value === c && searchQuery.value === q) return
    syncingExternalFilters.value = true
    statusFilter.value = s
    categoryFilter.value = c
    searchQuery.value = q
    syncingExternalFilters.value = false
  },
)

const ALL_STATUSES: SubmissionStatus[] = [
  'SUBMITTED',
  'UNDER_REVIEW',
  'REVISION_REQUESTED',
  'APPROVED',
  'FUNDS_RELEASED',
  'PROOF_SUBMITTED',
  'DISBURSED',
  'REJECTED',
  'DRAFT',
]

let searchTimer: ReturnType<typeof setTimeout> | null = null

function emitFilters() {
  emit('filterChange', {
    status: statusFilter.value,
    category: categoryFilter.value,
    q: searchQuery.value.trim(),
  })
}

watch([statusFilter, categoryFilter], () => {
  if (syncingExternalFilters.value) return
  emitFilters()
})
watch(searchQuery, () => {
  if (syncingExternalFilters.value) return
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => emitFilters(), 250)
})

function resetFilters() {
  statusFilter.value = ''
  categoryFilter.value = ''
  searchQuery.value = ''
  emitFilters()
}

function shortApplicantType(type: CsrSubmissionDto['applicantType']): string {
  const full = APPLICANT_TYPE_LABELS[type] || type
  return full.split('(')[0]?.trim() || full
}

function isMissingFundReleaseProof(item: CsrSubmissionDto): boolean {
  if (
    item.status !== 'FUNDS_RELEASED' &&
    item.status !== 'PROOF_SUBMITTED' &&
    item.status !== 'DISBURSED'
  ) {
    return false
  }
  return !item.attachments.some((att) => att.kind === 'FUND_RELEASE_PROOF')
}
</script>

<template>
  <section class="overflow-hidden rounded-xl border border-border bg-surface">
    <!-- Header & Filters -->
    <div class="border-b border-border p-5">
      <div>
        <h2 class="font-display text-lg font-semibold text-navy-900">
          Antrean pengajuan
        </h2>
        <p class="mt-0.5 text-xs text-ink-muted">
          Periksa proposal, tinjau berkas privat melalui tautan sementara 15 menit, unggah bukti pencairan, dan publikasikan penyaluran.
        </p>
      </div>

      <div class="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div class="relative sm:col-span-2">
          <Search class="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
          <input
            v-model="searchQuery"
            type="search"
            placeholder="Cari kode, judul, pemohon, atau wilayah"
            class="w-full rounded-lg border border-border bg-surface py-1.5 pr-3 pl-9 text-sm text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none"
          >
        </div>

        <select
          v-model="statusFilter"
          aria-label="Filter status pengajuan"
          class="w-full rounded-lg border border-border bg-surface px-3 py-1.5 text-sm text-ink focus:border-brand focus:outline-none"
        >
          <option value="">Semua status</option>
          <option v-for="st in ALL_STATUSES" :key="st" :value="st">
            {{ SUBMISSION_STATUS_LABELS[st].label }}
          </option>
        </select>

        <select
          v-model="categoryFilter"
          aria-label="Filter kategori CSR"
          class="w-full rounded-lg border border-border bg-surface px-3 py-1.5 text-sm text-ink focus:border-brand focus:outline-none"
        >
          <option value="">Semua kategori</option>
          <option v-for="code in CSR_CATEGORY_CODES" :key="code" :value="code">
            {{ CSR_CATEGORIES[code].shortLabel }}
          </option>
        </select>
      </div>
    </div>

    <!-- Loading -->
    <div v-if="loading" class="divide-y divide-border">
      <div v-for="n in 4" :key="n" class="space-y-2 p-5">
        <div class="h-4 w-1/3 rounded bg-subtle" />
        <div class="h-3.5 w-2/3 rounded bg-subtle" />
      </div>
    </div>

    <!-- Empty -->
    <div v-else-if="submissions.length === 0" class="px-6 py-12 text-center">
      <Inbox class="mx-auto h-5 w-5 text-ink-subtle" />
      <p class="mt-3 text-sm font-medium text-ink">
        Tidak ada pengajuan yang cocok
      </p>
      <button
        v-if="statusFilter || categoryFilter || searchQuery"
        type="button"
        class="mt-3 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-subtle"
        @click="resetFilters"
      >
        Atur ulang filter
      </button>
    </div>

    <!-- Mobile List -->
    <ul v-else class="divide-y divide-border md:hidden">
      <li
        v-for="item in submissions"
        :key="item.id"
        class="space-y-2.5 p-4"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="font-mono text-xs text-ink-muted">{{ item.submissionCode }}</span>
          <StatusBadge :status="item.status" />
        </div>
        <div>
          <p class="text-sm font-medium text-ink">{{ item.title }}</p>
          <p class="mt-0.5 text-xs text-ink-muted">
            {{ item.organizationName || item.applicantName }} &middot; {{ item.region }}
          </p>
        </div>
        <div class="flex items-center justify-between border-t border-border pt-2.5 text-xs">
          <div>
            <span class="font-medium text-ink tabular-nums">{{ formatRupiah(item.requestedAmountIdr) }}</span>
            <p v-if="isMissingFundReleaseProof(item)" class="mt-0.5 text-[11px] font-medium text-warning">
              Belum ada bukti cair
            </p>
          </div>
          <NuxtLink
            :to="`/admin/pengajuan/${item.id}`"
            class="rounded-lg border border-border bg-surface px-3 py-1 text-xs font-medium text-ink hover:bg-subtle"
          >
            Tinjau
          </NuxtLink>
        </div>
      </li>
    </ul>

    <!-- Desktop Table -->
    <div v-if="!loading && submissions.length > 0" class="hidden overflow-x-auto md:block">
      <table class="w-full border-collapse text-left text-sm">
        <thead>
          <tr class="border-b border-navy-800 bg-navy-900 text-xs font-medium text-slate-100">
            <th class="px-5 py-3">Kode</th>
            <th class="px-5 py-3">Pemohon</th>
            <th class="px-5 py-3">Kategori</th>
            <th class="px-5 py-3">Judul &amp; wilayah</th>
            <th class="px-5 py-3 text-right">Estimasi</th>
            <th class="px-5 py-3">Status</th>
            <th class="px-5 py-3 text-right">Aksi</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-border">
          <tr
            v-for="item in submissions"
            :key="item.id"
            class="hover:bg-canvas/70"
          >
            <td class="whitespace-nowrap px-5 py-3.5 align-top">
              <span class="font-mono text-xs text-ink">{{ item.submissionCode }}</span>
              <p class="mt-0.5 text-[11px] text-ink-subtle tabular-nums">{{ formatDateID(item.createdAt) }}</p>
            </td>

            <td class="px-5 py-3.5 align-top">
              <p class="font-medium text-ink">{{ item.organizationName || item.applicantName }}</p>
              <p class="text-xs text-ink-subtle">{{ shortApplicantType(item.applicantType) }}</p>
            </td>

            <td class="whitespace-nowrap px-5 py-3.5 align-top text-xs text-ink-muted">
              {{ CSR_CATEGORIES[item.categoryCode].shortLabel }}
            </td>

            <td class="max-w-xs px-5 py-3.5 align-top">
              <p class="line-clamp-2 font-medium text-ink">{{ item.title }}</p>
              <p class="mt-0.5 text-xs text-ink-subtle">
                {{ item.region }} &middot; {{ item.attachments.length }} berkas
              </p>
            </td>

            <td class="whitespace-nowrap px-5 py-3.5 text-right align-top font-medium text-ink tabular-nums">
              {{ formatRupiah(item.requestedAmountIdr) }}
            </td>

            <td class="whitespace-nowrap px-5 py-3.5 align-top">
              <StatusBadge :status="item.status" />
              <p
                v-if="isMissingFundReleaseProof(item)"
                class="mt-1 text-[11px] font-medium text-warning"
              >
                Belum ada bukti cair
              </p>
            </td>

            <td class="whitespace-nowrap px-5 py-3.5 text-right align-top">
              <NuxtLink
                :to="`/admin/pengajuan/${item.id}`"
                class="inline-flex items-center rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-subtle"
              >
                Tinjau
              </NuxtLink>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<script setup lang="ts">
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  LogOut,
  ShieldAlert,
  X,
} from 'lucide-vue-next'
import AdminAnalyticsSection from '~/components/admin/AdminAnalyticsSection.vue'
import AdminApplicantsTable from '~/components/admin/AdminApplicantsTable.vue'
import AdminKpiStrip from '~/components/admin/AdminKpiStrip.vue'
import AdminRecordManager from '~/components/admin/AdminRecordManager.vue'
import AdminRecordModal from '~/components/admin/AdminRecordModal.vue'
import AdminReviewQueueTable from '~/components/admin/AdminReviewQueueTable.vue'
import AdminSidebar, { type AdminTabKey } from '~/components/admin/AdminSidebar.vue'
import StatusBadge from '~/components/common/StatusBadge.vue'
import {
  CSR_CATEGORIES,
  CSR_CATEGORY_CODES,
  type CsrCategoryCode,
  type CsrFullRecord,
  type CsrSubmissionDto,
  type RecordPublishStatus,
  type SubmissionStatus,
} from '#shared/types/csr'
import { formatDateID, formatNumberID, formatRupiah } from '#shared/utils/formatters'
import {
  isBrowserReloadNavigation,
  loadPageCheckpoint,
  savePageCheckpoint,
  useScrollCheckpoint,
} from '~/composables/usePageCheckpoint'
import type { AdminRecordPayload } from '~/stores/adminCsr'

definePageMeta({
  layout: false,
})

useSeoMeta({
  title: 'Panel Admin Tim CSR — PT. Digital Teknologi Perkasa',
  description:
    'Ruang kerja Tim CSR PT. Digital Teknologi Perkasa untuk pemeriksaan pengajuan bantuan, pencatatan bukti pencairan dana, dan pengelolaan laporan penyaluran.',
})

const authStore = useAuthStore()
const adminStore = useAdminCsrStore()
const router = useRouter()
const route = useRoute()
const requestFetch = useRequestFetch()

const VALID_TABS: AdminTabKey[] = ['overview', 'queue', 'records', 'applicants']

function parseTabFromQuery(value: unknown): AdminTabKey {
  if (typeof value === 'string' && VALID_TABS.includes(value as AdminTabKey)) {
    return value as AdminTabKey
  }
  return 'overview'
}

const activeView = ref<AdminTabKey>(parseTabFromQuery(route.query.tab))
const { restoreScrollCheckpoint } = useScrollCheckpoint(() => '/admin')

interface AdminWorkspaceCheckpoint {
  activeView: AdminTabKey
  activeRecordCategory: CsrCategoryCode
  recordFilter: {
    status: RecordPublishStatus | ''
    q: string
  }
  queueFilter: {
    status: SubmissionStatus | ''
    category: CsrCategoryCode | ''
    q: string
  }
}

function getAdminCheckpointKey(): string | null {
  return authStore.user?.id ? `admin:${authStore.user.id}` : null
}

function persistAdminCheckpoint() {
  if (!import.meta.client) return
  const key = getAdminCheckpointKey()
  if (!key) return
  savePageCheckpoint<AdminWorkspaceCheckpoint>(
    key,
    {
      activeView: activeView.value,
      activeRecordCategory: activeRecordCategory.value,
      recordFilter: { ...recordFilter },
      queueFilter: { ...queueFilter },
    },
    { userScoped: true },
  )
}

watch(
  () => route.query.tab,
  (tab) => {
    activeView.value = parseTabFromQuery(tab)
    persistAdminCheckpoint()
  },
)

function selectTab(tab: AdminTabKey) {
  activeView.value = tab
  persistAdminCheckpoint()
  const nextQuery = { ...route.query }
  if (tab === 'overview') {
    delete nextQuery.tab
  } else {
    nextQuery.tab = tab
  }
  void router.replace({ query: nextQuery })
}

// Queue Filter state
const queueFilter = reactive<{
  status: SubmissionStatus | ''
  category: CsrCategoryCode | ''
  q: string
}>({
  status: '',
  category: '',
  q: '',
})

// Records Manager & Modal state
const activeRecordCategory = ref<CsrCategoryCode>('TEACHER_SUBSIDY')
const recordFilter = reactive<{
  status: RecordPublishStatus | ''
  q: string
}>({
  status: '',
  q: '',
})
const modalOpen = ref(false)
const editingRecord = ref<CsrFullRecord | null>(null)

async function loadAllAdminData(fetcher?: ReturnType<typeof useRequestFetch>) {
  await Promise.all([
    adminStore.fetchOverview(fetcher),
    adminStore.fetchSubmissions(queueFilter, fetcher),
    adminStore.fetchRecords(
      {
        category: activeRecordCategory.value,
        status: recordFilter.status,
        q: recordFilter.q,
      },
      fetcher,
    ),
    adminStore.fetchApplicants(fetcher),
  ])
}

await useAsyncData('admin-init', async () => {
  if (!authStore.initialized) {
    await authStore.fetchMe(requestFetch)
  }
  if (authStore.isAdmin) {
    await loadAllAdminData(requestFetch)
  }
  return true
})

onMounted(async () => {
  const isReload = isBrowserReloadNavigation()
  if (!authStore.isAdmin) return

  const key = getAdminCheckpointKey()
  const saved = key
    ? loadPageCheckpoint<AdminWorkspaceCheckpoint>(key, { userScoped: true })
    : null

  if (saved) {
    let needsRefetchRecords = false
    let needsRefetchQueue = false

    if (!route.query.tab && VALID_TABS.includes(saved.activeView) && saved.activeView !== activeView.value) {
      activeView.value = saved.activeView
    }
    if (CSR_CATEGORY_CODES.includes(saved.activeRecordCategory)) {
      if (saved.activeRecordCategory !== activeRecordCategory.value) {
        activeRecordCategory.value = saved.activeRecordCategory
        needsRefetchRecords = true
      }
    }
    if (saved.recordFilter) {
      if (
        saved.recordFilter.status !== recordFilter.status ||
        saved.recordFilter.q !== recordFilter.q
      ) {
        recordFilter.status = saved.recordFilter.status
        recordFilter.q = saved.recordFilter.q
        needsRefetchRecords = true
      }
    }
    if (saved.queueFilter) {
      if (
        saved.queueFilter.status !== queueFilter.status ||
        saved.queueFilter.category !== queueFilter.category ||
        saved.queueFilter.q !== queueFilter.q
      ) {
        queueFilter.status = saved.queueFilter.status
        queueFilter.category = saved.queueFilter.category
        queueFilter.q = saved.queueFilter.q
        needsRefetchQueue = true
      }
    }

    const jobs: Promise<unknown>[] = []
    if (needsRefetchRecords) {
      jobs.push(
        adminStore.fetchRecords({
          category: activeRecordCategory.value,
          status: recordFilter.status,
          q: recordFilter.q,
        }),
      )
    }
    if (needsRefetchQueue) {
      jobs.push(adminStore.fetchSubmissions(queueFilter))
    }
    if (jobs.length > 0) {
      await Promise.all(jobs)
    }
  } else {
    persistAdminCheckpoint()
  }

  if (isReload) {
    restoreScrollCheckpoint()
  }
})

watch(
  () => authStore.isAdmin,
  async (isAdmin) => {
    if (isAdmin) {
      await loadAllAdminData()
    } else {
      modalOpen.value = false
      adminStore.reset()
    }
  },
)

async function handleLogout() {
  await authStore.logout()
  adminStore.reset()
  await router.push('/')
}

// Queue handlers
async function handleQueueFilterChange(filter: {
  status: SubmissionStatus | ''
  category: CsrCategoryCode | ''
  q: string
}) {
  queueFilter.status = filter.status
  queueFilter.category = filter.category
  queueFilter.q = filter.q
  persistAdminCheckpoint()
  await adminStore.fetchSubmissions(queueFilter)
}

function isMissingFundReleaseProof(sub: CsrSubmissionDto): boolean {
  if (
    sub.status !== 'FUNDS_RELEASED' &&
    sub.status !== 'PROOF_SUBMITTED' &&
    sub.status !== 'DISBURSED'
  ) {
    return false
  }
  return !sub.attachments.some((att) => att.kind === 'FUND_RELEASE_PROOF')
}

// Records CRUD handlers
async function handleRecordCategoryChange(category: CsrCategoryCode) {
  activeRecordCategory.value = category
  persistAdminCheckpoint()
}

async function handleRecordFilterChange(filter: {
  category: CsrCategoryCode
  status: RecordPublishStatus | ''
  q: string
}) {
  activeRecordCategory.value = filter.category
  recordFilter.status = filter.status
  recordFilter.q = filter.q
  persistAdminCheckpoint()
  await adminStore.fetchRecords(filter)
}

function jumpToCategoryManager(category: CsrCategoryCode) {
  activeRecordCategory.value = category
  selectTab('records')
  void adminStore.fetchRecords({
    category,
    status: recordFilter.status,
    q: recordFilter.q,
  })
}

function openCreateRecordModal(category: CsrCategoryCode) {
  adminStore.clearFeedback()
  activeRecordCategory.value = category
  editingRecord.value = null
  modalOpen.value = true
}

function openEditRecordModal(record: CsrFullRecord) {
  adminStore.clearFeedback()
  editingRecord.value = record
  modalOpen.value = true
}

async function handleSaveRecord(payload: AdminRecordPayload, editingId?: string) {
  const saved = editingId
    ? await adminStore.updateRecord(editingId, payload)
    : await adminStore.createRecord(payload)

  if (saved) {
    modalOpen.value = false
    editingRecord.value = null
    await adminStore.fetchRecords({
      category: activeRecordCategory.value,
      status: recordFilter.status,
      q: recordFilter.q,
    })
  }
}

async function handleRecordStatusChange(recordId: string, status: RecordPublishStatus) {
  await adminStore.updateRecord(recordId, { status })
}

async function handleDeleteRecord(recordId: string) {
  await adminStore.deleteRecord(recordId)
}

async function handleModerateApplicant(payload: {
  id: string
  isVerified?: boolean
  isActive?: boolean
}) {
  await adminStore.moderateApplicant(payload.id, {
    isVerified: payload.isVerified,
    isActive: payload.isActive,
  })
}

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
          <span class="truncate font-display text-sm font-semibold text-white">
            Admin CSR Digitek
          </span>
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
          Halaman ini terbatas untuk akun Tim CSR yang berwenang memeriksa permohonan bantuan dan mengelola data penyaluran perusahaan.
        </p>

        <div class="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <NuxtLink
            to="/masuk?redirect=/admin"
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
        :active-tab="activeView"
        :pending-queue-count="pendingQueueCount"
        :published-records-count="totalRecordsCount"
        :applicants-count="adminStore.applicants.length"
        @select-tab="selectTab"
      />

      <main class="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
        <div class="mx-auto max-w-6xl space-y-6">
          <!-- Feedback Banners -->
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

          <!-- VIEW 1: RINGKASAN -->
          <template v-if="activeView === 'overview'">
            <div>
              <h1 class="font-display text-xl font-semibold text-navy-900 sm:text-2xl">
                Ringkasan operasional
              </h1>
              <p class="mt-1 text-sm text-ink-muted">
                Pantau antrean permohonan bantuan dan status publikasi enam kategori program CSR perusahaan.
              </p>
            </div>

            <AdminKpiStrip
              :overview="adminStore.overview"
              :submissions="adminStore.submissions"
              :loading="adminStore.loadingOverview"
            />

            <AdminAnalyticsSection
              :overview="adminStore.overview"
              :submissions="adminStore.submissions"
              :loading="adminStore.loadingOverview"
            />

            <!-- 6-Category Breakdown Table -->
            <section class="overflow-hidden rounded-xl border border-border bg-surface">
              <div class="border-b border-border px-5 py-4">
                <h2 class="font-display text-sm font-semibold text-navy-900">
                  Rekapitulasi kategori program
                </h2>
              </div>

              <div class="overflow-x-auto">
                <table class="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr class="border-b border-navy-800 bg-navy-900 text-xs font-medium text-slate-100">
                      <th class="px-5 py-3">Kategori</th>
                      <th class="px-5 py-3 text-right">Dipublikasikan</th>
                      <th class="px-5 py-3 text-right">Draf</th>
                      <th class="px-5 py-3 text-right">Diarsipkan</th>
                      <th class="px-5 py-3 text-right">Penerima manfaat</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-border">
                    <tr
                      v-for="row in adminStore.overview?.categoryBreakdown ?? []"
                      :key="row.categoryCode"
                      class="cursor-pointer hover:bg-canvas"
                      @click="jumpToCategoryManager(row.categoryCode)"
                    >
                      <td class="whitespace-nowrap px-5 py-3 font-medium text-ink">
                        {{ CSR_CATEGORIES[row.categoryCode].label }}
                      </td>
                      <td class="whitespace-nowrap px-5 py-3 text-right font-medium text-verified tabular-nums">
                        {{ formatNumberID(row.publishedCount) }}
                      </td>
                      <td class="whitespace-nowrap px-5 py-3 text-right text-ink-muted tabular-nums">
                        {{ formatNumberID(row.draftCount) }}
                      </td>
                      <td class="whitespace-nowrap px-5 py-3 text-right text-ink-subtle tabular-nums">
                        {{ formatNumberID(row.archivedCount) }}
                      </td>
                      <td class="whitespace-nowrap px-5 py-3 text-right font-medium text-ink tabular-nums">
                        {{ formatNumberID(row.totalBeneficiaries) }}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

            <!-- Recent Submissions -->
            <section class="overflow-hidden rounded-xl border border-border bg-surface">
              <div class="flex items-center justify-between border-b border-border px-5 py-4">
                <h2 class="font-display text-sm font-semibold text-ink">
                  Pengajuan terbaru
                </h2>
                <button
                  type="button"
                  class="text-xs font-medium text-brand-hover hover:underline"
                  @click="selectTab('queue')"
                >
                  Lihat semua
                </button>
              </div>

              <ul
                v-if="(adminStore.overview?.recentSubmissions ?? []).length > 0"
                class="divide-y divide-border"
              >
                <li
                  v-for="sub in adminStore.overview?.recentSubmissions ?? []"
                  :key="sub.id"
                  class="flex flex-col gap-3 px-5 py-3.5 hover:bg-canvas sm:flex-row sm:items-center sm:justify-between"
                >
                  <div class="min-w-0">
                    <div class="flex flex-wrap items-center gap-2">
                      <span class="font-mono text-xs text-ink-muted">
                        {{ sub.submissionCode }}
                      </span>
                      <StatusBadge :status="sub.status" />
                      <span
                        v-if="isMissingFundReleaseProof(sub)"
                        class="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium bg-warning-soft text-warning"
                      >
                        <AlertTriangle class="h-3 w-3" />
                        <span>Belum ada bukti cair</span>
                      </span>
                      <span class="text-xs text-ink-subtle tabular-nums">
                        {{ formatDateID(sub.createdAt) }}
                      </span>
                    </div>
                    <p class="mt-1 truncate text-sm font-medium text-ink">
                      {{ sub.title }}
                    </p>
                    <p class="text-xs text-ink-muted">
                      {{ sub.organizationName }} &middot; {{ sub.region }} &middot;
                      <span class="font-medium text-ink tabular-nums">{{ formatRupiah(sub.requestedAmountIdr) }}</span>
                    </p>
                  </div>

                  <NuxtLink
                    :to="`/admin/pengajuan/${sub.id}`"
                    class="inline-flex shrink-0 self-start rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-subtle sm:self-center"
                  >
                    Tinjau
                  </NuxtLink>
                </li>
              </ul>
              <p v-else class="px-5 py-8 text-center text-xs text-ink-muted">
                Belum ada pengajuan terbaru.
              </p>
            </section>
          </template>

          <!-- VIEW 2: ANTREAN PENGAJUAN -->
          <AdminReviewQueueTable
            v-else-if="activeView === 'queue'"
            :submissions="adminStore.submissions"
            :loading="adminStore.loadingSubmissions"
            :initial-status="queueFilter.status"
            :initial-category="queueFilter.category"
            :initial-query="queueFilter.q"
            @filter-change="handleQueueFilterChange"
          />

          <!-- VIEW 3: DATA PENYALURAN -->
          <AdminRecordManager
            v-else-if="activeView === 'records'"
            :records="adminStore.records"
            :active-category="activeRecordCategory"
            :initial-status="recordFilter.status"
            :initial-query="recordFilter.q"
            :loading="adminStore.loadingRecords"
            :mutating="adminStore.mutating"
            @change-category="handleRecordCategoryChange"
            @filter-change="handleRecordFilterChange"
            @create-new="openCreateRecordModal"
            @edit-record="openEditRecordModal"
            @change-status="({ id, status }) => handleRecordStatusChange(id, status)"
            @delete-record="handleDeleteRecord"
          />

          <!-- VIEW 4: DATA PEMOHON -->
          <AdminApplicantsTable
            v-else-if="activeView === 'applicants'"
            :applicants="adminStore.applicants"
            :loading="adminStore.loadingApplicants"
            :mutating="adminStore.mutating"
            @moderate="handleModerateApplicant"
          />
        </div>
      </main>
    </div>

    <!-- 5-Category Create/Edit Record Modal -->
    <AdminRecordModal
      :open="modalOpen"
      :editing-record="editingRecord"
      :initial-category="activeRecordCategory"
      :mutating="adminStore.mutating"
      @close="modalOpen = false"
      @save="handleSaveRecord"
    />
  </div>
</template>

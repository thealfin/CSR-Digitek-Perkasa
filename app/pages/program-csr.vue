<script setup lang="ts">
import { computed, onMounted, ref, watch, type Component } from 'vue'
import {
  Award,
  Download,
  GraduationCap,
  HeartHandshake,
  Landmark,
  Monitor,
  RotateCcw,
  Search,
  Utensils,
} from 'lucide-vue-next'
import {
  CSR_CATEGORIES,
  CSR_CATEGORY_CODES,
  type CsrCategoryCode,
  type PublicCsrItem,
  type PublicImpactMetrics,
} from '#shared/types/csr'
import { formatNumberID, formatRupiah } from '#shared/utils/formatters'
import BrandArrowIcon from '~/components/common/BrandArrowIcon.vue'
import { categoryBoardMap } from '~/components/public/categories/categoryBoardMap'
import {
  isBrowserReloadNavigation,
  loadPageCheckpoint,
  savePageCheckpoint,
  useScrollCheckpoint,
} from '~/composables/usePageCheckpoint'
import { usePublicCsrStore, type PublicFilterState } from '~/stores/publicCsr'

useSeoMeta({
  title: 'Program CSR & Laporan Penyaluran — PT. Digital Teknologi Perkasa',
  description:
    'Tinjau laporan penyaluran dana CSR internal PT. Digital Teknologi Perkasa dalam enam kategori: Subsidi Pengajar, Beasiswa Mahasiswa, Sarana Pendidikan, Nasi Kotak, Hewan Qurban, dan LAZIS.',
  ogTitle: 'Program CSR & Laporan Penyaluran — PT. Digital Teknologi Perkasa',
  ogDescription:
    'Data penyaluran CSR terverifikasi yang dibiayai penuh dari anggaran internal PT. Digital Teknologi Perkasa. Dapat disaring per kategori, wilayah, tahun, dan diunduh dalam format CSV.',
  ogImage: 'https://csr.digitalteknologiperkasa.com/images/digitek.webp',
  ogType: 'website',
})

interface ProgramCsrCheckpoint {
  activeCategory: CsrCategoryCode
  filters: PublicFilterState
  metrics: PublicImpactMetrics | null
  items: PublicCsrItem[]
  total: number
  availableYears: number[]
  availableRegions: string[]
}

const CHECKPOINT_KEY = 'public-program-csr'
const publicStore = usePublicCsrStore()
const route = useRoute()
const router = useRouter()
const { restoreScrollCheckpoint } = useScrollCheckpoint(() => '/program-csr')

function parseCategoryQuery(raw: unknown): CsrCategoryCode | null {
  if (typeof raw !== 'string') return null
  const upper = raw.trim().toUpperCase()
  return CSR_CATEGORY_CODES.includes(upper as CsrCategoryCode) ? (upper as CsrCategoryCode) : null
}

const categoryIconMap: Record<CsrCategoryCode, Component> = {
  TEACHER_SUBSIDY: GraduationCap,
  STUDENT_SCHOLARSHIP: Award,
  SARPRAS_ASSET: Monitor,
  MEAL_SCHEDULE: Utensils,
  QURBAN_ANIMAL: HeartHandshake,
  LAZIS_CONTRIBUTION: Landmark,
}

const categoryStatusOptions: Record<CsrCategoryCode, Array<{ value: string; label: string }>> = {
  TEACHER_SUBSIDY: [
    { value: 'AKTIF', label: 'Aktif' },
    { value: 'SELESAI', label: 'Selesai' },
  ],
  STUDENT_SCHOLARSHIP: [
    { value: 'D3', label: 'Jenjang D3' },
    { value: 'D4', label: 'Jenjang D4' },
    { value: 'S1', label: 'Jenjang S1' },
    { value: 'S2', label: 'Jenjang S2' },
    { value: 'S3', label: 'Jenjang S3' },
    { value: 'PER_SEMESTER', label: 'Skema per semester' },
    { value: 'LUMP_SUM', label: 'Nominal sekaligus' },
    { value: 'AKTIF', label: 'Status aktif' },
    { value: 'LULUS', label: 'Status lulus' },
    { value: 'SELESAI', label: 'Status selesai' },
  ],
  SARPRAS_ASSET: [
    { value: 'BARU', label: 'Baru' },
    { value: 'BAIK', label: 'Baik' },
    { value: 'RENOVASI_SELESAI', label: 'Renovasi selesai' },
  ],
  MEAL_SCHEDULE: [
    { value: 'AKAN_DATANG', label: 'Akan datang' },
    { value: 'BERLANGSUNG', label: 'Berlangsung' },
    { value: 'SELESAI', label: 'Selesai' },
  ],
  QURBAN_ANIMAL: [
    { value: 'SAPI', label: 'Sapi' },
    { value: 'KAMBING', label: 'Kambing' },
    { value: 'DOMBA', label: 'Domba' },
  ],
  LAZIS_CONTRIBUTION: [
    { value: 'Zakat', label: 'Zakat' },
    { value: 'Infak', label: 'Infak & sedekah' },
    { value: 'Tanggap Bencana', label: 'Tanggap bencana' },
  ],
}

const initialQueryCategory = parseCategoryQuery(route.query.kategori)
if (initialQueryCategory) {
  publicStore.activeCategory = initialQueryCategory
}

await useAsyncData('public-program-csr-init', async () => {
  await Promise.all([
    publicStore.fetchSummary(),
    publicStore.fetchCatalog({ category: publicStore.activeCategory, page: 1 }),
  ])
  return true
})

const searchInput = ref(publicStore.filters.q)
const isRestoringCheckpoint = ref(false)
let searchTimer: ReturnType<typeof setTimeout> | null = null

function persistCheckpoint() {
  if (!import.meta.client || isRestoringCheckpoint.value) return
  savePageCheckpoint<ProgramCsrCheckpoint>(CHECKPOINT_KEY, {
    activeCategory: publicStore.activeCategory,
    filters: { ...publicStore.filters },
    metrics: publicStore.metrics,
    items: publicStore.items,
    total: publicStore.total,
    availableYears: publicStore.availableYears,
    availableRegions: publicStore.availableRegions,
  })
}

watch(searchInput, (val) => {
  if (isRestoringCheckpoint.value) return
  publicStore.filters.q = val
  persistCheckpoint()
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(async () => {
    await publicStore.fetchCatalog({ page: 1 })
    persistCheckpoint()
  }, 300)
})

watch(
  () => route.query.kategori,
  async (raw) => {
    const parsed = parseCategoryQuery(raw)
    if (parsed && parsed !== publicStore.activeCategory) {
      await publicStore.setCategory(parsed)
      persistCheckpoint()
    }
  },
)

async function handleSelectCategory(code: CsrCategoryCode) {
  await publicStore.setCategory(code)
  persistCheckpoint()
  const nextQuery = { ...route.query, kategori: code }
  void router.replace({ query: nextQuery })
}

async function handleFilterChange() {
  await publicStore.fetchCatalog({ page: 1 })
  persistCheckpoint()
}

async function handleResetFilters() {
  searchInput.value = ''
  await publicStore.resetFilters()
  persistCheckpoint()
}

onMounted(async () => {
  const isReload = isBrowserReloadNavigation()
  const queryCategory = parseCategoryQuery(route.query.kategori)
  const saved = loadPageCheckpoint<ProgramCsrCheckpoint>(CHECKPOINT_KEY)

  if (!queryCategory && saved && CSR_CATEGORY_CODES.includes(saved.activeCategory)) {
    const needsSync =
      saved.activeCategory !== publicStore.activeCategory ||
      saved.filters.year !== publicStore.filters.year ||
      saved.filters.region !== publicStore.filters.region ||
      saved.filters.status !== publicStore.filters.status ||
      saved.filters.q !== publicStore.filters.q

    isRestoringCheckpoint.value = true
    publicStore.activeCategory = saved.activeCategory
    publicStore.filters = { ...saved.filters }
    searchInput.value = saved.filters.q || ''
    if (needsSync && Array.isArray(saved.items)) {
      publicStore.items = saved.items
      publicStore.total = saved.total
      if (saved.availableYears?.length) publicStore.availableYears = saved.availableYears
      if (saved.availableRegions?.length) publicStore.availableRegions = saved.availableRegions
    }
    isRestoringCheckpoint.value = false

    if (isReload) restoreScrollCheckpoint()

    if (needsSync) {
      await publicStore.fetchCatalog({ category: saved.activeCategory, page: 1 })
      persistCheckpoint()
      if (isReload) restoreScrollCheckpoint()
    }
  } else {
    persistCheckpoint()
    if (isReload) restoreScrollCheckpoint()
  }
})

const activeCategoryMeta = computed(() => CSR_CATEGORIES[publicStore.activeCategory])
const activeStatusOptions = computed(() => categoryStatusOptions[publicStore.activeCategory])

const hasActiveFilters = computed(
  () =>
    publicStore.filters.year !== '' ||
    publicStore.filters.region !== '' ||
    publicStore.filters.status !== '' ||
    publicStore.filters.q.trim() !== '',
)

const exportUrl = computed(() => publicStore.buildExportUrl(false))

const heroHighlights = computed(() => {
  const m = publicStore.metrics
  return [
    { label: 'Program tercatat', value: formatNumberID(m?.totalPrograms ?? 0) },
    { label: 'Penerima manfaat', value: formatNumberID(m?.totalBeneficiaries ?? 0) },
    { label: 'Penyaluran LAZIS', value: formatRupiah(m?.totalLazisContributionIdr ?? 0) },
  ]
})
</script>

<template>
  <div>
    <!-- Full-Width Navy Hero -->
    <section class="border-b border-white/10 bg-navy-900 text-white">
      <div class="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
        <div class="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-end">
          <div class="lg:col-span-8 reveal-left">
            <p class="reveal-top text-sm font-medium text-cyan">
              Laporan Terbuka &middot; 6 Kategori Program CSR
            </p>
            <h1 class="mt-3 font-display text-3xl font-black tracking-tight text-white sm:text-5xl sm:leading-[1.1]">
              Laporan Penyaluran Program CSR Perusahaan
            </h1>
            <p class="mt-4 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
              Seluruh program pada laporan ini dibiayai dari anggaran tanggung jawab sosial internal PT. Digital Teknologi Perkasa. Setiap catatan dipublikasikan setelah pemeriksaan berkas dan bukti serah terima selesai diverifikasi.
            </p>
            <div class="mt-7 flex flex-wrap items-center gap-3">
              <NuxtLink
                to="/pengajuan"
                class="inline-flex items-center gap-2 rounded-lg bg-cyan px-4 py-2.5 text-sm font-semibold text-navy-950 transition-colors hover:bg-cyan/90"
              >
                <span>Ajukan permohonan bantuan</span>
                <BrandArrowIcon direction="right" variant="navy" class="h-4 w-4" />
              </NuxtLink>
              <NuxtLink
                to="/tata-kelola"
                class="inline-flex items-center gap-2 rounded-lg border border-white/20 bg-navy-950/50 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:border-cyan/50 hover:text-cyan"
              >
                <span>Pelajari tata kelola &amp; UU PDP</span>
              </NuxtLink>
            </div>
          </div>

          <div class="lg:col-span-4 reveal-right">
            <dl class="divide-y divide-white/10 rounded-xl border border-white/10 bg-navy-950/70 px-5 py-2">
              <div
                v-for="item in heroHighlights"
                :key="item.label"
                class="flex items-baseline justify-between gap-3 py-3"
              >
                <dt class="text-xs font-medium text-slate-400">
                  {{ item.label }}
                </dt>
                <dd class="font-display text-base font-bold text-white tabular-nums">
                  {{ item.value }}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </section>

    <!-- Full 6-Category Interactive Transparency Board -->
    <section
      id="program-csr"
      aria-labelledby="board-heading"
      class="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8"
    >
      <div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-end reveal-top">
        <div>
          <h2 id="board-heading" class="font-display text-2xl font-extrabold text-navy-900">
            {{ activeCategoryMeta.label }}
          </h2>
          <p class="mt-1 max-w-2xl text-sm text-ink-muted">
            {{ activeCategoryMeta.description }}
          </p>
        </div>

        <a
          :href="exportUrl"
          download="csr-digitek-perkasa-transparansi.csv"
          class="inline-flex shrink-0 items-center justify-center gap-2 self-start rounded-lg border border-navy-800/25 bg-surface px-3.5 py-2 text-xs font-medium text-navy-900 transition-colors hover:bg-navy-900 hover:text-white sm:self-auto"
        >
          <Download class="h-4 w-4" />
          <span>Unduh data CSV</span>
        </a>
      </div>

      <!-- 6-Category Tab Bar -->
      <div class="mt-6 border-b border-border reveal">
        <div
          class="-mb-px flex gap-1 overflow-x-auto"
          role="tablist"
          aria-label="Pilih 6 kategori program CSR"
        >
          <button
            v-for="code in CSR_CATEGORY_CODES"
            :key="code"
            type="button"
            role="tab"
            :aria-selected="publicStore.activeCategory === code"
            class="inline-flex shrink-0 items-center gap-2 rounded-t-lg border-b-2 px-3.5 py-2.5 text-sm whitespace-nowrap transition-colors"
            :class="
              publicStore.activeCategory === code
                ? 'border-navy-900 bg-navy-900/[0.05] font-semibold text-navy-900'
                : 'border-transparent font-medium text-ink-muted hover:text-navy-800'
            "
            @click="handleSelectCategory(code)"
          >
            <component
              :is="categoryIconMap[code]"
              class="h-4 w-4 shrink-0"
              :class="publicStore.activeCategory === code ? 'text-cyan-ink' : 'text-ink-subtle'"
            />
            <span>{{ CSR_CATEGORIES[code].shortLabel }}</span>
          </button>
        </div>
      </div>

      <!-- Filter Bar -->
      <div class="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center reveal">
        <div class="relative flex-1">
          <Search
            class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle"
          />
          <input
            v-model="searchInput"
            type="search"
            placeholder="Cari program, lembaga, atau wilayah"
            aria-label="Cari data penyaluran CSR"
            class="w-full rounded-lg border border-border bg-surface py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-subtle focus:border-navy-800 focus:outline-none"
          />
        </div>

        <div class="flex flex-wrap items-center gap-2 sm:flex-nowrap">
          <select
            v-model="publicStore.filters.year"
            aria-label="Filter tahun"
            class="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink focus:border-navy-800 focus:outline-none"
            @change="handleFilterChange"
          >
            <option value="">Semua tahun</option>
            <option v-for="yr in publicStore.availableYears" :key="yr" :value="yr">
              {{ yr }}
            </option>
          </select>

          <select
            v-model="publicStore.filters.region"
            aria-label="Filter wilayah"
            class="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink focus:border-navy-800 focus:outline-none"
            @change="handleFilterChange"
          >
            <option value="">Semua wilayah</option>
            <option v-for="reg in publicStore.availableRegions" :key="reg" :value="reg">
              {{ reg }}
            </option>
          </select>

          <select
            v-model="publicStore.filters.status"
            aria-label="Filter status"
            class="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink focus:border-navy-800 focus:outline-none"
            @change="handleFilterChange"
          >
            <option value="">Semua status</option>
            <option
              v-for="opt in activeStatusOptions"
              :key="opt.value"
              :value="opt.value"
            >
              {{ opt.label }}
            </option>
          </select>

          <button
            v-if="hasActiveFilters"
            type="button"
            title="Atur ulang filter"
            aria-label="Atur ulang filter"
            class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-ink-muted hover:border-navy-800 hover:text-navy-900"
            @click="handleResetFilters"
          >
            <RotateCcw class="h-4 w-4" />
          </button>
        </div>
      </div>

      <div class="mt-3 mb-5 flex items-center justify-between gap-2 text-xs text-ink-subtle">
        <span class="tabular-nums">
          Menampilkan <strong class="font-semibold text-navy-900">{{ publicStore.items.length }}</strong> dari {{ publicStore.total }} catatan
        </span>
        <span v-if="publicStore.error" class="font-medium text-danger">
          {{ publicStore.error }}
        </span>
      </div>

      <!-- Dynamic Category Board -->
      <component
        :is="categoryBoardMap[publicStore.activeCategory]"
        :items="publicStore.items"
        :loading="publicStore.loading"
      />
    </section>

    <!-- Closing CTA -->
    <section class="border-t border-border bg-surface py-14">
      <div class="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div class="flex flex-col justify-between gap-6 rounded-2xl border border-navy-800 bg-navy-900 p-7 text-white sm:flex-row sm:items-center sm:p-9 reveal">
          <div class="max-w-xl reveal-left">
            <p class="text-xs font-medium text-cyan">
              Lembaga pendidikan, masjid, komunitas, atau perorangan
            </p>
            <h2 class="mt-2 font-display text-2xl font-extrabold text-white">
              Membutuhkan dukungan program CSR untuk lingkungan Anda?
            </h2>
            <p class="mt-2 text-sm leading-relaxed text-slate-300">
              Ajukan permohonan secara langsung melalui portal resmi kami. Tidak ada biaya pendaftaran, tanpa perantara, dan setiap berkas diperiksa maksimal tujuh hari kerja.
            </p>
          </div>
          <div class="shrink-0 reveal-right">
            <NuxtLink
              to="/pengajuan"
              class="inline-flex items-center gap-2 rounded-lg bg-cyan px-5 py-3 text-sm font-semibold text-navy-950 transition-colors hover:bg-cyan/90"
            >
              <span>Mulai pengajuan bantuan</span>
              <BrandArrowIcon direction="right" variant="navy" class="h-4 w-4" />
            </NuxtLink>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

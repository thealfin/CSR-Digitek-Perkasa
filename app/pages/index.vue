<script setup lang="ts">
import { computed, onMounted, ref, watch, type Component } from 'vue'
import {
  ArrowRight,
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
} from '#shared/types/csr'
import { formatNumberID, formatRupiah } from '#shared/utils/formatters'
import { categoryBoardMap } from '~/components/public/categories/categoryBoardMap'
import { usePublicCsrStore } from '~/stores/publicCsr'

useSeoMeta({
  title: 'CSR Digitek Perkasa — Laporan Penyaluran & Pengajuan Bantuan | PT. Digital Teknologi Perkasa',
  description:
    'Laporan resmi penyaluran dana CSR internal PT. Digital Teknologi Perkasa beserta layanan pengajuan bantuan langsung untuk pendidikan, rumah ibadah, dan masyarakat.',
  ogTitle: 'CSR Digitek Perkasa — Laporan Penyaluran & Pengajuan Bantuan',
  ogDescription:
    'Data penyaluran CSR PT. Digital Teknologi Perkasa: Subsidi Tenaga Pengajar, Sarana & Prasarana Pendidikan, Pembagian Nasi Kotak, Hewan Qurban, dan Penyaluran LAZIS.',
  ogImage: 'https://digitekperkasa.com/images/digitek-logo.svg',
  ogType: 'website',
})

const publicStore = usePublicCsrStore()
const route = useRoute()

const categoryIconMap: Record<CsrCategoryCode, Component> = {
  TEACHER_SUBSIDY: GraduationCap,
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

await useAsyncData('public-csr-home-init', async () => {
  await Promise.all([publicStore.fetchSummary(), publicStore.fetchCatalog()])
  return true
})

const searchInput = ref(publicStore.filters.q)
let searchTimer: ReturnType<typeof setTimeout> | null = null

watch(searchInput, (val) => {
  publicStore.filters.q = val
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    publicStore.fetchCatalog({ page: 1 })
  }, 300)
})

async function handleHashNavigation(hash: string) {
  if (hash === '#jadwal-nasi-kotak') {
    await publicStore.setCategory('MEAL_SCHEDULE')
    if (import.meta.client) {
      const el = document.getElementById('program-csr')
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }
}

watch(
  () => route.hash,
  (newHash) => {
    if (newHash) {
      handleHashNavigation(newHash)
    }
  },
)

onMounted(() => {
  if (route.hash) {
    handleHashNavigation(route.hash)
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

const impactMetrics = computed(() => {
  const m = publicStore.metrics
  return [
    {
      label: 'Tenaga pengajar',
      value: formatNumberID(m?.totalSubsidizedTeachers ?? 0),
      unit: 'penerima subsidi',
    },
    {
      label: 'Sarana pendidikan',
      value: formatNumberID(m?.totalSarprasUnits ?? 0),
      unit: 'unit diserahkan',
    },
    {
      label: 'Nasi kotak',
      value: formatNumberID(m?.totalMealPortions ?? 0),
      unit: 'porsi tersalur',
    },
    {
      label: 'Hewan qurban',
      value: formatNumberID(m?.totalQurbanAnimals ?? 0),
      unit: 'ekor disalurkan',
    },
    {
      label: 'Penyaluran LAZIS',
      value: formatRupiah(m?.totalLazisContributionIdr ?? 0),
      unit: 'terverifikasi',
    },
  ]
})

async function handleFilterChange() {
  await publicStore.fetchCatalog({ page: 1 })
}

async function handleResetFilters() {
  searchInput.value = ''
  await publicStore.resetFilters()
}

const submissionSteps = [
  {
    step: '01',
    title: 'Buat akun pemohon',
    description:
      'Daftarkan akun atas nama sekolah, pesantren, pengurus masjid, yayasan, komunitas, atau perorangan.',
  },
  {
    step: '02',
    title: 'Kirim proposal dan dokumen',
    description:
      'Pilih kategori bantuan, uraikan kebutuhan di lapangan, lalu lampirkan proposal, foto lokasi, dan identitas penanggung jawab.',
  },
  {
    step: '03',
    title: 'Pemeriksaan dan pencairan dana',
    description:
      'Tim CSR memeriksa berkas maksimal 7 hari kerja. Setelah disetujui, bukti pencairan dana dikirim langsung ke akun Anda.',
  },
  {
    step: '04',
    title: 'Serah terima dan pencatatan publik',
    description:
      'Unggah bukti penyerahan bantuan kepada penerima. Setelah diverifikasi, realisasi dicatat di laporan publik dengan penyamaran data pribadi.',
  },
]
</script>

<template>
  <div>
    <!-- Hero + Quiet Read-Only Metric Strip -->
    <section class="border-b border-border bg-surface">
      <div class="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div class="max-w-2xl">
          <p class="text-sm font-medium text-brand-hover">
            PT. Digital Teknologi Perkasa &middot; Program CSR
          </p>
          <h1
            class="mt-3 font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl sm:leading-[1.18]"
          >
            Penyaluran dana CSR perusahaan, terbuka dan terverifikasi
          </h1>
          <p class="mt-4 text-base leading-relaxed text-ink-muted">
            Seluruh program di halaman ini dibiayai penuh dari anggaran CSR internal perusahaan dan tidak menghimpun donasi publik. Masyarakat dan lembaga dapat meninjau laporan penyaluran atau mengajukan permohonan bantuan secara langsung.
          </p>

          <div class="mt-7 flex flex-wrap items-center gap-3">
            <a
              href="#program-csr"
              class="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-hover"
            >
              <span>Lihat data penyaluran</span>
              <ArrowRight class="h-4 w-4" />
            </a>
            <NuxtLink
              to="/pengajuan"
              class="inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-4 py-2.5 text-sm font-medium text-ink hover:bg-subtle"
            >
              <span>Ajukan permohonan bantuan</span>
            </NuxtLink>
          </div>
        </div>

        <!-- Compact Read-Only Impact Strip (Zero Duplicate Navigation) -->
        <div class="mt-12 border-t border-border pt-8">
          <div class="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <p class="text-sm font-medium text-ink">
              Rekapitulasi penyaluran terpublikasi
            </p>
            <p v-if="publicStore.metrics" class="text-xs text-ink-subtle tabular-nums">
              {{ formatNumberID(publicStore.metrics.totalPrograms) }} program tercatat &middot;
              {{ formatNumberID(publicStore.metrics.totalBeneficiaries) }} penerima manfaat
            </p>
          </div>

          <dl class="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-5">
            <div v-for="metric in impactMetrics" :key="metric.label" class="space-y-1">
              <dt class="text-xs text-ink-subtle">
                {{ metric.label }}
              </dt>
              <dd class="font-display text-xl font-semibold text-ink tabular-nums sm:text-2xl">
                {{ metric.value }}
              </dd>
              <p class="text-xs text-ink-subtle">
                {{ metric.unit }}
              </p>
            </div>
          </dl>
        </div>
      </div>
    </section>

    <!-- 5-Category Transparency Board -->
    <section
      id="program-csr"
      aria-labelledby="board-heading"
      class="scroll-mt-20 mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8"
    >
      <span id="jadwal-nasi-kotak" class="block scroll-mt-24" aria-hidden="true" />

      <!-- Board Header -->
      <div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h2 id="board-heading" class="font-display text-xl font-semibold text-ink sm:text-2xl">
            Data penyaluran CSR
          </h2>
          <p class="mt-1 max-w-2xl text-sm text-ink-muted">
            {{ activeCategoryMeta.description }}
          </p>
        </div>

        <a
          :href="exportUrl"
          download="csr-digitek-perkasa-transparansi.csv"
          class="inline-flex shrink-0 items-center justify-center gap-2 self-start rounded-lg border border-border bg-surface px-3.5 py-2 text-xs font-medium text-ink hover:bg-subtle sm:self-auto"
        >
          <Download class="h-4 w-4 text-ink-muted" />
          <span>Unduh data CSV</span>
        </a>
      </div>

      <!-- Single Category Tab Bar -->
      <div class="mt-6 border-b border-border">
        <div
          class="-mb-px flex gap-1 overflow-x-auto"
          role="tablist"
          aria-label="Pilih 5 kategori program CSR"
        >
          <button
            v-for="code in CSR_CATEGORY_CODES"
            :key="code"
            type="button"
            role="tab"
            :aria-selected="publicStore.activeCategory === code"
            class="inline-flex shrink-0 items-center gap-2 border-b-2 px-3.5 py-2.5 text-sm font-medium whitespace-nowrap"
            :class="
              publicStore.activeCategory === code
                ? 'border-brand text-ink'
                : 'border-transparent text-ink-muted hover:text-ink'
            "
            @click="publicStore.setCategory(code)"
          >
            <component
              :is="categoryIconMap[code]"
              class="h-4 w-4 shrink-0"
              :class="publicStore.activeCategory === code ? 'text-brand' : 'text-ink-subtle'"
            />
            <span>{{ CSR_CATEGORIES[code].shortLabel }}</span>
          </button>
        </div>
      </div>

      <!-- Compact Filter Bar -->
      <div class="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div class="relative flex-1">
          <Search
            class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle"
          />
          <input
            v-model="searchInput"
            type="search"
            placeholder="Cari program, lembaga, atau wilayah"
            aria-label="Cari data penyaluran CSR"
            class="w-full rounded-lg border border-border bg-surface py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none"
          />
        </div>

        <div class="flex flex-wrap items-center gap-2 sm:flex-nowrap">
          <select
            v-model="publicStore.filters.year"
            aria-label="Filter tahun"
            class="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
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
            class="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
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
            class="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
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
            class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-ink-muted hover:text-ink"
            @click="handleResetFilters"
          >
            <RotateCcw class="h-4 w-4" />
          </button>
        </div>
      </div>

      <div class="mt-3 mb-5 flex items-center justify-between gap-2 text-xs text-ink-subtle">
        <span class="tabular-nums">
          Menampilkan {{ publicStore.items.length }} dari {{ publicStore.total }} catatan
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

    <!-- Governance & How to Apply -->
    <section
      id="transparansi"
      aria-labelledby="transparency-heading"
      class="scroll-mt-20 border-t border-border bg-surface py-14"
    >
      <div class="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div class="grid grid-cols-1 gap-12 lg:grid-cols-12">
          <!-- Left: UU PDP & Governance -->
          <div class="lg:col-span-5">
            <h2 id="transparency-heading" class="font-display text-xl font-semibold text-ink">
              Tata kelola dan perlindungan data
            </h2>
            <p class="mt-2 text-sm leading-relaxed text-ink-muted">
              Tim CSR memverifikasi setiap realisasi sebelum dipublikasikan dengan mematuhi ketentuan UU Perlindungan Data Pribadi.
            </p>

            <dl class="mt-6 space-y-4 border-t border-border pt-6 text-sm">
              <div>
                <dt class="font-medium text-ink">Identitas penerima disamarkan</dt>
                <dd class="mt-1 text-ink-muted">
                  Nama penerima perorangan ditampilkan dalam inisial dan besaran bantuan individu tidak diumumkan ke publik.
                </dd>
              </div>
              <div>
                <dt class="font-medium text-ink">Dokumen pemohon tersimpan privat</dt>
                <dd class="mt-1 text-ink-muted">
                  Proposal, identitas pengurus, dan bukti transaksi hanya dibuka oleh pihak berwenang melalui tautan sementara berbatas 15 menit.
                </dd>
              </div>
              <div>
                <dt class="font-medium text-ink">Penyaluran LAZIS disertai tanda terima</dt>
                <dd class="mt-1 text-ink-muted">
                  Setiap kontribusi melalui lembaga amil zakat resmi dicatat bersama nomor tanda terima yang disamarkan sebagian.
                </dd>
              </div>
            </dl>
          </div>

          <!-- Right: 4-Step Application Guide -->
          <div class="lg:col-span-7">
            <h3 class="font-display text-xl font-semibold text-ink">
              Prosedur pengajuan bantuan CSR
            </h3>
            <p class="mt-2 text-sm leading-relaxed text-ink-muted">
              Terbuka bagi sekolah, pesantren, pengurus masjid, komunitas, yayasan sosial, maupun perorangan tanpa biaya pengurusan.
            </p>

            <ol class="mt-6 divide-y divide-border border-y border-border">
              <li
                v-for="item in submissionSteps"
                :key="item.step"
                class="flex gap-4 py-4"
              >
                <span class="w-6 shrink-0 font-mono text-xs font-medium text-ink-subtle tabular-nums pt-0.5">
                  {{ item.step }}
                </span>
                <div>
                  <p class="text-sm font-medium text-ink">{{ item.title }}</p>
                  <p class="mt-1 text-sm text-ink-muted">{{ item.description }}</p>
                </div>
              </li>
            </ol>

            <div class="mt-6">
              <NuxtLink
                to="/pengajuan"
                class="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-hover"
              >
                <span>Mulai pengajuan bantuan</span>
                <ArrowRight class="h-4 w-4" />
              </NuxtLink>
            </div>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

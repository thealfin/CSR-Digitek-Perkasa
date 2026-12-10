<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  CSR_CATEGORIES,
  SUBMISSION_STATUS_LABELS,
  type AdminOverviewDto,
  type CsrSubmissionDto,
  type SubmissionStatus,
} from '#shared/types/csr'
import { formatNumberID, formatRupiah } from '#shared/utils/formatters'

const props = defineProps<{
  overview: AdminOverviewDto | null
  submissions: CsrSubmissionDto[]
  loading?: boolean
}>()

type PeriodDays = 7 | 30 | 90
const period = ref<PeriodDays>(30)

const trendCanvas = ref<HTMLCanvasElement | null>(null)
const statusCanvas = ref<HTMLCanvasElement | null>(null)
const categoryCanvas = ref<HTMLCanvasElement | null>(null)

let ChartCtor: typeof import('chart.js/auto').default | null = null
let trendChart: import('chart.js').Chart | null = null
let statusChart: import('chart.js').Chart | null = null
let categoryChart: import('chart.js').Chart | null = null

const STATUS_COLOR_MAP: Record<SubmissionStatus, string> = {
  DRAFT: '#94A3B8',
  SUBMITTED: '#0284C7',
  UNDER_REVIEW: '#0891B2',
  REVISION_REQUESTED: '#B45309',
  APPROVED: '#0B2A5B',
  FUNDS_RELEASED: '#1E3A8A',
  PROOF_SUBMITTED: '#00B8D4',
  DISBURSED: '#047857',
  REJECTED: '#B91C1C',
}

const statusBreakdown = computed(() => {
  const counts = new Map<SubmissionStatus, number>()
  for (const s of props.submissions) {
    counts.set(s.status, (counts.get(s.status) ?? 0) + 1)
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([status, count]) => ({
      status,
      label: SUBMISSION_STATUS_LABELS[status]?.label ?? status,
      count,
      color: STATUS_COLOR_MAP[status] ?? '#0D1630',
    }))
})

const categoryStats = computed(() => {
  const rows = props.overview?.categoryBreakdown ?? []
  return rows.map((row) => ({
    code: row.categoryCode,
    label: CSR_CATEGORIES[row.categoryCode]?.shortLabel ?? row.categoryCode,
    published: row.publishedCount,
    draft: row.draftCount,
    beneficiaries: row.totalBeneficiaries,
  }))
})

const totalRequestedInPeriod = computed(() => {
  const cutoff = new Date()
  cutoff.setDate(cutoff.getDate() - period.value)
  const cutoffMs = cutoff.getTime()
  return props.submissions
    .filter((s) => {
      const ts = new Date(s.createdAt).getTime()
      return Number.isFinite(ts) && ts >= cutoffMs
    })
    .reduce((sum, s) => sum + (Number(s.requestedAmountIdr) || 0), 0)
})

const submissionsInPeriodCount = computed(() => {
  const cutoff = new Date()
  cutoff.setDate(cutoff.getDate() - period.value)
  const cutoffMs = cutoff.getTime()
  return props.submissions.filter((s) => {
    const ts = new Date(s.createdAt).getTime()
    return Number.isFinite(ts) && ts >= cutoffMs
  }).length
})

function buildTrendSeries(daysCount: PeriodDays) {
  const labels: string[] = []
  const keys: string[] = []
  const now = new Date()

  if (daysCount === 90) {
    // Group by last 6 months for 90-day / quarterly view
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
      keys.push(ym)
      labels.push(d.toLocaleDateString('id-ID', { month: 'short', year: '2-digit' }))
    }
    const counts = keys.map(
      (ym) => props.submissions.filter((s) => (s.createdAt || '').slice(0, 7) === ym).length,
    )
    return { labels, counts }
  }

  for (let i = daysCount - 1; i >= 0; i--) {
    const d = new Date(now)
    d.setDate(d.getDate() - i)
    const iso = d.toISOString().slice(0, 10)
    keys.push(iso)
    labels.push(d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' }))
  }

  const counts = keys.map(
    (iso) => props.submissions.filter((s) => (s.createdAt || '').slice(0, 10) === iso).length,
  )
  return { labels, counts }
}

function destroyCharts() {
  trendChart?.destroy()
  trendChart = null
  statusChart?.destroy()
  statusChart = null
  categoryChart?.destroy()
  categoryChart = null
}

function renderCharts() {
  if (!ChartCtor) return
  destroyCharts()

  // 1. Trend Line Chart (Navy + Cyan minimal)
  if (trendCanvas.value) {
    const { labels, counts } = buildTrendSeries(period.value)
    trendChart = new ChartCtor(trendCanvas.value, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Pengajuan masuk',
            data: counts,
            borderColor: '#0D1630',
            backgroundColor: 'rgba(13, 22, 48, 0.08)',
            pointBackgroundColor: '#0891B2',
            pointBorderColor: '#FFFFFF',
            pointBorderWidth: 1.5,
            pointRadius: period.value === 30 ? 2.5 : 4,
            fill: true,
            tension: 0.35,
            borderWidth: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#0D1630',
            titleColor: '#FFFFFF',
            bodyColor: '#E2E8F0',
            padding: 10,
            cornerRadius: 8,
          },
        },
        scales: {
          y: {
            beginAtZero: true,
            ticks: { precision: 0, color: '#64748B', font: { size: 11 } },
            grid: { color: '#E2E8F0' },
            border: { display: false },
          },
          x: {
            ticks: {
              color: '#64748B',
              font: { size: 11 },
              maxTicksLimit: 8,
            },
            grid: { display: false },
            border: { display: false },
          },
        },
      },
    })
  }

  // 2. Submission Status Doughnut Chart
  if (statusCanvas.value && statusBreakdown.value.length > 0) {
    statusChart = new ChartCtor(statusCanvas.value, {
      type: 'doughnut',
      data: {
        labels: statusBreakdown.value.map((s) => s.label),
        datasets: [
          {
            data: statusBreakdown.value.map((s) => s.count),
            backgroundColor: statusBreakdown.value.map((s) => s.color),
            borderColor: '#FFFFFF',
            borderWidth: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '68%',
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#0D1630',
            titleColor: '#FFFFFF',
            bodyColor: '#E2E8F0',
            padding: 10,
            cornerRadius: 8,
          },
        },
      },
    })
  }

  // 3. 6-Category Published vs Beneficiaries Bar Chart
  if (categoryCanvas.value && categoryStats.value.length > 0) {
    categoryChart = new ChartCtor(categoryCanvas.value, {
      type: 'bar',
      data: {
        labels: categoryStats.value.map((c) => c.label),
        datasets: [
          {
            label: 'Program terpublikasi',
            data: categoryStats.value.map((c) => c.published),
            backgroundColor: '#0D1630',
            borderRadius: 6,
            maxBarThickness: 28,
            yAxisID: 'y',
          },
          {
            label: 'Penerima manfaat',
            data: categoryStats.value.map((c) => c.beneficiaries),
            backgroundColor: '#0891B2',
            borderRadius: 6,
            maxBarThickness: 28,
            yAxisID: 'y1',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'top',
            align: 'end',
            labels: {
              boxWidth: 10,
              boxHeight: 10,
              usePointStyle: true,
              pointStyle: 'rectRounded',
              color: '#475569',
              font: { size: 11 },
            },
          },
          tooltip: {
            backgroundColor: '#0D1630',
            titleColor: '#FFFFFF',
            bodyColor: '#E2E8F0',
            padding: 10,
            cornerRadius: 8,
          },
        },
        scales: {
          y: {
            type: 'linear',
            position: 'left',
            beginAtZero: true,
            ticks: { precision: 0, color: '#0D1630', font: { size: 11 } },
            grid: { color: '#E2E8F0' },
            border: { display: false },
          },
          y1: {
            type: 'linear',
            position: 'right',
            beginAtZero: true,
            ticks: { precision: 0, color: '#0891B2', font: { size: 11 } },
            grid: { drawOnChartArea: false },
            border: { display: false },
          },
          x: {
            ticks: { color: '#475569', font: { size: 11 } },
            grid: { display: false },
            border: { display: false },
          },
        },
      },
    })
  }
}

onMounted(async () => {
  const mod = await import('chart.js/auto')
  ChartCtor = mod.default
  await nextTick()
  renderCharts()
})

watch(
  () => [period.value, props.submissions.length, props.overview?.publishedRecordsCount],
  async () => {
    await nextTick()
    renderCharts()
  },
)

onBeforeUnmount(() => {
  destroyCharts()
})
</script>

<template>
  <section class="space-y-6">
    <!-- Row 1: Trend Line + Status Doughnut -->
    <div class="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <!-- Trend Chart -->
      <div class="rounded-xl border border-border border-t-2 border-t-navy-800 bg-surface p-5 lg:col-span-8">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 class="font-display text-sm font-semibold text-navy-900">
              Tren pengajuan bantuan masuk
            </h2>
            <p class="mt-0.5 text-xs text-ink-muted tabular-nums">
              {{ formatNumberID(submissionsInPeriodCount) }} pengajuan &middot;
              Estimasi {{ formatRupiah(totalRequestedInPeriod) }}
            </p>
          </div>

          <div class="flex items-center gap-1 rounded-lg border border-border bg-canvas p-0.5">
            <button
              v-for="opt in [
                { value: 7 as PeriodDays, label: '7 hari' },
                { value: 30 as PeriodDays, label: '30 hari' },
                { value: 90 as PeriodDays, label: '6 bulan' },
              ]"
              :key="opt.value"
              type="button"
              class="rounded-md px-2.5 py-1 text-xs font-medium transition-colors"
              :class="
                period === opt.value
                  ? 'bg-navy-900 text-white'
                  : 'text-ink-muted hover:text-navy-900'
              "
              @click="period = opt.value"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>

        <div class="mt-4 h-56 w-full">
          <canvas ref="trendCanvas" />
        </div>
      </div>

      <!-- Status Doughnut -->
      <div class="rounded-xl border border-border border-t-2 border-t-navy-800 bg-surface p-5 lg:col-span-4">
        <div>
          <h2 class="font-display text-sm font-semibold text-navy-900">
            Distribusi status pengajuan
          </h2>
          <p class="mt-0.5 text-xs text-ink-muted tabular-nums">
            Total {{ formatNumberID(submissions.length) }} pengajuan tercatat
          </p>
        </div>

        <div v-if="statusBreakdown.length === 0" class="flex h-56 items-center justify-center text-xs text-ink-subtle">
          Belum ada data pengajuan.
        </div>

        <template v-else>
          <div class="mx-auto mt-4 h-40 w-40">
            <canvas ref="statusCanvas" />
          </div>
          <ul class="mt-4 space-y-1.5">
            <li
              v-for="item in statusBreakdown.slice(0, 5)"
              :key="item.status"
              class="flex items-center justify-between gap-2 text-xs"
            >
              <span class="flex min-w-0 items-center gap-2 text-ink-muted">
                <span
                  class="h-2 w-2 shrink-0 rounded-full"
                  :style="{ backgroundColor: item.color }"
                />
                <span class="truncate">{{ item.label }}</span>
              </span>
              <span class="font-mono font-medium text-navy-900 tabular-nums">
                {{ formatNumberID(item.count) }}
              </span>
            </li>
          </ul>
        </template>
      </div>
    </div>

    <!-- Row 2: 6-Category Program & Beneficiaries Comparison -->
    <div class="rounded-xl border border-border border-t-2 border-t-navy-800 bg-surface p-5">
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 class="font-display text-sm font-semibold text-navy-900">
            Sebaran program terpublikasi &amp; penerima manfaat per kategori
          </h2>
          <p class="mt-0.5 text-xs text-ink-muted">
            Perbandingan jumlah catatan terpublikasi (sumbu kiri) dan penerima manfaat (sumbu kanan) pada 6 pilar CSR.
          </p>
        </div>
      </div>

      <div v-if="categoryStats.length === 0" class="flex h-52 items-center justify-center text-xs text-ink-subtle">
        Belum ada rekapitulasi kategori.
      </div>
      <div v-else class="mt-4 h-60 w-full">
        <canvas ref="categoryCanvas" />
      </div>
    </div>
  </section>
</template>

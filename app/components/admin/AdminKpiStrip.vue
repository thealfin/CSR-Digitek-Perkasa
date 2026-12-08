<script setup lang="ts">
import type { AdminOverviewDto, CsrSubmissionDto } from '#shared/types/csr'
import { formatNumberID } from '#shared/utils/formatters'

const props = defineProps<{
  overview: AdminOverviewDto | null
  submissions?: CsrSubmissionDto[]
  loading?: boolean
}>()

const submittedCount = computed(() => {
  if (props.submissions && props.submissions.length > 0) {
    return props.submissions.filter((s) => s.status === 'SUBMITTED').length
  }
  return props.overview?.submissionsThisMonth ?? 0
})

const waitingReviewCount = computed(() => {
  if (props.submissions && props.submissions.length > 0) {
    return props.submissions.filter(
      (s) => s.status === 'UNDER_REVIEW' || s.status === 'REVISION_REQUESTED',
    ).length
  }
  return props.overview?.pendingReviewCount ?? 0
})

const proofReadyCount = computed(() => {
  if (props.submissions && props.submissions.length > 0) {
    return props.submissions.filter((s) => s.status === 'PROOF_SUBMITTED').length
  }
  return 0
})

const inDisbursementCount = computed(() => {
  if (props.submissions && props.submissions.length > 0) {
    return props.submissions.filter(
      (s) =>
        s.status === 'APPROVED' ||
        s.status === 'FUNDS_RELEASED' ||
        s.status === 'PROOF_SUBMITTED',
    ).length
  }
  return props.overview?.approvedAwaitingDisbursementCount ?? 0
})

const publishedRecordsCount = computed(() => props.overview?.publishedRecordsCount ?? 0)

const cards = computed(() => [
  {
    key: 'new',
    label: 'Pengajuan baru',
    value: submittedCount.value,
    subtext: `${props.overview?.submissionsThisMonth ?? submittedCount.value} masuk bulan ini`,
  },
  {
    key: 'review',
    label: 'Dalam pemeriksaan',
    value: waitingReviewCount.value,
    subtext: 'Menunggu tinjauan & perbaikan',
  },
  {
    key: 'disbursement',
    label: 'Proses penyaluran',
    value: inDisbursementCount.value,
    subtext: `${proofReadyCount.value} bukti siap diverifikasi`,
  },
  {
    key: 'published',
    label: 'Program terpublikasi',
    value: publishedRecordsCount.value,
    subtext: `${props.overview?.draftRecordsCount ?? 0} berstatus draf`,
  },
])
</script>

<template>
  <section class="grid grid-cols-2 gap-4 xl:grid-cols-4">
    <div
      v-for="card in cards"
      :key="card.key"
      class="rounded-xl border border-border border-t-2 border-t-navy-800 bg-surface p-5"
    >
      <p class="text-xs font-medium text-ink-muted">
        {{ card.label }}
      </p>
      <div
        v-if="loading && !overview"
        class="mt-2 h-7 w-14 rounded bg-subtle"
      />
      <p
        v-else
        class="mt-1.5 font-display text-2xl font-semibold text-navy-900 tabular-nums"
      >
        {{ formatNumberID(card.value) }}
      </p>
      <p class="mt-1 text-xs text-ink-subtle">
        {{ card.subtext }}
      </p>
    </div>
  </section>
</template>

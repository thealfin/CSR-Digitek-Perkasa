<script setup lang="ts">
import { Banknote, Inbox, Plus } from 'lucide-vue-next'
import BrandArrowIcon from '~/components/common/BrandArrowIcon.vue'
import StatusBadge from '~/components/common/StatusBadge.vue'
import { CSR_CATEGORIES, type CsrSubmissionDto } from '#shared/types/csr'
import { formatDateID, formatNumberID, formatRupiah } from '#shared/utils/formatters'

defineProps<{
  submissions: CsrSubmissionDto[]
  selectedId?: string | null
  loading?: boolean
}>()

const emit = defineEmits<{
  select: [submission: CsrSubmissionDto]
  createNew: []
}>()

function hasFundReleaseProof(item: CsrSubmissionDto): boolean {
  return item.attachments.some((att) => att.kind === 'FUND_RELEASE_PROOF')
}
</script>

<template>
  <section class="overflow-hidden rounded-xl border border-border border-t-2 border-t-navy-800 bg-surface">
    <div class="flex items-center justify-between border-b border-border px-5 py-4">
      <div>
        <h2 class="font-display text-base font-semibold text-navy-900">
          Daftar pengajuan Anda
        </h2>
        <p class="mt-0.5 text-xs text-ink-muted">
          Pilih salah satu pengajuan untuk melihat rincian status, bukti pencairan dana, dan dokumen.
        </p>
      </div>
      <span class="rounded-md bg-navy-900 px-2.5 py-1 font-mono text-xs font-medium text-white tabular-nums">
        {{ submissions.length }}
      </span>
    </div>

    <!-- Loading -->
    <div v-if="loading" class="divide-y divide-border">
      <div v-for="n in 3" :key="n" class="space-y-2 p-5">
        <div class="h-3.5 w-28 rounded bg-subtle" />
        <div class="h-4 w-2/3 rounded bg-subtle" />
      </div>
    </div>

    <!-- Empty -->
    <div v-else-if="submissions.length === 0" class="px-5 py-14 text-center">
      <Inbox class="mx-auto h-6 w-6 text-ink-subtle" />
      <p class="mt-3 text-sm font-semibold text-navy-900">
        Belum ada pengajuan
      </p>
      <p class="mt-1 text-xs text-ink-muted">
        Mulai ajukan permohonan bantuan CSR atau simpan sebagai draf terlebih dahulu.
      </p>
      <button
        type="button"
        class="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-navy-800 px-4 py-2 text-xs font-medium text-white hover:bg-navy-900"
        @click="emit('createNew')"
      >
        <Plus class="h-3.5 w-3.5" />
        <span>Buat pengajuan pertama</span>
      </button>
    </div>

    <!-- Full-Width Clickable List -->
    <ul v-else class="divide-y divide-border">
      <li v-for="item in submissions" :key="item.id">
        <button
          type="button"
          class="group flex w-full flex-col gap-3 px-5 py-4 text-left transition-colors hover:bg-canvas sm:flex-row sm:items-center sm:justify-between"
          @click="emit('select', item)"
        >
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <span class="rounded border border-border bg-canvas px-2 py-0.5 font-mono text-xs font-medium text-navy-900">
                {{ item.submissionCode }}
              </span>
              <StatusBadge :status="item.status" />
              <span
                v-if="hasFundReleaseProof(item)"
                class="inline-flex items-center gap-1 rounded-md bg-verified-soft px-2 py-0.5 text-[11px] font-medium text-verified"
              >
                <Banknote class="h-3 w-3" />
                <span>Bukti transfer tersedia</span>
              </span>
            </div>

            <p class="mt-2 text-sm font-semibold text-navy-900 group-hover:text-cyan-ink sm:text-base">
              {{ item.title }}
            </p>

            <p class="mt-1 text-xs text-ink-muted tabular-nums">
              {{ CSR_CATEGORIES[item.categoryCode].label }}
              &middot; {{ item.region }}
              &middot; {{ formatNumberID(item.targetBeneficiaries) }} penerima
              &middot; {{ formatDateID(item.createdAt) }}
            </p>
          </div>

          <div class="flex shrink-0 items-center justify-between gap-4 border-t border-border pt-2.5 sm:border-t-0 sm:pt-0">
            <div class="text-left sm:text-right">
              <p class="text-[11px] text-ink-subtle">Estimasi dana</p>
              <p class="font-display text-sm font-semibold text-navy-900 tabular-nums">
                {{ formatRupiah(item.requestedAmountIdr) }}
              </p>
            </div>
            <span class="inline-flex items-center gap-1.5 rounded-lg border border-navy-800/20 bg-surface px-3 py-1.5 text-xs font-medium text-navy-900 transition-colors group-hover:bg-navy-900 group-hover:text-white">
              <span>Lihat status</span>
              <BrandArrowIcon direction="right" variant="navy" class="h-3.5 w-3.5 group-hover:hidden" />
              <BrandArrowIcon direction="right" variant="white" class="hidden h-3.5 w-3.5 group-hover:inline-block" />
            </span>
          </div>
        </button>
      </li>
    </ul>
  </section>
</template>

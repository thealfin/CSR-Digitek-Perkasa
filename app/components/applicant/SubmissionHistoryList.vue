<script setup lang="ts">
import { Inbox, Plus } from 'lucide-vue-next'
import StatusBadge from '~/components/common/StatusBadge.vue'
import { CSR_CATEGORIES, type CsrSubmissionDto } from '#shared/types/csr'
import { formatDateID, formatRupiah } from '#shared/utils/formatters'

defineProps<{
  submissions: CsrSubmissionDto[]
  selectedId?: string | null
  loading?: boolean
}>()

const emit = defineEmits<{
  select: [submission: CsrSubmissionDto]
  createNew: []
}>()
</script>

<template>
  <section class="overflow-hidden rounded-xl border border-border bg-surface">
    <div class="flex items-center justify-between border-b border-border px-5 py-3.5">
      <h2 class="font-display text-sm font-semibold text-ink">
        Riwayat pengajuan
      </h2>
      <span class="font-mono text-xs text-ink-subtle tabular-nums">
        {{ submissions.length }}
      </span>
    </div>

    <!-- Loading -->
    <div v-if="loading" class="divide-y divide-border">
      <div v-for="n in 3" :key="n" class="space-y-2 p-4">
        <div class="h-3.5 w-24 rounded bg-subtle" />
        <div class="h-4 w-3/4 rounded bg-subtle" />
      </div>
    </div>

    <!-- Empty -->
    <div v-else-if="submissions.length === 0" class="px-5 py-12 text-center">
      <Inbox class="mx-auto h-5 w-5 text-ink-subtle" />
      <p class="mt-3 text-sm font-medium text-ink">
        Belum ada pengajuan
      </p>
      <p class="mt-1 text-xs text-ink-muted">
        Mulai ajukan permohonan bantuan CSR atau simpan sebagai draf terlebih dahulu.
      </p>
      <button
        type="button"
        class="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-brand px-3.5 py-2 text-xs font-medium text-white hover:bg-brand-hover"
        @click="emit('createNew')"
      >
        <Plus class="h-3.5 w-3.5" />
        <span>Buat pengajuan</span>
      </button>
    </div>

    <!-- Selectable List -->
    <ul v-else class="divide-y divide-border">
      <li v-for="item in submissions" :key="item.id">
        <button
          type="button"
          class="block w-full px-5 py-4 text-left hover:bg-canvas"
          :class="selectedId === item.id ? 'bg-brand-soft/50' : ''"
          @click="emit('select', item)"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="font-mono text-xs text-ink-muted">
              {{ item.submissionCode }}
            </span>
            <StatusBadge :status="item.status" />
          </div>

          <p class="mt-1.5 line-clamp-2 text-sm font-medium text-ink">
            {{ item.title }}
          </p>

          <div class="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-subtle">
            <span>{{ CSR_CATEGORIES[item.categoryCode].shortLabel }} &middot; {{ formatDateID(item.createdAt) }}</span>
            <span class="font-medium text-ink tabular-nums">
              {{ formatRupiah(item.requestedAmountIdr) }}
            </span>
          </div>
        </button>
      </li>
    </ul>
  </section>
</template>

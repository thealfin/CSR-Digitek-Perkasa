<script setup lang="ts">
import { computed } from 'vue'
import { ExternalLink, Landmark } from 'lucide-vue-next'
import type { PublicCsrItem, PublicLazisContributionItem } from '#shared/types/csr'
import { formatDateID, formatRupiah } from '#shared/utils/formatters'
import StatusBadge from '~/components/common/StatusBadge.vue'

const props = withDefaults(
  defineProps<{
    items: PublicCsrItem[]
    loading?: boolean
  }>(),
  {
    loading: false,
  },
)

const records = computed<PublicLazisContributionItem[]>(() =>
  props.items.filter(
    (item): item is PublicLazisContributionItem => item.categoryCode === 'LAZIS_CONTRIBUTION',
  ),
)

const visibleTotalIdr = computed(() =>
  records.value.reduce((sum, item) => sum + (item.amountIdr || 0), 0),
)

function resolveDocUrl(item: PublicLazisContributionItem): string | null {
  return item.coverImageUrl || item.publicAttachments?.[0]?.publicUrl || null
}
</script>

<template>
  <div class="space-y-4">
    <!-- Loading -->
    <div v-if="loading" class="space-y-3">
      <div
        v-for="n in 4"
        :key="n"
        class="h-16 rounded-xl border border-border bg-surface p-4"
      >
        <div class="h-3.5 w-1/3 rounded bg-subtle" />
        <div class="mt-2 h-3 w-1/2 rounded bg-subtle" />
      </div>
    </div>

    <!-- Empty -->
    <div
      v-else-if="records.length === 0"
      class="rounded-xl border border-border bg-surface px-6 py-12 text-center"
    >
      <Landmark class="mx-auto h-5 w-5 text-ink-subtle" />
      <p class="mt-3 text-sm font-medium text-ink">
        Belum ada catatan penyaluran LAZIS untuk pilihan filter ini
      </p>
      <p class="mt-1 text-xs text-ink-subtle">
        Ubah pilihan tahun, wilayah, atau kata kunci pencarian.
      </p>
    </div>

    <template v-else>
      <div class="flex flex-wrap items-baseline justify-between gap-2 text-xs text-ink-muted">
        <span>Nomor tanda terima disamarkan sebagian untuk menjaga kerahasiaan arsip audit.</span>
        <span class="rounded-md border border-navy-800/15 bg-navy-900/[0.04] px-2.5 py-1 tabular-nums text-navy-900">
          Total yang ditampilkan: <strong class="font-semibold text-navy-900">{{ formatRupiah(visibleTotalIdr) }}</strong>
        </span>
      </div>

      <!-- Desktop Table -->
      <div class="hidden overflow-hidden rounded-xl border border-border bg-surface md:block">
        <div class="overflow-x-auto">
          <table class="min-w-full divide-y divide-border text-left">
            <thead class="bg-navy-900">
              <tr class="text-xs font-medium text-slate-100">
                <th scope="col" class="px-5 py-3">Lembaga LAZIS</th>
                <th scope="col" class="px-5 py-3">Program</th>
                <th scope="col" class="px-5 py-3">Tanggal</th>
                <th scope="col" class="px-5 py-3 text-right">Nilai kontribusi</th>
                <th scope="col" class="px-5 py-3">No. tanda terima</th>
                <th scope="col" class="px-5 py-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border text-sm">
              <tr
                v-for="item in records"
                :key="item.id"
                class="hover:bg-canvas/70"
              >
                <td class="px-5 py-3.5 align-top">
                  <div class="flex items-start gap-3">
                    <a
                      v-if="resolveDocUrl(item)"
                      :href="resolveDocUrl(item)!"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-border bg-subtle"
                      title="Lihat dokumentasi"
                    >
                      <img
                        :src="resolveDocUrl(item)!"
                        :alt="item.title"
                        loading="lazy"
                        class="h-full w-full object-cover"
                      >
                    </a>
                    <div class="min-w-0">
                      <p class="font-medium text-ink">{{ item.lazisName }}</p>
                      <p class="mt-0.5 line-clamp-1 text-xs text-ink-subtle">{{ item.title }}</p>
                    </div>
                  </div>
                </td>
                <td class="px-5 py-3.5 align-top">
                  <p class="text-ink">{{ item.programType }}</p>
                  <p class="mt-0.5 text-xs text-ink-subtle">{{ item.region }}</p>
                </td>
                <td class="px-5 py-3.5 align-top text-ink-muted whitespace-nowrap tabular-nums">
                  {{ formatDateID(item.disbursedAt) }}
                </td>
                <td class="px-5 py-3.5 align-top text-right font-medium text-ink tabular-nums whitespace-nowrap">
                  {{ formatRupiah(item.amountIdr) }}
                </td>
                <td class="px-5 py-3.5 align-top">
                  <code class="rounded border border-border bg-canvas px-2 py-0.5 font-mono text-xs text-ink-muted">
                    {{ item.redactedReceiptRef }}
                  </code>
                </td>
                <td class="px-5 py-3.5 align-top text-right">
                  <StatusBadge
                    :status="item.isVerified ? 'VERIFIED' : 'UNVERIFIED'"
                    :label="item.isVerified ? 'Terverifikasi' : 'Menunggu'"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Mobile Cards -->
      <div class="space-y-3 md:hidden">
        <article
          v-for="item in records"
          :key="item.id"
          class="space-y-2.5 rounded-xl border border-border bg-surface p-4"
        >
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <p class="text-sm font-medium text-ink">{{ item.lazisName }}</p>
              <p class="text-xs text-ink-subtle">{{ item.programType }} &middot; {{ item.region }}</p>
            </div>
            <StatusBadge
              :status="item.isVerified ? 'VERIFIED' : 'UNVERIFIED'"
              :label="item.isVerified ? 'Terverifikasi' : 'Menunggu'"
            />
          </div>
          <p class="font-display text-base font-semibold text-ink tabular-nums">
            {{ formatRupiah(item.amountIdr) }}
          </p>
          <div class="flex items-center justify-between border-t border-border pt-2.5 text-xs text-ink-subtle">
            <span class="tabular-nums">{{ formatDateID(item.disbursedAt) }}</span>
            <div class="flex items-center gap-3">
              <code class="font-mono text-ink-muted">{{ item.redactedReceiptRef }}</code>
              <a
                v-if="resolveDocUrl(item)"
                :href="resolveDocUrl(item)!"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex items-center gap-1 font-medium text-brand-hover hover:underline"
              >
                <span>Foto</span>
                <ExternalLink class="h-3 w-3" />
              </a>
            </div>
          </div>
        </article>
      </div>
    </template>
  </div>
</template>

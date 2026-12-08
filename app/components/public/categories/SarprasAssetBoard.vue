<script setup lang="ts">
import { computed } from 'vue'
import { Monitor } from 'lucide-vue-next'
import type { PublicCsrItem, PublicSarprasAssetItem } from '#shared/types/csr'
import { formatDateID, formatNumberID } from '#shared/utils/formatters'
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

const records = computed<PublicSarprasAssetItem[]>(() =>
  props.items.filter((item): item is PublicSarprasAssetItem => item.categoryCode === 'SARPRAS_ASSET'),
)

function resolvePhoto(item: PublicSarprasAssetItem): string | null {
  return item.documentationUrl || item.coverImageUrl || item.publicAttachments?.[0]?.publicUrl || null
}
</script>

<template>
  <div>
    <!-- Loading -->
    <div v-if="loading" class="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
      <div
        v-for="n in 3"
        :key="n"
        class="overflow-hidden rounded-xl border border-border bg-surface"
      >
        <div class="aspect-[16/10] bg-subtle" />
        <div class="space-y-2 p-5">
          <div class="h-4 w-2/3 rounded bg-subtle" />
          <div class="h-3 w-full rounded bg-subtle" />
        </div>
      </div>
    </div>

    <!-- Empty -->
    <div
      v-else-if="records.length === 0"
      class="rounded-xl border border-border bg-surface px-6 py-12 text-center"
    >
      <Monitor class="mx-auto h-5 w-5 text-ink-subtle" />
      <p class="mt-3 text-sm font-medium text-ink">
        Belum ada data sarana pendidikan untuk pilihan filter ini
      </p>
      <p class="mt-1 text-xs text-ink-subtle">
        Ubah pilihan tahun, wilayah, kondisi, atau kata kunci pencarian.
      </p>
    </div>

    <!-- Grid -->
    <div v-else class="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
      <article
        v-for="item in records"
        :key="item.id"
        class="flex flex-col overflow-hidden rounded-xl border border-border border-t-2 border-t-navy-800 bg-surface"
      >
        <div class="relative aspect-[16/10] w-full overflow-hidden border-b border-border bg-subtle">
          <img
            v-if="resolvePhoto(item)"
            :src="resolvePhoto(item)!"
            :alt="item.itemName"
            loading="lazy"
            class="h-full w-full object-cover"
          />
          <div v-else class="flex h-full w-full flex-col items-center justify-center gap-1.5 text-ink-subtle">
            <Monitor class="h-6 w-6" />
            <span class="text-[11px]">Belum ada foto dokumentasi</span>
          </div>
          <div class="absolute right-3 top-3">
            <StatusBadge :status="item.conditionStatus" />
          </div>
        </div>

        <div class="flex flex-1 flex-col p-5">
          <div class="flex items-center justify-between gap-2 text-xs text-ink-subtle">
            <span class="font-medium text-navy-800">{{ item.assetCategory }}</span>
            <span class="rounded-md bg-navy-900 px-2 py-0.5 font-mono text-[11px] font-medium text-white tabular-nums">
              {{ formatNumberID(item.unitCount) }} unit
            </span>
          </div>

          <h3 class="mt-2 font-display text-base font-semibold leading-snug text-navy-900">
            {{ item.itemName }}
          </h3>
          <p class="mt-1.5 line-clamp-2 text-xs leading-relaxed text-ink-muted">
            {{ item.description }}
          </p>

          <dl class="mt-auto space-y-1.5 border-t border-border pt-4 text-xs text-ink-muted mt-4">
            <div class="flex justify-between gap-2">
              <dt class="text-ink-subtle">Penerima</dt>
              <dd class="truncate font-medium text-ink text-right">{{ item.recipientInstitution }}</dd>
            </div>
            <div class="flex justify-between gap-2">
              <dt class="text-ink-subtle">Wilayah</dt>
              <dd class="text-ink">{{ item.region }}</dd>
            </div>
            <div class="flex justify-between gap-2 tabular-nums">
              <dt class="text-ink-subtle">Serah terima</dt>
              <dd class="text-ink">{{ formatDateID(item.handoverDate) }}</dd>
            </div>
          </dl>
        </div>
      </article>
    </div>
  </div>
</template>

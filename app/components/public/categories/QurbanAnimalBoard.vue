<script setup lang="ts">
import { computed } from 'vue'
import { HeartHandshake } from 'lucide-vue-next'
import type { PublicCsrItem, PublicQurbanAnimalItem, QurbanAnimalType } from '#shared/types/csr'
import { formatNumberID } from '#shared/utils/formatters'

const props = withDefaults(
  defineProps<{
    items: PublicCsrItem[]
    loading?: boolean
  }>(),
  {
    loading: false,
  },
)

const records = computed<PublicQurbanAnimalItem[]>(() =>
  props.items.filter((item): item is PublicQurbanAnimalItem => item.categoryCode === 'QURBAN_ANIMAL'),
)

const animalTypeLabel: Record<QurbanAnimalType, string> = {
  SAPI: 'Sapi',
  KAMBING: 'Kambing',
  DOMBA: 'Domba',
}

function resolvePhoto(item: PublicQurbanAnimalItem): string | null {
  return item.documentationUrl || item.coverImageUrl || item.publicAttachments?.[0]?.publicUrl || null
}
</script>

<template>
  <div>
    <!-- Loading -->
    <div v-if="loading" class="grid grid-cols-1 gap-5 md:grid-cols-2">
      <div
        v-for="n in 4"
        :key="n"
        class="overflow-hidden rounded-xl border border-border bg-surface"
      >
        <div class="aspect-[16/9] bg-subtle" />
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
      <HeartHandshake class="mx-auto h-5 w-5 text-ink-subtle" />
      <p class="mt-3 text-sm font-medium text-ink">
        Belum ada data penyaluran hewan qurban untuk pilihan filter ini
      </p>
      <p class="mt-1 text-xs text-ink-subtle">
        Ubah pilihan tahun, wilayah, atau jenis hewan.
      </p>
    </div>

    <!-- Grid -->
    <div v-else class="grid grid-cols-1 gap-5 md:grid-cols-2">
      <article
        v-for="item in records"
        :key="item.id"
        class="flex flex-col overflow-hidden rounded-xl border border-border border-t-2 border-t-navy-800 bg-surface"
      >
        <div class="relative aspect-[16/9] w-full overflow-hidden border-b border-border bg-subtle">
          <img
            v-if="resolvePhoto(item)"
            :src="resolvePhoto(item)!"
            :alt="item.title"
            loading="lazy"
            class="h-full w-full object-cover"
          />
          <div v-else class="flex h-full w-full flex-col items-center justify-center gap-1.5 text-ink-subtle">
            <HeartHandshake class="h-6 w-6" />
            <span class="text-[11px]">Belum ada foto dokumentasi</span>
          </div>
          <span
            class="absolute left-3 top-3 rounded-md border border-navy-800 bg-navy-900/90 px-2.5 py-0.5 text-xs font-medium text-white tabular-nums"
          >
            {{ item.year }} &middot; {{ item.hijriYear }}
          </span>
        </div>

        <div class="flex flex-1 flex-col p-5">
          <h3 class="font-display text-base font-semibold leading-snug text-navy-900">
            {{ item.title }}
          </h3>
          <p class="mt-1.5 line-clamp-2 text-xs leading-relaxed text-ink-muted">
            {{ item.description }}
          </p>

          <dl class="mt-4 grid grid-cols-2 gap-4 border-y border-border py-3.5 tabular-nums">
            <div>
              <dt class="text-xs text-ink-subtle">Jumlah hewan</dt>
              <dd class="mt-0.5 font-display text-base font-semibold text-navy-900">
                {{ formatNumberID(item.animalCount) }} ekor {{ animalTypeLabel[item.animalType].toLowerCase() }}
              </dd>
            </div>
            <div>
              <dt class="text-xs text-ink-subtle">Estimasi paket</dt>
              <dd class="mt-0.5 font-display text-base font-semibold text-navy-900">
                {{ formatNumberID(item.estimatedPackages) }} KK
              </dd>
            </div>
          </dl>

          <dl class="mt-3.5 space-y-1 text-xs text-ink-muted">
            <p><span class="text-ink-subtle">Kelas bobot:</span> {{ item.weightClass }}</p>
            <p><span class="text-ink-subtle">Lokasi:</span> {{ item.distributionLocation }} ({{ item.region }})</p>
          </dl>
        </div>
      </article>
    </div>
  </div>
</template>

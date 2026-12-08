<script setup lang="ts">
import { computed } from 'vue'
import { Calendar } from 'lucide-vue-next'
import type { PublicCsrItem, PublicMealScheduleItem } from '#shared/types/csr'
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

const records = computed<PublicMealScheduleItem[]>(() =>
  [...props.items.filter((item): item is PublicMealScheduleItem => item.categoryCode === 'MEAL_SCHEDULE')].sort(
    (a, b) => b.scheduledDate.localeCompare(a.scheduledDate),
  ),
)

function resolvePhoto(item: PublicMealScheduleItem): string | null {
  return item.documentationUrl || item.coverImageUrl || item.publicAttachments?.[0]?.publicUrl || null
}

function getProgressPercent(item: PublicMealScheduleItem): number {
  if (!item.plannedPortions || item.plannedPortions <= 0) return 0
  return Math.min(100, Math.round((item.realizedPortions / item.plannedPortions) * 100))
}
</script>

<template>
  <div>
    <!-- Loading -->
    <div v-if="loading" class="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <div
        v-for="n in 4"
        :key="n"
        class="h-44 rounded-xl border border-border bg-surface p-5"
      >
        <div class="h-4 w-1/2 rounded bg-subtle" />
        <div class="mt-3 h-3 w-3/4 rounded bg-subtle" />
      </div>
    </div>

    <!-- Empty -->
    <div
      v-else-if="records.length === 0"
      class="rounded-xl border border-border bg-surface px-6 py-12 text-center"
    >
      <Calendar class="mx-auto h-5 w-5 text-ink-subtle" />
      <p class="mt-3 text-sm font-medium text-ink">
        Belum ada jadwal pembagian nasi kotak untuk pilihan filter ini
      </p>
      <p class="mt-1 text-xs text-ink-subtle">
        Ubah pilihan tahun, wilayah, atau status jadwal.
      </p>
    </div>

    <!-- Schedule Grid -->
    <div v-else class="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <article
        v-for="item in records"
        :key="item.id"
        class="flex flex-col overflow-hidden rounded-xl border border-border border-t-2 border-t-navy-800 bg-surface sm:flex-row"
      >
        <div class="relative h-44 w-full shrink-0 bg-subtle sm:h-auto sm:w-44">
          <img
            v-if="resolvePhoto(item)"
            :src="resolvePhoto(item)!"
            :alt="item.batchName"
            loading="lazy"
            class="h-full w-full object-cover"
          />
          <div v-else class="flex h-full w-full flex-col items-center justify-center gap-1 text-ink-subtle">
            <Calendar class="h-5 w-5" />
            <span class="text-[11px]">Belum ada foto</span>
          </div>
          <div class="absolute left-3 top-3">
            <StatusBadge :status="item.scheduleStatus" />
          </div>
        </div>

        <div class="flex flex-1 flex-col justify-between p-5">
          <div>
            <div class="flex items-center justify-between gap-2 text-xs text-ink-subtle">
              <span class="font-medium text-navy-800">{{ item.batchName }}</span>
              <span>{{ item.region }}</span>
            </div>

            <h3 class="mt-1.5 font-display text-base font-semibold leading-snug text-navy-900">
              {{ item.title }}
            </h3>

            <dl class="mt-3 space-y-1 text-xs text-ink-muted">
              <p class="text-ink tabular-nums">
                {{ formatDateID(item.scheduledDate) }} &middot; {{ item.scheduledTime }}
              </p>
              <p>{{ item.distributionPoint }}</p>
              <p class="text-ink-subtle">Sasaran: {{ item.targetAudience }}</p>
            </dl>
          </div>

          <div class="mt-4 border-t border-border pt-3">
            <div class="mb-1.5 flex items-center justify-between text-xs">
              <span class="text-ink-subtle">Realisasi porsi</span>
              <span class="font-medium text-ink tabular-nums">
                {{ formatNumberID(item.realizedPortions) }} / {{ formatNumberID(item.plannedPortions) }}
              </span>
            </div>
            <div class="h-1.5 w-full overflow-hidden rounded-full bg-subtle">
              <div
                class="h-full rounded-full"
                :class="item.scheduleStatus === 'SELESAI' ? 'bg-verified' : 'bg-brand'"
                :style="{ width: `${getProgressPercent(item)}%` }"
              />
            </div>
          </div>
        </div>
      </article>
    </div>
  </div>
</template>

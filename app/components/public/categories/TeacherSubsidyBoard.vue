<script setup lang="ts">
import { computed } from 'vue'
import { ExternalLink, GraduationCap, ShieldCheck } from 'lucide-vue-next'
import type { PublicCsrItem, PublicTeacherSubsidyItem } from '#shared/types/csr'
import { formatNumberID } from '#shared/utils/formatters'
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

const records = computed<PublicTeacherSubsidyItem[]>(() =>
  props.items.filter((item): item is PublicTeacherSubsidyItem => item.categoryCode === 'TEACHER_SUBSIDY'),
)

function resolveDocUrl(item: PublicTeacherSubsidyItem): string | null {
  return item.coverImageUrl || item.publicAttachments?.[0]?.publicUrl || null
}
</script>

<template>
  <div class="space-y-4">
    <!-- Quiet UU PDP Masking Notice -->
    <p class="flex items-center gap-2 text-xs text-ink-muted">
      <ShieldCheck class="h-4 w-4 shrink-0 text-ink-subtle" />
      <span>Nama pengajar disamarkan sesuai UU PDP dan besaran subsidi individu tidak dipublikasikan.</span>
    </p>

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
      <GraduationCap class="mx-auto h-5 w-5 text-ink-subtle" />
      <p class="mt-3 text-sm font-medium text-ink">
        Belum ada data subsidi pengajar untuk pilihan filter ini
      </p>
      <p class="mt-1 text-xs text-ink-subtle">
        Ubah pilihan tahun, wilayah, status, atau kata kunci pencarian.
      </p>
    </div>

    <template v-else>
      <!-- Desktop Table -->
      <div class="hidden overflow-hidden rounded-xl border border-border bg-surface md:block">
        <div class="overflow-x-auto">
          <table class="min-w-full divide-y divide-border text-left">
            <thead class="bg-navy-900">
              <tr class="text-xs font-medium text-slate-100">
                <th scope="col" class="px-5 py-3">Pengajar</th>
                <th scope="col" class="px-5 py-3">Lembaga</th>
                <th scope="col" class="px-5 py-3">Bidang ajar</th>
                <th scope="col" class="px-5 py-3">Wilayah</th>
                <th scope="col" class="px-5 py-3">Periode</th>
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
                      <p class="font-medium text-ink">{{ item.maskedTeacherName }}</p>
                      <p class="mt-0.5 line-clamp-1 text-xs text-ink-subtle">{{ item.title }}</p>
                    </div>
                  </div>
                </td>
                <td class="px-5 py-3.5 align-top">
                  <p class="text-ink">{{ item.institutionName }}</p>
                  <p class="mt-0.5 text-xs text-ink-subtle tabular-nums">
                    {{ formatNumberID(item.totalBeneficiaries) }} peserta didik
                  </p>
                </td>
                <td class="px-5 py-3.5 align-top text-ink-muted">
                  {{ item.teachingField }}
                </td>
                <td class="px-5 py-3.5 align-top">
                  <p class="text-ink-muted">{{ item.region }}</p>
                  <p class="mt-0.5 text-xs text-ink-subtle tabular-nums">{{ item.year }}</p>
                </td>
                <td class="px-5 py-3.5 align-top">
                  <p class="text-ink">{{ item.subsidyPeriod }}</p>
                  <p class="mt-0.5 text-xs text-ink-subtle">{{ item.subsidyScheme }}</p>
                </td>
                <td class="px-5 py-3.5 align-top text-right">
                  <StatusBadge :status="item.subsidyStatus" />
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
              <p class="text-sm font-medium text-ink">{{ item.maskedTeacherName }}</p>
              <p class="mt-0.5 text-xs text-ink-subtle">{{ item.institutionName }}</p>
            </div>
            <StatusBadge :status="item.subsidyStatus" />
          </div>
          <p class="text-xs text-ink-muted">{{ item.teachingField }} &middot; {{ item.subsidyPeriod }}</p>
          <div class="flex items-center justify-between border-t border-border pt-2.5 text-xs text-ink-subtle tabular-nums">
            <span>{{ item.region }} ({{ item.year }})</span>
            <div class="flex items-center gap-3">
              <span>{{ formatNumberID(item.totalBeneficiaries) }} siswa</span>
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

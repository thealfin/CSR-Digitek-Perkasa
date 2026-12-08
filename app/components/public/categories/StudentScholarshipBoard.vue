<script setup lang="ts">
import { computed } from 'vue'
import { Award, ExternalLink, ShieldCheck } from 'lucide-vue-next'
import {
  SCHOLARSHIP_FUNDING_LABELS,
  type PublicCsrItem,
  type PublicStudentScholarshipItem,
} from '#shared/types/csr'
import { formatRupiah } from '#shared/utils/formatters'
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

const records = computed<PublicStudentScholarshipItem[]>(() =>
  props.items.filter(
    (item): item is PublicStudentScholarshipItem => item.categoryCode === 'STUDENT_SCHOLARSHIP',
  ),
)

const visibleTotalDisbursedIdr = computed(() =>
  records.value.reduce((sum, item) => sum + (item.totalDisbursedIdr || 0), 0),
)

function resolveDocUrl(item: PublicStudentScholarshipItem): string | null {
  return item.documentationUrl || item.coverImageUrl || item.publicAttachments?.[0]?.publicUrl || null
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
      <Award class="mx-auto h-5 w-5 text-ink-subtle" />
      <p class="mt-3 text-sm font-medium text-ink">
        Belum ada data beasiswa mahasiswa untuk pilihan filter ini
      </p>
      <p class="mt-1 text-xs text-ink-subtle">
        Ubah pilihan tahun, wilayah, jenjang, skema, atau kata kunci pencarian.
      </p>
    </div>

    <template v-else>
      <!-- UU PDP + Transparency Summary -->
      <div class="flex flex-wrap items-baseline justify-between gap-2 text-xs text-ink-muted">
        <span class="flex items-center gap-2">
          <ShieldCheck class="h-4 w-4 shrink-0 text-ink-subtle" />
          <span>Nama penerima disamarkan sesuai UU PDP; jenjang dan besaran beasiswa ditampilkan terbuka.</span>
        </span>
        <span class="rounded-md border border-navy-800/15 bg-navy-900/[0.04] px-2.5 py-1 tabular-nums text-navy-900">
          Total ditampilkan:
          <strong class="font-semibold text-navy-900">{{ formatRupiah(visibleTotalDisbursedIdr) }}</strong>
        </span>
      </div>

      <!-- Desktop Table -->
      <div class="hidden overflow-hidden rounded-xl border border-border bg-surface md:block">
        <div class="overflow-x-auto">
          <table class="min-w-full divide-y divide-border text-left">
            <thead class="bg-navy-900">
              <tr class="text-xs font-medium text-slate-100">
                <th scope="col" class="px-5 py-3">Penerima</th>
                <th scope="col" class="px-5 py-3">Perguruan tinggi</th>
                <th scope="col" class="px-5 py-3">Jenjang</th>
                <th scope="col" class="px-5 py-3 text-right">Nominal &amp; skema</th>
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
                      <p class="font-medium text-ink">{{ item.maskedStudentName }}</p>
                      <p class="mt-0.5 line-clamp-1 text-xs text-ink-subtle">{{ item.title }}</p>
                    </div>
                  </div>
                </td>
                <td class="px-5 py-3.5 align-top">
                  <p class="text-ink">{{ item.universityName }}</p>
                  <p class="mt-0.5 text-xs text-ink-subtle">
                    {{ item.studyProgram }} &middot; {{ item.region }}
                  </p>
                </td>
                <td class="px-5 py-3.5 align-top">
                  <span class="inline-flex rounded-md border border-border bg-canvas px-2 py-0.5 font-mono text-xs font-medium text-ink">
                    {{ item.educationLevel }}
                  </span>
                </td>
                <td class="px-5 py-3.5 align-top text-right tabular-nums whitespace-nowrap">
                  <p class="font-medium text-ink">
                    {{ formatRupiah(item.amountIdr) }}
                    <span v-if="item.fundingType === 'PER_SEMESTER'" class="text-xs font-normal text-ink-subtle">/ smt</span>
                  </p>
                  <p class="mt-0.5 text-xs text-ink-subtle">
                    <template v-if="item.fundingType === 'PER_SEMESTER'">
                      {{ item.semesterCount }} semester &middot; Total {{ formatRupiah(item.totalDisbursedIdr) }}
                    </template>
                    <template v-else>
                      {{ SCHOLARSHIP_FUNDING_LABELS.LUMP_SUM }}
                    </template>
                  </p>
                </td>
                <td class="px-5 py-3.5 align-top">
                  <p class="text-ink">{{ item.academicPeriod }}</p>
                  <p class="mt-0.5 text-xs text-ink-subtle tabular-nums">{{ item.year }}</p>
                </td>
                <td class="px-5 py-3.5 align-top text-right">
                  <StatusBadge :status="item.scholarshipStatus" />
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
              <div class="flex items-center gap-2">
                <span class="rounded border border-border bg-canvas px-1.5 py-0.5 font-mono text-[11px] font-medium text-ink">
                  {{ item.educationLevel }}
                </span>
                <p class="truncate text-sm font-medium text-ink">{{ item.maskedStudentName }}</p>
              </div>
              <p class="mt-1 text-xs text-ink-subtle">
                {{ item.universityName }} &middot; {{ item.studyProgram }}
              </p>
            </div>
            <StatusBadge :status="item.scholarshipStatus" />
          </div>

          <div class="rounded-lg border border-border bg-canvas px-3 py-2 text-xs tabular-nums">
            <p class="font-semibold text-ink">
              {{ formatRupiah(item.amountIdr) }}
              <span v-if="item.fundingType === 'PER_SEMESTER'" class="font-normal text-ink-muted">
                / semester (&times; {{ item.semesterCount }} semester)
              </span>
              <span v-else class="font-normal text-ink-muted">&middot; Nominal sekaligus</span>
            </p>
            <p v-if="item.fundingType === 'PER_SEMESTER'" class="mt-0.5 text-[11px] text-ink-subtle">
              Total penyaluran: {{ formatRupiah(item.totalDisbursedIdr) }}
            </p>
          </div>

          <div class="flex items-center justify-between border-t border-border pt-2.5 text-xs text-ink-subtle">
            <span>{{ item.academicPeriod }} &middot; {{ item.region }}</span>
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
        </article>
      </div>
    </template>
  </div>
</template>

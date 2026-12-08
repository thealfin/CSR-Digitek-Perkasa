<script setup lang="ts">
import { Search, Users } from 'lucide-vue-next'
import StatusBadge from '~/components/common/StatusBadge.vue'
import {
  APPLICANT_TYPE_LABELS,
  type AdminApplicantDto,
} from '#shared/types/csr'
import { formatDateID, formatNumberID } from '#shared/utils/formatters'

const props = defineProps<{
  applicants: AdminApplicantDto[]
  loading?: boolean
  mutating?: boolean
}>()

const emit = defineEmits<{
  moderate: [payload: { id: string; isVerified?: boolean; isActive?: boolean }]
}>()

const query = ref('')

const filteredApplicants = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return props.applicants
  return props.applicants.filter((a) =>
    [a.fullName, a.email, a.phone, a.organizationName || '', a.applicantType || '']
      .join(' ')
      .toLowerCase()
      .includes(q),
  )
})

function shortType(type: AdminApplicantDto['applicantType']): string {
  if (!type) return 'Pemohon'
  const full = APPLICANT_TYPE_LABELS[type] || type
  return full.split('(')[0]?.trim() || full
}
</script>

<template>
  <section class="overflow-hidden rounded-xl border border-border bg-surface">
    <div class="flex flex-col gap-3 border-b border-border p-5 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 class="font-display text-lg font-semibold text-ink">
          Data pemohon
        </h2>
        <p class="mt-0.5 text-xs text-ink-muted">
          Kelola status verifikasi dan keaktifan akun pemohon terdaftar.
        </p>
      </div>

      <div class="relative w-full sm:w-64">
        <Search class="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
        <input
          v-model="query"
          type="search"
          placeholder="Cari nama, lembaga, email"
          class="w-full rounded-lg border border-border bg-surface py-1.5 pr-3 pl-9 text-sm text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none"
        >
      </div>
    </div>

    <!-- Loading -->
    <div v-if="loading" class="divide-y divide-border">
      <div v-for="n in 3" :key="n" class="space-y-2 p-5">
        <div class="h-4 w-1/3 rounded bg-subtle" />
        <div class="h-3.5 w-1/2 rounded bg-subtle" />
      </div>
    </div>

    <!-- Empty -->
    <div v-else-if="filteredApplicants.length === 0" class="px-6 py-12 text-center">
      <Users class="mx-auto h-5 w-5 text-ink-subtle" />
      <p class="mt-3 text-sm font-medium text-ink">
        Tidak ada data pemohon
      </p>
    </div>

    <!-- Mobile List -->
    <ul v-else class="divide-y divide-border md:hidden">
      <li
        v-for="app in filteredApplicants"
        :key="app.id"
        class="space-y-2.5 p-4"
      >
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <p class="text-sm font-medium text-ink">{{ app.fullName }}</p>
            <p class="text-xs text-ink-muted">{{ app.organizationName || '-' }}</p>
          </div>
          <span class="text-xs text-ink-subtle">{{ shortType(app.applicantType) }}</span>
        </div>

        <p class="text-xs text-ink-subtle tabular-nums">
          {{ app.email }} &middot; {{ app.phone }}
        </p>

        <div class="flex flex-wrap items-center gap-2">
          <StatusBadge
            :status="app.isVerified ? 'VERIFIED' : 'UNVERIFIED'"
            :label="app.isVerified ? 'Terverifikasi' : 'Belum verifikasi'"
          />
          <StatusBadge
            v-if="app.isSuspended"
            status="SUSPENDED"
            label="Ditangguhkan"
          />
        </div>

        <div class="flex items-center gap-2 border-t border-border pt-2.5">
          <button
            type="button"
            :disabled="mutating"
            class="rounded-lg border border-border bg-surface px-3 py-1 text-xs font-medium text-ink hover:bg-subtle disabled:opacity-60"
            @click="emit('moderate', { id: app.id, isVerified: !app.isVerified })"
          >
            {{ app.isVerified ? 'Cabut verifikasi' : 'Verifikasi' }}
          </button>
          <button
            type="button"
            :disabled="mutating"
            class="rounded-lg border px-3 py-1 text-xs font-medium disabled:opacity-60"
            :class="
              app.isSuspended
                ? 'border-emerald-200 text-verified hover:bg-verified-soft'
                : 'border-border text-danger hover:bg-danger-soft'
            "
            @click="emit('moderate', { id: app.id, isActive: app.isSuspended })"
          >
            {{ app.isSuspended ? 'Aktifkan' : 'Tangguhkan' }}
          </button>
        </div>
      </li>
    </ul>

    <!-- Desktop Table -->
    <div v-if="!loading && filteredApplicants.length > 0" class="hidden overflow-x-auto md:block">
      <table class="w-full border-collapse text-left text-sm">
        <thead>
          <tr class="border-b border-navy-800 bg-navy-900 text-xs font-medium text-slate-100">
            <th class="px-5 py-3">Pemohon</th>
            <th class="px-5 py-3">Kontak</th>
            <th class="px-5 py-3">Tipe</th>
            <th class="px-5 py-3 text-right">Pengajuan</th>
            <th class="px-5 py-3">Status</th>
            <th class="px-5 py-3 text-right">Aksi</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-border">
          <tr
            v-for="app in filteredApplicants"
            :key="app.id"
            class="hover:bg-canvas/70"
          >
            <td class="px-5 py-3.5 align-top">
              <p class="font-medium text-ink">{{ app.fullName }}</p>
              <p class="text-xs text-ink-muted">{{ app.organizationName || '-' }}</p>
              <p class="mt-0.5 text-[11px] text-ink-subtle tabular-nums">
                Terdaftar {{ formatDateID(app.createdAt) }}
              </p>
            </td>

            <td class="px-5 py-3.5 align-top text-xs text-ink-muted">
              <p>{{ app.email }}</p>
              <p class="mt-0.5 tabular-nums">{{ app.phone }}</p>
            </td>

            <td class="whitespace-nowrap px-5 py-3.5 align-top text-xs text-ink-muted">
              {{ shortType(app.applicantType) }}
            </td>

            <td class="whitespace-nowrap px-5 py-3.5 text-right align-top tabular-nums">
              <p class="font-medium text-ink">{{ formatNumberID(app.submissionCount) }}</p>
              <p class="text-xs text-ink-subtle">{{ formatNumberID(app.approvedCount) }} disetujui</p>
            </td>

            <td class="whitespace-nowrap px-5 py-3.5 align-top">
              <div class="flex flex-col items-start gap-1">
                <StatusBadge
                  :status="app.isVerified ? 'VERIFIED' : 'UNVERIFIED'"
                  :label="app.isVerified ? 'Terverifikasi' : 'Belum verifikasi'"
                />
                <StatusBadge
                  v-if="app.isSuspended"
                  status="SUSPENDED"
                  label="Ditangguhkan"
                />
              </div>
            </td>

            <td class="whitespace-nowrap px-5 py-3.5 text-right align-top">
              <div class="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  :disabled="mutating"
                  class="rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink hover:bg-subtle disabled:opacity-60"
                  @click="emit('moderate', { id: app.id, isVerified: !app.isVerified })"
                >
                  {{ app.isVerified ? 'Cabut' : 'Verifikasi' }}
                </button>
                <button
                  type="button"
                  :disabled="mutating"
                  class="rounded-lg border px-2.5 py-1 text-xs font-medium disabled:opacity-60"
                  :class="
                    app.isSuspended
                      ? 'border-emerald-200 text-verified hover:bg-verified-soft'
                      : 'border-border text-danger hover:bg-danger-soft'
                  "
                  @click="emit('moderate', { id: app.id, isActive: app.isSuspended })"
                >
                  {{ app.isSuspended ? 'Aktifkan' : 'Tangguhkan' }}
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

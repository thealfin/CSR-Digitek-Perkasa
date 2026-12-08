<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    status: string
    label?: string
    size?: 'sm' | 'md'
  }>(),
  {
    label: undefined,
    size: 'sm',
  },
)

const DEFAULT_LABELS: Record<string, string> = {
  PUBLISHED: 'Dipublikasikan',
  AKTIF: 'Aktif',
  LULUS: 'Lulus',
  SELESAI: 'Selesai',
  APPROVED: 'Disetujui',
  FUNDS_RELEASED: 'Dana cair · unggah bukti',
  PROOF_SUBMITTED: 'Verifikasi bukti',
  DISBURSED: 'Tersalurkan',
  VERIFIED: 'Terverifikasi',
  BAIK: 'Baik',
  BARU: 'Baru',
  RENOVASI_SELESAI: 'Renovasi selesai',
  UNDER_REVIEW: 'Dalam peninjauan',
  REVISION_REQUESTED: 'Perlu perbaikan',
  AKAN_DATANG: 'Akan datang',
  BERLANGSUNG: 'Berlangsung',
  UNVERIFIED: 'Belum diverifikasi',
  REJECTED: 'Belum disetujui',
  SUSPENDED: 'Ditangguhkan',
  SUBMITTED: 'Diterima',
  DRAFT: 'Draf',
  ARCHIVED: 'Diarsipkan',
}

const EMERALD_STATUSES = new Set([
  'PUBLISHED',
  'AKTIF',
  'LULUS',
  'SELESAI',
  'APPROVED',
  'DISBURSED',
  'VERIFIED',
  'BAIK',
  'BARU',
  'RENOVASI_SELESAI',
])

const AMBER_STATUSES = new Set([
  'UNDER_REVIEW',
  'REVISION_REQUESTED',
  'FUNDS_RELEASED',
  'AKAN_DATANG',
  'BERLANGSUNG',
  'UNVERIFIED',
])

const ROSE_STATUSES = new Set(['REJECTED', 'SUSPENDED'])
const BRAND_STATUSES = new Set(['SUBMITTED', 'PROOF_SUBMITTED'])

const normalizedStatus = computed(() => (props.status || '').trim().toUpperCase())

const displayLabel = computed(() => {
  if (props.label && props.label.trim().length > 0) {
    return props.label
  }
  return DEFAULT_LABELS[normalizedStatus.value] || props.status
})

const toneClasses = computed(() => {
  const code = normalizedStatus.value
  if (EMERALD_STATUSES.has(code)) {
    return 'bg-verified-soft text-verified border-emerald-200/80'
  }
  if (AMBER_STATUSES.has(code)) {
    return 'bg-warning-soft text-warning border-amber-200/80'
  }
  if (ROSE_STATUSES.has(code)) {
    return 'bg-danger-soft text-danger border-red-200/80'
  }
  if (BRAND_STATUSES.has(code)) {
    return 'bg-brand-soft text-brand-hover border-brand-border'
  }
  return 'bg-subtle text-ink-muted border-border'
})

const dotClass = computed(() => {
  const code = normalizedStatus.value
  if (EMERALD_STATUSES.has(code)) return 'bg-verified'
  if (AMBER_STATUSES.has(code)) return 'bg-warning'
  if (ROSE_STATUSES.has(code)) return 'bg-danger'
  if (BRAND_STATUSES.has(code)) return 'bg-brand'
  return 'bg-ink-subtle'
})

const sizeClasses = computed(() =>
  props.size === 'md'
    ? 'px-2.5 py-1 text-xs font-medium gap-1.5'
    : 'px-2 py-0.5 text-xs font-medium gap-1.5',
)
</script>

<template>
  <span
    class="inline-flex items-center rounded-md border leading-tight whitespace-nowrap"
    :class="[toneClasses, sizeClasses]"
  >
    <span class="h-1.5 w-1.5 shrink-0 rounded-full" :class="dotClass" aria-hidden="true" />
    <span>{{ displayLabel }}</span>
  </span>
</template>

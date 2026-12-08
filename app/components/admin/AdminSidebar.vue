<script setup lang="ts">
import {
  ClipboardCheck,
  Database,
  LayoutDashboard,
  Users,
} from 'lucide-vue-next'

export type AdminTabKey = 'overview' | 'queue' | 'records' | 'applicants'

const props = defineProps<{
  activeTab: AdminTabKey
  pendingQueueCount?: number
  publishedRecordsCount?: number
  applicantsCount?: number
}>()

const emit = defineEmits<{
  selectTab: [tab: AdminTabKey]
}>()

const navItems = computed(() => [
  {
    key: 'overview' as AdminTabKey,
    label: 'Ringkasan',
    shortLabel: 'Ringkasan',
    icon: LayoutDashboard,
    count: null as number | null,
  },
  {
    key: 'queue' as AdminTabKey,
    label: 'Antrean pengajuan',
    shortLabel: 'Antrean',
    icon: ClipboardCheck,
    count: props.pendingQueueCount ?? null,
  },
  {
    key: 'records' as AdminTabKey,
    label: 'Data penyaluran',
    shortLabel: 'Penyaluran',
    icon: Database,
    count: props.publishedRecordsCount ?? null,
  },
  {
    key: 'applicants' as AdminTabKey,
    label: 'Data pemohon',
    shortLabel: 'Pemohon',
    icon: Users,
    count: props.applicantsCount ?? null,
  },
])
</script>

<template>
  <!-- Mobile Horizontal Tab Bar -->
  <nav
    aria-label="Navigasi admin mobile"
    class="border-b border-border bg-surface lg:hidden"
  >
    <div class="flex gap-1 overflow-x-auto px-4">
      <button
        v-for="item in navItems"
        :key="item.key"
        type="button"
        class="-mb-px inline-flex shrink-0 items-center gap-2 border-b-2 px-3 py-3 text-xs font-medium whitespace-nowrap"
        :class="
          activeTab === item.key
            ? 'border-navy-900 text-navy-900 font-semibold'
            : 'border-transparent text-ink-muted hover:text-navy-800'
        "
        @click="emit('selectTab', item.key)"
      >
        <component
          :is="item.icon"
          class="h-4 w-4"
          :class="activeTab === item.key ? 'text-cyan-ink' : 'text-ink-subtle'"
        />
        <span>{{ item.shortLabel }}</span>
        <span
          v-if="item.count !== null && item.count > 0"
          class="font-mono text-[11px] text-ink-subtle tabular-nums"
        >
          {{ item.count }}
        </span>
      </button>
    </div>
  </nav>

  <!-- Desktop Left Sidebar -->
  <aside
    aria-label="Navigasi admin CSR"
    class="hidden lg:flex lg:w-60 lg:shrink-0 lg:flex-col lg:border-r lg:border-border lg:bg-surface"
  >
    <div class="p-4">
      <p class="px-2.5 pb-2 text-xs font-medium text-ink-subtle">
        Ruang kerja
      </p>

      <nav class="space-y-1">
        <button
          v-for="item in navItems"
          :key="item.key"
          type="button"
          class="flex h-9 w-full items-center justify-between gap-2 rounded-lg px-2.5 text-left text-sm font-medium transition-colors"
          :class="
            activeTab === item.key
              ? 'bg-navy-900 text-white'
              : 'text-ink-muted hover:bg-navy-900/[0.04] hover:text-navy-900'
          "
          @click="emit('selectTab', item.key)"
        >
          <span class="flex items-center gap-2.5">
            <component
              :is="item.icon"
              class="h-4 w-4 shrink-0"
              :class="activeTab === item.key ? 'text-cyan' : 'text-ink-subtle'"
            />
            <span>{{ item.label }}</span>
          </span>

          <span
            v-if="item.count !== null"
            class="font-mono text-xs tabular-nums"
            :class="activeTab === item.key ? 'text-cyan' : 'text-ink-subtle'"
          >
            {{ item.count }}
          </span>
        </button>
      </nav>
    </div>
  </aside>
</template>

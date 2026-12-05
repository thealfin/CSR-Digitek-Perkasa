<script setup lang="ts">
import { ref, watch } from 'vue'
import { LogOut, Menu, X } from 'lucide-vue-next'
import { useAuthStore } from '~/stores/auth'

const authStore = useAuthStore()
const route = useRoute()
const router = useRouter()

const mobileOpen = ref(false)

watch(
  () => route.fullPath,
  () => {
    mobileOpen.value = false
  },
)

async function handleLogout() {
  await authStore.logout()
  mobileOpen.value = false
  if (route.path === '/admin' || route.path === '/pengajuan') {
    await router.push('/')
  }
}
</script>

<template>
  <header class="sticky top-0 z-40 w-full border-b border-border bg-surface/95 backdrop-blur-xs">
    <div class="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
      <!-- Brand -->
      <NuxtLink to="/" class="flex min-w-0 shrink-0 items-center gap-2.5">
        <img
          src="/images/digitek-logo.svg"
          alt="Logo PT. Digital Teknologi Perkasa"
          class="h-7 w-7 shrink-0"
        />
        <span class="whitespace-nowrap font-display text-sm font-semibold text-ink sm:text-base">
          CSR Digitek Perkasa
        </span>
      </NuxtLink>

      <!-- Desktop Navigation -->
      <nav aria-label="Navigasi utama" class="hidden items-center gap-1 md:flex">
        <NuxtLink
          to="/"
          class="rounded-lg px-3 py-1.5 text-sm font-medium text-ink-muted hover:text-ink"
          :class="{ 'bg-subtle text-ink': route.path === '/' && !route.hash }"
        >
          Beranda
        </NuxtLink>
        <NuxtLink
          to="/#program-csr"
          class="rounded-lg px-3 py-1.5 text-sm font-medium text-ink-muted hover:text-ink"
        >
          Program CSR
        </NuxtLink>
        <NuxtLink
          to="/#transparansi"
          class="rounded-lg px-3 py-1.5 text-sm font-medium text-ink-muted hover:text-ink"
        >
          Tata kelola
        </NuxtLink>
        <NuxtLink
          v-if="authStore.isApplicant"
          to="/pengajuan"
          class="rounded-lg px-3 py-1.5 text-sm font-medium text-ink-muted hover:text-ink"
          :class="{ 'bg-subtle text-ink': route.path === '/pengajuan' }"
        >
          Pengajuan saya
        </NuxtLink>
        <NuxtLink
          v-if="authStore.isAdmin"
          to="/admin"
          class="rounded-lg px-3 py-1.5 text-sm font-medium text-ink-muted hover:text-ink"
          :class="{ 'bg-subtle text-ink': route.path === '/admin' }"
        >
          Panel admin
        </NuxtLink>
      </nav>

      <!-- Desktop Right Actions -->
      <div class="hidden shrink-0 items-center gap-4 md:flex">
        <template v-if="!authStore.isAuthenticated">
          <NuxtLink
            to="/masuk"
            class="text-sm font-medium text-ink-muted hover:text-ink"
          >
            Masuk
          </NuxtLink>
          <NuxtLink
            to="/pengajuan"
            class="inline-flex items-center rounded-lg bg-brand px-3.5 py-2 text-sm font-medium text-white hover:bg-brand-hover"
          >
            Ajukan bantuan
          </NuxtLink>
        </template>

        <template v-else>
          <span class="max-w-[180px] truncate text-sm text-ink-muted">
            {{ authStore.user?.fullName }}
          </span>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink-muted hover:border-red-200 hover:bg-danger-soft hover:text-danger"
            aria-label="Keluar dari akun"
            @click="handleLogout"
          >
            <LogOut class="h-3.5 w-3.5 shrink-0" />
            <span>Keluar</span>
          </button>
        </template>
      </div>

      <!-- Mobile Menu Trigger -->
      <button
        type="button"
        class="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-ink hover:bg-subtle md:hidden"
        :aria-expanded="mobileOpen"
        aria-label="Buka menu navigasi"
        @click="mobileOpen = !mobileOpen"
      >
        <X v-if="mobileOpen" class="h-4 w-4" />
        <Menu v-else class="h-4 w-4" />
      </button>
    </div>

    <!-- Mobile Navigation Drawer -->
    <div
      v-if="mobileOpen"
      class="border-t border-border bg-surface px-4 pb-4 pt-3 md:hidden"
    >
      <div class="mx-auto max-w-6xl space-y-3">
        <nav aria-label="Navigasi mobile" class="flex flex-col space-y-1">
          <NuxtLink
            to="/"
            class="rounded-lg px-3 py-2 text-sm font-medium text-ink hover:bg-subtle"
            @click="mobileOpen = false"
          >
            Beranda
          </NuxtLink>
          <NuxtLink
            to="/#program-csr"
            class="rounded-lg px-3 py-2 text-sm font-medium text-ink hover:bg-subtle"
            @click="mobileOpen = false"
          >
            Program CSR
          </NuxtLink>
          <NuxtLink
            to="/#transparansi"
            class="rounded-lg px-3 py-2 text-sm font-medium text-ink hover:bg-subtle"
            @click="mobileOpen = false"
          >
            Tata kelola
          </NuxtLink>
          <NuxtLink
            v-if="authStore.isApplicant"
            to="/pengajuan"
            class="rounded-lg px-3 py-2 text-sm font-medium text-brand-hover hover:bg-brand-soft"
            @click="mobileOpen = false"
          >
            Pengajuan saya
          </NuxtLink>
          <NuxtLink
            v-if="authStore.isAdmin"
            to="/admin"
            class="rounded-lg px-3 py-2 text-sm font-medium text-brand-hover hover:bg-brand-soft"
            @click="mobileOpen = false"
          >
            Panel admin
          </NuxtLink>
        </nav>

        <div class="border-t border-border pt-3">
          <template v-if="!authStore.isAuthenticated">
            <div class="flex items-center gap-2">
              <NuxtLink
                to="/masuk"
                class="flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-center text-sm font-medium text-ink hover:bg-subtle"
                @click="mobileOpen = false"
              >
                Masuk
              </NuxtLink>
              <NuxtLink
                to="/pengajuan"
                class="flex-1 rounded-lg bg-brand px-3 py-2 text-center text-sm font-medium text-white hover:bg-brand-hover"
                @click="mobileOpen = false"
              >
                Ajukan bantuan
              </NuxtLink>
            </div>
          </template>
          <template v-else>
            <div class="flex items-center justify-between gap-3 px-1">
              <div class="min-w-0">
                <p class="truncate text-sm font-medium text-ink">{{ authStore.user?.fullName }}</p>
                <p class="truncate text-xs text-ink-subtle">{{ authStore.user?.email }}</p>
              </div>
              <button
                type="button"
                class="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-danger hover:bg-danger-soft"
                @click="handleLogout"
              >
                <LogOut class="h-3.5 w-3.5" />
                <span>Keluar</span>
              </button>
            </div>
          </template>
        </div>
      </div>
    </div>
  </header>
</template>

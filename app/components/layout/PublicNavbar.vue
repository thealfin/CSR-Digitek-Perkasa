<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { gsap } from 'gsap'
import { ExternalLink, FileText, LayoutDashboard, LogOut, Mail, MapPin, Phone, X } from 'lucide-vue-next'
import { useAuthStore } from '~/stores/auth'

const authStore = useAuthStore()
const route = useRoute()
const router = useRouter()

const fullNavRef = ref<HTMLElement | null>(null)
const compactBtnRef = ref<HTMLElement | null>(null)
const drawerOverlayRef = ref<HTMLElement | null>(null)
const drawerPanelRef = ref<HTMLElement | null>(null)
const accountMenuRef = ref<HTMLElement | null>(null)

const isScrolled = ref(false)
const isMobile = ref(false)
const isDrawerOpen = ref(false)
const isDrawerMounted = ref(false)
const isAccountMenuOpen = ref(false)

interface NavItem {
  to: string
  label: string
}

const navLinks: NavItem[] = [
  { to: '/', label: 'Beranda' },
  { to: '/program-csr', label: 'Program CSR' },
  { to: '/tata-kelola', label: 'Tata kelola' },
  { to: '/tentang-digitek', label: 'Tentang Digitek' },
]

const drawerLinks = computed<NavItem[]>(() => {
  const base = [...navLinks]
  if (authStore.isApplicant) {
    base.push({ to: '/pengajuan', label: 'Pengajuan saya' })
  }
  if (authStore.isAdmin) {
    base.push({ to: '/admin', label: 'Panel admin' })
  }
  return base
})

const userInitials = computed(() => {
  const name = authStore.user?.fullName?.trim() || 'U'
  const parts = name.split(/\s+/).filter(Boolean)
  const first = parts[0]
  const second = parts[1]
  if (!first) return 'U'
  if (!second) return first.slice(0, 2).toUpperCase()
  return `${first.charAt(0)}${second.charAt(0)}`.toUpperCase()
})

function isActive(to: string): boolean {
  if (to === '/') {
    return route.path === '/'
  }
  return route.path === to || route.path.startsWith(`${to}/`)
}

function checkViewport() {
  isMobile.value = window.innerWidth < 1024
}

function animateNavbarMorph(scrolled: boolean) {
  if (isMobile.value) return

  if (scrolled) {
    isAccountMenuOpen.value = false
    if (fullNavRef.value) {
      gsap.to(fullNavRef.value, {
        y: -28,
        opacity: 0,
        scale: 0.985,
        duration: 0.32,
        ease: 'power2.inOut',
        pointerEvents: 'none',
      })
    }
    if (compactBtnRef.value) {
      gsap.fromTo(
        compactBtnRef.value,
        { scale: 0.85, opacity: 0, y: -8 },
        { scale: 1, opacity: 1, y: 0, duration: 0.4, ease: 'back.out(1.5)', delay: 0.08 },
      )
    }
  } else {
    if (fullNavRef.value) {
      gsap.to(fullNavRef.value, {
        y: 0,
        opacity: 1,
        scale: 1,
        duration: 0.4,
        ease: 'power3.out',
        pointerEvents: 'auto',
      })
    }
    if (compactBtnRef.value) {
      gsap.to(compactBtnRef.value, {
        scale: 0.85,
        opacity: 0,
        y: -8,
        duration: 0.25,
        ease: 'power2.in',
      })
    }
  }
}

function handleScroll() {
  const scrollY = window.scrollY || document.documentElement.scrollTop
  const nextScrolled = scrollY > 90
  if (nextScrolled !== isScrolled.value) {
    isScrolled.value = nextScrolled
    animateNavbarMorph(nextScrolled)
  }
}

function openDrawer() {
  isDrawerMounted.value = true
  isDrawerOpen.value = true
  document.body.style.overflow = 'hidden'

  nextTick(() => {
    if (drawerOverlayRef.value && drawerPanelRef.value) {
      const backdrop = drawerOverlayRef.value.querySelector('.nav-drawer__backdrop')
      const links = drawerOverlayRef.value.querySelectorAll('.nav-drawer__link')

      if (backdrop) {
        gsap.fromTo(backdrop, { opacity: 0 }, { opacity: 1, duration: 0.28, ease: 'power2.out' })
      }
      gsap.fromTo(
        drawerPanelRef.value,
        { x: '100%' },
        { x: '0%', duration: 0.4, ease: 'power3.out' },
      )
      if (links.length > 0) {
        gsap.fromTo(
          links,
          { opacity: 0, x: 20 },
          { opacity: 1, x: 0, stagger: 0.04, duration: 0.35, ease: 'power2.out', delay: 0.12 },
        )
      }
    }
  })
}

function closeDrawer() {
  if (!isDrawerOpen.value) return
  isDrawerOpen.value = false
  document.body.style.overflow = ''

  if (drawerOverlayRef.value && drawerPanelRef.value) {
    const backdrop = drawerOverlayRef.value.querySelector('.nav-drawer__backdrop')
    if (backdrop) {
      gsap.to(backdrop, { opacity: 0, duration: 0.22, ease: 'power2.in' })
    }
    gsap.to(drawerPanelRef.value, {
      x: '100%',
      duration: 0.3,
      ease: 'power2.in',
      onComplete: () => {
        isDrawerMounted.value = false
      },
    })
  } else {
    isDrawerMounted.value = false
  }
}

function toggleDrawer() {
  if (isDrawerOpen.value) {
    closeDrawer()
  } else {
    openDrawer()
  }
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    if (isAccountMenuOpen.value) isAccountMenuOpen.value = false
    if (isDrawerOpen.value) closeDrawer()
  }
}

function onDocumentClick(e: MouseEvent) {
  if (!isAccountMenuOpen.value || !accountMenuRef.value) return
  if (!accountMenuRef.value.contains(e.target as Node)) {
    isAccountMenuOpen.value = false
  }
}

async function handleLogout() {
  isAccountMenuOpen.value = false
  await authStore.logout()
  closeDrawer()
  if (route.path.startsWith('/admin') || route.path === '/pengajuan') {
    await router.push('/')
  }
}

watch(
  () => route.fullPath,
  () => {
    isAccountMenuOpen.value = false
    closeDrawer()
  },
)

onMounted(() => {
  checkViewport()
  handleScroll()
  window.addEventListener('scroll', handleScroll, { passive: true })
  window.addEventListener('resize', checkViewport, { passive: true })
  window.addEventListener('keydown', onKeydown)
  document.addEventListener('click', onDocumentClick)
})

onUnmounted(() => {
  window.removeEventListener('scroll', handleScroll)
  window.removeEventListener('resize', checkViewport)
  window.removeEventListener('keydown', onKeydown)
  document.removeEventListener('click', onDocumentClick)
  document.body.style.overflow = ''
})
</script>

<template>
  <header class="navbar-wrapper">
    <!-- Desktop Full Navbar (Auto-Hides on Scroll > 90px) -->
    <nav
      ref="fullNavRef"
      class="nav-full"
      :class="{ 'is-scrolled': isScrolled }"
      aria-label="Navigasi utama"
    >
      <div class="mx-auto flex w-full max-w-6xl items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
        <!-- Brand -->
        <NuxtLink to="/" class="flex min-w-0 shrink-0 items-center gap-3">
          <img
            src="/images/digitek.webp"
            alt="Logo PT. Digital Teknologi Perkasa"
            class="h-8 w-8 shrink-0 object-contain"
          />
          <div class="flex flex-col leading-tight">
            <span class="font-display text-sm font-semibold text-navy-800 sm:text-base">
              CSR Digitek Perkasa
            </span>
            <span class="text-[11px] font-medium text-cyan-ink">
              PT. Digital Teknologi Perkasa
            </span>
          </div>
        </NuxtLink>

        <!-- Desktop Links -->
        <div class="flex items-center gap-6">
          <NuxtLink
            v-for="link in navLinks"
            :key="link.to"
            :to="link.to"
            class="relative py-1 text-sm font-medium whitespace-nowrap transition-colors"
            :class="
              isActive(link.to)
                ? 'font-semibold text-navy-800'
                : 'text-ink-muted hover:text-navy-800'
            "
          >
            <span>{{ link.label }}</span>
            <span
              v-if="isActive(link.to)"
              class="absolute inset-x-0 -bottom-1 h-0.5 rounded-full bg-cyan-ink"
            />
          </NuxtLink>
        </div>

        <!-- Desktop Right Actions -->
        <div class="flex shrink-0 items-center gap-4">
          <template v-if="!authStore.isAuthenticated">
            <NuxtLink
              to="/masuk"
              class="text-sm font-medium text-ink-muted hover:text-navy-800"
            >
              Masuk
            </NuxtLink>
            <NuxtLink
              to="/pengajuan"
              class="inline-flex items-center rounded-lg bg-navy-800 px-4 py-2 text-sm font-medium text-white hover:bg-navy-900"
            >
              Ajukan bantuan
            </NuxtLink>
          </template>

          <template v-else>
            <div ref="accountMenuRef" class="relative">
              <button
                type="button"
                class="inline-flex h-9 w-9 items-center justify-center rounded-full border border-navy-800/15 bg-navy-800 text-xs font-semibold text-white transition-colors hover:bg-navy-900"
                :aria-expanded="isAccountMenuOpen"
                aria-haspopup="menu"
                :aria-label="`Menu akun ${authStore.user?.fullName || ''}`"
                @click="isAccountMenuOpen = !isAccountMenuOpen"
              >
                {{ userInitials }}
              </button>

              <div
                v-if="isAccountMenuOpen"
                role="menu"
                aria-label="Menu akun"
                class="absolute right-0 mt-2 w-60 rounded-xl border border-border bg-surface p-1.5 shadow-lg"
              >
                <div class="border-b border-border px-3 py-2.5">
                  <p class="truncate text-sm font-semibold text-navy-800">
                    {{ authStore.user?.fullName }}
                  </p>
                  <p class="truncate text-xs text-ink-subtle">
                    {{ authStore.user?.email }}
                  </p>
                </div>

                <div class="py-1">
                  <NuxtLink
                    v-if="authStore.isApplicant"
                    to="/pengajuan"
                    role="menuitem"
                    class="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-ink hover:bg-subtle"
                    @click="isAccountMenuOpen = false"
                  >
                    <FileText class="h-4 w-4 text-cyan-ink" />
                    <span>Pengajuan saya</span>
                  </NuxtLink>

                  <NuxtLink
                    v-if="authStore.isAdmin"
                    to="/admin"
                    role="menuitem"
                    class="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-ink hover:bg-subtle"
                    @click="isAccountMenuOpen = false"
                  >
                    <LayoutDashboard class="h-4 w-4 text-cyan-ink" />
                    <span>Panel admin</span>
                  </NuxtLink>
                </div>

                <div class="border-t border-border pt-1">
                  <button
                    type="button"
                    role="menuitem"
                    class="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-danger hover:bg-danger-soft"
                    @click="handleLogout"
                  >
                    <LogOut class="h-4 w-4 shrink-0" />
                    <span>Keluar</span>
                  </button>
                </div>
              </div>
            </div>
          </template>
        </div>
      </div>
    </nav>

    <!-- Mobile Top Brand Pill (< 1024px) -->
    <div class="nav-mobile-logo lg:hidden">
      <NuxtLink to="/" class="nav-mobile-logo__link" aria-label="Beranda CSR Digitek Perkasa">
        <img
          src="/images/digitek.webp"
          alt="Logo PT. Digital Teknologi Perkasa"
          class="h-5 w-5 shrink-0 object-contain"
        />
        <span class="font-display text-sm font-semibold text-navy-800">
          CSR Digitek
        </span>
      </NuxtLink>
    </div>

    <!-- Compact Floating Hamburger Pill (Visible on Desktop Scroll & Mobile) -->
    <div
      ref="compactBtnRef"
      class="nav-compact"
      :class="{ 'is-visible': isScrolled || isMobile }"
    >
      <button
        type="button"
        class="nav-compact__btn"
        :class="{ 'is-open': isDrawerOpen }"
        :aria-expanded="isDrawerOpen"
        aria-controls="nav-drawer"
        aria-label="Buka menu navigasi"
        @click="toggleDrawer"
      >
        <div class="nav-compact__icon" aria-hidden="true">
          <span class="nav-compact__line line-1" />
          <span class="nav-compact__line line-2" />
          <span class="nav-compact__line line-3" />
        </div>
        <span class="text-xs font-semibold text-navy-800">
          {{ isDrawerOpen ? 'Tutup' : 'Menu' }}
        </span>
      </button>
    </div>

    <!-- Accessible Slide-Over Drawer -->
    <Teleport to="body">
      <div
        v-if="isDrawerMounted"
        id="nav-drawer"
        ref="drawerOverlayRef"
        class="nav-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Menu navigasi"
      >
        <div class="nav-drawer__backdrop" @click="closeDrawer" />

        <div ref="drawerPanelRef" class="nav-drawer__panel" data-lenis-prevent>
          <!-- Drawer Header -->
          <div class="flex items-center justify-between border-b border-border pb-5">
            <NuxtLink to="/" class="flex items-center gap-3" @click="closeDrawer">
              <img
                src="/images/digitek.webp"
                alt="Logo PT. Digital Teknologi Perkasa"
                class="h-8 w-8 shrink-0 object-contain"
              />
              <div>
                <p class="font-display text-sm font-semibold text-navy-800 leading-tight">
                  CSR Digitek Perkasa
                </p>
                <p class="text-xs text-cyan-ink">
                  PT. Digital Teknologi Perkasa
                </p>
              </div>
            </NuxtLink>

            <button
              type="button"
              class="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-canvas text-navy-800 hover:bg-subtle"
              aria-label="Tutup menu"
              @click="closeDrawer"
            >
              <X class="h-4 w-4" />
            </button>
          </div>

          <!-- Drawer Links -->
          <nav class="flex flex-1 flex-col gap-1 py-6" aria-label="Navigasi drawer">
            <NuxtLink
              v-for="link in drawerLinks"
              :key="link.to + '-drawer'"
              :to="link.to"
              class="nav-drawer__link flex items-center justify-between rounded-lg px-3.5 py-2.5 text-base font-medium transition-colors"
              :class="
                isActive(link.to)
                  ? 'bg-brand-soft font-semibold text-navy-800'
                  : 'text-ink-muted hover:bg-subtle hover:text-navy-800'
              "
              @click="closeDrawer"
            >
              <span>{{ link.label }}</span>
              <span
                v-if="isActive(link.to)"
                class="h-1.5 w-1.5 rounded-full bg-cyan-ink"
              />
            </NuxtLink>
          </nav>

          <!-- Drawer Auth & Contact Footer -->
          <div class="space-y-5 border-t border-border pt-5">
            <template v-if="!authStore.isAuthenticated">
              <div class="flex flex-col gap-2.5">
                <NuxtLink
                  to="/pengajuan"
                  class="inline-flex w-full items-center justify-center rounded-lg bg-navy-800 px-4 py-2.5 text-sm font-medium text-white hover:bg-navy-900"
                  @click="closeDrawer"
                >
                  Ajukan bantuan
                </NuxtLink>
                <NuxtLink
                  to="/masuk"
                  class="inline-flex w-full items-center justify-center rounded-lg border border-border bg-surface px-4 py-2.5 text-sm font-medium text-navy-800 hover:bg-subtle"
                  @click="closeDrawer"
                >
                  Masuk ke akun
                </NuxtLink>
              </div>
            </template>

            <template v-else>
              <div class="flex items-center justify-between gap-3 rounded-lg border border-border bg-canvas px-3.5 py-2.5">
                <div class="min-w-0">
                  <p class="truncate text-sm font-medium text-navy-800">
                    {{ authStore.user?.fullName }}
                  </p>
                  <p class="truncate text-xs text-ink-subtle">
                    {{ authStore.user?.email }}
                  </p>
                </div>
                <button
                  type="button"
                  class="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-danger hover:bg-danger-soft"
                  @click="handleLogout"
                >
                  <LogOut class="h-3.5 w-3.5" />
                  <span>Keluar</span>
                </button>
              </div>
            </template>

            <div class="space-y-2.5 text-xs text-ink-muted">
              <p class="flex items-start gap-2.5">
                <Mail class="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-ink" />
                <a
                  href="mailto:digitalteknologiperkasa.lampung@gmail.com"
                  class="break-all hover:text-navy-800"
                >
                  digitalteknologiperkasa.lampung@gmail.com
                </a>
              </p>
              <p class="flex items-start gap-2.5">
                <Phone class="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-ink" />
                <a
                  href="https://wa.me/6285839845284"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="hover:text-navy-800"
                >
                  +62 858-3984-5284
                </a>
              </p>
              <p class="flex items-start gap-2.5">
                <MapPin class="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-ink" />
                <span>Perum Graha Madu Pesona Blok C No.31, Bandar Lampung</span>
              </p>
              <p class="pt-1">
                <a
                  href="https://digitekperkasa.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="inline-flex items-center gap-1 font-medium text-cyan-ink hover:underline"
                >
                  <span>Situs resmi digitekperkasa.com</span>
                  <ExternalLink class="h-3 w-3" />
                </a>
              </p>
            </div>
          </div>
        </div>
      </div>
    </Teleport>
  </header>
</template>

<style scoped>
.navbar-wrapper {
  position: relative;
  z-index: 40;
}

.nav-full {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 72px;
  display: flex;
  align-items: center;
  background: rgba(255, 255, 255, 0.88);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border-bottom: 1px solid rgba(11, 42, 91, 0.08);
  z-index: 40;
}

.nav-full.is-scrolled {
  box-shadow: 0 4px 20px rgba(11, 42, 91, 0.05);
}

@media (max-width: 1023px) {
  .nav-full {
    display: none;
  }
}

.nav-mobile-logo {
  position: fixed;
  top: 1rem;
  left: 1rem;
  z-index: 45;
}

.nav-mobile-logo__link {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.45rem 0.85rem;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.92);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid rgba(11, 42, 91, 0.12);
  box-shadow: 0 4px 16px rgba(11, 42, 91, 0.08);
}

.nav-compact {
  position: fixed;
  top: 1rem;
  right: 1rem;
  z-index: 45;
  opacity: 0;
  pointer-events: none;
}

@media (min-width: 640px) {
  .nav-compact {
    right: 1.5rem;
  }
}

.nav-compact.is-visible {
  opacity: 1;
  pointer-events: auto;
}

.nav-compact__btn {
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.55rem 1rem;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.92);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid rgba(11, 42, 91, 0.14);
  box-shadow: 0 4px 18px rgba(11, 42, 91, 0.1);
  cursor: pointer;
}

.nav-compact__btn:hover {
  background: #ffffff;
  border-color: rgba(8, 145, 178, 0.4);
}

.nav-compact__icon {
  width: 16px;
  height: 12px;
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}

.nav-compact__line {
  display: block;
  width: 100%;
  height: 2px;
  background: #0b2a5b;
  border-radius: 999px;
  transition: transform 0.25s ease, opacity 0.25s ease;
}

.nav-compact__btn.is-open .line-1 {
  transform: translateY(5px) rotate(45deg);
}

.nav-compact__btn.is-open .line-2 {
  opacity: 0;
  transform: scaleX(0);
}

.nav-compact__btn.is-open .line-3 {
  transform: translateY(-5px) rotate(-45deg);
}

.nav-drawer {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  justify-content: flex-end;
}

.nav-drawer__backdrop {
  position: absolute;
  inset: 0;
  background: rgba(7, 13, 31, 0.45);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
}

.nav-drawer__panel {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 400px;
  height: 100%;
  background: #ffffff;
  border-left: 1px solid var(--color-border);
  box-shadow: -8px 0 32px rgba(7, 13, 31, 0.16);
  display: flex;
  flex-direction: column;
  padding: 1.5rem 1.75rem;
  overflow-y: auto;
}
</style>

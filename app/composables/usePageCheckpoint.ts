import { onBeforeUnmount, onMounted } from 'vue'

const CHECKPOINT_PREFIX = 'csr_cp_v1:'
const SCROLL_PREFIX = 'csr_cp_v1:scroll:'
const USER_SCOPED_PREFIX = 'csr_cp_v1:user:'
const DEFAULT_TTL_MS = 30 * 60 * 1000 // 30 minutes

interface StoredCheckpoint<T> {
  savedAt: number
  ttlMs: number
  data: T
}

function getSafeStorage(storage?: Storage): Storage | null {
  if (storage) return storage
  if (typeof window === 'undefined') return null
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

export function normalizeCheckpointPath(path: string): string {
  const clean = (path || '/').split('?')[0]!.split('#')[0] || '/'
  if (clean.length > 1 && clean.endsWith('/')) {
    return clean.slice(0, -1)
  }
  return clean
}

export function isBrowserReloadNavigation(): boolean {
  if (typeof window === 'undefined' || typeof performance === 'undefined') return false
  try {
    const entries = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
    if (entries && entries.length > 0 && entries[0]?.type) {
      return entries[0].type === 'reload'
    }
    const legacyNav = (performance as unknown as { navigation?: { type?: number } }).navigation
    return legacyNav?.type === 1
  } catch {
    return false
  }
}

export function savePageCheckpoint<T>(
  key: string,
  data: T,
  options?: { userScoped?: boolean; ttlMs?: number; storage?: Storage },
): void {
  const store = getSafeStorage(options?.storage)
  if (!store) return
  const prefix = options?.userScoped ? USER_SCOPED_PREFIX : CHECKPOINT_PREFIX
  const fullKey = `${prefix}${key}`
  const payload: StoredCheckpoint<T> = {
    savedAt: Date.now(),
    ttlMs: options?.ttlMs ?? DEFAULT_TTL_MS,
    data,
  }
  try {
    store.setItem(fullKey, JSON.stringify(payload))
  } catch {
    // Ignore storage quota or private-mode errors safely
  }
}

export function loadPageCheckpoint<T>(
  key: string,
  options?: { userScoped?: boolean; storage?: Storage; now?: number },
): T | null {
  const store = getSafeStorage(options?.storage)
  if (!store) return null
  const prefix = options?.userScoped ? USER_SCOPED_PREFIX : CHECKPOINT_PREFIX
  const fullKey = `${prefix}${key}`
  try {
    const raw = store.getItem(fullKey)
    if (!raw) return null
    const parsed = JSON.parse(raw) as StoredCheckpoint<T>
    if (!parsed || typeof parsed.savedAt !== 'number') {
      store.removeItem(fullKey)
      return null
    }
    const now = options?.now ?? Date.now()
    const ttl = typeof parsed.ttlMs === 'number' ? parsed.ttlMs : DEFAULT_TTL_MS
    if (now - parsed.savedAt > ttl) {
      store.removeItem(fullKey)
      return null
    }
    return parsed.data
  } catch {
    try {
      store.removeItem(fullKey)
    } catch {
      // ignore
    }
    return null
  }
}

export function clearPageCheckpoint(
  key: string,
  options?: { userScoped?: boolean; storage?: Storage },
): void {
  const store = getSafeStorage(options?.storage)
  if (!store) return
  const prefix = options?.userScoped ? USER_SCOPED_PREFIX : CHECKPOINT_PREFIX
  try {
    store.removeItem(`${prefix}${key}`)
  } catch {
    // ignore
  }
}

export function saveScrollCheckpoint(
  path: string,
  y: number,
  options?: { storage?: Storage },
): void {
  const store = getSafeStorage(options?.storage)
  if (!store || !Number.isFinite(y)) return
  const normalized = normalizeCheckpointPath(path)
  const payload: StoredCheckpoint<number> = {
    savedAt: Date.now(),
    ttlMs: DEFAULT_TTL_MS,
    data: Math.max(0, Math.round(y)),
  }
  try {
    store.setItem(`${SCROLL_PREFIX}${normalized}`, JSON.stringify(payload))
  } catch {
    // ignore
  }
}

export function loadScrollCheckpoint(
  path: string,
  options?: { storage?: Storage; now?: number },
): number | null {
  const store = getSafeStorage(options?.storage)
  if (!store) return null
  const normalized = normalizeCheckpointPath(path)
  const fullKey = `${SCROLL_PREFIX}${normalized}`
  try {
    const raw = store.getItem(fullKey)
    if (!raw) return null
    const parsed = JSON.parse(raw) as StoredCheckpoint<number>
    if (!parsed || typeof parsed.data !== 'number' || !Number.isFinite(parsed.data)) {
      store.removeItem(fullKey)
      return null
    }
    const now = options?.now ?? Date.now()
    const ttl = typeof parsed.ttlMs === 'number' ? parsed.ttlMs : DEFAULT_TTL_MS
    if (now - parsed.savedAt > ttl) {
      store.removeItem(fullKey)
      return null
    }
    return Math.max(0, parsed.data)
  } catch {
    return null
  }
}

export function clearUserScopedCheckpoints(storage?: Storage): void {
  const store = getSafeStorage(storage)
  if (!store) return
  try {
    const toRemove: string[] = []
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i)
      if (!k) continue
      if (
        k.startsWith(USER_SCOPED_PREFIX) ||
        k.startsWith(`${SCROLL_PREFIX}/admin`) ||
        k.startsWith(`${SCROLL_PREFIX}/pengajuan`)
      ) {
        toRemove.push(k)
      }
    }
    for (const k of toRemove) {
      store.removeItem(k)
    }
  } catch {
    // ignore
  }
}

export function clearAllPageCheckpoints(storage?: Storage): void {
  const store = getSafeStorage(storage)
  if (!store) return
  try {
    const toRemove: string[] = []
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i)
      if (k && k.startsWith(CHECKPOINT_PREFIX)) {
        toRemove.push(k)
      }
    }
    for (const k of toRemove) {
      store.removeItem(k)
    }
  } catch {
    // ignore
  }
}

/**
 * Tracks scroll position for a route and restores it smoothly after a browser reload
 * (compatible with both Lenis smooth-scroll and native scrolling).
 */
export function useScrollCheckpoint(getPath: () => string) {
  let throttleTimer: ReturnType<typeof setTimeout> | null = null
  let restoring = false

  function recordCurrentScroll() {
    if (typeof window === 'undefined' || restoring) return
    saveScrollCheckpoint(getPath(), window.scrollY)
  }

  function onScroll() {
    if (restoring || throttleTimer) return
    throttleTimer = setTimeout(() => {
      throttleTimer = null
      recordCurrentScroll()
    }, 150)
  }

  function restoreScrollCheckpoint(targetY?: number | null) {
    if (typeof window === 'undefined') return
    if (window.location.hash) return
    const savedY = targetY !== undefined ? targetY : loadScrollCheckpoint(getPath())
    if (savedY === null || savedY <= 0) return

    restoring = true
    const applyScroll = () => {
      const nuxtApp = useNuxtApp()
      const lenisInstance = (
        nuxtApp as unknown as {
          $lenis?: { scrollTo: (pos: number, opts?: { immediate?: boolean }) => void } | null
        }
      ).$lenis
      if (lenisInstance) {
        lenisInstance.scrollTo(savedY, { immediate: true })
      } else {
        window.scrollTo({ top: savedY, behavior: 'auto' })
      }
    }

    // Apply across animation frames so async hydrated content reaches full height
    requestAnimationFrame(() => {
      applyScroll()
      setTimeout(() => {
        applyScroll()
        setTimeout(() => {
          applyScroll()
          restoring = false
        }, 180)
      }, 80)
    })
  }

  onMounted(() => {
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('pagehide', recordCurrentScroll)
    window.addEventListener('beforeunload', recordCurrentScroll)
  })

  onBeforeUnmount(() => {
    if (throttleTimer) {
      clearTimeout(throttleTimer)
      throttleTimer = null
    }
    recordCurrentScroll()
    window.removeEventListener('scroll', onScroll)
    window.removeEventListener('pagehide', recordCurrentScroll)
    window.removeEventListener('beforeunload', recordCurrentScroll)
  })

  return {
    recordCurrentScroll,
    restoreScrollCheckpoint,
  }
}

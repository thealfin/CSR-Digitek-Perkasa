import Lenis from 'lenis'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import {
  isBrowserReloadNavigation,
  loadScrollCheckpoint,
  normalizeCheckpointPath,
} from '~/composables/usePageCheckpoint'

export default defineNuxtPlugin((nuxtApp) => {
  if (import.meta.server) return

  const initialReload = isBrowserReloadNavigation()
  const initialPath = typeof window !== 'undefined' ? normalizeCheckpointPath(window.location.pathname) : '/'
  let initialCheckpointHandled = false

  function getPendingReloadScrollY(path: string): number | null {
    if (!initialReload || initialCheckpointHandled) return null
    if (normalizeCheckpointPath(path) !== initialPath) return null
    const saved = loadScrollCheckpoint(path)
    return saved !== null && saved > 0 ? saved : null
  }

  if (typeof window !== 'undefined') {
    if ('scrollRestoration' in history) {
      history.scrollRestoration = 'manual'
    }
    const pendingY = getPendingReloadScrollY(window.location.pathname)
    if (!window.location.hash && pendingY === null) {
      window.scrollTo(0, 0)
    }
  }

  gsap.registerPlugin(ScrollTrigger)

  let lenis: Lenis | null = null
  let tickerCb: ((time: number) => void) | null = null
  const router = useRouter()

  function isNativeScrollRoute(path: string) {
    return path.startsWith('/admin')
  }

  function createLenisInstance() {
    if (lenis || typeof window === 'undefined') return

    lenis = new Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      orientation: 'vertical',
      gestureOrientation: 'vertical',
      smoothWheel: true,
      wheelMultiplier: 0.95,
      touchMultiplier: 1.4,
      prevent: (node) => {
        if (!node || typeof (node as HTMLElement).closest !== 'function') return false
        return (
          isNativeScrollRoute(window.location.pathname) ||
          (node as HTMLElement).closest('[data-lenis-prevent]') !== null
        )
      },
    })

    const pendingY = getPendingReloadScrollY(window.location.pathname)
    if (!window.location.hash && pendingY === null) {
      lenis.scrollTo(0, { immediate: true })
    } else if (pendingY !== null) {
      lenis.scrollTo(pendingY, { immediate: true })
    }

    lenis.on('scroll', ScrollTrigger.update)

    tickerCb = (time: number) => {
      if (lenis) lenis.raf(time * 1000)
    }
    gsap.ticker.add(tickerCb)
    gsap.ticker.lagSmoothing(0)
  }

  function destroyLenisInstance() {
    if (tickerCb) {
      gsap.ticker.remove(tickerCb)
      tickerCb = null
    }
    if (lenis) {
      lenis.destroy()
      lenis = null
    }
    if (typeof document !== 'undefined') {
      document.documentElement.classList.remove(
        'lenis',
        'lenis-smooth',
        'lenis-stopped',
        'lenis-scrolling',
      )
      document.body.classList.remove(
        'lenis',
        'lenis-smooth',
        'lenis-stopped',
        'lenis-scrolling',
      )
    }
  }

  watch(
    () => router.currentRoute.value?.path,
    (path) => {
      if (!path) return
      if (isNativeScrollRoute(path)) {
        destroyLenisInstance()
      } else {
        createLenisInstance()
      }
    },
    { immediate: true },
  )

  document.addEventListener('click', (e: MouseEvent) => {
    if (!lenis) return
    const anchor = (e.target as HTMLElement)?.closest('a[href*="#"]') as HTMLAnchorElement | null
    if (!anchor || !anchor.hash || anchor.hash === '#') return

    const targetUrl = new URL(anchor.href, window.location.origin)
    if (targetUrl.origin !== window.location.origin || targetUrl.pathname !== window.location.pathname) {
      return
    }

    const targetEl = document.querySelector(anchor.hash)
    if (targetEl) {
      e.preventDefault()
      lenis.scrollTo(anchor.hash, { offset: -72, duration: 1.1 })
    }
  })

  nuxtApp.hook('page:finish', () => {
    const currentPath = router.currentRoute.value?.path || ''
    const pendingY = getPendingReloadScrollY(currentPath)
    if (pendingY !== null) {
      initialCheckpointHandled = true
      if (isNativeScrollRoute(currentPath)) {
        window.scrollTo({ top: pendingY, behavior: 'auto' })
      } else if (lenis) {
        lenis.scrollTo(pendingY, { immediate: true })
      } else {
        window.scrollTo({ top: pendingY, behavior: 'auto' })
      }
      return
    }

    initialCheckpointHandled = true
    if (isNativeScrollRoute(currentPath)) return

    if (window.location.hash) {
      setTimeout(() => {
        if (lenis) lenis.scrollTo(window.location.hash, { offset: -72, duration: 1.1 })
      }, 120)
    } else {
      window.scrollTo(0, 0)
      if (lenis) lenis.scrollTo(0, { immediate: true })
    }
  })

  return {
    provide: {
      get lenis() {
        return lenis
      },
      smoothScrollTo: (target: string | number | HTMLElement, options = {}) => {
        if (lenis) {
          lenis.scrollTo(target, { offset: -72, duration: 1.1, ...options })
        } else if (typeof window !== 'undefined') {
          if (typeof target === 'number') {
            window.scrollTo({ top: target, behavior: 'smooth' })
          } else if (typeof target === 'string') {
            const el = document.querySelector(target)
            el?.scrollIntoView({ behavior: 'smooth' })
          } else if (target instanceof HTMLElement) {
            target.scrollIntoView({ behavior: 'smooth' })
          }
        }
      },
    },
  }
})

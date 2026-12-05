import { computed, onMounted, ref, shallowRef } from 'vue'

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[]
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
  prompt(): Promise<void>
}

const DISMISS_STORAGE_KEY = 'digitek_csr_pwa_install_dismissed'

// Kept at module scope on client so non-serializable prompt events survive route navigation
const deferredPrompt = shallowRef<BeforeInstallPromptEvent | null>(null)
const isInstalled = ref(false)
const isIos = ref(false)
const isDismissed = ref(false)
const installing = ref(false)
let listenersAttached = false

function detectStandalone(): boolean {
  if (!import.meta.client) return false
  const nav = navigator as Navigator & { standalone?: boolean }
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    nav.standalone === true
  )
}

function attachGlobalListeners() {
  if (!import.meta.client || listenersAttached) return
  listenersAttached = true

  isInstalled.value = detectStandalone()
  isIos.value = /iphone|ipad|ipod/i.test(navigator.userAgent) && !isInstalled.value

  try {
    isDismissed.value = window.sessionStorage.getItem(DISMISS_STORAGE_KEY) === '1'
  } catch {
    isDismissed.value = false
  }

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    deferredPrompt.value = event as BeforeInstallPromptEvent
  })

  window.addEventListener('appinstalled', () => {
    deferredPrompt.value = null
    isInstalled.value = true
  })
}

export function usePwaInstall() {
  onMounted(() => {
    attachGlobalListeners()
  })

  const canInstall = computed(() => Boolean(deferredPrompt.value) && !isInstalled.value)

  async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
    if (!deferredPrompt.value) return 'unavailable'
    installing.value = true
    try {
      const promptEvent = deferredPrompt.value
      await promptEvent.prompt()
      const choice = await promptEvent.userChoice
      if (choice.outcome === 'accepted') {
        deferredPrompt.value = null
        isInstalled.value = true
      }
      return choice.outcome
    } finally {
      installing.value = false
    }
  }

  function dismissPrompt() {
    isDismissed.value = true
    if (import.meta.client) {
      try {
        window.sessionStorage.setItem(DISMISS_STORAGE_KEY, '1')
      } catch {
        // ignore storage quota or private mode restrictions
      }
    }
  }

  return {
    canInstall,
    isInstalled,
    isIos,
    isDismissed,
    installing,
    promptInstall,
    dismissPrompt,
  }
}

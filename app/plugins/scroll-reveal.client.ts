const REVEAL_SELECTOR = '.reveal, .reveal-top, .reveal-left, .reveal-right'

export default defineNuxtPlugin((nuxtApp) => {
  if (import.meta.server) return

  let io: IntersectionObserver | null = null
  let mo: MutationObserver | null = null

  function revealImmediatelyIfVisible(el: Element) {
    const rect = el.getBoundingClientRect()
    // Mark elements already in or above the viewport (keeps reload scroll checkpoints visible)
    if (rect.top <= window.innerHeight * 0.96) {
      el.classList.add('visible')
      return true
    }
    return false
  }

  function observeElements() {
    if (typeof window === 'undefined') return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const targets = document.querySelectorAll(REVEAL_SELECTOR)

    if (reduced || typeof IntersectionObserver === 'undefined') {
      targets.forEach((el) => el.classList.add('visible'))
      return
    }

    if (!io) {
      io = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              entry.target.classList.add('visible')
              io?.unobserve(entry.target)
            }
          }
        },
        { threshold: 0.08, rootMargin: '0px 0px -32px 0px' },
      )
    }

    targets.forEach((el) => {
      if (el.classList.contains('visible')) return
      if (!revealImmediatelyIfVisible(el)) {
        io!.observe(el)
      }
    })
  }

  function scheduleScan() {
    requestAnimationFrame(() => {
      observeElements()
    })
  }

  nuxtApp.hook('app:mounted', () => {
    scheduleScan()
    if (typeof MutationObserver !== 'undefined') {
      mo = new MutationObserver(() => scheduleScan())
      mo.observe(document.body, { childList: true, subtree: true })
    }
  })

  nuxtApp.hook('page:finish', () => {
    scheduleScan()
    setTimeout(observeElements, 160)
  })
})

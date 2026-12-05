export default defineNuxtPlugin(() => {
  if (!import.meta.client) return
  if (!('serviceWorker' in navigator)) return

  // Register on load so initial SSR hydration stays snappy
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .catch(() => {
        // Ignore registration errors in restricted or private browsing modes
      })
  })
})

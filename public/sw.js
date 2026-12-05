// Service Worker — Portal Pengajuan CSR PT. Digital Teknologi Perkasa
// Security invariant (UU PDP):
// NEVER cache /api/*, /media/*, /admin*, /masuk, /daftar, or any private/authenticated payloads.

const CACHE_NAME = 'digitek-csr-shell-v1'
const PRECACHE_ASSETS = [
  '/manifest.webmanifest',
  '/images/digitek-logo.svg',
  '/icons/pwa-192.png',
  '/icons/pwa-512.png',
]

const NETWORK_ONLY_PREFIXES = ['/api/', '/media/', '/admin', '/masuk', '/daftar']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  )
})

function isNetworkOnlyPath(pathname) {
  return NETWORK_ONLY_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix),
  )
}

self.addEventListener('fetch', (event) => {
  const { request } = event

  // Only handle same-origin GET requests
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // Strict NetworkOnly for API, private media slugs, admin dashboard, and auth routes
  if (isNetworkOnlyPath(url.pathname)) {
    return
  }

  // Immutable Nuxt build bundles: CacheFirst
  if (url.pathname.startsWith('/_nuxt/')) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response && response.ok && response.type === 'basic') {
              const copy = response.clone()
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {})
            }
            return response
          }),
      ),
    )
    return
  }

  // Public static images, icons, and manifest: StaleWhileRevalidate
  if (
    url.pathname.startsWith('/images/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname === '/manifest.webmanifest'
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkPromise = fetch(request)
          .then((response) => {
            if (response && response.ok && response.type === 'basic') {
              const copy = response.clone()
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {})
            }
            return response
          })
          .catch(() => cached)
        return cached || networkPromise
      }),
    )
    return
  }

  // Applicant workspace navigation (/pengajuan): NetworkFirst with app-shell fallback
  if (request.mode === 'navigate' && url.pathname === '/pengajuan') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && !response.redirected && response.type === 'basic') {
            const copy = response.clone()
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {})
          }
          return response
        })
        .catch(() => caches.match(request)),
    )
  }
})

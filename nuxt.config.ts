import tailwindcss from '@tailwindcss/vite'

export default defineNuxtConfig({
  future: {
    compatibilityVersion: 4,
  },

  compatibilityDate: '2025-05-01',

  devtools: { enabled: false },

  modules: ['@pinia/nuxt'],

  pinia: {
    storesDirs: ['./stores/**'],
  },

  css: ['~/assets/css/main.css'],

  vite: {
    plugins: [tailwindcss()],
  },

  app: {
    head: {
      htmlAttrs: {
        lang: 'id',
      },
      title: 'CSR Digitek Perkasa — Portal Transparansi & Pengajuan CSR | PT. Digital Teknologi Perkasa',
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        {
          name: 'description',
          content:
            'Portal resmi transparansi penyaluran program Corporate Social Responsibility (CSR) dan pengajuan bantuan masyarakat oleh PT. Digital Teknologi Perkasa.',
        },
        { name: 'theme-color', content: '#0284C7' },
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-title', content: 'CSR Digitek' },
        { property: 'og:type', content: 'website' },
        { property: 'og:locale', content: 'id_ID' },
        { property: 'og:site_name', content: 'CSR Digitek Perkasa' },
        {
          property: 'og:title',
          content: 'CSR Digitek Perkasa — Portal Transparansi & Pengajuan CSR | PT. Digital Teknologi Perkasa',
        },
        {
          property: 'og:description',
          content:
            'Papan informasi transparansi 5 kategori program CSR (Subsidi Pengajar, Aset Sarpras, Jadwal Nasi Kotak, Hewan Qurban, Kontribusi LAZIS) dan portal pengajuan bantuan masyarakat PT. Digital Teknologi Perkasa.',
        },
        { property: 'og:url', content: 'https://digitekperkasa.com' },
        { property: 'og:image', content: 'https://digitekperkasa.com/images/digitek-logo.svg' },
        { name: 'twitter:card', content: 'summary_large_image' },
        {
          name: 'twitter:title',
          content: 'CSR Digitek Perkasa — Portal Transparansi & Pengajuan CSR',
        },
        {
          name: 'twitter:description',
          content:
            'Transparansi penyaluran dana CSR langsung dan portal pengajuan bantuan terstruktur PT. Digital Teknologi Perkasa.',
        },
      ],
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/images/digitek-logo.svg' },
        { rel: 'manifest', href: '/manifest.webmanifest' },
        { rel: 'apple-touch-icon', href: '/icons/pwa-192.png' },
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        {
          rel: 'stylesheet',
          href: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Plus+Jakarta+Sans:wght@500;600&display=swap',
        },
      ],
    },
  },

  runtimeConfig: {
    sessionSecret: process.env.NUXT_SESSION_SECRET || '',
    signedUrlSecret: process.env.NUXT_SIGNED_URL_SECRET || '',
    dbPath: process.env.NUXT_DB_PATH || 'database/csr_digitek.sqlite',
    storageDir: process.env.NUXT_STORAGE_DIR || 'storage',
    tursoDatabaseUrl: process.env.NUXT_TURSO_DATABASE_URL || '',
    tursoAuthToken: process.env.NUXT_TURSO_AUTH_TOKEN || '',
    r2Endpoint: process.env.NUXT_R2_ENDPOINT || '',
    r2AccessKeyId: process.env.NUXT_R2_ACCESS_KEY_ID || '',
    r2SecretAccessKey: process.env.NUXT_R2_SECRET_ACCESS_KEY || '',
    r2Bucket: process.env.NUXT_R2_BUCKET || '',
    public: {
      siteName: 'CSR Digitek Perkasa',
      companyName: 'PT. Digital Teknologi Perkasa',
      siteUrl: process.env.NUXT_PUBLIC_SITE_URL || 'https://csr.digitalteknologiperkasa.com',
    },
  },

  nitro: {
    rollupConfig: {
      external: ['better-sqlite3'],
    },
    externals: {
      external: ['better-sqlite3'],
    },
  },
})

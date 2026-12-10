import tailwindcss from '@tailwindcss/vite'

const defaultSiteUrl = (
  process.env.NUXT_PUBLIC_SITE_URL || 'https://csr-digitekperkasa.vercel.app'
).replace(/\/+$/, '')
const defaultOgImageUrl = `${defaultSiteUrl}/images/og-digitek-csr.png`

export default defineNuxtConfig({
  future: {
    compatibilityVersion: 4,
  },

  compatibilityDate: '2025-05-01',

  devtools: { enabled: false },

  experimental: {
    appManifest: false,
  },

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
            'Laporan resmi penyaluran 6 program CSR internal PT. Digital Teknologi Perkasa dan layanan pengajuan bantuan masyarakat bebas biaya.',
        },
        { name: 'theme-color', content: '#0D1630' },
        { name: 'mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-title', content: 'CSR Digitek' },
        { property: 'og:type', content: 'website' },
        { property: 'og:locale', content: 'id_ID' },
        { property: 'og:site_name', content: 'CSR Digitek Perkasa' },
        {
          property: 'og:title',
          content: 'CSR Digitek Perkasa — Portal Transparansi & Pengajuan CSR',
        },
        {
          property: 'og:description',
          content:
            'Laporan resmi penyaluran 6 program CSR internal PT. Digital Teknologi Perkasa dan layanan pengajuan bantuan masyarakat bebas biaya.',
        },
        { property: 'og:url', content: defaultSiteUrl },
        { property: 'og:image', content: defaultOgImageUrl },
        { property: 'og:image:secure_url', content: defaultOgImageUrl },
        { property: 'og:image:type', content: 'image/png' },
        { property: 'og:image:width', content: '1200' },
        { property: 'og:image:height', content: '630' },
        {
          property: 'og:image:alt',
          content: 'Logo PT. Digital Teknologi Perkasa — Portal CSR Digitek Perkasa',
        },
        { name: 'twitter:card', content: 'summary_large_image' },
        {
          name: 'twitter:title',
          content: 'CSR Digitek Perkasa — Portal Transparansi & Pengajuan CSR',
        },
        {
          name: 'twitter:description',
          content:
            'Laporan resmi penyaluran 6 program CSR internal PT. Digital Teknologi Perkasa dan layanan pengajuan bantuan masyarakat bebas biaya.',
        },
        { name: 'twitter:image', content: defaultOgImageUrl },
      ],
      link: [
        { rel: 'icon', type: 'image/webp', href: '/images/digitek.webp' },
        { rel: 'image_src', href: defaultOgImageUrl },
        { rel: 'manifest', href: '/manifest.webmanifest' },
        { rel: 'apple-touch-icon', href: '/images/digitek.webp' },
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        {
          rel: 'stylesheet',
          href: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800;900&display=swap',
        },
      ],
    },
  },

  runtimeConfig: {
    sessionSecret: process.env.NUXT_SESSION_SECRET || '',
    signedUrlSecret: process.env.NUXT_SIGNED_URL_SECRET || '',
    databaseUrl: process.env.DATABASE_URL || '',
    neonAuthBaseUrl: process.env.NEON_AUTH_BASE_URL || '',
    storageDir: process.env.NUXT_STORAGE_DIR || 'storage',
    r2Endpoint: process.env.NUXT_R2_ENDPOINT || '',
    r2AccessKeyId: process.env.NUXT_R2_ACCESS_KEY_ID || '',
    r2SecretAccessKey: process.env.NUXT_R2_SECRET_ACCESS_KEY || '',
    r2Bucket: process.env.NUXT_R2_BUCKET || '',
    public: {
      siteName: 'CSR Digitek Perkasa',
      companyName: 'PT. Digital Teknologi Perkasa',
      siteUrl: defaultSiteUrl,
    },
  },
})

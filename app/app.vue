<script setup lang="ts">
const runtimeConfig = useRuntimeConfig()
const route = useRoute()

const baseSiteUrl = computed(() =>
  (runtimeConfig.public.siteUrl || 'https://csr-digitekperkasa.vercel.app').replace(/\/+$/, ''),
)
const ogImageUrl = computed(() => `${baseSiteUrl.value}/images/og-digitek-csr.png`)
const canonicalUrl = computed(() => `${baseSiteUrl.value}${route.path === '/' ? '/' : route.path}`)

useSeoMeta({
  ogSiteName: 'CSR Digitek Perkasa',
  ogType: 'website',
  ogLocale: 'id_ID',
  ogUrl: canonicalUrl,
  ogImage: ogImageUrl,
  ogImageSecureUrl: ogImageUrl,
  ogImageType: 'image/png',
  ogImageWidth: 1200,
  ogImageHeight: 630,
  ogImageAlt: 'Logo PT. Digital Teknologi Perkasa — Portal CSR Digitek Perkasa',
  twitterCard: 'summary_large_image',
  twitterImage: ogImageUrl,
})

useHead({
  link: [{ rel: 'canonical', href: canonicalUrl }],
})
</script>

<template>
  <div class="min-h-screen bg-canvas text-ink antialiased">
    <NuxtRouteAnnouncer />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </div>
</template>

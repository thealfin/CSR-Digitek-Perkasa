<script setup lang="ts">
import PublicFooter from '~/components/layout/PublicFooter.vue'
import PublicNavbar from '~/components/layout/PublicNavbar.vue'
</script>

<template>
  <div class="flex min-h-screen flex-col bg-canvas text-ink">
    <PublicNavbar />
    <main class="flex-1">
      <slot />
    </main>
    <PublicFooter />
  </div>
</template>

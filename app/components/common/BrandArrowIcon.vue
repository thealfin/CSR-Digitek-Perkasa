<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    direction: 'left' | 'right'
    variant?: 'navy' | 'white' | 'cyan'
  }>(),
  {
    variant: 'navy',
  },
)

const variantFileSuffix: Record<'navy' | 'white' | 'cyan', string> = {
  navy: 'navy',
  white: 'putih',
  cyan: 'cyan-softblue',
}

const iconSrc = computed(
  () =>
    `/icons/arrow%20web%20csr/arrow-${props.direction}-${variantFileSuffix[props.variant]}.svg`,
)
</script>

<template>
  <img
    :src="iconSrc"
    alt=""
    aria-hidden="true"
    decoding="async"
    class="inline-block shrink-0 select-none object-contain"
  >
</template>

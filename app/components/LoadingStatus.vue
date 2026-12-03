<script setup lang="ts">
/**
 * A line saying what is being loaded, with a spinner: for a list or a lookup being read, so one
 * that is still on its way is never mistaken for one with no data.
 */
</script>

<template>
  <span
    role="status"
    class="flex items-center gap-1.5"
  >
    <UIcon
      name="i-lucide-loader-circle"
      class="size-4 shrink-0 motion-safe:animate-spin"
    />
    <span><slot /></span>
  </span>
</template>

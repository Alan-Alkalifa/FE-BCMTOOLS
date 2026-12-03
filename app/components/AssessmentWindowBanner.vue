<script setup lang="ts">
/** The assessment windows today (utils/assessment-windows.ts > windowBanner), on the pages
 *  where SCCAs and RAs are started. Shows nothing without a banner. */
defineProps<{ banner: ReturnType<typeof windowBanner> }>()
</script>

<template>
  <UAlert
    v-if="banner"
    :color="banner.color"
    variant="subtle"
    :icon="banner.icon"
    :title="banner.title"
    role="status"
  >
    <template #description>
      <ul class="mt-1 space-y-0.5">
        <li
          v-for="line in banner.lines"
          :key="line"
        >
          {{ line }}
        </li>
      </ul>
    </template>
  </UAlert>
</template>

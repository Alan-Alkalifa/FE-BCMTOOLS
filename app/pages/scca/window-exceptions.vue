<script setup lang="ts">
/** SCCA > Window exceptions is a tab of SCCA > BCM Control Center since 10 Dec 2026; old links
 *  (and bookmarks) land there, with their status filter. */
definePageMeta({
  // Forwards to another page: never an in-app tab (docs/tabs.md).
  tab: false,
  permission: 'scca.window.exception',
  middleware: [
    (to) => navigateTo({ path: SCCA_CONTROL_CENTER_PATH, query: { ...to.query, tab: 'exceptions' } }, { replace: true }),
  ],
})
</script>

<template>
  <div />
</template>

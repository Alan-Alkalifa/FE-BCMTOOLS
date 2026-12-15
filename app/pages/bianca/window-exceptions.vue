<script setup lang="ts">
/** BIA > Window exceptions is a tab of BIA > BCM Control Center since 14 Dec 2026; old links
 *  (and bookmarks) land there, with their query. */
definePageMeta({
  // Forwards to another page: never an in-app tab (docs/tabs.md).
  tab: false,
  permission: 'bianca.window.exception',
  middleware: [
    (to) => navigateTo({ path: BIANCA_CONTROL_CENTER_PATH, query: { ...to.query, tab: 'exceptions' } }, { replace: true }),
  ],
})
</script>

<template>
  <div />
</template>

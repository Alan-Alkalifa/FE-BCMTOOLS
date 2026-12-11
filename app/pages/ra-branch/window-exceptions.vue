<script setup lang="ts">
/** The window exceptions are a tab of the module's BCM Control Center since 11 Dec 2026; old
 *  links (and bookmarks) land there, with their filters. */
definePageMeta({
  // Forwards to another page: never an in-app tab (docs/tabs.md).
  tab: false,
  permission: 'ra_branch.window.exception',
  middleware: [
    (to) => navigateTo({ path: raControlCenterPath('branch'), query: { ...to.query, tab: 'exceptions' } }, { replace: true }),
  ],
})
</script>

<template>
  <div />
</template>

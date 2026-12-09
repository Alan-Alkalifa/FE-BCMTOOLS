<script setup lang="ts">
/**
 * New BCP is gone (7 Dec 2026): a BCP only starts from a Group's final BIA, so Manage's Waiting to
 * start is the one way to create it. Old links and bookmarks land there.
 */
definePageMeta({
  // Forwards to another page: never an in-app tab (docs/tabs.md).
  tab: false,
  permission: 'bcp.access',
  middleware: [() => navigateTo('/bcp/manage', { replace: true })],
})
</script>

<template>
  <div />
</template>

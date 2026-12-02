<script setup lang="ts">
/** Organization structure moved to Administration (/admin/organization) on 2026-12-02. */
// A literal path: definePageMeta is hoisted out of the component, like admin/buildings.
definePageMeta({ redirect: (to) => ({ path: '/admin/organization', query: to.query }) })
</script>

<template>
  <div />
</template>

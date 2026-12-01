<script setup lang="ts">
/** The credit OpenStreetMap asks for wherever its places show. */
</script>

<template>
  <p class="text-xs text-muted">
    Places from OpenStreetMap,
    <ULink
      :to="RA_OSM_COPYRIGHT"
      target="_blank"
      rel="noopener noreferrer"
      class="text-primary hover:underline"
    >
      © OpenStreetMap contributors
    </ULink>
  </p>
</template>

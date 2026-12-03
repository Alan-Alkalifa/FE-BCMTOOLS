<script setup lang="ts">
import type { RaNearbySource } from '~/composables/useRaLookups'

/**
 * The credit shown wherever nearby places show: OpenStreetMap's, and with Geoapify its "Powered
 * by Geoapify" link too (its free plan requires it, as a followed link).
 */
withDefaults(defineProps<{ source?: RaNearbySource }>(), { source: 'overpass' })
</script>

<template>
  <p class="text-xs text-muted">
    <template v-if="source === 'geoapify'">
      Places from OpenStreetMap, via Geoapify. Powered by
      <ULink
        :to="RA_GEOAPIFY_URL"
        target="_blank"
        rel="noopener"
        class="text-primary hover:underline"
      >
        Geoapify
      </ULink>
      ·
    </template>
    <template v-else>
      Places from OpenStreetMap,
    </template>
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

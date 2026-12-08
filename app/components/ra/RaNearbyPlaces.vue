<script setup lang="ts">
import type { RaNearbyPlace, RaNearbySource } from '~/composables/useRaLookups'

/**
 * The places of one kind (hospitals, police, fire brigade) near a building, nearest first:
 * "Use" puts one in the building's contacts.
 */
defineProps<{
  title: string
  places: RaNearbyPlace[]
  radiusKm: number
  source?: RaNearbySource
  /** Whether a place is already among the contacts. */
  added: (place: RaNearbyPlace) => boolean
}>()
const emit = defineEmits<{ use: [place: RaNearbyPlace] }>()
const open = defineModel<boolean>('open', { required: true })
</script>

<template>
  <UModal
    v-model:open="open"
    :title="title"
    :description="`The nearest within ${formatNumber(radiusKm, 1)} km of the building's pin. Check the details before saving.`"
  >
    <template #body>
      <p
        v-if="!places.length"
        class="text-sm text-muted"
      >
        None found within {{ formatNumber(radiusKm, 1) }} km.
      </p>
      <ul
        v-else
        class="divide-y divide-default"
      >
        <li
          v-for="place in places"
          :key="place.osm_ref"
          class="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
          :aria-label="place.name"
        >
          <div class="min-w-0 space-y-0.5 text-sm">
            <p class="font-medium text-highlighted">
              {{ place.name }}
            </p>
            <p class="text-muted">
              {{ formatNumber(place.distance_km, 1) }} km away
            </p>
            <p>{{ place.phone || 'No phone number' }}</p>
            <p class="break-words">
              {{ place.address || 'No address' }}
            </p>
            <ULink
              v-if="place.url"
              :to="place.url"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex items-center gap-1 text-primary hover:underline"
            >
              View on OpenStreetMap
              <UIcon
                name="i-lucide-external-link"
                class="size-3.5"
              />
            </ULink>
          </div>
          <UBadge
            v-if="added(place)"
            color="neutral"
            variant="subtle"
            icon="i-lucide-check"
            label="Already added"
            class="shrink-0"
          />
          <UButton
            v-else
            color="neutral"
            variant="outline"
            size="sm"
            label="Use"
            :aria-label="`Use ${place.name}`"
            class="shrink-0"
            @click="emit('use', place)"
          />
        </li>
      </ul>
    </template>
    <template #footer>
      <RaPlacesCredit :source="source" />
    </template>
  </UModal>
</template>

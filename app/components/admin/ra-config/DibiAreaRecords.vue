<script setup lang="ts">
import type { RaDibiRecordFilters } from '~/composables/useRaConfigAdmin'

/**
 * RA configuration > Past disasters, one area opened: what happened there under the table's
 * search and filters, grouped by Type of Hazard, Name of Hazard and Year, each value as stored
 * from BNPB. Read when the area is opened.
 */
const props = defineProps<{
  areaKey: string
  /** The area as stored, for the table's name. */
  area: string
  filters: RaDibiRecordFilters
  /** Changes when the areas are read again (a save or an import): the records follow. */
  version: unknown
}>()

const { data, status, error, refresh } = useAsyncData(
  `ra-config-dibi-area-${props.areaKey}`,
  () => raLiveSourcesApi.dibiArea(props.areaKey, props.filters),
  { watch: [() => JSON.stringify(props.filters), () => props.version] },
)
</script>

<template>
  <!-- As wide as the table around it and no wider (w-0 min-w-full): on a narrow screen these
       columns scroll here instead of widening the table and pushing its counts out of view. -->
  <div class="w-0 min-w-full bg-muted px-4 py-3 whitespace-normal sm:ps-12">
    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Could not load this area's records"
      :description="adminErrorText(error)"
    >
      <template #actions>
        <UButton
          color="neutral"
          variant="outline"
          label="Try again"
          @click="refresh()"
        />
      </template>
    </UAlert>

    <p
      v-else-if="!data"
      class="text-sm text-muted"
      role="status"
    >
      Loading the records…
    </p>

    <div
      v-else
      class="overflow-x-auto"
      :class="{ 'opacity-60': status === 'pending' }"
    >
      <table class="w-full text-sm">
        <caption class="sr-only">
          What happened in {{ area || 'the records without an area' }}
        </caption>
        <thead>
          <tr class="border-b border-default text-left text-xs tracking-wide text-muted uppercase">
            <th
              scope="col"
              class="py-1.5 pe-4 font-semibold"
            >
              Type of Event
            </th>
            <th
              scope="col"
              class="py-1.5 pe-4 font-semibold"
            >
              Type of Hazard
            </th>
            <th
              scope="col"
              class="py-1.5 pe-4 font-semibold"
            >
              Name of Hazard
            </th>
            <th
              scope="col"
              class="py-1.5 pe-4 text-right font-semibold"
            >
              Year
            </th>
            <th
              scope="col"
              class="py-1.5 text-right font-semibold"
            >
              Times
            </th>
          </tr>
        </thead>
        <tbody class="tabular-nums">
          <tr
            v-for="row in data.records"
            :key="`${row.hazard_type}|${row.hazard}|${row.year}`"
            class="border-b border-default last:border-b-0"
          >
            <td class="py-1.5 pe-4">
              {{ row.event_type ? RA_CRISIS_TYPES[row.event_type].label : '' }}
            </td>
            <td class="py-1.5 pe-4">
              {{ row.hazard_type }}
            </td>
            <td class="py-1.5 pe-4">
              {{ row.hazard }}
            </td>
            <td class="py-1.5 pe-4 text-right">
              {{ row.year }}
            </td>
            <td class="py-1.5 text-right">
              {{ formatNumber(row.times, 0) }}
            </td>
          </tr>
        </tbody>
      </table>
      <p
        v-if="!data.records.length"
        class="py-3 text-center text-sm text-muted"
      >
        No records of this area match the search and filters.
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { HistoricalBuilding, HistoricalModule, HistoricalTab } from '~/composables/useHistoricalData'

/**
 * Historical data: the buildings of the module, among those the user may see, near one record (Building, City, Distance),
 * nearest first, read when the dialog opens. A building links to Master building for who may
 * open it (sites.master).
 */
const props = defineProps<{ module: HistoricalModule, tab: HistoricalTab, recordId: string | number, count: number }>()
const emit = defineEmits<{ close: [] }>()
const { can } = useAuth()

const { data, status, error, refresh } = useAsyncData(
  `historical-buildings-${props.module}-${props.tab}-${props.recordId}`,
  () => historicalApi.buildings(props.tab, props.recordId, props.module),
)
const columns: TableColumn<HistoricalBuilding>[] = [
  { accessorKey: 'name', header: 'Building' },
  { accessorKey: 'city', header: 'City' },
  { accessorKey: 'distance_km', header: 'Distance', meta: { class: { th: 'text-right', td: 'text-right' } } },
]
const total = computed(() => data.value?.items.length ?? props.count)
/** BNPB's buildings are those of its regency or city, a warning's those inside its area. */
const noDistance = computed(() => props.tab === 'bnpb' ? 'Same regency or city' : 'In the area')
</script>

<template>
  <UModal
    :title="`Buildings near this ${HISTORICAL_RECORD_NOUNS[tab]}`"
    :description="`${formatNumber(total, 0)} ${total === 1 ? 'building' : 'buildings'}`"
    :ui="{ content: 'sm:max-w-2xl' }"
  >
    <template #body>
      <div class="-m-4 sm:-m-6">
        <UAlert
          v-if="error"
          class="m-4"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          title="The buildings couldn't load"
          description="Try again in a minute."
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
        <UTable
          v-else
          :data="data?.items ?? []"
          :columns="columns"
          :loading="status === 'pending'"
          :ui="{ th: 'first:ps-4 last:pe-4 whitespace-nowrap uppercase text-xs', td: 'first:ps-4 last:pe-4' }"
        >
          <template #name-cell="{ row }">
            <NuxtLink
              v-if="can('sites.master')"
              :to="masterBuildingPath(row.original.id)"
              class="text-primary hover:underline"
              @click="emit('close')"
            >
              {{ row.original.name }}
            </NuxtLink>
            <span v-else>{{ row.original.name }}</span>
          </template>
          <template #city-cell="{ row }">
            {{ row.original.city || '—' }}
          </template>
          <template #distance_km-cell="{ row }">
            <span class="tabular-nums">{{ row.original.distance_km === null ? noDistance : `${formatNumber(row.original.distance_km, 1)} km` }}</span>
          </template>
          <template #empty>
            <p class="py-6 text-center text-sm text-muted">
              No building in service is near it.
            </p>
          </template>
        </UTable>
      </div>
    </template>
  </UModal>
</template>

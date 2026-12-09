<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { RaSitesEventItem } from '~/composables/useRa'
import type { RaRatingValue } from '~/utils/ra'

/**
 * Under the past-disasters hint of a hazard (RA HO and RA Branch). The disasters and incidents
 * declared in the Sites app, and in BCM Tools' own Sites menu, that affected the building over
 * the review years, newest first, with the Historical of occurrence they suggest.
 * RA configuration > Past disasters switches the Sites source on; the card shows nothing until it
 * has been read. It reads the same past-disasters answer as the hint (one request, shared).
 *
 * The rating these events suggest fills an empty Historical of occurrence (`suggested`, only when
 * DIBI has none to offer); a rating already set is never changed.
 */
const props = defineProps<{ locationId: number, code: string, fromYear: number | null, toYear: number | null }>()
const emit = defineEmits<{ suggested: [rating: RaRatingValue] }>()

const { data } = useRaPastDisasters(() => props.locationId, () => ({ from: props.fromYear, to: props.toYear }))
const sites = computed(() => data.value?.sites ?? null)
const hazard = computed(() => sites.value?.hazards[props.code] ?? null)
const items = computed(() => hazard.value?.items ?? [])
const read = computed(() => !!(sites.value?.enabled && sites.value.read_at))
/** The source has been read, or BCM Tools' own events are among the rows. */
const shown = computed(() => read.value || items.value.some((item) => item.source === 'bcm_tools'))
const rating = computed(() => hazard.value?.rating ?? null)
/** DIBI already suggests a rating: it speaks first, this one waits for Use. */
const dibiSuggests = computed(() => !!(data.value?.synced_at && data.value.hazards[props.code]?.rating))
watch(() => (dibiSuggests.value ? null : rating.value), (value) => {
  if (value !== null && value !== undefined) emit('suggested', value)
}, { immediate: true })

const nearby = computed(() => hazard.value?.nearby ?? { disasters: 0, incidents: 0 })
const count = (value: number, one: string, many: string) => `${formatNumber(value, 0)} ${value === 1 ? one : many}`

const columns: TableColumn<RaSitesEventItem>[] = [
  { id: 'ref_no', header: 'Reference' },
  { id: 'started_at', header: 'Started' },
  { id: 'status', header: 'Status' },
  { id: 'radius_km', header: 'Radius', meta: { class: { th: 'text-right', td: 'text-right' } } },
  { id: 'distance_km', header: 'Distance', meta: { class: { th: 'text-right', td: 'text-right' } } },
  { id: 'description', header: 'Description' },
]
/** The table shows a page at a time. */
const PER_PAGE = 10
const page = ref(1)
watch(items, () => {
  page.value = 1
})
const pageItems = computed(() => items.value.slice((page.value - 1) * PER_PAGE, page.value * PER_PAGE))
const tableUi = { root: 'overflow-visible', th: 'first:ps-4 last:pe-4 whitespace-nowrap', td: 'first:ps-4 last:pe-4 align-top' }
const descriptionId = (item: RaSitesEventItem) => `sites-event-description-${props.code}-${item.source}-${item.ref_no}`
</script>

<template>
  <section
    v-if="data && sites && shown"
    class="rounded-lg border border-default"
    data-testid="sites-events"
  >
    <header class="space-y-1 border-b border-default px-4 py-3">
      <div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h4 class="text-sm font-semibold text-highlighted">
          Disasters and incidents
        </h4>
        <p class="text-xs text-muted">
          From {{ sites.from_year }} to {{ sites.to_year }}
        </p>
      </div>
      <p
        v-if="sites.failed"
        class="text-xs text-muted"
        data-testid="sites-failed"
      >
        Sites couldn't be read: {{ formatDateTime(sites.tried_at) }}.
      </p>
    </header>

    <div
      role="region"
      tabindex="0"
      aria-label="Disasters and incidents that affected this building"
      class="overflow-x-auto"
    >
      <UTable
        :data="pageItems"
        :columns="columns"
        :ui="tableUi"
      >
        <template #ref_no-cell="{ row }">
          <ULink
            v-if="row.original.url"
            :to="row.original.url"
            target="_blank"
            rel="noopener noreferrer"
            class="font-medium text-primary hover:underline"
          >
            {{ row.original.ref_no }}<span class="sr-only"> (opens the Sites app in a new tab)</span>
          </ULink>
          <ULink
            v-else-if="row.original.event_id"
            :to="crisisPath(row.original.event_id, row.original.type)"
            class="font-medium text-primary hover:underline"
          >
            {{ row.original.ref_no }}
          </ULink>
          <span
            v-else
            class="font-medium"
          >{{ row.original.ref_no }}</span>
          <span
            v-if="row.original.magnitude !== null"
            class="ms-2 text-xs text-muted"
          >M{{ formatNumber(row.original.magnitude, 1) }}</span>
        </template>
        <template #started_at-cell="{ row }">
          <span class="whitespace-nowrap">{{ formatDateTime(row.original.started_at) }}</span>
        </template>
        <template #status-cell="{ row }">
          <template v-if="row.original.status === 'closed'">
            Closed
            <span
              v-if="row.original.closed_at"
              class="block whitespace-nowrap text-xs text-muted"
            >{{ formatDate(row.original.closed_at) }}</span>
          </template>
          <template v-else>
            Open
          </template>
        </template>
        <template #radius_km-cell="{ row }">
          <span class="whitespace-nowrap">{{ formatNumber(row.original.radius_km, 1) }} km</span>
        </template>
        <template #distance_km-cell="{ row }">
          <span class="whitespace-nowrap">{{ formatNumber(row.original.distance_km, 1) }} km</span>
        </template>
        <template #description-cell="{ row }">
          <RaEventDescription
            :id="descriptionId(row.original)"
            :text="row.original.description"
          />
        </template>
        <template #empty>
          <p class="py-4 text-center text-sm text-muted">
            No disasters or incidents affected this building from {{ sites.from_year }} to {{ sites.to_year }}.
          </p>
        </template>
      </UTable>
    </div>

    <div
      v-if="items.length > PER_PAGE"
      class="flex flex-wrap items-center justify-between gap-2 border-t border-default px-4 py-2"
      data-testid="sites-events-pages"
    >
      <p class="text-xs text-muted">
        {{ (page - 1) * PER_PAGE + 1 }}–{{ Math.min(page * PER_PAGE, items.length) }} of {{ items.length }}
      </p>
      <UPagination
        v-model:page="page"
        :total="items.length"
        :items-per-page="PER_PAGE"
        size="sm"
      />
    </div>

    <p
      v-if="nearby.disasters || nearby.incidents || sites.read_at"
      class="border-t border-default px-4 py-2 text-xs text-muted"
      data-testid="sites-context"
    >
      <template v-if="nearby.disasters || nearby.incidents">
        {{ count(nearby.disasters, 'disaster', 'disasters') }} and {{ count(nearby.incidents, 'incident', 'incidents') }} declared within {{ formatNumber(sites.context_km, 0) }} km from {{ sites.from_year }} to {{ sites.to_year }}.
      </template>
      <template v-if="sites.read_at">
        <template v-if="nearby.disasters || nearby.incidents">
          ·
        </template>
        Last read {{ formatDateTime(sites.read_at) }}.
      </template>
    </p>
  </section>
</template>

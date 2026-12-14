<script setup lang="ts">
import type { RaDibiAreaDetail, RaDibiRecordFilters } from '~/composables/useRaConfigAdmin'

/**
 * RA configuration > Past disasters, one area opened: what happened there under the table's
 * search and filters, grouped by Type of Hazard, Name of Hazard, Year and Month, each value as
 * stored from BNPB. Read when the area is opened.
 *
 * The rows come newest year and month first. A column header sorts them here (the area's records
 * are few): Year or Month sorts by year, then month; any other column by itself, then the newest
 * year and month.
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

type Row = RaDibiAreaDetail['records'][number]
type Column = 'event_type' | 'hazard_type' | 'hazard' | 'year' | 'month' | 'times'
type Dir = 'asc' | 'desc'
const COLUMNS: { key: Column, label: string, end?: boolean, first: Dir }[] = [
  { key: 'event_type', label: 'Type of event', first: 'asc' },
  { key: 'hazard_type', label: 'Type of hazard', first: 'asc' },
  { key: 'hazard', label: 'Name of hazard', first: 'asc' },
  { key: 'year', label: 'Year', end: true, first: 'desc' },
  { key: 'month', label: 'Month', end: true, first: 'desc' },
  { key: 'times', label: 'Times', end: true, first: 'desc' },
]
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** Newest year first, as the server sends them, until a header is clicked. */
const sort = ref<{ key: Column, dir: Dir }>({ key: 'year', dir: 'desc' })
function sortBy(column: (typeof COLUMNS)[number]) {
  const current = sort.value
  sort.value = current.key === column.key
    ? { key: column.key, dir: current.dir === 'asc' ? 'desc' : 'asc' }
    : { key: column.key, dir: column.first }
}
function sortedBy(key: Column): Dir | null {
  return sort.value.key === key ? sort.value.dir : null
}
function ariaSort(key: Column) {
  const dir = sortedBy(key)
  return dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : undefined
}

function eventLabel(row: Row) {
  return row.event_type ? RA_CRISIS_TYPES[row.event_type].label : ''
}
function when(row: Row) {
  return row.year * 100 + (row.month ?? 0)
}
const rows = computed(() => {
  const records = (data.value?.records ?? []).map((row, index) => ({ row, index }))
  const { key, dir } = sort.value
  const sign = dir === 'asc' ? 1 : -1
  const byColumn = (a: Row, b: Row) => {
    if (key === 'year' || key === 'month') return sign * (when(a) - when(b))
    if (key === 'times') return sign * (a.times - b.times)
    const [x, y] = key === 'event_type' ? [eventLabel(a), eventLabel(b)] : [a[key], b[key]]
    return sign * x.localeCompare(y, 'en')
  }
  // Ties: the newest year and month, then the server's order (type and name of hazard).
  return records
    .sort((a, b) => byColumn(a.row, b.row) || when(b.row) - when(a.row) || a.index - b.index)
    .map(({ row }) => row)
})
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
          <tr class="border-b border-default text-left">
            <th
              v-for="column in COLUMNS"
              :key="column.key"
              scope="col"
              class="py-1 pe-4 font-normal last:pe-0"
              :class="{ 'text-right': column.end }"
              :aria-sort="ariaSort(column.key)"
            >
              <SortHeader
                :label="column.label"
                :direction="sortedBy(column.key)"
                :end="column.end"
                state-on-header
                @sort="sortBy(column)"
              />
            </th>
          </tr>
        </thead>
        <tbody class="tabular-nums">
          <tr
            v-for="row in rows"
            :key="`${row.hazard_type}|${row.hazard}|${row.year}|${row.month}`"
            class="border-b border-default last:border-b-0"
          >
            <td class="py-1.5 pe-4">
              {{ eventLabel(row) }}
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
            <td class="py-1.5 pe-4 text-right">
              {{ MONTHS[row.month - 1] ?? '' }}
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

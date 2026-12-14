<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { LocationQueryRaw } from 'vue-router'
import type { RaCrisisType } from '~/composables/useRa'
import type { RaDibiArea, RaDibiSort } from '~/composables/useRaConfigAdmin'
import DibiBuildings from '~/components/admin/ra-config/DibiBuildings.vue'

/**
 * RA configuration > Past disasters: the stored DIBI records by area, with how many times
 * something happened there and the buildings it has, searched, filtered, sorted and paged on the
 * server, and downloaded as Excel. A row opens to the area's records. Every value is shown
 * exactly as stored from BNPB, an empty one as an empty cell; an area without buildings has an
 * empty cell too. The search, filters, sort, page and open areas are in the URL.
 */
const route = useRoute()
const router = useRouter()
const toast = useToast()
const { can } = useAuth()
const buildingsDialog = useOverlay().create(DibiBuildings)
/** The area's buildings, in a dialog with a table. */
function openBuildings(area: RaDibiArea) {
  buildingsDialog.open({ areaKey: area.area_key, area: area.area, count: area.affected_buildings ?? 0 })
}
const perPage = useRowsPerPage()

/** A query parameter as it is: a stored value may start or end with a space. */
function param(name: string) {
  const value = route.query[name]
  return typeof value === 'string' && value !== '' ? value : undefined
}
const q = computed(() => param('q')?.trim() || undefined)
const eventType = computed<RaCrisisType | undefined>(() => {
  const value = param('event_type')
  return value === 'disaster' || value === 'incident' ? value : undefined
})
const hazardType = computed(() => param('hazard_type'))
const hazard = computed(() => param('hazard'))
const affected = computed<'with' | 'without' | undefined>(() => {
  const value = param('affected')
  return value === 'with' || value === 'without' ? value : undefined
})
/** `?year=2025` or `?year=2020-2025`. */
const years = computed(() => {
  const found = /^(\d{4})(?:-(\d{4}))?$/.exec(param('year') ?? '')
  if (!found) return null
  const ends = [Number(found[1]), Number(found[2] ?? found[1])]
  return { from: Math.min(...ends), to: Math.max(...ends) }
})
function yearParam(from: number, to: number) {
  return from === to ? String(from) : `${Math.min(from, to)}-${Math.max(from, to)}`
}

/** Sortable columns and the direction a first click sorts them in. */
const SORTS = { area: 'asc', times: 'desc', affected_buildings: 'desc' } as const
type SortDir = 'asc' | 'desc'
const DEFAULT_SORT: RaDibiSort = 'times'
const sortKey = computed<RaDibiSort>(() => {
  const value = param('sort')
  return value && Object.hasOwn(SORTS, value) ? value as RaDibiSort : DEFAULT_SORT
})
const sortDir = computed<SortDir>(() => {
  const value = param('dir')
  return value === 'asc' || value === 'desc' ? value : SORTS[sortKey.value]
})
function sortedBy(key: RaDibiSort): SortDir | null {
  return sortKey.value === key ? sortDir.value : null
}
function sortBy(key: RaDibiSort) {
  const dir: SortDir = sortKey.value === key ? (sortDir.value === 'asc' ? 'desc' : 'asc') : SORTS[key]
  const isDefault = key === DEFAULT_SORT && dir === SORTS[DEFAULT_SORT]
  update({ sort: isDefault ? undefined : key, dir: isDefault ? undefined : dir })
}

/** A change of search, filter or sort starts again at page 1. */
function update(changes: LocationQueryRaw) {
  router.replace({ query: { ...route.query, ...changes, page: undefined } })
}

const filters = computed(() => ({
  q: q.value,
  event_type: eventType.value,
  hazard_type: hazardType.value,
  hazard: hazard.value,
  year: years.value ? yearParam(years.value.from, years.value.to) : undefined,
  affected: affected.value,
  sort: sortKey.value,
  order: sortDir.value,
}))
const page = computed(() => Math.max(1, Math.floor(Number(route.query.page)) || 1))
const query = computed(() => ({ ...filters.value, page: page.value, page_size: perPage.value }))
/** What an open area's records follow: the search and filters, not the order of the areas. */
const recordFilters = computed(() => ({ ...filters.value, sort: undefined, order: undefined }))

/** The open areas (`?open=`, one per area), so that a reload or a shared link opens them. */
const open = computed(() => [route.query.open ?? []].flat().filter((key): key is string => typeof key === 'string' && key !== ''))
const expanded = computed({
  get: () => Object.fromEntries(open.value.map((key) => [key, true])) as Record<string, boolean>,
  set: (value: Record<string, boolean> | boolean) => setOpen(typeof value === 'boolean' ? [] : Object.keys(value).filter((key) => value[key])),
})
function setOpen(keys: string[]) {
  router.replace({ query: { ...route.query, open: keys.length ? keys : undefined } })
}
function toggle(key: string) {
  setOpen(open.value.includes(key) ? open.value.filter((item) => item !== key) : [...open.value, key])
}

// By its text: opening an area changes the address, not what the table asks for.
const { data, status, error, refresh } = useAsyncData('ra-config-dibi-records', () => raLiveSourcesApi.dibiRecords(query.value), { watch: [() => JSON.stringify(query.value)] })
const { data: options } = useAsyncData('ra-config-dibi-filters', () => raLiveSourcesApi.dibiRecordFilters())
const showSkeleton = useDelayedLoading(() => status.value === 'pending' && !data.value)

// A link to a page past the last one (fewer records than when it was shared) shows the last.
watch(data, (value) => {
  if (value && value.pages > 0 && value.page > value.pages) {
    router.replace({ query: { ...route.query, page: value.pages > 1 ? String(value.pages) : undefined } })
  }
})

const search = ref(q.value ?? '')
let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(search, (value) => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    const next = value.trim() || undefined
    if (next !== q.value) update({ q: next })
  }, 300)
})
// Back, forward, a chip or Clear filters change the URL: the box follows it.
watch(q, (value) => {
  if ((search.value.trim() || undefined) !== value) search.value = value ?? ''
})
onBeforeUnmount(() => clearTimeout(searchTimer))

const ALL = '__all'
function choices(all: string, values: string[] | undefined) {
  return [{ label: all, value: ALL }, ...(values ?? []).map((value) => ({ label: value, value }))]
}
const eventItems = computed(() => [
  { label: 'All types of event', value: ALL },
  ...(options.value?.event_types ?? []).map((type) => ({ label: RA_CRISIS_TYPES[type].label, value: type })),
])
const AFFECTED = { with: 'With affected buildings', without: 'Without' } as const
const affectedItems = [
  { label: 'All affected buildings', value: ALL },
  { label: AFFECTED.with, value: 'with' },
  { label: AFFECTED.without, value: 'without' },
]
const selects = computed(() => [
  { name: 'event_type', label: 'Type of Event', value: eventType.value, items: eventItems.value, class: 'w-48' },
  { name: 'hazard_type', label: 'Type of Hazard', value: hazardType.value, items: choices('All types of hazard', options.value?.hazard_types), class: 'w-52' },
  { name: 'hazard', label: 'Name of Hazard', value: hazard.value, items: choices('All names of hazard', options.value?.hazards), class: 'w-52' },
  { name: 'affected', label: 'Affected buildings', value: affected.value, items: affectedItems, class: 'w-56' },
])
function setFilter(name: string, value: string) {
  update({ [name]: value === ALL ? undefined : value })
}

const SAME = 0
const fromItems = computed(() => [
  { label: 'All years', value: SAME },
  ...(options.value?.years ?? []).map((year) => ({ label: String(year), value: year })),
])
const toItems = computed(() => [
  { label: 'To: same year', value: SAME },
  ...(options.value?.years ?? []).filter((year) => year > (years.value?.from ?? 0)).map((year) => ({ label: `To ${year}`, value: year })),
])
const yearFrom = computed(() => years.value?.from ?? SAME)
const yearTo = computed(() => years.value && years.value.to !== years.value.from ? years.value.to : SAME)
function setYearFrom(value: number) {
  if (value === SAME) return update({ year: undefined })
  update({ year: yearParam(value, yearTo.value === SAME ? value : Math.max(value, yearTo.value)) })
}
function setYearTo(value: number) {
  if (!years.value) return
  update({ year: yearParam(years.value.from, value === SAME ? years.value.from : value) })
}

/** The active search and filters, each removable. */
const chips = computed(() => [
  { name: 'q', label: 'Search', value: q.value },
  { name: 'event_type', label: 'Type of Event', value: eventType.value && RA_CRISIS_TYPES[eventType.value].label },
  { name: 'hazard_type', label: 'Type of Hazard', value: hazardType.value },
  { name: 'hazard', label: 'Name of Hazard', value: hazard.value },
  { name: 'year', label: 'Year', value: filters.value.year?.replace('-', '–') },
  { name: 'affected', label: 'Affected buildings', value: affected.value && AFFECTED[affected.value] },
].filter((chip) => chip.value))
function removeChip(name: string) {
  if (name === 'q') {
    clearTimeout(searchTimer)
    search.value = ''
  }
  update({ [name]: undefined })
}
function clearFilters() {
  clearTimeout(searchTimer)
  search.value = ''
  update({ q: undefined, event_type: undefined, hazard_type: undefined, hazard: undefined, year: undefined, affected: undefined })
}

const downloading = ref(false)
async function download() {
  downloading.value = true
  try {
    // The box's text as it is now, even before the table has caught up with it.
    await raLiveSourcesApi.downloadDibiRecords({ ...filters.value, q: search.value.trim() || undefined })
  } catch (failure) {
    toast.add({ title: 'Couldn\'t download the records', description: await downloadErrorText(failure), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    downloading.value = false
  }
}

const columns: TableColumn<RaDibiArea>[] = [
  { id: 'open', header: '', meta: { class: { th: 'w-10', td: 'w-10' } } },
  { accessorKey: 'area', header: 'Area' },
  { accessorKey: 'times', header: 'Times happened', meta: { class: { th: 'text-right', td: 'text-right' } } },
  { accessorKey: 'affected_buildings', header: 'Affected buildings', meta: { class: { th: 'text-right', td: 'text-right' } } },
]
const areaName = (row: RaDibiArea) => row.area || 'the records without an area'
function counted(number: number, one: string) {
  return `${formatNumber(number, 0)} ${number === 1 ? one : `${one}s`}`
}
</script>

<template>
  <UCard
    :ui="{ body: 'p-0 sm:p-0' }"
    data-testid="dibi-records"
  >
    <template #header>
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <h2 class="font-semibold text-highlighted">
          DIBI records by area
        </h2>
        <p
          v-if="data"
          class="text-sm text-muted tabular-nums"
          aria-live="polite"
          data-testid="dibi-records-total"
        >
          {{ counted(data.total_areas, 'area') }}, {{ counted(data.total_events, 'event') }}
        </p>
      </div>
    </template>

    <ListFilterBar
      :filtered="chips.length > 0"
      @clear="clearFilters"
    >
      <template #search>
        <UInput
          v-model="search"
          icon="i-lucide-search"
          placeholder="Area or hazard"
          aria-label="Search by area, name of hazard or type of hazard"
          :maxlength="200"
          class="w-full"
        />
      </template>
      <UButton
        color="neutral"
        variant="outline"
        icon="i-lucide-download"
        label="Download"
        :loading="downloading"
        :disabled="!data?.total_areas"
        @click="download"
      />
      <USelectMenu
        v-for="select in selects"
        :key="select.name"
        :model-value="select.value ?? ALL"
        value-key="value"
        :items="select.items"
        :class="select.class"
        :aria-label="select.label"
        @update:model-value="(value: string) => setFilter(select.name, value)"
      />
      <USelectMenu
        :model-value="yearFrom"
        value-key="value"
        :items="fromItems"
        class="w-32"
        aria-label="Year"
        @update:model-value="(value: number) => setYearFrom(value)"
      />
      <USelectMenu
        :model-value="yearTo"
        value-key="value"
        :items="toItems"
        :disabled="!years"
        class="w-40"
        aria-label="Up to year"
        @update:model-value="(value: number) => setYearTo(value)"
      />
    </ListFilterBar>

    <ul
      v-if="chips.length"
      class="flex flex-wrap gap-2 border-b border-default px-4 py-3"
      aria-label="Active filters"
    >
      <li
        v-for="chip in chips"
        :key="chip.name"
      >
        <UButton
          color="primary"
          variant="subtle"
          size="xs"
          trailing-icon="i-lucide-x"
          :label="`${chip.label}: ${chip.value}`"
          :aria-label="`Remove the filter ${chip.label}: ${chip.value}`"
          @click="removeChip(chip.name)"
        />
      </li>
    </ul>

    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Could not load the DIBI records"
      :description="adminErrorText(error)"
      class="m-4"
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

    <SkeletonTable
      v-else-if="showSkeleton"
      :columns="3"
      :rows="8"
      label="Loading the DIBI records"
    />

    <template v-else>
      <UTable
        v-model:expanded="expanded"
        :data="data?.items ?? []"
        :columns="columns"
        :get-row-id="(row: RaDibiArea) => row.area_key"
        :loading="status === 'pending'"
        :ui="{ th: 'first:ps-4 last:pe-4', td: 'first:ps-4 last:pe-4' }"
      >
        <template #area-header>
          <SortHeader
            label="Area"
            :direction="sortedBy('area')"
            @sort="sortBy('area')"
          />
        </template>
        <template #times-header>
          <SortHeader
            label="Times happened"
            end
            :direction="sortedBy('times')"
            @sort="sortBy('times')"
          />
        </template>
        <template #affected_buildings-header>
          <SortHeader
            label="Affected buildings"
            end
            :direction="sortedBy('affected_buildings')"
            @sort="sortBy('affected_buildings')"
          />
        </template>
        <template #open-cell="{ row }">
          <UButton
            color="neutral"
            variant="ghost"
            size="xs"
            :icon="open.includes(row.original.area_key) ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'"
            :aria-label="`What happened in ${areaName(row.original)}`"
            :aria-expanded="open.includes(row.original.area_key)"
            @click="toggle(row.original.area_key)"
          />
        </template>
        <template #times-cell="{ row }">
          <span class="tabular-nums">{{ formatNumber(row.original.times, 0) }}</span>
        </template>
        <template #affected_buildings-cell="{ row }">
          <!-- Always an element, empty without buildings: an empty slot would show the 0. -->
          <span>
            <template v-if="row.original.affected_buildings">
              <UButton
                v-if="can('sites.master')"
                color="primary"
                variant="link"
                class="p-0 tabular-nums"
                aria-haspopup="dialog"
                :label="formatNumber(row.original.affected_buildings, 0) ?? ''"
                :aria-label="`${counted(row.original.affected_buildings, 'affected building')} in ${areaName(row.original)}`"
                @click="openBuildings(row.original)"
              />
              <span
                v-else
                class="tabular-nums"
              >{{ formatNumber(row.original.affected_buildings, 0) }}</span>
            </template>
          </span>
        </template>
        <template #expanded="{ row }">
          <AdminRaConfigDibiAreaRecords
            :key="row.original.area_key"
            :area-key="row.original.area_key"
            :area="row.original.area"
            :filters="recordFilters"
            :version="data"
          />
        </template>
        <template #empty>
          <p class="py-10 text-center text-sm text-muted">
            {{ chips.length ? 'No areas match this search and these filters.' : 'No DIBI record is stored yet.' }}
          </p>
        </template>
      </UTable>

      <TablePagination
        v-if="data"
        v-model:per-page="perPage"
        page-sizes
        :total="data.total_areas"
        label="Areas"
        :to="(number) => ({ query: { ...route.query, page: number } })"
        :page="page"
      />
    </template>
  </UCard>
</template>

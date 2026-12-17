<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { LocationQueryRaw } from 'vue-router'
import type { HistoricalModule, HistoricalQuery, HistoricalTab } from '~/composables/useHistoricalData'

/**
 * RA HO › Historical data and RA Branch › Historical data: every disaster record BCM Tools
 * keeps, one source per tab (?tab=bnpb|earthquakes|weather|gdacs|fires|sites), to filter, read
 * and download. The records are the same for everyone; the buildings (filter and nearby) are the
 * module's that the user may see. The filters every tab shares stay when switching tabs; BNPB's
 * own filters apply to BNPB only. Everything is in the URL, so a view can be shared. 25 rows a
 * page, paged on the server.
 */
const props = defineProps<{ kind: RaKind }>()
const module = computed(() => (props.kind === 'branch' ? 'branch' : 'ho') as HistoricalModule)
const moduleTitle = computed(() => (props.kind === 'branch' ? 'RA Branch' : 'RA HO'))

const route = useRoute()
const router = useRouter()
const toast = useToast()

function param(name: string) {
  const value = route.query[name]
  return typeof value === 'string' && value !== '' ? value : undefined
}

const tab = computed<HistoricalTab>({
  get: () => (HISTORICAL_TABS as readonly string[]).includes(param('tab') ?? '') ? param('tab') as HistoricalTab : 'bnpb',
  // A new tab keeps the shared filters; its own order and page start again, BNPB's filters go.
  set: (value) => router.replace({
    query: {
      ...Object.fromEntries(HISTORICAL_SHARED_FILTERS.map((name) => [name, route.query[name]])),
      tab: value,
    },
  }),
})
const tabItems = HISTORICAL_TABS.map((value) => ({ label: HISTORICAL_TAB_LABELS[value], value }))

/** A change of filter or order starts again at page 1. */
function update(changes: LocationQueryRaw) {
  router.replace({ query: { ...route.query, ...changes, page: undefined } })
}

const page = computed(() => Math.max(1, Math.floor(Number(route.query.page)) || 1))
const sort = computed(() => param('sort') ?? null)
const order = computed<'asc' | 'desc'>(() => (param('order') === 'asc' ? 'asc' : 'desc'))
const filters = computed<HistoricalQuery>(() => ({
  ...Object.fromEntries(HISTORICAL_SHARED_FILTERS.map((name) => [name, param(name)])),
  ...(tab.value === 'bnpb' ? Object.fromEntries(HISTORICAL_BNPB_FILTERS.map((name) => [name, param(name)])) : {}),
  sort: sort.value ?? undefined,
  order: sort.value ? order.value : undefined,
}))
const query = computed(() => ({ ...filters.value, page: page.value, page_size: HISTORICAL_PAGE_SIZE }))

const { data, status, error, refresh } = useAsyncData(
  () => `historical-data-${module.value}`,
  () => historicalApi.page(tab.value, query.value, module.value),
  { watch: [() => `${tab.value}|${JSON.stringify(query.value)}`] },
)
const { data: options } = useAsyncData(() => `historical-data-filters-${module.value}`, () => historicalApi.filters(module.value))
const showSkeleton = useDelayedLoading(() => status.value === 'pending' && !data.value)

// A shared link to a page past the last one shows the last.
watch(data, (value) => {
  if (value && value.pages > 0 && value.page > value.pages) {
    router.replace({ query: { ...route.query, page: value.pages > 1 ? String(value.pages) : undefined } })
  }
})

function sortBy(key: string) {
  const next = sort.value === key ? (order.value === 'desc' ? 'asc' : 'desc') : 'desc'
  update({ sort: key, order: next })
}

// --- filters -------------------------------------------------------------------------------------

const search = ref(param('q') ?? '')
let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(search, (value) => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    const next = value.trim() || undefined
    if (next !== param('q')) update({ q: next })
  }, 300)
})
watch(() => param('q'), (value) => {
  if ((search.value.trim() || undefined) !== value) search.value = value ?? ''
})
onBeforeUnmount(() => clearTimeout(searchTimer))

const ALL = '__all'
function choices(all: string, values: { label: string, value: string }[]) {
  return [{ label: all, value: ALL }, ...values]
}
const plain = (values: string[] | undefined) => (values ?? []).map((value) => ({ label: value, value }))
const hazardItems = computed(() => choices('All hazards', options.value?.hazards[tab.value] ?? []))
const yearItems = computed(() => (options.value?.years ?? []).map((year) => ({ label: String(year), value: String(year) })))

type Select = { name: string, label: string, items: { label: string, value: string }[], class: string }
const shared = computed<Select[]>(() => [
  { name: 'hazard', label: 'Hazard', items: hazardItems.value, class: 'w-44' },
  { name: 'province', label: 'Province', items: choices('All provinces', plain(options.value?.provinces)), class: 'w-48' },
  { name: 'city', label: 'Regency or city', items: choices('All regencies and cities', plain(options.value?.cities)), class: 'w-56' },
  {
    name: 'building',
    label: 'Building',
    items: choices('All buildings', (options.value?.buildings ?? []).map((item) => ({ label: item.label, value: String(item.value) }))),
    class: 'w-56',
  },
  { name: 'year_from', label: 'Year from', items: choices('From any year', yearItems.value), class: 'w-36' },
  { name: 'year_to', label: 'Year to', items: choices('To any year', yearItems.value), class: 'w-36' },
])
const NEARBY = { with: 'With buildings nearby', without: 'Without buildings nearby' } as const
const own = computed<Select[]>(() => tab.value === 'bnpb'
  ? [
      { name: 'event_type', label: 'Type', items: choices('All types', [{ label: 'Disaster', value: 'disaster' }, { label: 'Incident', value: 'incident' }]), class: 'w-36' },
      { name: 'hazard_type', label: 'Hazard type', items: choices('All hazard types', plain(options.value?.hazard_types)), class: 'w-48' },
      { name: 'nearby', label: 'Buildings nearby', items: choices('With or without buildings', [{ label: NEARBY.with, value: 'with' }, { label: NEARBY.without, value: 'without' }]), class: 'w-60' },
    ]
  : [])
function setFilter(name: string, value: string) {
  update({ [name]: value === ALL ? undefined : value })
}

/** What a filter's value reads as, for the chips and the empty state. */
function shown(name: string, value: string) {
  if (name === 'building') return options.value?.buildings.find((item) => String(item.value) === value)?.label ?? 'A building'
  if (name === 'hazard') return options.value?.hazards[tab.value]?.find((item) => item.value === value)?.label ?? 'Another hazard'
  if (name === 'event_type') return value === 'incident' ? 'Incident' : 'Disaster'
  if (name === 'nearby') return NEARBY[value as keyof typeof NEARBY] ?? value
  return value
}
const LABELS: Record<string, string> = {
  q: 'Search', hazard: 'Hazard', province: 'Province', city: 'Regency or city', building: 'Building',
  year_from: 'From', year_to: 'To', event_type: 'Type', hazard_type: 'Hazard type', nearby: 'Buildings nearby',
}
const chips = computed(() => [...HISTORICAL_SHARED_FILTERS, ...(tab.value === 'bnpb' ? HISTORICAL_BNPB_FILTERS : [])]
  .map((name) => ({ name, value: param(name) }))
  .filter((chip): chip is { name: typeof chip.name, value: string } => !!chip.value)
  .map((chip) => ({ name: chip.name, label: LABELS[chip.name]!, value: shown(chip.name, chip.value) })))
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
  update(Object.fromEntries([...HISTORICAL_SHARED_FILTERS, ...HISTORICAL_BNPB_FILTERS].map((name) => [name, undefined])))
}

/** "No GDACS alerts in Jawa Barat from 2020 to 2026." */
const emptyText = computed(() => {
  const noun = HISTORICAL_TAB_NOUNS[tab.value]
  if (!chips.value.length) return `No ${noun} are kept yet.`
  const building = param('building') ? shown('building', param('building')!) : undefined
  const place = building ?? param('city') ?? param('province')
  const from = param('year_from')
  const to = param('year_to')
  const years = from && to ? (from === to ? ` in ${from}` : ` from ${from} to ${to}`) : from ? ` from ${from}` : to ? ` up to ${to}` : ''
  return `No ${noun}${place ? ` ${building ? 'near' : 'in'} ${place}` : ''}${years}.`
})

// --- BNPB's columns menu (remembered in this browser) -------------------------------------------

const HIDDEN_KEY = 'bcm-historical-bnpb-hidden-columns'
const hidden = ref<string[]>([])
onMounted(() => {
  try {
    const stored = JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? '[]')
    if (Array.isArray(stored)) hidden.value = stored.filter((key): key is string => typeof key === 'string')
  } catch {
    hidden.value = []
  }
})
function setHidden(keys: string[]) {
  hidden.value = [...new Set(keys)]
  localStorage.setItem(HIDDEN_KEY, JSON.stringify(hidden.value))
}
const allColumns = computed(() => data.value?.columns ?? [])
const columns = computed(() => tab.value === 'bnpb' ? allColumns.value.filter((column) => !hidden.value.includes(column.key)) : allColumns.value)
const columnMenu = computed<DropdownMenuItem[][]>(() => {
  const groups = [...new Set(allColumns.value.map((column) => column.group ?? ''))]
  return groups.map((group) => {
    const members = allColumns.value.filter((column) => (column.group ?? '') === group)
    const keys = members.map((column) => column.key)
    return [
      {
        type: 'checkbox' as const,
        label: group || 'Other',
        checked: keys.every((key) => !hidden.value.includes(key)),
        onUpdateChecked: (checked: boolean) => setHidden(checked ? hidden.value.filter((key) => !keys.includes(key)) : [...hidden.value, ...keys]),
        onSelect: (event: Event) => event.preventDefault(),
      },
      ...members.map((column) => ({
        type: 'checkbox' as const,
        label: column.label,
        class: 'ps-6',
        checked: !hidden.value.includes(column.key),
        onUpdateChecked: (checked: boolean) => setHidden(checked ? hidden.value.filter((key) => key !== column.key) : [...hidden.value, column.key]),
        onSelect: (event: Event) => event.preventDefault(),
      })),
    ]
  })
})

// --- download ------------------------------------------------------------------------------------

const downloading = ref(false)
async function download() {
  downloading.value = true
  try {
    await historicalApi.download(tab.value, { ...filters.value, q: search.value.trim() || undefined }, module.value)
  } catch (failure) {
    toast.add({ title: 'The records couldn\'t download', description: await downloadErrorText(failure), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    downloading.value = false
  }
}
</script>

<template>
  <AppPage
    title="Historical data"
    icon="i-lucide-history"
    :crumbs="[{ label: moduleTitle }, { label: 'Historical data' }]"
  >
    <UTabs
      v-model="tab"
      :items="tabItems"
      :content="false"
      variant="link"
      class="min-w-0"
      :ui="{ list: 'overflow-x-auto overflow-y-hidden [scrollbar-width:thin]', indicator: 'bottom-0', trigger: 'shrink-0' }"
    />

    <UCard
      class="mt-4"
      :ui="{ body: 'p-0 sm:p-0' }"
      data-testid="historical-records"
    >
      <template #header>
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <h2 class="font-semibold text-highlighted">
            {{ HISTORICAL_TAB_LABELS[tab] }}
          </h2>
          <p
            v-if="data"
            class="text-sm text-muted tabular-nums"
            aria-live="polite"
            data-testid="historical-total"
          >
            {{ formatNumber(data.total, 0) }} in all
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
            placeholder="Search"
            aria-label="Search the records"
            :maxlength="200"
            class="w-full"
          />
        </template>
        <UDropdownMenu
          v-if="tab === 'bnpb'"
          :items="columnMenu"
          :content="{ align: 'end' }"
          :ui="{ content: 'max-h-96 overflow-y-auto' }"
        >
          <UButton
            color="neutral"
            variant="outline"
            icon="i-lucide-columns-3"
            label="Columns"
          />
        </UDropdownMenu>
        <UButton
          color="neutral"
          variant="outline"
          icon="i-lucide-download"
          label="Download records"
          :loading="downloading"
          :disabled="!data?.total"
          @click="download"
        />
        <USelectMenu
          v-for="select in [...shared, ...own]"
          :key="select.name"
          :model-value="param(select.name) ?? ALL"
          value-key="value"
          :items="select.items"
          :class="select.class"
          :aria-label="select.label"
          @update:model-value="(value: string) => setFilter(select.name, value)"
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
        title="The records couldn't load. Try again in a minute."
        class="m-4"
        data-testid="historical-error"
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
        :columns="6"
        :rows="8"
        label="Loading the records"
      />

      <template v-else-if="data">
        <HistoricalTable
          :module="module"
          :tab="tab"
          :columns="columns"
          :items="data.items"
          :sort="sort"
          :order="order"
          :loading="status === 'pending'"
          @sort="sortBy"
        >
          <template #empty>
            <span data-testid="historical-empty">{{ emptyText }}</span>
          </template>
        </HistoricalTable>
        <TablePagination
          :total="data.total"
          :per-page="HISTORICAL_PAGE_SIZE"
          label="Records"
          :to="(number) => ({ query: { ...route.query, page: number } })"
          :page="page"
        />
      </template>
    </UCard>
  </AppPage>
</template>

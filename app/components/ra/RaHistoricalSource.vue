<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { RaCrisisType, RaPastColumn, RaPastRow, RaPastSource } from '~/composables/useRa'

/**
 * One source's part of the Historical card (the hazard rating form of RA HO and RA Branch): what
 * the source recorded for the hazard around the building over the review years, one row per
 * month (BCM Sites: one row per event), each with its Year and Month. The header says how many
 * times the source recorded it and when the source was last read. It opens when there are rows; with none it stays closed and says "None from … to …",
 * or "Not read yet" while the source was never read, with the error of its last read.
 * Rows sort by any column, always keeping the years in order (see `sorted`), and are paged when
 * long. Values are shown as the source stores them.
 */
const props = defineProps<{ source: RaPastSource, fromYear: number, toYear: number }>()

const hasRows = computed(() => props.source.rows.length > 0)
const open = ref(hasRows.value)
// New rows (another hazard or other review years) open or close it again.
watch(hasRows, (value) => {
  open.value = value
})
const summary = computed(() => {
  if (hasRows.value) return null
  return props.source.read_at ? `None from ${props.fromYear} to ${props.toYear}` : 'Not read yet'
})

/** "has recorded 3 times" ("1 time" for one). */
const totalText = computed(() => `has recorded ${formatNumber(props.source.total, 0)} ${props.source.total === 1 ? 'time' : 'times'}`)

/** Newest first for the year, month and date columns; a number column starts with the largest. */
const sortKey = ref<string | null>(null)
const sortDesc = ref(true)
watch(() => props.source.key, () => {
  sortKey.value = null
  sortDesc.value = true
})
function sortBy(column: RaPastColumn) {
  if (sortKey.value === column.key) sortDesc.value = !sortDesc.value
  else {
    sortKey.value = column.key
    sortDesc.value = ['year', 'month', 'number', 'datetime'].includes(column.type)
  }
  page.value = 1
}
function compare(a: RaPastRow, b: RaPastRow, key: string) {
  const left = a[key] ?? ''
  const right = b[key] ?? ''
  return typeof left === 'number' && typeof right === 'number'
    ? left - right
    : String(left).localeCompare(String(right), 'en', { numeric: true })
}
/**
 * Always year first. No column picked: newest year, then newest month (BCM Sites: then the newest
 * start). Year: by year, then month, in the chosen direction. Month: the years stay together
 * (newest first), the months in the chosen direction. Any other column: by it, then the newest
 * year and month.
 */
const sorted = computed(() => {
  const key = sortKey.value
  const direction = sortDesc.value ? -1 : 1
  const newest = (a: RaPastRow, b: RaPastRow) =>
    -compare(a, b, 'year') || -compare(a, b, 'month') || (props.source.key === 'sites' ? -compare(a, b, 'started_at') : 0)
  return [...props.source.rows].sort((a, b) => {
    if (!key) return newest(a, b)
    if (key === 'year') return direction * (compare(a, b, 'year') || compare(a, b, 'month'))
    if (key === 'month') return -compare(a, b, 'year') || direction * compare(a, b, 'month')
    return direction * compare(a, b, key) || newest(a, b)
  })
})

/** The table shows a page at a time. */
const PER_PAGE = 10
const page = ref(1)
watch(() => props.source.rows, () => {
  page.value = 1
})
const pageRows = computed(() => sorted.value.slice((page.value - 1) * PER_PAGE, page.value * PER_PAGE))

const alignRight = { th: 'text-right', td: 'text-right' }
const columns = computed<TableColumn<RaPastRow>[]>(() => props.source.columns.map((column) => ({
  id: column.key,
  header: column.label,
  meta: { class: column.type === 'number' ? alignRight : {} },
})))
const tableUi = { root: 'overflow-visible', th: 'first:ps-4 last:pe-4 whitespace-nowrap', td: 'first:ps-4 last:pe-4 align-top' }
const typeOf = (key: string) => props.source.columns.find((column) => column.key === key)?.type
const KM = new Set(['radius_km', 'distance_km', 'nearest_km'])
const MONTH_NAME = new Intl.DateTimeFormat('en-US', { month: 'long', timeZone: 'UTC' })
/** 3 as "March". */
function monthName(value: string | number | null | undefined) {
  const month = Number(value)
  return Number.isInteger(month) && month >= 1 && month <= 12 ? MONTH_NAME.format(Date.UTC(2000, month - 1, 15)) : null
}
function numberText(key: string, value: string | number | null) {
  if (typeof value !== 'number') return null
  return KM.has(key) ? `${formatNumber(value, 1)} km` : formatNumber(value, key === 'highest' ? 1 : 0)
}
/** A link to an outside page only for an http(s) address: stored addresses come from outside feeds. */
function webUrl(value: string | number | null | undefined) {
  return typeof value === 'string' && /^https?:\/\//i.test(value) ? value : null
}
const descriptionOf = (row: RaPastRow) => (row.description === null || row.description === undefined ? null : String(row.description))
const descriptionId = (row: RaPastRow) => `past-source-description-${props.source.key}-${row.ref_no}`
</script>

<template>
  <UCollapsible
    v-model:open="open"
    class="rounded-lg border border-default"
    :data-testid="`past-source-${source.key}`"
  >
    <button
      type="button"
      class="group flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 text-left focus-visible:outline-2 focus-visible:outline-primary"
    >
      <span class="flex items-center gap-2">
        <UIcon
          name="i-lucide-chevron-right"
          class="size-4 shrink-0 text-muted transition-transform group-aria-expanded:rotate-90 motion-reduce:transition-none"
        />
        <span class="text-sm font-semibold text-highlighted">{{ source.name }}</span>
        <span
          v-if="hasRows"
          class="text-[17px] font-medium text-error"
          data-testid="past-source-total"
        >{{ totalText }}</span>
      </span>
      <span
        class="text-xs text-muted"
        data-testid="past-source-state"
      >
        <template v-if="summary">{{ summary }}</template>
        <template v-if="summary && source.read_at"> · </template>
        <template v-if="source.read_at">Last read {{ formatDateTime(source.read_at) }}</template>
      </span>
    </button>

    <template #content>
      <p
        v-if="source.error"
        class="border-t border-default px-4 py-2 text-xs text-muted"
        data-testid="past-source-error"
      >
        {{ source.error }}
      </p>
      <div
        role="region"
        tabindex="0"
        :aria-label="`${source.name}, ${fromYear} to ${toYear}`"
        class="overflow-x-auto border-t border-default"
      >
        <UTable
          :data="pageRows"
          :columns="columns"
          :ui="tableUi"
        >
          <template
            v-for="column in source.columns"
            :key="column.key"
            #[`${column.key}-header`]
          >
            <button
              type="button"
              class="inline-flex items-center gap-1 font-semibold uppercase tracking-wide hover:text-highlighted"
              :class="column.type === 'number' ? 'flex-row-reverse' : ''"
              :aria-label="`Sort by ${column.label}`"
              @click="sortBy(column)"
            >
              {{ column.label }}
              <UIcon
                :name="sortKey === column.key ? (sortDesc ? 'i-lucide-arrow-down' : 'i-lucide-arrow-up') : 'i-lucide-arrow-up-down'"
                class="size-3.5 text-muted"
              />
            </button>
          </template>
          <template
            v-for="column in source.columns"
            :key="`${column.key}-cell`"
            #[`${column.key}-cell`]="{ row }"
          >
            <template v-if="source.key === 'sites' && column.key === 'ref_no'">
              <ULink
                v-if="webUrl(row.original.ref_no_url)"
                :to="webUrl(row.original.ref_no_url)!"
                target="_blank"
                rel="noopener noreferrer"
                class="font-medium text-primary hover:underline"
              >
                {{ row.original.ref_no }}<span class="sr-only"> (opens the Sites app in a new tab)</span>
              </ULink>
              <ULink
                v-else-if="row.original.event_id"
                :to="crisisPath(Number(row.original.event_id), row.original.type as RaCrisisType)"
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
              >M{{ formatNumber(Number(row.original.magnitude), 1) }}</span>
            </template>
            <template v-else-if="source.key === 'sites' && column.key === 'status'">
              <template v-if="row.original.status === 'Closed'">
                Closed
                <span
                  v-if="row.original.closed_at"
                  class="block whitespace-nowrap text-xs text-muted"
                >{{ formatDate(String(row.original.closed_at)) }}</span>
              </template>
              <template v-else>
                {{ row.original.status }}
              </template>
            </template>
            <template v-else-if="source.key === 'sites' && column.key === 'description'">
              <RaEventDescription
                :id="descriptionId(row.original)"
                :text="descriptionOf(row.original)"
              />
            </template>
            <template v-else-if="typeOf(column.key) === 'year'">
              {{ row.original[column.key] }}
            </template>
            <span
              v-else-if="typeOf(column.key) === 'month'"
              class="whitespace-nowrap"
            >{{ monthName(row.original[column.key]) }}</span>
            <span
              v-else-if="typeOf(column.key) === 'datetime'"
              class="whitespace-nowrap"
            >{{ formatDateTime(String(row.original[column.key])) }}</span>
            <span
              v-else-if="typeOf(column.key) === 'number'"
              class="whitespace-nowrap"
            >{{ numberText(column.key, row.original[column.key] ?? null) }}</span>
            <template v-else-if="typeOf(column.key) === 'link'">
              <ULink
                v-if="webUrl(row.original[`${column.key}_url`])"
                :to="webUrl(row.original[`${column.key}_url`])!"
                target="_blank"
                rel="noopener noreferrer"
                class="hover:text-highlighted hover:underline"
              >
                {{ row.original[column.key] }}<span class="sr-only"> (opens in a new tab)</span>
              </ULink>
              <template v-else>
                {{ row.original[column.key] }}
              </template>
            </template>
            <template v-else>
              {{ row.original[column.key] }}
            </template>
          </template>
          <template #empty>
            <p class="py-4 text-center text-sm text-muted">
              None from {{ fromYear }} to {{ toYear }}
            </p>
          </template>
        </UTable>
      </div>
      <div
        v-if="source.rows.length > PER_PAGE"
        class="flex flex-wrap items-center justify-between gap-2 border-t border-default px-4 py-2"
        :data-testid="`past-source-pages-${source.key}`"
      >
        <p class="text-xs text-muted">
          {{ (page - 1) * PER_PAGE + 1 }}–{{ Math.min(page * PER_PAGE, source.rows.length) }} of {{ source.rows.length }}
        </p>
        <UPagination
          v-model:page="page"
          :total="source.rows.length"
          :items-per-page="PER_PAGE"
          size="sm"
        />
      </div>
    </template>
  </UCollapsible>
</template>

<script setup lang="ts">
import type { HistoricalColumn, HistoricalItem, HistoricalTab } from '~/composables/useHistoricalData'
import HistoricalBuildings from '~/components/historical/HistoricalBuildings.vue'
import HistoricalText from '~/components/historical/HistoricalText.vue'

/**
 * Master data › Historical data: one tab's records as a table. YEAR and MONTH come first and
 * stay in view when the table scrolls sideways; then the tab's columns (under group headers when
 * the tab has groups, as BNPB's), BUILDINGS NEARBY and SOURCE. Number columns are right-aligned
 * and sortable; an empty value shows "—"; a long text shows "View more", which opens it.
 */
const props = defineProps<{
  tab: HistoricalTab
  columns: HistoricalColumn[]
  items: HistoricalItem[]
  sort: string | null
  order: 'asc' | 'desc'
  loading?: boolean
}>()
const emit = defineEmits<{ sort: [key: string] }>()

const { can } = useAuth()
// The list of buildings opens for who may open the buildings (sites.master), as before.
const buildingsDialog = useOverlay().create(HistoricalBuildings)
const textDialog = useOverlay().create(HistoricalText)

const grouped = computed(() => props.columns.some((column) => column.group))
/** The group header row: each group with how many of its columns show, in order. */
const groups = computed(() => {
  const found: { label: string, span: number }[] = []
  for (const column of props.columns) {
    const label = column.group ?? ''
    const last = found.at(-1)
    if (last && last.label === label) last.span++
    else found.push({ label, span: 1 })
  }
  return found
})
const showNearby = computed(() => props.tab !== 'fires')
const sourceLabel = computed(() => HISTORICAL_SOURCE_LINKS[props.tab])
const span = computed(() => props.columns.length + 2 + (showNearby.value ? 1 : 0) + (sourceLabel.value ? 1 : 0))

const RIGHT = new Set(['number', 'decimal'])
const LONG_INLINE = 60
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "2026-01-01T03:00:00" as it is (already local time): "1 Jan 2026, 03:00". */
function moment(value: string, withTime: boolean) {
  const found = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(value)
  if (!found) return value
  const day = `${Number(found[3])} ${MONTHS[Number(found[2]) - 1]} ${found[1]}`
  const time = found[4] ? `${found[4]}:${found[5]}` : null
  return withTime && time && time !== '00:00' ? `${day}, ${time}` : day
}

function empty(value: unknown) {
  return value === null || value === undefined || value === ''
}

function text(column: HistoricalColumn, value: unknown): string {
  if (empty(value)) return '—'
  switch (column.kind) {
    case 'number': return formatNumber(Number(value), 0) ?? '—'
    case 'decimal': return formatNumber(Number(value), 2) ?? '—'
    case 'datetime': return moment(String(value), true)
    case 'date': return moment(String(value), false)
    case 'yesno': return value ? 'Yes' : 'No'
    default: return String(value)
  }
}

const ALERT_COLORS = { Green: 'success', Orange: 'warning', Red: 'error' } as const
function alertColor(value: unknown) {
  return ALERT_COLORS[String(value) as keyof typeof ALERT_COLORS] ?? 'neutral'
}
const LEVEL_COLORS = { Waspada: 'warning', Siaga: 'warning', Awas: 'error' } as const
function level(value: unknown) {
  const found = value as { label: string | null, severity: string | null } | null
  return {
    label: [found?.label, found?.severity].filter(Boolean).join(' · '),
    color: LEVEL_COLORS[found?.label as keyof typeof LEVEL_COLORS] ?? 'neutral',
  }
}

function direction(column: HistoricalColumn) {
  return props.sort === column.key ? props.order : null
}

function openText(column: HistoricalColumn, value: unknown) {
  textDialog.open({ title: column.label, text: String(value) })
}
function openBuildings(item: HistoricalItem) {
  buildingsDialog.open({ tab: props.tab, recordId: item.id, count: item.nearby ?? 0 })
}
const STICKY = 'sticky z-10 bg-default'
/** Only a web address from a source's feed is a link (never javascript: or the like). */
function webAddress(value: string | null) {
  return value && /^https?:\/\//i.test(value) ? value : null
}
</script>

<template>
  <div
    class="overflow-x-auto"
    :aria-busy="loading"
  >
    <table class="w-full text-sm">
      <caption class="sr-only">
        {{ HISTORICAL_TAB_LABELS[tab] }}
      </caption>
      <thead class="text-left text-xs text-muted uppercase">
        <tr
          v-if="grouped"
          class="bg-muted"
        >
          <th
            :class="[STICKY, 'left-0 bg-muted']"
            :rowspan="2"
            scope="col"
            class="w-20 min-w-20 max-w-20 px-3 py-2 ps-4"
          >
            Year
          </th>
          <th
            :class="[STICKY, 'left-20 bg-muted']"
            :rowspan="2"
            scope="col"
            class="w-28 min-w-28 border-e border-default px-3 py-2"
          >
            Month
          </th>
          <th
            v-for="(group, index) in groups"
            :key="index"
            :colspan="group.span"
            scope="colgroup"
            class="border-s border-default px-3 py-2 text-center whitespace-nowrap"
          >
            {{ group.label }}
          </th>
          <th
            v-if="showNearby"
            :rowspan="2"
            scope="col"
            class="border-s border-default px-3 py-2 text-right whitespace-nowrap"
          >
            Buildings nearby
          </th>
          <th
            v-if="sourceLabel"
            :rowspan="2"
            scope="col"
            class="px-3 py-2 pe-4 whitespace-nowrap"
          >
            Source
          </th>
        </tr>
        <tr class="bg-muted">
          <template v-if="!grouped">
            <th
              :class="[STICKY, 'left-0 bg-muted']"
              scope="col"
              class="w-20 min-w-20 max-w-20 px-3 py-2 ps-4"
            >
              Year
            </th>
            <th
              :class="[STICKY, 'left-20 bg-muted']"
              scope="col"
              class="w-28 min-w-28 border-e border-default px-3 py-2"
            >
              Month
            </th>
          </template>
          <th
            v-for="column in columns"
            :key="column.key"
            scope="col"
            class="px-3 py-2 whitespace-nowrap"
            :class="{ 'text-right': RIGHT.has(column.kind) }"
            :aria-sort="direction(column) ? (direction(column) === 'asc' ? 'ascending' : 'descending') : undefined"
          >
            <SortHeader
              v-if="column.sortable"
              :label="column.label"
              :end="RIGHT.has(column.kind)"
              :direction="direction(column)"
              @sort="emit('sort', column.key)"
            />
            <template v-else>
              {{ column.label }}
            </template>
          </th>
          <template v-if="!grouped">
            <th
              v-if="showNearby"
              scope="col"
              class="px-3 py-2 text-right whitespace-nowrap"
            >
              Buildings nearby
            </th>
            <th
              v-if="sourceLabel"
              scope="col"
              class="px-3 py-2 pe-4"
            >
              Source
            </th>
          </template>
        </tr>
      </thead>
      <tbody class="divide-y divide-default">
        <tr
          v-for="item in items"
          :key="item.id"
          class="align-top"
        >
          <td
            :class="[STICKY, 'left-0']"
            class="w-20 min-w-20 max-w-20 px-3 py-2 ps-4 tabular-nums"
          >
            {{ item.year ?? '—' }}
          </td>
          <td
            :class="[STICKY, 'left-20']"
            class="w-28 min-w-28 border-e border-default px-3 py-2 whitespace-nowrap"
          >
            {{ item.month_name ?? '—' }}
          </td>
          <td
            v-for="column in columns"
            :key="column.key"
            class="px-3 py-2"
            :class="RIGHT.has(column.kind) ? 'text-right tabular-nums whitespace-nowrap' : column.kind === 'datetime' || column.kind === 'date' ? 'whitespace-nowrap' : ''"
          >
            <template v-if="empty(item.values[column.key])">
              —
            </template>
            <template v-else-if="column.kind === 'long'">
              <span v-if="String(item.values[column.key]).length <= LONG_INLINE">{{ item.values[column.key] }}</span>
              <UButton
                v-else
                color="primary"
                variant="link"
                class="p-0"
                label="View more"
                aria-haspopup="dialog"
                :aria-label="`View more of the ${column.label.toLowerCase()}`"
                @click="openText(column, item.values[column.key])"
              />
            </template>
            <UBadge
              v-else-if="column.kind === 'alert'"
              :color="alertColor(item.values[column.key])"
              variant="subtle"
              :label="String(item.values[column.key])"
            />
            <UBadge
              v-else-if="column.kind === 'level'"
              :color="level(item.values[column.key]).color"
              variant="subtle"
              :label="level(item.values[column.key]).label"
            />
            <template v-else>
              {{ text(column, item.values[column.key]) }}
            </template>
          </td>
          <td
            v-if="showNearby"
            class="px-3 py-2 text-right whitespace-nowrap"
          >
            <UButton
              v-if="item.nearby && can('sites.master')"
              color="primary"
              variant="link"
              class="p-0 tabular-nums"
              aria-haspopup="dialog"
              :label="`${formatNumber(item.nearby, 0)} ${item.nearby === 1 ? 'building' : 'buildings'}`"
              @click="openBuildings(item)"
            />
            <span
              v-else-if="item.nearby"
              class="tabular-nums"
            >{{ formatNumber(item.nearby, 0) }} {{ item.nearby === 1 ? 'building' : 'buildings' }}</span>
            <span
              v-else
              class="text-muted"
            >None</span>
          </td>
          <td
            v-if="sourceLabel"
            class="px-3 py-2 pe-4 whitespace-nowrap"
          >
            <ULink
              v-if="webAddress(item.source_url) && sourceLabel"
              :to="webAddress(item.source_url)!"
              target="_blank"
              rel="noopener noreferrer"
              class="text-primary hover:underline"
            >
              {{ sourceLabel }}
            </ULink>
            <span
              v-else
              class="text-muted"
            >—</span>
          </td>
        </tr>
        <tr v-if="!items.length">
          <td
            :colspan="span"
            class="px-4 py-10 text-center text-muted"
          >
            <slot name="empty" />
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

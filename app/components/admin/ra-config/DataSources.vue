<script setup lang="ts">
import type { HazardLinks, HazardLinkSource, HazardLinksInput } from '~/composables/useHazardLinks'

/**
 * Hazards and guides > Data sources, like SCCA's A3 Interdependency: one card per outside
 * source, its values and the hazard each counts as. BNPB's categories and GDACS's event types
 * are added from a picker and removed; the other sources have fixed rows, each counting as one
 * hazard. One Save for every card. Live: it applies at once, also on the active version.
 */
const { can } = useAuth()
const editable = computed(() => can('ra.config.manage'))
const confirm = useConfirm()
const toast = useToast()

const { data, status, error, refresh } = useAsyncData('ra-config-hazard-links', () => hazardLinksApi.get())
const showSkeleton = useDelayedLoading(() => status.value === 'pending' && !data.value)

type Card = {
  source: HazardLinkSource
  title: string
  description: string
  column: string
  recordsLabel: string
  lastLabel: string
  /** Only for the sources whose rows are added and removed. */
  add?: { button: string, noun: string, plural: string, empty: string }
}
const CARDS: Card[] = [
  {
    source: 'bnpb', title: 'BNPB disaster records', description: 'BNPB\'s categories and the hazard each one counts as.',
    column: 'BNPB category', recordsLabel: 'Records kept', lastLabel: 'Last record',
    add: { button: 'Add categories', noun: 'category', plural: 'categories', empty: 'No BNPB categories linked yet.' },
  },
  {
    source: 'gdacs', title: 'GDACS disaster alerts', description: 'GDACS\'s event types and the hazard each one counts as.',
    column: 'Event type', recordsLabel: 'Alerts kept', lastLabel: 'Last alert',
    add: { button: 'Add event types', noun: 'event type', plural: 'event types', empty: 'No GDACS event types linked yet.' },
  },
  { source: 'bmkg', title: 'BMKG', description: 'BMKG\'s earthquakes and weather warnings, each counting as one hazard.', column: 'Feed', recordsLabel: 'Kept', lastLabel: 'Last' },
  { source: 'firms', title: 'NASA FIRMS', description: 'Fire hotspots near the buildings, counting as one hazard.', column: 'Feed', recordsLabel: 'Kept', lastLabel: 'Last' },
  { source: 'who', title: 'WHO', description: 'WHO\'s outbreak news about the country, counting as one hazard.', column: 'Feed', recordsLabel: 'Kept', lastLabel: 'Last' },
  { source: 'openaq', title: 'OpenAQ', description: 'OpenAQ\'s air quality near the buildings, counting as one hazard.', column: 'Feed', recordsLabel: 'Kept', lastLabel: 'Last' },
]
/** NASA FIRMS and OpenAQ are stored one row per day. */
const DAYS: HazardLinkSource[] = ['firms', 'openaq']

type Row = { value: string, hazard_code: string | undefined }
const rows = reactive<Record<HazardLinkSource, Row[]>>({ bnpb: [], gdacs: [], bmkg: [], firms: [], who: [], openaq: [] })
const snapshot = ref('')
const problems = ref<string | null>(null)
const saving = ref(false)

const comparable = () => JSON.stringify(HAZARD_LINK_SOURCES.map((source) =>
  rows[source].map((row) => `${row.value}=${row.hazard_code ?? ''}`).sort()))
const dirty = computed(() => !!data.value && editable.value && comparable() !== snapshot.value)

function reset(value: HazardLinks | null | undefined) {
  if (!value) return
  for (const card of CARDS) {
    rows[card.source] = value.sources[card.source]
      .filter((item) => !card.add || item.hazard_code)
      .map((item) => ({ value: item.value, hazard_code: item.hazard_code ?? undefined }))
  }
  problems.value = null
  snapshot.value = comparable()
}
watch(data, reset, { immediate: true })

const { confirmLeave } = useUnsavedChanges(dirty)
// Another item, tab, module or version of this page is a route change within it.
onBeforeRouteUpdate(async (to, from) => {
  if (!dirty.value || ['tab', 'item', 'kind', 'version'].every((key) => to.query[key] === from.query[key])) return
  if (!(await confirmLeave())) return false
  reset(data.value)
})

const stored = (source: HazardLinkSource, value: string) => data.value?.sources[source].find((item) => item.value === value)
const labelOf = (source: HazardLinkSource, value: string) => stored(source, value)?.label ?? value
const hazardItems = computed(() => (data.value?.hazards ?? []).map((hazard) => ({
  value: hazard.code, label: hazard.name, description: RA_CRISIS_TYPES[hazard.type].label,
})))
const hazardOf = (code: string | undefined) => data.value?.hazards.find((hazard) => hazard.code === code)
const typeOf = (code: string | undefined) => {
  const hazard = hazardOf(code)
  return hazard ? RA_CRISIS_TYPES[hazard.type].label : '—'
}
function recordsText(source: HazardLinkSource, value: string) {
  const count = stored(source, value)?.records ?? 0
  const text = formatNumber(count, 0)
  return DAYS.includes(source) ? `${text} ${count === 1 ? 'day' : 'days'}` : text
}
function lastText(card: Card, value: string) {
  const last = stored(card.source, value)?.last
  if (!last) return '—'
  return card.add ? monthYear(last) : formatDate(last)
}

const picker = reactive<{ open: boolean, source: HazardLinkSource }>({ open: false, source: 'bnpb' })
const pickerCard = computed(() => CARDS.find((card) => card.source === picker.source)!)
function openPicker(source: HazardLinkSource) {
  picker.source = source
  picker.open = true
}
function addRows(values: string[]) {
  rows[picker.source].push(...values.map((value) => ({ value, hazard_code: undefined })))
}
async function removeRow(source: HazardLinkSource, index: number) {
  const name = labelOf(source, rows[source][index]!.value)
  const ok = await confirm({
    title: `Remove ${name}?`,
    description: 'Once you save, its records count as no hazard.',
    confirmLabel: 'Remove',
    destructive: true,
  })
  if (ok) rows[source].splice(index, 1)
}

async function save() {
  const missing = CARDS.flatMap((card) => rows[card.source].flatMap((row, index) => (hazardOf(row.hazard_code)
    ? []
    : [`• ${card.source === 'bnpb' ? 'BNPB' : card.title} ${index + 1} (${labelOf(card.source, row.value)}): counts as hazard`])))
  if (missing.length) {
    problems.value = ['Pick the hazard on every row.', ...missing].join('\n')
    return
  }
  problems.value = null
  const ok = await confirm({
    title: 'Save data sources?',
    description: 'Records from these sources count as the hazards picked here from now on, everywhere in BCM Tools.',
    confirmLabel: 'Save data sources',
  })
  if (!ok) return
  saving.value = true
  try {
    const body = Object.fromEntries(HAZARD_LINK_SOURCES.map((source) => [source,
      rows[source].map((row) => ({ value: row.value, hazard_code: row.hazard_code! }))])) as HazardLinksInput
    data.value = await hazardLinksApi.save(body)
    reset(data.value)
    toast.add({ title: 'Data sources saved', color: 'success', icon: 'i-lucide-circle-check' })
  } catch (failure) {
    const details = (failure as { data?: { details?: Record<string, string> } }).data?.details
    problems.value = details ? Object.values(details).join('\n') : adminErrorText(failure)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div
    class="min-w-0 space-y-4"
    data-testid="data-sources"
  >
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2 class="text-lg font-semibold text-highlighted">
        Data sources
      </h2>
      <UButton
        v-if="editable && data"
        label="Save data sources"
        :loading="saving"
        @click="save"
      />
    </div>

    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Couldn't load the data sources"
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
    <SkeletonGroup
      v-else-if="showSkeleton"
      label="Loading data sources"
    >
      <SkeletonCard :lines="6" />
    </SkeletonGroup>

    <template v-else-if="data">
      <UCard
        v-for="card in CARDS"
        :key="card.source"
        :data-testid="`source-${card.source}`"
        :ui="{ body: 'p-0 sm:p-0' }"
      >
        <template #header>
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 class="font-semibold text-highlighted">
                {{ card.title }}
              </h3>
              <p class="text-sm text-muted">
                {{ card.description }}
              </p>
            </div>
            <UButton
              v-if="editable && card.add"
              color="neutral"
              variant="outline"
              icon="i-lucide-list-plus"
              :label="card.add.button"
              @click="openPicker(card.source)"
            />
          </div>
        </template>

        <p
          v-if="!rows[card.source].length"
          class="p-4 text-sm text-muted"
        >
          {{ card.add?.empty }}
        </p>
        <div
          v-else
          class="overflow-x-auto"
        >
          <table
            class="w-full min-w-[46rem] text-sm"
            :aria-label="card.title"
          >
            <thead>
              <tr class="bg-muted text-left text-xs font-semibold tracking-wide whitespace-nowrap text-muted uppercase">
                <th class="sticky left-0 z-10 w-12 min-w-12 bg-muted px-3 py-2">
                  No.
                </th>
                <th class="sticky left-12 z-10 min-w-48 bg-muted px-3 py-2">
                  {{ card.column }} <span class="text-error">*</span>
                </th>
                <th class="min-w-56 px-3 py-2">
                  Counts as hazard <span class="text-error">*</span>
                </th>
                <th class="px-3 py-2">
                  Type of event
                </th>
                <th class="px-3 py-2 text-right">
                  {{ card.recordsLabel }}
                </th>
                <th class="px-3 py-2">
                  {{ card.lastLabel }}
                </th>
                <th
                  v-if="editable && card.add"
                  class="w-12 px-3 py-2"
                >
                  <span class="sr-only">Remove</span>
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-default">
              <tr
                v-for="(row, index) in rows[card.source]"
                :key="row.value"
              >
                <td class="sticky left-0 z-10 bg-default px-3 py-2 text-muted tabular-nums">
                  {{ index + 1 }}
                </td>
                <th
                  scope="row"
                  class="sticky left-12 z-10 bg-default px-3 py-2 text-left font-medium"
                >
                  {{ labelOf(card.source, row.value) }}
                </th>
                <td class="px-3 py-2">
                  <USelectMenu
                    v-if="editable"
                    v-model="row.hazard_code"
                    value-key="value"
                    :items="hazardItems"
                    placeholder="—"
                    class="w-full"
                    :color="problems && !hazardOf(row.hazard_code) ? 'error' : undefined"
                    :highlight="!!problems && !hazardOf(row.hazard_code)"
                    :aria-label="`Hazard ${labelOf(card.source, row.value)} counts as`"
                  />
                  <span v-else>{{ hazardOf(row.hazard_code)?.name ?? '—' }}</span>
                </td>
                <td class="px-3 py-2">
                  {{ typeOf(row.hazard_code) }}
                </td>
                <td class="px-3 py-2 text-right whitespace-nowrap tabular-nums">
                  {{ recordsText(card.source, row.value) }}
                </td>
                <td class="px-3 py-2 whitespace-nowrap">
                  {{ lastText(card, row.value) }}
                </td>
                <td
                  v-if="editable && card.add"
                  class="px-3 py-2"
                >
                  <UButton
                    color="error"
                    variant="ghost"
                    icon="i-lucide-trash-2"
                    :aria-label="`Remove ${labelOf(card.source, row.value)}`"
                    @click="removeRow(card.source, index)"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </UCard>

      <UAlert
        v-if="problems"
        role="alert"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        title="Couldn't save the data sources"
        :description="problems"
        :ui="{ description: 'whitespace-pre-line' }"
      />

      <AdminRaConfigDataSourcePicker
        v-if="pickerCard.add"
        v-model:open="picker.open"
        :title="`Add ${picker.source === 'bnpb' ? 'BNPB categories' : 'GDACS event types'}`"
        :noun="pickerCard.add.noun"
        :plural="pickerCard.add.plural"
        :column="pickerCard.column"
        :records-label="pickerCard.recordsLabel"
        :last-label="pickerCard.lastLabel"
        :values="data.sources[picker.source]"
        :taken="rows[picker.source].map((row) => row.value)"
        @add="addRows"
      />
    </template>
  </div>
</template>

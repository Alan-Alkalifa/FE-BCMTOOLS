<script setup lang="ts">
import type { RaCrisisType } from '~/composables/useRa'
import type { RaConfigVersion, RaHazardsInput } from '~/composables/useRaConfigAdmin'

/**
 * RA configuration > Hazards and guides, laid out like SCCA configuration's lists: the hazards
 * and each rating guide on the left, the one picked on the right.
 *
 * Data sources (?item=sources) is which records of each outside source count as which hazard
 * (live, DataSources.vue).
 *
 * Hazards are one table grouped by type of event (disaster or incident). The type is live (the
 * Sites setting): it saves at once, also on the active version. Group, short name and full name
 * follow the draft rules. A group has one name: the former English label is no longer edited.
 */
const props = defineProps<{ version: RaConfigVersion }>()
const emit = defineEmits<{ saved: [version: RaConfigVersion] }>()

const route = useRoute()
const router = useRouter()
const confirm = useConfirm()
const toast = useToast()

type Item = 'hazards' | 'sources' | RaGuideScale | 'examples'
const SCALES: { key: RaGuideScale, label: string }[] = [
  { key: 'historical', label: 'Historical of occurrence' },
  { key: 'probability', label: 'Probability of occurrence' },
  ...RA_IMPACTS.map((impact) => ({ key: impact.key as RaGuideScale, label: `${impact.label} impact` })),
]
const ITEMS: Item[] = ['hazards', 'sources', ...SCALES.map((scale) => scale.key), 'examples']

const item = computed<Item>({
  get: () => (ITEMS.includes(route.query.item as Item) ? route.query.item as Item : 'hazards'),
  set: (value) => router.replace({ query: { ...route.query, item: value } }),
})
const scale = computed(() => SCALES.find((row) => row.key === item.value))
const editable = computed(() => props.version.can.edit)

// --- hazards (draft) ------------------------------------------------------------------------

const hazards = useRaConfigPart<RaHazardsInput>(
  computed(() => props.version),
  (value) => ({
    categories: value.categories.map((category) => ({
      code: category.code,
      name: category.name,
      hazards: category.hazards.map((hazard) => ({ code: hazard.code, short_name: hazard.short_name, name: hazard.name })),
    })),
  }),
  (code, value) => raConfigApi.setHazards(code, value),
  (saved) => emit('saved', saved),
  'Hazards saved',
)
const draft = hazards.draft

/** The live type of each saved hazard; a hazard not saved yet takes its group's default. */
const types = ref<Record<string, RaCrisisType>>({ ...props.version.hazard_types })
watch(() => props.version.hazard_types, (value) => {
  types.value = { ...value }
})

function typeOf(groupIndex: number, code: string | null): RaCrisisType {
  if (code && types.value[code]) return types.value[code]
  return draft.value.categories[groupIndex]?.code === 'NAT' ? 'disaster' : 'incident'
}

/** `number`: the hazard's running number in the version, as the assessment shows it. */
type Row = { groupIndex: number, index: number, number: number, type: RaCrisisType }
const groupedRows = computed(() => {
  let number = 0
  const rows: Row[] = draft.value.categories.flatMap((category, groupIndex) =>
    category.hazards.map((hazard, index) => ({ groupIndex, index, number: ++number, type: typeOf(groupIndex, hazard.code) })))
  return (['disaster', 'incident'] as const).map((type) => ({ type, rows: rows.filter((row) => row.type === type) }))
})
const hazardCount = computed(() => draft.value.categories.reduce((sum, category) => sum + category.hazards.length, 0))

const TYPE_ITEMS = (['disaster', 'incident'] as const).map((value) => ({ label: RA_CRISIS_TYPES[value].label, value }))
const groupItems = computed(() => draft.value.categories.map((category, index) => ({ label: category.name || `New group ${index + 1}`, value: index })))
/** Every group select as wide as the longest group name (and its arrow), so the column lines up. */
const groupWidth = computed(() => `${Math.max(12, ...groupItems.value.map((item) => item.label.length)) + 6}ch`)
const typeBusy = ref<string | null>(null)

function hazardName(row: Row) {
  const hazard = draft.value.categories[row.groupIndex]!.hazards[row.index]!
  return hazard.short_name || hazard.name || 'this hazard'
}

async function changeType(row: Row, value: RaCrisisType) {
  const code = draft.value.categories[row.groupIndex]!.hazards[row.index]!.code
  if (!code || value === row.type) return
  const name = hazardName(row)
  const label = RA_CRISIS_TYPES[value]
  const ok = await confirm({
    title: `Change ${name} to ${label.label}?`,
    description: `Its data sources and the Historical card treat it as ${value === 'incident' ? 'an' : 'a'} ${label.lower} from now on.`,
    confirmLabel: `Change to ${label.lower}`,
  })
  if (!ok) return
  typeBusy.value = code
  try {
    const saved = await raConfigApi.setHazardType(code, value)
    types.value = { ...types.value, [code]: saved.type }
    await refreshNuxtData('ra-hazard-types')
    toast.add({ title: `${name} is now ${value === 'incident' ? 'an' : 'a'} ${label.lower}`, color: 'success', icon: 'i-lucide-circle-check' })
  } catch (failure) {
    toast.add({ title: `Couldn't change ${name}`, description: configErrorText(failure), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    typeBusy.value = null
  }
}

function moveToGroup(row: Row, target: number) {
  if (target === row.groupIndex) return
  const groups = draft.value.categories
  const [hazard] = groups[row.groupIndex]!.hazards.splice(row.index, 1)
  groups[target]!.hazards.push(hazard!)
}

async function addHazard(type: RaCrisisType) {
  const ok = await confirm({
    title: 'Add a hazard?',
    description: 'A new row is added to the draft. Fill in its group and names, then save the hazards.',
    confirmLabel: 'Add hazard',
  })
  if (!ok) return
  // A new hazard takes its group's type: put it in the first group whose default is that type
  // (Natural disasters for a disaster).
  const target = draft.value.categories.findIndex((category) => (category.code === 'NAT') === (type === 'disaster'))
  draft.value.categories[Math.max(target, 0)]!.hazards.push({ code: null, short_name: '', name: '' })
}

async function removeHazard(row: Row) {
  const ok = await confirm({
    title: `Remove ${hazardName(row)}?`,
    description: 'It is left out of this draft when you save the hazards. Published versions keep it.',
    confirmLabel: 'Remove hazard',
    destructive: true,
  })
  if (ok) draft.value.categories[row.groupIndex]!.hazards.splice(row.index, 1)
}

async function move(row: Row, by: -1 | 1) {
  const list = draft.value.categories[row.groupIndex]!.hazards
  const target = row.index + by
  if (target < 0 || target >= list.length) return
  const ok = await confirm({
    title: `Move ${hazardName(row)} ${by < 0 ? 'up' : 'down'}?`,
    description: 'Assessments on this draft list the hazards in the new order once you save.',
    confirmLabel: `Move ${by < 0 ? 'up' : 'down'}`,
  })
  if (!ok) return
  const [hazard] = list.splice(row.index, 1)
  list.splice(target, 0, hazard!)
}

async function addGroup() {
  const ok = await confirm({
    title: 'Add a hazard group?',
    description: 'A new group is added to the draft. Name it and move hazards into it, then save the hazards.',
    confirmLabel: 'Add group',
  })
  if (ok) draft.value.categories.push({ code: null, name: '', hazards: [] })
}

async function removeGroup(groupIndex: number) {
  const group = draft.value.categories[groupIndex]!
  const ok = await confirm({
    title: `Remove the group ${group.name || 'without a name'}?`,
    description: group.hazards.length
      ? `Its ${group.hazards.length} hazards are removed from this draft too when you save.`
      : 'It is left out of this draft when you save the hazards.',
    confirmLabel: 'Remove group',
    destructive: true,
  })
  if (ok) draft.value.categories.splice(groupIndex, 1)
}

async function saveHazards() {
  const ok = await confirm({
    title: 'Save hazards?',
    description: 'The draft keeps the new hazard groups, names and order. Assessments use them once the draft is published.',
    confirmLabel: 'Save hazards',
  })
  if (ok) await hazards.submit()
}

// --- rating guides and mitigation examples (draft) --------------------------------------------

const guides = useRaConfigPart(
  computed(() => props.version),
  (value) => Object.fromEntries(SCALES.map(({ key }) => [key,
    (value.guides[key] ?? []).toSorted((a, b) => a.rating - b.rating).map((guide) => ({ ...guide, label: guide.label ?? '' })),
  ])) as Record<RaGuideScale, { rating: number, label: string, guidance: string }[]>,
  (code, value) => raConfigApi.setGuides(code, Object.fromEntries(Object.entries(value).map(([key, rows]) => [key,
    rows.map((row) => ({ ...row, label: row.label.trim() || null }))])) as RaConfigVersion['guides']),
  (saved) => emit('saved', saved),
  'Rating guides saved',
)
const examples = useRaConfigPart(
  computed(() => props.version),
  (value) => value.mitigation_examples.map((row) => ({ ...row })),
  (code, value) => raConfigApi.setMitigationExamples(code, value),
  (saved) => emit('saved', saved),
  'Mitigation examples saved',
)
const guideDraft = guides.draft
const exampleDraft = examples.draft

async function saveGuides() {
  const ok = await confirm({
    title: 'Save rating guides?',
    description: 'The draft keeps the new labels and guidance. Assessments show them once the draft is published.',
    confirmLabel: 'Save guides',
  })
  if (ok) await guides.submit()
}

async function addExample() {
  const ok = await confirm({
    title: 'Add a mitigation example?',
    description: 'A new row is added to the draft. Fill in its area and example, then save the examples.',
    confirmLabel: 'Add example',
  })
  if (ok) exampleDraft.value.push({ area: '', example: '' })
}

async function removeExample(index: number) {
  const ok = await confirm({
    title: `Remove the example ${exampleDraft.value[index]?.area || index + 1}?`,
    description: 'It is left out of this draft when you save the examples.',
    confirmLabel: 'Remove example',
    destructive: true,
  })
  if (ok) exampleDraft.value.splice(index, 1)
}

async function saveExamples() {
  const ok = await confirm({
    title: 'Save mitigation examples?',
    description: 'The draft keeps the new examples. Assessments show them once the draft is published.',
    confirmLabel: 'Save examples',
  })
  if (ok) await examples.submit()
}

/** The part shown on the right, for its Undo button. */
const part = computed(() => (item.value === 'hazards' ? hazards : item.value === 'examples' ? examples : guides))

async function undo() {
  const ok = await confirm({
    title: 'Undo changes?',
    description: 'Your changes since the last save are lost.',
    confirmLabel: 'Undo changes',
    destructive: true,
  })
  if (ok) part.value.reset()
}

const listItems = computed(() => [
  { value: 'hazards' as Item, label: 'Hazards', count: hazardCount.value, dirty: hazards.dirty.value },
  // Saved on its own view, live; leaving it with changes asks first.
  { value: 'sources' as Item, label: 'Data sources', count: HAZARD_LINK_SOURCES.length, dirty: false },
])
const guideItems = computed(() => [
  ...SCALES.map((row) => ({ value: row.key as Item, label: row.label, count: guideDraft.value[row.key]?.length ?? 0, dirty: guides.dirty.value })),
  { value: 'examples' as Item, label: 'Mitigation examples', count: exampleDraft.value.length, dirty: examples.dirty.value },
])
</script>

<template>
  <div class="grid items-start gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
    <UCard :ui="{ body: 'p-2 sm:p-2' }">
      <nav aria-label="Hazards and guides">
        <ul class="space-y-0.5">
          <li
            v-for="row in listItems"
            :key="row.value"
          >
            <UButton
              block
              color="neutral"
              :variant="row.value === item ? 'soft' : 'ghost'"
              class="justify-between"
              :aria-current="row.value === item ? 'page' : undefined"
              @click="item = row.value"
            >
              <span class="truncate">{{ row.label }}</span>
              <span class="flex items-center gap-1 text-xs text-muted tabular-nums">
                <UIcon
                  v-if="row.dirty"
                  name="i-lucide-circle-dot"
                  class="size-3 text-warning"
                  aria-label="Unsaved changes"
                />
                {{ row.count }}
              </span>
            </UButton>
          </li>
        </ul>
        <h3 class="px-2.5 pt-4 pb-1 text-xs font-medium text-muted uppercase">
          Rating guides
        </h3>
        <ul class="space-y-0.5">
          <li
            v-for="row in guideItems"
            :key="row.value"
          >
            <UButton
              block
              color="neutral"
              :variant="row.value === item ? 'soft' : 'ghost'"
              class="justify-between"
              :aria-current="row.value === item ? 'page' : undefined"
              @click="item = row.value"
            >
              <span class="truncate">{{ row.label }}</span>
              <span class="flex items-center gap-1 text-xs text-muted tabular-nums">
                <UIcon
                  v-if="row.dirty && row.value === item"
                  name="i-lucide-circle-dot"
                  class="size-3 text-warning"
                  aria-label="Unsaved changes"
                />
                {{ row.count }}
              </span>
            </UButton>
          </li>
        </ul>
      </nav>
    </UCard>

    <AdminRaConfigDataSources v-if="item === 'sources'" />

    <!-- Hazards -->
    <UCard
      v-else-if="item === 'hazards'"
      :ui="{ body: 'p-0 sm:p-0' }"
    >
      <template #header>
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="font-semibold text-highlighted">
            Hazards
          </h2>
          <div
            v-if="editable"
            class="flex gap-2"
          >
            <UButton
              color="neutral"
              variant="outline"
              icon="i-lucide-folder-plus"
              label="Add group"
              @click="addGroup"
            />
            <UButton
              icon="i-lucide-save"
              label="Save hazards"
              :disabled="!hazards.dirty.value"
              :loading="hazards.busy.value"
              @click="saveHazards"
            />
          </div>
        </div>
      </template>
      <UAlert
        v-if="hazards.error.value"
        class="m-4"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        title="Couldn't save the hazards"
        :ui="{ description: 'whitespace-pre-line' }"
        :description="hazards.error.value"
      />
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <caption class="sr-only">
            Hazards by type of event
          </caption>
          <thead class="bg-muted text-left text-xs text-muted uppercase">
            <tr>
              <th class="px-3 py-2 ps-4">
                Type of event
              </th>
              <th class="px-3 py-2 text-center">
                Hazard group
              </th>
              <th class="px-3 py-2">
                Hazard
              </th>
              <th class="px-3 py-2">
                Description
              </th>
              <th
                v-if="editable"
                class="px-3 py-2 pe-4"
              >
                <span class="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody
            v-for="group in groupedRows"
            :key="group.type"
            class="divide-y divide-default"
          >
            <tr class="bg-elevated/50">
              <th
                :colspan="editable ? 5 : 4"
                scope="rowgroup"
                class="px-3 py-2 ps-4 text-left font-medium text-highlighted"
              >
                <div class="flex items-center justify-between gap-3">
                  <span>{{ RA_CRISIS_TYPES[group.type].label }} · {{ group.rows.length }}</span>
                  <UButton
                    v-if="editable"
                    size="xs"
                    color="neutral"
                    variant="ghost"
                    icon="i-lucide-plus"
                    :label="`Add ${RA_CRISIS_TYPES[group.type].lower}`"
                    @click="addHazard(group.type)"
                  />
                </div>
              </th>
            </tr>
            <tr
              v-for="row in group.rows"
              :key="draft.categories[row.groupIndex]!.hazards[row.index]!.code ?? `new-${row.groupIndex}-${row.index}`"
            >
              <td class="px-3 py-2 ps-4 align-top">
                <USelect
                  :model-value="row.type"
                  :items="TYPE_ITEMS"
                  class="min-w-32"
                  :disabled="!version.can.set_hazard_type || !draft.categories[row.groupIndex]!.hazards[row.index]!.code"
                  :loading="typeBusy === draft.categories[row.groupIndex]!.hazards[row.index]!.code"
                  :aria-label="`Type of event of hazard ${row.number}`"
                  @update:model-value="changeType(row, $event as RaCrisisType)"
                />
              </td>
              <td class="px-3 py-2 text-center align-top">
                <USelect
                  :model-value="row.groupIndex"
                  :items="groupItems"
                  :style="{ width: groupWidth }"
                  class="max-w-full text-left"
                  :disabled="!editable"
                  :aria-label="`Hazard group of hazard ${row.number}`"
                  @update:model-value="moveToGroup(row, Number($event))"
                />
              </td>
              <td class="px-3 py-2 align-top">
                <UInput
                  v-model="draft.categories[row.groupIndex]!.hazards[row.index]!.short_name"
                  class="min-w-40"
                  :disabled="!editable"
                  :aria-label="`Hazard ${row.number}`"
                />
              </td>
              <td class="px-3 py-2 align-top">
                <UTextarea
                  v-model="draft.categories[row.groupIndex]!.hazards[row.index]!.name"
                  :rows="1"
                  autoresize
                  class="min-w-64"
                  :disabled="!editable"
                  :aria-label="`Description of hazard ${row.number}`"
                />
              </td>
              <td
                v-if="editable"
                class="px-3 py-2 pe-4 align-top"
              >
                <div class="flex gap-0.5">
                  <UButton
                    size="sm"
                    color="neutral"
                    variant="ghost"
                    icon="i-lucide-arrow-up"
                    :disabled="row.index === 0"
                    :aria-label="`Move hazard ${row.number} up`"
                    @click="move(row, -1)"
                  />
                  <UButton
                    size="sm"
                    color="neutral"
                    variant="ghost"
                    icon="i-lucide-arrow-down"
                    :disabled="row.index === draft.categories[row.groupIndex]!.hazards.length - 1"
                    :aria-label="`Move hazard ${row.number} down`"
                    @click="move(row, 1)"
                  />
                  <UButton
                    size="sm"
                    color="neutral"
                    variant="ghost"
                    icon="i-lucide-x"
                    :aria-label="`Remove hazard ${row.number}`"
                    @click="removeHazard(row)"
                  />
                </div>
              </td>
            </tr>
            <tr v-if="!group.rows.length">
              <td
                :colspan="editable ? 5 : 4"
                class="px-3 py-3 ps-4 text-muted"
              >
                No {{ RA_CRISIS_TYPES[group.type].lower }}s in this version.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div
        v-if="editable"
        class="space-y-2 border-t border-default p-4"
      >
        <h3 class="text-sm font-medium text-highlighted">
          Hazard groups
        </h3>
        <ul class="grid gap-2 sm:grid-cols-2">
          <li
            v-for="(category, groupIndex) in draft.categories"
            :key="category.code ?? `new-${groupIndex}`"
            class="flex items-center gap-1"
          >
            <UInput
              v-model="category.name"
              class="w-full"
              :aria-label="`Name of hazard group ${groupIndex + 1}`"
            />
            <UButton
              size="sm"
              color="neutral"
              variant="ghost"
              icon="i-lucide-x"
              :aria-label="`Remove the group ${category.name || groupIndex + 1}`"
              @click="removeGroup(groupIndex)"
            />
          </li>
        </ul>
      </div>
      <template
        v-if="editable && hazards.dirty.value"
        #footer
      >
        <div class="flex justify-end">
          <UButton
            color="neutral"
            variant="outline"
            label="Undo changes"
            @click="undo"
          />
        </div>
      </template>
    </UCard>

    <!-- A rating guide -->
    <UCard
      v-else-if="scale"
      :ui="{ body: 'p-0 sm:p-0' }"
    >
      <template #header>
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="font-semibold text-highlighted">
            {{ scale.label }}
          </h2>
          <UButton
            v-if="editable"
            icon="i-lucide-save"
            label="Save guides"
            :disabled="!guides.dirty.value"
            :loading="guides.busy.value"
            @click="saveGuides"
          />
        </div>
      </template>
      <UAlert
        v-if="guides.error.value"
        class="m-4"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        title="Couldn't save the rating guides"
        :ui="{ description: 'whitespace-pre-line' }"
        :description="guides.error.value"
      />
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <caption class="sr-only">
            {{ scale.label }} ratings
          </caption>
          <thead class="bg-muted text-left text-xs text-muted uppercase">
            <tr>
              <th class="w-20 px-3 py-2 ps-4">
                Rating
              </th>
              <th class="px-3 py-2">
                Label
              </th>
              <th class="px-3 py-2 pe-4">
                Guidance
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-default">
            <tr
              v-for="row in guideDraft[scale.key]"
              :key="row.rating"
            >
              <td class="px-3 py-2 ps-4 align-top font-medium tabular-nums">
                {{ row.rating }}
              </td>
              <td class="px-3 py-2 align-top">
                <UInput
                  v-model="row.label"
                  class="min-w-32"
                  :disabled="!editable"
                  :aria-label="`Label of rating ${row.rating}`"
                />
              </td>
              <td class="px-3 py-2 pe-4 align-top">
                <UTextarea
                  v-model="row.guidance"
                  lang="id"
                  :rows="2"
                  autoresize
                  class="w-full min-w-64"
                  :disabled="!editable"
                  :aria-label="`Guidance of rating ${row.rating}`"
                />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <template
        v-if="editable && guides.dirty.value"
        #footer
      >
        <div class="flex justify-end">
          <UButton
            color="neutral"
            variant="outline"
            label="Undo changes"
            @click="undo"
          />
        </div>
      </template>
    </UCard>

    <!-- Mitigation examples -->
    <UCard
      v-else
      :ui="{ body: 'p-0 sm:p-0' }"
    >
      <template #header>
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="font-semibold text-highlighted">
            Mitigation examples
          </h2>
          <div
            v-if="editable"
            class="flex gap-2"
          >
            <UButton
              color="neutral"
              variant="outline"
              icon="i-lucide-plus"
              label="Add example"
              @click="addExample"
            />
            <UButton
              icon="i-lucide-save"
              label="Save examples"
              :disabled="!examples.dirty.value"
              :loading="examples.busy.value"
              @click="saveExamples"
            />
          </div>
        </div>
      </template>
      <UAlert
        v-if="examples.error.value"
        class="m-4"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        title="Couldn't save the examples"
        :ui="{ description: 'whitespace-pre-line' }"
        :description="examples.error.value"
      />
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <caption class="sr-only">
            Mitigation examples
          </caption>
          <thead class="bg-muted text-left text-xs text-muted uppercase">
            <tr>
              <th class="px-3 py-2 ps-4">
                Area
              </th>
              <th class="px-3 py-2">
                Example
              </th>
              <th
                v-if="editable"
                class="px-3 py-2 pe-4"
              >
                <span class="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-default">
            <tr
              v-for="(row, index) in exampleDraft"
              :key="index"
            >
              <td class="px-3 py-2 ps-4 align-top">
                <UInput
                  v-model="row.area"
                  class="min-w-40"
                  :disabled="!editable"
                  :aria-label="`Area ${index + 1}`"
                />
              </td>
              <td class="px-3 py-2 align-top">
                <UTextarea
                  v-model="row.example"
                  lang="id"
                  :rows="2"
                  autoresize
                  class="w-full min-w-64"
                  :disabled="!editable"
                  :aria-label="`Example ${index + 1}`"
                />
              </td>
              <td
                v-if="editable"
                class="px-3 py-2 pe-4 text-right align-top"
              >
                <UButton
                  size="sm"
                  color="neutral"
                  variant="ghost"
                  icon="i-lucide-x"
                  :aria-label="`Remove example ${index + 1}`"
                  @click="removeExample(index)"
                />
              </td>
            </tr>
            <tr v-if="!exampleDraft.length">
              <td
                :colspan="editable ? 3 : 2"
                class="px-3 py-3 ps-4 text-muted"
              >
                No mitigation examples in this version.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <template
        v-if="editable && examples.dirty.value"
        #footer
      >
        <div class="flex justify-end">
          <UButton
            color="neutral"
            variant="outline"
            label="Undo changes"
            @click="undo"
          />
        </div>
      </template>
    </UCard>
  </div>
</template>

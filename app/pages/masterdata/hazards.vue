<script setup lang="ts">
import type { RaCrisisType } from '~/composables/useRa'
import type { HazardLinkRow, HazardLinks, HazardLinkSource } from '~/composables/useHazardLinks'

/**
 * Administration › Master data › Master hazard: what each hazard is (disaster or incident) and
 * which records of each outside source count as it. The type is only shown here: it is changed,
 * like adding, renaming and removing hazards, in RA configuration.
 */
definePageMeta({ permission: ['ra.config.view'] })

const { can } = useAuth()
const editable = computed(() => can('ra.config.manage'))

const { data, status, error, refresh } = useAsyncData('hazard-links', () => hazardLinksApi.get())
const showSkeleton = useDelayedLoading(() => status.value === 'pending' && !data.value)

const search = ref('')
const type = ref<'all' | RaCrisisType>('all')
const TYPE_FILTER = [
  { label: 'All types', value: 'all' },
  { label: 'Disaster', value: 'disaster' },
  { label: 'Incident', value: 'incident' },
]

const shown = computed(() => {
  const text = search.value.trim().toLowerCase()
  return (data.value?.hazards ?? []).filter((row) => (type.value === 'all' || row.type === type.value)
    && (!text || `${row.name} ${row.group}`.toLowerCase().includes(text)))
})
const groups = computed(() => (['disaster', 'incident'] as const)
  .map((value) => ({ type: value, label: RA_CRISIS_TYPES[value].label, rows: shown.value.filter((row) => row.type === value) }))
  .filter((group) => group.rows.length))

const COLUMNS: { key: HazardLinkSource, label: string }[] = [
  { key: 'bnpb', label: 'BNPB records' },
  { key: 'gdacs', label: 'GDACS' },
  { key: 'bmkg', label: 'BMKG' },
  { key: 'firms', label: 'NASA FIRMS' },
]
function listed(row: HazardLinkRow, source: HazardLinkSource) {
  const names = row[source].map((value) => data.value?.options[source].find((item) => item.value === value)?.label ?? value)
  return names.join(', ') || '—'
}

const editing = ref<HazardLinkRow | null>(null)
const editOpen = ref(false)
function edit(row: HazardLinkRow) {
  editing.value = row
  editOpen.value = true
}
function saved(links: HazardLinks) {
  data.value = links
}
</script>

<template>
  <AppPage
    title="Master hazard"
    icon="i-lucide-triangle-alert"
    :crumbs="[{ label: 'Administration' }, { label: 'Master data', to: MASTER_DATA_PATH }, { label: 'Master hazard' }]"
  >
    <div class="flex flex-wrap items-center gap-3">
      <UInput
        v-model="search"
        icon="i-lucide-search"
        placeholder="Search hazards"
        aria-label="Search hazards"
        class="w-full sm:w-72"
      />
      <USelect
        v-model="type"
        :items="TYPE_FILTER"
        aria-label="Type"
        class="w-40"
      />
      <p
        v-if="data"
        class="ms-auto text-sm text-muted tabular-nums"
        aria-live="polite"
        data-testid="hazard-count"
      >
        {{ shown.length }} {{ shown.length === 1 ? 'hazard' : 'hazards' }}
      </p>
      <UButton
        to="/admin/ra-config?tab=hazards"
        color="neutral"
        variant="link"
        trailing-icon="i-lucide-external-link"
        label="Edit hazards in RA configuration"
      />
    </div>

    <UAlert
      v-if="error"
      class="mt-4"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Couldn't load the hazards"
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
      label="Loading hazards"
      class="mt-4 space-y-2"
    >
      <USkeleton
        v-for="n in 6"
        :key="n"
        class="h-12 w-full"
      />
    </SkeletonGroup>
    <UCard
      v-else-if="data"
      class="mt-4"
      :ui="{ body: 'p-0 sm:p-0' }"
    >
      <p
        v-if="!groups.length"
        class="p-4 text-sm text-muted"
      >
        No hazard matches. Clear the search or choose All types.
      </p>
      <div
        v-else
        class="overflow-x-auto"
      >
        <table
          class="w-full min-w-[60rem] text-sm"
          aria-label="Hazards and their sources"
        >
          <thead>
            <tr class="border-b border-default text-left text-xs text-muted uppercase">
              <th class="px-4 py-2 font-medium">
                Type
              </th>
              <th class="px-4 py-2 font-medium">
                Hazard
              </th>
              <th
                v-for="column in COLUMNS"
                :key="column.key"
                class="px-4 py-2 font-medium"
              >
                {{ column.label }}
              </th>
              <th class="px-4 py-2 font-medium">
                BNPB hazard map
              </th>
              <th v-if="editable">
                <span class="sr-only">Edit</span>
              </th>
            </tr>
          </thead>
          <tbody
            v-for="group in groups"
            :key="group.type"
          >
            <tr class="border-b border-default bg-elevated/50">
              <th
                :colspan="editable ? 8 : 7"
                scope="colgroup"
                class="px-4 py-2 text-left font-semibold"
              >
                {{ group.label }} · {{ group.rows.length }}
              </th>
            </tr>
            <tr
              v-for="row in group.rows"
              :key="row.code"
              class="border-b border-default align-top last:border-b-0"
            >
              <td class="px-4 py-2">
                {{ RA_CRISIS_TYPES[row.type].label }}
              </td>
              <th
                scope="row"
                class="px-4 py-2 text-left font-medium text-highlighted"
              >
                {{ row.name }}
                <span class="block text-xs font-normal text-muted">{{ row.group }}</span>
              </th>
              <td
                v-for="column in COLUMNS"
                :key="column.key"
                class="px-4 py-2"
              >
                {{ listed(row, column.key) }}
              </td>
              <td class="px-4 py-2">
                —
              </td>
              <td
                v-if="editable"
                class="px-4 py-2 text-right"
              >
                <UButton
                  color="neutral"
                  variant="ghost"
                  label="Edit"
                  :aria-label="`Edit ${row.name}`"
                  @click="edit(row)"
                />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </UCard>

    <MasterdataHazardLinksModal
      v-if="editing && data"
      v-model:open="editOpen"
      :row="editing"
      :links="data"
      @saved="saved"
    />
  </AppPage>
</template>

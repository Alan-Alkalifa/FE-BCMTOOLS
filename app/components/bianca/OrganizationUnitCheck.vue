<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { OrganizationUnitCheck, OrganizationUnitDifference, OrganizationUnitSummary } from '~/composables/useOrganizationSources'
import { organizationUnitCheckEndpoint, organizationUsedSources } from '~/composables/useOrganizationSources'
import { organizationLevels, organizationPathLabel } from '~/utils/bianca-organization'
import OrganizationPersonDialog from '~/components/bianca/OrganizationPersonDialog.vue'

/**
 * Organization structure › Unit check (supervisor's note 3, D97): the people the directory and
 * the HR data place in different units. Only the unit is compared. The app uses the directory
 * unless a BCM Admin chose the HR unit for a person, on that person's dialog. Loads only once
 * the tab is open, so the rest of the page does not wait for it.
 */
const props = defineProps<{ active: boolean, manage: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const personDialog = useOverlay().create(OrganizationPersonDialog)

const view = ref<'person' | 'unit'>('person')
const search = ref('')
const term = ref('')
let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(search, (value) => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => (term.value = value), 300)
})
onBeforeUnmount(() => clearTimeout(searchTimer))
const level = ref<'all' | 'directorate' | 'sub_directorate' | 'org_group'>('all')
const usingHr = ref(false)

const query = computed(() => ({
  view: view.value,
  q: term.value.trim() || undefined,
  level: level.value === 'all' ? undefined : level.value,
  using_hr: usingHr.value ? '1' : undefined,
}))
const { data, status, error, refresh, execute } = useFetch<OrganizationUnitCheck<OrganizationUnitDifference | OrganizationUnitSummary>>(organizationUnitCheckEndpoint, {
  query,
  server: false,
  immediate: false,
  watch: false,
})
watch([() => props.active, query], ([active]) => {
  if (active) execute()
}, { immediate: true })

const people = computed(() => (view.value === 'person' ? (data.value?.items ?? []) as OrganizationUnitDifference[] : []))
const units = computed(() => (view.value === 'unit' ? (data.value?.items ?? []) as OrganizationUnitSummary[] : []))
const levelItems = [{ label: 'All levels', value: 'all' }, ...organizationLevels.map((item) => ({ label: item.label, value: item.value }))]
const filtered = computed(() => !!search.value.trim() || level.value !== 'all' || usingHr.value)
function clear() {
  search.value = ''
  level.value = 'all'
  usingHr.value = false
}

const personColumns: TableColumn<OrganizationUnitDifference>[] = [
  { accessorKey: 'nip', header: 'NIP' },
  { id: 'name', header: 'Name', meta: { class: { th: 'min-w-36', td: 'min-w-36' } } },
  { id: 'level', header: 'Differs at' },
  { id: 'directory', header: 'Directory', meta: { class: { th: 'min-w-48', td: 'min-w-48' } } },
  { id: 'hr', header: 'HR data', meta: { class: { th: 'min-w-48', td: 'min-w-48' } } },
  { id: 'used', header: 'Used by the app' },
]
const unitColumns: TableColumn<OrganizationUnitSummary>[] = [
  { id: 'unit', header: 'Unit the app uses now', meta: { class: { th: 'min-w-72', td: 'min-w-72' } } },
  { accessorKey: 'people', header: 'People placed elsewhere in the HR data', meta: { class: { th: 'text-right', td: 'text-right tabular-nums' } } },
  { accessorKey: 'using_hr', header: 'Using HR data', meta: { class: { th: 'text-right', td: 'text-right tabular-nums' } } },
]
function levelName(value: string) {
  return organizationLevels.find((item) => item.value === value)?.label ?? value
}
const summary = computed(() => {
  const directory = data.value?.directory
  const hr = data.value?.hr
  if (!directory || !hr) return null
  return `Directory ${formatDate(directory.uploaded_at)} · HR data ${formatDate(hr.uploaded_at)}`
})

async function open(person: OrganizationUnitDifference) {
  const changed = await personDialog.open({ person, manage: props.manage }).result
  if (changed) {
    await refresh()
    emit('changed')
  }
}
defineExpose({ refresh })
</script>

<template>
  <div class="mt-4 space-y-4">
    <UAlert
      color="info"
      variant="subtle"
      icon="i-lucide-info"
      title="People the directory and the HR data place in different units"
      description="The app uses the directory unless you choose the HR data for a person. Only the unit is compared. Open a person to decide."
    />
    <UCard :ui="{ body: 'p-0 sm:p-0' }">
      <ListFilterBar
        :filtered="filtered"
        @clear="clear"
      >
        <template #search>
          <UInput
            v-model="search"
            icon="i-lucide-search"
            placeholder="NIP or name"
            aria-label="Search NIP or name"
            class="w-full"
          />
        </template>
        <USelectMenu
          v-model="level"
          value-key="value"
          :items="levelItems"
          :search-input="false"
          class="w-48"
          aria-label="Level that differs"
        />
        <UCheckbox
          v-model="usingHr"
          label="Using HR data only"
        />
      </ListFilterBar>
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-default p-4">
        <p
          class="text-sm text-muted"
          role="status"
        >
          <template v-if="status === 'pending' && !data">
            Loading the unit check…
          </template>
          <template v-else-if="data && (!data.directory || !data.hr)">
            Upload both the directory and the HR data (Data sources) to compare them.
          </template>
          <template v-else-if="data">
            {{ data.total }} {{ view === 'unit' ? (data.total === 1 ? 'unit' : 'units') : (data.total === 1 ? 'person' : 'people') }}. {{ summary }}
          </template>
        </p>
        <UFieldGroup>
          <UButton
            color="neutral"
            :variant="view === 'person' ? 'subtle' : 'outline'"
            icon="i-lucide-user"
            label="By person"
            :aria-pressed="view === 'person'"
            @click="view = 'person'"
          />
          <UButton
            color="neutral"
            :variant="view === 'unit' ? 'subtle' : 'outline'"
            icon="i-lucide-users"
            label="By unit"
            :aria-pressed="view === 'unit'"
            @click="view = 'unit'"
          />
        </UFieldGroup>
      </div>
      <UAlert
        v-if="error"
        class="m-4 w-auto"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        title="Could not load the unit check"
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
      <UTable
        v-else-if="view === 'person'"
        :data="people"
        :columns="personColumns"
        :loading="status === 'pending'"
        :ui="{ th: 'first:ps-4 last:pe-4 whitespace-nowrap', td: 'first:ps-4 last:pe-4 align-top' }"
      >
        <template #name-cell="{ row }">
          <UButton
            variant="link"
            class="p-0"
            :label="row.original.name || row.original.nip"
            :aria-label="`Open ${row.original.name || row.original.nip}`"
            @click="open(row.original)"
          />
        </template>
        <template #level-cell="{ row }">
          {{ levelName(row.original.level) }}
        </template>
        <template #directory-cell="{ row }">
          <span :class="{ 'text-muted line-through': row.original.used === 'hr' }">{{ organizationPathLabel(row.original.directory) }}</span>
        </template>
        <template #hr-cell="{ row }">
          {{ organizationPathLabel(row.original.hr) }}
        </template>
        <template #used-cell="{ row }">
          <StatusBadge
            :scale="organizationUsedSources"
            :value="row.original.used"
            size="sm"
          />
        </template>
        <template #empty>
          <p class="py-6 text-center text-sm text-muted">
            {{ filtered ? 'Nobody matches these filters.' : 'The directory and the HR data agree on everyone\'s unit.' }}
          </p>
        </template>
      </UTable>
      <UTable
        v-else
        :data="units"
        :columns="unitColumns"
        :loading="status === 'pending'"
        :ui="{ th: 'first:ps-4 last:pe-4 whitespace-nowrap', td: 'first:ps-4 last:pe-4' }"
      >
        <template #unit-cell="{ row }">
          {{ organizationPathLabel(row.original) }}
        </template>
        <template #empty>
          <p class="py-6 text-center text-sm text-muted">
            {{ filtered ? 'No unit matches these filters.' : 'No unit has people placed elsewhere in the HR data.' }}
          </p>
        </template>
      </UTable>
      <p class="border-t border-default p-4 text-xs text-muted">
        Decisions are made on the person, not from the list.
      </p>
    </UCard>
  </div>
</template>

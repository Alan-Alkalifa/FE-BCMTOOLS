<script setup lang="ts">
import type { DropdownMenuItem, TableColumn } from '@nuxt/ui'
import type { BiancaFunctionMasterAdminRow, BiancaFunctionMasterDetail } from '~/composables/useBianca'
import type { Page } from '~/composables/useAdmin'
import { biancaStatus, type BiancaStatus } from '~/utils/bianca'

/**
 * Master data › Business functions (MoM 10 Dec): every business function the Groups have put in
 * their BIAs, one row per Group and name, for the BIA form's lookup. A row renames, comes off the
 * lookup (and back), and shows its history: one version per BIA, with what changed.
 */
definePageMeta({ permission: ['masterdata.business_function.view', 'masterdata.business_function.manage'] })

const perPage = useRowsPerPage()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const confirm = useConfirm()
const { can } = useAuth()
const canManage = computed(() => can('masterdata.business_function.manage'))

const search = ref(typeof route.query.q === 'string' ? route.query.q : '')
const activeFilter = ref<string>(typeof route.query.active === 'string' ? route.query.active : 'all')
const directorateFilter = ref<string>(typeof route.query.directorate === 'string' && route.query.directorate ? route.query.directorate : 'all')

const query = computed(() => ({
  q: typeof route.query.q === 'string' && route.query.q ? route.query.q : undefined,
  active: route.query.active === '1' || route.query.active === '0' ? route.query.active : undefined,
  directorate: typeof route.query.directorate === 'string' && route.query.directorate ? route.query.directorate : undefined,
  page: Math.max(1, Number(route.query.page) || 1),
  per_page: perPage.value,
}))
const { data, status, error, refresh } = useFetch<Page<BiancaFunctionMasterAdminRow> & { directorates: string[] }>(
  '/api/masterdata/business-functions',
  { query, key: 'masterdata-business-functions' },
)
const showSkeleton = useDelayedLoading(() => status.value === 'pending' && !data.value)

let timer: ReturnType<typeof setTimeout> | undefined
watch(search, (value) => {
  clearTimeout(timer)
  timer = setTimeout(() => router.replace({ query: { ...route.query, q: value.trim() || undefined, page: undefined } }), 300)
})
onBeforeUnmount(() => clearTimeout(timer))
watch(activeFilter, (value) => router.replace({ query: { ...route.query, active: value === 'all' ? undefined : value, page: undefined } }))
watch(directorateFilter, (value) => router.replace({ query: { ...route.query, directorate: value === 'all' ? undefined : value, page: undefined } }))

const filtered = computed(() => !!(query.value.q || query.value.active || query.value.directorate))
function clearFilters() {
  search.value = ''
  activeFilter.value = 'all'
  directorateFilter.value = 'all'
  router.replace({ query: {} })
}
const activeItems = [
  { label: 'On and off the lookup', value: 'all' },
  { label: 'On the lookup', value: '1' },
  { label: 'Off the lookup', value: '0' },
]
const directorateItems = computed(() => [
  { label: 'All directorates', value: 'all' },
  ...(data.value?.directorates ?? []).map((name) => ({ label: name, value: name })),
])

const columns: TableColumn<BiancaFunctionMasterAdminRow>[] = [
  { accessorKey: 'name', header: 'Business function' },
  { accessorKey: 'directorate', header: 'Directorate' },
  { id: 'latest', header: 'Latest version' },
  { accessorKey: 'versions', header: 'Versions', meta: { class: { th: 'text-right', td: 'text-right' } } },
  { accessorKey: 'used_by', header: 'Looked up by', meta: { class: { th: 'text-right', td: 'text-right' } } },
  { accessorKey: 'is_active', header: 'Lookup' },
  { id: 'actions', header: '', meta: { class: { td: 'w-12 text-end' } } },
]

// --- history --------------------------------------------------------------------------------
const historyOpen = ref(false)
const detail = ref<BiancaFunctionMasterDetail | null>(null)
const loadingDetail = ref(false)
async function openHistory(row: BiancaFunctionMasterAdminRow) {
  detail.value = null
  historyOpen.value = true
  loadingDetail.value = true
  try {
    detail.value = await biancaFunctionMasterApi.get(row.id)
  } catch (failure) {
    historyOpen.value = false
    toast.add({ title: adminErrorText(failure), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    loadingDetail.value = false
  }
}

// --- rename ---------------------------------------------------------------------------------
const renaming = ref<BiancaFunctionMasterAdminRow | null>(null)
const newName = ref('')
const renameError = ref<string | null>(null)
const savingName = ref(false)
const renameOpen = computed({
  get: () => renaming.value !== null,
  set: (value) => {
    if (!value) renaming.value = null
  },
})
function startRename(row: BiancaFunctionMasterAdminRow) {
  renaming.value = row
  newName.value = row.name
  renameError.value = null
}
async function saveName() {
  if (!renaming.value) return
  savingName.value = true
  renameError.value = null
  try {
    await biancaFunctionMasterApi.update(renaming.value.id, { name: newName.value })
    toast.add({ title: 'Business function renamed', color: 'success', icon: 'i-lucide-circle-check' })
    renaming.value = null
    await refresh()
  } catch (failure) {
    const details = (failure as { data?: { details?: Record<string, string> } })?.data?.details
    renameError.value = details?.name ?? adminErrorText(failure)
  } finally {
    savingName.value = false
  }
}

async function setActive(row: BiancaFunctionMasterAdminRow, active: boolean) {
  if (!active && !(await confirm({
    title: `Take ${row.name} (${row.org_group}) off the lookup?`,
    description: 'The BIA form no longer offers it. Functions looked up from it keep what they have, and its history stays.',
    confirmLabel: 'Take it off',
    destructive: true,
  }))) return
  try {
    await biancaFunctionMasterApi.update(row.id, { is_active: active })
    toast.add({ title: active ? 'Back on the lookup' : 'Taken off the lookup', color: 'success', icon: 'i-lucide-circle-check' })
    await refresh()
  } catch (failure) {
    toast.add({ title: adminErrorText(failure), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}

function actions(row: BiancaFunctionMasterAdminRow): DropdownMenuItem[][] {
  const history = [{ label: 'History', icon: 'i-lucide-history', onSelect: () => openHistory(row) }]
  if (!canManage.value) return [history]
  return [
    history,
    [{ label: 'Rename', icon: 'i-lucide-pencil', onSelect: () => startRename(row) }],
    [
      row.is_active
        ? { label: 'Take off the lookup', icon: 'i-lucide-circle-minus', color: 'error' as const, onSelect: () => setActive(row, false) }
        : { label: 'Put back on the lookup', icon: 'i-lucide-circle-check', onSelect: () => setActive(row, true) },
    ],
  ]
}
function statusOf(value: string | null | undefined) {
  return value ? biancaStatus[value as BiancaStatus] : undefined
}
</script>

<template>
  <AppPage
    title="Business functions"
    icon="i-lucide-briefcase-business"
    description="Every business function the Groups have put in their BIAs, for another Group to look up. Each BIA adds a version, so its history shows what changed."
    :crumbs="[{ label: 'Administration' }, { label: 'Master data', to: MASTER_DATA_PATH }, { label: 'Business functions' }]"
  >
    <SkeletonTable
      v-if="showSkeleton"
      toolbar
      :columns="7"
      label="Loading business functions"
    />

    <UAlert
      v-else-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Could not load the business functions"
      :description="adminErrorText(error)"
    />

    <UCard
      v-else
      :ui="{ body: 'p-0 sm:p-0' }"
    >
      <ListFilterBar
        :filtered="filtered"
        @clear="clearFilters"
      >
        <template #search>
          <UInput
            v-model="search"
            icon="i-lucide-search"
            placeholder="Search by function, Group or sub directorate"
            aria-label="Search business functions"
            class="w-full"
          />
        </template>
        <USelectMenu
          v-model="activeFilter"
          value-key="value"
          :items="activeItems"
          :search-input="false"
          aria-label="Filter by lookup"
          class="w-48"
        />
        <USelectMenu
          v-model="directorateFilter"
          value-key="value"
          :items="directorateItems"
          aria-label="Filter by directorate"
          class="w-56"
        />
      </ListFilterBar>

      <UTable
        :data="data?.items ?? []"
        :columns="columns"
        :loading="status === 'pending'"
        :ui="{ th: 'first:ps-4 last:pe-4', td: 'first:ps-4 last:pe-4' }"
      >
        <template #name-cell="{ row }">
          <div class="min-w-0">
            <button
              type="button"
              class="block max-w-80 truncate text-start font-medium text-highlighted hover:text-primary hover:underline"
              @click="openHistory(row.original)"
            >
              {{ row.original.name }}
            </button>
            <p class="max-w-80 truncate text-xs text-muted">
              {{ [row.original.org_group, row.original.sub_directorate].filter(Boolean).join(' · ') }}
            </p>
          </div>
        </template>
        <template #directorate-cell="{ row }">
          <span
            class="block max-w-56 truncate text-sm"
            :class="row.original.directorate ? '' : 'text-muted'"
          >{{ row.original.directorate || '—' }}</span>
        </template>
        <template #latest-cell="{ row }">
          <div
            v-if="row.original.latest"
            class="flex items-center gap-2"
          >
            <NuxtLink
              :to="biancaPath(row.original.latest.assessment_id)"
              class="font-medium text-primary hover:underline"
            >
              {{ row.original.latest.ref_no ?? 'BIA' }}
            </NuxtLink>
            <span
              v-if="row.original.latest.period"
              class="text-xs text-muted"
            >{{ row.original.latest.period }}</span>
            <UBadge
              v-if="statusOf(row.original.latest.status)"
              :label="statusOf(row.original.latest.status)!.label"
              :color="statusOf(row.original.latest.status)!.color"
              variant="subtle"
              size="sm"
            />
          </div>
          <span
            v-else
            class="text-muted"
          >—</span>
        </template>
        <template #versions-cell="{ row }">
          <span class="tabular-nums">{{ row.original.versions }}</span>
        </template>
        <template #used_by-cell="{ row }">
          <span class="tabular-nums">{{ row.original.used_by }}</span>
        </template>
        <template #is_active-cell="{ row }">
          <UBadge
            :label="row.original.is_active ? 'On' : 'Off'"
            :color="row.original.is_active ? 'success' : 'neutral'"
            :icon="row.original.is_active ? 'i-lucide-circle-check' : 'i-lucide-circle-minus'"
            variant="subtle"
            size="sm"
          />
        </template>
        <template #actions-cell="{ row }">
          <UDropdownMenu
            :items="actions(row.original)"
            :content="{ align: 'end' }"
          >
            <UButton
              color="neutral"
              variant="ghost"
              icon="i-lucide-ellipsis-vertical"
              :aria-label="`Actions for ${row.original.name} (${row.original.org_group})`"
            />
          </UDropdownMenu>
        </template>
        <template #empty>
          <p class="py-6 text-center text-sm text-muted">
            {{ filtered ? 'No business functions match these filters.' : 'No business function has been put in a BIA yet.' }}
          </p>
        </template>
      </UTable>

      <TablePagination
        v-if="data"
        v-model:per-page="perPage"
        :page="data.page"
        page-sizes
        :total="data.total"
        :to="(page) => ({ query: { ...route.query, page } })"
        label="Business functions"
      />
    </UCard>

    <BiancaFunctionMasterHistory
      v-model:open="historyOpen"
      :detail="detail"
      :loading="loadingDetail"
    />

    <UModal
      v-model:open="renameOpen"
      :title="renaming ? `Rename ${renaming.name}` : 'Rename'"
      :description="renaming ? `${renaming.org_group}'s business function. BIAs looked up from it take the new name the next time they are saved.` : undefined"
    >
      <template #body>
        <UFormField
          label="Name of business function"
          required
          :error="renameError ?? undefined"
        >
          <UInput
            v-model="newName"
            class="w-full"
            :maxlength="255"
            autofocus
            @keydown.enter.prevent="saveName"
          />
        </UFormField>
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton
            color="neutral"
            variant="outline"
            label="Cancel"
            @click="renaming = null"
          />
          <UButton
            label="Rename"
            icon="i-lucide-check"
            :loading="savingName"
            :disabled="!newName.trim()"
            @click="saveName"
          />
        </div>
      </template>
    </UModal>
  </AppPage>
</template>

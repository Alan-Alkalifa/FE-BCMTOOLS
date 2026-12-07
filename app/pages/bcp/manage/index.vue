<script setup lang="ts">
import type { TableColumn, DropdownMenuItem } from '@nuxt/ui'
import type { BcpEligible, BcpListQuery, BcpPlan, BcpPlanSummary } from '~/composables/useBcp'

/**
 * BCP › Manage, as SCCA Manage: the BCPs of the Groups the user coordinates (drafts, and those in
 * approval, final or invalid to read, D49). Above them, Waiting to start: the Groups whose latest
 * final BIA has a business critical function and no BCP yet (as the production BIANCA's "Waiting
 * For Submission Task"). A BCP only starts from a final BIA (template ver.23 Bab 4, Lampiran 14),
 * so Create BCP there is the only way to make one; a final BCP is renewed from its row (7 Dec 2026).
 */
definePageMeta({ permission: 'bcp.access' })

const { can } = useAuth()
// BCM Admin (bcp.manage_all) starts and edits any Group's BCP, beside its coordinator.
const managesAll = computed(() => can('bcp.manage_all'))
const canCreate = computed(() => can('bcp.create', 'bcp.manage_all'))
const pageDescription = computed(() => [
  managesAll.value ? 'Every Group\'s BCP' : 'The BCPs of the Groups you coordinate',
  ': start one from Waiting to start, fill in its tabs following the steps shown in it, then submit it for approval. A final BCP stays here and is renewed from its row.',
].join(''))
const route = useRoute()
const router = useRouter()
const toast = useToast()
const confirm = useConfirm()
const perPage = useRowsPerPage()
const { query: sortQuery, header: sortable } = useTableSort(['updated_at'])

const query = computed<BcpListQuery>(() => ({
  q: typeof route.query.q === 'string' && route.query.q.trim() ? route.query.q.trim() : undefined,
  directorate: typeof route.query.directorate === 'string' && route.query.directorate ? route.query.directorate : undefined,
  sub_directorate: typeof route.query.sub_directorate === 'string' && route.query.sub_directorate ? route.query.sub_directorate : undefined,
  sync: route.query.sync === 'needed' ? 'needed' : undefined,
  page: Math.max(1, Number(route.query.page) || 1),
  per_page: perPage.value,
  ...sortQuery.value,
}))

const search = ref(query.value.q ?? '')
watch(() => route.query.q, () => {
  search.value = query.value.q ?? ''
})
let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(search, (value) => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    const next = value.trim()
    if (next === (query.value.q ?? '')) return
    router.replace({ query: { ...route.query, q: next || undefined, page: undefined } })
  }, 300)
})
onBeforeUnmount(() => clearTimeout(searchTimer))

const { data, status, error, refresh } = useBcpPlans(query)
const eligible = useBcpEligible()
const showSkeleton = useDelayedLoading(() => status.value === 'pending' && !data.value)

const directorateFilter = computed<string>({
  get: () => query.value.directorate ?? 'all',
  set: (value) => router.replace({ query: { ...route.query, directorate: value === 'all' ? undefined : value, page: undefined } }),
})
const directorateItems = computed(() => {
  const names = new Set((data.value?.items ?? []).map((row) => row.directorate).filter((name): name is string => !!name))
  if (query.value.directorate) names.add(query.value.directorate)
  return [{ label: 'All directorates', value: 'all' }, ...[...names].sort().map((name) => ({ label: name, value: name }))]
})
const subDirectorateFilter = computed<string>({
  get: () => query.value.sub_directorate ?? 'all',
  set: (value) => router.replace({ query: { ...route.query, sub_directorate: value === 'all' ? undefined : value, page: undefined } }),
})
const subDirectorateItems = computed(() => {
  const names = new Set((data.value?.items ?? []).map((row) => row.sub_directorate).filter((name): name is string => !!name))
  if (query.value.sub_directorate) names.add(query.value.sub_directorate)
  return [{ label: 'All sub directorates', value: 'all' }, ...[...names].sort().map((name) => ({ label: name, value: name }))]
})
const syncFilter = computed<string>({
  get: () => query.value.sync ?? 'all',
  set: (value) => router.replace({ query: { ...route.query, sync: value === 'all' ? undefined : value, page: undefined } }),
})
const SYNC_ITEMS = [
  { label: 'All sync states', value: 'all' },
  { label: 'Needs sync', value: 'needed' },
]
const filtered = computed(() => !!(query.value.q || query.value.directorate || query.value.sub_directorate || query.value.sync))
function clearFilters() {
  search.value = ''
  router.replace({ query: {} })
}

function column(key: string, label: string, cls = ''): TableColumn<BcpPlanSummary> {
  return { accessorKey: key, header: sortable(label, key), meta: { class: { th: cls, td: cls } } }
}
const columns: TableColumn<BcpPlanSummary>[] = [
  column('ref_no', 'Current BCP ref. no.', 'min-w-36'),
  column('name', 'BCP name', 'min-w-40'),
  column('org_group', 'Group', 'min-w-40'),
  column('directorate', 'Directorate', 'min-w-40'),
  { accessorKey: 'sub_directorate', header: 'Sub directorate', meta: { class: { th: 'min-w-40', td: 'min-w-40' } } },
  { accessorKey: 'status', header: 'Status', meta: { class: { th: 'min-w-24', td: 'min-w-24' } } },
  column('bia_ref_no', 'Source BIA ref. no.', 'min-w-36'),
  { accessorKey: 'bia_version', header: 'BIA version', meta: { class: { th: 'text-right', td: 'text-right' } } },
  { accessorKey: 'doc_version', header: 'BCP version', meta: { class: { th: 'text-right', td: 'text-right' } } },
  { accessorKey: 'critical', header: 'Critical functions', meta: { class: { th: 'text-right', td: 'text-right' } } },
  { accessorKey: 'coordinator', header: 'Coordinator', meta: { class: { th: 'min-w-36', td: 'min-w-36' } } },
  { accessorKey: 'config_code', header: 'Config version' },
  { accessorKey: 'submitted_by', header: 'Submitted by', meta: { class: { th: 'min-w-36', td: 'min-w-36' } } },
  { accessorKey: 'submitted_at', header: 'Submitted at', meta: { class: { th: 'min-w-32', td: 'min-w-32' } } },
  { accessorKey: 'next_step', header: 'Next step', meta: { class: { th: 'min-w-32', td: 'min-w-32' } } },
  column('updated_at', 'Last saved', 'min-w-32'),
  { id: 'actions', header: '' },
]
function rowActions(row: BcpPlanSummary): DropdownMenuItem[] {
  const items: DropdownMenuItem[] = [{ label: 'Open', icon: 'i-lucide-folder-open', to: bcpPath('manage', row.id) }]
  if (row.renewal) {
    items.push({ label: `Open renewal ${row.renewal.ref_no}`, icon: 'i-lucide-file-clock', to: bcpPath('manage', row.renewal.id) })
  }
  if (row.can_renew) {
    items.push({ label: 'Start renewal', icon: 'i-lucide-refresh-ccw', disabled: busy.value !== null, onSelect: () => renew(row) })
  }
  if (row.can_discard) {
    items.push({ label: 'Discard renewal', icon: 'i-lucide-trash-2', color: 'error', disabled: busy.value !== null, onSelect: () => discard(row) })
  }
  return items
}
function openRow(_event: Event, row: { original: BcpPlanSummary }) {
  navigateTo(bcpPath('manage', row.original.id))
}

const creating = ref<number | null>(null)
async function create(item: BcpEligible) {
  const ok = await confirm({
    title: `Create the BCP of ${item.org_group || 'this Group'}?`,
    description: `It starts from ${item.bia_ref_no || 'the Group\'s final BIA'}, final on ${formatDate(item.finalised_at) || '—'}, with ${item.critical} business critical function${item.critical === 1 ? '' : 's'} of ${item.functions}. You can sync it later if a newer BIA becomes final.`,
    confirmLabel: 'Create BCP',
  })
  if (!ok) return
  creating.value = item.bia_id
  try {
    const plan = await bcpApi.create(item.bia_id)
    toast.add({ title: `${plan.ref_no} created`, description: 'Check the summary of the BIA, then fill in each condition.', color: 'success', icon: 'i-lucide-circle-check' })
    await navigateTo(bcpPath('manage', plan.id))
  } catch (failure) {
    toast.add({ title: bcpErrorText(failure), color: 'error', icon: 'i-lucide-circle-alert', duration: 10000 })
    void eligible.refresh()
  } finally {
    creating.value = null
  }
}

/** The BCP whose renewal is being started or discarded. */
const busy = ref<number | null>(null)
async function latestRevision(row: BcpPlanSummary): Promise<number> {
  return row.revision ?? (await $fetch<BcpPlan>(`/api/bcp/plans/${row.id}`)).revision
}
async function renew(row: BcpPlanSummary) {
  const ok = await confirm({
    title: `Start the renewal of ${row.ref_no}?`,
    description: `A new draft BCP, version ${row.doc_version + 1}.0, is made with a copy of everything in ${row.ref_no}. ${row.ref_no} stays in force until the renewal is final.`,
    confirmLabel: 'Start renewal',
  })
  if (!ok) return
  busy.value = row.id
  try {
    const plan = await bcpApi.renew(row.id, await latestRevision(row))
    toast.add({ title: `${plan.ref_no} started`, description: `The renewal of ${row.ref_no}. Update what changed, write the summary of changes, then submit it.`, color: 'success', icon: 'i-lucide-circle-check' })
    await navigateTo(bcpPath('manage', plan.id))
  } catch (failure) {
    toast.add({ title: bcpErrorText(failure), color: 'error', icon: 'i-lucide-circle-alert', duration: 10000 })
    void refresh()
  } finally {
    busy.value = null
  }
}
async function discard(row: BcpPlanSummary) {
  const ok = await confirm({
    title: `Discard the renewal ${row.ref_no}?`,
    description: `What was changed in it is not kept for a next renewal. ${row.renewal_of?.ref_no ?? 'The final BCP'} stays in force.`,
    confirmLabel: 'Discard renewal',
    destructive: true,
  })
  if (!ok) return
  busy.value = row.id
  try {
    await bcpApi.discardRenewal(row.id, await latestRevision(row))
    toast.add({ title: `${row.ref_no} discarded`, color: 'success', icon: 'i-lucide-circle-check' })
  } catch (failure) {
    toast.add({ title: bcpErrorText(failure), color: 'error', icon: 'i-lucide-circle-alert', duration: 10000 })
  } finally {
    busy.value = null
    void refresh()
  }
}
</script>

<template>
  <AppPage
    title="Manage BCPs"
    icon="i-lucide-list-checks"
    :description="pageDescription"
    :crumbs="[{ label: 'BCP' }, { label: 'Manage' }]"
  >
    <div class="space-y-6">
      <UCard
        v-if="canCreate"
        :ui="{ body: 'p-0 sm:p-0' }"
      >
        <template #header>
          <h2 class="font-semibold text-highlighted">
            Waiting to start
          </h2>
          <p class="mt-1 text-sm text-muted">
            {{ managesAll ? 'Groups' : 'Groups you coordinate' }} whose latest final BIA has a business critical function and no BCP yet.
          </p>
        </template>
        <p
          v-if="eligible.status.value === 'pending' && !eligible.data.value"
          class="px-4 py-6 text-sm text-muted"
        >
          Loading the Groups waiting to start…
        </p>
        <div
          v-else-if="!eligible.data.value?.items.length"
          class="px-4 py-6 text-sm text-muted"
        >
          <p class="font-medium text-highlighted">
            No Group is waiting to start a BCP.
          </p>
          <p class="mt-1">
            A Group shows here once its BIA is final with a business critical function and it has no BCP yet. A Group with a final BCP renews it from its row below.
          </p>
        </div>
        <div
          v-else
          class="overflow-x-auto"
        >
          <table class="w-full min-w-[48rem] text-sm">
            <caption class="sr-only">
              Groups waiting to start their BCP
            </caption>
            <thead class="bg-muted text-left text-xs uppercase text-muted">
              <tr>
                <th class="px-4 py-2">
                  Group
                </th>
                <th class="px-3 py-2">
                  Source BIA ref. no.
                </th>
                <th class="px-3 py-2">
                  Final on
                </th>
                <th class="px-3 py-2 text-right">
                  Critical functions
                </th>
                <th class="px-4 py-2" />
              </tr>
            </thead>
            <tbody class="divide-y divide-default">
              <tr
                v-for="item in eligible.data.value.items"
                :key="item.bia_id"
              >
                <td class="px-4 py-2">
                  <p class="font-medium text-highlighted">
                    {{ item.org_group || '—' }}
                  </p>
                  <p class="text-xs text-muted">
                    {{ [item.directorate, item.sub_directorate].filter(Boolean).join(' › ') || '—' }}
                  </p>
                </td>
                <td class="px-3 py-2 font-mono text-xs">
                  {{ item.bia_ref_no || '—' }}
                </td>
                <td class="px-3 py-2">
                  {{ formatDate(item.finalised_at) || '—' }}
                </td>
                <td class="px-3 py-2 text-right tabular-nums">
                  {{ item.critical }} of {{ item.functions }}
                </td>
                <td class="px-4 py-2 text-right">
                  <UButton
                    size="sm"
                    color="neutral"
                    variant="outline"
                    icon="i-lucide-file-plus"
                    label="Create BCP"
                    :aria-label="`Create BCP for ${item.org_group}`"
                    :loading="creating === item.bia_id"
                    :disabled="creating !== null"
                    @click="create(item)"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </UCard>

      <SkeletonTable
        v-if="showSkeleton"
        toolbar
        :columns="12"
        label="Loading BCPs"
      />

      <UAlert
        v-else-if="error"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        title="Could not load the BCPs"
        :description="error.message"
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
              placeholder="Group, BCP name or ref. no."
              class="w-full"
              aria-label="Search by group, BCP name or ref. no."
            />
          </template>
          <USelectMenu
            v-model="directorateFilter"
            value-key="value"
            :items="directorateItems"
            :search-input="false"
            class="w-56"
            aria-label="Filter by directorate"
          />
          <USelectMenu
            v-model="subDirectorateFilter"
            value-key="value"
            :items="subDirectorateItems"
            :search-input="false"
            class="w-56"
            aria-label="Filter by sub directorate"
          />
          <USelectMenu
            v-model="syncFilter"
            value-key="value"
            :items="SYNC_ITEMS"
            :search-input="false"
            class="w-44"
            aria-label="Filter by sync"
          />
        </ListFilterBar>
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-default px-4 py-2">
          <p class="text-sm text-muted">
            {{ data?.total ?? 0 }} BCP{{ data?.total === 1 ? '' : 's' }}
          </p>
          <UButton
            :to="bcpManageExportUrl(query)"
            external
            download
            color="neutral"
            variant="outline"
            size="sm"
            icon="i-lucide-file-spreadsheet"
            label="Export to Excel"
            :disabled="!data?.total"
          />
        </div>

        <UTable
          :data="data?.items ?? []"
          :columns="columns"
          :loading="status === 'pending'"
          class="cursor-pointer"
          :ui="{ th: 'first:ps-4 last:pe-4 whitespace-nowrap', td: 'first:ps-4 last:pe-4' }"
          :on-select="openRow"
        >
          <template #ref_no-cell="{ row }">
            <span class="font-mono text-xs">{{ row.original.ref_no }}</span>
          </template>
          <template #name-cell="{ row }">
            <NuxtLink
              :to="bcpPath('manage', row.original.id)"
              class="font-medium text-primary hover:underline"
            >
              {{ row.original.name }}
            </NuxtLink>
          </template>
          <template #org_group-cell="{ row }">
            {{ row.original.org_group || '—' }}
          </template>
          <template #directorate-cell="{ row }">
            {{ row.original.directorate || '—' }}
          </template>
          <template #status-cell="{ row }">
            <div class="flex flex-wrap items-center gap-1">
              <StatusBadge
                :scale="bcpStatus"
                :value="bcpStatusKey(row.original)"
                size="sm"
              />
              <UBadge
                v-if="row.original.renewal_of"
                color="info"
                variant="subtle"
                size="sm"
                icon="i-lucide-refresh-ccw"
                :label="`Renews ${row.original.renewal_of.ref_no}`"
              />
              <UBadge
                v-if="row.original.renewal"
                color="info"
                variant="subtle"
                size="sm"
                icon="i-lucide-file-clock"
                label="Being renewed"
              />
              <UBadge
                v-if="row.original.no_longer_required"
                color="warning"
                variant="subtle"
                size="sm"
                icon="i-lucide-triangle-alert"
                label="No longer required"
              />
              <UBadge
                v-if="row.original.needs_sync"
                color="warning"
                variant="subtle"
                size="sm"
                icon="i-lucide-refresh-cw"
                label="Needs sync"
              />
            </div>
          </template>
          <template #sub_directorate-cell="{ row }">
            {{ row.original.sub_directorate || '—' }}
          </template>
          <template #bia_version-cell="{ row }">
            <span class="tabular-nums">{{ row.original.bia_version ?? '—' }}</span>
          </template>
          <template #doc_version-cell="{ row }">
            <span class="tabular-nums">{{ row.original.doc_version }}</span>
          </template>
          <template #submitted_by-cell="{ row }">
            {{ row.original.submitted_by || '—' }}
          </template>
          <template #submitted_at-cell="{ row }">
            {{ formatDateTime(row.original.submitted_at) || '—' }}
          </template>
          <template #bia_ref_no-cell="{ row }">
            <span class="font-mono text-xs">{{ row.original.bia_ref_no || '—' }}</span>
          </template>
          <template #critical-cell="{ row }">
            <span class="tabular-nums">{{ row.original.critical }}</span>
          </template>
          <template #coordinator-cell="{ row }">
            {{ row.original.coordinator || '—' }}
          </template>
          <template #next_step-cell="{ row }">
            <span
              class="text-sm"
              :class="row.original.needs_sync || row.original.revision_state ? 'text-warning' : 'text-muted'"
            >{{ row.original.next_step }}</span>
          </template>
          <template #updated_at-cell="{ row }">
            {{ formatDateTime(row.original.updated_at) || '—' }}
          </template>
          <template #actions-cell="{ row }">
            <UDropdownMenu
              :items="rowActions(row.original)"
              :content="{ align: 'end' }"
            >
              <UButton
                color="neutral"
                variant="ghost"
                icon="i-lucide-ellipsis-vertical"
                :aria-label="`Actions for ${row.original.ref_no} (${row.original.name})`"
                @click.stop
              />
            </UDropdownMenu>
          </template>
        </UTable>

        <div
          v-if="data && !data.items.length"
          class="py-10 text-center"
        >
          <p class="text-sm text-muted">
            {{ filtered ? 'No BCPs match these filters.' : canCreate ? 'You have no BCPs yet. Start one from Waiting to start above.' : 'You have no BCPs yet.' }}
          </p>
        </div>

        <TablePagination
          v-if="data"
          v-model:per-page="perPage"
          page-sizes
          :page="data.page"
          :total="data.total"
          :to="(page) => ({ query: { ...route.query, page } })"
          label="BCPs"
        />
      </UCard>
    </div>
  </AppPage>
</template>

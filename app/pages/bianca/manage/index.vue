<script setup lang="ts">
import type { TableColumn, DropdownMenuItem } from '@nuxt/ui'
import type { BiancaSummary, BiancaListQuery } from '~/composables/useBianca'

definePageMeta({ permission: 'bianca.access' })

const { can } = useAuth()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const perPage = useRowsPerPage()

/**
 * Manage is for drafts (including the ones returned for changes or flagged Need Update): yours,
 * and your Group's to read. Submitted and final BIAs are in Monitoring; the ones you sign off are in Approval.
 */
const { query: sortQuery, header: sortable } = useTableSort(['updated_at'])
const pick = <T extends string>(value: unknown, allowed: readonly T[]) =>
  (typeof value === 'string' && (allowed as readonly string[]).includes(value) ? value as T : undefined)
const cancelledOnly = computed(() => route.query.state === 'cancelled')
const query = computed<BiancaListQuery>(() => ({
  q: typeof route.query.q === 'string' && route.query.q.trim() ? route.query.q.trim() : undefined,
  status: cancelledOnly.value ? 'cancelled' : 'draft',
  scope: 'manage',
  role: pick(route.query.role, ['owner', 'group'] as const),
  state: pick(route.query.state, ['new', 'renewal', 'returned'] as const),
  input_method: pick(route.query.input, ['web', 'excel'] as const),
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

/** A filter kept in the address (`key`), "all" when not set. */
function filterModel(key: string) {
  return computed<string>({
    get: () => (typeof route.query[key] === 'string' ? String(route.query[key]) : 'all'),
    set: (value) => router.replace({ query: { ...route.query, [key]: value === 'all' ? undefined : value, page: undefined } }),
  })
}
const roleFilter = filterModel('role')
const stateFilter = filterModel('state')
const inputFilter = filterModel('input')
const roleItems = [
  { label: 'Mine and my Group\'s', value: 'all' },
  { label: 'Mine', value: 'owner' },
  { label: 'My Group\'s (view)', value: 'group' },
]
const stateItems = [
  { label: 'All drafts', value: 'all' },
  { label: 'New', value: 'new' },
  { label: 'Renewals', value: 'renewal' },
  { label: 'Returned for changes', value: 'returned' },
  { label: 'Cancelled', value: 'cancelled' },
]
const inputItems = [
  { label: 'Web and Excel', value: 'all' },
  { label: 'Web form', value: 'web' },
  { label: 'Excel upload', value: 'excel' },
]
const filtered = computed(() => !!(query.value.q || query.value.role || query.value.state || query.value.input_method))
function clearFilters() {
  search.value = ''
  router.replace({ query: {} })
}

const { data, status, error, refresh } = useBiancaAssessments(query)
// The tab stays open in the background: coming back to it shows BIAs made or saved since.
onActivated(() => {
  if (data.value) refresh()
})
const showSkeleton = useDelayedLoading(() => status.value === 'pending' && !data.value)
const uploading = ref(false)

interface NeedUpdateItem {
  id: number
  ref_no: string | null
  needs_update_reason?: string | null
  update_draft?: { id: number, ref_no: string, status: string } | null
  group: { name: string }
}
const { data: needUpdateData, refresh: refreshNeedUpdate } = useFetch<{ items: NeedUpdateItem[] }>(
  '/api/bianca/monitoring/assessments',
  { query: { state: 'need_update', per_page: 5 }, server: false },
)
const pendingNeedUpdates = computed(() => (needUpdateData.value?.items ?? []).filter((item) => !item.update_draft))
const startingUpdateId = ref<number | null>(null)
async function startUpdateFromManage(item: NeedUpdateItem) {
  if (startingUpdateId.value) return
  startingUpdateId.value = item.id
  try {
    const draft = await biancaApi.startUpdate(item.id)
    await Promise.all([refresh(), refreshNeedUpdate()])
    toast.add({
      title: `${draft.ref_no || 'Update draft'} created`,
      description: 'Update the organization and coordinator details, then submit for approval.',
      color: 'warning',
      icon: 'i-lucide-refresh-cw',
    })
    await navigateTo(biancaPath(draft.id))
  } catch (err) {
    toast.add({
      title: 'Could not start BIA update',
      description: apiErrorMessage(err),
      color: 'error',
      icon: 'i-lucide-circle-alert',
    })
  } finally {
    startingUpdateId.value = null
  }
}

function column(key: string, label: string, cls = '', sortKey?: string): TableColumn<BiancaSummary> {
  return {
    accessorKey: key,
    header: sortKey ? sortable(label, sortKey) : label,
    meta: { class: { th: cls, td: cls } },
  }
}
const columns: TableColumn<BiancaSummary>[] = [
  column('ref_no', 'Ref no', 'min-w-32', 'ref_no'),
  column('org_group', 'Group', 'min-w-40', 'org_group'),
  column('sub_directorate', 'Sub directorate', 'min-w-36'),
  column('directorate', 'Directorate', 'min-w-36'),
  column('status', 'Status', 'min-w-28'),
  column('my_role', 'My role', 'min-w-32'),
  column('renewal_of', 'Renews', 'min-w-32'),
  column('due_date', 'Renewal date', 'min-w-32'),
  column('functions', 'Functions', 'text-right'),
  column('input_method', 'Input', 'min-w-28'),
  column('created_by', 'Owner', 'min-w-36'),
  column('next_step', 'Next step', 'min-w-40'),
  column('updated_at', 'Last saved', 'min-w-36', 'updated_at'),
  { id: 'actions', header: '' },
]
const ROLE_LABEL = { owner: 'Owner', group: 'Group (view)' } as const
const TONE = { error: 'font-medium text-error', warning: 'font-medium text-warning', neutral: 'text-muted' } as const

// Manage lists drafts: a draft is printed from its report (no PDF or Excel export).
function rowActions(row: BiancaSummary): DropdownMenuItem[] {
  return [
    { label: 'Open', icon: 'i-lucide-folder-open', to: biancaPath(row.id) },
    { label: 'View or print the report', icon: 'i-lucide-printer', to: biancaReportPath(row.id) },
  ]
}

function openRow(_event: Event, row: { original: BiancaSummary }) {
  navigateTo(biancaPath(row.original.id))
}

function onImported(assessment: { id: number }) {
  return navigateTo(biancaPath(assessment.id))
}
</script>

<template>
  <AppPage
    title="Manage BIA"
    icon="i-lucide-list-checks"
    description="Your BIA drafts and your Group's (to read), including returned or Need Update drafts, until they are submitted. Submitted and final BIAs are in Monitoring; the ones you sign off are in Approval."
    :crumbs="[{ label: 'BIA' }, { label: 'Manage' }]"
  >
    <template #actions>
      <template v-if="can('bianca.create')">
        <UButton
          color="neutral"
          variant="outline"
          icon="i-lucide-file-spreadsheet"
          label="Upload Excel"
          @click="uploading = true"
        />
        <UButton
          to="/bianca/manage/new"
          icon="i-lucide-plus"
          label="New assessment"
        />
      </template>
    </template>

    <BiancaWindowStatus class="mb-6" />

    <UAlert
      v-if="pendingNeedUpdates.length > 0"
      class="mb-6"
      color="warning"
      variant="subtle"
      icon="i-lucide-refresh-cw"
      :title="`${pendingNeedUpdates.length} Final BIA${pendingNeedUpdates.length === 1 ? '' : 's'} flagged as Need Update`"
      :description="pendingNeedUpdates[0]?.needs_update_reason || 'An organization structure change requires updating the unit or coordinator details on this BIA.'"
    >
      <template #actions>
        <UButton
          v-if="can('bianca.create')"
          color="warning"
          variant="solid"
          size="xs"
          icon="i-lucide-refresh-cw"
          :label="`Update ${pendingNeedUpdates[0]?.ref_no || 'BIA'}`"
          :loading="startingUpdateId === pendingNeedUpdates[0]?.id"
          :disabled="startingUpdateId !== null"
          @click="startUpdateFromManage(pendingNeedUpdates[0]!)"
        />
        <UButton
          :to="`/bianca/monitoring/${pendingNeedUpdates[0]?.id}`"
          color="neutral"
          variant="outline"
          size="xs"
          label="Review in Monitoring"
        />
      </template>
    </UAlert>

    <SkeletonTable
      v-if="showSkeleton"
      toolbar
      :columns="13"
      label="Loading BIAs"
    />

    <UAlert
      v-else-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Could not load BIAs"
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
            placeholder="Ref. no., group or directorate"
            class="w-full"
            aria-label="Search by ref. no., group or directorate"
          />
        </template>
        <USelectMenu
          v-model="roleFilter"
          value-key="value"
          :items="roleItems"
          :search-input="false"
          class="w-48"
          aria-label="Filter by whose draft"
        />
        <USelectMenu
          v-model="stateFilter"
          value-key="value"
          :items="stateItems"
          :search-input="false"
          class="w-48"
          aria-label="Filter by kind of draft"
        />
        <USelectMenu
          v-model="inputFilter"
          value-key="value"
          :items="inputItems"
          :search-input="false"
          class="w-40"
          aria-label="Filter by input"
        />
      </ListFilterBar>

      <UTable
        :data="data?.items ?? []"
        :columns="columns"
        :loading="status === 'pending'"
        class="cursor-pointer"
        :ui="{ th: 'first:ps-4 last:pe-4 whitespace-nowrap', td: 'first:ps-4 last:pe-4' }"
        :on-select="openRow"
      >
        <template #ref_no-cell="{ row }">
          <NuxtLink
            :to="biancaPath(row.original.id)"
            class="font-mono text-xs font-medium text-primary hover:underline"
          >
            {{ row.original.ref_no || '—' }}
          </NuxtLink>
        </template>
        <template #status-cell="{ row }">
          <StatusBadge
            :scale="biancaStatus"
            :value="biancaStatusKey(row.original)"
            size="sm"
          />
        </template>
        <template #my_role-cell="{ row }">
          <UBadge
            v-if="row.original.my_role === 'group'"
            color="neutral"
            variant="subtle"
            size="sm"
            icon="i-lucide-eye"
            :label="ROLE_LABEL.group"
          />
          <span v-else>{{ ROLE_LABEL.owner }}</span>
        </template>
        <template #renewal_of-cell="{ row }">
          <NuxtLink
            v-if="row.original.renewal_of"
            :to="biancaPath(row.original.renewal_of.id)"
            class="font-mono text-xs text-primary hover:underline"
            @click.stop
          >
            {{ row.original.renewal_of.ref_no }}
          </NuxtLink>
          <span
            v-else
            class="text-muted"
          >—</span>
        </template>
        <template #due_date-cell="{ row }">
          {{ formatDate(row.original.due_date) || '—' }}
        </template>
        <template #functions-cell="{ row }">
          <span class="tabular-nums">{{ row.original.functions }}</span>
        </template>
        <template #next_step-cell="{ row }">
          <UBadge
            v-if="row.original.window_phase === 'closed'"
            color="error"
            variant="subtle"
            size="sm"
            icon="i-lucide-calendar-x"
            label="Window closed"
            :title="`Read only since ${formatDate(row.original.edit_until)}: opens again in the next window or with a BCM window exception.`"
          />
          <template v-else>
            <span
              class="text-sm"
              :class="TONE[row.original.next_tone ?? 'neutral']"
            >{{ row.original.next_step || '—' }}</span>
            <p
              v-if="row.original.window_phase && row.original.edit_until"
              class="mt-0.5 text-xs"
              :class="row.original.window_phase === 'grace' ? 'text-warning' : 'text-muted'"
              :title="row.original.window_phase === 'grace' ? 'Its assessment window has closed: these are the grace days.' : 'Submit before this date.'"
            >
              Submit by {{ formatDate(row.original.edit_until) }}
            </p>
          </template>
        </template>
        <template #input_method-cell="{ row }">
          {{ BIANCA_INPUT_METHOD[row.original.input_method] }}
        </template>
        <template #created_by-cell="{ row }">
          {{ row.original.created_by || '—' }}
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
              :aria-label="`Actions for ${row.original.ref_no}`"
              @click.stop
            />
          </UDropdownMenu>
        </template>
        <!-- No drafts: the table's own empty row says why and offers New assessment -->
        <template #empty>
          <div class="py-10 text-center">
            <p class="text-sm text-muted">
              {{ filtered ? 'No drafts match these filters.' : 'You have no drafts. Create a BIA on the web, upload the Excel template, or start a renewal from a final BIA.' }}
            </p>
            <UButton
              v-if="can('bianca.create') && !filtered"
              class="mt-3"
              to="/bianca/manage/new"
              icon="i-lucide-plus"
              label="New assessment"
            />
          </div>
        </template>
      </UTable>

      <TablePagination
        v-if="data"
        v-model:per-page="perPage"
        page-sizes
        :page="data.page"
        :total="data.total"
        :to="(page) => ({ query: { ...route.query, page } })"
        label="Drafts"
      />
    </UCard>

    <BiancaUploadDialog
      v-model:open="uploading"
      @saved="onImported"
    />
  </AppPage>
</template>

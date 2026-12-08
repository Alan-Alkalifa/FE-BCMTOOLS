<script setup lang="ts">
import type { TableColumn, DropdownMenuItem } from '@nuxt/ui'
import type { SccaAssessmentSummary, SccaListQuery } from '~/composables/useScca'

definePageMeta({ permission: 'scca.access' })

const { can } = useAuth()

const route = useRoute()
const router = useRouter()

const perPage = useRowsPerPage()

function asCategory(value: unknown): SccaCategory | undefined {
  return typeof value === 'string' && SCCA_CATEGORIES.includes(value as SccaCategory)
    ? value as SccaCategory
    : undefined
}

const { query: sortQuery, header: sortable, isSorted, sorting } = useTableSort(['due_date', 'updated_at'], { ariaSort: true })

/** Manage is for drafts (including rejected ones). Submitted SCCAs live in Approval and Monitoring. */
const query = computed<SccaListQuery>(() => ({
  q: typeof route.query.q === 'string' && route.query.q.trim() ? route.query.q.trim() : undefined,
  category: asCategory(route.query.category),
  reason: typeof route.query.reason === 'string' && route.query.reason ? route.query.reason : undefined,
  status: 'draft',
  mine: '1' as const,
  page: Math.max(1, Number(route.query.page) || 1),
  per_page: perPage.value,
  ...sortQuery.value,
}))

const search = ref(query.value.q ?? '')
const categoryFilter = ref<SccaCategory | 'all'>(query.value.category ?? 'all')

watch(
  () => [route.query.q, route.query.category],
  () => {
    search.value = query.value.q ?? ''
    categoryFilter.value = query.value.category ?? 'all'
  },
)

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

watch(categoryFilter, (value) => {
  const next = value === 'all' ? undefined : value
  if (next === query.value.category) return
  router.replace({ query: { ...route.query, category: next, page: undefined } })
})

const { data: config } = useSccaConfig()
const reasonFilter = computed<string>({
  get: () => query.value.reason ?? 'all',
  set: (value) => router.replace({ query: { ...route.query, reason: value === 'all' ? undefined : value, page: undefined } }),
})
const reasonItems = computed(() => [{ label: 'All reasons', value: 'all' }, ...sccaListOptions(config.value, 'assessment_reason')])
const filtered = computed(() => !!(query.value.q || query.value.category || query.value.reason))
function clearFilters() {
  search.value = ''
  categoryFilter.value = 'all'
  router.replace({ query: {} })
}

const { data, status, error, refresh } = useSccaAssessments(query)
const showSkeleton = useDelayedLoading(() => status.value === 'pending' && !data.value)

function column(key: string, label: string, cls = ''): TableColumn<SccaAssessmentSummary> {
  return { accessorKey: key, header: sortable(label, key), enableSorting: isSorted(key), meta: { class: { th: cls, td: cls } } }
}
// A computed list: the sorted column is the one marked `enableSorting`, so only its header gets `aria-sort`.
const columns = computed<TableColumn<SccaAssessmentSummary>[]>(() => [
  column('ref_no', 'Current SCCA ref. no.', 'min-w-40'),
  column('application_name', 'Application name', 'min-w-40'),
  column('application_code', 'Application code', 'min-w-32'),
  column('status', 'Status', 'min-w-28'),
  column('assessment_reason', 'Assessment reason', 'min-w-36'),
  column('renews', 'Renews SCCA ref. no.', 'min-w-40'),
  { accessorKey: 'my_role', header: 'My role', meta: { class: { th: 'min-w-32', td: 'min-w-32' } } },
  column('assessor', 'Assessor', 'min-w-36'),
  column('computed_category', 'Category so far', 'min-w-32'),
  column('due_date', 'Renewal date', 'min-w-32'),
  { accessorKey: 'next_step', header: 'Next step', meta: { class: { th: 'min-w-36', td: 'min-w-36' } } },
  column('updated_at', 'Last saved', 'min-w-32'),
  { id: 'actions', header: '' },
])
const ROLE_LABEL = { assessor: 'Assessor', contributor: 'Contributor', directorate: 'Directorate (view)' } as const

function rowActions(row: SccaAssessmentSummary): DropdownMenuItem[] {
  return [
    { label: 'Open', icon: 'i-lucide-folder-open', to: sccaPath('manage', row.id) },
    { label: 'View report', icon: 'i-lucide-file-text', to: sccaPath('manage', row.id, 'report') },
  ]
}

const categoryItems = [
  { label: 'All categories', value: 'all' as const },
  ...SCCA_CATEGORIES.map((category) => ({ label: sccaCategory[category].label, value: category })),
]

function openRow(_event: Event, row: { original: SccaAssessmentSummary }) {
  navigateTo(sccaPath('manage', row.original.id))
}
</script>

<template>
  <AppPage
    title="Manage SCCAs"
    icon="i-lucide-list-checks"
    description="Your drafts: the SCCAs you assess or contribute to, until you submit them. Submitted and final SCCAs are in Monitoring; the ones you sign off are in Approval."
    :crumbs="[{ label: 'SCCA' }, { label: 'Manage' }]"
  >
    <template #actions>
      <UButton
        v-if="can('scca.create')"
        to="/scca/manage/new"
        icon="i-lucide-plus"
        label="New assessment"
      />
    </template>

    <SccaWindowStatus class="mb-6" />

    <SkeletonTable
      v-if="showSkeleton"
      toolbar
      :columns="12"
      label="Loading assessments"
    />

    <UAlert
      v-else-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Could not load assessments"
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
            placeholder="Application, code or ref. no."
            class="w-full"
            aria-label="Search by name, code, or ref. no."
          />
        </template>
        <USelectMenu
          v-model="categoryFilter"
          value-key="value"
          :items="categoryItems"
          :search-input="false"
          class="w-44"
          aria-label="Filter by category"
        />
        <USelectMenu
          v-model="reasonFilter"
          value-key="value"
          :items="reasonItems"
          :search-input="false"
          class="w-44"
          aria-label="Filter by reason"
        />
      </ListFilterBar>
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-default px-4 py-2">
        <p class="text-sm text-muted">
          {{ data?.total ?? 0 }} draft{{ data?.total === 1 ? '' : 's' }}
        </p>
        <UButton
          :to="sccaManageExportUrl(query)"
          external
          download
          color="neutral"
          variant="outline"
          icon="i-lucide-file-spreadsheet"
          label="Export to Excel"
        />
      </div>

      <UTable
        :data="data?.items ?? []"
        :columns="columns"
        :sorting="sorting"
        :sorting-options="SERVER_SORTING"
        caption="SCCAs you assess or contribute to"
        role="region"
        aria-label="SCCAs you assess or contribute to"
        tabindex="0"
        :loading="status === 'pending'"
        class="cursor-pointer"
        :ui="{ th: 'first:ps-4 last:pe-4 whitespace-nowrap', td: 'first:ps-4 last:pe-4' }"
        :on-select="openRow"
      >
        <template #ref_no-cell="{ row }">
          <span class="font-mono text-xs">{{ row.original.ref_no || '—' }}</span>
        </template>
        <template #application_name-cell="{ row }">
          <NuxtLink
            :to="sccaPath('manage', row.original.id)"
            class="font-medium text-primary hover:underline"
          >
            {{ row.original.application_name }}
          </NuxtLink>
        </template>
        <template #application_code-cell="{ row }">
          <span class="font-mono text-xs">{{ row.original.application_code || '—' }}</span>
        </template>
        <template #assessment_reason-cell="{ row }">
          {{ reasonLabel(row.original.assessment_reason) || '—' }}
        </template>
        <template #renews-cell="{ row }">
          <NuxtLink
            v-if="row.original.renewal_of"
            :to="sccaPath('monitoring', row.original.renewal_of.id)"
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
        <template #my_role-cell="{ row }">
          <UBadge
            v-if="row.original.my_role === 'directorate'"
            color="neutral"
            variant="subtle"
            size="sm"
            icon="i-lucide-eye"
            :label="ROLE_LABEL.directorate"
          />
          <span v-else>{{ ROLE_LABEL[row.original.my_role ?? 'assessor'] }}</span>
        </template>
        <template #assessor-cell="{ row }">
          {{ row.original.assessor || row.original.created_by || '—' }}
        </template>
        <template #due_date-cell="{ row }">
          {{ formatDate(row.original.due_date) || '—' }}
        </template>
        <template #next_step-cell="{ row }">
          <span
            class="text-sm"
            :class="/overdue|Rejected/.test(row.original.next_step ?? '') ? 'font-medium text-error' : /due in|Ready/.test(row.original.next_step ?? '') ? 'font-medium text-warning' : 'text-muted'"
          >{{ row.original.next_step || '—' }}</span>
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
              :aria-label="`Actions for ${row.original.application_name}`"
              @click.stop
            />
          </UDropdownMenu>
        </template>
        <template #status-cell="{ row }">
          <StatusBadge
            :scale="sccaStatus"
            :value="sccaStatusKey(row.original)"
            size="sm"
          />
          <UBadge
            v-if="row.original.migrated"
            class="ms-1"
            label="Migrated"
            color="neutral"
            variant="subtle"
            size="sm"
          />
          <UBadge
            v-if="row.original.window_phase === 'closed'"
            class="ms-1"
            icon="i-lucide-lock"
            label="Window closed"
            color="error"
            variant="subtle"
            size="sm"
            :title="`Read only since ${formatDate(row.original.edit_until)}: it opens again in the next window for its reason, or with a BCM window exception.`"
          />
          <UBadge
            v-else-if="row.original.window_phase && row.original.edit_until"
            class="ms-1"
            icon="i-lucide-calendar-clock"
            :label="`Submit by ${formatDate(row.original.edit_until)}`"
            :color="row.original.window_phase === 'grace' ? 'warning' : 'neutral'"
            variant="subtle"
            size="sm"
            :title="row.original.window_phase === 'grace' ? 'Its assessment window has closed: these are the grace days.' : 'The last day of its assessment window (and grace days).'"
          />
        </template>
        <template #computed_category-cell="{ row }">
          <StatusBadge
            v-if="row.original.final_category ?? row.original.computed_category"
            :scale="sccaCategory"
            :value="(row.original.final_category ?? row.original.computed_category)!"
            size="sm"
          />
          <span
            v-else
            class="text-muted"
          >Not rated yet</span>
        </template>
        <template #updated_at-cell="{ row }">
          {{ formatDateTime(row.original.updated_at) || '—' }}
        </template>
        <template #empty>
          <div class="py-10 text-center">
            <p class="text-sm text-muted">
              {{ filtered ? 'No drafts match these filters.' : 'You have no drafts. Create an assessment, or start a renewal from a final SCCA in Monitoring.' }}
            </p>
            <!-- <UButton
              v-if="can('scca.create') && !filtered"
              class="mt-3"
              to="/scca/manage/new"
              icon="i-lucide-plus"
              label="New assessment"
            /> -->
          </div>
        </template>
      </UTable>

      <!-- <div
        v-if="data && !data.items.length"
        class="py-10 text-center"
      >
        <p class="text-sm text-muted">
          {{ query.q || query.category ? 'No drafts match these filters.' : 'You have no drafts. Create an assessment, or start a renewal from a final SCCA in Monitoring.' }}
        </p>
        <UButton
          v-if="can('scca.create') && !query.q && !query.category"
          class="mt-3"
          to="/scca/manage/new"
          icon="i-lucide-plus"
          label="New assessment"
        />
      </div> -->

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
  </AppPage>
</template>

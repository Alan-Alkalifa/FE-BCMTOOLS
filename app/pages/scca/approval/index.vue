<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type {
  SccaHistoryKind,
  SccaHistoryRow,
  SccaInboxRow,
} from '~/composables/useSccaWorkflow'
import { parseDate, type CalendarDate } from '@internationalized/date'

// The BCM board moved to SCCA > BCM Control Center (10 Dec 2026): `?tab=board` links are sent
// there by middleware/01.moved-pages.global.ts.
definePageMeta({ permission: 'scca.access' })

const route = useRoute()
const router = useRouter()
type ApprovalTab = 'inbox' | 'history'
const tab = computed<ApprovalTab>({
  get: () => (route.query.tab === 'history' ? 'history' : 'inbox'),
  // Each tab starts with its own filters.
  set: (value) => router.replace({ query: { tab: value === 'inbox' ? undefined : value } }),
})

// Server-paginated, 20 rows a page by default (10, 20, 50 or 100); the page, its size and the
// filters are kept in the URL, so the tab's page survives a reload and can be shared.
// `?coming=` pages the Coming up list.
const perPage = useRowsPerPage()
const COMING_PER_PAGE = 10
function number(name: string) {
  return Math.max(1, Number(route.query[name]) || 1)
}
function setQuery(patch: Record<string, string | number | undefined>) {
  router.replace({ query: { ...route.query, ...patch } })
}
function text(name: string) {
  const value = route.query[name]
  return typeof value === 'string' && value ? value : undefined
}

// --- My history filters, kept in the URL ---------------------------------------------------

const { data: activeConfig } = useSccaConfig()
const search = ref(text('q') ?? '')
let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(search, (value) => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    if (value.trim() !== (text('q') ?? '')) setQuery({ q: value.trim() || undefined, page: undefined })
  }, 300)
})
onBeforeUnmount(() => clearTimeout(searchTimer))
// Switching tabs clears the filters (the URL keeps only the tab).
watch(() => route.query.tab, () => {
  clearTimeout(searchTimer)
  search.value = text('q') ?? ''
})
const categoryFilter = computed<string>({
  get: () => text('category') ?? 'all',
  set: (value) => setQuery({ category: value === 'all' ? undefined : value, page: undefined }),
})
const categoryItems = computed(() => [
  { label: 'All categories', value: 'all' },
  ...SCCA_CATEGORIES.map((category) => ({ label: sccaCategory[category].label, value: category as string })),
])
const reasonFilter = computed<string>({
  get: () => text('reason') ?? 'all',
  set: (value) => setQuery({ reason: value === 'all' ? undefined : value, page: undefined }),
})
const reasonItems = computed(() => [
  { label: 'All reasons', value: 'all' },
  ...sccaListOptions(activeConfig.value, 'assessment_reason'),
])
const fromDate = computed<CalendarDate | undefined>({
  get: () => (text('from') ? parseDate(text('from')!) : undefined),
  set: (value) => setQuery({ from: value?.toString(), page: undefined }),
})
const toDate = computed<CalendarDate | undefined>({
  get: () => (text('to') ? parseDate(text('to')!) : undefined),
  set: (value) => setQuery({ to: value?.toString(), page: undefined }),
})
// The steps of the active configuration version (its titles also label older versions' steps).
const stepCodes = computed(() => activeConfig.value?.steps.map((step) => step.code) ?? SCCA_SIGNOFF_ROLES.map((role) => role.value))
const stepItems = computed(() => [
  { label: 'Every step', value: 'all' as const },
  ...stepCodes.value.map((code) => ({ label: signoffRoleLabel(code, true), value: code })),
])
const FILTER_KEYS = ['q', 'decision', 'step', 'category', 'reason', 'from', 'to'] as const
const filtered = computed(() => FILTER_KEYS.some((key) => !!route.query[key]))
function clearFilters() {
  search.value = ''
  router.replace({ query: { tab: route.query.tab } })
}
function pageTo(page: number) {
  return { query: { ...route.query, page: page > 1 ? page : undefined } }
}
function comingTo(page: number) {
  return { query: { ...route.query, coming: page > 1 ? page : undefined } }
}
/** The page of the given tab's table (page 1 for the tabs not shown). */
const pageOf = (name: ApprovalTab) => computed(() => (tab.value === name ? number('page') : 1))

// Column sorting (server side), kept in the URL.
const { query: sortQuery, header: sortable, isSorted, sorting } = useTableSort(['submitted_at', 'waiting_since', 'working_days_waiting', 'reminders_sent', 'escalated_at', 'working_days_in_approval'], { ariaSort: true })
function column<T>(key: string, label: string, cls = '', end = false): TableColumn<T> {
  return { accessorKey: key, header: sortable(label, key, end), enableSorting: isSorted(key), meta: { class: { th: cls, td: cls } } }
}

// --- my inbox -------------------------------------------------------------------------------

const inboxPage = pageOf('inbox')
const comingPage = computed(() => (tab.value === 'inbox' ? number('coming') : 1))
const inbox = useSccaInbox(computed(() => ({ page: inboxPage.value, per_page: perPage.value, ...(tab.value === 'inbox' ? sortQuery.value : {}) })))
const upcoming = useSccaUpcoming(computed(() => ({ page: comingPage.value, per_page: COMING_PER_PAGE })))

// A computed list: the sorted column is the one marked `enableSorting`, so only its header gets `aria-sort`.
const inboxColumns = computed<TableColumn<SccaInboxRow>[]>(() => [
  column('application_name', 'Application name', 'min-w-40'),
  column('ref_no', 'SCCA ref. no.', 'min-w-32'),
  column('category', 'Category', 'min-w-24'),
  column('step_title', 'My step', 'min-w-32'),
  column('submitted_at', 'Submitted date', 'min-w-28'),
  column('submitted_by', 'Submitted by', 'min-w-32'),
  column('level', 'Status', 'min-w-32'),
  column('working_days_waiting', 'Assess days', 'min-w-28', true),
  column('reminders_sent', 'Reminders sent', 'min-w-24', true),
])

function openReview(_event: Event, row: { original: { id: number } }) {
  navigateTo({ path: sccaPath('approval', row.original.id), query: { tab: 'result' } })
}

// --- my history -----------------------------------------------------------------------------

const HISTORY_KINDS: SccaHistoryKind[] = ['approved', 'rejected', 'approved_on_behalf', 'reassigned', 'comment']
const decision = computed<SccaHistoryKind | 'all'>({
  get: () => (HISTORY_KINDS.includes(route.query.decision as SccaHistoryKind) ? route.query.decision as SccaHistoryKind : 'all'),
  set: (value) => setQuery({ decision: value === 'all' ? undefined : value, page: undefined }),
})
const historyPage = pageOf('history')
const historyStep = computed<string>({
  get: () => (stepCodes.value.includes(String(route.query.step)) ? String(route.query.step) : 'all'),
  set: (value) => setQuery({ step: value === 'all' ? undefined : value, page: undefined }),
})
const history = useSccaHistory(computed(() => ({
  decision: decision.value === 'all' ? undefined : decision.value,
  step: tab.value === 'history' && historyStep.value !== 'all' ? historyStep.value : undefined,
  category: tab.value === 'history' ? text('category') : undefined,
  reason: tab.value === 'history' ? text('reason') : undefined,
  q: tab.value === 'history' ? text('q') : undefined,
  from: tab.value === 'history' ? text('from') : undefined,
  to: tab.value === 'history' ? text('to') : undefined,
  page: historyPage.value,
  per_page: perPage.value,
})))
const decisionItems = [
  { label: 'All decisions', value: 'all' as const },
  { label: 'Approved', value: 'approved' as const },
  { label: 'Rejected', value: 'rejected' as const },
  { label: 'Approved on my behalf', value: 'approved_on_behalf' as const },
  { label: 'Reassigned away from me', value: 'reassigned' as const },
  { label: 'My comments', value: 'comment' as const },
]
const DECISION_TONE: Record<SccaHistoryKind, 'success' | 'error' | 'info' | 'neutral' | 'warning'> = {
  approved: 'success',
  rejected: 'error',
  approved_on_behalf: 'info',
  reassigned: 'warning',
  comment: 'neutral',
}
// A computed list: the sorted column is the one marked `enableSorting`, so only its header gets `aria-sort`.
const historyColumns = computed<TableColumn<SccaHistoryRow>[]>(() => [
  { accessorKey: 'at', header: 'Decided on' },
  { accessorKey: 'application_name', header: 'Application name' },
  { accessorKey: 'step_title', header: 'Approval step' },
  { accessorKey: 'decision', header: 'Decision' },
  { accessorKey: 'status_now', header: 'Status now' },
])

const tabs = computed(() => [
  { label: 'My inbox', value: 'inbox', icon: 'i-lucide-inbox', slot: 'inbox' as const, badge: inbox.data.value?.total || undefined },
  { label: 'My history', value: 'history', icon: 'i-lucide-history', slot: 'history' as const },
])
</script>

<template>
  <AppPage
    title="SCCA approval"
    icon="i-lucide-badge-check"
    description="SCCAs waiting for your sign-off and what you decided before."
    :crumbs="[{ label: 'SCCA' }, { label: 'Approval' }]"
  >
    <UTabs
      v-model="tab"
      :items="tabs"
      variant="link"
      :unmount-on-hide="false"
    >
      <template #inbox>
        <div class="mt-4 space-y-6">
          <UCard :ui="{ body: 'p-0 sm:p-0' }">
            <template #header>
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h2 class="font-semibold text-highlighted">
                  Waiting for my approval
                </h2>
                <div class="flex items-center gap-3">
                  <span class="text-sm text-muted">Longest-waiting first</span>
                  <UButton
                    :to="sccaApprovalExportUrl('inbox', sortQuery)"
                    external
                    download
                    color="neutral"
                    variant="outline"
                    icon="i-lucide-file-spreadsheet"
                    label="Export to Excel"
                  />
                </div>
              </div>
            </template>
            <UTable
              :data="inbox.data.value?.items ?? []"
              :columns="inboxColumns"
              :sorting="sorting"
              :sorting-options="SERVER_SORTING"
              caption="Waiting for my approval"
              role="region"
              aria-label="Waiting for my approval"
              tabindex="0"
              :loading="inbox.status.value === 'pending'"
              class="cursor-pointer"
              :on-select="openReview"
              :ui="{ th: 'first:ps-4 last:pe-4 whitespace-nowrap', td: 'first:ps-4 last:pe-4 align-top' }"
            >
              <template #application_name-cell="{ row }">
                <NuxtLink
                  :to="{ path: sccaPath('approval', row.original.id), query: { tab: 'result' } }"
                  class="font-medium text-primary hover:underline"
                >
                  {{ row.original.application_name }}
                </NuxtLink>
              </template>
              <template #ref_no-cell="{ row }">
                <span class="font-mono text-xs">{{ row.original.ref_no || '—' }}</span>
              </template>
              <template #category-cell="{ row }">
                <StatusBadge
                  v-if="row.original.category"
                  :scale="sccaCategory"
                  :value="row.original.category"
                  size="sm"
                />
              </template>
              <template #step_title-cell="{ row }">
                {{ signoffRoleLabel(row.original.step, true) }}
              </template>
              <template #submitted_at-cell="{ row }">
                {{ formatDate(row.original.submitted_at) || '—' }}
              </template>
              <template #submitted_by-cell="{ row }">
                {{ row.original.submitted_by || '—' }}
              </template>
              <template #level-cell="{ row }">
                <StatusBadge
                  :scale="sccaWaitLevel"
                  :value="row.original.level"
                  size="sm"
                />
              </template>
              <template #working_days_waiting-cell="{ row }">
                <span class="block text-right tabular-nums">{{ workingDays(row.original.working_days_waiting) }}</span>
              </template>
              <template #reminders_sent-cell="{ row }">
                <span class="block text-right tabular-nums">{{ row.original.reminders_sent }}</span>
              </template>
              <template #empty>
                <div class="py-8 text-center">
                  <UIcon
                    name="i-lucide-inbox"
                    class="size-6 text-dimmed"
                  />
                  <p class="mt-2 text-sm text-muted">
                    Nothing is waiting for your approval.
                  </p>
                </div>
              </template>
            </UTable>
            <TablePagination
              v-model:per-page="perPage"
              :page="inboxPage"
              page-sizes
              :total="inbox.data.value?.total ?? 0"
              :to="pageTo"
              label="My inbox"
            />
          </UCard>

          <UCard :ui="{ body: 'p-0 sm:p-0' }">
            <template #header>
              <h2 class="font-semibold text-highlighted">
                Coming up
              </h2>
              <p class="text-sm text-muted">
                In approval, with your step later in the order.
              </p>
            </template>
            <div
              v-if="!upcoming.data.value?.total"
              class="py-8 text-center"
            >
              <UIcon
                name="i-lucide-calendar-clock"
                class="size-6 text-dimmed"
              />
              <p class="mt-2 text-sm text-muted">
                {{ upcoming.status.value === 'pending' ? 'Loading…' : 'Nothing coming up: no SCCA in approval has a later step for you.' }}
              </p>
            </div>
            <ul
              v-else
              class="divide-y divide-default"
            >
              <li
                v-for="item in upcoming.data.value.items"
                :key="item.id"
                class="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-6"
              >
                <NuxtLink
                  :to="`/scca/${item.id}`"
                  class="min-w-0"
                >
                  <span class="font-medium text-highlighted hover:underline">{{ item.application_name }}</span>
                  <span class="block text-xs text-muted">{{ item.ref_no }} · now at {{ signoffRoleLabel(item.current_step, true) }}</span>
                </NuxtLink>
                <span class="text-sm text-muted">
                  Your step: <span class="font-medium text-highlighted">{{ signoffRoleLabel(item.my_step, true) }}</span>,
                  {{ item.steps_before_mine }} step{{ item.steps_before_mine === 1 ? '' : 's' }} away
                </span>
              </li>
            </ul>
            <TablePagination
              v-if="upcoming.data.value?.total"
              :page="comingPage"
              :per-page="COMING_PER_PAGE"
              :total="upcoming.data.value.total"
              :to="comingTo"
              label="Coming up"
            />
          </UCard>
        </div>
      </template>

      <template #history>
        <UCard
          class="mt-4"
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
                aria-label="Search my history"
                class="w-full"
              />
            </template>
            <USelectMenu
              v-model="decision"
              value-key="value"
              :items="decisionItems"
              :search-input="false"
              aria-label="Decision"
              class="w-56"
            />
            <USelectMenu
              v-model="historyStep"
              value-key="value"
              :items="stepItems"
              :search-input="false"
              aria-label="Step"
              class="w-48"
            />
            <USelectMenu
              v-model="categoryFilter"
              value-key="value"
              :items="categoryItems"
              :search-input="false"
              aria-label="Category"
              class="w-44"
            />
            <USelectMenu
              v-model="reasonFilter"
              value-key="value"
              :items="reasonItems"
              :search-input="false"
              aria-label="Reason for assessment"
              class="w-44"
            />
            <DatePicker
              v-model="fromDate"
              class="w-40"
              placeholder="From"
              aria-label="From"
            />
            <DatePicker
              v-model="toDate"
              class="w-40"
              placeholder="To"
              aria-label="To"
            />
          </ListFilterBar>
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-default px-4 py-2">
            <p class="text-sm text-muted">
              {{ history.data.value?.total ?? 0 }} decision{{ history.data.value?.total === 1 ? '' : 's' }}
            </p>
            <UButton
              :to="sccaApprovalExportUrl('history', {
                decision: decision === 'all' ? undefined : decision,
                step: historyStep === 'all' ? undefined : historyStep,
                category: text('category'),
                reason: text('reason'),
                q: text('q'),
                from: text('from'),
                to: text('to'),
              })"
              external
              download
              color="neutral"
              variant="outline"
              icon="i-lucide-file-spreadsheet"
              label="Export to Excel"
            />
          </div>
          <UTable
            :data="history.data.value?.items ?? []"
            :columns="historyColumns"
            :sorting="sorting"
            :sorting-options="SERVER_SORTING"
            caption="My approval history"
            role="region"
            aria-label="My approval history"
            tabindex="0"
            :loading="history.status.value === 'pending'"
            :ui="{ th: 'first:ps-4 last:pe-4', td: 'first:ps-4 last:pe-4 align-top' }"
          >
            <template #at-cell="{ row }">
              <span class="whitespace-nowrap">{{ formatDateTime(row.original.at) }}</span>
            </template>
            <template #application_name-cell="{ row }">
              <NuxtLink
                :to="`/scca/${row.original.id}`"
                class="font-medium text-primary hover:underline"
              >
                {{ row.original.application_name }}
              </NuxtLink>
              <p class="text-xs text-muted">
                <span class="font-mono">{{ row.original.ref_no }}</span><template v-if="row.original.category">
                  · {{ sccaCategory[row.original.category]?.label ?? row.original.category }}
                </template>
              </p>
            </template>
            <template #step_title-cell="{ row }">
              {{ row.original.step ? signoffRoleLabel(row.original.step, true) : '—' }}
            </template>
            <template #decision-cell="{ row }">
              <UBadge
                :color="DECISION_TONE[row.original.kind]"
                variant="subtle"
                size="sm"
                :label="row.original.decision"
              />
              <p
                v-if="row.original.by"
                class="mt-1 text-xs text-muted"
              >
                by {{ row.original.by }}
              </p>
              <p
                v-if="row.original.note"
                class="mt-1 max-w-md whitespace-pre-line text-xs text-muted"
              >
                “{{ row.original.note }}”
              </p>
            </template>
            <template #status_now-cell="{ row }">
              <StatusBadge
                :scale="sccaStatus"
                :value="sccaStatusKey({ status: row.original.status_now, revision_state: row.original.revision_state })"
                size="sm"
              />
            </template>
            <template #empty>
              <p class="py-6 text-center text-sm text-muted">
                {{ filtered ? 'No decisions match these filters.' : 'No decisions yet.' }}
              </p>
            </template>
          </UTable>
          <TablePagination
            v-model:per-page="perPage"
            :page="historyPage"
            page-sizes
            :total="history.data.value?.total ?? 0"
            :to="pageTo"
            label="My history"
          />
        </UCard>
      </template>
    </UTabs>
  </AppPage>
</template>

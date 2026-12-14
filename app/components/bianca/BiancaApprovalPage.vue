<script setup lang="ts">
import type { BiancaStatus } from '~/utils/bianca'
import type { TableColumn } from '@nuxt/ui'
import type { BiancaHistoryAction, BiancaHistoryRow, BiancaWaiting } from '~/composables/useBiancaApproval'

/**
 * BIANCA Approval, as SCCA's and RA's: my inbox (BIAs whose current sign-off step is mine, with
 * those coming to me later) and my history (what I submitted, approved or returned). The BCM
 * board is a tab of BIA > BCM Control Center since 14 Dec 2026 (`?tab=board` links land there).
 */
const route = useRoute()
const router = useRouter()

type ApprovalTab = 'inbox' | 'history'
const tab = computed<ApprovalTab>({
  get: () => (route.query.tab === 'history' ? 'history' : 'inbox'),
  set: (value) => router.replace({ query: { tab: value === 'inbox' ? undefined : value } }),
})

const perPage = useRowsPerPage()
const COMING_PER_PAGE = 10
function number(name: string) {
  return Math.max(1, Number(route.query[name]) || 1)
}
function text(name: string) {
  const value = route.query[name]
  return typeof value === 'string' && value ? value : undefined
}
function setQuery(patch: Record<string, string | number | undefined>) {
  router.replace({ query: { ...route.query, ...patch } })
}
function pageTo(page: number) {
  return { query: { ...route.query, page: page > 1 ? page : undefined } }
}
function comingTo(page: number) {
  return { query: { ...route.query, coming: page > 1 ? page : undefined } }
}

// --- my inbox -------------------------------------------------------------------------------

const inboxPage = computed(() => (tab.value === 'inbox' ? number('page') : 1))
const comingPage = computed(() => (tab.value === 'inbox' ? number('coming') : 1))
const inbox = useBiancaInbox(computed(() => ({ page: inboxPage.value, per_page: perPage.value })))
const upcoming = useBiancaUpcoming(computed(() => ({ page: comingPage.value, per_page: COMING_PER_PAGE })))

const waitingColumns: TableColumn<BiancaWaiting>[] = [
  { id: 'bia', header: 'BIA' },
  { accessorKey: 'highest_category', header: 'Highest category' },
  { accessorKey: 'step', header: 'My step' },
  { accessorKey: 'submitted_by', header: 'Submitted by' },
  { accessorKey: 'working_days_waiting', header: 'Waiting' },
]

function openReview(_event: Event, row: { original: { id: number, kind?: 'bia' | 'shared' } }) {
  navigateTo(biancaApprovalPath(row.original.id, row.original.kind))
}

function sharedStatusBadge(status: string): { label: string, color: 'success' | 'error' | 'info' | 'neutral' } {
  if (status === 'active') return { label: 'Shared', color: 'success' }
  if (status === 'rejected') return { label: 'Returned', color: 'error' }
  if (status === 'pending_approval') return { label: 'In approval', color: 'info' }
  if (status === 'closed_only') return { label: 'Closed only', color: 'neutral' }
  if (status === 'unlinked') return { label: 'Unlinked', color: 'neutral' }
  return { label: status, color: 'neutral' }
}

// --- my history -----------------------------------------------------------------------------

const ACTIONS = ['submitted', 'approved', 'rejected', 'approved_on_behalf', 'reassigned'] as const
const action = computed<BiancaHistoryAction | 'all'>({
  get: () => (ACTIONS.includes(route.query.action as BiancaHistoryAction) ? route.query.action as BiancaHistoryAction : 'all'),
  set: (value) => setQuery({ action: value === 'all' ? undefined : value, page: undefined }),
})
const actionItems = [
  { label: 'All actions', value: 'all' as const },
  { label: 'Approved', value: 'approved' as const },
  { label: 'Returned for changes', value: 'rejected' as const },
  { label: 'Approved on behalf', value: 'approved_on_behalf' as const },
  { label: 'Reassigned', value: 'reassigned' as const },
  { label: 'Submitted', value: 'submitted' as const },
]

const search = ref(text('q') ?? '')
let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(search, (value) => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    if (value.trim() !== (text('q') ?? '')) setQuery({ q: value.trim() || undefined, page: undefined })
  }, 300)
})
onBeforeUnmount(() => clearTimeout(searchTimer))
watch(() => route.query.tab, () => {
  clearTimeout(searchTimer)
  search.value = text('q') ?? ''
})
const filtered = computed(() => Boolean(text('q') || text('action')))
function clearFilters() {
  search.value = ''
  router.replace({ query: { tab: route.query.tab } })
}

const historyPage = computed(() => (tab.value === 'history' ? number('page') : 1))
const history = useBiancaApprovalHistory(computed(() => ({
  action: action.value === 'all' ? undefined : action.value,
  q: tab.value === 'history' ? text('q') : undefined,
  page: historyPage.value,
  per_page: perPage.value,
})))
const historyColumns: TableColumn<BiancaHistoryRow>[] = [
  { accessorKey: 'at', header: 'When' },
  { id: 'bia', header: 'BIA' },
  { accessorKey: 'role', header: 'Step' },
  { accessorKey: 'action', header: 'Action' },
  { id: 'status_now', header: 'Status now' },
]

const tabs = computed(() => [
  { label: 'My inbox', value: 'inbox', icon: 'i-lucide-inbox', slot: 'inbox' as const, badge: inbox.data.value?.total || undefined },
  { label: 'My history', value: 'history', icon: 'i-lucide-history', slot: 'history' as const },
])
</script>

<template>
  <AppPage
    title="BIA approval"
    icon="i-lucide-badge-check"
    description="BIAs waiting for your sign-off, the ones coming to you, and the ones you've acted on."
    :crumbs="[{ label: 'BIA' }, { label: 'Approval' }]"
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
                <div>
                  <h2 class="text-lg font-semibold">
                    Waiting for my sign-off
                  </h2>
                  <p class="text-sm text-muted">
                    Open one to approve it or return it for changes.
                  </p>
                </div>
                <UButton
                  :to="biancaApprovalExportUrl('inbox')"
                  external
                  download
                  color="neutral"
                  variant="outline"
                  icon="i-lucide-file-spreadsheet"
                  label="Export to Excel"
                />
              </div>
            </template>
            <UTable
              :data="inbox.data.value?.items ?? []"
              :columns="waitingColumns"
              :loading="inbox.status.value === 'pending'"
              class="cursor-pointer"
              :on-select="openReview"
              :ui="{ th: 'first:ps-4 last:pe-4', td: 'first:ps-4 last:pe-4 align-top' }"
            >
              <template #bia-cell="{ row }">
                <div class="flex flex-wrap items-center gap-1.5">
                  <NuxtLink
                    :to="biancaApprovalPath(row.original.id, row.original.kind)"
                    class="font-medium text-primary hover:underline"
                  >
                    {{ row.original.org_group ?? 'BIA' }}
                  </NuxtLink>
                  <UBadge
                    v-if="row.original.kind === 'shared'"
                    color="info"
                    variant="soft"
                    size="xs"
                  >
                    Shared BIA
                  </UBadge>
                </div>
                <p class="text-xs text-muted">
                  <span class="font-mono">{{ row.original.ref_no ?? `#${row.original.id}` }}</span>
                  <template v-if="row.original.kind === 'shared' && row.original.target_ref_no">
                    · → {{ row.original.target_ref_no }}
                  </template>
                  <template v-else>
                    · {{ row.original.functions }} {{ row.original.functions === 1 ? 'function' : 'functions' }}
                  </template>
                </p>
              </template>
              <template #highest_category-cell="{ row }">
                <StatusBadge
                  v-if="row.original.highest_category"
                  :scale="BIANCA_CATEGORY"
                  :value="row.original.highest_category as keyof typeof BIANCA_CATEGORY"
                  size="sm"
                />
                <span
                  v-else
                  class="text-muted"
                >—</span>
              </template>
              <template #step-cell="{ row }">
                {{ row.original.step_title ?? '—' }}
              </template>
              <template #submitted_by-cell="{ row }">
                {{ row.original.submitted_by ?? '—' }}
                <p class="text-xs text-muted">
                  {{ formatDate(row.original.submitted_at) }}
                </p>
              </template>
              <template #working_days_waiting-cell="{ row }">
                {{ biancaWaiting(row.original.working_days_waiting) }}
              </template>
              <template #empty>
                <p class="py-8 text-center text-sm text-muted">
                  Nothing is waiting for your sign-off.
                </p>
              </template>
            </UTable>
            <TablePagination
              v-model:per-page="perPage"
              page-sizes
              :page="inboxPage"
              :total="inbox.data.value?.total ?? 0"
              :to="pageTo"
              label="Inbox"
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
                {{ upcoming.status.value === 'pending' ? 'Loading…' : 'Nothing coming up: no BIA in approval has a later step for you.' }}
              </p>
            </div>
            <ul
              v-else
              class="divide-y divide-default"
              data-testid="bianca-coming-up"
            >
              <li
                v-for="item in upcoming.data.value.items"
                :key="item.id"
                class="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-6"
              >
                <NuxtLink
                  :to="biancaApprovalPath(item.id, item.kind)"
                  class="min-w-0"
                >
                  <span class="font-medium text-highlighted hover:underline">{{ item.org_group ?? 'BIA' }}</span>
                  <UBadge
                    v-if="item.kind === 'shared'"
                    color="info"
                    variant="soft"
                    size="xs"
                    class="ms-1.5"
                  >
                    Shared BIA
                  </UBadge>
                  <span class="block text-xs text-muted">
                    {{ item.ref_no ?? `#${item.id}` }}
                    <template v-if="item.kind === 'shared' && item.target_ref_no">
                      → {{ item.target_ref_no }}
                    </template>
                    · now at {{ item.step_title ?? '—' }}
                  </span>
                </NuxtLink>
                <span
                  v-if="item.my_step_title"
                  class="text-sm text-muted"
                >
                  Your step: <span class="font-medium text-highlighted">{{ item.my_step_title }}</span><template v-if="item.steps_before_mine != null">,
                    {{ item.steps_before_mine }} step{{ item.steps_before_mine === 1 ? '' : 's' }} away
                  </template>
                </span>
              </li>
            </ul>
            <TablePagination
              v-if="upcoming.data.value?.total"
              :per-page="COMING_PER_PAGE"
              :page="comingPage"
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
                placeholder="Group, directorate or ref. no."
                aria-label="Search my history"
                class="w-full"
              />
            </template>
            <USelectMenu
              v-model="action"
              value-key="value"
              :items="actionItems"
              :search-input="false"
              class="w-56"
              aria-label="Action"
            />
            <UButton
              :to="biancaApprovalExportUrl('history', { action: action === 'all' ? undefined : action, q: text('q') })"
              external
              download
              color="neutral"
              variant="outline"
              icon="i-lucide-file-spreadsheet"
              label="Export to Excel"
            />
          </ListFilterBar>
          <UTable
            :data="history.data.value?.items ?? []"
            :columns="historyColumns"
            :loading="history.status.value === 'pending'"
            :ui="{ th: 'first:ps-4 last:pe-4', td: 'first:ps-4 last:pe-4 align-top' }"
          >
            <template #at-cell="{ row }">
              <span class="whitespace-nowrap">{{ formatDateTime(row.original.at) }}</span>
            </template>
            <template #bia-cell="{ row }">
              <div class="flex flex-wrap items-center gap-1.5">
                <NuxtLink
                  :to="biancaApprovalPath(row.original.assessment.id, row.original.assessment.kind)"
                  class="font-medium text-primary hover:underline"
                >
                  {{ row.original.assessment.org_group ?? 'BIA' }}
                </NuxtLink>
                <UBadge
                  v-if="row.original.assessment.kind === 'shared'"
                  color="info"
                  variant="soft"
                  size="xs"
                >
                  Shared BIA
                </UBadge>
              </div>
              <p class="font-mono text-xs text-muted">
                {{ row.original.assessment.ref_no ?? `#${row.original.assessment.id}` }}
                <template v-if="row.original.assessment.target_ref_no">
                  → {{ row.original.assessment.target_ref_no }}
                </template>
              </p>
            </template>
            <template #role-cell="{ row }">
              {{ row.original.role_title ?? '—' }}
            </template>
            <template #action-cell="{ row }">
              <StatusBadge
                :scale="biancaHistoryAction"
                :value="row.original.action"
                size="sm"
              />
              <p
                v-if="row.original.note"
                class="mt-1 max-w-72 text-xs whitespace-pre-line text-muted"
              >
                {{ row.original.note }}
              </p>
            </template>
            <template #status_now-cell="{ row }">
              <UBadge
                v-if="row.original.assessment.kind === 'shared'"
                :color="sharedStatusBadge(row.original.assessment.status).color"
                variant="soft"
                size="sm"
              >
                {{ sharedStatusBadge(row.original.assessment.status).label }}
              </UBadge>
              <StatusBadge
                v-else
                :scale="biancaStatus"
                :value="biancaStatusKey({ status: row.original.assessment.status as BiancaStatus, in_revision: row.original.assessment.in_revision })"
                size="sm"
              />
            </template>
            <template #empty>
              <p class="py-8 text-center text-sm text-muted">
                {{ filtered ? 'No approval history matches these filters.' : 'You haven\'t submitted, approved or returned a BIA yet.' }}
              </p>
            </template>
          </UTable>
          <TablePagination
            v-model:per-page="perPage"
            page-sizes
            :page="historyPage"
            :total="history.data.value?.total ?? 0"
            :to="pageTo"
            label="History"
          />
        </UCard>
      </template>
    </UTabs>
  </AppPage>
</template>

<script setup lang="ts">
import type { DropdownMenuItem, TableColumn } from '@nuxt/ui'
import type { BcpPlan } from '~/composables/useBcp'
import type {
  BcpApprovalHistoryRow,
  BcpBoardRow,
  BcpHistoryAction,
  BcpWaitingItem,
} from '~/composables/useBcpApproval'
import { parseDate, type CalendarDate } from '@internationalized/date'
import BcpOnBehalfDialog from '~/components/bcp/BcpOnBehalfDialog.vue'
import BcpReassignDialog from '~/components/bcp/BcpReassignDialog.vue'

/**
 * BCP > Approval: My inbox (waiting for my sign-off + coming to me later), My history (what I
 * submitted, approved, returned, or approved on behalf), and BCM board (all BCPs in approval).
 */
definePageMeta({ permission: 'bcp.access' })

const route = useRoute()
const router = useRouter()
const toast = useToast()
const confirm = useConfirm()
const { can, hasRole } = useAuth()
const isAdmin = computed(() => hasRole('administrator'))
const reassignDialog = useOverlay().create(BcpReassignDialog)
const onBehalfDialog = useOverlay().create(BcpOnBehalfDialog)
const nudgingId = ref<number | null>(null)
const nudgingBulk = ref(false)

const bcm = computed(() => can('bcp.approval.manage') || isAdmin.value)
type ApprovalTab = 'inbox' | 'history' | 'board'
const tab = computed<ApprovalTab>({
  get: () => {
    const value = route.query.tab
    if (value === 'history') return 'history'
    if (value === 'board' && bcm.value) return 'board'
    return 'inbox'
  },
  set: (value) => router.replace({ query: { tab: value === 'inbox' ? undefined : value } }),
})

const perPage = useRowsPerPage()
const COMING_PER_PAGE = 10
const number = (name: string) => Math.max(1, Number(route.query[name]) || 1)
const text = (name: string) => {
  const value = route.query[name]
  return typeof value === 'string' && value ? value : undefined
}
const setQuery = (patch: Record<string, string | number | undefined>) => {
  router.replace({ query: { ...route.query, ...patch } })
}
const pageTo = (page: number) => ({ query: { ...route.query, page: page > 1 ? page : undefined } })
const comingTo = (page: number) => ({ query: { ...route.query, coming: page > 1 ? page : undefined } })

// --- My inbox ---------------------------------------------------------------------------------

const { header: sortHeader, query: sortQuery } = useTableSort([
  'waiting_since',
  'working_days_waiting',
  'working_days_in_signoff',
  'reminders_sent',
  'critical',
])

const inboxPage = computed(() => (tab.value === 'inbox' ? number('page') : 1))
const comingPage = computed(() => (tab.value === 'inbox' ? number('coming') : 1))
const inbox = useBcpInbox(computed(() => ({
  page: inboxPage.value,
  per_page: perPage.value,
  ...(tab.value === 'inbox' ? sortQuery.value : {}),
})))
const upcoming = useBcpUpcoming(computed(() => ({ page: comingPage.value, per_page: COMING_PER_PAGE })))

const inboxExportUrl = computed(() => bcpApprovalExportUrl('inbox', sortQuery.value))

const waitingColumns: TableColumn<BcpWaitingItem>[] = [
  { id: 'bcp', header: sortHeader('BCP', 'ref_no') },
  { accessorKey: 'critical', header: sortHeader('Critical functions', 'critical', true) },
  { accessorKey: 'step_title', header: sortHeader('My step', 'step_title') },
  { accessorKey: 'submitted_by', header: sortHeader('Submitted by', 'submitted_by') },
  { accessorKey: 'working_days_waiting', header: sortHeader('Waiting', 'working_days_waiting', true) },
]
const comingColumns: TableColumn<BcpWaitingItem>[] = [
  { id: 'bcp', header: 'BCP' },
  { accessorKey: 'step_title', header: 'Now at' },
  { accessorKey: 'signer', header: 'With' },
  { accessorKey: 'my_step_title', header: 'My step' },
  { accessorKey: 'working_days_waiting', header: 'Waiting' },
]

function openReview(_event: Event, row: { original: { id: number } }) {
  navigateTo(bcpPath('approval', row.original.id))
}

// --- My history -------------------------------------------------------------------------------

const fromDate = computed<CalendarDate | undefined>({
  get: () => (text('from') ? parseDate(text('from')!) : undefined),
  set: (value) => setQuery({ from: value?.toString(), page: undefined }),
})
const toDate = computed<CalendarDate | undefined>({
  get: () => (text('to') ? parseDate(text('to')!) : undefined),
  set: (value) => setQuery({ to: value?.toString(), page: undefined }),
})

const ACTIONS = ['submitted', 'approved', 'rejected', 'approved_on_behalf'] as const
const action = computed<BcpHistoryAction | 'all'>({
  get: () => (ACTIONS.includes(route.query.action as BcpHistoryAction) ? route.query.action as BcpHistoryAction : 'all'),
  set: (value) => setQuery({ action: value === 'all' ? undefined : value, page: undefined }),
})
const actionItems = [
  { label: 'All actions', value: 'all' as const },
  { label: 'Approved', value: 'approved' as const },
  { label: 'Returned for changes', value: 'rejected' as const },
  { label: 'Approved on behalf', value: 'approved_on_behalf' as const },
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
const filtered = computed(() => Boolean(
  text('q') || text('action') || text('step_group') || text('directorate') || text('approver') || text('level') || text('state') || text('from') || text('to'),
))
function clearFilters() {
  search.value = ''
  router.replace({ query: { tab: route.query.tab } })
}

const historyPage = computed(() => (tab.value === 'history' ? number('page') : 1))
const history = useBcpApprovalHistory(computed(() => ({
  action: action.value === 'all' ? undefined : action.value,
  q: tab.value === 'history' ? text('q') : undefined,
  from: tab.value === 'history' ? text('from') : undefined,
  to: tab.value === 'history' ? text('to') : undefined,
  page: historyPage.value,
  per_page: perPage.value,
})))
const historyExportUrl = computed(() => bcpApprovalExportUrl('history', {
  action: action.value === 'all' ? undefined : action.value,
  q: text('q'),
  from: text('from'),
  to: text('to'),
}))
const historyColumns: TableColumn<BcpApprovalHistoryRow>[] = [
  { accessorKey: 'at', header: 'When' },
  { id: 'bcp', header: 'BCP' },
  { accessorKey: 'step_title', header: 'Step' },
  { accessorKey: 'action', header: 'Action' },
  { id: 'status_now', header: 'Status now' },
]

const HISTORY_BADGES: Record<string, { label: string, color: 'primary' | 'success' | 'warning' | 'info' | 'neutral' }> = {
  submitted: { label: 'Submitted', color: 'info' },
  approved: { label: 'Approved', color: 'success' },
  rejected: { label: 'Returned for changes', color: 'warning' },
  approved_on_behalf: { label: 'Approved on behalf', color: 'success' },
}

function openHistoryRow(_event: Event, row: { original: BcpApprovalHistoryRow }) {
  navigateTo(bcpPath('approval', row.original.plan_id))
}

// --- BCM board --------------------------------------------------------------------------------

const boardPage = computed(() => (tab.value === 'board' ? number('page') : 1))
const stepGroup = computed<string>({
  get: () => text('step_group') ?? 'all',
  set: (value) => setQuery({ step_group: value === 'all' ? undefined : value, page: undefined }),
})
const directorate = computed<string>({
  get: () => text('directorate') ?? 'all',
  set: (value) => setQuery({ directorate: value === 'all' ? undefined : value, page: undefined }),
})
const approverId = computed<number | null>({
  get: () => {
    const raw = Number(route.query.approver)
    return Number.isInteger(raw) && raw > 0 ? raw : null
  },
  set: (value) => setQuery({ approver: value ? String(value) : undefined, page: undefined }),
})
const boardLevel = computed<string>({
  get: () => text('level') ?? text('state') ?? 'all',
  set: (value) => setQuery({ level: value === 'all' ? undefined : value, state: undefined, page: undefined }),
})
const boardLevelItems = [
  { label: 'All waiting times', value: 'all' },
  { label: 'Escalated (≥ 7d)', value: 'escalated' },
  { label: 'Reminder due (≥ 3d)', value: 'reminder' },
  { label: 'On track (< 3d)', value: 'ok' },
  { label: 'Unassigned signer', value: 'unassigned' },
]
const stepGroupItems = [
  { label: 'All step groups', value: 'all' },
  { label: 'Prepared by', value: 'prepared' },
  { label: 'Reviewed by', value: 'reviewed' },
  { label: 'Risk Control Unit', value: 'rcu' },
  { label: 'Mandatory reviewer', value: 'mandatory' },
  { label: 'Approval by', value: 'approval' },
]

const board = useBcpApprovalBoard(computed(() => ({
  step_group: stepGroup.value === 'all' ? undefined : stepGroup.value,
  directorate: directorate.value === 'all' ? undefined : directorate.value,
  approver_id: approverId.value,
  level: boardLevel.value === 'all' ? undefined : boardLevel.value,
  from: tab.value === 'board' ? text('from') : undefined,
  to: tab.value === 'board' ? text('to') : undefined,
  q: tab.value === 'board' ? text('q') : undefined,
  page: boardPage.value,
  per_page: perPage.value,
  ...(tab.value === 'board' ? sortQuery.value : {}),
})))

const directorateItems = computed(() => {
  const names = new Set((board.data.value?.items ?? []).map((row) => row.directorate).filter((v): v is string => !!v))
  if (directorate.value !== 'all') names.add(directorate.value)
  return [{ label: 'All directorates', value: 'all' }, ...[...names].sort().map((n) => ({ label: n, value: n }))]
})

const exportUrl = computed(() => bcpBoardExportUrl({
  step_group: stepGroup.value === 'all' ? undefined : stepGroup.value,
  directorate: directorate.value === 'all' ? undefined : directorate.value,
  approver_id: approverId.value,
  level: boardLevel.value === 'all' ? undefined : boardLevel.value,
  from: text('from'),
  to: text('to'),
  q: text('q'),
  ...sortQuery.value,
}))

const boardColumns: TableColumn<BcpBoardRow>[] = [
  { id: 'select', header: '', meta: { class: { th: 'w-10', td: 'w-10' } } },
  { id: 'bcp', header: sortHeader('BCP', 'ref_no'), meta: { class: { th: 'min-w-48 max-w-64', td: 'min-w-48 max-w-64' } } },
  { accessorKey: 'critical', header: sortHeader('Critical', 'critical', true), meta: { class: { th: 'w-24 text-center', td: 'w-24 text-center' } } },
  { accessorKey: 'step_title', header: sortHeader('Current step', 'step_title') },
  { accessorKey: 'approver', header: sortHeader('Approver', 'approver') },
  { accessorKey: 'submitted_by', header: sortHeader('Submitted by', 'submitted_by') },
  { accessorKey: 'working_days_waiting', header: sortHeader('Waiting', 'working_days_waiting', true) },
  { id: 'actions', header: '', meta: { class: { th: 'w-24', td: 'w-24' } } },
]

const boardRows = computed(() => board.data.value?.items ?? [])
const picked = ref<Set<number>>(new Set())
watch(boardRows, () => {
  picked.value = new Set()
})
const actionableBoardRows = computed(() => boardRows.value.filter((row) => isAdmin.value || row.can_act))
const pickedRows = computed(() => actionableBoardRows.value.filter((row) => picked.value.has(row.id)))
const allPicked = computed<boolean | 'indeterminate'>({
  get: () => {
    if (!actionableBoardRows.value.length || !pickedRows.value.length) return false
    return pickedRows.value.length === actionableBoardRows.value.length ? true : 'indeterminate'
  },
  set: (value) => {
    picked.value = new Set(value ? actionableBoardRows.value.map((row) => row.id) : [])
  },
})
function pick(row: BcpBoardRow, value: boolean | 'indeterminate') {
  const next = new Set(picked.value)
  if (value === true) next.add(row.id)
  else next.delete(row.id)
  picked.value = next
}

async function nudgeMany() {
  const rows = pickedRows.value
  if (!rows.length) return
  const ok = await confirm({
    title: `Send a reminder to ${rows.length} approver${rows.length === 1 ? '' : 's'}?`,
    description: 'Each current step signer gets a reminder email asking them to review the BCP. Each counts as a reminder.',
    confirmLabel: `Send reminder (${rows.length})`,
  })
  if (!ok) return
  nudgingBulk.value = true
  try {
    const result = await bcpApprovalApi.nudgeMany(rows.map((row) => row.id))
    const sent = result.sent.length
    const skipped = result.skipped.length
    const failed = result.failed.length
    toast.add({
      title: `Sent ${sent} · skipped ${skipped} · failed ${failed}`,
      description: result.skipped.map((row) => `${row.ref_no ?? `#${row.id}`}: ${row.reason}`).slice(0, 3).join(' · ') || undefined,
      color: failed ? 'warning' : sent ? 'success' : 'neutral',
      icon: failed ? 'i-lucide-mail-x' : 'i-lucide-mail-check',
    })
    picked.value = new Set()
    refreshBcpApprovalCaches()
  } catch (failure) {
    toast.add({ title: 'Couldn\'t send reminders', description: apiErrorMessage(failure), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    nudgingBulk.value = false
  }
}

function stepProgress(steps: BcpBoardRow['steps']) {
  const active = (steps ?? []).filter((s) => s.status !== null)
  const index = active.findIndex((s) => s.current)
  return {
    items: active,
    label: active.length ? `Step ${index >= 0 ? index + 1 : active.filter((s) => s.status === 'approved').length}/${active.length}` : null,
  }
}

function refreshAfterBoard(updated?: BcpPlan) {
  if (updated) refreshBcpApprovalCaches()
}

async function nudgeRow(row: BcpBoardRow) {
  nudgingId.value = row.id
  try {
    const res = await bcpApprovalApi.nudge(row.id)
    if (res.reminded) {
      toast.add({
        title: res.sent ? 'Reminder sent' : 'Reminder recorded (email skipped/not delivered)',
        description: `${row.ref_no} · ${res.signer ?? row.step_title ?? ''}`.trim(),
        color: res.sent ? 'success' : 'warning',
        icon: 'i-lucide-bell-ring',
      })
      refreshBcpApprovalCaches()
    } else {
      toast.add({
        title: 'Reminder skipped',
        description: res.reason ?? 'Could not send reminder.',
        color: 'warning',
        icon: 'i-lucide-circle-alert',
      })
    }
  } catch (failure) {
    toast.add({ title: 'Couldn\'t send reminder', description: apiErrorMessage(failure), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    nudgingId.value = null
  }
}

function boardActions(row: BcpBoardRow): DropdownMenuItem[] {
  const actAllowed = isAdmin.value || row.can_act
  return [
    { label: 'Open', icon: 'i-lucide-folder-open', onSelect: () => navigateTo(bcpPath('approval', row.id)) },
    ...(can('bcp.monitor')
      ? [{ label: 'Open in Monitoring', icon: 'i-lucide-chart-column', onSelect: () => navigateTo(bcpPath('monitoring', row.id)) }]
      : []),
    {
      label: 'Send reminder',
      icon: 'i-lucide-bell-ring',
      disabled: !actAllowed || nudgingId.value === row.id,
      onSelect: () => nudgeRow(row),
    },
    {
      label: isAdmin.value ? 'Assign / Reassign approver' : 'Reassign step',
      icon: 'i-lucide-user-round-cog',
      disabled: !actAllowed,
      onSelect: async () => refreshAfterBoard(await reassignDialog.open({ row }).result),
    },
    {
      label: 'Approve on behalf',
      icon: 'i-lucide-file-check-2',
      disabled: !actAllowed,
      onSelect: async () => refreshAfterBoard(await onBehalfDialog.open({ row }).result),
    },
  ]
}

const tabs = computed(() => [
  { label: 'My inbox', value: 'inbox', icon: 'i-lucide-inbox', slot: 'inbox', badge: inbox.data.value?.total || undefined },
  { label: 'My history', value: 'history', icon: 'i-lucide-history', slot: 'history' },
  ...(bcm.value ? [{ label: 'BCM board', value: 'board', icon: 'i-lucide-shield-check', slot: 'board', badge: board.data.value?.total || undefined }] : []),
])
</script>

<template>
  <AppPage
    title="BCP Approval"
    icon="i-lucide-badge-check"
    description="Review submitted Business Continuity Plans, track your past decisions, and manage active approvals."
    :crumbs="[{ label: 'BCP' }, { label: 'Approval' }]"
  >
    <UTabs
      v-model="tab"
      :items="tabs"
      variant="link"
      :ui="{ indicator: 'bottom-0' }"
    >
      <template #inbox>
        <div class="mt-4 space-y-6">
          <UCard :ui="{ body: 'p-0 sm:p-0' }">
            <template #header>
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h2 class="font-semibold text-highlighted">
                  Waiting for me ({{ inbox.data.value?.total ?? 0 }})
                </h2>
                <UButton
                  :to="inboxExportUrl"
                  external
                  download
                  color="neutral"
                  variant="outline"
                  size="sm"
                  icon="i-lucide-file-spreadsheet"
                  label="Export to Excel"
                />
              </div>
            </template>
            <UTable
              :data="inbox.data.value?.items ?? []"
              :columns="waitingColumns"
              :loading="inbox.status.value === 'pending'"
              :ui="{ tbody: '[&>tr]:cursor-pointer [&>tr:hover]:bg-muted/50' }"
              @select="openReview"
            >
              <template #bcp-cell="{ row }">
                <NuxtLink
                  :to="bcpPath('approval', row.original.id)"
                  class="font-medium text-primary hover:underline"
                  @click.stop
                >
                  {{ row.original.ref_no }} · {{ row.original.name }}
                </NuxtLink>
                <p class="text-xs text-muted">
                  {{ [row.original.org_group, row.original.directorate].filter(Boolean).join(' · ') || '—' }}
                </p>
              </template>
              <template #critical-cell="{ row }">
                <span class="tabular-nums">{{ row.original.critical ?? 0 }}</span>
              </template>
              <template #working_days_waiting-cell="{ row }">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="tabular-nums">{{ bcpWaiting(row.original.working_days_waiting) }}</span>
                  <StatusBadge
                    v-if="(row.original.level ?? row.original.wait_level) && (row.original.level ?? row.original.wait_level) !== 'ok'"
                    :scale="biaWaitLevel"
                    :value="(row.original.level ?? row.original.wait_level)!"
                    size="sm"
                  />
                </div>
                <p
                  v-if="row.original.reminders_sent"
                  class="text-xs text-muted"
                >
                  {{ row.original.reminders_sent }} reminder{{ row.original.reminders_sent === 1 ? '' : 's' }} sent
                </p>
              </template>
              <template #empty>
                <p class="py-8 text-center text-sm text-muted">
                  No BCP is waiting for your sign-off right now.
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

          <UCard
            v-if="(upcoming.data.value?.total ?? 0) > 0"
            :ui="{ body: 'p-0 sm:p-0' }"
          >
            <template #header>
              <h2 class="font-semibold text-highlighted">
                Coming to me ({{ upcoming.data.value?.total ?? 0 }})
              </h2>
            </template>
            <UTable
              :data="upcoming.data.value?.items ?? []"
              :columns="comingColumns"
              :loading="upcoming.status.value === 'pending'"
              :ui="{ tbody: '[&>tr]:cursor-pointer [&>tr:hover]:bg-muted/50' }"
              @select="openReview"
            >
              <template #bcp-cell="{ row }">
                <NuxtLink
                  :to="bcpPath('approval', row.original.id)"
                  class="font-medium text-primary hover:underline"
                  @click.stop
                >
                  {{ row.original.ref_no }} · {{ row.original.name }}
                </NuxtLink>
                <p class="text-xs text-muted">
                  {{ [row.original.org_group, row.original.directorate].filter(Boolean).join(' · ') || '—' }}
                </p>
              </template>
              <template #signer-cell="{ row }">
                {{ row.original.signer || '—' }}
              </template>
              <template #working_days_waiting-cell="{ row }">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="tabular-nums">{{ bcpWaiting(row.original.working_days_waiting) }}</span>
                  <StatusBadge
                    v-if="(row.original.level ?? row.original.wait_level) && (row.original.level ?? row.original.wait_level) !== 'ok'"
                    :scale="biaWaitLevel"
                    :value="(row.original.level ?? row.original.wait_level)!"
                    size="sm"
                  />
                </div>
              </template>
            </UTable>
            <TablePagination
              :page="comingPage"
              :per-page="COMING_PER_PAGE"
              :total="upcoming.data.value?.total ?? 0"
              :to="comingTo"
              label="Coming to me"
            />
          </UCard>
        </div>
      </template>

      <template #history>
        <UCard
          class="mt-4"
          :ui="{ body: 'p-0 sm:p-0' }"
        >
          <template #header>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h2 class="font-semibold text-highlighted">
                My approval history ({{ history.data.value?.total ?? 0 }})
              </h2>
              <UButton
                :to="historyExportUrl"
                external
                download
                color="neutral"
                variant="outline"
                size="sm"
                icon="i-lucide-file-spreadsheet"
                label="Export to Excel"
              />
            </div>
          </template>
          <ListFilterBar
            :filtered="filtered"
            @clear="clearFilters"
          >
            <template #search>
              <UInput
                v-model="search"
                icon="i-lucide-search"
                placeholder="BCP ref. no., name or Group"
                aria-label="Search my history"
                class="w-full"
              />
            </template>
            <USelectMenu
              v-model="action"
              value-key="value"
              :items="actionItems"
              :search-input="false"
              aria-label="Action"
              class="w-48"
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
          <UTable
            :data="history.data.value?.items ?? []"
            :columns="historyColumns"
            :loading="history.status.value === 'pending'"
            :ui="{ tbody: '[&>tr]:cursor-pointer [&>tr:hover]:bg-muted/50' }"
            @select="openHistoryRow"
          >
            <template #at-cell="{ row }">
              {{ formatDateTime(row.original.at) || '—' }}
            </template>
            <template #bcp-cell="{ row }">
              <NuxtLink
                :to="bcpPath('approval', row.original.plan_id)"
                class="font-medium text-primary hover:underline"
                @click.stop
              >
                {{ row.original.ref_no }} · {{ row.original.name }}
              </NuxtLink>
              <p class="text-xs text-muted">
                {{ [row.original.org_group, row.original.directorate].filter(Boolean).join(' · ') || '—' }}
              </p>
            </template>
            <template #step_title-cell="{ row }">
              {{ row.original.step_title || '—' }}
            </template>
            <template #action-cell="{ row }">
              <UBadge
                :color="HISTORY_BADGES[row.original.action]?.color ?? 'neutral'"
                variant="subtle"
                size="sm"
                :label="HISTORY_BADGES[row.original.action]?.label ?? row.original.action"
              />
              <p
                v-if="row.original.note"
                class="mt-1 max-w-xs truncate text-xs text-muted"
              >
                {{ row.original.note }}
              </p>
            </template>
            <template #status_now-cell="{ row }">
              <StatusBadge
                :scale="bcpStatus"
                :value="row.original.status_now"
                size="sm"
              />
            </template>
            <template #empty>
              <p class="py-8 text-center text-sm text-muted">
                No approval history matches these filters.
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

      <template
        v-if="bcm"
        #board
      >
        <UCard
          class="mt-4"
          :ui="{ body: 'p-0 sm:p-0' }"
        >
          <template #header>
            <div class="flex flex-wrap items-center justify-between gap-3">
              <h2 class="font-semibold text-highlighted">
                Active BCP approvals ({{ board.data.value?.total ?? 0 }})
              </h2>
              <div class="flex flex-wrap items-center gap-2">
                <UButton
                  v-if="can('bcp.monitor')"
                  :to="{ path: '/bcp/monitoring', query: { tab: 'bottlenecks' } }"
                  color="neutral"
                  variant="outline"
                  size="sm"
                  icon="i-lucide-chart-column"
                  label="Open Monitoring"
                />
                <UButton
                  :to="exportUrl"
                  external
                  download
                  color="neutral"
                  variant="outline"
                  size="sm"
                  icon="i-lucide-file-spreadsheet"
                  label="Export to Excel"
                />
                <UButton
                  size="sm"
                  icon="i-lucide-bell-ring"
                  :label="`Send reminder (${pickedRows.length})`"
                  :loading="nudgingBulk"
                  :disabled="!pickedRows.length || nudgingBulk"
                  @click="nudgeMany"
                />
              </div>
            </div>
          </template>
          <ListFilterBar
            :filtered="filtered"
            @clear="clearFilters"
          >
            <template #search>
              <UInput
                v-model="search"
                icon="i-lucide-search"
                placeholder="BCP ref. no., name, Group or approver"
                aria-label="Search BCM board"
                class="w-full"
              />
            </template>
            <USelectMenu
              v-model="boardLevel"
              value-key="value"
              :items="boardLevelItems"
              :search-input="false"
              aria-label="Waiting time"
              class="w-48"
            />
            <USelectMenu
              v-model="stepGroup"
              value-key="value"
              :items="stepGroupItems"
              :search-input="false"
              aria-label="Step group"
              class="w-48"
            />
            <USelectMenu
              v-model="directorate"
              value-key="value"
              :items="directorateItems"
              aria-label="Directorate"
              class="w-52"
            />
            <UserPicker
              v-model="approverId"
              placeholder="Any approver"
              aria-label="Approver"
              permission="bcp.access"
              class="w-56"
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
          <UTable
            :data="boardRows"
            :columns="boardColumns"
            :loading="board.status.value === 'pending'"
            :ui="{ tbody: '[&>tr]:cursor-pointer [&>tr:hover]:bg-muted/50' }"
            @select="openReview"
          >
            <template #select-header>
              <UCheckbox
                v-if="actionableBoardRows.length"
                :model-value="allPicked"
                aria-label="Select every actionable BCP on this page"
                @update:model-value="allPicked = $event"
              />
            </template>
            <template #select-cell="{ row }">
              <div @click.stop>
                <UCheckbox
                  :model-value="picked.has(row.original.id)"
                  :disabled="!isAdmin && !row.original.can_act"
                  :aria-label="`Select ${row.original.ref_no}`"
                  @update:model-value="pick(row.original, $event)"
                />
              </div>
            </template>
            <template #bcp-cell="{ row }">
              <NuxtLink
                :to="bcpPath('approval', row.original.id)"
                class="block truncate font-medium text-primary hover:underline"
                @click.stop
              >
                {{ row.original.ref_no }} · {{ row.original.name }}
              </NuxtLink>
              <p class="truncate text-xs text-muted">
                {{ [row.original.org_group, row.original.directorate].filter(Boolean).join(' · ') || '—' }}
              </p>
            </template>
            <template #critical-cell="{ row }">
              <span class="tabular-nums">{{ row.original.critical }}</span>
            </template>
            <template #step_title-cell="{ row }">
              <p class="text-highlighted">
                {{ row.original.step_title || row.original.step_code || '—' }}
              </p>
              <div
                v-if="stepProgress(row.original.steps).items.length"
                class="mt-1 flex items-center gap-1"
              >
                <span
                  v-for="s in stepProgress(row.original.steps).items"
                  :key="s.code"
                  :title="`${s.title} · ${s.name || 'Unassigned'} (${s.status ?? '—'})`"
                  class="inline-block h-1.5 w-3 rounded-full"
                  :class="s.status === 'approved' ? 'bg-success' : s.current ? 'bg-warning' : 'bg-muted'"
                />
                <span class="ms-1 text-xs text-muted tabular-nums">
                  {{ stepProgress(row.original.steps).label }}
                </span>
              </div>
            </template>
            <template #approver-cell="{ row }">
              <p v-if="row.original.approver">
                {{ row.original.approver }}
              </p>
              <UBadge
                v-else
                color="warning"
                variant="subtle"
                size="sm"
                label="Unassigned"
              />
              <p
                v-if="!isAdmin && !row.original.can_act"
                class="text-xs text-muted"
              >
                Your own BCP: view only
              </p>
            </template>
            <template #submitted_by-cell="{ row }">
              {{ row.original.submitted_by || '—' }}
            </template>
            <template #working_days_waiting-cell="{ row }">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="tabular-nums">{{ bcpWaiting(row.original.working_days_waiting) }}</span>
                <StatusBadge
                  v-if="(row.original.level ?? row.original.wait_level) && (row.original.level ?? row.original.wait_level) !== 'ok'"
                  :scale="biaWaitLevel"
                  :value="(row.original.level ?? row.original.wait_level)!"
                  size="sm"
                />
              </div>
              <p
                v-if="row.original.waiting_since"
                class="text-xs text-muted"
              >
                Since {{ formatDate(row.original.waiting_since) }}
                <template v-if="row.original.working_days_in_signoff !== undefined && row.original.working_days_in_signoff !== row.original.working_days_waiting">
                  · {{ row.original.working_days_in_signoff }}d total
                </template>
              </p>
              <p
                v-if="row.original.reminders_sent"
                class="text-xs text-muted"
              >
                {{ row.original.reminders_sent }} reminder{{ row.original.reminders_sent === 1 ? '' : 's' }} sent
              </p>
            </template>
            <template #actions-cell="{ row }">
              <div
                class="flex justify-end"
                @click.stop
              >
                <UDropdownMenu
                  :items="boardActions(row.original)"
                  :content="{ align: 'end' }"
                >
                  <UButton
                    color="neutral"
                    variant="outline"
                    size="sm"
                    trailing-icon="i-lucide-chevron-down"
                    label="Act"
                    :aria-label="`Act on ${row.original.ref_no}`"
                  />
                </UDropdownMenu>
              </div>
            </template>
            <template #empty>
              <p class="py-8 text-center text-sm text-muted">
                No BCP is currently in approval.
              </p>
            </template>
          </UTable>
          <TablePagination
            v-model:per-page="perPage"
            page-sizes
            :page="boardPage"
            :total="board.data.value?.total ?? 0"
            :to="pageTo"
            label="BCM board"
          />
        </UCard>
      </template>
    </UTabs>
  </AppPage>
</template>

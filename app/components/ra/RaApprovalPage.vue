<script setup lang="ts">
import type { DropdownMenuItem, TableColumn } from '@nuxt/ui'
import { parseDate, type CalendarDate } from '@internationalized/date'
import type { RaAssessment, RaHistoryKind, RaHistoryRow, RaSignoffWaiting } from '~/composables/useRa'
import RaChangeSignerModal, { type RaWaitingStep } from '~/components/ra/RaChangeSignerModal.vue'
import RaOnBehalfModal from '~/components/ra/RaOnBehalfModal.vue'

/**
 * RA (or RA Branch) Approval, as SCCA Approval: my inbox (RAs whose current sign-off step is
 * mine, with those coming to me next), my history, and for BCM (ra.manage) the board of every
 * RA in sign-off. A row opens the RA in Approval, where the decision panel above the tabs lets
 * the signer approve it or reject it with a comment. From the board BCM also, as SCCA's, sends a
 * reminder, reassigns the waiting step or approves it on the signer's behalf (with the evidence).
 *
 * Each table is a labelled, focusable region with its sorted column marked (`aria-sort`), and
 * the Excel exports follow the table's sort and filters.
 */
const ra = useRaModule()
const route = useRoute()
const router = useRouter()
const { can } = useAuth()
const confirm = useConfirm()
const toast = useToast()
const changeSignerDialog = useOverlay().create(RaChangeSignerModal)
const onBehalfDialog = useOverlay().create(RaOnBehalfModal)

const bcm = computed(() => can(ra.value.perm.manage))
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
function number(name: string) {
  return Math.max(1, Number(route.query[name]) || 1)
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
const pageOf = (name: ApprovalTab) => computed(() => (tab.value === name ? number('page') : 1))

// --- search and filters of My history and the BCM board, kept in the URL (as SCCA's) --------
function text(name: string) {
  const value = route.query[name]
  return typeof value === 'string' && value ? value : undefined
}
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
const FILTER_KEYS = ['q', 'decision', 'action', 'step', 'wait', 'level', 'reason', 'approver', 'from', 'to'] as const
const filtered = computed(() => FILTER_KEYS.some((key) => !!route.query[key]))
function clearFilters() {
  search.value = ''
  // The sorts survive Clear filters (docs/design-system.md > Sorting).
  const { tab: shown, sort, dir, coming_sort, coming_dir } = route.query
  router.replace({ query: { tab: shown, sort, dir, coming_sort, coming_dir } })
}
const kind = computed(() => ra.value.kind)

// --- my inbox -------------------------------------------------------------------------------

// Every column sorts on the server, as SCCA's tables (`?sort=&dir=`, kept in the URL); dates and
// counts start with the biggest. The sorted column's header has `aria-sort`.
const SORT_FIRST_DESC = ['submitted_at', 'waiting_since', 'working_days_waiting', 'reminders_sent', 'escalated_at', 'at']
const { query: sortQuery, header: sortable, isSorted, sorting } = useTableSort(SORT_FIRST_DESC, { ariaSort: true })
const sortOf = (name: ApprovalTab) => (tab.value === name ? sortQuery.value : {})

const inboxPage = pageOf('inbox')
const comingPage = computed(() => (tab.value === 'inbox' ? number('coming') : 1))
const inbox = useRaInbox(computed(() => ({ kind: kind.value, page: inboxPage.value, per_page: perPage.value, ...sortOf('inbox') })))
// Coming up: nearest step first (the API's order), as SCCA's list.
const upcoming = useRaUpcoming(computed(() => ({ kind: kind.value, page: comingPage.value, per_page: COMING_PER_PAGE })))

/** The step's short name ("LIC"), like SCCA shows it; the rows carry it from their own
 *  configuration version. */
function stepLabel(role: string | null, short?: string | null) {
  return role ? (short || raStepShort(role, ra.value.signoffRoles)) : '—'
}

/** A sortable column, as SCCA's: its accessor (and so its id) is its sort key, and only the
 *  sorted one is marked `enableSorting`, so only its header gets `aria-sort` (the table can mark
 *  only a column with an accessor). The width applies to the header and the cells so the columns
 *  line up. */
function column<T>(key: string, label: string, cls = '', align?: 'center' | 'end'): TableColumn<T> {
  const value = align ? `${cls} text-${align}` : cls
  return { accessorKey: key, header: sortable(label, key, align === 'end'), enableSorting: isSorted(key), meta: { class: { th: value, td: value } } }
}

// Computed lists: the sorted column changes with the URL.
const waitingColumns = computed<TableColumn<RaSignoffWaiting>[]>(() => [
  column('assessment', ra.value.location.single, 'min-w-40'),
  column('ref_no', 'RA ref. no.', 'min-w-32'),
  column('highest_residual_level', 'Highest residual', 'min-w-32', 'center'),
  column('step', 'My step', 'min-w-32'),
  column('submitted_at', 'Submitted date', 'min-w-28'),
  column('submitted_by', 'Submitted by', 'min-w-32'),
  column('level', 'Status', 'min-w-32', 'center'),
  column('working_days_waiting', 'Assess days', 'min-w-28', 'end'),
  column('reminders_sent', 'Reminders sent', 'min-w-24', 'end'),
])

function openReview(_event: Event, row: { original: { id: number } }) {
  navigateTo(raPath(ra.value.kind, 'approval', row.original.id))
}

// --- my history -----------------------------------------------------------------------------

// My history's Decision filter, in SCCA's words (Submitted and Reopened are RA's own); My
// comments are the review comments the user wrote.
const DECISIONS = ['approved', 'rejected', 'reopened', 'approved_on_behalf', 'reassigned', 'submitted', 'comment'] as const
type HistoryDecision = (typeof DECISIONS)[number]
const decision = computed<HistoryDecision | 'all'>({
  get: () => (DECISIONS.includes(route.query.decision as HistoryDecision) ? route.query.decision as HistoryDecision : 'all'),
  set: (value) => setQuery({ decision: value === 'all' ? undefined : value, page: undefined }),
})
const decisionItems = [
  { label: 'All decisions', value: 'all' as const },
  { label: 'Approved', value: 'approved' as const },
  { label: 'Rejected', value: 'rejected' as const },
  { label: 'Reopened', value: 'reopened' as const },
  { label: 'Approved on my behalf', value: 'approved_on_behalf' as const },
  { label: 'Reassigned away from me', value: 'reassigned' as const },
  { label: 'Submitted', value: 'submitted' as const },
  { label: 'My comments', value: 'comment' as const },
]
const DECISION_TONE: Record<RaHistoryKind, 'success' | 'error' | 'info' | 'neutral' | 'warning'> = {
  approved: 'success',
  rejected: 'error',
  reopened: 'warning',
  approved_on_behalf: 'info',
  reassigned: 'warning',
  submitted: 'info',
  signer_changed: 'warning',
  accepted: 'neutral',
  comment: 'neutral',
}
/** The row's decision: the API's words, else (an older API) from the action. */
function decisionOf(row: RaHistoryRow): { kind: RaHistoryKind, label: string } {
  if (row.kind && row.decision) return { kind: row.kind, label: row.decision }
  if (row.on_behalf) return { kind: 'approved_on_behalf', label: 'Approved on behalf' }
  const kind: RaHistoryKind = row.action === 'returned'
    ? (raIsReopen(row) ? 'reopened' : 'rejected')
    : row.action === 'reassigned' ? 'signer_changed' : row.action
  const LABELS: Record<RaHistoryKind, string> = {
    approved: 'Approved', rejected: 'Rejected', reopened: 'Reopened', approved_on_behalf: 'Approved on my behalf',
    reassigned: 'Reassigned away from me', submitted: 'Submitted', signer_changed: 'Signer changed',
    accepted: 'Accepted the revision', comment: 'Comment',
  }
  return { kind, label: LABELS[kind] }
}
/** A signer change: from whom to whom, under the badge. */
function reassignment(row: RaHistoryRow) {
  return row.action === 'reassigned' ? `${row.for_user ?? 'Nobody'} → ${row.to_user ?? '—'}` : null
}

/** The step, highest residual and reason filters (My history; the board has step and level too). */
const historyStep = computed<string>({
  get: () => (route.query.step && (steps.value.some((role) => role.value === route.query.step) || !activeFormula.value) ? String(route.query.step) : 'all'),
  set: (value) => setQuery({ step: value === 'all' ? undefined : value, page: undefined }),
})
const reasonFilter = computed<string>({
  get: () => (RA_REASONS.some((reason) => reason.value === route.query.reason) ? String(route.query.reason) : 'all'),
  set: (value) => setQuery({ reason: value === 'all' ? undefined : value, page: undefined }),
})
const reasonItems = [
  { label: 'Any reason', value: 'all' },
  ...RA_REASONS.map((reason) => ({ label: reason.label, value: reason.value as string })),
]
const historyPage = pageOf('history')
/** My history's filters, for the list and for its Excel export. */
const historyFilters = computed(() => {
  const shown = tab.value === 'history'
  return {
    decision: decision.value === 'all' ? undefined : decision.value,
    step: shown && historyStep.value !== 'all' ? historyStep.value : undefined,
    level: shown && boardLevel.value !== 'all' ? boardLevel.value : undefined,
    reason: shown && reasonFilter.value !== 'all' ? reasonFilter.value : undefined,
    q: shown ? text('q') : undefined,
    from: shown ? text('from') : undefined,
    to: shown ? text('to') : undefined,
  }
})
const history = useRaHistory(computed(() => ({
  kind: kind.value,
  ...historyFilters.value,
  page: historyPage.value,
  per_page: perPage.value,
  ...sortOf('history'),
})))
const historyColumns = computed<TableColumn<RaHistoryRow>[]>(() => [
  column('at', 'Decided on'),
  column('assessment', ra.value.location.single),
  column('role', 'Approval step'),
  column('decision', 'Decision'),
  { ...column<RaHistoryRow>('status_now', 'Status now'), meta: RA_STATUS_COLUMN },
])

// --- BCM board ------------------------------------------------------------------------------

/** The steps of the active configuration version (RA configuration can add steps). */
const { data: activeFormula } = useRaFormula(kind)
const steps = computed(() => raRoleOptions(activeFormula.value, ra.value.signoffRoles))

const WAIT_LEVELS = ['ok', 'reminder', 'escalated'] as const
const boardWait = computed<string>({
  get: () => (WAIT_LEVELS.includes(route.query.wait as typeof WAIT_LEVELS[number]) ? String(route.query.wait) : 'all'),
  set: (value) => setQuery({ wait: value === 'all' ? undefined : value, page: undefined }),
})
const waitItems = [
  { label: 'Any waiting time', value: 'all' },
  ...WAIT_LEVELS.map((level) => ({ label: raWaitLevel[level].label, value: level })),
]
const boardLevel = computed<string>({
  get: () => ([...RA_LEVELS, 'none'].includes(String(route.query.level)) ? String(route.query.level) : 'all'),
  set: (value) => setQuery({ level: value === 'all' ? undefined : value, page: undefined }),
})
const levelItems = [
  { label: 'Any highest residual', value: 'all' },
  ...RA_LEVELS.map((level) => ({ label: raRiskLevel[level].label, value: level })),
  { label: 'Not rated', value: 'none' },
]
const boardApprover = computed<number | null>({
  get: () => Number(route.query.approver) || null,
  set: (value) => setQuery({ approver: value || undefined, page: undefined }),
})
const fromDate = computed<CalendarDate | undefined>({
  get: () => (text('from') ? parseDate(text('from')!) : undefined),
  set: (value) => setQuery({ from: value?.toString(), page: undefined }),
})
const toDate = computed<CalendarDate | undefined>({
  get: () => (text('to') ? parseDate(text('to')!) : undefined),
  set: (value) => setQuery({ to: value?.toString(), page: undefined }),
})
const boardStep = computed<string>({
  get: () => (route.query.step && (steps.value.some((role) => role.value === route.query.step) || !activeFormula.value) ? String(route.query.step) : 'all'),
  set: (value) => setQuery({ step: value === 'all' ? undefined : value, page: undefined }),
})
const boardPage = pageOf('board')
/** The board's filters, for the list and for its Excel export. */
const boardFilters = computed(() => ({
  step: boardStep.value === 'all' ? undefined : boardStep.value,
  reason: tab.value === 'board' && reasonFilter.value !== 'all' ? reasonFilter.value : undefined,
  wait: boardWait.value === 'all' ? undefined : boardWait.value,
  level: boardLevel.value === 'all' ? undefined : boardLevel.value,
  approver_id: boardApprover.value ?? undefined,
  date_from: tab.value === 'board' ? text('from') : undefined,
  date_to: tab.value === 'board' ? text('to') : undefined,
  q: tab.value === 'board' ? text('q') : undefined,
}))
const board = useRaBoard(
  computed(() => ({
    kind: kind.value,
    ...boardFilters.value,
    page: boardPage.value,
    per_page: perPage.value,
    ...sortOf('board'),
  })),
  bcm,
)
const stepItems = computed(() => [
  { label: 'Every step', value: 'all' },
  ...steps.value.map((role) => ({ label: raStepShort(role.value, ra.value.signoffRoles), value: role.value })),
])
const boardColumns = computed<TableColumn<RaSignoffWaiting>[]>(() => [
  { id: 'select', header: '' },
  column('assessment', ra.value.location.single, 'min-w-40'),
  column('ref_no', 'RA ref. no.', 'min-w-32'),
  column('highest_residual_level', 'Highest residual', 'min-w-32', 'center'),
  column('step', 'Current approval step', 'min-w-32'),
  column('signer', 'Approver', 'min-w-32'),
  column('level', 'Status', 'min-w-32', 'center'),
  column('waiting_since', 'Assess since', 'min-w-28'),
  column('working_days_waiting', 'Assess days', 'min-w-28', 'end'),
  column('reminders_sent', 'Reminders sent', 'min-w-24', 'end'),
  column('escalated_at', 'Escalated on', 'min-w-28'),
  { id: 'actions', header: '' },
])

/** BCM board: email the signer now, as SCCA's "Send a reminder now". It counts as a reminder. */
async function nudge(row: RaSignoffWaiting) {
  const ok = await confirm({
    title: `Remind ${row.signer?.name ?? 'the signer'} now?`,
    description: `They get an email asking them to sign off ${row.ref_no ?? row.location.name} (${stepLabel(row.step, row.step_short)}). It counts as a reminder.`,
    confirmLabel: 'Send reminder',
  })
  if (!ok) return
  try {
    const result = await $fetch<{ sent: boolean, assessment: RaAssessment }>(`/api/ra/assessments/${row.id}/nudge`, { method: 'POST' })
    toast.add(result.sent
      ? { title: 'Reminder sent', color: 'success', icon: 'i-lucide-mail-check' }
      : { title: 'The reminder email could not be sent', description: 'See Audit log > Email outbox.', color: 'warning', icon: 'i-lucide-mail-x' })
    await board.refresh()
  } catch (failure) {
    toast.add({ title: apiErrorMessage(failure), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}

// Send reminder (n): the board's selected rows, with the same rules as one reminder.
const boardRows = computed(() => board.data.value?.items ?? [])
const picked = ref<Set<number>>(new Set())
watch(boardRows, () => (picked.value = new Set()))
const pickedRows = computed(() => boardRows.value.filter((row) => picked.value.has(row.id)))
const allPicked = computed<boolean | 'indeterminate'>({
  get: () => {
    if (!boardRows.value.length || !pickedRows.value.length) return false
    return pickedRows.value.length === boardRows.value.length ? true : 'indeterminate'
  },
  set: (value) => (picked.value = new Set(value ? boardRows.value.map((row) => row.id) : [])),
})
function pick(row: RaSignoffWaiting, value: boolean | 'indeterminate') {
  const next = new Set(picked.value)
  if (value === true) next.add(row.id)
  else next.delete(row.id)
  picked.value = next
}

async function nudgeMany() {
  const rows = pickedRows.value
  if (!rows.length) return
  const ok = await confirm({
    title: `Send a reminder to ${rows.length} signer${rows.length === 1 ? '' : 's'}?`,
    description: 'Each current signer gets an email asking them to sign off the RA. Signers already reminded today are skipped. Each counts as a reminder.',
    confirmLabel: `Send reminder (${rows.length})`,
  })
  if (!ok) return
  try {
    const result = await raNudgeMany(rows.map((row) => row.id))
    const sent = result.sent.length
    const skipped = result.skipped.length
    const failed = result.failed.length
    toast.add({
      title: `Sent ${sent} · skipped ${skipped} · failed ${failed}`,
      description: [
        ...result.skipped.map((row) => `${row.ref_no ?? `#${row.id}`}: ${row.reason}`),
        ...(failed ? ['Failed emails are in Audit log > Email outbox.'] : []),
      ].slice(0, 4).join(' · ') || undefined,
      color: failed ? 'warning' : sent ? 'success' : 'neutral',
      icon: failed ? 'i-lucide-mail-x' : 'i-lucide-mail-check',
    })
    picked.value = new Set()
    await board.refresh()
  } catch (failure) {
    toast.add({ title: apiErrorMessage(failure), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}

function waitingStep(row: RaSignoffWaiting): RaWaitingStep {
  return {
    id: row.id,
    kind: ra.value.kind,
    ref: row.ref_no ?? `#${row.id}`,
    location: row.location.name,
    step: stepLabel(row.step, row.step_short),
    signer: row.signer?.name ?? null,
    working_days_waiting: row.working_days_waiting,
  }
}

async function changeSigner(row: RaSignoffWaiting) {
  if (await changeSignerDialog.open({ step: waitingStep(row) }).result) await board.refresh()
}

async function onBehalf(row: RaSignoffWaiting) {
  if (await onBehalfDialog.open({ step: waitingStep(row) }).result) await board.refresh()
}

function boardActions(row: RaSignoffWaiting): DropdownMenuItem[] {
  return [
    { label: 'Open', icon: 'i-lucide-folder-open', to: raPath(ra.value.kind, 'approval', row.id) },
    { label: 'Send a reminder now', icon: 'i-lucide-bell-ring', disabled: !row.signer, onSelect: () => nudge(row) },
    // As SCCA's: nobody acts for the signer of an RA they made (reminders only).
    { label: 'Reassign the step', icon: 'i-lucide-user-round-cog', disabled: row.can_act === false, onSelect: () => changeSigner(row) },
    { label: 'Approve on behalf', icon: 'i-lucide-badge-check', disabled: row.can_act === false, onSelect: () => onBehalf(row) },
  ]
}

const tabs = computed(() => [
  { label: 'My inbox', value: 'inbox', icon: 'i-lucide-inbox', slot: 'inbox' as const, badge: inbox.data.value?.total || undefined },
  { label: 'My history', value: 'history', icon: 'i-lucide-history', slot: 'history' as const },
  ...(bcm.value ? [{ label: 'BCM board', value: 'board', icon: 'i-lucide-kanban', slot: 'board' as const }] : []),
])
</script>

<template>
  <AppPage
    :title="`${ra.title} approval`"
    icon="i-lucide-badge-check"
    description="RAs waiting for your sign-off, the ones you've acted on and, for BCM, every RA in approval."
    :crumbs="[{ label: ra.title, to: raPath(ra.kind, 'monitoring') }, { label: 'Approval' }]"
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
                    :to="raApprovalExportUrl('inbox', { kind, ...sortOf('inbox') })"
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
              :columns="waitingColumns"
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
              <template #assessment-cell="{ row }">
                <NuxtLink
                  :to="raPath(ra.kind, 'approval', row.original.id)"
                  class="font-medium text-primary hover:underline"
                >
                  {{ row.original.location.name }}
                </NuxtLink>
              </template>
              <template #ref_no-cell="{ row }">
                <span class="font-mono text-xs">{{ row.original.ref_no ?? `#${row.original.id}` }}</span>
              </template>
              <template #highest_residual_level-cell="{ row }">
                <StatusBadge
                  v-if="row.original.highest_residual_level"
                  :scale="raRiskLevel"
                  :value="row.original.highest_residual_level"
                  size="sm"
                />
                <span
                  v-else
                  class="text-muted"
                >—</span>
              </template>
              <template #step-cell="{ row }">
                {{ stepLabel(row.original.step, row.original.step_short) }}
              </template>
              <template #submitted_at-cell="{ row }">
                <span class="whitespace-nowrap">{{ formatDate(row.original.submitted_at) || '—' }}</span>
              </template>
              <template #submitted_by-cell="{ row }">
                {{ row.original.submitted_by ?? '—' }}
              </template>
              <template #level-cell="{ row }">
                <StatusBadge
                  :scale="raWaitLevel"
                  :value="row.original.level"
                  size="sm"
                />
              </template>
              <template #working_days_waiting-cell="{ row }">
                <span class="block text-right tabular-nums">{{ raWaiting(row.original.working_days_waiting) }}</span>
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
              page-sizes
              :page="inboxPage"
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
                {{ upcoming.status.value === 'pending' ? 'Loading…' : 'Nothing coming up: no RA in approval has a later step for you.' }}
              </p>
            </div>
            <ul
              v-else
              class="divide-y divide-default"
              data-testid="ra-coming-up"
            >
              <li
                v-for="item in upcoming.data.value.items"
                :key="item.id"
                class="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-6"
              >
                <NuxtLink
                  :to="raPath(ra.kind, 'monitoring', item.id)"
                  class="min-w-0"
                >
                  <span class="font-medium text-highlighted hover:underline">{{ item.location.name }}</span>
                  <span class="block text-xs text-muted">{{ item.ref_no ?? `#${item.id}` }} · now at {{ stepLabel(item.step, item.step_short) }}</span>
                </NuxtLink>
                <span
                  v-if="item.my_step"
                  class="text-sm text-muted"
                >
                  Your step: <span class="font-medium text-highlighted">{{ stepLabel(item.my_step, item.my_step_short) }}</span>,
                  {{ item.steps_before_mine }} step{{ item.steps_before_mine === 1 ? '' : 's' }} away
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
                :placeholder="`${ra.location.single}, ID or ref. no.`"
                aria-label="Search my history"
                class="w-full"
              />
            </template>
            <USelectMenu
              v-model="decision"
              value-key="value"
              :items="decisionItems"
              :search-input="false"
              class="w-56"
              aria-label="Decision"
            />
            <USelectMenu
              v-model="historyStep"
              value-key="value"
              :items="stepItems"
              :search-input="false"
              class="w-48"
              aria-label="Step"
            />
            <USelectMenu
              v-model="boardLevel"
              value-key="value"
              :items="levelItems"
              :search-input="false"
              class="w-48"
              aria-label="Highest residual"
            />
            <USelectMenu
              v-model="reasonFilter"
              value-key="value"
              :items="reasonItems"
              :search-input="false"
              class="w-44"
              aria-label="Reason for assessment"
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
              :to="raApprovalExportUrl('history', { kind, ...historyFilters, ...sortOf('history') })"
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
            <template #assessment-cell="{ row }">
              <NuxtLink
                :to="raRecordPath(ra.kind, row.original.assessment)"
                class="font-medium text-primary hover:underline"
              >
                {{ row.original.assessment.location.name }}
              </NuxtLink>
              <p class="text-xs text-muted">
                <span class="font-mono">{{ row.original.assessment.ref_no ?? `#${row.original.assessment.id}` }}</span><template v-if="row.original.assessment.highest_residual_level">
                  · {{ raRiskLevel[row.original.assessment.highest_residual_level].label }}
                </template>
              </p>
            </template>
            <template #role-cell="{ row }">
              {{ stepLabel(row.original.role, row.original.role_short) }}
            </template>
            <template #decision-cell="{ row }">
              <UBadge
                :color="DECISION_TONE[decisionOf(row.original).kind]"
                variant="subtle"
                size="sm"
                :label="decisionOf(row.original).label"
              />
              <p
                v-if="reassignment(row.original)"
                class="mt-1 text-xs text-muted"
              >
                {{ reassignment(row.original) }}
              </p>
              <p
                v-if="row.original.by"
                class="mt-1 text-xs text-muted"
              >
                by {{ row.original.by }}
              </p>
              <p
                v-if="row.original.note ?? row.original.comment"
                class="mt-1 max-w-md whitespace-pre-line text-xs text-muted"
              >
                “{{ row.original.note ?? row.original.comment }}”
              </p>
            </template>
            <template #status_now-cell="{ row }">
              <StatusBadge
                :scale="raStatus"
                :value="raStatusKey(row.original.assessment)"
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
            page-sizes
            :page="historyPage"
            :total="history.data.value?.total ?? 0"
            :to="pageTo"
            label="My history"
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
          <ListFilterBar
            :filtered="filtered"
            @clear="clearFilters"
          >
            <template #search>
              <UInput
                v-model="search"
                icon="i-lucide-search"
                :placeholder="`${ra.location.single}, ID or ref. no.`"
                aria-label="Search the board"
                class="w-full"
              />
            </template>
            <USelectMenu
              v-model="boardStep"
              value-key="value"
              :items="stepItems"
              :search-input="false"
              class="w-56"
              aria-label="Step"
            />
            <USelectMenu
              v-model="reasonFilter"
              value-key="value"
              :items="reasonItems"
              :search-input="false"
              class="w-44"
              aria-label="Reason for assessment"
            />
            <USelectMenu
              v-model="boardWait"
              value-key="value"
              :items="waitItems"
              :search-input="false"
              class="w-44"
              aria-label="Waiting time"
            />
            <USelectMenu
              v-model="boardLevel"
              value-key="value"
              :items="levelItems"
              :search-input="false"
              class="w-48"
              aria-label="Highest residual"
            />
            <UserPicker
              v-model="boardApprover"
              placeholder="Any approver"
              aria-label="Approver"
              :permission="ra.perm.access"
              class="w-56"
            />
            <DatePicker
              v-model="fromDate"
              class="w-40"
              placeholder="From"
              aria-label="Assessment date from"
            />
            <DatePicker
              v-model="toDate"
              class="w-40"
              placeholder="To"
              aria-label="Assessment date to"
            />
          </ListFilterBar>
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-default px-4 py-2">
            <p class="text-sm text-muted">
              Reminders and escalation follow
              <NuxtLink
                v-if="can('ra.config.view')"
                to="/admin/ra-config?tab=reminders"
                class="text-primary hover:underline"
              >RA configuration > Reminders and escalation</NuxtLink><span v-else>the RA reminder rules</span>.
            </p>
            <div class="flex flex-wrap gap-2">
              <UButton
                :to="raApprovalExportUrl('board', { kind, ...boardFilters, ...sortOf('board') })"
                external
                download
                color="neutral"
                variant="outline"
                icon="i-lucide-file-spreadsheet"
                label="Export to Excel"
              />
              <UButton
                icon="i-lucide-bell-ring"
                :label="`Send reminder (${pickedRows.length})`"
                :disabled="!pickedRows.length"
                @click="nudgeMany"
              />
            </div>
          </div>
          <UTable
            :data="boardRows"
            :columns="boardColumns"
            :sorting="sorting"
            :sorting-options="SERVER_SORTING"
            caption="Approval board"
            role="region"
            aria-label="Approval board"
            tabindex="0"
            :loading="board.status.value === 'pending'"
            :ui="{ th: 'first:ps-4 last:pe-4 whitespace-nowrap', td: 'first:ps-4 last:pe-4 align-top' }"
          >
            <template #select-header>
              <UCheckbox
                v-if="boardRows.length"
                v-model="allPicked"
                aria-label="Select every RA on this page"
              />
            </template>
            <template #select-cell="{ row }">
              <UCheckbox
                :model-value="picked.has(row.original.id)"
                :aria-label="`Select ${row.original.ref_no ?? row.original.location.name}`"
                @update:model-value="pick(row.original, $event)"
              />
            </template>
            <template #assessment-cell="{ row }">
              <NuxtLink
                :to="raPath(ra.kind, 'approval', row.original.id)"
                class="font-medium text-primary hover:underline"
              >
                {{ row.original.location.name }}
              </NuxtLink>
            </template>
            <template #ref_no-cell="{ row }">
              <span class="font-mono text-xs">{{ row.original.ref_no ?? `#${row.original.id}` }}</span>
            </template>
            <template #highest_residual_level-cell="{ row }">
              <StatusBadge
                v-if="row.original.highest_residual_level"
                :scale="raRiskLevel"
                :value="row.original.highest_residual_level"
                size="sm"
              />
              <span
                v-else
                class="text-muted"
              >—</span>
            </template>
            <template #step-cell="{ row }">
              {{ stepLabel(row.original.step, row.original.step_short) }}
            </template>
            <template #signer-cell="{ row }">
              {{ row.original.signer?.name ?? '—' }}
              <p
                v-if="row.original.can_act === false"
                class="text-xs text-muted"
              >
                Your own RA: reminders only
              </p>
            </template>
            <template #level-cell="{ row }">
              <StatusBadge
                :scale="raWaitLevel"
                :value="row.original.level"
                size="sm"
              />
            </template>
            <template #waiting_since-cell="{ row }">
              <span class="whitespace-nowrap">{{ formatDate(row.original.waiting_since) || '—' }}</span>
            </template>
            <template #working_days_waiting-cell="{ row }">
              <span class="block text-right tabular-nums">{{ raWaiting(row.original.working_days_waiting) }}</span>
            </template>
            <template #reminders_sent-cell="{ row }">
              <span class="block text-right tabular-nums">{{ row.original.reminders_sent }}</span>
            </template>
            <template #escalated_at-cell="{ row }">
              <span
                v-if="row.original.escalated_at"
                class="whitespace-nowrap text-error"
              >{{ formatDate(row.original.escalated_at) }}</span>
              <span
                v-else
                class="text-muted"
              >—</span>
            </template>
            <template #actions-cell="{ row }">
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
                  :aria-label="`Act on ${row.original.ref_no ?? row.original.location.name}`"
                />
              </UDropdownMenu>
            </template>
            <template #empty>
              <p class="py-6 text-center text-sm text-muted">
                {{ filtered ? 'Nothing in approval matches these filters.' : 'Nothing is in approval.' }}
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

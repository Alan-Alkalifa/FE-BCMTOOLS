<script setup lang="ts">
import type { DropdownMenuItem, TableColumn } from '@nuxt/ui'
import { parseDate, today as todayIn, type CalendarDate } from '@internationalized/date'
import type { BcpMonitoringFilters, BcpMonitoringState, BcpMonitorRow, BcpRenewalBucket } from '~/composables/useBcpMonitoring'

/**
 * BCP › Monitoring, laid out as BIA Monitoring: every Group's BCP in the same four status groups
 * (Draft, In Approval, Final, In Renewal), with the Groups whose final BIA has a business critical
 * function and no BCP yet counted as Waiting for Submission Task. Read-only: a BCP opens in
 * /bcp/monitoring/:id, a Group still waiting opens its BIA.
 */
definePageMeta({ permission: 'bcp.access' })

const route = useRoute()
const router = useRouter()
const { can } = useAuth()
const toast = useToast()

const TABS = ['overview', 'renewals', 'register', 'bottlenecks'] as const
type MonitorTab = (typeof TABS)[number]
const perPage = useRowsPerPage()
const { query: sortQuery, header: sortable } = useTableSort([
  'ref_no',
  'org_group',
  'status',
  'critical',
  'finalised_at',
  'renewal_date',
  'updated_at',
  'waiting_since',
  'working_days_waiting',
  'working_days_in_signoff',
])

const tab = computed<MonitorTab>({
  get: () => (TABS.includes(route.query.tab as MonitorTab) ? route.query.tab as MonitorTab : 'overview'),
  set: (value) => router.replace({ query: { ...route.query, tab: value === 'overview' ? undefined : value, page: undefined, sort: undefined, dir: undefined } }),
})

function text(name: string) {
  const value = route.query[name]
  return typeof value === 'string' && value ? value : undefined
}

function setQuery(patch: Record<string, string | undefined>) {
  router.replace({ query: { ...route.query, ...patch, page: undefined } })
}

// --- filters, kept in the URL so a filtered view can be shared -------------------------------

const STATES: BcpMonitoringState[] = [
  'draft_group', 'waiting_submission', 'not_started', 'need_revision', 'in_revision',
  'in_signoff', 'waiting_approval', 'escalated',
  'final_group', 'full_approved', 'expired', 'cancelled', 'invalid',
  'in_renewal', 'due_90', 'due_60', 'due_30', 'overdue', 'needs_sync',
]

const filters = computed<BcpMonitoringFilters>(() => ({
  q: text('q'),
  state: STATES.includes(text('state') as BcpMonitoringState) ? text('state') as BcpMonitoringState : undefined,
  directorate: text('directorate'),
  sub_directorate: text('sub_directorate'),
  org_group: text('org_group'),
  from: text('from'),
  to: text('to'),
}))
const page = computed(() => Math.max(1, Number(route.query.page) || 1))

const state = computed<string>({
  get: () => filters.value.state ?? 'any',
  set: (value) => setQuery({ state: value === 'any' ? undefined : value }),
})
const stateItems = [
  { label: 'Any status', value: 'any' },
  { label: 'Draft: All', value: 'draft_group' },
  { label: 'Draft: Waiting for Submission Task', value: 'waiting_submission' },
  { label: 'Draft: No BCP yet', value: 'not_started' },
  { label: 'Draft: Need Revision', value: 'need_revision' },
  { label: 'Draft: In Revision', value: 'in_revision' },
  { label: 'In Approval: All', value: 'in_signoff' },
  { label: 'In Approval: Waiting for Approval', value: 'waiting_approval' },
  { label: 'In Approval: Escalated', value: 'escalated' },
  { label: 'Final: All', value: 'final_group' },
  { label: 'Final: Full Approved', value: 'full_approved' },
  { label: 'Final: Expired', value: 'expired' },
  { label: 'Final: Cancelled', value: 'cancelled' },
  { label: 'Final: Invalid', value: 'invalid' },
  { label: 'In Renewal: All', value: 'in_renewal' },
  { label: 'In Renewal: Due in 90 days', value: 'due_90' },
  { label: 'In Renewal: Due in 60 days', value: 'due_60' },
  { label: 'In Renewal: Due in 30 days', value: 'due_30' },
  { label: 'In Renewal: Overdue', value: 'overdue' },
  { label: 'Needs sync with BIA', value: 'needs_sync' },
]

const { data: orgData } = useBcpMonitoringOrgValues(filters)
type OrgField = 'directorate' | 'sub_directorate' | 'org_group'
function orgFilter(field: OrgField) {
  return computed<string>({
    get: () => filters.value[field] ?? 'all',
    set: (value) => setQuery({ [field]: value === 'all' ? undefined : value }),
  })
}
const directorate = orgFilter('directorate')
const subDirectorate = orgFilter('sub_directorate')
const group = orgFilter('org_group')
function orgItems(all: string, values: string[] | undefined) {
  return [{ label: all, value: 'all' }, ...(values ?? []).map((name) => ({ label: name, value: name }))]
}
const directorateItems = computed(() => orgItems('All directorates', orgData.value?.directorates))
const subDirectorateItems = computed(() => orgItems('All sub directorates', orgData.value?.sub_directorates))
const groupItems = computed(() => orgItems('All groups', orgData.value?.groups))

// Period, as BIA Monitoring: on the date the BCP became final (else submitted, else created).
type Period = 'all' | 'month' | 'quarter' | 'year' | '12m' | `year:${number}` | 'custom'
const today = todayIn('Asia/Jakarta')
const pad = (n: number) => String(n).padStart(2, '0')
const monthStart = `${today.year}-${pad(today.month)}-01`
const monthEnd = `${today.year}-${pad(today.month)}-${pad(new Date(today.year, today.month, 0).getDate())}`
const quarterStartMonth = Math.floor((today.month - 1) / 3) * 3 + 1
const quarterStart = `${today.year}-${pad(quarterStartMonth)}-01`
const quarterEnd = `${today.year}-${pad(quarterStartMonth + 2)}-${pad(new Date(today.year, quarterStartMonth + 2, 0).getDate())}`
const yearStart = `${today.year}-01-01`
const yearAgo = today.subtract({ years: 1 }).toString()

const overview = useBcpOverview(filters)

const pastYears = computed(() =>
  [...new Set([...(overview.data.value?.available_years ?? []), today.year - 1])]
    .filter((yr) => yr !== today.year)
    .sort((a, b) => b - a),
)
const period = computed<Period>({
  get: () => {
    const { from, to } = filters.value
    if (!from && !to) return 'all'
    if (from === monthStart && to === monthEnd) return 'month'
    if (from === quarterStart && to === quarterEnd) return 'quarter'
    if (from === yearStart && !to) return 'year'
    if (from === yearAgo && !to) return '12m'
    const full = from?.match(/^(\d{4})-01-01$/)
    if (full && to === `${full[1]}-12-31` && pastYears.value.includes(Number(full[1]))) return `year:${Number(full[1])}` as Period
    return 'custom'
  },
  set: (value) => {
    if (value === 'all') return setQuery({ from: undefined, to: undefined })
    if (value === 'month') return setQuery({ from: monthStart, to: monthEnd })
    if (value === 'quarter') return setQuery({ from: quarterStart, to: quarterEnd })
    if (value === 'year') return setQuery({ from: yearStart, to: undefined })
    if (value === '12m') return setQuery({ from: yearAgo, to: undefined })
    if (value.startsWith('year:')) {
      const yr = Number(value.slice(5))
      return setQuery({ from: `${yr}-01-01`, to: `${yr}-12-31` })
    }
    setQuery({ from: filters.value.from ?? yearStart, to: filters.value.to ?? today.toString() })
  },
})
const periodItems = computed(() => [
  { label: 'All periods', value: 'all' as const },
  { label: 'This month', value: 'month' as const },
  { label: 'This quarter', value: 'quarter' as const },
  { label: 'This year', value: 'year' as const },
  { label: 'Last 12 months', value: '12m' as const },
  ...pastYears.value.map((yr) => ({ label: `Year ${yr}`, value: `year:${yr}` as Period })),
  { label: 'Custom range', value: 'custom' as const },
])
const fromDate = computed<CalendarDate | undefined>({
  get: () => (filters.value.from ? parseDate(filters.value.from) : undefined),
  set: (value) => setQuery({ from: value?.toString() }),
})
const toDate = computed<CalendarDate | undefined>({
  get: () => (filters.value.to ? parseDate(filters.value.to) : undefined),
  set: (value) => setQuery({ to: value?.toString() }),
})
const periodSummary = computed(() => {
  const { from, to } = filters.value
  if (!from && !to) return 'All dates'
  if (from && to) return `${formatDate(from)} – ${formatDate(to)}`
  if (from) return `From ${formatDate(from)}`
  return `Until ${formatDate(to!)}`
})

const search = ref(filters.value.q ?? '')
let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(search, (value) => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    if (value.trim() !== (filters.value.q ?? '')) setQuery({ q: value.trim() || undefined })
  }, 300)
})
onBeforeUnmount(() => clearTimeout(searchTimer))

const filtered = computed(() => Object.values(filters.value).some(Boolean))
function clearFilters() {
  search.value = ''
  router.replace({ query: { tab: route.query.tab } })
}

// --- data ------------------------------------------------------------------------------------

const bucket = computed<BcpRenewalBucket | undefined>(() => {
  const value = text('bucket')
  return value === 'overdue' || value === 'due_30' || value === 'due_60' || value === 'due_90' ? value : undefined
})
const paged = computed(() => ({ ...filters.value, page: page.value, per_page: perPage.value }))
const renewals = useBcpRenewals(computed(() => ({ ...paged.value, bucket: bucket.value })))
const register = useBcpRegister(computed(() => ({ ...paged.value, ...(tab.value === 'register' ? sortQuery.value : {}) })))
const bottlenecks = useBcpBottlenecks(computed(() => ({ ...paged.value, ...(tab.value === 'bottlenecks' ? sortQuery.value : {}) })))
const stepAverages = useBcpStepAverages(filters)

function plural(count: number, one: string, many = `${one}s`) {
  return `${formatNumber(count, 0)} ${count === 1 ? one : many}`
}

function cardLink(target: Record<string, string | undefined>) {
  return { query: { ...route.query, ...target, page: undefined } }
}

const cardSections = computed(() => {
  const value = overview.data.value?.cards
  return [
    {
      groupKey: 'draft',
      title: 'Draft',
      cols: 'sm:grid-cols-3',
      cards: [
        { key: 'need_revision', label: 'Need Revision', hint: 'Rejected by approver; no action yet', icon: 'i-lucide-undo-2', value: value?.need_revision ?? 0, to: { tab: 'register', state: 'need_revision' }, tone: 'error' as const },
        { key: 'in_revision', label: 'In Revision', hint: 'Rejected by approver; revision in progress', icon: 'i-lucide-pencil-line', value: value?.in_revision ?? 0, to: { tab: 'register', state: 'in_revision' }, tone: 'warning' as const },
        { key: 'waiting_submission', label: 'Waiting for Submission Task', hint: `Unsubmitted drafts & ${formatNumber(value?.not_started ?? 0, 0)} Groups with no BCP yet`, icon: 'i-lucide-file-pen', value: value?.waiting_submission ?? 0, to: { tab: 'register', state: 'waiting_submission' }, tone: 'neutral' as const },
      ],
    },
    {
      groupKey: 'in_approval',
      title: 'In Approval',
      cols: 'sm:grid-cols-2',
      cards: [
        { key: 'in_approval', label: 'In Approval', hint: 'All BCPs waiting for sign-off (incl. escalated)', icon: 'i-lucide-hourglass', value: value?.in_signoff ?? 0, to: { tab: 'bottlenecks', state: undefined }, tone: 'warning' as const },
        { key: 'escalated', label: 'Escalated', hint: 'In approval ≥ 7 working days on the current step', icon: 'i-lucide-siren', value: value?.escalated ?? 0, to: { tab: 'bottlenecks', state: undefined }, tone: 'error' as const },
      ],
    },
    {
      groupKey: 'final',
      title: 'Final',
      cols: 'sm:grid-cols-2 xl:grid-cols-4',
      cards: [
        { key: 'full_approved', label: 'Full Approved', hint: 'Final BCP, its BIA > 90 days before renewal', icon: 'i-lucide-badge-check', value: value?.full_approved ?? 0, to: { tab: 'register', state: 'full_approved' }, tone: 'neutral' as const },
        { key: 'expired', label: 'Expired', hint: 'Replaced by a newer final BCP of the same Group; kept for history', icon: 'i-lucide-archive', value: value?.expired ?? 0, to: { tab: 'register', state: 'expired' }, tone: 'neutral' as const },
        { key: 'cancelled', label: 'Cancelled', hint: 'Stopped before it became final; the Group needs a new BCP', icon: 'i-lucide-ban', value: value?.cancelled ?? 0, to: { tab: 'register', state: 'cancelled' }, tone: 'neutral' as const },
        { key: 'invalid', label: 'Invalid', hint: 'Its Group changed in the organization (renamed, merged, closed); needs a new BCP', icon: 'i-lucide-octagon-x', value: value?.invalid ?? 0, to: { tab: 'register', state: 'invalid' }, tone: 'error' as const },
      ],
    },
    {
      groupKey: 'in_renewal',
      title: 'In Renewal',
      cols: 'sm:grid-cols-2 xl:grid-cols-4',
      cards: [
        { key: 'overdue', label: 'Overdue', hint: 'Its BIA is past its renewal date', icon: 'i-lucide-circle-alert', value: value?.overdue ?? 0, to: { tab: 'renewals', bucket: 'overdue', state: undefined }, tone: 'error' as const },
        { key: 'due_30', label: 'Due in 30 days', hint: 'Its BIA is due for renewal in 0–30 days', icon: 'i-lucide-calendar-clock', value: value?.due_30 ?? 0, to: { tab: 'renewals', bucket: 'due_30', state: undefined }, tone: 'warning' as const },
        { key: 'due_60', label: 'Due in 60 days', hint: 'Its BIA is due for renewal in 31–60 days', icon: 'i-lucide-calendar', value: value?.due_60 ?? 0, to: { tab: 'renewals', bucket: 'due_60', state: undefined }, tone: 'neutral' as const },
        { key: 'due_90', label: 'Due in 90 days', hint: 'Its BIA is due for renewal in 61–90 days', icon: 'i-lucide-calendar', value: value?.due_90 ?? 0, to: { tab: 'renewals', bucket: 'due_90', state: undefined }, tone: 'neutral' as const },
      ],
    },
  ]
})

const statusGroupColors: Record<string, string> = {
  draft: '#94a3b8',
  in_approval: '#f59e0b',
  final: '#16a34a',
  in_renewal: '#dc2626',
}
const statusGroupTarget: Record<string, Record<string, string | undefined>> = {
  draft: { tab: 'register', state: 'draft_group' },
  in_approval: { tab: 'bottlenecks', state: undefined },
  final: { tab: 'register', state: 'final_group' },
  in_renewal: { tab: 'renewals', state: undefined },
}
const totalRows = computed(() => (overview.data.value?.by_status_group ?? []).reduce((sum, r) => sum + r.count, 0))
const pieItems = computed(() =>
  (overview.data.value?.by_status_group ?? []).map((row) => ({
    key: row.group,
    label: row.label,
    value: row.count,
    pct: totalRows.value ? Math.round((row.count / totalRows.value) * 100) : 0,
    color: statusGroupColors[row.group] ?? '#94a3b8',
    details: cardSections.value.find((s) => s.groupKey === row.group)?.cards.map((c) => ({ label: c.label, value: c.value })),
  })),
)
function inspectStatusGroup(key: string) {
  navigateTo(cardLink(statusGroupTarget[key] ?? { tab: 'register' }))
}

const directorateBars = computed(() =>
  (overview.data.value?.by_directorate ?? []).map((row) => ({ label: row.directorate, value: row.count })),
)
const directorateSummary = computed(() => {
  const top = directorateBars.value[0]
  return top ? `${plural(totalRows.value, 'BCP or Group', 'BCPs and Groups')} across ${plural(directorateBars.value.length, 'directorate')}; the most in ${top.label} (${formatNumber(top.value, 0)}).` : ''
})
const monthPoints = computed(() => (overview.data.value?.finalised_per_month ?? []).map((row) => ({ month: row.month, value: row.plans })))
const monthWindow = computed(() => (filters.value.from || filters.value.to ? 'in the selected period' : 'in the last 12 months'))
const monthSummary = computed(() => {
  const total = monthPoints.value.reduce((sum, row) => sum + row.value, 0)
  const top = monthPoints.value.toSorted((a, b) => b.value - a.value)[0]
  return top && total ? `${plural(total, 'BCP')} became final ${monthWindow.value}. The most in ${formatMonth(top.month)} (${formatNumber(top.value, 0)}).` : ''
})

const stepRows = computed(() => (stepAverages.data.value?.items ?? []).filter((row) => row.approvals > 0 && row.average_working_days !== null))
const stepBars = computed(() => stepRows.value.map((row) => ({ label: row.step_title, value: row.average_working_days ?? 0 })))
const stepSummary = computed(() => {
  const slowest = stepRows.value.toSorted((a, b) => (b.average_working_days ?? 0) - (a.average_working_days ?? 0))[0]
  return slowest ? `Slowest step: ${slowest.step_title}, ${formatNumber(slowest.average_working_days, 1)} working days on average.` : ''
})

// --- tables ----------------------------------------------------------------------------------

function sortCol(id: string, label: string, width = 'min-w-28', right = false): TableColumn<BcpMonitorRow> {
  return { id, accessorKey: id, header: sortable(label, id, right), meta: { class: { th: `${width}${right ? ' text-right' : ''}`, td: width } } }
}
function plainCol(id: string, label: string, width = 'min-w-28'): TableColumn<BcpMonitorRow> {
  return { id, accessorKey: id, header: label, meta: { class: { th: width, td: width } } }
}

const registerColumns: TableColumn<BcpMonitorRow>[] = [
  sortCol('org_group', 'Group', 'min-w-48'),
  sortCol('ref_no', 'BCP ref. no.', 'min-w-32'),
  sortCol('status', 'Status', 'min-w-44'),
  plainCol('bia_ref_no', 'Source BIA ref. no.', 'min-w-32'),
  plainCol('group_code', 'Group ID', 'min-w-28'),
  sortCol('critical', 'Critical functions', 'min-w-28', true),
  plainCol('coordinator', 'BCM Coordinator', 'min-w-40'),
  plainCol('alternate', 'Alternate', 'min-w-40'),
  sortCol('finalised_at', 'Final on', 'min-w-28'),
  sortCol('renewal_date', 'Review date', 'min-w-28'),
  sortCol('updated_at', 'Last saved', 'min-w-28'),
]

// A fixed 44 px: the pinned Group column sits right after it, at the width the table is told
// (TanStack's default is 150 px, which left a gap the scrolled columns showed through).
const selectCol: TableColumn<BcpMonitorRow> = { id: 'select', header: '', size: 44, meta: { class: { th: 'w-11 min-w-11 max-w-11', td: 'w-11 min-w-11 max-w-11' } } }
const actionsCol: TableColumn<BcpMonitorRow> = { id: 'actions', header: '' }

// Checkbox + Group stay at the left edge and the row's action at the right while the table scrolls.
// No vertical rules: the BCM Tools tables have none (bug report 4 Dec); the pinned cells only
// take the page background so the scrolled cells don't show through.
const pinning = { left: ['select', 'org_group'], right: ['actions'] }
const pinnedUi = {
  th: 'first:ps-4 last:pe-4 whitespace-nowrap data-[pinned]:bg-default',
  td: 'first:ps-4 last:pe-4 align-top data-[pinned]:bg-default',
}

const renewalColumns: TableColumn<BcpMonitorRow>[] = [
  ...(can('bcp.remind') ? [selectCol] : []),
  plainCol('org_group', 'Group', 'min-w-48'),
  plainCol('days_left', 'Due', 'min-w-36'),
  plainCol('renewal_date', 'Review date', 'min-w-28'),
  plainCol('ref_no', 'Last final BCP', 'min-w-32'),
  plainCol('finalised_at', 'Last final BCP date', 'min-w-32'),
  plainCol('bia_ref_no', 'Source BIA ref. no.', 'min-w-32'),
  plainCol('group_code', 'Group ID', 'min-w-28'),
  plainCol('coordinator', 'BCM Coordinator', 'min-w-40'),
  plainCol('alternate', 'Alternate', 'min-w-40'),
  plainCol('renewal_notices', 'Reminders sent', 'min-w-32'),
  actionsCol,
]

/** Renewals' Act menu, as BIA Monitoring's: open the final BCP or its BIA, send a reminder. */
function renewalActions(row: BcpMonitorRow): DropdownMenuItem[] {
  return [
    { label: 'Open final BCP', icon: 'i-lucide-file-check', to: record(row) },
    {
      label: 'Open source BIA',
      icon: 'i-lucide-file-spreadsheet',
      disabled: !row.bia_id,
      to: row.bia_id ? biaPath('monitoring', row.bia_id) : undefined,
    },
    ...(row.bia_renewed && row.latest_bia_id
      ? [{ label: `Open renewed BIA (${row.latest_bia_ref_no})`, icon: 'i-lucide-file-plus-2', to: biaPath('monitoring', row.latest_bia_id) }]
      : []),
    ...(can('bcp.remind')
      ? [{ label: 'Send renewal reminder', icon: 'i-lucide-bell-ring', disabled: !!sending.renewals, onSelect: () => remind('renewals', [row.id!]) }]
      : []),
  ]
}

const bottleneckColumns: TableColumn<BcpMonitorRow>[] = [
  ...(can('bcp.remind') ? [selectCol] : []),
  plainCol('org_group', 'Group', 'min-w-48'),
  plainCol('ref_no', 'BCP ref. no.', 'min-w-32'),
  plainCol('step_title', 'Current approval step', 'min-w-40'),
  plainCol('signer', 'Approver', 'min-w-40'),
  plainCol('level', 'Status', 'min-w-36'),
  sortCol('waiting_since', 'Assess since', 'min-w-32'),
  sortCol('working_days_waiting', 'Assess days', 'min-w-28', true),
  sortCol('working_days_in_signoff', 'Working days in approval', 'min-w-36', true),
  plainCol('reminders_sent', 'Reminders sent', 'min-w-32'),
  ...(can('bcp.remind') ? [actionsCol] : []),
]

// --- reminders, as BIA Monitoring: tick rows and send, or Remind on one row ---------------------

type RemindKind = 'renewals' | 'bottlenecks'
const picked = reactive<Record<RemindKind, Set<number>>>({ renewals: new Set(), bottlenecks: new Set() })
const sending = reactive<Record<RemindKind, Set<number> | null>>({ renewals: null, bottlenecks: null })
const pageRows = (kind: RemindKind) => (kind === 'renewals' ? renewals : bottlenecks).data.value?.items ?? []
watch(() => renewals.data.value, () => (picked.renewals = new Set()))
watch(() => bottlenecks.data.value, () => (picked.bottlenecks = new Set()))

function pickRow(kind: RemindKind, row: BcpMonitorRow, value: boolean | 'indeterminate') {
  const next = new Set(picked[kind])
  if (value === true && row.id) next.add(row.id)
  else if (row.id) next.delete(row.id)
  picked[kind] = next
}
function allPicked(kind: RemindKind) {
  return computed<boolean | 'indeterminate'>({
    get: () => {
      const rows = pageRows(kind)
      if (!rows.length || !picked[kind].size) return false
      return picked[kind].size === rows.length ? true : 'indeterminate'
    },
    set: (value) => (picked[kind] = new Set(value ? pageRows(kind).map((row) => row.id!).filter(Boolean) : [])),
  })
}
const allRenewals = allPicked('renewals')
const allBottlenecks = allPicked('bottlenecks')

async function remind(kind: RemindKind, ids: number[]) {
  if (!ids.length) return
  sending[kind] = new Set(ids)
  try {
    const result = await bcpRemind(kind, ids)
    const sent = result.reminded.length
    const why = result.skipped.map((row) => `${row.group ?? row.ref_no ?? `#${row.id}`}: ${row.reason}`)
    const noun = kind === 'renewals' ? 'renewal reminder' : 'approval reminder'
    toast.add({
      title: `Sent ${plural(sent, noun)}${why.length ? `, skipped ${why.length}` : ''}`,
      description: why.length
        ? why.slice(0, 3).join(' · ')
        : result.reminded.map((row) => (row.signer ? `${row.group} (${row.signer})` : row.group)).slice(0, 3).join(' · '),
      color: sent ? 'success' : 'warning',
      icon: sent ? 'i-lucide-bell-ring' : 'i-lucide-circle-alert',
    })
    picked[kind] = new Set()
    await (kind === 'renewals' ? renewals : bottlenecks).refresh()
  } catch (failure) {
    toast.add({ title: 'Could not send the reminder', description: apiErrorMessage(failure), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    sending[kind] = null
  }
}

const renewalCards = [
  { bucket: 'overdue' as const, label: 'Overdue', hint: 'Past the review date', icon: 'i-lucide-circle-alert', tone: 'error' as const },
  { bucket: 'due_30' as const, label: 'Due in 30 days', hint: 'Review date within 30 days', icon: 'i-lucide-calendar-clock', tone: 'warning' as const },
  { bucket: 'due_60' as const, label: 'Due in 60 days', hint: 'Review date in 31 to 60 days', icon: 'i-lucide-calendar', tone: 'info' as const },
  { bucket: 'due_90' as const, label: 'Due in 90 days', hint: 'Review date in 61 to 90 days', icon: 'i-lucide-calendar', tone: 'info' as const },
]

function daysLeft(row: BcpMonitorRow) {
  if (row.days_left === null) return ''
  if (row.days_left < 0) return `${-row.days_left} days overdue`
  if (row.days_left === 0) return 'Due today'
  return `${row.days_left} days left`
}

/** A BCP opens read-only in Monitoring; a Group with no BCP yet opens its final BIA. */
function record(row: BcpMonitorRow) {
  if (row.kind === 'plan' && row.id) return { path: bcpPath('monitoring', row.id), query: { from: tab.value } }
  if (row.bia_id) return { path: biaPath('monitoring', row.bia_id) }
  return undefined
}

const tabs = [
  { label: 'Overview', value: 'overview', icon: 'i-lucide-layout-dashboard', slot: 'overview' as const },
  { label: 'Renewals', value: 'renewals', icon: 'i-lucide-calendar-clock', slot: 'renewals' as const },
  { label: 'List', value: 'register', icon: 'i-lucide-list', slot: 'register' as const },
  { label: 'Approval', value: 'bottlenecks', icon: 'i-lucide-hourglass', slot: 'bottlenecks' as const },
]

function pageTo(next: number) {
  return { query: { ...route.query, page: next > 1 ? next : undefined } }
}
</script>

<template>
  <AppPage
    title="BCP monitoring"
    icon="i-lucide-chart-column"
    description="Every Group's Business Continuity Plan: what is still a draft, what waits for sign-off, what is final and what is due for review."
    :crumbs="[{ label: 'BCP' }, { label: 'Monitoring' }]"
  >
    <UCard :ui="{ body: 'p-0 sm:p-0' }">
      <ListFilterBar
        :filtered="filtered"
        :bordered="false"
        @clear="clearFilters"
      >
        <template #search>
          <UInput
            v-model="search"
            icon="i-lucide-search"
            placeholder="Group, BCP or BIA ref. no., or coordinator"
            aria-label="Search BCPs"
            class="w-full"
          />
        </template>
        <USelectMenu
          v-model="state"
          value-key="value"
          :items="stateItems"
          :search-input="false"
          class="w-56"
          aria-label="Status"
        />
        <USelectMenu
          v-model="directorate"
          value-key="value"
          :items="directorateItems"
          class="w-56"
          aria-label="Directorate"
        />
        <USelectMenu
          v-model="subDirectorate"
          value-key="value"
          :items="subDirectorateItems"
          class="w-52"
          aria-label="Sub Directorate"
        />
        <USelectMenu
          v-model="group"
          value-key="value"
          :items="groupItems"
          class="w-52"
          aria-label="Group"
        />
        <USelectMenu
          v-model="period"
          value-key="value"
          :items="periodItems"
          :search-input="false"
          class="w-40"
          aria-label="Period"
        />
        <template v-if="period === 'custom'">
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
        </template>
      </ListFilterBar>
    </UCard>

    <UTabs
      v-model="tab"
      :items="tabs"
      variant="link"
      :unmount-on-hide="false"
    >
      <template #overview>
        <div class="mt-4 space-y-6">
          <div class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-default bg-default px-4 py-3">
            <div class="flex items-center gap-2 text-sm">
              <UIcon
                name="i-lucide-calendar-range"
                class="size-4 text-muted"
              />
              <span class="font-medium text-highlighted">Period</span>
              <span class="text-xs text-muted">{{ periodSummary }}</span>
            </div>
            <UButton
              v-if="period !== 'all'"
              color="neutral"
              variant="ghost"
              size="sm"
              icon="i-lucide-rotate-ccw"
              label="Reset"
              @click="period = 'all'"
            />
          </div>

          <UAlert
            v-if="overview.data.value?.cards.needs_sync"
            color="warning"
            variant="subtle"
            icon="i-lucide-refresh-cw"
            :title="`${plural(overview.data.value.cards.needs_sync, 'BCP')} behind its BIA`"
            description="A newer final BIA (the BCP follows its BIA) or a changed RTO: the Group's coordinator brings it up to date in Manage."
            :actions="[{ label: 'Show them', color: 'warning', variant: 'outline', to: cardLink({ tab: 'register', state: 'needs_sync' }) }]"
          />

          <BiancaPieChart
            title="BCP status by group"
            :summary="`4 standardized status groups across ${plural(totalRows, 'BCP or Group', 'BCPs and Groups')}. Click a slice to inspect.`"
            measure="BCPs"
            :height="260"
            :items="pieItems"
            :loading="overview.status.value === 'pending' && !overview.data.value"
            empty="No BCP matches these filters."
            @select="inspectStatusGroup"
          />

          <div
            v-for="section in cardSections"
            :key="section.title"
            class="space-y-2.5"
          >
            <h3 class="text-xs font-semibold uppercase tracking-wide text-muted">
              {{ section.title }}
            </h3>
            <div
              class="grid gap-4"
              :class="section.cols"
            >
              <KpiCard
                v-for="card in section.cards"
                :key="card.key"
                :to="cardLink(card.to)"
                :label="card.label"
                :value="card.value"
                :hint="card.hint"
                :icon="card.icon"
                :tone="card.tone"
              />
            </div>
          </div>

          <div class="grid gap-4 lg:grid-cols-2">
            <SccaBarChart
              title="BCPs by directorate"
              measure="BCPs"
              :height="260"
              :items="directorateBars"
              :summary="directorateSummary"
              :loading="overview.status.value === 'pending' && !overview.data.value"
              :empty="directorateBars.length ? null : 'No BCP matches these filters.'"
            />
            <SccaLineChart
              title="BCPs final per month"
              measure="BCPs final"
              :points="monthPoints"
              :summary="monthSummary"
              :loading="overview.status.value === 'pending' && !overview.data.value"
              :empty="monthSummary ? null : `No BCP became final ${monthWindow}.`"
            />
          </div>
        </div>
      </template>

      <template #renewals>
        <div class="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            v-for="card in renewalCards"
            :key="card.bucket"
            :to="{ query: { ...route.query, bucket: bucket === card.bucket ? undefined : card.bucket, page: undefined } }"
            :label="card.label"
            :value="renewals.data.value?.counts?.[card.bucket] ?? null"
            :hint="bucket === card.bucket ? 'Showing only these. Click again to show all.' : card.hint"
            :icon="card.icon"
            :tone="card.tone"
            :active="bucket === card.bucket"
          />
        </div>
        <UCard
          class="mt-4"
          :ui="{ body: 'p-0 sm:p-0' }"
        >
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-default p-4">
            <p class="text-sm text-muted">
              {{ bucket ? `${bcpStatusDetail[bucket].label}, soonest first.` : 'Final BCPs overdue or due for review within 90 days, soonest first. A BCP follows its BIA: it is due when its source BIA is due for renewal.' }}
            </p>
            <div class="flex flex-wrap gap-2">
              <UButton
                v-if="can('bcp.remind') && renewals.data.value?.items.length"
                color="neutral"
                variant="outline"
                icon="i-lucide-bell-ring"
                :label="`Send reminder (${picked.renewals.size})`"
                :loading="!!sending.renewals && sending.renewals.size > 1"
                :disabled="!picked.renewals.size || !!sending.renewals"
                @click="remind('renewals', [...picked.renewals])"
              />
              <UButton
                v-if="can('bcp.report.download')"
                :to="bcpMonitoringExportUrl({ ...filters, bucket }, 'renewals')"
                external
                download
                color="neutral"
                variant="outline"
                icon="i-lucide-file-spreadsheet"
                label="Export to Excel"
              />
            </div>
          </div>
          <UTable
            :data="renewals.data.value?.items ?? []"
            :columns="renewalColumns"
            :column-pinning="pinning"
            :loading="renewals.status.value === 'pending'"
            :ui="pinnedUi"
          >
            <template #select-header>
              <UCheckbox
                v-if="renewals.data.value?.items.length"
                v-model="allRenewals"
                aria-label="Select every BCP on this page"
              />
            </template>
            <template #select-cell="{ row }">
              <UCheckbox
                :model-value="picked.renewals.has(row.original.id!)"
                :aria-label="`Select ${row.original.org_group}`"
                @update:model-value="pickRow('renewals', row.original, $event)"
              />
            </template>
            <template #renewal_notices-cell="{ row }">
              <span class="tabular-nums">{{ row.original.renewal_notices }}</span>
              <p
                v-if="row.original.last_renewal_notice_at"
                class="text-xs text-muted"
              >
                Last {{ formatDate(row.original.last_renewal_notice_at) }}
              </p>
            </template>
            <template #actions-cell="{ row }">
              <UDropdownMenu
                :items="renewalActions(row.original)"
                :content="{ align: 'end' }"
              >
                <UButton
                  color="neutral"
                  variant="outline"
                  size="sm"
                  trailing-icon="i-lucide-chevron-down"
                  label="Act"
                  :loading="sending.renewals?.size === 1 && sending.renewals.has(row.original.id!)"
                  :aria-label="`Act on ${row.original.org_group}`"
                />
              </UDropdownMenu>
            </template>
            <template #org_group-cell="{ row }">
              <NuxtLink
                :to="record(row.original)"
                class="font-medium text-primary hover:underline"
              >
                {{ row.original.org_group || '—' }}
              </NuxtLink>
              <p
                v-if="row.original.directorate"
                class="text-xs text-muted"
              >
                {{ row.original.directorate }}
              </p>
            </template>
            <template #days_left-cell="{ row }">
              <StatusBadge
                :scale="bcpStatusDetail"
                :value="row.original.status_detail"
                size="sm"
              />
              <p class="mt-1 text-xs text-muted">
                {{ daysLeft(row.original) }}
              </p>
              <UBadge
                v-if="row.original.bia_renewed"
                class="mt-1"
                color="warning"
                variant="subtle"
                size="sm"
                icon="i-lucide-refresh-cw"
                :label="`BIA renewed: ${row.original.latest_bia_ref_no}`"
              />
            </template>
            <template #renewal_date-cell="{ row }">
              {{ formatDate(row.original.renewal_date) || '—' }}
            </template>
            <template #ref_no-cell="{ row }">
              <span class="font-mono text-xs">{{ row.original.ref_no || '—' }}</span>
            </template>
            <template #finalised_at-cell="{ row }">
              {{ formatDate(row.original.finalised_at) || '—' }}
            </template>
            <template #bia_ref_no-cell="{ row }">
              <span class="font-mono text-xs">{{ row.original.bia_ref_no || '—' }}</span>
            </template>
            <template #group_code-cell="{ row }">
              <span class="font-mono text-xs">{{ row.original.group_code || '—' }}</span>
            </template>
            <template #coordinator-cell="{ row }">
              {{ row.original.coordinator || '—' }}
            </template>
            <template #alternate-cell="{ row }">
              {{ row.original.alternate || '—' }}
            </template>
            <template #empty>
              <p class="py-6 text-center text-sm text-muted">
                No BCP is due for review in the next 90 days{{ filtered ? ' for these filters' : '' }}.
              </p>
            </template>
          </UTable>
          <TablePagination
            v-model:per-page="perPage"
            page-sizes
            :page="page"
            :total="renewals.data.value?.total ?? 0"
            :to="pageTo"
            label="Renewals"
          />
        </UCard>
      </template>

      <template #register>
        <UCard
          class="mt-4"
          :ui="{ body: 'p-0 sm:p-0' }"
        >
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-default p-4">
            <p class="text-sm text-muted">
              {{ plural(register.data.value?.total ?? 0, 'row') }}: every BCP, and each Group whose final BIA needs a BCP that isn't made yet. What needs attention comes first.
            </p>
            <UButton
              v-if="can('bcp.report.download')"
              :to="bcpMonitoringExportUrl(filters, 'register')"
              external
              download
              color="neutral"
              variant="outline"
              size="xs"
              icon="i-lucide-file-spreadsheet"
              label="Export to Excel"
            />
          </div>
          <UTable
            :data="register.data.value?.items ?? []"
            :columns="registerColumns"
            :loading="register.status.value === 'pending'"
            :ui="{ th: 'first:ps-4 last:pe-4 whitespace-nowrap', td: 'first:ps-4 last:pe-4 align-top' }"
          >
            <template #org_group-cell="{ row }">
              <NuxtLink
                :to="record(row.original)"
                class="font-medium text-primary hover:underline"
              >
                {{ row.original.org_group || '—' }}
              </NuxtLink>
              <p class="text-xs text-muted">
                {{ [row.original.directorate, row.original.sub_directorate].filter(Boolean).join(' › ') || '—' }}
              </p>
            </template>
            <template #ref_no-cell="{ row }">
              <span
                v-if="row.original.ref_no"
                class="font-mono text-xs"
              >{{ row.original.ref_no }}</span>
              <span
                v-else
                class="text-xs text-muted"
              >No BCP yet</span>
            </template>
            <template #status-cell="{ row }">
              <div class="flex flex-col items-start gap-1">
                <StatusBadge
                  :scale="biaStatusGroup"
                  :value="row.original.status_group"
                  size="sm"
                />
                <span class="text-xs text-muted">{{ row.original.status_detail_label }}</span>
                <UBadge
                  v-if="row.original.needs_sync"
                  color="warning"
                  variant="subtle"
                  size="sm"
                  icon="i-lucide-refresh-cw"
                  :label="row.original.bia_renewed ? `BIA renewed: ${row.original.latest_bia_ref_no}` : 'Needs sync'"
                />
                <UBadge
                  v-if="row.original.no_longer_required"
                  color="neutral"
                  variant="subtle"
                  size="sm"
                  icon="i-lucide-info"
                  label="No longer required"
                />
              </div>
            </template>
            <template #bia_ref_no-cell="{ row }">
              <NuxtLink
                v-if="row.original.bia_id && row.original.bia_ref_no"
                :to="biaPath('monitoring', row.original.bia_id)"
                class="font-mono text-xs hover:underline"
              >
                {{ row.original.bia_ref_no }}
              </NuxtLink>
              <span
                v-else
                class="font-mono text-xs"
              >{{ row.original.bia_ref_no || '—' }}</span>
            </template>
            <template #group_code-cell="{ row }">
              <span class="font-mono text-xs">{{ row.original.group_code || '—' }}</span>
            </template>
            <template #critical-cell="{ row }">
              <span class="block text-right tabular-nums">{{ row.original.critical }}</span>
            </template>
            <template #coordinator-cell="{ row }">
              {{ row.original.coordinator || '—' }}
            </template>
            <template #alternate-cell="{ row }">
              {{ row.original.alternate || '—' }}
            </template>
            <template #finalised_at-cell="{ row }">
              {{ formatDate(row.original.finalised_at) || '—' }}
            </template>
            <template #renewal_date-cell="{ row }">
              {{ formatDate(row.original.renewal_date) || '—' }}
            </template>
            <template #updated_at-cell="{ row }">
              {{ formatDate(row.original.updated_at) || '—' }}
            </template>
            <template #empty>
              <div class="py-8 text-center">
                <p class="text-sm text-muted">
                  No BCP matches these filters.
                </p>
                <UButton
                  v-if="filtered"
                  class="mt-3"
                  color="neutral"
                  variant="outline"
                  size="xs"
                  label="Clear filters"
                  @click="clearFilters"
                />
              </div>
            </template>
          </UTable>
          <TablePagination
            v-model:per-page="perPage"
            page-sizes
            :page="page"
            :total="register.data.value?.total ?? 0"
            :to="pageTo"
            label="List"
          />
        </UCard>
      </template>

      <template #bottlenecks>
        <div class="mt-4 space-y-4">
          <SccaBarChart
            title="Average working days per sign-off step"
            measure="Working days"
            :digits="1"
            :items="stepBars"
            :summary="stepSummary"
            :loading="stepAverages.status.value === 'pending' && !stepAverages.data.value"
            :empty="stepBars.length ? null : 'No BCP has reached a sign-off step in this period yet. The averages appear as BCPs go through approval.'"
          />

          <UCard :ui="{ body: 'p-0 sm:p-0' }">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-default p-4">
              <p class="text-sm text-muted">
                <template v-if="bottlenecks.data.value?.total">
                  {{ plural(bottlenecks.data.value.total, 'BCP') }} in approval, longest-waiting first.
                </template>
                <template v-else>
                  No BCP is in approval.
                </template>
              </p>
              <div class="flex flex-wrap gap-2">
                <UButton
                  v-if="can('bcp.remind') && bottlenecks.data.value?.items.length"
                  color="neutral"
                  variant="outline"
                  icon="i-lucide-bell-ring"
                  :label="`Send reminder (${picked.bottlenecks.size})`"
                  :loading="!!sending.bottlenecks && sending.bottlenecks.size > 1"
                  :disabled="!picked.bottlenecks.size || !!sending.bottlenecks"
                  @click="remind('bottlenecks', [...picked.bottlenecks])"
                />
                <UButton
                  v-if="can('bcp.report.download')"
                  :to="bcpMonitoringExportUrl(filters, 'bottlenecks')"
                  external
                  download
                  color="neutral"
                  variant="outline"
                  icon="i-lucide-file-spreadsheet"
                  label="Export to Excel"
                />
              </div>
            </div>
            <UTable
              :data="bottlenecks.data.value?.items ?? []"
              :columns="bottleneckColumns"
              :column-pinning="pinning"
              :loading="bottlenecks.status.value === 'pending'"
              :ui="pinnedUi"
            >
              <template #select-header>
                <UCheckbox
                  v-if="bottlenecks.data.value?.items.length"
                  v-model="allBottlenecks"
                  aria-label="Select every waiting BCP on this page"
                />
              </template>
              <template #select-cell="{ row }">
                <UCheckbox
                  :model-value="picked.bottlenecks.has(row.original.id!)"
                  :aria-label="`Select ${row.original.org_group}`"
                  @update:model-value="pickRow('bottlenecks', row.original, $event)"
                />
              </template>
              <template #reminders_sent-cell="{ row }">
                <span class="tabular-nums">{{ row.original.reminders_sent }}</span>
                <p
                  v-if="row.original.last_reminded_at"
                  class="text-xs text-muted"
                >
                  Last {{ formatDate(row.original.last_reminded_at) }}
                </p>
              </template>
              <template #actions-cell="{ row }">
                <UButton
                  color="neutral"
                  variant="outline"
                  size="xs"
                  icon="i-lucide-bell-ring"
                  label="Remind"
                  :loading="sending.bottlenecks?.size === 1 && sending.bottlenecks.has(row.original.id!)"
                  :disabled="!!sending.bottlenecks"
                  :aria-label="`Send reminder for ${row.original.org_group}`"
                  @click="remind('bottlenecks', [row.original.id!])"
                />
              </template>
              <template #org_group-cell="{ row }">
                <NuxtLink
                  :to="record(row.original)"
                  class="font-medium text-primary hover:underline"
                >
                  {{ row.original.org_group || '—' }}
                </NuxtLink>
              </template>
              <template #ref_no-cell="{ row }">
                <span class="font-mono text-xs">{{ row.original.ref_no }}</span>
              </template>
              <template #step_title-cell="{ row }">
                {{ row.original.step_title || '—' }}
              </template>
              <template #signer-cell="{ row }">
                <template v-if="row.original.signer?.name">
                  {{ row.original.signer.name }}
                  <p
                    v-if="row.original.signer.position"
                    class="text-xs text-muted"
                  >
                    {{ row.original.signer.position }}
                  </p>
                </template>
                <span
                  v-else
                  class="text-xs text-muted"
                >Unassigned</span>
              </template>
              <template #level-cell="{ row }">
                <StatusBadge
                  v-if="row.original.level"
                  :scale="biaWaitLevel"
                  :value="row.original.level"
                  size="sm"
                />
                <p class="mt-1 text-xs text-muted">
                  {{ row.original.status_detail_label }}
                </p>
              </template>
              <template #waiting_since-cell="{ row }">
                {{ formatDate(row.original.waiting_since) || '—' }}
              </template>
              <template #working_days_waiting-cell="{ row }">
                <span class="block text-right tabular-nums">{{ biaWaiting(row.original.working_days_waiting ?? 0) }}</span>
              </template>
              <template #working_days_in_signoff-cell="{ row }">
                <span class="block text-right tabular-nums">{{ biaWaiting(row.original.working_days_in_signoff ?? 0) }}</span>
              </template>
              <template #empty>
                <p class="py-6 text-center text-sm text-muted">
                  Nothing is in approval{{ filtered ? ' for these filters' : '' }}.
                </p>
              </template>
            </UTable>
            <TablePagination
              v-model:per-page="perPage"
              page-sizes
              :page="page"
              :total="bottlenecks.data.value?.total ?? 0"
              :to="pageTo"
              label="Approval"
            />
          </UCard>
        </div>
      </template>
    </UTabs>
  </AppPage>
</template>

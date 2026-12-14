<script setup lang="ts">
import type { DropdownMenuItem, TableColumn } from '@nuxt/ui'
import type { BiancaBoardRow, BiancaWaitLevel } from '~/composables/useBiancaApproval'
import BiancaApprovalBoardCard from '~/components/bianca/BiancaApprovalBoardCard.vue'
import BiancaOnBehalfDialog from '~/components/bianca/BiancaOnBehalfDialog.vue'
import BiancaReassignDialog from '~/components/bianca/BiancaReassignDialog.vue'

/**
 * The BCM board (`bianca.approval.manage`): every BIA in approval, longest-waiting first, with
 * Send reminder (one or the selected ones), Reassign and Approve on behalf; Administrators can
 * assign any pending step except on BIAs they created, coordinate, or alternate. A tab of
 * BIA > BCM Control Center (it was a tab of BIA > Approval until 14 Dec 2026). The filters,
 * page and sort live in the URL; switching tabs clears them.
 */
const emit = defineEmits<{ changed: [] }>()

const route = useRoute()
const router = useRouter()
const toast = useToast()
const confirm = useConfirm()
const { hasRole } = useAuth()
const reassignDialog = useOverlay().create(BiancaReassignDialog)
const onBehalfDialog = useOverlay().create(BiancaOnBehalfDialog)
const isAdmin = computed(() => hasRole('administrator'))

const perPage = useRowsPerPage()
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

const search = ref(text('q') ?? '')
let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(search, (value) => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    if (value.trim() !== (text('q') ?? '')) setQuery({ q: value.trim() || undefined, page: undefined })
  }, 300)
})
onBeforeUnmount(() => clearTimeout(searchTimer))
watch(() => route.query.q, () => {
  if (!route.query.q) search.value = ''
})
const filtered = computed(() => Boolean(
  text('q') || text('step') || text('level') || text('category') || text('approver'),
))
function clearFilters() {
  search.value = ''
  router.replace({ query: { tab: route.query.tab, sort: route.query.sort, dir: route.query.dir } })
}

const { header: boardSortHeader, query: sortQuery, sorting } = useTableSort(
  ['waiting_since', 'working_days_waiting', 'reminders_sent', 'escalated_at'],
  { ariaSort: true },
)
const boardPage = computed(() => Math.max(1, Number(route.query.page) || 1))
const boardStep = computed<string>({
  get: () => text('step') ?? 'all',
  set: (value) => setQuery({ step: value === 'all' ? undefined : value, page: undefined }),
})
const boardLevel = computed<BiancaWaitLevel | 'all'>({
  get: () => {
    const value = route.query.level
    return value === 'ok' || value === 'reminder' || value === 'escalated' ? value : 'all'
  },
  set: (value) => setQuery({ level: value === 'all' ? undefined : value, page: undefined }),
})
const categoryFilter = computed<string>({
  get: () => text('category') ?? 'all',
  set: (value) => setQuery({ category: value === 'all' ? undefined : value, page: undefined }),
})
const boardApprover = computed<number | null>({
  get: () => (Number(route.query.approver) > 0 ? Number(route.query.approver) : null),
  set: (value) => setQuery({ approver: value || undefined, page: undefined }),
})

const board = useBiancaBoard(computed(() => ({
  step: boardStep.value === 'all' ? undefined : boardStep.value,
  level: boardLevel.value === 'all' ? undefined : boardLevel.value,
  category: categoryFilter.value === 'all' ? undefined : categoryFilter.value,
  approver_id: boardApprover.value ?? undefined,
  q: text('q'),
  page: boardPage.value,
  per_page: perPage.value,
  ...sortQuery.value,
})))

const boardRows = computed(() => board.data.value?.items ?? [])
const stepItems = computed(() => {
  const fromConfig = board.data.value?.steps ?? []
  const seen = new Map<string, string>()
  for (const s of fromConfig) {
    if (s.code && !seen.has(s.code)) seen.set(s.code, s.title || s.code)
  }
  for (const row of boardRows.value) {
    if (row.step && !seen.has(row.step)) seen.set(row.step, row.step_title || row.step)
  }
  if (boardStep.value !== 'all' && !seen.has(boardStep.value)) {
    seen.set(boardStep.value, boardStep.value)
  }
  return [
    { label: 'All steps', value: 'all' },
    ...[...seen.entries()].map(([value, label]) => ({ label, value })),
  ]
})
const levelItems = [
  { label: 'All waiting times', value: 'all' as const },
  { label: 'On track', value: 'ok' as const },
  { label: 'Reminder due', value: 'reminder' as const },
  { label: 'Escalated', value: 'escalated' as const },
]
const categoryItems = [
  { label: 'All categories', value: 'all' },
  ...Object.keys(BIANCA_CATEGORY).map((value) => ({ label: value, value })),
]

const boardColumns: TableColumn<BiancaBoardRow>[] = [
  { id: 'select', header: '' },
  { accessorKey: 'org_group', header: boardSortHeader('Group', 'org_group'), meta: { class: { th: 'min-w-44', td: 'min-w-44' } } },
  { accessorKey: 'ref_no', header: boardSortHeader('BIA ref. no.', 'ref_no'), meta: { class: { th: 'min-w-32', td: 'min-w-32' } } },
  { accessorKey: 'highest_category', header: boardSortHeader('Category', 'highest_category'), meta: { class: { th: 'min-w-24', td: 'min-w-24' } } },
  { accessorKey: 'step_title', header: boardSortHeader('Current approval step', 'step_title'), meta: { class: { th: 'min-w-36', td: 'min-w-36' } } },
  { accessorKey: 'approver', header: boardSortHeader('Approver', 'approver'), meta: { class: { th: 'min-w-36', td: 'min-w-36' } } },
  { accessorKey: 'level', header: boardSortHeader('Status', 'level'), meta: { class: { th: 'min-w-32', td: 'min-w-32' } } },
  { accessorKey: 'waiting_since', header: boardSortHeader('Assess since', 'waiting_since'), meta: { class: { th: 'min-w-28', td: 'min-w-28' } } },
  { accessorKey: 'working_days_waiting', header: boardSortHeader('Assess days', 'working_days_waiting', true), meta: { class: { th: 'min-w-28', td: 'min-w-28' } } },
  { accessorKey: 'reminders_sent', header: boardSortHeader('Reminders sent', 'reminders_sent', true), meta: { class: { th: 'min-w-24', td: 'min-w-24' } } },
  { accessorKey: 'escalated_at', header: boardSortHeader('Escalated on', 'escalated_at'), meta: { class: { th: 'min-w-28', td: 'min-w-28' } } },
  { id: 'actions', header: '' },
]
const allColumns: TableColumn<BiancaBoardRow>[] = [
  ...boardColumns.slice(0, 6),
  { id: 'steps', header: 'Sign-off steps', meta: { class: { th: 'min-w-52', td: 'min-w-52' } } },
  ...boardColumns.slice(6),
]

function rowKey(row: BiancaBoardRow) {
  return `${row.kind === 'shared' ? 'shared' : 'bia'}:${row.id}`
}

const picked = ref<Set<string>>(new Set())
watch(boardRows, () => (picked.value = new Set()))
const pickedRows = computed(() => boardRows.value.filter((row) => picked.value.has(rowKey(row))))
const allPicked = computed<boolean | 'indeterminate'>({
  get: () => {
    if (!boardRows.value.length || !pickedRows.value.length) return false
    return pickedRows.value.length === boardRows.value.length ? true : 'indeterminate'
  },
  set: (value) => (picked.value = new Set(value ? boardRows.value.map(rowKey) : [])),
})
function pick(row: BiancaBoardRow, value: boolean | 'indeterminate') {
  const next = new Set(picked.value)
  const key = rowKey(row)
  if (value === true) next.add(key)
  else next.delete(key)
  picked.value = next
}

const nudgingBulk = ref(false)
async function refreshAll() {
  await board.refresh()
  emit('changed')
}

async function nudgeMany() {
  const rows = pickedRows.value
  if (!rows.length) return
  const ok = await confirm({
    title: `Send a reminder to ${rows.length} approver${rows.length === 1 ? '' : 's'}?`,
    description: 'Each current approver gets an email asking them to review the BIA. Approvers already reminded today are skipped. Each counts as a reminder.',
    confirmLabel: `Send reminder (${rows.length})`,
  })
  if (!ok) return
  nudgingBulk.value = true
  try {
    const assessmentIds = rows.filter((row) => row.kind !== 'shared').map((row) => row.id)
    const sharedLinkIds = rows.filter((row) => row.kind === 'shared').map((row) => row.id)
    const result = await biancaBoardApi.nudgeMany(assessmentIds, sharedLinkIds)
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
    await refreshAll()
  } catch (failure) {
    toast.add({ title: apiErrorMessage(failure), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    nudgingBulk.value = false
  }
}

async function nudge(row: BiancaBoardRow) {
  const ok = await confirm({
    title: `Remind ${row.approver ?? 'the approver'} now?`,
    description: `They get an email asking them to review ${row.ref_no ?? `#${row.id}`} (${row.step_title || row.step || 'current step'}). It counts as a reminder.`,
    confirmLabel: 'Send reminder',
  })
  if (!ok) return
  try {
    const result = await biancaBoardApi.nudge(row.id, row.kind)
    toast.add(result.email_sent
      ? { title: 'Reminder sent', color: 'success', icon: 'i-lucide-mail-check' }
      : { title: 'The reminder email could not be sent', description: 'See Audit log > Email outbox.', color: 'warning', icon: 'i-lucide-mail-x' })
    await refreshAll()
  } catch (failure) {
    const message = (failure as { data?: { message?: string } }).data?.message
    toast.add({ title: message ?? apiErrorMessage(failure), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}

async function reassign(row: BiancaBoardRow) {
  if (await reassignDialog.open({ row }).result) await refreshAll()
}

async function onBehalf(row: BiancaBoardRow) {
  if (await onBehalfDialog.open({ row }).result) await refreshAll()
}

function boardActions(row: BiancaBoardRow): DropdownMenuItem[] {
  const actAllowed = row.can_act
  return [
    { label: 'Open', icon: 'i-lucide-folder-open', to: biancaApprovalPath(row.id, row.kind) },
    { label: 'Send a reminder now', icon: 'i-lucide-bell-ring', onSelect: () => nudge(row) },
    { label: isAdmin.value ? 'Assign / Reassign approver' : 'Reassign the step', icon: 'i-lucide-user-round-cog', disabled: !actAllowed, onSelect: () => reassign(row) },
    { label: 'Approve on behalf', icon: 'i-lucide-badge-check', disabled: !actAllowed, onSelect: () => onBehalf(row) },
  ]
}

defineExpose({ refresh: () => board.refresh() })
</script>

<template>
  <BiancaApprovalBoardCard
    v-model:search="search"
    v-model:step="boardStep"
    v-model:level="boardLevel"
    v-model:category="categoryFilter"
    v-model:approver="boardApprover"
    :mode="isAdmin ? 'all' : 'board'"
    :rows="boardRows"
    :total="board.data.value?.total ?? 0"
    :loading="board.status.value === 'pending'"
    :page="boardPage"
    :per-page="perPage"
    :filtered="filtered"
    :columns="isAdmin ? allColumns : boardColumns"
    :step-items="stepItems"
    :level-items="levelItems"
    :category-items="categoryItems"
    :export-url="biancaApprovalExportUrl('board', {
      step: boardStep === 'all' ? undefined : boardStep,
      level: boardLevel === 'all' ? undefined : boardLevel,
      category: categoryFilter === 'all' ? undefined : categoryFilter,
      approver_id: boardApprover ?? undefined,
      q: text('q'),
      ...sortQuery,
    })"
    :sorting="sorting"
    :sorting-options="SERVER_SORTING"
    :nudging-bulk="nudgingBulk"
    :picked="picked"
    :all-picked="allPicked"
    :page-to="pageTo"
    :actions-for="boardActions"
    @clear="clearFilters"
    @nudge-many="nudgeMany"
    @pick="pick"
    @update:all-picked="allPicked = $event"
    @update:per-page="perPage = $event"
  />
</template>

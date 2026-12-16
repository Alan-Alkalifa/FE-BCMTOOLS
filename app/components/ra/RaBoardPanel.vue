<script setup lang="ts">
import type { DropdownMenuItem, TableColumn } from '@nuxt/ui'
import { parseDate, type CalendarDate } from '@internationalized/date'
import type { RaSignoffWaiting } from '~/composables/useRa'

/**
 * The BCM board (`ra.manage` / `ra_branch.manage`): every RA in approval, longest-waiting first,
 * with Send reminder (one or the selected ones), Reassign the step and Approve on behalf. A tab
 * of RA HO and RA Branch > BCM Control Center, as SCCA's (it was a tab of RA Approval). The
 * filters, page and sort live in the URL; switching tabs clears them.
 *
 * The table is a labelled, focusable region with its sorted column marked (`aria-sort`), and the
 * Excel export follows the table's sort and filters.
 */
const ra = useRaModule()
const route = useRoute()
const router = useRouter()
const { can } = useAuth()
const confirm = useConfirm()
const toast = useToast()

const perPage = useRowsPerPage()
function text(name: string) {
  const value = route.query[name]
  return typeof value === 'string' && value ? value : undefined
}
function setQuery(patch: Record<string, string | number | undefined>) {
  router.replace({ query: { ...route.query, ...patch } })
}
const page = computed(() => Math.max(1, Number(route.query.page) || 1))
function pageTo(target: number) {
  return { query: { ...route.query, page: target > 1 ? target : undefined } }
}
const kind = computed(() => ra.value.kind)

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
const FILTER_KEYS = ['q', 'step', 'wait', 'level', 'reason', 'approver', 'from', 'to'] as const
const filtered = computed(() => FILTER_KEYS.some((key) => !!route.query[key]))
function clearFilters() {
  search.value = ''
  // The sorts survive Clear filters (docs/design-system.md > Sorting).
  const { tab, sort, dir } = route.query
  router.replace({ query: { tab, sort, dir } })
}

// Every column sorts on the server (`?sort=&dir=`, kept in the URL); dates and counts start with
// the biggest. The sorted column's header has `aria-sort`.
const SORT_FIRST_DESC = ['submitted_at', 'waiting_since', 'working_days_waiting', 'reminders_sent', 'escalated_at']
const { query: sortQuery, header: sortable, isSorted, sorting } = useTableSort(SORT_FIRST_DESC, { ariaSort: true })
function column<T>(key: string, label: string, cls = '', align?: 'center' | 'end'): TableColumn<T> {
  const value = align ? `${cls} text-${align}` : cls
  return { accessorKey: key, header: sortable(label, key, align === 'end'), enableSorting: isSorted(key), meta: { class: { th: value, td: value } } }
}

/** The steps of the active configuration version (RA configuration can add steps). */
const { data: activeFormula } = useRaFormula(kind)
const steps = computed(() => raRoleOptions(activeFormula.value, ra.value.signoffRoles))
const step = computed<string>({
  get: () => (route.query.step && (steps.value.some((role) => role.value === route.query.step) || !activeFormula.value) ? String(route.query.step) : 'all'),
  set: (value) => setQuery({ step: value === 'all' ? undefined : value, page: undefined }),
})
const stepItems = computed(() => [
  { label: 'Every step', value: 'all' },
  ...steps.value.map((role) => ({ label: raStepShort(role.value, ra.value.signoffRoles), value: role.value })),
])
const reason = computed<string>({
  get: () => (RA_REASONS.some((item) => item.value === route.query.reason) ? String(route.query.reason) : 'all'),
  set: (value) => setQuery({ reason: value === 'all' ? undefined : value, page: undefined }),
})
const reasonItems = [
  { label: 'Any reason', value: 'all' },
  ...RA_REASONS.map((item) => ({ label: item.label, value: item.value as string })),
]
const WAIT_LEVELS = ['ok', 'reminder', 'escalated'] as const
const wait = computed<string>({
  get: () => (WAIT_LEVELS.includes(route.query.wait as typeof WAIT_LEVELS[number]) ? String(route.query.wait) : 'all'),
  set: (value) => setQuery({ wait: value === 'all' ? undefined : value, page: undefined }),
})
const waitItems = [
  { label: 'Any waiting time', value: 'all' },
  ...WAIT_LEVELS.map((level) => ({ label: raWaitLevel[level].label, value: level })),
]
const level = computed<string>({
  get: () => ([...RA_LEVELS, 'none'].includes(String(route.query.level)) ? String(route.query.level) : 'all'),
  set: (value) => setQuery({ level: value === 'all' ? undefined : value, page: undefined }),
})
const levelItems = [
  { label: 'Any highest residual', value: 'all' },
  ...RA_LEVELS.map((item) => ({ label: raRiskLevel[item].label, value: item })),
  { label: 'Not rated', value: 'none' },
]
const approver = computed<number | null>({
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

/** The board's filters, for the list and for its Excel export. */
const filters = computed(() => ({
  step: step.value === 'all' ? undefined : step.value,
  reason: reason.value === 'all' ? undefined : reason.value,
  wait: wait.value === 'all' ? undefined : wait.value,
  level: level.value === 'all' ? undefined : level.value,
  approver_id: approver.value ?? undefined,
  date_from: text('from'),
  date_to: text('to'),
  q: text('q'),
}))
const board = useRaBoard(
  computed(() => ({ kind: kind.value, ...filters.value, page: page.value, per_page: perPage.value, ...sortQuery.value })),
  computed(() => true),
)
const actions = useRaBoardActions(() => board.refresh())
const stepLabel = actions.stepLabel

const columns = computed<TableColumn<RaSignoffWaiting>[]>(() => [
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

// Send reminder (n): the selected rows, with the same rules as one reminder.
const rows = computed(() => board.data.value?.items ?? [])
const picked = ref<Set<number>>(new Set())
watch(rows, () => (picked.value = new Set()))
const pickedRows = computed(() => rows.value.filter((row) => picked.value.has(row.id)))
const allPicked = computed<boolean | 'indeterminate'>({
  get: () => {
    if (!rows.value.length || !pickedRows.value.length) return false
    return pickedRows.value.length === rows.value.length ? true : 'indeterminate'
  },
  set: (value) => (picked.value = new Set(value ? rows.value.map((row) => row.id) : [])),
})
function pick(row: RaSignoffWaiting, value: boolean | 'indeterminate') {
  const next = new Set(picked.value)
  if (value === true) next.add(row.id)
  else next.delete(row.id)
  picked.value = next
}

async function nudgeMany() {
  const chosen = pickedRows.value
  if (!chosen.length) return
  const ok = await confirm({
    title: `Send a reminder to ${chosen.length} signer${chosen.length === 1 ? '' : 's'}?`,
    description: 'Each current signer gets an email asking them to sign off the RA. Signers already reminded today are skipped. Each counts as a reminder.',
    confirmLabel: `Send reminder (${chosen.length})`,
  })
  if (!ok) return
  try {
    const result = await raNudgeMany(chosen.map((row) => row.id))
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

function rowActions(row: RaSignoffWaiting): DropdownMenuItem[] {
  return [
    { label: 'Open', icon: 'i-lucide-folder-open', to: raPath(ra.value.kind, 'approval', row.id) },
    { label: 'Send a reminder now', icon: 'i-lucide-bell-ring', disabled: !row.signer, onSelect: () => actions.nudge(row) },
    // As SCCA's: nobody acts for the signer of an RA they made (reminders only).
    // The LIC step is the assessor's own: it is never reassigned.
    ...(row.step_team?.kind === 'lic'
      ? []
      : [{ label: row.step_team?.kind === 'licom' ? `Reassign the ${ra.value.licom.short}` : 'Reassign the step', icon: 'i-lucide-user-round-cog', disabled: row.can_act === false, onSelect: () => actions.changeSigner(row) }]),
    { label: 'Approve on behalf', icon: 'i-lucide-badge-check', disabled: row.can_act === false, onSelect: () => actions.onBehalf(row) },
  ]
}
</script>

<template>
  <UCard :ui="{ body: 'p-0 sm:p-0' }">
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
        v-model="step"
        value-key="value"
        :items="stepItems"
        :search-input="false"
        class="w-56"
        aria-label="Step"
      />
      <USelectMenu
        v-model="reason"
        value-key="value"
        :items="reasonItems"
        :search-input="false"
        class="w-44"
        aria-label="Reason for assessment"
      />
      <USelectMenu
        v-model="wait"
        value-key="value"
        :items="waitItems"
        :search-input="false"
        class="w-44"
        aria-label="Waiting time"
      />
      <USelectMenu
        v-model="level"
        value-key="value"
        :items="levelItems"
        :search-input="false"
        class="w-48"
        aria-label="Highest residual"
      />
      <UserPicker
        v-model="approver"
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
          :to="raApprovalExportUrl('board', { kind, ...filters, ...sortQuery })"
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
      :data="rows"
      :columns="columns"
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
          v-if="rows.length"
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
          :items="rowActions(row.original)"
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
      :page="page"
      :total="board.data.value?.total ?? 0"
      :to="pageTo"
      label="BCM board"
    />
  </UCard>
</template>

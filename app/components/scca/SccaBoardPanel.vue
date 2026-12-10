<script setup lang="ts">
import type { DropdownMenuItem, TableColumn } from '@nuxt/ui'
import type { SccaBottleneckRow } from '~/composables/useSccaWorkflow'

/**
 * The BCM board (`scca.approval.manage`): every SCCA in approval, longest-waiting first, with
 * Send reminder (one or the selected ones), Reassign and Approve on behalf. A tab of
 * SCCA > BCM Control Center (it was a tab of SCCA > Approval until 10 Dec 2026). The filters,
 * page and sort live in the URL; switching tabs clears them.
 */
const emit = defineEmits<{ changed: [] }>()

const route = useRoute()
const router = useRouter()
const toast = useToast()
const confirm = useConfirm()
const { can } = useAuth()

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
watch(() => route.query.q, () => {
  if (!route.query.q) search.value = ''
})

// The steps of the active configuration version (its titles also label older versions' steps).
const stepCodes = computed(() => activeConfig.value?.steps.map((step) => step.code) ?? SCCA_SIGNOFF_ROLES.map((role) => role.value))
const stepItems = computed(() => [
  { label: 'Every step', value: 'all' as const },
  ...stepCodes.value.map((code) => ({ label: signoffRoleLabel(code, true), value: code })),
])
const step = computed<SccaSignoffRole | 'all'>({
  get: () => (stepCodes.value.includes(String(route.query.step)) ? route.query.step as SccaSignoffRole : 'all'),
  set: (value) => setQuery({ step: value === 'all' ? undefined : value, page: undefined }),
})
const LEVELS: SccaWaitLevel[] = ['ok', 'reminder', 'escalated']
const level = computed<SccaWaitLevel | 'all'>({
  get: () => (LEVELS.includes(route.query.level as SccaWaitLevel) ? route.query.level as SccaWaitLevel : 'all'),
  set: (value) => setQuery({ level: value === 'all' ? undefined : value, page: undefined }),
})
const levelItems = [
  { label: 'Any waiting time', value: 'all' as const },
  ...LEVELS.map((value) => ({ label: sccaWaitLevel[value].label, value })),
]
const category = computed<string>({
  get: () => text('category') ?? 'all',
  set: (value) => setQuery({ category: value === 'all' ? undefined : value, page: undefined }),
})
const categoryItems = computed(() => [
  { label: 'All categories', value: 'all' },
  ...SCCA_CATEGORIES.map((value) => ({ label: sccaCategory[value].label, value: value as string })),
])
const reason = computed<string>({
  get: () => text('reason') ?? 'all',
  set: (value) => setQuery({ reason: value === 'all' ? undefined : value, page: undefined }),
})
const reasonItems = computed(() => [
  { label: 'All reasons', value: 'all' },
  ...sccaListOptions(activeConfig.value, 'assessment_reason'),
])
const approver = computed<number | null>({
  get: () => Number(route.query.approver) || null,
  set: (value) => setQuery({ approver: value || undefined, page: undefined }),
})
const FILTER_KEYS = ['q', 'step', 'level', 'category', 'reason', 'approver'] as const
const filtered = computed(() => FILTER_KEYS.some((key) => !!route.query[key]))
function clearFilters() {
  search.value = ''
  router.replace({ query: { tab: route.query.tab } })
}

// Column sorting (server side), kept in the URL.
const { query: sortQuery, header: sortable, isSorted, sorting } = useTableSort(['submitted_at', 'waiting_since', 'working_days_waiting', 'reminders_sent', 'escalated_at', 'working_days_in_approval'], { ariaSort: true })
function column(key: string, label: string, cls = '', end = false): TableColumn<SccaBottleneckRow> {
  return { accessorKey: key, header: sortable(label, key, end), enableSorting: isSorted(key), meta: { class: { th: cls, td: cls } } }
}

const filters = computed(() => ({
  step: step.value === 'all' ? undefined : step.value,
  level: level.value === 'all' ? undefined : level.value,
  approver_id: approver.value ?? undefined,
  category: text('category'),
  reason: text('reason'),
  q: text('q'),
}))
const board = useSccaBoard(computed(() => ({
  ...filters.value,
  page: page.value,
  per_page: perPage.value,
  ...sortQuery.value,
})))

// A computed list: the sorted column is the one marked `enableSorting`, so only its header gets `aria-sort`.
const columns = computed<TableColumn<SccaBottleneckRow>[]>(() => [
  { id: 'select', header: '' },
  column('application_name', 'Application name', 'min-w-40'),
  column('ref_no', 'SCCA ref. no.', 'min-w-32'),
  column('category', 'Category', 'min-w-24'),
  column('step_title', 'Current approval step', 'min-w-32'),
  column('approver', 'Approver', 'min-w-32'),
  column('level', 'Status', 'min-w-32'),
  column('waiting_since', 'Assess since', 'min-w-28'),
  column('working_days_waiting', 'Assess days', 'min-w-28', true),
  column('reminders_sent', 'Reminders sent', 'min-w-24', true),
  column('escalated_at', 'Escalated on', 'min-w-28'),
  { id: 'actions', header: '' },
])

// Send reminder (n): the board's selected rows, with the same rules as one reminder.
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
function pick(row: SccaBottleneckRow, value: boolean | 'indeterminate') {
  const next = new Set(picked.value)
  if (value === true) next.add(row.id)
  else next.delete(row.id)
  picked.value = next
}

async function refresh() {
  await board.refresh()
  emit('changed')
}

async function nudgeMany() {
  const selected = pickedRows.value
  if (!selected.length) return
  const ok = await confirm({
    title: `Send a reminder to ${selected.length} approver${selected.length === 1 ? '' : 's'}?`,
    description: 'Each current approver gets an email asking them to review the SCCA. Approvers already reminded today are skipped. Each counts as a reminder.',
    confirmLabel: `Send reminder (${selected.length})`,
  })
  if (!ok) return
  try {
    const result = await sccaNudgeMany(selected.map((row) => row.id))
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
    await refresh()
  } catch (failure) {
    toast.add({ title: apiErrorMessage(failure), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}

const actions = useSccaBoardActions(refresh)

function rowActions(row: SccaBottleneckRow): DropdownMenuItem[] {
  return [
    { label: 'Open', icon: 'i-lucide-folder-open', to: { path: sccaPath('approval', row.id), query: { tab: 'result' } } },
    { label: 'Send a reminder now', icon: 'i-lucide-bell-ring', onSelect: () => actions.nudge(row) },
    { label: 'Reassign the step', icon: 'i-lucide-user-round-cog', disabled: !row.can_act, onSelect: () => actions.reassign(row) },
    { label: 'Approve on behalf', icon: 'i-lucide-badge-check', disabled: !row.can_act, onSelect: () => actions.onBehalf(row) },
  ]
}

defineExpose({ refresh })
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
          placeholder="Application, code or ref. no."
          aria-label="Search the board"
          class="w-full"
        />
      </template>
      <USelectMenu
        v-model="step"
        value-key="value"
        :items="stepItems"
        :search-input="false"
        aria-label="Step"
        class="w-48"
      />
      <USelectMenu
        v-model="level"
        value-key="value"
        :items="levelItems"
        :search-input="false"
        aria-label="Waiting time"
        class="w-44"
      />
      <USelectMenu
        v-model="category"
        value-key="value"
        :items="categoryItems"
        :search-input="false"
        aria-label="Category"
        class="w-44"
      />
      <USelectMenu
        v-model="reason"
        value-key="value"
        :items="reasonItems"
        :search-input="false"
        aria-label="Reason for assessment"
        class="w-44"
      />
      <UserPicker
        v-model="approver"
        placeholder="Any approver"
        aria-label="Approver"
        permission="scca.access"
        class="w-56"
      />
    </ListFilterBar>
    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-default px-4 py-2">
      <p class="text-sm text-muted">
        Reminders and escalation follow
        <NuxtLink
          v-if="can('scca.settings.manage') && can('scca.config.view')"
          to="/admin/scca-config?tab=reminders"
          class="text-primary hover:underline"
        >SCCA configuration > Reminders and escalation</NuxtLink><span v-else>the SCCA reminder rules</span>.
      </p>
      <div class="flex flex-wrap gap-2">
        <UButton
          :to="sccaApprovalExportUrl('board', { ...filters, ...sortQuery })"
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
          aria-label="Select every SCCA on this page"
        />
      </template>
      <template #select-cell="{ row }">
        <UCheckbox
          :model-value="picked.has(row.original.id)"
          :aria-label="`Select ${row.original.ref_no}`"
          @update:model-value="pick(row.original, $event)"
        />
      </template>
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
      <template #approver-cell="{ row }">
        {{ row.original.approver || '—' }}
        <p
          v-if="!row.original.can_act"
          class="text-xs text-muted"
        >
          Your own SCCA: reminders only
        </p>
      </template>
      <template #level-cell="{ row }">
        <StatusBadge
          :scale="sccaWaitLevel"
          :value="row.original.level"
          size="sm"
        />
      </template>
      <template #waiting_since-cell="{ row }">
        {{ formatDate(row.original.waiting_since) || '—' }}
      </template>
      <template #working_days_waiting-cell="{ row }">
        <span class="block text-right tabular-nums">{{ workingDays(row.original.working_days_waiting) }}</span>
      </template>
      <template #reminders_sent-cell="{ row }">
        <span class="block text-right tabular-nums">{{ row.original.reminders_sent }}</span>
      </template>
      <template #escalated_at-cell="{ row }">
        <span
          v-if="row.original.escalated_at"
          class="text-error"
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
            :aria-label="`Act on ${row.original.ref_no}`"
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
      :page="page"
      page-sizes
      :total="board.data.value?.total ?? 0"
      :to="pageTo"
      label="BCM board"
    />
  </UCard>
</template>

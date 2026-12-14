<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { BiancaBoardRow } from '~/composables/useBiancaApproval'
import type { BiancaWindowException } from '~/composables/useBianca'
import type {
  BiancaAttentionItem,
  BiancaControlFilters,
  BiancaControlStep,
  BiancaNoticeState,
  BiancaSchedulerState,
} from '~/composables/useBiancaControlCenter'
import BiancaOnBehalfDialog from '~/components/bianca/BiancaOnBehalfDialog.vue'
import BiancaReassignDialog from '~/components/bianca/BiancaReassignDialog.vue'
import BiancaWindowExceptionForm from '~/components/bianca/BiancaWindowExceptionForm.vue'

/**
 * BIA > BCM Control Center > Overview (MoM 14 Dec 2026, as SCCA's): KPIs, the window campaign,
 * the BCM board, the window exceptions, the renewal pipeline, configuration status, reminder
 * and email health, and Needs attention. The Directorate, Sub Directorate, Group, category and
 * reason filters are in the URL; configuration and email health always cover the whole bank.
 * Quick actions use the same dialogs and APIs as the BCM board and Window exceptions tabs.
 */
const props = defineProps<{ filters: BiancaControlFilters }>()
const emit = defineEmits<{ 'update:filters': [BiancaControlFilters] }>()

const toast = useToast()
const confirm = useConfirm()
const { can } = useAuth()
const exceptionForm = useOverlay().create(BiancaWindowExceptionForm)
const reassignDialog = useOverlay().create(BiancaReassignDialog)
const onBehalfDialog = useOverlay().create(BiancaOnBehalfDialog)

const overview = useBiancaControlOverview(() => props.filters)
const data = computed(() => overview.data.value)
const loading = computed(() => overview.status.value === 'pending' && !data.value)
defineExpose({ refresh: () => overview.refresh() })

// --- filters --------------------------------------------------------------------------------

const { data: orgData } = useBiaMonitoringOrgValues(() => ({
  directorate: props.filters.directorate,
  sub_directorate: props.filters.sub_directorate,
}))
function setFilter(patch: BiancaControlFilters) {
  emit('update:filters', { ...props.filters, ...patch })
}
type OrgField = 'directorate' | 'sub_directorate' | 'org_group'
function orgFilter(field: OrgField) {
  return computed<string>({
    get: () => props.filters[field] ?? 'all',
    set: (value) => setFilter({ [field]: value === 'all' ? undefined : value }),
  })
}
const directorate = orgFilter('directorate')
const subDirectorate = orgFilter('sub_directorate')
const group = orgFilter('org_group')
function orgItems(all: string, values: string[] | undefined) {
  return [{ label: all, value: 'all' }, ...(values ?? []).map((name) => ({ label: name, value: name }))]
}
const category = computed<string>({
  get: () => props.filters.category ?? 'all',
  set: (value) => setFilter({ category: value === 'all' ? undefined : value }),
})
const categoryItems = [
  { label: 'All categories', value: 'all' },
  ...BIA_CATEGORIES.map((value) => ({ label: value, value: value as string })),
]
const reason = computed<string>({
  get: () => props.filters.reason ?? 'all',
  set: (value) => setFilter({ reason: value === 'all' ? undefined : value }),
})
const reasonItems = [
  { label: 'All reasons', value: 'all' },
  ...BIA_REASONS.filter((item) => item.value !== 'org_change').map((item) => ({ label: item.label, value: item.value as string })),
]
const filtered = computed(() => BIANCA_CONTROL_FILTER_KEYS.some((key) => !!props.filters[key]))
/** The query that opens BIA Monitoring with the same filters (it has the same keys). */
const monitoringFilters = computed(() => Object.fromEntries(
  Object.entries(props.filters).filter(([, value]) => value),
))
const canBoard = computed(() => can('bianca.approval.manage'))

// --- KPIs -----------------------------------------------------------------------------------

const kpis = computed(() => {
  const k = data.value?.kpis
  const campaign = data.value?.windows.campaign
  const windowCard = data.value?.windows.off
    ? { value: null, hint: 'Windows off: every reason is open all year' }
    : campaign?.phase === 'open'
      ? { value: campaign.days_left, hint: `days left  ·  ${campaign.window.name}` }
      : campaign
        ? { value: null, hint: `Next opens ${formatDate(campaign.window.starts_on)}` }
        : { value: null, hint: 'No Annual review window set' }
  return [
    { key: 'drafts', label: 'Drafts', value: k?.drafts ?? null, hint: k ? `${k.need_revision} need revision  ·  ${k.in_revision} in revision` : undefined, icon: 'i-lucide-file-pen', tone: 'neutral' as const, to: { path: '/bianca/monitoring', query: { ...monitoringFilters.value, tab: 'register', view: 'assessments', state: 'draft' } } },
    { key: 'in_approval', label: 'In approval', value: k?.in_approval ?? null, hint: 'Across every sign-off step', icon: 'i-lucide-badge-check', tone: 'info' as const, to: canBoard.value ? { query: { tab: 'board' } } : { path: '/bianca/monitoring', query: { ...monitoringFilters.value, tab: 'register', view: 'assessments', state: 'in_signoff' } } },
    { key: 'escalated', label: 'Escalated', value: k?.escalated ?? null, hint: 'Past the escalation day', icon: 'i-lucide-siren', tone: 'error' as const, to: canBoard.value ? { query: { tab: 'board', level: 'escalated' } } : { path: '/bianca/monitoring', query: { ...monitoringFilters.value, tab: 'register', view: 'assessments', state: 'escalated' } } },
    { key: 'overdue', label: 'Overdue renewals', value: k?.overdue ?? null, hint: k ? `${k.overdue_no_draft} with no draft` : undefined, icon: 'i-lucide-calendar-x', tone: 'error' as const, to: { path: '/bianca/monitoring', query: { ...monitoringFilters.value, tab: 'renewals', bucket: 'overdue' } } },
    ...(k?.active_exceptions === null || !data.value?.exceptions
      ? []
      : [{ key: 'exceptions', label: 'Active exceptions', value: k?.active_exceptions ?? null, hint: k ? `${k.expiring_exceptions ?? 0} end within 7 days` : undefined, icon: 'i-lucide-calendar-clock', tone: 'warning' as const, to: { query: { tab: 'exceptions' } } }]),
    { key: 'window', label: 'Annual review window', value: windowCard.value ?? null, hint: windowCard.hint, icon: 'i-lucide-calendar-range', tone: 'neutral' as const, to: '#window-campaign' },
  ]
})

// --- window campaign ------------------------------------------------------------------------

const campaign = computed(() => data.value?.windows.campaign ?? null)
const progress = computed(() => {
  const value = campaign.value
  if (!value || !value.in_scope) return []
  const parts = [
    { key: 'not_started', label: 'Not started', count: value.not_started, bar: 'bg-accented' },
    { key: 'draft', label: 'Draft', count: value.draft, bar: 'bg-warning' },
    { key: 'in_approval', label: 'In approval', count: value.in_approval, bar: 'bg-info' },
    { key: 'final', label: 'Final', count: value.final, bar: 'bg-success' },
  ]
  return parts.map((part) => ({ ...part, width: `${(part.count * 100) / value.in_scope}%` }))
})
const progressSummary = computed(() => {
  const value = campaign.value
  if (!value) return ''
  if (!value.in_scope) return 'No Group is due by the cut-off for these filters.'
  return `${value.in_scope - value.not_started} of ${value.in_scope} Groups started (${value.started_percent ?? 0}%): ${value.not_started} not started, ${value.draft} draft, ${value.in_approval} in approval, ${value.final} final.`
})
const NOTICE: Record<BiancaNoticeState, { label: string, color: 'success' | 'warning' | 'neutral' }> = {
  sent: { label: 'sent', color: 'success' },
  scheduled: { label: 'scheduled', color: 'warning' },
  skipped: { label: 'skipped', color: 'neutral' },
  none_due: { label: 'nothing due', color: 'neutral' },
}
function noticeLabel(kind: 'open' | 'reminder', days: number) {
  return kind === 'open' ? 'Opened' : `${days} days before`
}
const otherWindows = computed(() =>
  (data.value?.windows.reasons ?? []).filter((item) => item.code !== campaign.value?.reason),
)

// --- BCM board ------------------------------------------------------------------------------

const stepColumns: TableColumn<BiancaControlStep>[] = [
  { accessorKey: 'step_title', header: 'Step' },
  { accessorKey: 'waiting', header: 'Waiting', meta: { class: { th: 'text-right', td: 'text-right' } } },
  { accessorKey: 'oldest_working_days', header: 'Oldest', meta: { class: { th: 'text-right', td: 'text-right' } } },
  { accessorKey: 'escalated', header: 'Escalated', meta: { class: { th: 'text-right', td: 'text-right' } } },
]

async function nudge(id: number, label: string, kind: 'bia' | 'shared' = 'bia') {
  const ok = await confirm({
    title: 'Send a reminder now?',
    description: `The approver of ${label} gets an email asking them to review it. It counts as a reminder.`,
    confirmLabel: 'Send reminder',
  })
  if (!ok) return
  try {
    const result = await biancaBoardApi.nudge(id, kind)
    toast.add(result.email_sent
      ? { title: 'Reminder sent', color: 'success', icon: 'i-lucide-mail-check' }
      : { title: 'The reminder email could not be sent', description: 'See Audit log > Email outbox.', color: 'warning', icon: 'i-lucide-mail-x' })
    await overview.refresh()
  } catch (failure) {
    const message = (failure as { data?: { message?: string } }).data?.message
    toast.add({ title: message ?? apiErrorMessage(failure), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}
async function reassign(row: BiancaBoardRow) {
  if (await reassignDialog.open({ row }).result) await overview.refresh()
}
async function onBehalf(row: BiancaBoardRow) {
  if (await onBehalfDialog.open({ row }).result) await overview.refresh()
}
function boardMenu(row: BiancaBoardRow) {
  return [
    { label: 'Open', icon: 'i-lucide-folder-open', to: biancaApprovalPath(row.id, row.kind) },
    { label: 'Approve on behalf', icon: 'i-lucide-badge-check', disabled: !row.can_act, onSelect: () => onBehalf(row) },
  ]
}

// --- window exceptions ----------------------------------------------------------------------

async function exceptionReasons() {
  try {
    return (await biancaWindowExceptionApi.list({ status: 'active' })).reasons
  } catch (failure) {
    toast.add({ title: apiErrorMessage(failure), color: 'error', icon: 'i-lucide-circle-alert' })
    return null
  }
}
async function exceptionChanged() {
  clearNuxtData('bianca-windows-current')
  await overview.refresh()
}
async function openException(exception: BiancaWindowException | null) {
  const reasons = await exceptionReasons()
  if (!reasons) return
  if (!reasons.length) {
    toast.add({ title: 'No reason needs an exception', description: 'Every BIA reason is open all year in the active BIA configuration.', color: 'neutral', icon: 'i-lucide-info' })
    return
  }
  if (await exceptionForm.open({ exception, reasons }).result) await exceptionChanged()
}
async function revokeException(exception: BiancaWindowException) {
  const ok = await confirm({
    title: `Revoke the exception for ${exception.org_group}?`,
    description: 'It ends now: this Group cannot start a BIA for this reason outside a window. Unsubmitted drafts already started under it keep their last day to submit.',
    confirmLabel: 'Revoke exception',
    destructive: true,
  })
  if (!ok) return
  try {
    await biancaWindowExceptionApi.revoke(exception.id)
    toast.add({ title: 'Exception revoked', color: 'success', icon: 'i-lucide-circle-check' })
    await exceptionChanged()
  } catch (failure) {
    toast.add({ title: apiErrorMessage(failure), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}

// --- renewals -------------------------------------------------------------------------------

const RENEWAL_TONE = { overdue: 'bg-error', due_30: 'bg-warning', due_60: 'bg-warning/60', due_90: 'bg-warning/30' } as const

// --- health ---------------------------------------------------------------------------------

const SCHEDULER: Record<BiancaSchedulerState, { label: string, color: 'success' | 'warning' | 'error' | 'neutral', text: string }> = {
  running: { label: 'Running', color: 'success', text: 'The reminder job runs every 30 minutes.' },
  late: { label: 'Late', color: 'warning', text: 'No run in the last 2 hours of working time. Check the scheduler service.' },
  failing: { label: 'Failing', color: 'error', text: 'The last run stopped with an error.' },
  never: { label: 'No runs yet', color: 'neutral', text: 'No reminder run is recorded yet. Start the scheduler service.' },
}
const health = computed(() => data.value?.health)
const lastRunText = computed(() => {
  const run = health.value?.last_run
  if (!run) return ''
  if (run.error) return run.error
  if (run.skipped) return run.skipped
  const result = run.result ?? {}
  const sent = Object.values(result).reduce((sum, value) => sum + (Number(value) || 0), 0)
  return `${sent} email${sent === 1 ? '' : 's'} sent`
})

// --- needs attention ------------------------------------------------------------------------

const attentionColumns: TableColumn<BiancaAttentionItem>[] = [
  { accessorKey: 'title', header: 'Item', meta: { class: { th: 'min-w-48', td: 'min-w-48' } } },
  { accessorKey: 'detail', header: 'Why' },
  { accessorKey: 'age_days', header: 'Age', meta: { class: { th: 'min-w-32', td: 'min-w-32 whitespace-nowrap' } } },
  { id: 'action', header: '' },
]
const ATTENTION: Record<BiancaAttentionItem['kind'], { label: string, color: 'error' | 'warning' | 'neutral' }> = {
  escalated: { label: 'Escalated', color: 'error' },
  exception_ending: { label: 'Exception ending', color: 'warning' },
  draft_closing: { label: 'Draft closing', color: 'warning' },
  overdue_renewal: { label: 'Overdue renewal', color: 'error' },
  config_waiting: { label: 'Waiting for four-eyes', color: 'warning' },
  scheduler: { label: 'Scheduler', color: 'error' },
  emails_failed: { label: 'Emails failed', color: 'error' },
}
const showAll = ref(false)
const attention = computed(() => {
  const items = data.value?.attention.items ?? []
  return showAll.value ? items : items.slice(0, 10)
})

/** One action per row: act in place where a dialog exists, else open the page that can. */
function attentionAction(item: BiancaAttentionItem): { label: string, onClick?: () => void, to?: ReturnType<typeof biancaAttentionLink> } | null {
  switch (item.kind) {
    case 'escalated':
      return canBoard.value && item.assessment_id ? { label: 'Send reminder', onClick: () => nudge(item.assessment_id!, item.title) } : null
    case 'exception_ending': {
      const exception = data.value?.exceptions?.expiring_items.find((row) => row.id === item.exception_id)
      return exception ? { label: 'Extend', onClick: () => openException(exception) } : null
    }
    case 'overdue_renewal':
      return can('bianca.window.exception')
        ? { label: 'Grant exception', onClick: () => openException(null) }
        : { label: 'Open Renewals', to: biancaAttentionLink(item) }
    case 'draft_closing':
      return { label: 'Open draft', to: biancaAttentionLink(item) }
    case 'config_waiting':
      return can('bianca.config.view') ? { label: 'Open configuration', to: biancaAttentionLink(item) } : null
    case 'scheduler':
    case 'emails_failed':
      return health.value?.outbox_link ? { label: 'Open email outbox', to: biancaAttentionLink(item) } : null
  }
}

function attentionLink(item: BiancaAttentionItem) {
  if (item.kind === 'escalated' || item.kind === 'draft_closing') return biancaAttentionLink(item)
  return undefined
}
</script>

<template>
  <div class="space-y-6">
    <UCard :ui="{ body: 'p-0 sm:p-0' }">
      <ListFilterBar
        :filtered="filtered"
        :bordered="false"
        @clear="emit('update:filters', {})"
      >
        <USelectMenu
          v-model="directorate"
          value-key="value"
          :items="orgItems('All directorates', orgData?.directorates)"
          class="w-52"
          aria-label="Directorate"
        />
        <USelectMenu
          v-model="subDirectorate"
          value-key="value"
          :items="orgItems('All sub directorates', orgData?.sub_directorates)"
          class="w-52"
          aria-label="Sub Directorate"
        />
        <USelectMenu
          v-model="group"
          value-key="value"
          :items="orgItems('All groups', orgData?.groups)"
          class="w-52"
          aria-label="Group"
        />
        <USelectMenu
          v-model="category"
          value-key="value"
          :items="categoryItems"
          :search-input="false"
          class="w-48"
          aria-label="Category"
        />
        <USelectMenu
          v-model="reason"
          value-key="value"
          :items="reasonItems"
          :search-input="false"
          class="w-44"
          aria-label="Reason for assessment"
        />
        <template #actions>
          <span
            v-if="data"
            class="text-xs text-muted"
          >Updated {{ formatDateTime(data.generated_at) }}</span>
          <UButton
            color="neutral"
            variant="ghost"
            icon="i-lucide-refresh-cw"
            aria-label="Refresh"
            :loading="overview.status.value === 'pending'"
            @click="overview.refresh()"
          />
        </template>
      </ListFilterBar>
    </UCard>

    <UAlert
      v-if="overview.error.value"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Could not load the BCM Control Center"
      :description="apiErrorMessage(overview.error.value)"
    />

    <section
      aria-label="Key figures"
      class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
    >
      <KpiCard
        v-for="card in kpis"
        :key="card.key"
        :to="card.to"
        :label="card.label"
        :value="card.value"
        :hint="card.hint"
        :icon="card.icon"
        :tone="card.tone"
      />
    </section>

    <div class="grid gap-6 lg:grid-cols-2">
      <!-- Window campaign -->
      <UCard
        id="window-campaign"
        :ui="{ body: 'space-y-4' }"
      >
        <template #header>
          <div class="flex items-center justify-between gap-2">
            <h2 class="font-semibold text-highlighted">
              Window campaign
            </h2>
            <ULink
              v-if="can('bianca.config.view')"
              to="/admin/bianca-config?tab=windows"
              class="text-sm text-primary hover:underline"
            >
              Assessment windows
            </ULink>
          </div>
        </template>
        <USkeleton
          v-if="loading"
          class="h-40 w-full"
        />
        <p
          v-else-if="data?.windows.off"
          class="text-sm text-muted"
        >
          Windows are off: every BIA reason is open all year. Mark a reason Windows only in BIA configuration > Assessment windows to plan campaigns.
        </p>
        <p
          v-else-if="!campaign"
          class="text-sm text-muted"
        >
          No Annual review window is open or planned.
        </p>
        <template v-else>
          <div class="flex items-start justify-between gap-4">
            <div>
              <p class="font-medium text-highlighted">
                {{ campaign.label }}  ·  {{ campaign.window.name }}
              </p>
              <p class="text-sm text-muted">
                {{ formatDate(campaign.window.starts_on) }} – {{ formatDate(campaign.window.ends_on) }}  ·  cut-off {{ formatDate(campaign.cut_off) }}  ·  grace {{ campaign.window.grace_days }} days
              </p>
            </div>
            <div
              v-if="campaign.phase === 'open'"
              class="text-right"
            >
              <p class="text-3xl font-semibold tabular-nums text-highlighted">
                {{ campaign.days_left }}
              </p>
              <p class="text-xs text-muted">
                days left
              </p>
            </div>
            <UBadge
              v-else
              color="neutral"
              variant="subtle"
              :label="`Opens ${formatDate(campaign.window.starts_on)}`"
            />
          </div>
          <div v-if="progress.length">
            <div
              class="flex h-3 overflow-hidden rounded-full bg-elevated"
              role="img"
              :aria-label="progressSummary"
            >
              <div
                v-for="part in progress"
                :key="part.key"
                :class="part.bar"
                :style="{ width: part.width }"
              />
            </div>
            <ul class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
              <li
                v-for="part in progress"
                :key="part.key"
                class="flex items-center gap-1.5"
              >
                <span
                  aria-hidden="true"
                  class="size-2.5 rounded-sm"
                  :class="part.bar"
                />
                {{ part.label }} {{ part.count }}
              </li>
              <li class="font-medium text-default">
                {{ campaign.started_percent ?? 0 }}% started of {{ campaign.in_scope }} in scope
              </li>
            </ul>
          </div>
          <p
            v-else
            class="text-sm text-muted"
          >
            {{ progressSummary }}
          </p>
          <div>
            <p class="mb-1.5 text-xs font-semibold text-muted">
              Window emails
            </p>
            <ul class="flex flex-wrap gap-2">
              <li
                v-for="notice in campaign.notices"
                :key="`${notice.kind}-${notice.days_before}`"
              >
                <UBadge
                  :color="NOTICE[notice.state].color"
                  variant="subtle"
                  :label="`${noticeLabel(notice.kind, notice.days_before)}  ·  ${notice.state === 'sent' ? `${notice.emails} sent ${formatDate(notice.first_sent_at)}` : `${NOTICE[notice.state].label} ${formatDate(notice.planned_on)}`}`"
                />
              </li>
            </ul>
          </div>
          <p
            v-if="campaign.open_drafts"
            class="text-sm text-muted"
          >
            {{ campaign.open_drafts }} draft{{ campaign.open_drafts === 1 ? '' : 's' }} started in this window, editable until {{ formatDate(campaign.window.grace_ends_on) }}.
          </p>
        </template>
        <p
          v-for="item in otherWindows"
          :key="item.code"
          class="border-t border-default pt-3 text-sm text-muted"
        >
          {{ item.label }}  ·
          <template v-if="item.open">
            open until {{ formatDate(item.open.ends_on) }}
          </template>
          <template v-else-if="item.next">
            next window opens {{ formatDate(item.next.starts_on) }}
          </template>
          <template v-else>
            no window planned
          </template>
        </p>
      </UCard>

      <!-- BCM board -->
      <UCard
        v-if="data?.board !== null"
        :ui="{ body: 'p-0 sm:p-0' }"
      >
        <template #header>
          <div class="flex items-center justify-between gap-2">
            <h2 class="font-semibold text-highlighted">
              BCM board
            </h2>
            <ULink
              :to="{ query: { tab: 'board' } }"
              class="text-sm text-primary hover:underline"
            >
              Open BCM board
            </ULink>
          </div>
        </template>
        <USkeleton
          v-if="loading"
          class="m-4 h-40"
        />
        <template v-else-if="data?.board">
          <UTable
            :data="data.board.steps"
            :columns="stepColumns"
            caption="Waiting by sign-off step"
            :ui="{ th: 'first:ps-4 last:pe-4 whitespace-nowrap', td: 'first:ps-4 last:pe-4 text-sm' }"
          >
            <template #step_title-cell="{ row }">
              <ULink
                :to="{ query: { tab: 'board', step: row.original.step } }"
                class="text-primary hover:underline"
              >
                {{ row.original.step_title || row.original.step }}
              </ULink>
            </template>
            <template #waiting-cell="{ row }">
              <span class="tabular-nums">{{ row.original.waiting }}</span>
            </template>
            <template #oldest_working_days-cell="{ row }">
              <span class="tabular-nums">{{ row.original.oldest_working_days === null ? '—' : biancaWaiting(row.original.oldest_working_days) }}</span>
            </template>
            <template #escalated-cell="{ row }">
              <span
                class="tabular-nums"
                :class="row.original.escalated ? 'font-semibold text-error' : 'text-muted'"
              >{{ row.original.escalated }}</span>
            </template>
            <template #empty>
              <p class="py-6 text-center text-sm text-muted">
                Nothing is in approval.
              </p>
            </template>
          </UTable>
          <div
            v-if="data.board.longest.length"
            class="space-y-2 border-t border-default p-4"
          >
            <h3 class="text-xs font-semibold text-muted">
              Longest waiting
            </h3>
            <ul class="space-y-2">
              <li
                v-for="row in data.board.longest"
                :key="row.id"
                class="flex flex-wrap items-center justify-between gap-2 text-sm"
              >
                <span class="min-w-0">
                  <NuxtLink
                    :to="biancaApprovalPath(row.id)"
                    class="font-mono text-xs text-primary hover:underline"
                  >{{ row.ref_no || `#${row.id}` }}</NuxtLink>
                  <span class="text-muted">  ·  {{ row.org_group }}  ·  {{ row.step_title || row.step }}  ·  {{ biancaWaiting(row.working_days_waiting) }}</span>
                </span>
                <span class="flex gap-1.5">
                  <UButton
                    size="xs"
                    color="neutral"
                    variant="outline"
                    label="Send reminder"
                    :aria-label="`Send a reminder for ${row.ref_no}`"
                    @click="nudge(row.id, row.ref_no || `#${row.id}`, row.kind)"
                  />
                  <UButton
                    size="xs"
                    color="neutral"
                    variant="outline"
                    label="Reassign"
                    :disabled="!row.can_act"
                    :aria-label="`Reassign the step of ${row.ref_no}`"
                    @click="reassign(row)"
                  />
                  <UDropdownMenu
                    :items="boardMenu(row)"
                    :content="{ align: 'end' }"
                  >
                    <UButton
                      size="xs"
                      color="neutral"
                      variant="outline"
                      icon="i-lucide-ellipsis"
                      :aria-label="`More actions for ${row.ref_no}`"
                    />
                  </UDropdownMenu>
                </span>
              </li>
            </ul>
          </div>
        </template>
      </UCard>

      <!-- Window exceptions -->
      <UCard
        v-if="data?.exceptions !== null"
        :ui="{ body: 'space-y-4' }"
      >
        <template #header>
          <div class="flex items-center justify-between gap-2">
            <h2 class="font-semibold text-highlighted">
              Window exceptions
            </h2>
            <UButton
              size="sm"
              icon="i-lucide-plus"
              label="Grant exception"
              @click="openException(null)"
            />
          </div>
        </template>
        <USkeleton
          v-if="loading"
          class="h-32 w-full"
        />
        <template v-else-if="data?.exceptions">
          <dl class="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <dt class="text-xs text-muted">
                Active
              </dt>
              <dd class="text-2xl font-semibold tabular-nums text-highlighted">
                <ULink
                  :to="{ query: { tab: 'exceptions' } }"
                  class="hover:underline"
                >
                  {{ data.exceptions.active }}
                </ULink>
              </dd>
            </div>
            <div>
              <dt class="text-xs text-muted">
                End within 7 days
              </dt>
              <dd
                class="text-2xl font-semibold tabular-nums"
                :class="data.exceptions.expiring ? 'text-warning' : 'text-highlighted'"
              >
                <ULink
                  :to="{ query: { tab: 'exceptions' } }"
                  class="hover:underline"
                >
                  {{ data.exceptions.expiring }}
                </ULink>
              </dd>
            </div>
            <div>
              <dt class="text-xs text-muted">
                Ended unused
              </dt>
              <dd class="text-2xl font-semibold tabular-nums text-highlighted">
                <ULink
                  :to="{ query: { tab: 'exceptions', status: 'ended' } }"
                  class="hover:underline"
                >
                  {{ data.exceptions.unused }}
                </ULink>
              </dd>
            </div>
            <div>
              <dt class="text-xs text-muted">
                Granted this month
              </dt>
              <dd class="text-2xl font-semibold tabular-nums text-highlighted">
                {{ data.exceptions.granted_this_month }}
              </dd>
            </div>
          </dl>
          <ul
            v-if="data.exceptions.expiring_items.length"
            class="space-y-2 border-t border-default pt-3"
          >
            <li
              v-for="item in data.exceptions.expiring_items"
              :key="item.id"
              class="flex flex-wrap items-center justify-between gap-2 text-sm"
            >
              <span>
                <span class="font-medium">{{ item.org_group }}</span>
                <span class="text-muted">  ·  {{ item.reason_label }}  ·  </span>
                <span class="font-medium text-warning">ends {{ formatDate(item.ends_on) }}</span>
                <span class="text-muted">  ·  {{ item.bias.length ? item.bias.map((b) => b.ref_no || `#${b.id}`).join(', ') : 'no BIA yet' }}</span>
              </span>
              <span class="flex gap-1.5">
                <UButton
                  size="xs"
                  color="neutral"
                  variant="outline"
                  label="Extend"
                  :aria-label="`Extend the exception for ${item.org_group}`"
                  @click="openException(item)"
                />
                <UButton
                  size="xs"
                  color="neutral"
                  variant="outline"
                  label="Revoke"
                  :aria-label="`Revoke the exception for ${item.org_group}`"
                  @click="revokeException(item)"
                />
              </span>
            </li>
          </ul>
          <p
            v-else
            class="text-sm text-muted"
          >
            No exception ends within 7 days.
          </p>
        </template>
      </UCard>

      <!-- Renewal pipeline -->
      <UCard :ui="{ body: 'space-y-3' }">
        <template #header>
          <div class="flex items-center justify-between gap-2">
            <h2 class="font-semibold text-highlighted">
              Renewal pipeline
            </h2>
            <ULink
              :to="{ path: '/bianca/monitoring', query: { ...monitoringFilters, tab: 'renewals' } }"
              class="text-sm text-primary hover:underline"
            >
              Monitoring > Renewals
            </ULink>
          </div>
        </template>
        <USkeleton
          v-if="loading"
          class="h-24 w-full"
        />
        <template v-else>
          <ULink
            v-for="bucket in data?.renewals.buckets ?? []"
            :key="bucket.bucket"
            :to="{ path: '/bianca/monitoring', query: { ...monitoringFilters, tab: 'renewals', bucket: bucket.bucket } }"
            class="grid grid-cols-[9rem_minmax(0,1fr)_2.5rem] items-center gap-3 rounded-md p-1 text-sm hover:bg-elevated/50"
            :aria-label="`${bucket.label}: ${bucket.total}, ${bucket.with_draft} with a draft, ${bucket.no_draft} with no draft`"
          >
            <span class="font-medium text-highlighted">{{ bucket.label }}</span>
            <span
              class="flex h-3 overflow-hidden rounded-full bg-elevated"
              aria-hidden="true"
            >
              <span
                class="bg-info"
                :style="{ width: bucket.total ? `${(bucket.with_draft * 100) / bucket.total}%` : '0%' }"
              />
              <span
                :class="RENEWAL_TONE[bucket.bucket]"
                :style="{ width: bucket.total ? `${(bucket.no_draft * 100) / bucket.total}%` : '0%' }"
              />
            </span>
            <span class="text-right font-semibold tabular-nums">{{ bucket.total }}</span>
          </ULink>
          <ul class="flex flex-wrap gap-4 text-xs text-muted">
            <li class="flex items-center gap-1.5">
              <span
                aria-hidden="true"
                class="size-2.5 rounded-sm bg-info"
              />
              Has a draft or approval
            </li>
            <li class="flex items-center gap-1.5">
              <span
                aria-hidden="true"
                class="size-2.5 rounded-sm bg-error"
              />
              No draft (shade shows urgency)
            </li>
          </ul>
        </template>
      </UCard>

      <!-- Configuration status -->
      <UCard
        v-if="data?.config !== null"
        :ui="{ body: 'space-y-3 text-sm' }"
      >
        <template #header>
          <div class="flex items-center justify-between gap-2">
            <h2 class="font-semibold text-highlighted">
              Configuration status
            </h2>
            <UBadge
              color="neutral"
              variant="subtle"
              label="Whole bank"
            />
          </div>
        </template>
        <USkeleton
          v-if="loading"
          class="h-20 w-full"
        />
        <template v-else-if="data?.config">
          <p v-if="data.config.active">
            <span class="font-semibold text-highlighted">{{ data.config.active.code }} active</span>
            <span class="text-muted">  ·  published {{ formatDate(data.config.active.published_at) || '—' }}<template v-if="data.config.active.requested_by">  ·  requested by {{ data.config.active.requested_by }}</template><template v-if="data.config.active.published_by">, approved by {{ data.config.active.published_by }}</template></span>
          </p>
          <p
            v-else
            class="text-muted"
          >
            No configuration version is active.
          </p>
          <UAlert
            v-for="version in data.config.waiting"
            :key="version.id"
            color="warning"
            variant="subtle"
            icon="i-lucide-hourglass"
            :title="`${version.code} draft waiting for approval`"
            :description="`Requested by ${version.requested_by ?? 'someone'} on ${formatDate(version.requested_at)} (${biancaWaiting(version.working_days_waiting)}). A second person publishes it.`"
            :actions="[{ label: 'Review', to: '/admin/bianca-config', color: 'neutral', variant: 'outline', size: 'xs' }]"
          />
          <p class="text-muted">
            {{ data.config.drafts_on_older_versions }} draft BIA{{ data.config.drafts_on_older_versions === 1 ? '' : 's' }} on an older version.
          </p>
        </template>
      </UCard>

      <!-- Reminder and email health -->
      <UCard :ui="{ body: 'space-y-3 text-sm' }">
        <template #header>
          <div class="flex items-center justify-between gap-2">
            <h2 class="font-semibold text-highlighted">
              Reminder and email health
            </h2>
            <UBadge
              color="neutral"
              variant="subtle"
              label="Whole bank"
            />
          </div>
        </template>
        <USkeleton
          v-if="loading"
          class="h-24 w-full"
        />
        <template v-else-if="health">
          <div class="flex flex-wrap items-center gap-2">
            <UBadge
              :color="SCHEDULER[health.state].color"
              variant="subtle"
              :label="SCHEDULER[health.state].label"
            />
            <span v-if="health.last_run">Last run {{ formatDateTime(health.last_run.started_at) }}  ·  {{ lastRunText }}</span>
            <UBadge
              v-if="!health.reminders_enabled"
              color="warning"
              variant="subtle"
              label="Approval reminders off"
            />
          </div>
          <p class="text-muted">
            {{ SCHEDULER[health.state].text }} Emails go out {{ String(health.sending_hours.start).padStart(2, '0') }}:00–{{ String(health.sending_hours.end).padStart(2, '0') }}:00 WIB on weekdays.
          </p>
          <dl class="grid grid-cols-3 gap-4">
            <div>
              <dt class="text-xs text-muted">
                BIA emails sent, {{ health.emails.days }} days
              </dt>
              <dd class="text-2xl font-semibold tabular-nums text-highlighted">
                {{ formatNumber(health.emails.sent) }}
              </dd>
            </div>
            <div>
              <dt class="text-xs text-muted">
                Retrying
              </dt>
              <dd
                class="text-2xl font-semibold tabular-nums"
                :class="health.emails.retrying ? 'text-warning' : 'text-highlighted'"
              >
                {{ formatNumber(health.emails.retrying) }}
              </dd>
            </div>
            <div>
              <dt class="text-xs text-muted">
                Failed
              </dt>
              <dd
                class="text-2xl font-semibold tabular-nums"
                :class="health.emails.failed ? 'text-error' : 'text-highlighted'"
              >
                {{ formatNumber(health.emails.failed) }}
              </dd>
            </div>
          </dl>
          <ULink
            v-if="health.outbox_link"
            :to="{ path: '/admin/audit', query: { tab: 'emails' } }"
            class="text-primary hover:underline"
          >
            Open email outbox
          </ULink>
        </template>
      </UCard>
    </div>

    <!-- Needs attention -->
    <UCard :ui="{ body: 'p-0 sm:p-0' }">
      <template #header>
        <div class="flex items-center justify-between gap-2">
          <h2 class="font-semibold text-highlighted">
            Needs attention
            <span
              v-if="data"
              class="ms-1 text-sm font-normal text-muted"
            >{{ data.attention.total }} item{{ data.attention.total === 1 ? '' : 's' }}</span>
          </h2>
          <UButton
            v-if="(data?.attention.items.length ?? 0) > 10"
            color="neutral"
            variant="link"
            :label="showAll ? 'Show 10' : `Show all ${data?.attention.items.length}`"
            @click="showAll = !showAll"
          />
        </div>
      </template>
      <UTable
        :data="attention"
        :columns="attentionColumns"
        :loading="loading"
        caption="Needs attention, most urgent first"
        role="region"
        aria-label="Needs attention"
        tabindex="0"
        :ui="{ th: 'first:ps-4 last:pe-4 whitespace-nowrap', td: 'first:ps-4 last:pe-4 align-top text-sm' }"
      >
        <template #title-cell="{ row }">
          <NuxtLink
            v-if="attentionLink(row.original)"
            :to="attentionLink(row.original)"
            class="font-medium text-primary hover:underline"
          >
            {{ row.original.title }}
          </NuxtLink>
          <span
            v-else
            class="font-medium text-highlighted"
          >{{ row.original.title }}</span>
        </template>
        <template #detail-cell="{ row }">
          <UBadge
            :color="ATTENTION[row.original.kind].color"
            variant="subtle"
            size="sm"
            :label="ATTENTION[row.original.kind].label"
            class="me-2"
          />
          <span>{{ row.original.detail }}</span>
        </template>
        <template #age_days-cell="{ row }">
          {{ biancaAttentionAge(row.original) }}
        </template>
        <template #action-cell="{ row }">
          <template v-if="attentionAction(row.original)">
            <UButton
              v-if="attentionAction(row.original)!.onClick"
              size="xs"
              color="neutral"
              variant="outline"
              :label="attentionAction(row.original)!.label"
              @click="attentionAction(row.original)!.onClick!()"
            />
            <UButton
              v-else
              size="xs"
              color="neutral"
              variant="outline"
              :label="attentionAction(row.original)!.label"
              :to="attentionAction(row.original)!.to"
            />
          </template>
        </template>
        <template #empty>
          <p class="py-6 text-center text-sm text-muted">
            Nothing needs attention. Escalations, ending exceptions, closing drafts and overdue renewals show here.
          </p>
        </template>
      </UTable>
    </UCard>
  </div>
</template>

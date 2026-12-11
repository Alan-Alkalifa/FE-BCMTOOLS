<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { RaSignoffWaiting } from '~/composables/useRa'
import type { RaWindowException } from '~/composables/useRaWindows'
import type { RaAttentionItem, RaControlFilters, RaControlStep } from '~/composables/useRaControlCenter'
import type { SccaNoticeState, SccaSchedulerState } from '~/composables/useSccaControlCenter'
import RaWindowExceptionForm from '~/components/ra/RaWindowExceptionForm.vue'

/**
 * RA HO or RA Branch > BCM Control Center > Overview, as SCCA's (SccaControlOverview.vue): key
 * figures, the window campaign, the BCM board, the window exceptions, the renewal pipeline,
 * configuration status, reminder and email health, and Needs attention. The org, region,
 * highest residual and reason filters are in the URL; configuration and health always cover the
 * whole module. Quick actions use the same dialogs and APIs as the BCM board and Window
 * exceptions tabs.
 */
const props = defineProps<{ filters: RaControlFilters }>()
const emit = defineEmits<{ 'update:filters': [RaControlFilters] }>()

const ra = useRaModule()
const toast = useToast()
const confirm = useConfirm()
const { can } = useAuth()
const exceptionForm = useOverlay().create(RaWindowExceptionForm)

const kind = computed(() => ra.value.kind)
const overview = useRaControlOverview(kind, () => props.filters)
const data = computed(() => overview.data.value)
const loading = computed(() => overview.status.value === 'pending' && !data.value)
const board = useRaBoardActions(() => overview.refresh())
defineExpose({ refresh: () => overview.refresh() })

const monitoringPath = computed(() => `${ra.value.base}/monitoring`)
const configQuery = computed(() => (kind.value === 'branch' ? { kind: 'branch' } : {}))

// --- filters --------------------------------------------------------------------------------

const { data: orgData } = useRaMonitoringOrgValues(() => ({ kind: kind.value }))
const { data: regionData } = useRaRegions(() => kind.value)
function setFilter(patch: RaControlFilters) {
  emit('update:filters', { ...props.filters, ...patch })
}
type FilterField = 'directorate' | 'sub_directorate' | 'org_group' | 'division' | 'region' | 'level' | 'reason'
function filterOf(field: FilterField) {
  return computed<string>({
    get: () => props.filters[field] ?? 'all',
    set: (value) => setFilter({ [field]: value === 'all' ? undefined : value }),
  })
}
const directorate = filterOf('directorate')
const subDirectorate = filterOf('sub_directorate')
const group = filterOf('org_group')
const division = filterOf('division')
const region = filterOf('region')
const level = filterOf('level')
const reason = filterOf('reason')
function items(all: string, values: string[] | undefined) {
  return [{ label: all, value: 'all' }, ...(values ?? []).map((name) => ({ label: name, value: name }))]
}
const levelItems = [
  { label: 'Any highest residual', value: 'all' },
  ...RA_LEVELS.map((value) => ({ label: raRiskLevel[value].label, value: value as string })),
  { label: 'Not rated', value: 'none' },
]
const reasonItems = [
  { label: 'Any reason', value: 'all' },
  ...RA_REASONS.map((item) => ({ label: item.label, value: item.value as string })),
]
const filtered = computed(() => RA_CONTROL_FILTER_KEYS.some((key) => !!props.filters[key]))
/** The query that opens Monitoring with the same filters. */
const monitoringFilters = computed(() => Object.fromEntries(
  Object.entries(props.filters).filter(([, value]) => value),
))

// --- key figures ----------------------------------------------------------------------------

const boardAllowed = computed(() => can(ra.value.perm.manage))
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
  const register = (state: string) => ({ path: monitoringPath.value, query: { ...monitoringFilters.value, tab: 'register', state } })
  return [
    { key: 'drafts', label: 'Drafts', value: k?.drafts ?? null, hint: k ? `${k.need_revision} need revision` : undefined, icon: 'i-lucide-file-pen', tone: 'neutral' as const, to: register('draft') },
    { key: 'in_approval', label: 'In approval', value: k?.in_approval ?? null, hint: 'Across every sign-off step', icon: 'i-lucide-badge-check', tone: 'info' as const, to: boardAllowed.value ? { query: { tab: 'board' } } : register('in_signoff') },
    { key: 'escalated', label: 'Escalated', value: k?.escalated ?? null, hint: 'Past the escalation day', icon: 'i-lucide-siren', tone: 'error' as const, to: boardAllowed.value ? { query: { tab: 'board', wait: 'escalated' } } : register('escalated') },
    { key: 'overdue', label: 'Overdue renewals', value: k?.overdue ?? null, hint: k ? `${k.overdue_no_draft} with no draft` : undefined, icon: 'i-lucide-calendar-x', tone: 'error' as const, to: { path: monitoringPath.value, query: { ...monitoringFilters.value, tab: 'renewals', bucket: 'overdue' } } },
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
  const places = ra.value.location.lowerPlural
  if (!value.in_scope) return `No ${ra.value.location.lower} is due by the cut-off for these filters.`
  return `${value.in_scope - value.not_started} of ${value.in_scope} ${places} started (${value.started_percent ?? 0}%): ${value.not_started} not started, ${value.draft} draft, ${value.in_approval} in approval, ${value.final} final.`
})
const NOTICE: Record<SccaNoticeState, { label: string, color: 'success' | 'warning' | 'neutral' }> = {
  sent: { label: 'sent', color: 'success' },
  scheduled: { label: 'scheduled', color: 'warning' },
  skipped: { label: 'skipped', color: 'neutral' },
  none_due: { label: 'nothing due', color: 'neutral' },
}
function noticeLabel(notice: 'open' | 'reminder', days: number) {
  return notice === 'open' ? 'Opened' : `${days} days before`
}
const otherWindows = computed(() =>
  (data.value?.windows.reasons ?? []).filter((item) => item.code !== campaign.value?.reason),
)

// --- BCM board ------------------------------------------------------------------------------

const stepColumns: TableColumn<RaControlStep>[] = [
  { accessorKey: 'step_title', header: 'Step' },
  { accessorKey: 'waiting', header: 'Waiting', meta: { class: { th: 'text-right', td: 'text-right' } } },
  { accessorKey: 'oldest_working_days', header: 'Oldest', meta: { class: { th: 'text-right', td: 'text-right' } } },
  { accessorKey: 'escalated', header: 'Escalated', meta: { class: { th: 'text-right', td: 'text-right' } } },
]
function boardMenu(row: RaSignoffWaiting) {
  return [
    { label: 'Open', icon: 'i-lucide-folder-open', to: raPath(ra.value.kind, 'approval', row.id) },
    { label: 'Approve on behalf', icon: 'i-lucide-badge-check', disabled: row.can_act === false, onSelect: () => board.onBehalf(row) },
  ]
}

// --- window exceptions ----------------------------------------------------------------------

const exceptionsAllowed = computed(() => can(ra.value.perm.windowException))
async function exceptionReasons() {
  try {
    return (await raWindowExceptionApi.list(kind.value, { status: 'expiring' })).reasons
  } catch (failure) {
    toast.add({ title: apiErrorMessage(failure), color: 'error', icon: 'i-lucide-circle-alert' })
    return null
  }
}
async function openException(exception: RaWindowException | null) {
  const reasons = await exceptionReasons()
  if (!reasons) return
  if (!reasons.length) {
    toast.add({ title: 'No reason needs an exception', description: `Every reason is open all year in the active ${ra.value.title} configuration.`, color: 'neutral', icon: 'i-lucide-info' })
    return
  }
  if (await exceptionForm.open({ kind: kind.value, exception, reasons }).result) await overview.refresh()
}
async function revokeException(exception: RaWindowException) {
  const ok = await confirm({
    title: `Revoke the exception for ${exception.location_name}?`,
    description: `It ends now: the ${ra.value.location.lower} can't be started for this reason outside a window. Drafts already started under it keep their last day to submit.`,
    confirmLabel: 'Revoke exception',
    destructive: true,
  })
  if (!ok) return
  try {
    await raWindowExceptionApi.revoke(kind.value, exception.id)
    toast.add({ title: 'Exception revoked', color: 'success', icon: 'i-lucide-circle-check' })
    await overview.refresh()
  } catch (failure) {
    toast.add({ title: apiErrorMessage(failure), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}

// --- renewals -------------------------------------------------------------------------------

const RENEWAL_TONE = { overdue: 'bg-error', due_30: 'bg-warning', due_90: 'bg-accented' } as const

// --- health ---------------------------------------------------------------------------------

const SCHEDULER: Record<SccaSchedulerState, { label: string, color: 'success' | 'warning' | 'error' | 'neutral', text: string }> = {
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

const attentionColumns: TableColumn<RaAttentionItem>[] = [
  { accessorKey: 'title', header: 'Item', meta: { class: { th: 'min-w-48', td: 'min-w-48' } } },
  { accessorKey: 'detail', header: 'Why' },
  { accessorKey: 'age_days', header: 'Age', meta: { class: { th: 'min-w-32', td: 'min-w-32 whitespace-nowrap' } } },
  { id: 'action', header: '' },
]
const ATTENTION: Record<RaAttentionItem['kind'], { label: string, color: 'error' | 'warning' | 'neutral' }> = {
  escalated: { label: 'Escalated', color: 'error' },
  exception_ending: { label: 'Exception ending', color: 'warning' },
  draft_closing: { label: 'Draft closing', color: 'warning' },
  overdue_renewal: { label: 'Overdue renewal', color: 'error' },
  location_waiting: { label: 'Waiting for approval', color: 'warning' },
  config_waiting: { label: 'Waiting for four-eyes', color: 'warning' },
  scheduler: { label: 'Scheduler', color: 'error' },
  emails_failed: { label: 'Emails failed', color: 'error' },
}
const showAll = ref(false)
const attention = computed(() => {
  const rows = data.value?.attention.items ?? []
  return showAll.value ? rows : rows.slice(0, 10)
})

async function remind(item: RaAttentionItem) {
  const ok = await confirm({
    title: 'Send a reminder now?',
    description: `The signer of ${item.title} gets an email asking them to sign it off. It counts as a reminder.`,
    confirmLabel: 'Send reminder',
  })
  if (!ok || !item.assessment_id) return
  try {
    const result = await $fetch<{ sent: boolean }>(`/api/ra/assessments/${item.assessment_id}/nudge`, { method: 'POST' })
    toast.add(result.sent
      ? { title: 'Reminder sent', color: 'success', icon: 'i-lucide-mail-check' }
      : { title: 'The reminder email could not be sent', description: 'See Audit log > Email outbox.', color: 'warning', icon: 'i-lucide-mail-x' })
    await overview.refresh()
  } catch (failure) {
    toast.add({ title: apiErrorMessage(failure), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}

/** One action per row: act in place where a dialog exists, else open the page that can. */
function attentionAction(item: RaAttentionItem): { label: string, onClick?: () => void, to?: ReturnType<typeof raAttentionLink> } | null {
  switch (item.kind) {
    case 'escalated':
      return boardAllowed.value ? { label: 'Send reminder', onClick: () => remind(item) } : null
    case 'exception_ending': {
      const exception = data.value?.exceptions?.expiring_items.find((row) => row.id === item.exception_id)
      return exception ? { label: 'Extend', onClick: () => openException(exception) } : null
    }
    case 'overdue_renewal':
      return exceptionsAllowed.value
        ? { label: 'Grant exception', onClick: () => openException(null) }
        : { label: 'Open Renewals', to: raAttentionLink(kind.value, item) }
    case 'draft_closing':
      return { label: 'Open draft', to: raAttentionLink(kind.value, item) }
    case 'location_waiting':
      return can('sites.master') ? { label: 'Review', to: raAttentionLink(kind.value, item) } : null
    case 'config_waiting':
      return can('ra.config.view') ? { label: 'Open configuration', to: raAttentionLink(kind.value, item) } : null
    case 'scheduler':
    case 'emails_failed':
      return health.value?.outbox_link ? { label: 'Open email outbox', to: raAttentionLink(kind.value, item) } : null
  }
}

function attentionLink(item: RaAttentionItem) {
  if (item.kind === 'escalated' || item.kind === 'draft_closing') return raAttentionLink(kind.value, item)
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
          v-model="level"
          value-key="value"
          :items="levelItems"
          :search-input="false"
          class="w-48"
          aria-label="Highest residual level"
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
          v-if="ra.hasRegion"
          v-model="region"
          value-key="value"
          :items="items('All regions', regionData?.items)"
          class="w-48"
          aria-label="Region"
        />
        <USelectMenu
          v-model="directorate"
          value-key="value"
          :items="items('All directorates', orgData?.directorates)"
          class="w-52"
          aria-label="Directorate"
        />
        <USelectMenu
          v-model="subDirectorate"
          value-key="value"
          :items="items('All sub directorates', orgData?.sub_directorates)"
          class="w-52"
          aria-label="Sub Directorate"
        />
        <USelectMenu
          v-model="group"
          value-key="value"
          :items="items('All groups / areas', orgData?.groups)"
          class="w-52"
          aria-label="Group / Area"
        />
        <USelectMenu
          v-model="division"
          value-key="value"
          :items="items('All divisions', orgData?.divisions)"
          class="w-48"
          aria-label="Division"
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
              v-if="can('ra.config.view')"
              :to="{ path: RA_CONFIG_PATH, query: { ...configQuery, tab: 'windows' } }"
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
          Windows are off: every reason is open all year. Mark a reason Windows only in RA configuration to plan campaigns.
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
                {{ row.original.step_short || raStepShort(row.original.step, ra.signoffRoles) || row.original.step_title }}
              </ULink>
            </template>
            <template #waiting-cell="{ row }">
              <span class="tabular-nums">{{ row.original.waiting }}</span>
            </template>
            <template #oldest_working_days-cell="{ row }">
              <span class="tabular-nums">{{ row.original.oldest_working_days === null ? '—' : raWaiting(row.original.oldest_working_days) }}</span>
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
                    :to="raPath(ra.kind, 'approval', row.id)"
                    class="font-mono text-xs text-primary hover:underline"
                  >{{ row.ref_no || `#${row.id}` }}</NuxtLink>
                  <span class="text-muted">  ·  {{ row.location.name }}  ·  {{ board.stepLabel(row.step, row.step_short) }}  ·  {{ raWaiting(row.working_days_waiting) }}</span>
                </span>
                <span class="flex gap-1.5">
                  <UButton
                    size="xs"
                    color="neutral"
                    variant="outline"
                    label="Send reminder"
                    :disabled="!row.signer"
                    :aria-label="`Send a reminder for ${row.ref_no ?? row.location.name}`"
                    @click="board.nudge(row)"
                  />
                  <UButton
                    size="xs"
                    color="neutral"
                    variant="outline"
                    label="Reassign"
                    :disabled="row.can_act === false"
                    :aria-label="`Reassign the step of ${row.ref_no ?? row.location.name}`"
                    @click="board.changeSigner(row)"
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
                      :aria-label="`More actions for ${row.ref_no ?? row.location.name}`"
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
                  :to="{ query: { tab: 'exceptions', status: 'expiring' } }"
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
                  :to="{ query: { tab: 'exceptions', status: 'unused' } }"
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
                <span class="font-medium">{{ item.location_code || item.location_name }}</span>
                <span class="text-muted">  ·  {{ item.reason_label }}  ·  </span>
                <span class="font-medium text-warning">ends {{ formatDate(item.ends_on) }}</span>
                <span class="text-muted">  ·  {{ item.assessments?.length ? item.assessments.map((s) => s.ref_no ?? `#${s.id}`).join(', ') : 'no RA yet' }}</span>
              </span>
              <span class="flex gap-1.5">
                <UButton
                  size="xs"
                  color="neutral"
                  variant="outline"
                  label="Extend"
                  :aria-label="`Extend the exception for ${item.location_code || item.location_name}`"
                  @click="openException(item)"
                />
                <UButton
                  size="xs"
                  color="neutral"
                  variant="outline"
                  label="Revoke"
                  :aria-label="`Revoke the exception for ${item.location_code || item.location_name}`"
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
              :to="{ path: monitoringPath, query: { ...monitoringFilters, tab: 'renewals' } }"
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
            :to="{ path: monitoringPath, query: { ...monitoringFilters, tab: 'renewals', bucket: bucket.bucket } }"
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
              :label="`Whole ${ra.title}`"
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
            :description="`Requested by ${version.requested_by ?? 'someone'} on ${formatDate(version.requested_at)} (${raWaiting(version.working_days_waiting)}). A second person publishes it.`"
            :actions="[{ label: 'Review', to: { path: RA_CONFIG_PATH, query: configQuery }, color: 'neutral', variant: 'outline', size: 'xs' }]"
          />
          <p class="text-muted">
            {{ data.config.drafts_on_older_versions }} draft RA{{ data.config.drafts_on_older_versions === 1 ? '' : 's' }} on an older version.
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
              :label="`Whole ${ra.title}`"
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
          </div>
          <p class="text-muted">
            {{ SCHEDULER[health.state].text }} Emails go out {{ String(health.sending_hours.start).padStart(2, '0') }}:00–{{ String(health.sending_hours.end).padStart(2, '0') }}:00 WIB on weekdays.
          </p>
          <dl class="grid grid-cols-3 gap-4">
            <div>
              <dt class="text-xs text-muted">
                {{ ra.title }} emails sent, {{ health.emails.days }} days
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
          {{ raAttentionAge(row.original) }}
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

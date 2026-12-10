/** SCCA > BCM Control Center (PRD 10 Dec 2026): the Overview tab's data, read in one request
 * (`GET /api/scca/control-center/overview`). The BCM board and Window exceptions tabs use
 * their own APIs (`useSccaBoard`, `sccaWindowExceptionApi`).
 *
 * Every field is optional until the backend that sends it is in PROD (README > Compatibility
 * with the backend). */
import type { SccaBottleneckRow } from '~/composables/useSccaWorkflow'
import type { SccaWindowException } from '~/composables/useScca'

export type SccaControlTab = 'overview' | 'board' | 'exceptions'

/** The Overview filters: as in Monitoring, plus the reason. Kept in the URL. */
export interface SccaControlFilters {
  directorate?: string
  sub_directorate?: string
  division?: string
  department?: string
  /** Comma-separated category codes. */
  category?: string
  reason?: string
}

export const SCCA_CONTROL_FILTER_KEYS = ['directorate', 'sub_directorate', 'division', 'department', 'category', 'reason'] as const

export interface SccaControlWindow {
  id: number
  key: string
  name: string
  reasons: string[]
  starts_on: string
  ends_on: string
  grace_days: number
  grace_ends_on: string
  reminder_days: number[]
  due_by: string | null
  repeat_yearly?: boolean
  /** Only on an open window. */
  days_left?: number
}

export type SccaNoticeState = 'sent' | 'scheduled' | 'skipped' | 'none_due'

export interface SccaControlNotice {
  kind: 'open' | 'reminder'
  days_before: number
  planned_on: string
  state: SccaNoticeState
  emails: number
  first_sent_at: string | null
}

export interface SccaControlCampaign {
  reason: string
  label: string
  window: SccaControlWindow
  phase: 'open' | 'next'
  days_left: number | null
  cut_off: string
  in_scope: number
  not_started: number
  draft: number
  in_approval: number
  final: number
  started_percent: number | null
  notices: SccaControlNotice[]
  open_drafts: number
}

export interface SccaControlStep {
  step: string
  step_title: string
  waiting: number
  oldest_working_days: number | null
  escalated: number
}

export interface SccaControlBucket {
  bucket: 'overdue' | 'due_30' | 'due_90'
  label: string
  total: number
  with_draft: number
  no_draft: number
}

export type SccaAttentionKind
  = | 'escalated' | 'exception_ending' | 'draft_closing' | 'overdue_renewal'
    | 'config_waiting' | 'scheduler' | 'emails_failed'

export interface SccaAttentionItem {
  kind: SccaAttentionKind
  rank: number
  title: string
  detail: string
  age_days: number | null
  age_unit: 'working_days' | 'days_left' | 'days_overdue' | null
  assessment_id?: number
  exception_id?: number
  application_id?: number | null
  application_key?: string
  version_id?: number
  ends_on?: string
  can_act?: boolean
}

export type SccaSchedulerState = 'running' | 'late' | 'failing' | 'never'

export interface SccaControlOverview {
  generated_at: string
  today: string
  kpis: {
    drafts: number
    waiting_submission: number
    need_revision: number
    in_revision: number
    in_approval: number
    escalated: number
    overdue: number
    overdue_no_draft: number
    due_30: number
    due_90: number
    active: number
    /** Null without `scca.window.exception`. */
    active_exceptions: number | null
    expiring_exceptions: number | null
  }
  windows: {
    /** No reason is Windows only: every SCCA can be started all year. */
    off: boolean
    reasons: { code: string, label: string, open: SccaControlWindow | null, next: SccaControlWindow | null }[]
    campaign: SccaControlCampaign | null
  }
  /** Null without `scca.approval.manage`. */
  board: {
    total: number
    escalated: number
    steps: SccaControlStep[]
    longest: SccaBottleneckRow[]
  } | null
  /** Null without `scca.window.exception`. */
  exceptions: {
    active: number
    expiring: number
    unused: number
    granted_this_month: number
    expiring_items: SccaWindowException[]
  } | null
  renewals: { buckets: SccaControlBucket[] }
  /** Null without `scca.config.view`. */
  config: {
    active: { code: string, name: string, published_at: string | null, published_by: string | null, requested_by: string | null } | null
    waiting: { id: number, code: string, name: string, requested_by: string | null, requested_at: string | null, working_days_waiting: number }[]
    drafts_on_older_versions: number
  } | null
  health: {
    state: SccaSchedulerState
    last_run: {
      started_at: string
      finished_at: string | null
      skipped: string | null
      error: string | null
      result: Record<string, number> | null
    } | null
    last_completed_at: string | null
    sending_hours: { start: number, end: number }
    emails: { days: number, sent: number, retrying: number, failed: number }
    /** The user may open Administration > Audit log > Email outbox. */
    outbox_link: boolean
  }
  attention: { total: number, items: SccaAttentionItem[] }
}

/** The Overview tab: everything in one request, refetched when the filters change. */
export function useSccaControlOverview(filters: MaybeRefOrGetter<SccaControlFilters>) {
  return useFetch<SccaControlOverview>('/api/scca/control-center/overview', {
    key: 'scca-control-center-overview',
    query: computed(() => Object.fromEntries(
      Object.entries(toValue(filters)).filter(([, value]) => value !== undefined && value !== ''),
    )),
  })
}

/** Where a Needs attention row's action goes. */
export function sccaAttentionLink(item: SccaAttentionItem) {
  switch (item.kind) {
    case 'escalated':
      return { path: sccaPath('approval', item.assessment_id!), query: { tab: 'result' } }
    case 'draft_closing':
      return { path: sccaPath('monitoring', item.assessment_id!) }
    case 'exception_ending':
      return { path: '/scca/control-center', query: { tab: 'exceptions', status: 'expiring' } }
    case 'overdue_renewal':
      return { path: '/scca/monitoring', query: { tab: 'renewals', bucket: 'overdue' } }
    case 'config_waiting':
      return { path: '/admin/scca-config' }
    case 'emails_failed':
    case 'scheduler':
      return { path: '/admin/audit', query: { tab: 'emails' } }
  }
}

/** A Needs attention row's age in words: "11 working days", "Ends in 3 days", "34 days overdue". */
export function sccaAttentionAge(item: SccaAttentionItem): string {
  const days = item.age_days
  if (days === null || days === undefined) return '—'
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
  switch (item.age_unit) {
    case 'working_days':
      return plural(days, 'working day')
    case 'days_left':
      return days === 0 ? 'Ends today' : `Ends in ${plural(days, 'day')}`
    case 'days_overdue':
      return `${plural(days, 'day')} overdue`
    default:
      return '—'
  }
}

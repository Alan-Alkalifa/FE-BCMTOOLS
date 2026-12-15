/** BIA > BCM Control Center (MoM 14 Dec 2026), as SCCA's and RA's: the Overview tab's data,
 * read in one request (`GET /api/bianca/control-center/overview`). The BCM board and Window
 * exceptions tabs use their own APIs (`useBiancaBoard`, `biancaWindowExceptionApi`). */
import type { BiancaBoardRow } from '~/composables/useBiancaApproval'
import type { BiancaWindowException } from '~/composables/useBianca'

export const BIANCA_CONTROL_CENTER_PATH = '/bianca/control-center'

export type BiancaControlTab = 'overview' | 'board' | 'exceptions'

/** The Overview filters: as in BIA Monitoring, plus the reason. Kept in the URL. */
export interface BiancaControlFilters {
  directorate?: string
  sub_directorate?: string
  org_group?: string
  /** Business Critical, Important or Others. */
  category?: string
  /** new_group or annual_review. */
  reason?: string
}

export const BIANCA_CONTROL_FILTER_KEYS = ['directorate', 'sub_directorate', 'org_group', 'category', 'reason'] as const

export interface BiancaControlWindow {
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

export type BiancaNoticeState = 'sent' | 'scheduled' | 'skipped' | 'none_due'

export interface BiancaControlNotice {
  kind: 'open' | 'reminder'
  days_before: number
  planned_on: string
  state: BiancaNoticeState
  emails: number
  first_sent_at: string | null
}

export interface BiancaControlCampaign {
  reason: string
  label: string
  window: BiancaControlWindow
  phase: 'open' | 'next'
  days_left: number | null
  cut_off: string
  in_scope: number
  not_started: number
  draft: number
  in_approval: number
  final: number
  started_percent: number | null
  notices: BiancaControlNotice[]
  open_drafts: number
}

export interface BiancaControlStep {
  step: string
  step_title: string
  waiting: number
  oldest_working_days: number | null
  escalated: number
}

export interface BiancaControlBucket {
  bucket: 'overdue' | 'due_30' | 'due_60' | 'due_90'
  label: string
  total: number
  with_draft: number
  no_draft: number
}

export type BiancaExceptionState = 'active' | 'expiring' | 'used' | 'unused' | 'revoked'

export interface BiancaControlException extends BiancaWindowException {
  reason_label: string
  state: BiancaExceptionState
  days_left: number
  bias: { id: number, ref_no: string | null }[]
}

export type BiancaAttentionKind
  = | 'escalated' | 'exception_ending' | 'draft_closing' | 'overdue_renewal'
    | 'config_waiting' | 'scheduler' | 'emails_failed'

export interface BiancaAttentionItem {
  kind: BiancaAttentionKind
  rank: number
  title: string
  detail: string
  age_days: number | null
  age_unit: 'working_days' | 'days_left' | 'days_overdue' | null
  assessment_id?: number
  exception_id?: number
  version_id?: number
  ends_on?: string
  org_group?: string
  directorate?: string
  sub_directorate?: string
  can_act?: boolean
}

export type BiancaSchedulerState = 'running' | 'late' | 'failing' | 'never'

export interface BiancaControlOverview {
  generated_at: string
  today: string
  kpis: {
    groups: number
    not_started: number
    drafts: number
    need_revision: number
    in_revision: number
    in_approval: number
    escalated: number
    final: number
    overdue: number
    overdue_no_draft: number
    due_30: number
    due_90: number
    /** Null without `bianca.window.exception`. */
    active_exceptions: number | null
    expiring_exceptions: number | null
  }
  windows: {
    /** No reason is Windows only: every BIA can be started all year. */
    off: boolean
    reasons: { code: string, label: string, open: BiancaControlWindow | null, next: BiancaControlWindow | null }[]
    campaign: BiancaControlCampaign | null
  }
  /** Null without `bianca.approval.manage`. */
  board: {
    total: number
    escalated: number
    steps: BiancaControlStep[]
    longest: BiancaBoardRow[]
  } | null
  /** Null without `bianca.window.exception`. */
  exceptions: {
    active: number
    expiring: number
    unused: number
    granted_this_month: number
    expiring_items: BiancaControlException[]
  } | null
  renewals: { buckets: BiancaControlBucket[] }
  /** Null without `bianca.config.view`. */
  config: {
    active: { code: string, name: string, published_at: string | null, published_by: string | null, requested_by: string | null } | null
    waiting: { id: number, code: string, name: string, requested_by: string | null, requested_at: string | null, working_days_waiting: number }[]
    drafts_on_older_versions: number
  } | null
  health: {
    state: BiancaSchedulerState
    reminders_enabled: boolean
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
  attention: { total: number, items: BiancaAttentionItem[] }
}

/** The Overview tab: everything in one request, refetched when the filters change. */
export function useBiancaControlOverview(filters: MaybeRefOrGetter<BiancaControlFilters>) {
  return useFetch<BiancaControlOverview>('/api/bianca/control-center/overview', {
    key: 'bianca-control-center-overview',
    query: computed(() => Object.fromEntries(
      Object.entries(toValue(filters)).filter(([, value]) => value !== undefined && value !== ''),
    )),
  })
}

/** Where a Needs attention row's action goes. */
export function biancaAttentionLink(item: BiancaAttentionItem) {
  switch (item.kind) {
    case 'escalated':
      return { path: biancaApprovalPath(item.assessment_id!) }
    case 'draft_closing':
      return { path: `/bianca/monitoring/${item.assessment_id}` }
    case 'exception_ending':
      return { path: BIANCA_CONTROL_CENTER_PATH, query: { tab: 'exceptions' } }
    case 'overdue_renewal':
      return {
        path: '/bianca/monitoring',
        query: { tab: 'renewals', bucket: 'overdue', org_group: item.org_group, directorate: item.directorate, sub_directorate: item.sub_directorate || undefined },
      }
    case 'config_waiting':
      return { path: '/admin/bianca-config' }
    case 'emails_failed':
    case 'scheduler':
      return { path: '/admin/audit', query: { tab: 'emails' } }
  }
}

/** A Needs attention row's age in words: "11 working days", "Ends in 3 days", "34 days overdue". */
export function biancaAttentionAge(item: BiancaAttentionItem): string {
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

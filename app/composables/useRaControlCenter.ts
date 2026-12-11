/** RA HO and RA Branch > BCM Control Center, as SCCA's (useSccaControlCenter.ts): the Overview
 * tab's data, read in one request (`GET /api/ra/control-center/overview?kind=`). The BCM board
 * and Window exceptions tabs use their own APIs (`useRaBoard`, `raWindowExceptionApi`).
 *
 * Every field is optional until the backend that sends it is in PROD (README > Compatibility
 * with the backend). */
import type { RaSignoffWaiting } from '~/composables/useRa'
import type { RaWindowException } from '~/composables/useRaWindows'
import type {
  SccaControlBucket,
  SccaControlCampaign,
  SccaControlWindow,
  SccaSchedulerState,
} from '~/composables/useSccaControlCenter'

export type RaControlTab = 'overview' | 'board' | 'exceptions'

/** The Overview filters: as RA Monitoring's (org fields, region, highest residual, reason). Kept
 *  in the URL. */
export interface RaControlFilters {
  directorate?: string
  sub_directorate?: string
  org_group?: string
  division?: string
  region?: string
  level?: string
  reason?: string
}

export const RA_CONTROL_FILTER_KEYS = ['directorate', 'sub_directorate', 'org_group', 'division', 'region', 'level', 'reason'] as const

export interface RaControlStep {
  step: string
  step_title: string
  step_short?: string
  waiting: number
  oldest_working_days: number | null
  escalated: number
}

export type RaAttentionKind
  = | 'escalated' | 'exception_ending' | 'draft_closing' | 'overdue_renewal'
    | 'location_waiting' | 'config_waiting' | 'scheduler' | 'emails_failed'

export interface RaAttentionItem {
  kind: RaAttentionKind
  rank: number
  title: string
  detail: string
  age_days: number | null
  age_unit: 'working_days' | 'days_left' | 'days_overdue' | null
  assessment_id?: number
  exception_id?: number
  location_id?: number
  version_id?: number
  ends_on?: string
}

export interface RaControlOverview {
  kind: RaKind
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
    final: number
    /** Null without the module's window exception permission. */
    active_exceptions: number | null
    expiring_exceptions: number | null
  }
  windows: {
    /** No reason is Windows only: every RA can be started all year. */
    off: boolean
    reasons: { code: string, label: string, open: SccaControlWindow | null, next: SccaControlWindow | null }[]
    campaign: SccaControlCampaign | null
  }
  /** Null without `ra.manage` / `ra_branch.manage`. */
  board: {
    total: number
    escalated: number
    steps: RaControlStep[]
    longest: RaSignoffWaiting[]
  } | null
  /** Null without the module's window exception permission. */
  exceptions: {
    active: number
    expiring: number
    unused: number
    granted_this_month: number
    expiring_items: RaWindowException[]
  } | null
  renewals: { buckets: SccaControlBucket[] }
  /** Null without `ra.config.view`. */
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
  attention: { total: number, items: RaAttentionItem[] }
}

/** The Overview tab of one module: everything in one request, refetched when the filters
 *  change. */
export function useRaControlOverview(kind: MaybeRefOrGetter<RaKind>, filters: MaybeRefOrGetter<RaControlFilters>) {
  return useFetch<RaControlOverview>('/api/ra/control-center/overview', {
    key: computed(() => `ra-control-center-overview-${toValue(kind)}`),
    query: computed(() => ({
      kind: toValue(kind),
      ...Object.fromEntries(Object.entries(toValue(filters)).filter(([, value]) => value !== undefined && value !== '')),
    })),
  })
}

/** Where a Needs attention row's action goes. */
export function raAttentionLink(kind: RaKind, item: RaAttentionItem) {
  const base = RA_MODULES[kind].base
  switch (item.kind) {
    case 'escalated':
      return { path: raPath(kind, 'approval', item.assessment_id!) }
    case 'draft_closing':
      return { path: raPath(kind, 'monitoring', item.assessment_id!) }
    case 'exception_ending':
      return { path: raControlCenterPath(kind), query: { tab: 'exceptions', status: 'expiring' } }
    case 'overdue_renewal':
      return { path: `${base}/monitoring`, query: { tab: 'renewals', bucket: 'overdue' } }
    case 'location_waiting':
      return { path: `${MASTER_BUILDINGS_PATH}/${item.location_id}` }
    case 'config_waiting':
      return { path: RA_CONFIG_PATH, query: kind === 'branch' ? { kind } : {} }
    case 'emails_failed':
    case 'scheduler':
      return { path: '/admin/audit', query: { tab: 'emails' } }
  }
}

/** A Needs attention row's age in words: "11 working days", "Ends in 3 days", "34 days overdue". */
export function raAttentionAge(item: RaAttentionItem): string {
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

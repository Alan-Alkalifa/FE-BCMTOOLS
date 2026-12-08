import type { BcpCommentRow, BcpPlan, BcpSignoff } from '~/composables/useBcp'
import type { BiaWaitLevel } from '~/utils/bia'
import type { BcpStatus } from '~/utils/bcp-sections'

export type BcpBoardState = BiaWaitLevel | 'unassigned'

export interface BcpApprovalThresholds {
  reminder_days: number
  escalation_days: number
}

export interface BcpStepOption {
  code: string
  title: string
  group: string
}

export interface BcpWaitingItem {
  id: number
  ref_no: string
  name: string
  org_group: string | null
  sub_directorate: string | null
  directorate: string | null
  critical?: number
  config_code?: string
  latest_config_code?: string | null
  config_outdated?: boolean
  review_period_months?: number
  template_label?: string | null
  bia_id?: number | null
  bia_ref_no?: string | null
  needs_sync?: boolean
  sync_reasons?: string[]
  no_longer_required?: boolean
  step_bcm_role?: string | null
  step_min_level?: string | null
  step_code: string | null
  step_title: string | null
  signer?: string | null
  my_step_code?: string | null
  my_step_title?: string | null
  submitted_by?: string | null
  submitted_at?: string | null
  waiting_since: string
  working_days_waiting: number
  level?: BiaWaitLevel
  wait_level?: BiaWaitLevel
  reminders_sent?: number
  last_reminded_at?: string | null
  escalated_at?: string | null
  comment_count?: number
}

export type BcpHistoryAction
  = | 'submitted'
    | 'approved'
    | 'rejected'
    | 'approved_on_behalf'
    | 'reassigned'
    | 'comment_added'

export interface BcpApprovalHistoryRow {
  id: number
  plan_id: number
  ref_no: string
  name: string
  org_group: string | null
  directorate: string | null
  action: BcpHistoryAction | string
  step_code?: string | null
  step_title: string | null
  tab_label?: string | null
  note: string | null
  at: string | null
  status_now: BcpStatus
  pending_step: string | null
}

export interface BcpBoardRow {
  id: number
  ref_no: string
  name: string
  org_group: string | null
  sub_directorate: string | null
  directorate: string | null
  critical: number
  config_code: string
  latest_config_code?: string | null
  config_outdated?: boolean
  review_period_months?: number
  template_label?: string | null
  bia_id?: number | null
  bia_ref_no?: string | null
  needs_sync?: boolean
  sync_reasons?: string[]
  no_longer_required?: boolean
  step_bcm_role?: string | null
  step_min_level?: string | null
  step_code: string | null
  step_group: string | null
  step_title: string | null
  approver: string | null
  approver_id: number | null
  submitted_by: string | null
  submitted_at: string | null
  waiting_since: string
  working_days_waiting: number
  working_days_in_signoff?: number
  level?: BiaWaitLevel
  wait_level?: BiaWaitLevel
  reminders_sent?: number
  last_reminded_at?: string | null
  escalated_at?: string | null
  comment_count?: number
  can_act: boolean
  can_nudge?: boolean
  steps?: BcpSignoff[]
}

export function bcpWaiting(days: number): string {
  if (days <= 0) return 'Today'
  return days === 1 ? '1 working day' : `${days} working days`
}

export function bcpEvidenceUrl(planId: number, signoffId: number): string {
  return `/api/bcp/plans/${planId}/signoffs/${signoffId}/evidence`
}

export function bcpApprovalSummaryPdfUrl(planId: number): string {
  return `/api/bcp/plans/${planId}/approval-summary.pdf`
}

export function useBcpInbox(
  params: MaybeRefOrGetter<{ sort?: string, dir?: 'asc' | 'desc', page: number, per_page: number }>,
) {
  return useFetch<{ items: BcpWaitingItem[], total: number, page: number, per_page: number, thresholds?: BcpApprovalThresholds }>(
    '/api/bcp/approvals/inbox',
    { key: 'bcp-approvals-inbox', query: computed(() => toValue(params)) },
  )
}

export function useBcpUpcoming(
  params: MaybeRefOrGetter<{ sort?: string, dir?: 'asc' | 'desc', page: number, per_page: number }>,
) {
  return useFetch<{ items: BcpWaitingItem[], total: number, page: number, per_page: number, thresholds?: BcpApprovalThresholds }>(
    '/api/bcp/approvals/upcoming',
    { key: 'bcp-approvals-upcoming', query: computed(() => toValue(params)) },
  )
}

export function useBcpApprovalHistory(
  params: MaybeRefOrGetter<{ action?: string, step?: string, q?: string, from?: string, to?: string, page: number, per_page: number }>,
) {
  return useFetch<{ items: BcpApprovalHistoryRow[], total: number, page: number, per_page: number, steps?: BcpStepOption[] }>(
    '/api/bcp/approvals/history',
    { key: 'bcp-approvals-history', query: computed(() => toValue(params)) },
  )
}

export function useBcpApprovalBoard(
  params: MaybeRefOrGetter<{
    step_group?: string
    step?: string
    directorate?: string
    approver_id?: number | null
    level?: string
    state?: string
    from?: string
    to?: string
    q?: string
    sort?: string
    dir?: 'asc' | 'desc'
    page: number
    per_page: number
  }>,
) {
  return useFetch<{ items: BcpBoardRow[], total: number, page: number, per_page: number, directorates?: string[], steps?: BcpStepOption[], thresholds?: BcpApprovalThresholds }>(
    '/api/bcp/approvals/board',
    { key: 'bcp-approvals-board', query: computed(() => toValue(params)) },
  )
}

export function bcpApprovalExportUrl(
  view: 'inbox' | 'history' | 'board',
  params: Record<string, string | number | null | undefined> = {},
) {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') query.set(key, String(value))
  }
  const qs = query.toString()
  return qs ? `/api/bcp/approvals/${view}.xlsx?${qs}` : `/api/bcp/approvals/${view}.xlsx`
}

export function bcpBoardExportUrl(params: {
  step_group?: string
  step?: string
  directorate?: string
  approver_id?: number | null
  level?: string
  state?: string
  from?: string
  to?: string
  q?: string
  sort?: string
  dir?: 'asc' | 'desc'
}) {
  return bcpApprovalExportUrl('board', params)
}

export interface BcpNudgeResult {
  reminded: boolean
  sent: boolean
  signer: string | null
  reminders_sent: number
  reason: string | null
  plan: BcpPlan
}

export interface BcpBulkNudgeResult {
  sent: Array<{ id: number, ref_no: string | null, signer?: string | null, reminders_sent?: number }>
  skipped: Array<{ id: number, ref_no: string | null, reason: string }>
  failed: Array<{ id: number, ref_no: string | null, signer?: string | null, reminders_sent?: number }>
}

export function refreshBcpApprovalCaches(skipPlanId?: number) {
  const nuxtApp = useNuxtApp()
  const skipKey = skipPlanId !== undefined ? `bcp-plan-${skipPlanId}` : ''
  const planKeys = Object.keys(nuxtApp.payload.data).filter(
    (key) => key.startsWith('bcp-plan-') && key !== skipKey,
  )
  refreshNuxtData([
    'bcp-approvals-board',
    'bcp-approvals-inbox',
    'bcp-approvals-upcoming',
    'bcp-approvals-history',
    ...planKeys,
  ])
}

export type BcpBoardActionResult = BcpPlan & { email_sent?: boolean }

export const bcpApprovalApi = {
  approve(id: number, note: string | null) {
    return $fetch<BcpBoardActionResult>(`/api/bcp/plans/${id}/approve`, {
      method: 'POST',
      body: { note },
    })
  },
  reject(id: number, note: string) {
    return $fetch<BcpBoardActionResult>(`/api/bcp/plans/${id}/reject`, {
      method: 'POST',
      body: { note },
    })
  },
  reassign(id: number, user_id: number, reason: string, step_code?: string) {
    return $fetch<BcpBoardActionResult>(`/api/bcp/plans/${id}/reassign`, {
      method: 'POST',
      body: { user_id, reason, ...(step_code ? { step_code } : {}) },
    })
  },
  approveOnBehalf(id: number, reason: string, file: File) {
    const body = new FormData()
    body.set('reason', reason)
    body.set('file', file)
    return $fetch<BcpBoardActionResult>(`/api/bcp/plans/${id}/approve-on-behalf`, {
      method: 'POST',
      body,
    })
  },
  nudge(id: number) {
    return $fetch<BcpNudgeResult>(`/api/bcp/plans/${id}/nudge`, {
      method: 'POST',
    })
  },
  nudgeMany(planIds: number[]) {
    return $fetch<BcpBulkNudgeResult>('/api/bcp/approvals/nudge', {
      method: 'POST',
      body: { plan_ids: planIds },
    })
  },
  addComment(id: number, tab: string, body: string) {
    return $fetch<{ comment: BcpCommentRow, items: BcpCommentRow[] }>(`/api/bcp/plans/${id}/comments`, {
      method: 'POST',
      body: { tab, body },
    })
  },
}

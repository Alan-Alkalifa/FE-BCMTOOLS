import type { BcpPlan, BcpSignoff } from '~/composables/useBcp'
import type { BiaWaitLevel } from '~/utils/bia'
import type { BcpStatus } from '~/utils/bcp-sections'

export type BcpBoardState = BiaWaitLevel | 'unassigned'

export interface BcpWaitingItem {
  id: number
  ref_no: string
  name: string
  org_group: string | null
  sub_directorate: string | null
  directorate: string | null
  critical?: number
  step_code: string | null
  step_title: string | null
  signer?: string | null
  my_step_code?: string | null
  my_step_title?: string | null
  submitted_by?: string | null
  submitted_at?: string | null
  waiting_since: string
  working_days_waiting: number
  wait_level?: BiaWaitLevel
  reminders_sent?: number
  last_reminded_at?: string | null
}

export type BcpHistoryAction = 'submitted' | 'approved' | 'rejected' | 'approved_on_behalf'

export interface BcpApprovalHistoryRow {
  id: number
  plan_id: number
  ref_no: string
  name: string
  org_group: string | null
  directorate: string | null
  action: BcpHistoryAction | string
  step_title: string | null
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
  wait_level?: BiaWaitLevel
  reminders_sent?: number
  last_reminded_at?: string | null
  can_act: boolean
  steps?: BcpSignoff[]
}

export function bcpWaiting(days: number): string {
  if (days <= 0) return 'Today'
  return days === 1 ? '1 working day' : `${days} working days`
}

export function bcpEvidenceUrl(planId: number, signoffId: number): string {
  return `/api/bcp/plans/${planId}/signoffs/${signoffId}/evidence`
}

export function useBcpInbox(params: MaybeRefOrGetter<{ page: number, per_page: number }>) {
  return useFetch<{ items: BcpWaitingItem[], total: number, page: number, per_page: number }>(
    '/api/bcp/approvals/inbox',
    { key: 'bcp-approvals-inbox', query: computed(() => toValue(params)) },
  )
}

export function useBcpUpcoming(params: MaybeRefOrGetter<{ page: number, per_page: number }>) {
  return useFetch<{ items: BcpWaitingItem[], total: number, page: number, per_page: number }>(
    '/api/bcp/approvals/upcoming',
    { key: 'bcp-approvals-upcoming', query: computed(() => toValue(params)) },
  )
}

export function useBcpApprovalHistory(
  params: MaybeRefOrGetter<{ action?: string, q?: string, page: number, per_page: number }>,
) {
  return useFetch<{ items: BcpApprovalHistoryRow[], total: number, page: number, per_page: number }>(
    '/api/bcp/approvals/history',
    { key: 'bcp-approvals-history', query: computed(() => toValue(params)) },
  )
}

export function useBcpApprovalBoard(
  params: MaybeRefOrGetter<{
    step_group?: string
    directorate?: string
    approver_id?: number | null
    state?: string
    q?: string
    page: number
    per_page: number
  }>,
) {
  return useFetch<{ items: BcpBoardRow[], total: number, page: number, per_page: number }>(
    '/api/bcp/approvals/board',
    { key: 'bcp-approvals-board', query: computed(() => toValue(params)) },
  )
}

export function bcpBoardExportUrl(params: {
  step_group?: string
  directorate?: string
  approver_id?: number | null
  state?: string
  q?: string
}) {
  const query = new URLSearchParams()
  if (params.step_group) query.set('step_group', params.step_group)
  if (params.directorate) query.set('directorate', params.directorate)
  if (params.approver_id) query.set('approver_id', String(params.approver_id))
  if (params.state) query.set('state', params.state)
  if (params.q) query.set('q', params.q)
  const qs = query.toString()
  return qs ? `/api/bcp/approvals/board/export.xlsx?${qs}` : '/api/bcp/approvals/board/export.xlsx'
}

export interface BcpNudgeResult {
  reminded: boolean
  sent: boolean
  signer: string | null
  reminders_sent: number
  reason: string | null
  plan: BcpPlan
}

export function refreshBcpApprovalCaches() {
  refreshNuxtData(['bcp-approvals-board', 'bcp-approvals-inbox', 'bcp-approvals-upcoming', 'bcp-approvals-history'])
  clearNuxtData((key) => key.startsWith('bcp-plan-'))
}

export const bcpApprovalApi = {
  approve(id: number, note: string | null) {
    return $fetch<BcpPlan>(`/api/bcp/plans/${id}/approve`, {
      method: 'POST',
      body: { note },
    })
  },
  reject(id: number, note: string) {
    return $fetch<BcpPlan>(`/api/bcp/plans/${id}/reject`, {
      method: 'POST',
      body: { note },
    })
  },
  reassign(id: number, user_id: number, reason: string, step_code?: string) {
    return $fetch<BcpPlan>(`/api/bcp/plans/${id}/reassign`, {
      method: 'POST',
      body: { user_id, reason, ...(step_code ? { step_code } : {}) },
    })
  },
  approveOnBehalf(id: number, reason: string, file: File) {
    const body = new FormData()
    body.set('reason', reason)
    body.set('file', file)
    return $fetch<BcpPlan>(`/api/bcp/plans/${id}/approve-on-behalf`, {
      method: 'POST',
      body,
    })
  },
  nudge(id: number) {
    return $fetch<BcpNudgeResult>(`/api/bcp/plans/${id}/nudge`, {
      method: 'POST',
    })
  },
}

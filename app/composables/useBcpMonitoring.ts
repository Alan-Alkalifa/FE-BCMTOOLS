/** BCP › Monitoring: the BCPs of every Group in BIA Monitoring's four status groups. */
import type { BcpStatus, BcpStatusDetail } from '~/utils/bcp-sections'

export type BcpMonitoringState
  = | BcpStatusDetail
    | 'draft_group'
    | 'in_signoff'
    | 'in_renewal'
    | 'final_group'
    | 'not_started'
    | 'needs_sync'

export type BcpRenewalBucket = 'overdue' | 'due_30' | 'due_60' | 'due_90'

export interface BcpMonitoringFilters {
  q?: string
  state?: BcpMonitoringState
  directorate?: string
  sub_directorate?: string
  org_group?: string
  from?: string
  to?: string
  sync?: 'needed'
}

export interface BcpMonitorRow {
  /** not_started: a Group whose latest final BIA needs a BCP nobody made yet (id is null). */
  kind: 'plan' | 'not_started'
  id: number | null
  ref_no: string | null
  name: string | null
  status: BcpStatus | null
  status_group: BiaStatusGroup
  status_group_label: string
  status_detail: BcpStatusDetail
  status_detail_label: string
  directorate: string | null
  sub_directorate: string | null
  org_group: string | null
  /** Group ID: the Group's code in Master data > Organization. */
  group_code: string | null
  bia_id: number | null
  bia_ref_no: string | null
  doc_version: number | null
  critical: number
  coordinator: string | null
  alternate: string | null
  submitted_by: string | null
  submitted_at: string | null
  finalised_at: string | null
  renewal_date: string | null
  days_left: number | null
  bucket: BcpRenewalBucket | 'later' | null
  step_code: string | null
  step_title: string | null
  signer: { name: string | null, position: string | null } | null
  waiting_since: string | null
  working_days_waiting: number | null
  working_days_in_signoff: number | null
  level: BiaWaitLevel | null
  /** Reminders sent for the current sign-off step, and the last one. */
  reminders_sent: number
  last_reminded_at: string | null
  /** Renewal reminders sent for this final BCP, and the last one. */
  renewal_notices: number
  last_renewal_notice_at: string | null
  needs_sync: boolean
  /** A final BCP whose Group has a newer final BIA: the BCP follows its BIA and needs an update. */
  bia_renewed: boolean
  latest_bia_id: number | null
  latest_bia_ref_no: string | null
  no_longer_required: boolean
  date: string | null
  updated_at: string | null
}

export interface BcpMonitorPage<T> { items: T[], total: number, page: number, per_page: number }

export interface BcpOverviewResponse {
  cards: Record<BcpStatusDetail | 'not_started' | 'in_signoff' | 'in_renewal' | 'needs_sync' | 'no_longer_required' | 'total', number>
  by_status_group: { group: BiaStatusGroup, label: string, count: number }[]
  by_directorate: { directorate: string, count: number }[]
  finalised_per_month: { month: string, plans: number }[]
  available_years: number[]
  as_of: string
}

type Paged = BcpMonitoringFilters & { page: number, per_page: number, sort?: string, dir?: 'asc' | 'desc' }

function fetchWith<T>(path: string, query: MaybeRefOrGetter<object>) {
  return useFetch<T>(`/api/bcp/monitoring/${path}`, { query: computed(() => toValue(query)) })
}

export function useBcpMonitoringOrgValues(filters: MaybeRefOrGetter<BcpMonitoringFilters>) {
  return fetchWith<{ directorates: string[], sub_directorates: string[], groups: string[] }>('org-values', filters)
}

export function useBcpOverview(filters: MaybeRefOrGetter<BcpMonitoringFilters>) {
  return fetchWith<BcpOverviewResponse>('overview', filters)
}

export function useBcpRenewals(query: MaybeRefOrGetter<Paged & { bucket?: BcpRenewalBucket }>) {
  return fetchWith<BcpMonitorPage<BcpMonitorRow> & { counts: Record<BcpRenewalBucket, number> }>('renewals', query)
}

export function useBcpRegister(query: MaybeRefOrGetter<Paged>) {
  return fetchWith<BcpMonitorPage<BcpMonitorRow>>('register', query)
}

export function useBcpBottlenecks(query: MaybeRefOrGetter<Paged>) {
  return fetchWith<BcpMonitorPage<BcpMonitorRow>>('bottlenecks', query)
}

export function useBcpStepAverages(filters: MaybeRefOrGetter<BcpMonitoringFilters>) {
  return fetchWith<{ items: { step: string, step_title: string, approvals: number, average_working_days: number | null }[] }>(
    'bottlenecks/step-averages',
    filters,
  )
}

export interface BcpRemindResult {
  reminded: { id: number, ref_no: string, group: string, signer?: string, reminders_sent?: number, sent: boolean }[]
  skipped: { id: number, ref_no: string | null, group: string | null, reason: string }[]
}

/** Send reminders from Monitoring: approval (the signer waiting) or renewals (coordinator and alternate). */
export function bcpRemind(kind: 'bottlenecks' | 'renewals', ids: number[]) {
  return $fetch<BcpRemindResult>(`/api/bcp/monitoring/${kind}/remind`, { method: 'POST', body: { ids } })
}

/** Export to Excel of one tab, with the page's filters. */
export function bcpMonitoringExportUrl(
  filters: BcpMonitoringFilters & { bucket?: string },
  view: 'register' | 'renewals' | 'bottlenecks',
) {
  const query = new URLSearchParams({ view })
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== null && value !== '') query.set(key, String(value))
  }
  return `/api/bcp/monitoring/export.xlsx?${query.toString()}`
}

import type { BiancaOrgStructureVersion } from '~/composables/useBianca'
import type { OrganizationChange } from '~/utils/bianca-organization'
import type { AuditEvent, Page } from '~/composables/useAdmin'
import type {
  BiaCategory,
  BiaGroupStatusKey,
  BiaReason,
  BiaRevisionState,
  BiaStatus,
  BiaStatusDetailKey,
  BiaStatusGroup,
  BiaStatusKey,
  BiaWaitLevel,
} from '~/utils/bia'

export type BiaRenewalBucket = 'overdue' | 'due_30' | 'due_60' | 'due_90' | 'later'

export interface BiaAssessmentRef {
  id: number
  ref_no: string | null
  period_year: number
  assessment_date: string | null
  reason: BiaReason
  status: BiaStatus
  raw_status?: string
  invalid_reason?: string | null
  cancel_reason?: string | null
  can_cancel?: boolean
  shared_link?: BiaSharedLinkItem | null
  covered_groups?: BiaSharedCoveredGroup[]
  needs_update?: boolean
  needs_update_reason?: string | null
  needs_update_at?: string | null
  update_draft?: { id: number, ref_no: string, status: string } | null
  is_returned?: boolean
  revision_state?: BiaRevisionState | null
  status_group?: BiaStatusGroup
  status_group_label?: string
  status_detail?: BiaStatusDetailKey
  status_detail_label?: string
  current_signoff_role: string | null
  current_step_title: string | null
  highest_category: BiaCategory | null
  shortest_mtd: string | null
  function_count: number
  approved_at: string | null
}

export interface BiaGroupUser {
  id: number
  name: string
  job_title: string | null
  email: string | null
  org_level?: string | null
  directorate?: string | null
  sub_directorate?: string | null
  org_group?: string | null
  roles: string[]
}

export interface BiaGroupInfo {
  id: number
  code: string
  name: string
  directorate: string
  sub_directorate: string
  main_building: string
  alt_building: string
}

export interface BiaMonitorAssessmentRow extends BiaAssessmentRef {
  group: BiaGroupInfo
  renewal_date: string | null
  days_left: number | null
  bucket: BiaRenewalBucket | null
  assessor: string | null
  alt_coordinator: string | null
}

export interface BiaSharedCoveredBy {
  link_id: number
  source_assessment_id: number
  target_assessment_id: number
  target_ref_no: string | null
  target_org_group: string | null
  target_directorate: string | null
  approved_at: string | null
}

export interface BiaSharedCoveredGroup {
  link_id: number
  source_assessment_id: number
  source_ref_no: string | null
  org_group: string | null
  sub_directorate: string | null
  directorate: string | null
  approved_at: string | null
}

export type BiaSharedLinkStatus = 'pending_decision' | 'pending_approval' | 'active' | 'rejected' | 'closed_only' | 'unlinked'

export interface BiaSharedAssessmentMini {
  id: number
  ref_no: string | null
  status: string
  directorate: string | null
  sub_directorate: string | null
  org_group: string | null
  reason?: string | null
  finalised_at?: string | null
  cancel_reason?: string | null
}

export interface BiaSharedSignoffStep {
  id: number
  seq: number
  side: 'origin' | 'target' | 'shared'
  role: string
  title: string
  user_id: number | null
  name: string | null
  designation: string | null
  status: 'pending' | 'approved' | 'rejected' | 'closed'
  current: boolean
  decided_at: string | null
  decision_note: string | null
  pending_since: string | null
}

export interface BiaSharedLinkItem {
  id: number
  status: BiaSharedLinkStatus
  status_label: string
  source_assessment_id: number
  source_prior_status: string | null
  source_directorate: string | null
  source_sub_directorate: string | null
  source_org_group: string | null
  source: BiaSharedAssessmentMini | null
  target_assessment_id: number | null
  target: BiaSharedAssessmentMini | null
  cancel_reason: string | null
  cancelled_by: string | null
  cancelled_at: string | null
  share_note: string | null
  decision_note: string | null
  submitted_by: string | null
  submitted_at: string | null
  approved_at: string | null
  pending_step_seq: number | null
  current_step: {
    seq: number
    side: 'origin' | 'target' | 'shared'
    role: string
    title: string
    user_id: number | null
    name: string | null
  } | null
  signoffs: BiaSharedSignoffStep[]
  can_decide?: boolean
  can_act_on_behalf?: boolean
}

export interface BiaSharedTargetCandidate {
  id: number
  ref_no: string | null
  directorate: string | null
  sub_directorate: string | null
  org_group: string | null
  finalised_at: string | null
  function_count: number
}

export interface BiaSharedPreviewStep {
  key: string
  side: 'origin' | 'target' | 'shared'
  role: string
  title: string
  bcm_role: string | null
  signer_mode: string | null
  user_id: number | null
  source: string
  needs_picker: boolean
  name: string | null
  designation: string | null
}

export interface BiaSharedPreviewResponse {
  require_approval: boolean
  origin_steps: string[]
  target_steps: string[]
  steps: BiaSharedPreviewStep[]
}

export interface BiaSharedQueueResponse {
  items: BiaSharedLinkItem[]
  counts: {
    total: number
    pending_decision: number
    pending_approval: number
    active: number
    rejected: number
    closed_only: number
    unlinked: number
  }
}

export interface BiaMonitorGroupRow {
  group: BiaGroupInfo
  group_status?: string
  group_status_label?: string
  approved: BiaAssessmentRef | null
  open: BiaAssessmentRef | null
  assessment_count: number
  renewal_date: string | null
  days_left: number | null
  bucket: BiaRenewalBucket | null
  assessor: string | null
  alt_coordinator: string | null
  group_users?: BiaGroupUser[]
  directorate_users?: BiaGroupUser[]
  covered_by?: BiaSharedCoveredBy | null
  covered_groups?: BiaSharedCoveredGroup[]
  can_generate: boolean
  renewal_problem?: string | null
  stuck_approval?: boolean
  history: BiaAssessmentRef[]
}

export type BiaAlertKey = 'overdue' | 'returned' | 'stuck' | 'due_soon' | 'not_started'
export type BiaSeverity = 'error' | 'warning' | 'ok'
export type BiaDirectorateSort = 'urgent' | 'name' | 'groups'

export interface BiaAlertItem {
  key: BiaAlertKey
  count: number
  severity: 'error' | 'warning' | 'neutral'
  groups: string[]
}

export interface BiaRollupCoverage {
  valid_final: number
  total_final: number
  total: number
  pct: number
  approved: number
  due_soon: number
  overdue: number
  no_final: number
}

export interface BiaRollupSummary {
  group_count: number
  group_ids: number[]
  coverage: BiaRollupCoverage
  status_counts: Record<BiaGroupStatusKey, number>
  open_counts: {
    total: number
    in_signoff: number
    draft: number
    in_revision: number
    need_revision: number
    returned: number
    longest_working_days: number | null
  }
  alerts: BiaAlertItem[]
  alert_counts: Record<BiaAlertKey, number> & { total: number }
  needs_attention: boolean
  severity: BiaSeverity
  highest_category: BiaCategory | null
  critical_count: number
  category_counts?: {
    critical: number
    important: number
    others: number
  }
  shortest_mtd: string | null
}

export interface BiaDirectorateRow extends BiaRollupSummary {
  name: string
  sub_directorate_count: number
}

export interface BiaDirectoratesResponse extends BiaPaginatedResponse<BiaDirectorateRow> {
  total_directorates: number
  total_groups: number
  attention_directorates: number
  escalation_days?: number
  summary?: {
    total_groups: number
    valid_final: number
    overdue: number
    returned: number
    stuck: number
    due_soon: number
    not_started: number
    as_of: string
  }
}

export interface BiaNeedsActionItem {
  kind: BiaAlertKey
  severity: 'error' | 'warning' | 'neutral'
  group_id: number
  group_name: string
  sub_directorate: string
  bia_id: number | null
  ref_no: string | null
  approved_id: number | null
  open_id: number | null
  open_ref_no: string | null
  can_generate: boolean
  can_remind_renewal: boolean
  can_remind_approval: boolean
  days: number | null
  summary: string
}

export interface BiaSubDirectorateRow extends BiaRollupSummary {
  name: string
  groups: BiaMonitorGroupRow[]
}

export interface BiaDirectorateSwitcherItem {
  name: string
  group_count: number
  severity: BiaSeverity
  needs_attention: boolean
}

export interface BiaDirectorateDetailResponse {
  name: string
  exists: boolean
  summary: BiaRollupSummary & { sub_directorate_count: number }
  base_summary: BiaRollupSummary & { sub_directorate_count: number }
  needs_action: BiaNeedsActionItem[]
  sub_directorates: BiaSubDirectorateRow[]
  directorates: BiaDirectorateSwitcherItem[]
  escalation_days?: number
}

export interface BiaSignoffWaitingRow {
  id: number
  ref_no: string | null
  group: BiaGroupInfo
  step: string
  step_title: string
  coordinator?: string | null
  signer: { name: string, job_title: string } | null
  waiting_since: string
  working_days_waiting: number
  working_days_in_signoff: number
  reminders_sent: number
  escalated_at: string | null
  level: BiaWaitLevel
  status_group?: BiaStatusGroup
  status_group_label?: string
  status_detail?: BiaStatusDetailKey
  status_detail_label?: string
}

export interface BiaItDependencyItem {
  app_code: string
  app_name: string
  is_other?: boolean
  rto: string
  rpo: string
  workaround: string
  backlog_time: string
  daat: string
  daat_negative?: boolean
  daat_warnings?: string[]
  rto_reaches_mtd?: boolean | null
  workaround_gap_required?: boolean
  system_usage: string
  critical_gap: string | null
}

export interface BiaNonItDependencyItem {
  direction: 'Upstream' | 'Downstream'
  party_name: string
  planned_capacity: string
  expected_mtd: string
  sla: string
  is_outsourcing: string
  is_material: string
  justification?: string | null
  alignment_warnings?: string[]
}

export interface BiaFunctionItem {
  seq_no: number
  name: string
  suggested_mtd: string
  stored_suggested_mtd?: string | null
  expected_mtd: string
  computed_suggested_mtd?: string | null
  suggested_trigger_index?: number | null
  suggested_trigger_period?: string | null
  suggested_triggers?: ('loss' | 'regulatory' | 'customer')[]
  suggested_mtd_matches?: boolean | null
  expected_within_suggested?: boolean | null
  category: BiaCategory
  planned_capacity: string
  fin_loss_4h: number
  fin_loss_d1: number
  fin_loss_w1: number
  fin_loss_w4: number
  peak_loss?: number
  losses?: number[]
  regulatory_scores?: number[]
  customer_scores?: number[]
  reg_score_max: number
  cust_score_max: number
  total_staff: number
  required_staff: number
  recovery_level: string
  prioritization_strategy?: string
  outstanding_strategy?: string
  alt_site_strategy: string
  alt_site_strategy_code?: string | null
  is_wfh?: boolean
  bcp_seats_current: number
  bcp_seats_required: number
  equipment?: {
    pc: number
    phone: number
    fax: number
    copier: number
    others: string | null
  }
  vital_record: string
  vital_record_location: string
  description?: string
  frequency: string
  critical_timing: string
  critical_activity: string
  it_dependencies: BiaItDependencyItem[]
  non_it_dependencies: BiaNonItDependencyItem[]
}

export interface BiaAssessmentDetail {
  id: number
  ref_no: string
  config_version_id?: number | null
  config_version?: string
  created_by?: string | null
  group_users?: BiaGroupUser[]
  directorate_users?: BiaGroupUser[]
  period_year: number
  assessment_date: string
  approved_at: string | null
  renewal_date: string | null
  reason: BiaReason
  status: BiaStatus
  raw_status?: string
  invalid_reason?: string | null
  cancel_reason?: string | null
  can_cancel?: boolean
  shared_link?: BiaSharedLinkItem | null
  covered_groups?: BiaSharedCoveredGroup[]
  needs_update?: boolean
  needs_update_reason?: string | null
  needs_update_at?: string | null
  update_draft?: { id: number, ref_no: string, status: string } | null
  can_start_update?: boolean
  can_manage_need_update?: boolean
  is_returned?: boolean
  revision_state?: BiaRevisionState | null
  status_group?: BiaStatusGroup
  status_group_label?: string
  status_detail?: BiaStatusDetailKey
  status_detail_label?: string
  can_edit?: boolean
  can_decide?: boolean
  can_renew?: boolean
  open_renewal?: { id: number, ref_no: string, status: string } | null
  current_signoff_role: string | null
  current_step_title: string | null
  highest_category: BiaCategory | null
  shortest_mtd: string | null
  periods?: string[]
  impact_reference?: {
    loss_alert_idr: number
    score_alert: number
    scores?: number[]
    financial_bands: { code: string, label: string, description: string }[]
    impact_matrix: { score: number, regulatory: string, customer: string }[]
    expected_mtd?: { value: string, category: string }[]
    alternate_site_by_category?: Record<string, string[]>
  }
  guides?: Record<string, string>
  loss_totals?: {
    fin_loss_4h: number
    fin_loss_d1: number
    fin_loss_w1: number
    fin_loss_w4: number
    peak_loss?: number
    peak_period?: string | null
  }
  notes?: {
    ra_justification: string | null
    loss_formula: string | null
    justification_regulatory: string | null
    justification_customer: string | null
    justification_rto: string | null
    justification_dependency: string | null
  }
  gaps?: {
    details?: string[]
    impact?: string[]
    dependencies?: string[]
    recovery?: string[]
  }
  group: BiaGroupInfo & {
    description: string
    main_address: string
    alt_address: string
    recovery_strategy: string
  }
  coordinator: {
    id?: number | null
    name: string
    nik: string
    email: string
    phone: string
    phone_2?: string | null
  }
  alt_coordinator: {
    id?: number | null
    name: string
    nik: string
    email: string
    phone: string
    phone_2?: string | null
  }
  ra_questionnaire: {
    considered_bc: string
    considered_bc_flag?: boolean
    tools_used: string
    controls_included: string
    controls_included_flag?: boolean
    ra_justification_required?: boolean
    location_ra_completed: string
    location_ra_completed_flag?: boolean
    senior_mgmt: number
    middle_mgmt: number
    executive_mgr: number
    staff: number
    others: number
    others_note?: string | null
    personnel_breakdown?: {
      code: string
      label: string
      count: number
      note?: string | null
    }[]
    total_staff: number
  }
  renewal_of?: {
    id: number
    ref_no: string
  } | null
  functions: BiaFunctionItem[]
  signoffs: {
    role: string
    label: string
    title: string
    signer_name: string
    signer_title: string
    status: 'approved' | 'pending' | 'rejected'
    signed_at: string | null
    decision_note?: string | null
  }[]
  events?: {
    action: string
    role: string | null
    role_title: string | null
    actor: string | null
    note: string | null
    created_at: string | null
  }[]
  comments?: {
    id: number
    tab: string
    role: string | null
    role_title: string | null
    author: string | null
    author_id: number | null
    body: string
    created_at: string | null
  }[]
  org_structure?: {
    id: number
    filename: string
    content_type: string
    size: number
    uploaded_by: string | null
    uploaded_at: string | null
    url: string
  } | null
  org_structure_versions?: BiancaOrgStructureVersion[]
  organization_unit?: {
    directorate: string | null
    sub_directorate: string | null
    org_group: string | null
    code: string | null
    origin: string | null
    description: string | null
    is_active: boolean
    exists: boolean
    path_changed: boolean
  } | null
  org_changes?: OrganizationChange[]
}

export interface BiaMonitoringFilters {
  q?: string
  category?: BiaCategory | 'none'
  state?:
    | 'approved'
    | 'final_group'
    | 'full_approved'
    | 'need_update'
    | 'expired'
    | 'cancelled'
    | 'in_renewal'
    | 'valid'
    | 'draft_group'
    | 'draft'
    | 'waiting_submission'
    | 'need_revision'
    | 'in_revision'
    | 'returned'
    | 'in_signoff'
    | 'waiting_approval'
    | 'escalated'
    | 'none'
    | 'not_started'
    | 'overdue'
    | 'due_soon'
    | 'due_30'
    | 'due_60'
    | 'due_90'
    | 'open'
  reason?: BiaReason
  basis?: 'assessments' | 'groups'
  from?: string
  to?: string
  directorate?: string
  sub_directorate?: string
  org_group?: string
  page?: number
  per_page?: number
  bucket?: Exclude<BiaRenewalBucket, 'later'>
}

export interface BiaGroupHistoryRow {
  id: number
  ref_no: string | null
  reason: BiaReason
  status: BiaStatus
  raw_status?: string
  invalid_reason?: string | null
  cancel_reason?: string | null
  can_cancel?: boolean
  shared_link?: BiaSharedLinkItem | null
  covered_groups?: BiaSharedCoveredGroup[]
  needs_update?: boolean
  needs_update_reason?: string | null
  needs_update_at?: string | null
  update_draft?: { id: number, ref_no: string, status: string } | null
  is_returned?: boolean
  revision_state?: BiaRevisionState | null
  status_group?: BiaStatusGroup
  status_group_label?: string
  status_detail?: BiaStatusDetailKey
  status_detail_label?: string
  assessment_date: string | null
  approved_at: string | null
  highest_category: BiaCategory | null
  shortest_mtd: string | null
  function_count: number
  assessor: string | null
  alt_coordinator: string | null
  mark: 'current' | 'replaced' | null
}

export interface BiaGenerateResult {
  created: { id: number, ref_no: string, renews: string | null, group: string }[]
  skipped: { id: number, ref_no: string | null, group?: string, reason: string }[]
  refused: { id: number, ref_no: string | null, group?: string, reason: string }[]
}

export interface BiaOverviewResponse {
  basis?: 'assessments' | 'groups'
  cards: {
    assessments?: number
    groups: number
    assessed: number
    not_assessed: number
    drafts: number
    waiting_submission?: number
    need_revision: number
    in_revision: number
    returned: number
    in_signoff: number
    waiting_approval?: number
    waiting_group_head?: number
    waiting_head_of?: number
    waiting_bcm_head?: number
    full_approved?: number
    need_update?: number
    expired?: number
    cancelled?: number
    overdue_renewals: number
    due_30?: number
    due_60?: number
    due_90?: number
    due_in_90_days: number
    business_critical: number
    stuck_approvals: number
  }
  by_existing_status?: { status: BiaGroupStatusKey | BiaStatusDetailKey, groups: number }[]
  by_open_status?: { status: BiaStatusKey | BiaStatusDetailKey, groups: number }[]
  by_status_group?: { group: BiaStatusGroup, label: string, count: number }[]
  by_category: { category: BiaCategory | 'none', groups: number }[]
  approved_per_month: { month: string, assessments: number }[]
  available_years?: number[]
  escalation_days?: number
}

export interface BiaPaginatedResponse<T> {
  items: T[]
  page: number
  per_page: number
  total: number
  pages: number
}

export interface BiaRenewalsResponse extends BiaPaginatedResponse<BiaMonitorGroupRow> {
  counts: {
    overdue: number
    due_30: number
    due_60?: number
    due_90: number
  }
}

export interface BiaStepAverageRow {
  step: string
  step_title: string
  approvals: number
  average_working_days: number | null
}

export function useBiaMonitoringOrgValues(filters?: MaybeRefOrGetter<BiaMonitoringFilters>) {
  return useFetch<{ directorates: string[], sub_directorates: string[], groups: string[] }>(
    '/api/bianca/monitoring/org-values',
    {
      query: computed(() => toValue(filters) ?? {}),
      default: () => ({ directorates: [], sub_directorates: [], groups: [] }),
    },
  )
}

export function useBiaOverview(filters: MaybeRefOrGetter<BiaMonitoringFilters>) {
  return useFetch<BiaOverviewResponse>('/api/bianca/monitoring/overview', {
    query: computed(() => toValue(filters)),
  })
}

export function useBiaRenewals(
  filters: MaybeRefOrGetter<BiaMonitoringFilters & { bucket?: string, page?: number, per_page?: number, sort?: string, dir?: 'asc' | 'desc' }>,
) {
  return useFetch<BiaRenewalsResponse>('/api/bianca/monitoring/renewals', {
    query: computed(() => toValue(filters)),
  })
}

export function useBiaRegister(filters: MaybeRefOrGetter<BiaMonitoringFilters>) {
  return useFetch<BiaPaginatedResponse<BiaMonitorGroupRow>>('/api/bianca/monitoring/register', {
    query: computed(() => toValue(filters)),
  })
}

export function useBiaAssessments(filters: MaybeRefOrGetter<BiaMonitoringFilters>) {
  return useFetch<BiaPaginatedResponse<BiaMonitorAssessmentRow>>('/api/bianca/monitoring/assessments', {
    query: computed(() => toValue(filters)),
  })
}

export interface BiaDirectorateListParams extends BiaMonitoringFilters {
  sort?: BiaDirectorateSort
  attention_only?: boolean
}

export function useBiaDirectorates(params: MaybeRefOrGetter<BiaDirectorateListParams>) {
  return useFetch<BiaDirectoratesResponse>('/api/bianca/monitoring/directorates', {
    query: computed(() => {
      const value = toValue(params)
      return {
        ...value,
        attention_only: value.attention_only ? '1' : undefined,
      }
    }),
  })
}

export interface BiaDirectorateDetailParams extends BiaMonitoringFilters {
  name: string
  sort?: BiaDirectorateSort
  attention_only?: boolean
}

export function useBiaDirectorateDetail(params: MaybeRefOrGetter<BiaDirectorateDetailParams>) {
  return useFetch<BiaDirectorateDetailResponse>('/api/bianca/monitoring/directorates/detail', {
    query: computed(() => {
      const value = toValue(params)
      return {
        ...value,
        attention_only: value.attention_only ? '1' : undefined,
      }
    }),
  })
}

export function useBiaBottlenecks(filters: MaybeRefOrGetter<BiaMonitoringFilters>) {
  return useFetch<BiaPaginatedResponse<BiaSignoffWaitingRow>>('/api/bianca/monitoring/bottlenecks', {
    query: computed(() => toValue(filters)),
  })
}

export function useBiaBottlenecksStepAverages(filters?: MaybeRefOrGetter<BiaMonitoringFilters>) {
  return useFetch<{ items: BiaStepAverageRow[] }>('/api/bianca/monitoring/step-averages', {
    query: computed(() => toValue(filters) ?? {}),
  })
}

export function useBiaGroupHistory(params: MaybeRefOrGetter<{ group_id: number, page?: number, per_page?: number }>) {
  return useFetch<BiaPaginatedResponse<BiaGroupHistoryRow>>('/api/bianca/monitoring/history', {
    query: computed(() => toValue(params)),
  })
}

export function useBiaAssessmentDetail(id: MaybeRefOrGetter<number>) {
  return useFetch<BiaAssessmentDetail>(
    () => `/api/bianca/monitoring/assessments/${toValue(id)}`,
    {
      key: computed(() => `bianca-monitoring-detail-${toValue(id)}`),
    },
  )
}

export function biaExportUrl(
  filters: BiaMonitoringFilters & { bucket?: string },
  selectedIds?: number[],
  tab?: 'register' | 'bottlenecks' | 'renewals' | 'assessments',
) {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== '' && key !== 'page' && key !== 'per_page') {
      query.set(key, String(value))
    }
  }
  if (tab && tab !== 'register') {
    query.set('tab', tab)
  }
  if (selectedIds?.length) {
    query.set(tab === 'assessments' || tab === 'bottlenecks' ? 'bia_ids' : 'group_ids', selectedIds.join(','))
  }
  const text = query.toString()
  return `/api/bianca/monitoring/export.xlsx${text ? `?${text}` : ''}`
}

export type BiaDetailSection
  = | 'details'
    | 'impact'
    | 'dependencies'
    | 'recovery'
    | 'timings'
    | 'signoff'
    | 'appendix'
    | 'all'

export function biaDetailSectionExportUrl(
  id: number,
  section: BiaDetailSection,
  issuesOnly = false,
) {
  const query = new URLSearchParams({ section })
  if (section === 'dependencies' && issuesOnly) {
    query.set('issues_only', '1')
  }
  return `/api/bianca/monitoring/assessments/${id}/export?${query.toString()}`
}

export interface BiaActivityQuery {
  group?: string
  status?: string
  event?: string
  q?: string
  from?: string
  to?: string
  page?: number
  per_page?: number
}

export function useBiaAssessmentActivity(
  id: MaybeRefOrGetter<number>,
  query: MaybeRefOrGetter<BiaActivityQuery>,
) {
  return useFetch<Page<AuditEvent>>(
    () => `/api/bianca/monitoring/assessments/${toValue(id)}/activity`,
    {
      key: computed(() => `bianca-monitoring-activity-${toValue(id)}`),
      query: computed(() => toValue(query)),
    },
  )
}

export function biaAssessmentActivityExportUrl(
  id: number,
  params: Omit<BiaActivityQuery, 'page' | 'per_page'> = {},
  format: 'xlsx' | 'pdf' = 'xlsx',
) {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') query.set(key, String(value))
  }
  const qs = query.toString()
  return qs
    ? `/api/bianca/monitoring/assessments/${id}/activity.${format}?${qs}`
    : `/api/bianca/monitoring/assessments/${id}/activity.${format}`
}

export interface BiancaSettings {
  reminders_enabled: boolean
  reminder_after_days: number
  reminder_every_days: number
  escalate_after_days: number
  escalate_to_supervisor: boolean
  extra_escalation_emails: string[]
  renewal_notice_days: number[]
  overdue_repeat_days: number
  window_start_hour: number
  window_end_hour: number
  updated_at?: string | null
  updated_by?: string | null
}

export interface BiancaRunRemindersResult {
  reminded: number
  escalated: number
  renewal_notices: number
  overdue_notices: number
  skipped: string | null
}

export const biancaSettingsApi = {
  get: () => $fetch<BiancaSettings>('/api/bianca/settings'),
  save: (body: Omit<BiancaSettings, 'updated_at' | 'updated_by'>) =>
    $fetch<BiancaSettings>('/api/bianca/settings', { method: 'PUT', body }),
  runNow: () =>
    $fetch<BiancaRunRemindersResult>('/api/bianca/settings/run-reminders', { method: 'POST' }),
}

export interface BiancaEmailTemplateEntry {
  subject: string
  heading: string
  body: string
  fields: string[]
}

export interface BiancaEmailTemplateVariable {
  key: string
  token: string
  label: string
  sample: string
}

export interface BiancaEmailTemplateSpec {
  key: string
  category: string
  label: string
  description: string
  default_subject: string
  default_heading: string
  default_body: string
  default_fields: string[]
  has_email_actions: boolean
  variables: BiancaEmailTemplateVariable[]
}

export interface BiancaEmailFieldOption {
  key: string
  label: string
  sample: string
}

export interface BiancaEmailTemplatesConfig {
  templates: Record<string, BiancaEmailTemplateEntry>
  catalog: BiancaEmailTemplateSpec[]
  fields: BiancaEmailFieldOption[]
  updated_at?: string | null
  updated_by?: string | null
}

export const biancaEmailTemplatesApi = {
  get: () => $fetch<BiancaEmailTemplatesConfig>('/api/bianca/email-templates'),
  save: (templates: Record<string, BiancaEmailTemplateEntry>) =>
    $fetch<BiancaEmailTemplatesConfig>('/api/bianca/email-templates', {
      method: 'PUT',
      body: { templates },
    }),
  preview: (body: { key: string, subject: string, heading?: string, body: string, fields: string[], show_actions?: boolean }) =>
    $fetch<{ subject: string, heading: string, has_email_actions: boolean, html: string }>('/api/bianca/email-templates/preview', {
      method: 'POST',
      body,
    }),
}

export interface BiaManualRemindResult {
  reminded: { id: number, ref_no: string | null, group: string, signer?: string, coordinator?: string, reminders_sent?: number, sent?: boolean }[]
  skipped: { id: number, ref_no: string | null, group?: string, reason: string }[]
}

export async function biaGenerateRenewals(sourceIds: number[], _actorName?: string | null): Promise<BiaGenerateResult> {
  const result = await $fetch<BiaGenerateResult>('/api/bianca/monitoring/renewals/generate', {
    method: 'POST',
    body: { ids: sourceIds },
  })
  await refreshNuxtData()
  return result
}

export async function biaRemindRenewals(sourceIds: number[]): Promise<BiaManualRemindResult> {
  const result = await $fetch<BiaManualRemindResult>('/api/bianca/monitoring/renewals/remind', {
    method: 'POST',
    body: { ids: sourceIds },
  })
  await refreshNuxtData()
  return result
}

export async function biaRemindBottlenecks(biaIds: number[]): Promise<BiaManualRemindResult> {
  const result = await $fetch<BiaManualRemindResult>('/api/bianca/monitoring/bottlenecks/remind', {
    method: 'POST',
    body: { ids: biaIds },
  })
  await refreshNuxtData()
  return result
}

export function useBiaCancelledShared(params: MaybeRefOrGetter<{ status?: string, directorate?: string, q?: string }>) {
  return useFetch<BiaSharedQueueResponse>('/api/bianca/monitoring/cancelled-shared', {
    key: 'bianca-monitoring-cancelled-shared',
    query: computed(() => toValue(params)),
  })
}

export const biancaSharedApi = {
  targets: (biaId: number) =>
    $fetch<{ source: BiaSharedAssessmentMini, items: BiaSharedTargetCandidate[] }>(`/api/bianca/assessments/${biaId}/shared-targets`),
  preview: (body: { source_assessment_id: number, target_assessment_id?: number | null, signers?: Record<string, number | null> }) =>
    $fetch<BiaSharedPreviewResponse>('/api/bianca/shared-links/preview', {
      method: 'POST',
      body,
    }),
  cancel: (
    biaId: number,
    body: { reason: string, target_assessment_id?: number | null, share_note?: string | null, signers?: Record<string, number | null> },
  ) =>
    $fetch<BiaSharedLinkItem>(`/api/bianca/assessments/${biaId}/cancel`, {
      method: 'POST',
      body,
    }),
  assign: (
    linkId: number,
    body: { target_assessment_id: number, share_note?: string | null, signers?: Record<string, number | null> },
  ) =>
    $fetch<BiaSharedLinkItem>(`/api/bianca/shared-links/${linkId}/assign`, {
      method: 'POST',
      body,
    }),
  closeOnly: (linkId: number, note?: string | null) =>
    $fetch<BiaSharedLinkItem>(`/api/bianca/shared-links/${linkId}/close-only`, {
      method: 'POST',
      body: { note: note || null },
    }),
  unlink: (linkId: number, note?: string | null) =>
    $fetch<BiaSharedLinkItem>(`/api/bianca/shared-links/${linkId}/unlink`, {
      method: 'POST',
      body: { note: note || null },
    }),
  detail: (linkId: number) => $fetch<BiaSharedLinkItem>(`/api/bianca/approvals/shared/${linkId}`),
  approve: (linkId: number, note?: string | null) =>
    $fetch<BiaSharedLinkItem>(`/api/bianca/approvals/shared/${linkId}/approve`, {
      method: 'POST',
      body: { note: note || null },
    }),
  reject: (linkId: number, note: string) =>
    $fetch<BiaSharedLinkItem>(`/api/bianca/approvals/shared/${linkId}/reject`, {
      method: 'POST',
      body: { note },
    }),
}

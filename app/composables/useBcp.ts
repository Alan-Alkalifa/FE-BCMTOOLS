/** BCP › Manage: the drafts, the Groups waiting to start, and one BCP saved tab by tab. */
import type { BcpStatus } from '~/utils/bcp-sections'

export interface BcpPlanSummary {
  id: number
  ref_no: string
  name: string
  status: BcpStatus
  org_group: string | null
  directorate: string | null
  sub_directorate: string | null
  bia_ref_no: string | null
  critical: number
  coordinator: string | null
  config_code: string
  next_step: string
  /** The Group's latest final BIA has no business critical function any more (D39). */
  no_longer_required: boolean
  /** Behind its Group's BIA: a newer final BIA or a changed RTO (D64). */
  needs_sync: boolean
  updated_at: string | null
  /** As the production Inquiry BCP (D61): the BIA as the Group's n-th final BIA, from 1. */
  bia_version: number | null
  doc_version: number
  submitted_by: string | null
  submitted_at: string | null
}

export interface BcpEligible {
  bia_id: number
  bia_ref_no: string | null
  finalised_at: string | null
  directorate: string | null
  sub_directorate: string | null
  org_group: string | null
  functions: number
  critical: number
}

export interface BcpPerson { id: number, name: string | null, nik: string | null, phone: string | null, email: string | null }
export interface BcpApp { application_id: number | null, name: string, rto: string | null, rto_hours: number | null, is_other: boolean }
export interface BcpFunction {
  id: number
  seq: number
  name: string
  category: string | null
  expected_mtd: string | null
  apps: BcpApp[]
  /** null when it can't be worked out (no application, unreadable RTO or MTD). */
  rto_over_mtd: boolean | null
  critical: boolean
  in_bia: boolean
  fields: Record<string, Record<string, string>>
}
export interface BcpWorkaroundRow {
  id: number | null
  scenario_code: string | null
  scenario_name: string
  procedure_code?: string | null
  procedure: string
  form: string
  pic: string
  /** 'all': every business critical function; else the function ids it covers. */
  functions: 'all' | number[]
}
export interface BcpCondition {
  code: string
  title: string
  intro: string
  columns: { code: string, label: string, example: string, active: boolean, required_for: 'critical' | 'rto_over_mtd' | 'none' }[]
  show_pandemic_levels: boolean
  /** A choice the BCP makes for this condition (D70), e.g. the 4 priority transactions of Kondisi 5. */
  priority_option: { label: string, text: string } | null
  priority_unit: boolean
  rows: BcpWorkaroundRow[]
}

/** A sign-off step of the BCP's configuration, with the signer the coordinator picked (D46). */
export interface BcpStep {
  code: string
  group: string
  title: string
  signer_mode: 'plan_role' | 'fixed' | 'chosen'
  required: boolean
  /** A fixed step's signer, as the configuration prints it. */
  name: string | null
  position: string | null
  /** Ketua RTF/IMT and chosen steps: the coordinator picks the signer. */
  pickable: boolean
  /** Only users with an active assignment of this BCM role sign the step (D73). */
  bcm_role: 'bcm_head' | 'bcm_admin' | 'bcm_coordinator' | null
  /** Ketua RTF/IMT: the minimum level from BCP configuration › Crisis teams (a hint, D72). */
  min_level: string | null
  user: { id: number, display_name: string | null, email: string | null, job_title: string | null } | null
}
/** A sign-off step as Submit recorded it; the approval module records the decisions. */
export interface BcpSignoff {
  code: string
  title: string
  signer_mode: string
  user_id: number | null
  name: string | null
  position: string | null
  required: boolean
  status: 'pending' | 'approved' | 'rejected' | 'closed' | null
  pending_since: string | null
  decided_at: string | null
}
export interface BcpEventRow { id: number, action: string, actor: string | null, detail: Record<string, string>, at: string | null }
export interface BcpAttachmentInfo { filename: string, content_type: string, size: number, uploaded_by: string | null, uploaded_at: string | null }

export interface BcpPlan {
  id: number
  ref_no: string
  name: string
  status: BcpStatus
  doc_version: number
  revision: number
  group: { directorate: string | null, sub_directorate: string | null, org_group: string | null, description: string | null }
  bia: { id: number | null, ref_no: string | null, finalised_at: string | null, version: number | null }
  /** can_move: a draft on an older configuration version than the active one (Move to V{n}). */
  config: { version_id: number | null, code: string, latest_code: string | null, latest_id: number | null, can_move: boolean }
  /** Why the BCP is behind its Group's BIA (a draft or one in approval); null when it isn't (D64). */
  sync: BcpSyncStatus | null
  coordinator: BcpPerson | null
  alternate: BcpPerson | null
  functions: BcpFunction[]
  conditions: BcpCondition[]
  pandemic_levels: { code: string, phase: string, level: string, description: string }[]
  permissions: { can_edit: boolean, can_view: boolean }
  steps: BcpStep[]
  /** What each tab still misses before Submit ("summary" and each condition code). */
  missing: Record<string, string[]>
  can_submit: boolean
  signoffs: BcpSignoff[]
  pending_step: string | null
  submitted_at: string | null
  invalid_reason: string | null
  no_longer_required: { bia_ref_no: string | null, finalised_at: string | null } | null
  attachment: BcpAttachmentInfo | null
  events: BcpEventRow[]
  created_at: string | null
  updated_at: string | null
}

export interface BcpSyncStatus {
  reasons: ('newer_bia' | 'rto_changed')[]
  /** The BIA a sync copies: the newer final BIA, or the BCP's own when only RTOs changed. */
  bia: { id: number | null, ref_no: string | null, finalised_at?: string | null }
  /** How many copied applications have another RTO in the application master. */
  apps: number
}
export interface BcpRowAffected { condition: string, scenario: string, dropped: string[], becomes_all: boolean }
export interface BcpSyncPreview {
  reasons: BcpSyncStatus['reasons']
  from_bia: { ref_no: string | null, finalised_at: string | null }
  to_bia: BcpSyncStatus['bia']
  functions: {
    added: { name: string, category: string | null, expected_mtd: string | null }[]
    removed: { name: string, category: string | null }[]
    changed: { name: string, field: string, before: string | number | null, after: string | number | null }[]
  }
  coordinator: { before: string | null, after: string | null } | null
  alternate: { before: string | null, after: string | null } | null
  rows_affected: BcpRowAffected[]
  kept: string[]
  /** false when the user is no longer the coordinator or alternate after the sync. */
  you_keep_editing: boolean
  /** false when the user can't even open the BCP after the sync (not its creator, no view-all). */
  you_keep_access: boolean
  /** Sign-off steps whose signer couldn't sign with the new coordinators (D73). */
  signers_blocked: string[]
}
export interface BcpMovePreview {
  from: string
  to: string
  to_id: number
  conditions_added: string[]
  conditions_hidden: string[]
  /** Active again: the rows the unit kept show again. */
  conditions_returning: string[]
  columns_added: { condition: string, label: string }[]
  new_standard_procedures: { condition: string, count: number }[]
  signers_dropped: string[]
  /** Sign-off steps of the version whose signer couldn't sign this BCP (D73). */
  signers_blocked: string[]
  rows_affected: BcpRowAffected[]
}

export interface BcpListQuery {
  q?: string
  directorate?: string
  sub_directorate?: string
  /** 'needed': only the BCPs behind their BIA. */
  sync?: 'needed'
  page: number
  per_page: number
  sort?: string
  dir?: 'asc' | 'desc'
}

/** Export to Excel of the Manage list, with the list's filters (D61). */
export function bcpManageExportUrl(filters: BcpListQuery) {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries({ ...filters, page: undefined, per_page: undefined })) {
    if (value !== undefined && value !== null && value !== '') query.set(key, String(value))
  }
  const text = query.toString()
  return `/api/bcp/plans/export.xlsx${text ? `?${text}` : ''}`
}

export function useBcpPlans(query: MaybeRefOrGetter<BcpListQuery>) {
  return useFetch<{ items: BcpPlanSummary[], total: number, page: number, per_page: number }>('/api/bcp/plans', {
    query: computed(() => toValue(query)),
  })
}

export function useBcpEligible() {
  return useFetch<{ items: BcpEligible[] }>('/api/bcp/eligible', { key: 'bcp-eligible' })
}

export function useBcpPlan(id: MaybeRefOrGetter<number>) {
  return useFetch<BcpPlan>(() => `/api/bcp/plans/${toValue(id)}`, {
    key: computed(() => `bcp-plan-${toValue(id)}`),
  })
}

export const bcpApi = {
  create: (biaId: number) => $fetch<BcpPlan>('/api/bcp/plans', { method: 'POST', body: { bia_id: biaId } }),
  saveSummary: (id: number, body: { revision: number, name: string, signoff_users?: Record<string, number | null> }) =>
    $fetch<BcpPlan>(`/api/bcp/plans/${id}/summary`, { method: 'PUT', body }),
  saveCondition: (id: number, code: string, body: { revision: number, rows: BcpWorkaroundRow[], fields: { function_id: number, values: Record<string, string> }[], priority_unit?: boolean }) =>
    $fetch<BcpPlan>(`/api/bcp/plans/${id}/conditions/${code}`, { method: 'PUT', body }),
  uploadAttachment: (id: number, file: File) => {
    const body = new FormData()
    body.append('file', file)
    return $fetch<BcpPlan>(`/api/bcp/plans/${id}/attachment`, { method: 'POST', body })
  },
  removeAttachment: (id: number) => $fetch<BcpPlan>(`/api/bcp/plans/${id}/attachment`, { method: 'DELETE' }),
  submit: (id: number, revision: number) => $fetch<BcpPlan>(`/api/bcp/plans/${id}/submit`, { method: 'POST', body: { revision } }),
  syncPreview: (id: number) => $fetch<BcpSyncPreview>(`/api/bcp/plans/${id}/sync-preview`),
  sync: (id: number, body: { revision: number, bia_id: number | null }) =>
    $fetch<BcpPlan>(`/api/bcp/plans/${id}/sync`, { method: 'POST', body }),
  removeFunction: (id: number, functionId: number, revision: number) =>
    $fetch<BcpPlan>(`/api/bcp/plans/${id}/functions/${functionId}`, { method: 'DELETE', body: { revision } }),
  movePreview: (id: number) => $fetch<BcpMovePreview>(`/api/bcp/plans/${id}/move-version-preview`),
  moveVersion: (id: number, body: { revision: number, version_id: number }) =>
    $fetch<BcpPlan>(`/api/bcp/plans/${id}/move-version`, { method: 'POST', body }),
}

/**
 * What went wrong, in the server's own words where it gives them (a 409 or 403 says why, a 422
 * lists the fields); apiErrorMessage's wording is SCCA's, so it is only the fallback.
 */
export function bcpErrorText(error: unknown): string {
  const { statusCode, data } = (error ?? {}) as { statusCode?: number, data?: { message?: string, details?: Record<string, string> } }
  if (data?.message) return data.message
  const details = Object.values(data?.details ?? {})
  if (statusCode === 422 && details.length) return details.join(' ')
  if (statusCode === 404) return 'This BCP no longer exists.'
  if (statusCode === 409) return 'This BCP changed. Reload it before continuing.'
  return apiErrorMessage(error)
}

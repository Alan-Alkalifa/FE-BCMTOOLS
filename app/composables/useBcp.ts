/** BCP › Manage: the drafts, the Groups waiting to start, and one BCP saved tab by tab. */
import type { AuditEvent, Page } from '~/composables/useAdmin'
import type { BcpRevisionState, BcpStatus } from '~/utils/bcp-sections'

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
  /** A draft an approver returned for changes (optional until that backend is in PROD). */
  revision_state?: BcpRevisionState | null
  /** The Group's latest final BIA has no business critical function any more (D39). */
  no_longer_required: boolean
  /** Behind its Group's BIA: a newer final BIA or a changed RTO (D64). */
  needs_sync: boolean
  updated_at: string | null
  /** As the production Inquiry BCP (D61): the BIA as the Group's n-th final BIA, from 1. */
  bia_version: number | null
  doc_version: number
  /** For the row actions that need the latest revision (optional until that backend is in PROD). */
  revision?: number
  submitted_by: string | null
  submitted_at: string | null
  /** Renewal (optional until that backend is in PROD): the final BCP this one renews. */
  renewal_of?: BcpPlanRef | null
  /** On a final BCP: its renewal being written or approved. */
  renewal?: BcpPlanRef | null
  can_renew?: boolean
  can_discard?: boolean
}

/** Another BCP of the same Group, as a renewal links them. */
export interface BcpPlanRef {
  id: number
  ref_no: string
  doc_version: number
  status: BcpStatus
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
  /** Template ver.23 (Rencana 5): from the BIA, then Bab 5.1 and Lampiran 14 by the unit. */
  staff_required: number | null
  recovery_priority: number | null
  recovery_order: number | null
  recovery_unit: string
  min_staff: number | null
  skills: string
  staff_note: string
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
  /** The screens' English name of the template's title (D102). */
  ui_title?: string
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
  /** The screens' English name of the template's title (D102). */
  ui_title?: string
  signer_mode: 'plan_role' | 'fixed' | 'chosen'
  required: boolean
  /** A fixed step's signer, as the configuration prints it. */
  name: string | null
  position: string | null
  /** Ketua RTF/IMT and chosen steps: the coordinator picks the signer. */
  pickable: boolean
  /** Ketua RTF/IMT: taken from the Crisis teams tab (D79). */
  from_teams: boolean
  /** Only users with an active assignment of this BCM role sign the step (D73). */
  bcm_role: 'bcm_head' | 'bcm_admin' | 'bcm_coordinator' | null
  /** Ketua RTF/IMT: the minimum level from BCP configuration › Crisis teams (a hint, D72). */
  min_level: string | null
  user: { id: number, display_name: string | null, email: string | null, job_title: string | null } | null
}
/** A sign-off step as Submit recorded it; the approval module records the decisions. */
export interface BcpSignoff {
  id: number
  code: string
  group: string
  title: string
  signer_mode: string
  plan_role?: string | null
  bcm_role: 'bcm_head' | 'bcm_admin' | 'bcm_coordinator' | null
  min_level?: string | null
  user_id: number | null
  name: string | null
  position: string | null
  required: boolean
  status: 'pending' | 'approved' | 'rejected' | 'closed' | null
  current: boolean
  pending_since: string | null
  decided_at: string | null
  note: string | null
  on_behalf_by: string | null
  evidence_attachment_id: number | null
  evidence_filename: string | null
}
export interface BcpEventRow { id: number, action: string, actor: string | null, detail: Record<string, string>, at: string | null }
export interface BcpCommentRow {
  id: number
  tab: string
  tab_label: string
  step_title: string | null
  author_id: number | null
  author: string
  body: string
  created_at: string | null
}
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
  config: {
    version_id: number | null
    code: string
    latest_code: string | null
    latest_id: number | null
    can_move: boolean
    document?: { review_period_months: number, test_period_months: number, template_label: string | null }
  }
  /** Why the BCP is behind its Group's BIA (a draft or one in approval); null when it isn't (D64). */
  sync: BcpSyncStatus | null
  last_synced_at?: string | null
  coordinator: BcpPerson | null
  alternate: BcpPerson | null
  functions: BcpFunction[]
  conditions: BcpCondition[]
  pandemic_levels: { code: string, phase: string, level: string, description: string }[]
  permissions: { can_edit: boolean, can_view: boolean }
  steps: BcpStep[]
  /** What each tab still misses before Submit ("summary" and each condition code). */
  missing: Record<string, string[]>
  /** The same, each with the input it is about (newer backends only). */
  missing_items?: Record<string, BcpMissingItem[]>
  can_submit: boolean
  can_decide: boolean
  can_board_act: boolean
  can_comment?: boolean
  comments?: BcpCommentRow[]
  thresholds?: { reminder_days: number, escalation_days: number }
  in_revision: boolean
  /** Need revision (unchanged since it was returned) or In revision; optional until that backend is in PROD. */
  revision_state?: BcpRevisionState | null
  /** Renewal (optional until that backend is in PROD). */
  renewal_of?: BcpPlanRef | null
  renewal?: BcpPlanRef | null
  can_renew?: boolean
  /** Why this user can't renew this final BCP now. */
  renewal_refusal?: string | null
  can_discard?: boolean
  last_rejection: { step_code: string, title: string, by: string | null, note: string | null, at: string | null } | null
  signoffs: BcpSignoff[]
  pending_step: string | null
  submitted_at: string | null
  finalised_at: string | null
  invalid_reason: string | null
  no_longer_required: { bia_ref_no: string | null, finalised_at: string | null } | null
  attachment: BcpAttachmentInfo | null
  /** Template ver.23 tabs (Rencana 5). */
  locations: BcpLocations | null
  escalation: { director: BcpEscalationPerson, cct_head: BcpEscalationPerson }
  proposal: { rational: string, changes: BcpChangeRow[] }
  people: BcpPersonRow[]
  contacts: BcpContactRow[]
  readiness: BcpReadinessRow[]
  history: BcpHistoryRow[]
  /** A draft made before the template tabs: Fill from BIA and configuration (D77). */
  needs_fill: boolean
  crisis_roles: { imt: BcpPlanCrisisRole[], rtf: BcpPlanCrisisRole[] }
  cmt: { members: { code: string, title: string, name: string }[], secretary: { code: string, title: string, name: string } | null }
  images: Partial<Record<BcpImagePurpose, { filename: string, size: number, uploaded_at: string | null }>>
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

/**
 * The BCP document (Template BCP Unit Kerja ver.23). The Word is the signed document, so the
 * backend gives it for a final BCP only (409 otherwise); the PDF is given at any time, marked
 * DRAFT until the BCP is final.
 */
export function bcpDocumentUrl(planId: number, format: 'docx' | 'pdf') {
  return `/api/bcp/plans/${planId}/document.${format}`
}

export function useBcpPlans(query: MaybeRefOrGetter<BcpListQuery>) {
  return useFetch<{ items: BcpPlanSummary[], total: number, page: number, per_page: number }>('/api/bcp/plans', {
    query: computed(() => toValue(query)),
  })
}

export function useBcpEligible() {
  return useFetch<{ items: BcpEligible[] }>('/api/bcp/eligible', { key: 'bcp-eligible' })
}

/** readOnly (BCP Monitoring): the record never offers Save or Submit, whoever opens it. */
export function useBcpPlan(id: MaybeRefOrGetter<number>, options: { readOnly?: boolean } = {}) {
  return useFetch<BcpPlan>(() => `/api/bcp/plans/${toValue(id)}`, {
    key: computed(() => `bcp-plan-${toValue(id)}${options.readOnly ? '-read' : ''}`),
    transform: options.readOnly
      ? (plan: BcpPlan) => ({ ...plan, permissions: { ...plan.permissions, can_edit: false } })
      : undefined,
  })
}

export interface BcpSite { location_id?: number | null, building: string, floor_room: string, address: string, phone: string, ext: string, fax: string, mode: string | null }
export interface BcpLocations { main: BcpSite, alt: BcpSite, assembly_note_main: string, assembly_note_alt: string, layout_note: string }
/** One thing a tab misses; `field` is the key of the input to fix (see `utils/bcp-missing.ts`). */
export interface BcpMissingItem { text: string, field: string | null }
export interface BcpPersonRow {
  id?: number
  team?: string
  crisis_role: string | null
  user_id: number | null
  name: string
  position: string
  phone_mobile: string
  phone_office: string
  /** The picked user's organization level (D101); in the plan only, never sent back. */
  org_level?: string | null
}
export interface BcpEscalationPerson { user_id?: number | null, name?: string, position?: string, phone?: string }
export interface BcpContactRow { id?: number, kind?: 'internal' | 'external' | 'emergency', name: string, organization: string, service: string, phone_mobile: string, phone_office: string, fax: string, email: string, source: 'config' | 'bia' | 'manual' }
export interface BcpReadinessRow { id?: number, kind?: 'need' | 'checklist', category: string | null, item: string, note: string, quantity: string, source: 'config' | 'bia' | 'manual' }
export interface BcpHistoryRow { id?: number, version_label: string, date: string, changed_sections: string, revised_by: string }
export interface BcpChangeRow { before: string, after: string, rationale: string }
export interface BcpPlanCrisisRole { code: string, label: string, ui_label?: string, min_level: string | null, required: boolean, min_count: number }
export type BcpImagePurpose = 'alt_site_map' | 'main_site_map' | 'alt_layout' | 'assembly_main' | 'assembly_alt' | 'workaround_flow'
export type BcpTemplateSection = 'locations' | 'recovery' | 'teams' | 'staff' | 'contacts' | 'readiness' | 'document'

export const bcpApi = {
  create: (biaId: number) => $fetch<BcpPlan>('/api/bcp/plans', { method: 'POST', body: { bia_id: biaId } }),
  /** A new draft with the next document version, copied from this final BCP. */
  renew: (id: number, revision: number) => $fetch<BcpPlan>(`/api/bcp/plans/${id}/renew`, { method: 'POST', body: { revision } }),
  /** Cancel a renewal draft; the final BCP stays in force. */
  discardRenewal: (id: number, revision: number) => $fetch<BcpPlan>(`/api/bcp/plans/${id}/discard`, { method: 'POST', body: { revision } }),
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
  saveSection: (id: number, section: BcpTemplateSection, body: Record<string, unknown> & { revision: number }) =>
    $fetch<BcpPlan>(`/api/bcp/plans/${id}/sections/${section}`, { method: 'PUT', body }),
  fillTemplate: (id: number, revision: number) => $fetch<BcpPlan>(`/api/bcp/plans/${id}/fill-template`, { method: 'POST', body: { revision } }),
  uploadImage: (id: number, purpose: BcpImagePurpose, file: File) => {
    const body = new FormData()
    body.append('file', file)
    return $fetch<BcpPlan>(`/api/bcp/plans/${id}/images/${purpose}`, { method: 'POST', body })
  },
  removeImage: (id: number, purpose: BcpImagePurpose) => $fetch<BcpPlan>(`/api/bcp/plans/${id}/images/${purpose}`, { method: 'DELETE' }),
  imageUrl: (id: number, purpose: BcpImagePurpose, stamp?: string | null) => `/api/bcp/plans/${id}/images/${purpose}${stamp ? `?v=${encodeURIComponent(stamp)}` : ''}`,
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

export interface BcpActivityQuery {
  group?: string
  event?: string
  q?: string
  from?: string
  to?: string
  page?: number
  per_page?: number
}

export function useBcpPlanActivity(
  id: MaybeRefOrGetter<number>,
  query: MaybeRefOrGetter<BcpActivityQuery>,
) {
  return useFetch<Page<AuditEvent>>(
    () => `/api/bcp/plans/${toValue(id)}/activity`,
    {
      key: computed(() => `bcp-plan-activity-${toValue(id)}`),
      query: computed(() => toValue(query)),
    },
  )
}

export function bcpPlanActivityExportUrl(
  id: number,
  params: Omit<BcpActivityQuery, 'page' | 'per_page'> = {},
  format: 'xlsx' | 'pdf' = 'xlsx',
) {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') query.set(key, String(value))
  }
  const qs = query.toString()
  return qs
    ? `/api/bcp/plans/${id}/activity.${format}?${qs}`
    : `/api/bcp/plans/${id}/activity.${format}`
}

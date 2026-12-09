/** BCP: its sections (Manage and Monitoring; Approval later), paths and statuses. */
import type { InjectionKey, Ref } from 'vue'

export type BcpSection = 'manage' | 'monitoring' | 'approval'

export const BCP_SECTIONS: Record<BcpSection, { label: string, to: string }> = {
  manage: { label: 'Manage', to: '/bcp/manage' },
  monitoring: { label: 'Monitoring', to: '/bcp/monitoring' },
  approval: { label: 'Approval', to: '/bcp/approval' },
}

export function bcpPath(section: BcpSection, id: number) {
  return `${BCP_SECTIONS[section].to}/${id}`
}

export type BcpStatus = 'draft' | 'in_approval' | 'final' | 'invalid' | 'cancelled' | 'superseded'
/** A draft an approver returned: Need revision until it is changed, then In revision (Miro "Status Mapping BCM Modules"). */
export type BcpRevisionState = 'need_revision' | 'in_revision'
export type BcpStatusKey = BcpStatus | BcpRevisionState

export const bcpStatus = defineStatusScale<BcpStatusKey>({
  draft: { label: 'Draft', color: 'neutral', icon: 'i-lucide-file-pen' },
  need_revision: { label: 'Need revision', color: 'error', icon: 'i-lucide-undo-2' },
  in_revision: { label: 'In revision', color: 'warning', icon: 'i-lucide-pencil-line' },
  in_approval: { label: 'In approval', color: 'warning', icon: 'i-lucide-hourglass' },
  final: { label: 'Final', color: 'success', icon: 'i-lucide-badge-check' },
  invalid: { label: 'Invalid', color: 'error', icon: 'i-lucide-octagon-x' },
  cancelled: { label: 'Cancelled', color: 'neutral', icon: 'i-lucide-ban' },
  superseded: { label: 'Superseded', color: 'neutral', icon: 'i-lucide-archive' },
})

/** The badge of a BCP: its revision state while a returned draft, else its status (as biaStatusKey). */
export function bcpStatusKey(item: { status: BcpStatus, revision_state?: BcpRevisionState | null }): BcpStatusKey {
  return item.status === 'draft' && item.revision_state ? item.revision_state : item.status
}

export const bcpDirtyKey: InjectionKey<Ref<boolean>> = Symbol('bcp-dirty')
export const bcpSavingKey: InjectionKey<Ref<boolean>> = Symbol('bcp-saving')

/** BCP Monitoring's status details, in BIA Monitoring's words and colours (biaStatusGroup). */
export type BcpStatusDetail
  = | 'waiting_submission'
    | 'need_revision'
    | 'in_revision'
    | 'waiting_approval'
    | 'escalated'
    | 'full_approved'
    | 'expired'
    | 'cancelled'
    | 'invalid'
    | 'due_90'
    | 'due_60'
    | 'due_30'
    | 'overdue'

export const bcpStatusDetail = defineStatusScale<BcpStatusDetail>({
  waiting_submission: { label: 'Waiting for Submission Task', color: 'neutral', icon: 'i-lucide-file-pen' },
  need_revision: { label: 'Need Revision', color: 'error', icon: 'i-lucide-undo-2' },
  in_revision: { label: 'In Revision', color: 'warning', icon: 'i-lucide-pencil-line' },
  waiting_approval: { label: 'Waiting for Approval', color: 'warning', icon: 'i-lucide-hourglass' },
  escalated: { label: 'Escalated', color: 'error', icon: 'i-lucide-siren' },
  full_approved: { label: 'Full Approved', color: 'success', icon: 'i-lucide-badge-check' },
  expired: { label: 'Expired', color: 'neutral', icon: 'i-lucide-archive' },
  cancelled: { label: 'Cancelled', color: 'neutral', icon: 'i-lucide-ban' },
  invalid: { label: 'Invalid', color: 'error', icon: 'i-lucide-octagon-x' },
  due_90: { label: 'Due in 90 days', color: 'info', icon: 'i-lucide-calendar' },
  due_60: { label: 'Due in 60 days', color: 'info', icon: 'i-lucide-calendar' },
  due_30: { label: 'Due in 30 days', color: 'warning', icon: 'i-lucide-calendar-clock' },
  overdue: { label: 'Overdue', color: 'error', icon: 'i-lucide-circle-alert' },
})

export const bcpSignoffStatus: Record<string, { label: string, color: 'neutral' | 'warning' | 'success' | 'error' }> = {
  pending: { label: 'Pending', color: 'warning' },
  approved: { label: 'Approved', color: 'success' },
  rejected: { label: 'Rejected', color: 'error' },
  closed: { label: 'Closed', color: 'neutral' },
}

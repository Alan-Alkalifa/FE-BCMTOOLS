import type { SealPurpose } from '~/utils/seal'
import { defineStatusScale } from '~/utils/status'

/** Administration API: users, roles and permissions, menus, email settings, audit log. */

export interface AdminRoleRef {
  id: number
  code: string
  name: string
}

export interface AdminUser {
  id: number
  username: string
  email: string | null
  display_name: string | null
  given_name: string | null
  surname: string | null
  job_title: string | null
  department: string | null
  company_name: string | null
  office_location: string | null
  /** NIP (unique). */
  employee_id: string | null
  mobile_phone: string | null
  preferred_language: string | null
  directorate: string | null
  sub_directorate: string | null
  org_group: string | null
  division: string | null
  /** Organization level, e.g. D-1, D-2, D-4. */
  org_level: string | null
  city: string | null
  province: string | null
  district?: string | null
  supervisor_nip: string | null
  supervisor_name: string | null
  supervisor_email: string | null
  /** The direct supervisor's account, linked by NIP. */
  supervisor: { id: number, name: string } | null
  auth_provider: 'local' | 'ldap'
  is_active: boolean
  is_locked: boolean
  has_password: boolean
  must_change_password: boolean
  roles: AdminRoleRef[]
  last_login_at: string | null
  created_at: string | null
}

export interface AdminUserInput {
  email?: string
  display_name?: string
  job_title?: string | null
  department?: string | null
  company_name?: string | null
  office_location?: string | null
  employee_id?: string | null
  mobile_phone?: string | null
  directorate?: string | null
  sub_directorate?: string | null
  org_group?: string | null
  division?: string | null
  org_level?: string | null
  city?: string | null
  province?: string | null
  district?: string | null
  supervisor_nip?: string | null
  supervisor_name?: string | null
  supervisor_email?: string | null
  is_active?: boolean
  role_ids?: number[]
  password?: string | null
}

export interface AdminPermission {
  code: string
  module: string
  description: string
}

export interface AdminRole {
  id: number
  code: string
  name: string
  description: string | null
  is_system: boolean
  permissions: string[]
  user_count: number
}

export interface AdminMenu {
  id: number
  code: string
  label: string
  icon: string | null
  route: string | null
  parent_id: number | null
  sort_order: number
  permission: string | null
  is_active: boolean
}

export type AdminMenuInput = Omit<AdminMenu, 'id' | 'code'> & { code?: string }

export type SmtpKind = 'gmail' | 'resend' | 'custom'
export type SmtpSecurity = 'starttls' | 'ssl' | 'none'

export interface SmtpProvider {
  id: number
  name: string
  kind: SmtpKind
  host: string
  port: number
  security: SmtpSecurity
  username: string
  from_address: string
  from_name: string
  is_active: boolean
  password_set: boolean
  created_at: string | null
  updated_at: string | null
  updated_by: string | null
}

export type SmtpProviderInput = Pick<SmtpProvider, 'name' | 'kind' | 'host' | 'port' | 'security' | 'username' | 'from_address' | 'from_name'> & {
  /** Left out: keep the stored one. */
  password?: string
}

export interface SmtpProviderList {
  items: SmtpProvider[]
  active_id: number | null
}

export interface SmtpTestResult {
  to: string
  provider: string
  sent: boolean
  error: string | null
}

interface SmtpPreset {
  label: string
  icon: string
  host: string
  port: number
  security: SmtpSecurity
  username: string
  usernameHelp: string
  passwordLabel: string
  /** The button on a provider card whose password or key is missing. */
  addPasswordLabel: string
  passwordHelp: string
  fromHelp: string
}

/** Defaults and field help for each kind of SMTP provider. */
export const SMTP_PRESETS: Record<SmtpKind, SmtpPreset> = {
  gmail: {
    label: 'Gmail',
    icon: 'i-lucide-mail',
    host: 'smtp.gmail.com',
    port: 587,
    security: 'starttls',
    username: '',
    usernameHelp: 'The Gmail address that sends the emails.',
    passwordLabel: 'App password',
    addPasswordLabel: 'Add app password',
    passwordHelp: 'Google Account > Security > App passwords (needs 2-Step Verification). Not your Gmail password.',
    fromHelp: 'Usually the same Gmail address.',
  },
  resend: {
    label: 'Resend',
    icon: 'i-lucide-send',
    host: 'smtp.resend.com',
    port: 465,
    security: 'ssl',
    username: 'resend',
    usernameHelp: 'Always "resend".',
    passwordLabel: 'API key',
    addPasswordLabel: 'Add API key',
    passwordHelp: 'A Resend API key with Sending access (starts with re_). Create one at resend.com > API Keys.',
    fromHelp: 'An address on a domain verified in Resend, e.g. noreply@bemlanja.com.',
  },
  custom: {
    label: 'Other SMTP server',
    icon: 'i-lucide-server',
    host: '',
    port: 587,
    security: 'starttls',
    username: '',
    usernameHelp: 'Leave empty if the server needs no sign-in.',
    passwordLabel: 'Password',
    addPasswordLabel: 'Add password',
    passwordHelp: 'The SMTP password for this username.',
    fromHelp: 'An address the server is allowed to send from.',
  },
}

export const SMTP_SECURITY_ITEMS = [
  { label: 'SSL/TLS (port 465)', value: 'ssl' as const },
  { label: 'STARTTLS (port 587)', value: 'starttls' as const },
  { label: 'None (internal relay only)', value: 'none' as const },
]

export interface AuditEvent {
  id: number
  event: string
  username: string | null
  actor: string | null
  target_type: string | null
  target_id: number | null
  detail: Record<string, unknown> | null
  ip: string | null
  created_at: string
}

export interface OutboxEmail {
  id: number
  to: string[]
  subject: string
  status: 'queued' | 'sent' | 'failed'
  attempts: number
  last_error: string | null
  /** The SMTP provider of the last attempt. */
  provider: string | null
  related_type: string | null
  related_id: number | null
  created_at: string
  sent_at: string | null
}

export interface Page<T> {
  items: T[]
  page: number
  per_page: number
  total: number
  pages: number
}

const BASE = '/api/admin'

/** Sends `body` with its `password` sealed (utils/seal.ts) when it carries one. */
function withSealedPassword<T>(url: string, method: 'POST' | 'PUT', purpose: SealPurpose, body: { password?: string | null }) {
  const { password, ...rest } = body
  if (!password) return $fetch<T>(url, { method, body: password === '' ? { ...rest, password } : rest })
  return sealedFetch<T>(url, purpose, { password }, { method, body: rest })
}

/** Administration > Users > Import from HR file: what happened (or would happen) row by row. */
export interface HrImportResult {
  dry_run: boolean
  counts: Record<'create' | 'update' | 'unchanged' | 'skip' | 'error', number>
  /** Always 0 since 2026-12-02: the Users import no longer changes the organization structure. */
  detected?: number
  /** Rows whose unit Administration › Organization structure does not have (still imported). */
  unit_warnings?: number
  rows: {
    line: number
    nip: string | null
    name: string | null
    email: string | null
    action: 'create' | 'update' | 'unchanged' | 'skip' | 'error'
    remark: string
    user_id: number | null
    changes: string[]
  }[]
}

/** Administration > Users > Location: a building or branch in service. */
export interface AdminUserBuilding {
  id: number
  code: string | null
  name: string
  kind: 'head_office' | 'branch'
}

export interface UserOrgValues {
  directorates: string[]
  sub_directorates: string[]
  divisions: string[]
  departments: string[]
  org_levels: string[]
}

export function useUserOrgValues() {
  return useFetch<UserOrgValues>(`${BASE}/users/org-values`, { key: 'admin-user-org-values' })
}

export const adminApi = {
  userBuildings: (q: string) =>
    $fetch<{ items: AdminUserBuilding[] }>(`${BASE}/users/buildings`, { query: q ? { q } : {} }),
  importUsers: (file: File, dryRun: boolean) => {
    const body = new FormData()
    body.append('file', file)
    return $fetch<HrImportResult>(`${BASE}/users/import`, { method: 'POST', body, query: dryRun ? { dry_run: 1 } : {} })
  },
  createUser: (body: AdminUserInput) =>
    withSealedPassword<{ user: AdminUser, invitation_sent: boolean }>(`${BASE}/users`, 'POST', 'user_password', body),
  updateUser: (id: number, body: AdminUserInput) =>
    $fetch<AdminUser>(`${BASE}/users/${id}`, { method: 'PUT', body }),
  unlockUser: (id: number) => $fetch<AdminUser>(`${BASE}/users/${id}/unlock`, { method: 'POST' }),
  resetPassword: (id: number, password?: string) =>
    withSealedPassword<{ user: AdminUser, email_sent: boolean }>(`${BASE}/users/${id}/reset-password`, 'POST', 'user_password', { password }),
  createRole: (body: { name: string, description?: string | null, permissions: string[] }) =>
    $fetch<AdminRole>(`${BASE}/roles`, { method: 'POST', body }),
  updateRole: (id: number, body: { name: string, description?: string | null, permissions: string[] }) =>
    $fetch<AdminRole>(`${BASE}/roles/${id}`, { method: 'PUT', body }),
  deleteRole: (id: number) => $fetch(`${BASE}/roles/${id}`, { method: 'DELETE' }),
  createMenu: (body: AdminMenuInput) => $fetch<AdminMenu>(`${BASE}/menus`, { method: 'POST', body }),
  updateMenu: (id: number, body: AdminMenuInput) =>
    $fetch<AdminMenu>(`${BASE}/menus/${id}`, { method: 'PUT', body }),
  orderMenus: (items: { id: number, parent_id: number | null, sort_order: number }[]) =>
    $fetch<{ items: AdminMenu[] }>(`${BASE}/menus/order`, { method: 'PUT', body: { items } }),
  deleteMenu: (id: number) => $fetch(`${BASE}/menus/${id}`, { method: 'DELETE' }),
  createProvider: (body: SmtpProviderInput) =>
    withSealedPassword<SmtpProvider>(`${BASE}/settings/mail/providers`, 'POST', 'smtp_password', body),
  updateProvider: (id: number, body: SmtpProviderInput) =>
    withSealedPassword<SmtpProvider>(`${BASE}/settings/mail/providers/${id}`, 'PUT', 'smtp_password', body),
  deleteProvider: (id: number) => $fetch(`${BASE}/settings/mail/providers/${id}`, { method: 'DELETE' }),
  activateProvider: (id: number) =>
    $fetch<SmtpProviderList>(`${BASE}/settings/mail/providers/${id}/activate`, { method: 'POST' }),
  deactivateProvider: (id: number) =>
    $fetch<SmtpProviderList>(`${BASE}/settings/mail/providers/${id}/deactivate`, { method: 'POST' }),
  testProvider: (id: number, to?: string) =>
    $fetch<SmtpTestResult>(`${BASE}/settings/mail/providers/${id}/test`, {
      method: 'POST',
      body: to ? { to } : {},
    }),
  retryEmail: (id: number) =>
    $fetch<{ id: number, status: string, last_error: string | null }>(`${BASE}/audit/emails/${id}/retry`, { method: 'POST' }),
}

export function useAdminRoles() {
  return useFetch<{ items: AdminRole[] }>(`${BASE}/roles`, { key: 'admin-roles' })
}

export function useAdminPermissions() {
  return useFetch<{ items: AdminPermission[] }>(`${BASE}/permissions`, { key: 'admin-permissions' })
}

export type UserState = 'active' | 'invited' | 'locked' | 'inactive'

export function userState(user: AdminUser): UserState {
  if (!user.is_active) return 'inactive'
  if (user.is_locked) return 'locked'
  if (!user.has_password || !user.last_login_at) return 'invited'
  return 'active'
}

export const userStatus = defineStatusScale<UserState>({
  active: { label: 'Active', color: 'success', icon: 'i-lucide-circle-check' },
  invited: { label: 'Not signed in yet', color: 'info', icon: 'i-lucide-mail' },
  locked: { label: 'Locked', color: 'warning', icon: 'i-lucide-lock' },
  inactive: { label: 'Inactive', color: 'neutral', icon: 'i-lucide-circle-minus' },
})

export const emailStatus = defineStatusScale<OutboxEmail['status']>({
  queued: { label: 'Queued', color: 'info', icon: 'i-lucide-clock' },
  sent: { label: 'Sent', color: 'success', icon: 'i-lucide-circle-check' },
  failed: { label: 'Failed', color: 'error', icon: 'i-lucide-circle-alert' },
})

const MODULE_LABELS: Record<string, string> = { scca: 'SCCA', ra: 'RA and RA Branch', sites: 'Sites', admin: 'Administration' }
/** Permission groups in the order of the sidebar; unknown modules go last. */
const MODULE_ORDER = ['scca', 'ra', 'sites', 'admin']

export function moduleLabel(module: string) {
  return MODULE_LABELS[module] ?? module.toUpperCase()
}

export function moduleOrder(module: string) {
  const index = MODULE_ORDER.indexOf(module)
  return index === -1 ? MODULE_ORDER.length : index
}

const EVENT_LABELS: Record<string, string> = {
  'auth.login': 'Signed in',
  'auth.login_failed': 'Sign-in failed',
  'auth.login_locked': 'Sign-in while locked',
  'auth.locked': 'Account locked',
  'auth.logout': 'Signed out',
  'auth.password_changed': 'Password changed',
  'auth.reset_requested': 'Reset link requested',
  'auth.reset_done': 'Password reset',
  'admin.user_created': 'User created',
  'admin.user_updated': 'User updated',
  'admin.user_unlocked': 'User unlocked',
  'admin.password_set': 'Temporary password set',
  'admin.password_link_sent': 'Password link sent',
  'admin.role_created': 'Role created',
  'admin.role_updated': 'Role updated',
  'admin.role_deleted': 'Role deleted',
  'admin.menu_created': 'Menu added',
  'admin.menu_updated': 'Menu updated',
  'admin.menu_deleted': 'Menu deleted',
  'admin.menus_reordered': 'Menus reordered',
  'admin.mail_settings_updated': 'Email settings updated',
  'admin.mail_provider_created': 'SMTP provider added',
  'admin.mail_provider_updated': 'SMTP provider updated',
  'admin.mail_provider_deleted': 'SMTP provider deleted',
  'admin.mail_provider_activated': 'SMTP provider switched',
  'admin.mail_provider_deactivated': 'Email sending turned off',
  'admin.bootstrap': 'Administrator set up',
}

export function eventLabel(event: string) {
  return EVENT_LABELS[event] ?? event
}

export function eventTone(event: string): 'error' | 'warning' | 'neutral' {
  if (event === 'auth.login_failed' || event === 'auth.login_locked') return 'error'
  if (event === 'auth.locked') return 'warning'
  return 'neutral'
}

type ActivityTone = 'neutral' | 'primary' | 'success' | 'error' | 'warning' | 'info'

/** SCCA actions in the audit log (`scca.*`): label, icon and colour. */
export const SCCA_ACTIVITY: Record<string, { label: string, icon: string, tone: ActivityTone }> = {
  created: { label: 'Created', icon: 'i-lucide-file-plus', tone: 'primary' },
  updated: { label: 'Edited', icon: 'i-lucide-pencil', tone: 'neutral' },
  ratings_saved: { label: 'Ratings saved', icon: 'i-lucide-list-checks', tone: 'neutral' },
  interdependencies_saved: { label: 'Interdependencies saved', icon: 'i-lucide-network', tone: 'neutral' },
  submitted: { label: 'Submitted for approval', icon: 'i-lucide-send', tone: 'info' },
  approved: { label: 'Approved', icon: 'i-lucide-circle-check', tone: 'success' },
  rejected: { label: 'Rejected', icon: 'i-lucide-circle-x', tone: 'error' },
  recalled: { label: 'Recalled', icon: 'i-lucide-undo-2', tone: 'warning' },
  finalised: { label: 'Final', icon: 'i-lucide-badge-check', tone: 'success' },
  comment_added: { label: 'Comment', icon: 'i-lucide-message-square', tone: 'neutral' },
  report_downloaded: { label: 'Report downloaded', icon: 'i-lucide-download', tone: 'neutral' },
  renewal_started: { label: 'Renewal started', icon: 'i-lucide-refresh-cw', tone: 'primary' },
  nudged: { label: 'Reminded by BCM', icon: 'i-lucide-bell-ring', tone: 'info' },
  reassigned: { label: 'Step reassigned', icon: 'i-lucide-user-round-cog', tone: 'warning' },
  approved_on_behalf: { label: 'Approved on behalf', icon: 'i-lucide-badge-check', tone: 'warning' },
  reminded: { label: 'Automatic reminder', icon: 'i-lucide-bell', tone: 'neutral' },
  escalated: { label: 'Escalated to BCM', icon: 'i-lucide-siren', tone: 'error' },
  renewal_notice: { label: 'Renewal notice', icon: 'i-lucide-calendar-clock', tone: 'neutral' },
  monitoring_exported: { label: 'Monitoring export', icon: 'i-lucide-file-spreadsheet', tone: 'neutral' },
  settings_updated: { label: 'Reminder rules changed', icon: 'i-lucide-sliders-horizontal', tone: 'neutral' },
  version_moved: { label: 'Moved to another version', icon: 'i-lucide-file-cog', tone: 'info' },
  signer_changed: { label: 'Default or fixed signer changed', icon: 'i-lucide-user-round-cog', tone: 'neutral' },
  config_draft_started: { label: 'Configuration draft started', icon: 'i-lucide-file-plus', tone: 'primary' },
  config_changed: { label: 'Configuration changed', icon: 'i-lucide-file-cog', tone: 'neutral' },
  config_publish_requested: { label: 'Configuration publish requested', icon: 'i-lucide-send', tone: 'info' },
  config_publish_withdrawn: { label: 'Configuration request withdrawn', icon: 'i-lucide-undo-2', tone: 'warning' },
  config_published: { label: 'Configuration published', icon: 'i-lucide-badge-check', tone: 'success' },
  config_discarded: { label: 'Configuration draft discarded', icon: 'i-lucide-trash-2', tone: 'warning' },
}

export const SCCA_ACTIVITY_FILTERS = [
  { label: 'All actions', value: 'all' },
  ...Object.entries(SCCA_ACTIVITY).map(([value, item]) => ({ label: item.label, value, icon: item.icon })),
]

export function sccaActivity(event: string) {
  const action = event.replace(/^scca\./, '')
  return SCCA_ACTIVITY[action] ?? { label: action.replaceAll('_', ' '), icon: 'i-lucide-dot', tone: 'neutral' as const }
}

function sccaRoleName(role: unknown) {
  if (typeof role !== 'string') return null
  if (role === 'assessor') return 'Assessor'
  if (role === 'contributor') return 'Contributor'
  if (role === 'admin') return 'Admin'
  return signoffRoleLabel(role, true)
}

function sccaTabName(tab: unknown) {
  return SCCA_TABS.find((item) => item.value === tab)?.label ?? String(tab)
}

/** One line on what an SCCA action did, e.g. "Changed Rating · Category Critical → Very Important". */
export function sccaActivityDetail(row: AuditEvent): string {
  const detail = (row.detail ?? {}) as Record<string, unknown>
  const parts: string[] = []
  const action = row.event.replace(/^scca\./, '')
  if (action === 'created' && detail.reason) parts.push(reasonLabel(String(detail.reason)) ?? String(detail.reason))
  if (Array.isArray(detail.sections) && detail.sections.length) {
    parts.push(`Changed ${detail.sections.map(sccaTabName).join(', ')}`)
  }
  if (action === 'comment_added' && detail.tab) parts.push(`On ${sccaTabName(detail.tab)}`)
  const role = sccaRoleName(detail.role)
  if (role) parts.push(action === 'comment_added' ? `as ${role}` : role)
  if (detail.category_from && detail.category_to) parts.push(`Category ${detail.category_from} → ${detail.category_to}`)
  else if (detail.category_to) parts.push(`Category ${detail.category_to}`)
  if (detail.format) parts.push(String(detail.format) === 'xlsx' ? 'Excel' : String(detail.format).toUpperCase())
  if (action === 'renewal_started' && detail.renewal_of) parts.push(`Renews ${detail.renewal_of}`)
  if (action === 'reassigned' && (detail.from_name || detail.to_name)) parts.push(`${detail.from_name ?? '—'} → ${detail.to_name ?? '—'}`)
  else if (detail.approver) parts.push(action === 'approved_on_behalf' ? `for ${detail.approver}` : `to ${detail.approver}`)
  if (typeof detail.working_days === 'number') parts.push(`${detail.working_days} working days waiting`)
  if (detail.attachment_name) parts.push(`evidence ${detail.attachment_name}`)
  if (action === 'renewal_notice' && detail.kind) {
    const kind = String(detail.kind)
    parts.push(kind === 'overdue' ? `Overdue by ${detail.days_overdue ?? '?'} days` : `${kind.replace('renewal_', '')}-day notice`)
  }
  if (action === 'monitoring_exported') parts.push(`${detail.view} · ${detail.rows} rows · ${detail.filters}`)
  if (action === 'settings_updated' && detail.changed && typeof detail.changed === 'object') {
    parts.push(`Changed ${Object.keys(detail.changed).map((key) => key.replaceAll('_', ' ')).join(', ')}`)
  }
  if (action === 'version_moved') {
    parts.push(`${detail.from_version} → ${detail.to_version}`)
    if (Array.isArray(detail.cleared) && detail.cleared.length) parts.push(`cleared ${detail.cleared.join(', ')}`)
  }
  if (action === 'signer_changed') parts.push(`${signoffRoleLabel(String(detail.step), true)} (${detail.mode}): ${detail.from ?? '—'} → ${detail.to ?? '—'}`)
  if (action.startsWith('config_') && detail.version) {
    parts.push(String(detail.version))
    if (detail.part) parts.push(String(detail.part).replace('list:', 'list ').replaceAll('_', ' '))
    if (detail.copied_from) parts.push(`copy of ${detail.copied_from}`)
    if (detail.retired) parts.push(`${detail.retired} retired`)
    if (detail.request_withdrawn) parts.push('publish request withdrawn')
  }
  if (detail.note) parts.push(`“${detail.note}”`)
  const failureReason = detail.error ?? detail.reason
  if (typeof failureReason === 'string' && failureReason) parts.push(`Reason: ${failureReason}`)
  return parts.join(' · ')
}

/** One readable message for an admin API error: the server's message, or each field problem. */
export function adminErrorText(error: unknown): string {
  const { statusCode, data } = (error ?? {}) as {
    statusCode?: number
    data?: { message?: string, details?: Record<string, string> }
  }
  if (statusCode === 422 && data?.details) return Object.values(data.details).join(' ')
  if (data?.message) return data.message
  if (statusCode === 403) return 'You don\'t have permission to do this.'
  return 'Couldn\'t reach the server. Check your connection and try again.'
}

// --- RA activity (Administration > Audit log > RA activity) -------------------------------

/** Every `ra.*` audit event, as the RA activity tab names it. */
export const RA_ACTIVITY: Record<string, { label: string, icon: string, tone: ActivityTone }> = {
  building_updated: { label: 'Building details changed', icon: 'i-lucide-pencil', tone: 'neutral' },
  building_contacts_saved: { label: 'Emergency contacts saved', icon: 'i-lucide-phone', tone: 'neutral' },
  building_occupants_saved: { label: 'Occupants saved', icon: 'i-lucide-users', tone: 'neutral' },
  building_recovery_team_saved: { label: 'Recovery team saved', icon: 'i-lucide-life-buoy', tone: 'neutral' },
  building_call_tree_saved: { label: 'Call tree saved', icon: 'i-lucide-network', tone: 'neutral' },
  building_approval_requested: { label: 'Building sent for approval', icon: 'i-lucide-send', tone: 'info' },
  building_approval_withdrawn: { label: 'Building request withdrawn', icon: 'i-lucide-undo-2', tone: 'warning' },
  building_approved: { label: 'Building approved', icon: 'i-lucide-circle-check', tone: 'success' },
  building_rejected: { label: 'Building rejected', icon: 'i-lucide-circle-x', tone: 'error' },
  building_deleted: { label: 'Building deleted', icon: 'i-lucide-trash-2', tone: 'warning' },
  assessment_created: { label: 'RA created', icon: 'i-lucide-file-plus', tone: 'primary' },
  assessment_updated: { label: 'RA details changed', icon: 'i-lucide-pencil', tone: 'neutral' },
  ratings_saved: { label: 'Hazard ratings saved', icon: 'i-lucide-list-checks', tone: 'neutral' },
  draft_replaced_from_workbook: { label: 'Draft replaced from Excel', icon: 'i-lucide-file-spreadsheet', tone: 'neutral' },
  workbook_imported: { label: 'Imported from Excel', icon: 'i-lucide-file-input', tone: 'neutral' },
  assessment_deleted: { label: 'RA deleted', icon: 'i-lucide-trash-2', tone: 'warning' },
  assessment_submitted: { label: 'Submitted for approval', icon: 'i-lucide-send', tone: 'info' },
  step_approved: { label: 'Step approved', icon: 'i-lucide-circle-check', tone: 'success' },
  assessment_returned: { label: 'Rejected', icon: 'i-lucide-circle-x', tone: 'warning' },
  comment_added: { label: 'Review comment added', icon: 'i-lucide-message-square-text', tone: 'neutral' },
  revision_accepted: { label: 'Accepted the revision', icon: 'i-lucide-check', tone: 'info' },
  signer_changed: { label: 'Signer changed by BCM', icon: 'i-lucide-user-round-cog', tone: 'warning' },
  approved_on_behalf: { label: 'Approved on behalf', icon: 'i-lucide-badge-check', tone: 'warning' },
  incident_declared: { label: 'Disaster or incident declared', icon: 'i-lucide-siren', tone: 'error' },
  incident_approved: { label: 'Disaster or incident approved', icon: 'i-lucide-circle-check', tone: 'success' },
  incident_rejected: { label: 'Disaster or incident rejected', icon: 'i-lucide-circle-x', tone: 'neutral' },
  incident_updated: { label: 'Disaster or incident updated', icon: 'i-lucide-pencil', tone: 'neutral' },
  incident_note_added: { label: 'Disaster or incident update added', icon: 'i-lucide-message-square', tone: 'neutral' },
  incident_closed: { label: 'Disaster or incident closed', icon: 'i-lucide-circle-check-big', tone: 'success' },
  incident_reopened: { label: 'Disaster or incident reopened', icon: 'i-lucide-rotate-ccw', tone: 'warning' },
  incident_deleted: { label: 'Disaster or incident deleted', icon: 'i-lucide-trash-2', tone: 'warning' },
  approval_notice_sent: { label: 'Approvers told', icon: 'i-lucide-mail', tone: 'neutral' },
  approval_reminder_sent: { label: 'Approvers reminded', icon: 'i-lucide-bell-ring', tone: 'info' },
  approval_escalated: { label: 'Approval escalated to BCM', icon: 'i-lucide-siren', tone: 'error' },
  guidebook_updated: { label: 'Guidebook steps saved', icon: 'i-lucide-book-marked', tone: 'neutral' },
  bmkg_settings_updated: { label: 'BMKG earthquake settings saved', icon: 'i-lucide-activity', tone: 'neutral' },
  dibi_settings_updated: { label: 'Past disaster settings saved', icon: 'i-lucide-history', tone: 'neutral' },
  dibi_imported: { label: 'DIBI download imported', icon: 'i-lucide-file-up', tone: 'neutral' },
  outbreak_settings_updated: { label: 'WHO outbreak news settings saved', icon: 'i-lucide-biohazard', tone: 'neutral' },
  air_quality_settings_updated: { label: 'OpenAQ air quality settings saved', icon: 'i-lucide-wind', tone: 'neutral' },
  weather_settings_updated: { label: 'BMKG weather warning settings saved', icon: 'i-lucide-cloud-lightning', tone: 'neutral' },
  waqi_settings_updated: { label: 'WAQI settings saved', icon: 'i-lucide-gauge', tone: 'neutral' },
  gdelt_settings_updated: { label: 'GDELT settings saved', icon: 'i-lucide-newspaper', tone: 'neutral' },
  mediacloud_settings_updated: { label: 'Media Cloud settings saved', icon: 'i-lucide-archive', tone: 'neutral' },
  firms_settings_updated: { label: 'NASA FIRMS settings saved', icon: 'i-lucide-flame', tone: 'neutral' },
  gdacs_settings_updated: { label: 'GDACS settings saved', icon: 'i-lucide-triangle-alert', tone: 'neutral' },
  hazard_links_updated: { label: 'Data sources saved', icon: 'i-lucide-link', tone: 'neutral' },
  sites_events_settings_updated: { label: 'Sites disasters and incidents settings saved', icon: 'i-lucide-siren', tone: 'neutral' },
  nearby_emergency_settings_updated: { label: 'Nearby emergency places settings saved', icon: 'i-lucide-hospital', tone: 'neutral' },
  assessment_period_updated: { label: 'Assessment period saved', icon: 'i-lucide-calendar-range', tone: 'neutral' },
  window_exception_granted: { label: 'Window exception granted', icon: 'i-lucide-calendar-clock', tone: 'primary' },
  window_exception_changed: { label: 'Window exception changed', icon: 'i-lucide-pencil', tone: 'neutral' },
  window_exception_revoked: { label: 'Window exception revoked', icon: 'i-lucide-ban', tone: 'warning' },
  window_transition: { label: 'Drafts given a last day (assessment windows)', icon: 'i-lucide-calendar-range', tone: 'neutral' },
  config_draft_started: { label: 'Configuration draft started', icon: 'i-lucide-file-plus', tone: 'primary' },
  config_changed: { label: 'Configuration changed', icon: 'i-lucide-file-cog', tone: 'neutral' },
  config_publish_requested: { label: 'Configuration publish requested', icon: 'i-lucide-send', tone: 'info' },
  config_publish_withdrawn: { label: 'Configuration request withdrawn', icon: 'i-lucide-undo-2', tone: 'warning' },
  config_published: { label: 'Configuration published', icon: 'i-lucide-badge-check', tone: 'success' },
  config_discarded: { label: 'Configuration draft discarded', icon: 'i-lucide-trash-2', tone: 'warning' },
  signer_default_changed: { label: 'Default or fixed signer changed', icon: 'i-lucide-user-round-cog', tone: 'neutral' },
  step_settings_changed: { label: 'Comments on every tab changed', icon: 'i-lucide-message-square-text', tone: 'neutral' },
  division_created: { label: 'Division added', icon: 'i-lucide-plus', tone: 'neutral' },
  division_changed: { label: 'Division changed', icon: 'i-lucide-pencil', tone: 'neutral' },
  division_deleted: { label: 'Division deleted', icon: 'i-lucide-trash-2', tone: 'warning' },
  settings_updated: { label: 'Reminder rules changed', icon: 'i-lucide-sliders-horizontal', tone: 'neutral' },
  config_diagram_updated: { label: 'Team diagram replaced', icon: 'i-lucide-network', tone: 'neutral' },
  hazard_types_updated: { label: 'Disaster or incident per hazard changed', icon: 'i-lucide-split', tone: 'neutral' },
  config_diagram_reset: { label: 'Team diagram back to the workbook picture', icon: 'i-lucide-rotate-ccw', tone: 'neutral' },
  migrated: { label: 'Brought in by RA migration', icon: 'i-lucide-file-up', tone: 'primary' },
  migration_run: { label: 'RA migration run', icon: 'i-lucide-file-up', tone: 'neutral' },
  migration_undone: { label: 'RA migration run undone', icon: 'i-lucide-undo-2', tone: 'warning' },
}

/** The groups the RA activity tab filters by (the API's `group`). */
export const RA_ACTIVITY_GROUPS = [
  { label: 'All RA activity', value: 'all' },
  { label: 'Buildings and their profile', value: 'buildings' },
  { label: 'RAs', value: 'assessments' },
  { label: 'Sign-off', value: 'signoff' },
  { label: 'Disasters and incidents', value: 'incidents' },
  { label: 'Approvals and reminders', value: 'approvals' },
  { label: 'RA and Sites configuration, guidebook', value: 'configuration' },
]

/** How an RA event reads. A return is Rejected, or Reopened for a final RA BCM sent back (its
 *  `decision`, or for older events no step), as the decisions say it. */
export function raActivity(event: string, detail?: Record<string, unknown> | null) {
  const action = event.replace(/^ra\./, '')
  if (action === 'assessment_returned' && detail && (detail.decision === 'reopened' || (!detail.decision && !detail.step))) {
    return { label: 'Reopened', icon: 'i-lucide-rotate-ccw', tone: 'warning' as const }
  }
  return RA_ACTIVITY[action] ?? { label: action.replaceAll('_', ' '), icon: 'i-lucide-dot', tone: 'neutral' as const }
}

const RA_FIELD_NAMES: Record<string, string> = {
  lic_user_id: 'assessor',
  licom_user_id: 'incident lead',
  lic_phone: 'assessor phone',
  licom_phone: 'incident lead phone',
  zip_code: 'postal code',
  is_active: 'active',
}

function raField(name: string) {
  return RA_FIELD_NAMES[name] ?? name.replaceAll('_', ' ')
}

/** The record an RA event is about: the building, and the RA or disaster reference. */
export function raActivityRecord(row: AuditEvent): { label: string, ref: string | null, to: string | null } {
  const detail = (row.detail ?? {}) as Record<string, unknown>
  const building = typeof detail.building === 'string' ? detail.building : null
  const ref = typeof detail.ref_no === 'string' ? detail.ref_no : typeof detail.code === 'string' ? detail.code : null
  if (row.target_type === 'ra_crisis_events' && row.target_id) {
    return { label: building ?? 'Disaster or incident', ref, to: `/disasters/${row.target_id}` }
  }
  if (row.target_type === 'ra_assessments' && row.target_id) {
    const kind = detail.kind === 'branch' ? 'ra-branch' : 'ra'
    return { label: building ?? 'RA', ref, to: row.event === 'ra.assessment_deleted' ? null : `/${kind}/manage/${row.target_id}` }
  }
  if (row.target_type === 'ra_locations' && row.target_id) {
    return { label: building ?? (detail.name as string | undefined) ?? 'Building', ref, to: row.event === 'ra.building_deleted' ? null : `${MASTER_BUILDINGS_PATH}/${row.target_id}` }
  }
  if (row.target_type === 'ra_playbooks') {
    // The disaster guidebook opens the incident one when the hazard is an incident.
    const hazard = (detail.hazard as string | undefined) ?? null
    return { label: 'Guidebook', ref: hazard, to: guidebookPath('disaster', hazard ?? undefined) }
  }
  if (row.target_type === 'ra_diagrams') {
    const kind = detail.kind === 'branch' ? 'branch' : undefined
    return { label: 'RA configuration', ref: null, to: `/admin/ra-config?tab=diagrams${kind ? `&kind=${kind}` : ''}` }
  }
  const action = row.event.replace(/^ra\./, '')
  if (action.startsWith('window_exception_')) {
    const kind = detail.kind === 'branch' ? 'branch' : 'head_office'
    const place = (detail.location_name as string | undefined) ?? RA_MODULES[kind].location.single
    return { label: place, ref: (detail.location_code as string | undefined) ?? null, to: raWindowExceptionsPath(kind) }
  }
  const sitesTab = SITES_CONFIG_EVENTS[action]
  if (sitesTab) return { label: 'Sites configuration', ref: null, to: `${SITES_CONFIG_PATH}?tab=${sitesTab}` }
  // The former assessment period was per module: its events open the module's windows.
  if (action === 'assessment_period_updated') {
    return { label: 'RA configuration', ref: null, to: `${RA_CONFIG_PATH}?tab=windows${detail.kind === 'branch' ? '&kind=branch' : ''}` }
  }
  if (action === 'hazard_links_updated') return { label: 'RA configuration', ref: null, to: `${RA_CONFIG_PATH}?tab=hazards&item=sources` }
  const raTab = RA_CONFIG_LIVE_EVENTS[action]
  return { label: 'RA configuration', ref: null, to: raTab ? `${RA_CONFIG_PATH}?tab=${raTab}` : null }
}

/** RA activity events about Sites configuration, with the tab they changed. */
const SITES_CONFIG_EVENTS: Record<string, SitesConfigTab> = {
  hazard_types_updated: 'hazard-types',
  bmkg_settings_updated: 'earthquakes',
}

/** RA activity events about the live settings that moved to RA configuration, with their tab. */
const RA_CONFIG_LIVE_EVENTS: Record<string, 'past-disasters'> = {
  dibi_settings_updated: 'past-disasters',
  dibi_imported: 'past-disasters',
  outbreak_settings_updated: 'past-disasters',
  air_quality_settings_updated: 'past-disasters',
  weather_settings_updated: 'past-disasters',
  waqi_settings_updated: 'past-disasters',
  gdelt_settings_updated: 'past-disasters',
  mediacloud_settings_updated: 'past-disasters',
  firms_settings_updated: 'past-disasters',
  gdacs_settings_updated: 'past-disasters',
  sites_events_settings_updated: 'past-disasters',
  nearby_emergency_settings_updated: 'past-disasters',
}

/** One line on what an RA action did, e.g. "Changed address, postal code" or "4 → 5 rows". */
export function raActivityDetail(row: AuditEvent): string {
  const detail = (row.detail ?? {}) as Record<string, unknown>
  const action = row.event.replace(/^ra\./, '')
  const parts: string[] = []
  if (Array.isArray(detail.fields) && detail.fields.length) parts.push(`Changed ${detail.fields.map((field) => raField(String(field))).join(', ')}`)
  if (Array.isArray(detail.signers) && detail.signers.length) parts.push(`Signers of ${detail.signers.map((step) => String(step).replaceAll('_', ' ')).join(', ')}`)
  if (typeof detail.rows === 'number') parts.push(`${detail.before ?? 0} → ${detail.rows} ${detail.rows === 1 ? 'row' : 'rows'}`)
  if (Array.isArray(detail.hazards) && detail.hazards.length) parts.push(`${detail.hazards.length} ${detail.hazards.length === 1 ? 'hazard' : 'hazards'}: ${detail.hazards.join(', ')}`)
  if (action === 'assessment_created' && detail.reason) parts.push(String(detail.reason).replaceAll('_', ' ').replace(/^\w/, (c) => c.toUpperCase()))
  if (action === 'comment_added' && typeof detail.tab === 'string') parts.push(`On ${RA_COMMENT_TABS.find((item) => item.value === detail.tab)?.label ?? detail.tab}`)
  if (detail.step) parts.push(`Step ${String(detail.step).replaceAll('_', ' ')}`)
  if (action === 'step_settings_changed' && Array.isArray(detail.comments_all_tabs)) parts.push(detail.comments_all_tabs[1] ? 'Comments on every tab: on' : 'Comments on every tab: off')
  if (detail.final) parts.push('Final')
  if (action === 'signer_changed' && (detail.from || detail.to)) parts.push(`${detail.from ?? '—'} → ${detail.to ?? '—'}`)
  if (action === 'approved_on_behalf' && detail.signer) parts.push(`for ${detail.signer}`)
  if (detail.task) parts.push(detail.task === 'deactivate' ? 'Make inactive' : detail.task === 'declare' ? 'Disaster or incident' : 'New')
  if (detail.waited) parts.push(`waited ${detail.waited}`)
  if (action === 'building_approval_requested' && detail.action) parts.push(detail.action === 'deactivate' ? 'Make inactive' : detail.again ? 'Sent again' : 'New')
  if (Array.isArray(detail.changes) && detail.changes.length) parts.push(detail.changes.join('. '))
  for (const key of action === 'assessment_created' ? ['comment', 'note'] : ['comment', 'note', 'reason']) {
    if (typeof detail[key] === 'string' && detail[key]) parts.push(`“${detail[key]}”`)
  }
  if (action === 'settings_updated' && detail.changed && typeof detail.changed === 'object') parts.push(`Changed ${Object.keys(detail.changed).map(raField).join(', ')}`)
  if (action.startsWith('window_exception_')) {
    parts.push(`${RA_MODULES[detail.kind === 'branch' ? 'branch' : 'head_office'].title}: ${detail.reason_label ?? detail.reason ?? ''}`)
    if (typeof detail.ends_on === 'string') parts.push(`open until ${formatDate(detail.ends_on)}`)
  }
  if (action === 'window_transition' && typeof detail.drafts === 'number') {
    parts.push(`${detail.drafts} ${detail.drafts === 1 ? 'draft' : 'drafts'} may change until ${formatDate(detail.until as string)}`)
  }
  if (action === 'assessment_period_updated' && detail.changed && typeof detail.changed === 'object') {
    parts.push(`${RA_MODULES[detail.kind === 'branch' ? 'branch' : 'head_office'].title}: changed ${Object.keys(detail.changed).map(raField).join(', ')}`)
  }
  if (action.startsWith('config_diagram_') && typeof detail.diagram === 'string' && detail.diagram in RA_DIAGRAMS) {
    parts.push(`${RA_MODULES[detail.kind === 'branch' ? 'branch' : 'head_office'].title}: ${RA_DIAGRAMS[detail.diagram as RaDiagram].label}`)
    if (action === 'config_diagram_updated' && typeof detail.filename === 'string') parts.push(detail.filename)
  }
  return parts.join(' · ')
}

// --- BIANCA activity (Administration > Audit log > BIANCA activity) -----------------------

export const BIANCA_ACTIVITY: Record<string, { label: string, icon: string, tone: ActivityTone }> = {
  'created': { label: 'Created BIA draft', icon: 'i-lucide-file-plus', tone: 'primary' },
  'updated': { label: 'Updated BIA assessment data', icon: 'i-lucide-pencil', tone: 'neutral' },
  'uploaded': { label: 'Uploaded BIA Excel workbook', icon: 'i-lucide-file-up', tone: 'neutral' },
  'deleted': { label: 'Deleted BIA assessment', icon: 'i-lucide-trash-2', tone: 'warning' },
  'attached': { label: 'Attached organization structure', icon: 'i-lucide-paperclip', tone: 'neutral' },
  'detached': { label: 'Removed organization structure', icon: 'i-lucide-paperclip', tone: 'neutral' },
  'comment_added': { label: 'Added review comment', icon: 'i-lucide-message-square', tone: 'neutral' },
  'submitted': { label: 'Submitted BIA for approval', icon: 'i-lucide-send', tone: 'info' },
  'approved': { label: 'Approved sign-off step', icon: 'i-lucide-circle-check', tone: 'success' },
  'email_approved': { label: 'Approved sign-off step via email', icon: 'i-lucide-mail-check', tone: 'success' },
  'rejected': { label: 'Returned BIA for revision', icon: 'i-lucide-undo-2', tone: 'warning' },
  'email_rejected': { label: 'Returned BIA for revision via email', icon: 'i-lucide-undo-2', tone: 'warning' },
  'finalised': { label: 'Completed final BIA approval', icon: 'i-lucide-badge-check', tone: 'success' },
  'reassigned': { label: 'Reassigned sign-off step', icon: 'i-lucide-user-round-cog', tone: 'warning' },
  'approved_on_behalf': { label: 'Approved sign-off step on behalf', icon: 'i-lucide-badge-check', tone: 'warning' },
  'nudged': { label: 'Sent manual sign-off reminder', icon: 'i-lucide-bell-ring', tone: 'info' },
  'approval_nudged': { label: 'Sent manual sign-off reminder', icon: 'i-lucide-bell-ring', tone: 'info' },
  'reminded': { label: 'Sent automatic sign-off reminder', icon: 'i-lucide-bell', tone: 'neutral' },
  'escalated': { label: 'Escalated overdue sign-off', icon: 'i-lucide-siren', tone: 'error' },
  'approval_escalated': { label: 'Escalated overdue sign-off', icon: 'i-lucide-siren', tone: 'error' },
  'email_failed': { label: 'Failed to send notification email', icon: 'i-lucide-mail-x', tone: 'error' },
  'renewal_notice': { label: 'Sent annual renewal notice', icon: 'i-lucide-calendar-clock', tone: 'neutral' },
  'renewal_nudged': { label: 'Sent manual renewal reminder', icon: 'i-lucide-bell-ring', tone: 'info' },
  'renewal_started': { label: 'Started annual renewal draft', icon: 'i-lucide-refresh-cw', tone: 'primary' },
  'renewal_created': { label: 'Created annual renewal draft', icon: 'i-lucide-refresh-cw', tone: 'neutral' },
  'workbook_exported': { label: 'Exported BIA Excel workbook', icon: 'i-lucide-file-spreadsheet', tone: 'neutral' },
  'report_downloaded': { label: 'Downloaded BIA PDF report', icon: 'i-lucide-file-down', tone: 'neutral' },
  'section_exported': { label: 'Exported monitoring section', icon: 'i-lucide-file-spreadsheet', tone: 'neutral' },
  'monitoring_exported': { label: 'Exported monitoring workbook', icon: 'i-lucide-file-spreadsheet', tone: 'neutral' },
  'settings_updated': { label: 'Updated reminder & escalation settings', icon: 'i-lucide-sliders-horizontal', tone: 'neutral' },
  'email_templates_updated': { label: 'Updated BIA email templates', icon: 'i-lucide-mails', tone: 'neutral' },
  'bcm_role.create': { label: 'Assigned operational BCM role', icon: 'i-lucide-user-plus', tone: 'primary' },
  'bcm_role.update': { label: 'Updated operational BCM role', icon: 'i-lucide-user-round-cog', tone: 'neutral' },
}

export const BIANCA_ACTIVITY_GROUPS = [
  { label: 'All BIA activity', value: 'all' },
  { label: 'Assessments & edits', value: 'assessments' },
  { label: 'Sign-off & approvals', value: 'signoff' },
  { label: 'Reminders & renewals', value: 'reminders' },
  { label: 'Exports & reports', value: 'exports' },
  { label: 'Settings & BCM roles', value: 'settings' },
]

export const BIANCA_ACTIVITY_STATUSES = [
  { label: 'All statuses', value: 'all' },
  { label: 'Success', value: 'success' },
  { label: 'Failed', value: 'failed' },
  { label: 'Status changes', value: 'changed' },
  { label: 'Draft', value: 'draft' },
  { label: 'Returned for changes', value: 'returned' },
  { label: 'In approval', value: 'in_approval' },
  { label: 'Final', value: 'final' },
  { label: 'Deleted', value: 'deleted' },
]

const BIANCA_ACTIVITY_STATUS_LABELS: Record<string, string> = {
  draft: 'Draft',
  returned: 'Returned for changes',
  in_approval: 'In approval',
  final: 'Final',
  deleted: 'Deleted',
  cancelled: 'Cancelled',
}

function formatBiancaAuditStatus(value: unknown): string {
  const key = String(value)
  return BIANCA_ACTIVITY_STATUS_LABELS[key] ?? key.replaceAll('_', ' ')
}

export type BiancaAuditOutcomeKey = 'success' | 'failed'

export const biancaAuditOutcome = defineStatusScale<BiancaAuditOutcomeKey>({
  success: { label: 'Success', color: 'success', icon: 'i-lucide-circle-check' },
  failed: { label: 'Failed', color: 'error', icon: 'i-lucide-circle-x' },
})

export function biancaActivityOutcome(row: AuditEvent): BiancaAuditOutcomeKey {
  const action = row.event.replace(/^bianca\./, '')
  const detail = (row.detail ?? {}) as Record<string, unknown>
  if (detail.outcome === 'failed' || detail.failed === true || action === 'email_failed' || action.endsWith('_failed')) {
    return 'failed'
  }
  return 'success'
}

const BIANCA_TASK_SECTION_NAMES: Record<string, string> = {
  signoff: 'Sign-off Page',
  ra: 'Risk Assessment Questionnaire',
  functions: 'Business Functions',
  approval: 'Approval Template',
}

export function biancaActivityTask(row: AuditEvent): string {
  const action = row.event.replace(/^bianca\./, '')
  const detail = (row.detail ?? {}) as Record<string, unknown>
  const role = typeof detail.role === 'string' && detail.role ? formatBiancaRole(detail.role) : null

  if (action === 'created') return 'BIA Assessment Creation'
  if (action === 'uploaded') return 'BIA Workbook Import'
  if (action === 'updated') {
    if (Array.isArray(detail.sections) && detail.sections.length === 1) {
      const sec = String(detail.sections[0])
      return `BIA Assessment Update — ${BIANCA_TASK_SECTION_NAMES[sec] ?? sec}`
    }
    return 'BIA Assessment Update'
  }
  if (action === 'deleted') return 'BIA Assessment Deletion'
  if (action === 'attached' || action === 'detached') return 'Organization Structure Attachment'
  if (action === 'comment_added') {
    if (typeof detail.tab === 'string' && detail.tab) {
      return `Assessment Review Commentary — ${BIANCA_TASK_SECTION_NAMES[detail.tab] ?? formatBiancaRole(detail.tab)}`
    }
    return role ? `Assessment Review Commentary — ${role}` : 'Assessment Review Commentary'
  }
  if (action === 'submitted') return 'Sign-off Workflow Submission'
  if (action === 'finalised') return 'Final Approval Completion'
  if (action === 'approved' || action === 'email_approved') {
    return role ? `Approval Sign-off — ${role}` : 'Approval Sign-off Review'
  }
  if (action === 'rejected' || action === 'email_rejected') {
    return role ? `Revision Return Review — ${role}` : 'Revision Return Review'
  }
  if (action === 'reassigned') {
    return role ? `Signer Reassignment — ${role}` : 'Signer Reassignment'
  }
  if (action === 'approved_on_behalf') {
    return role ? `On-Behalf Approval — ${role}` : 'On-Behalf Approval'
  }
  if (action === 'nudged' || action === 'approval_nudged') {
    return role ? `Manual Approval Reminder — ${role}` : 'Manual Approval Reminder'
  }
  if (action === 'reminded') {
    return role ? `Scheduled Approval Reminder — ${role}` : 'Scheduled Approval Reminder'
  }
  if (action === 'escalation_notice' || action === 'escalated' || action === 'approval_escalated') {
    return role ? `Approval Escalation Notice — ${role}` : 'Approval Escalation Notice'
  }
  if (action === 'email_failed') {
    return role ? `Email Notification Delivery — ${role}` : 'Email Notification Delivery'
  }
  if (action === 'renewal_notice') return 'Annual Review Notice Delivery'
  if (action === 'renewal_nudged') return 'Manual Annual Renewal Reminder'
  if (action === 'renewal_started' || action === 'renewal_created') return 'Annual BIA Renewal Initiation'
  if (action === 'workbook_exported') return 'BIA Workbook Export'
  if (action === 'report_downloaded') return 'BIA PDF Report Generation'
  if (action === 'section_exported') return 'Monitoring Section Export'
  if (action === 'monitoring_exported') return 'Monitoring Register Export'
  if (action === 'settings_updated') return 'Reminder & Escalation Configuration'
  if (action === 'email_templates_updated') return 'Email Template Configuration'
  if (action.startsWith('bcm_role.')) return 'Operational BCM Role Management'
  return 'BIA Assessment Activity'
}

export function biancaActivity(event: string) {
  const action = event.replace(/^bianca\./, '')
  return BIANCA_ACTIVITY[action] ?? { label: action.replaceAll('_', ' '), icon: 'i-lucide-dot', tone: 'neutral' as const }
}

const BIANCA_SECTION_NAMES: Record<string, string> = {
  signoff: 'Sign off page',
  ra: 'RA questionnaire',
  functions: 'Business functions',
  approval: 'Approval template',
}

const BIANCA_ROLE_NAMES: Record<string, string> = {
  bcm_coordinator: 'BCM Coordinator',
  group_head: 'Group Head',
  head_of: 'Head Of',
  bcm_head: 'BCM Head',
  bcm_admin: 'BCM Admin',
  prepared_by: 'Prepared By',
  acknowledged_by_group: 'Acknowledged By Group',
  approved_by: 'Approved By',
  received_by_bcm: 'Received By BCM',
}

const BIANCA_ACRONYMS = new Set(['bcm', 'bia', 'ra', 'it', 'rtf', 'imt', 'mtd', 'rto', 'sla'])

function formatBiancaRole(role: string): string {
  const key = role.trim().toLowerCase()
  if (BIANCA_ROLE_NAMES[key]) return BIANCA_ROLE_NAMES[key]
  return key
    .split(/[_\s]+/)
    .filter(Boolean)
    .map((word) => (BIANCA_ACRONYMS.has(word) ? word.toUpperCase() : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(' ')
}

export function biancaActivityRecord(row: AuditEvent): { label: string, ref: string | null, to: string | null } {
  const detail = (row.detail ?? {}) as Record<string, unknown>
  const orgGroup = (detail.org_group as string | undefined) ?? (detail.group as string | undefined) ?? null
  const ref = (detail.ref_no as string | undefined) ?? null
  if (row.target_type === 'bianca_assessments' && row.target_id) {
    return {
      label: orgGroup ?? `BIA #${row.target_id}`,
      ref,
      to: row.event === 'bianca.deleted' ? null : `/bianca/monitoring/${row.target_id}`,
    }
  }
  if (row.event.startsWith('bianca.settings')) {
    return { label: 'BIA reminder settings', ref: null, to: '/admin/bianca-config?tab=reminders' }
  }
  if (row.event === 'bianca.email_templates_updated') {
    return { label: 'BIA email templates', ref: null, to: '/admin/bianca-config?tab=email-templates' }
  }
  if (row.event.startsWith('bianca.bcm_role')) {
    return { label: 'Operational BCM roles', ref: null, to: '/admin/master-data/bcm-roles' }
  }
  if (row.event === 'bianca.monitoring_exported') {
    return { label: 'BIA Monitoring', ref: null, to: '/bianca/monitoring' }
  }
  return { label: orgGroup ?? 'BIA', ref, to: null }
}

export function biancaActivityFailureReason(row: AuditEvent): string | null {
  const detail = (row.detail ?? {}) as Record<string, unknown>
  for (const key of ['error', 'reason', 'last_error', 'message'] as const) {
    const val = detail[key]
    if (typeof val === 'string' && val.trim()) return val.trim()
  }
  if (biancaActivityOutcome(row) === 'failed') {
    return 'Action failed without a specific error detail.'
  }
  return null
}

export function biancaActivityDetail(row: AuditEvent, options?: { includeFailure?: boolean }): string {
  const detail = (row.detail ?? {}) as Record<string, unknown>
  const action = row.event.replace(/^bianca\./, '')
  const parts: string[] = []
  if (detail.status_from && detail.status_to) {
    parts.push(`Status ${formatBiancaAuditStatus(detail.status_from)} → ${formatBiancaAuditStatus(detail.status_to)}`)
  } else if (detail.status_to) {
    parts.push(`Status: ${formatBiancaAuditStatus(detail.status_to)}`)
  }
  if (Array.isArray(detail.sections) && detail.sections.length) {
    parts.push(`Sections changed: ${detail.sections.map((s) => BIANCA_SECTION_NAMES[String(s)] ?? String(s)).join(', ')}`)
  }
  if (detail.category_from && detail.category_to) parts.push(`Risk category: ${detail.category_from} → ${detail.category_to}`)
  else if (detail.category_to) parts.push(`Risk category: ${detail.category_to}`)
  if (typeof detail.role === 'string' && detail.role) {
    const roleLabel = formatBiancaRole(detail.role)
    parts.push(action === 'submitted' ? `Next signer: ${roleLabel}` : `Step: ${roleLabel}`)
  }
  if (action === 'reassigned' && (detail.from_name || detail.to_name)) {
    parts.push(`Signer changed: ${detail.from_name ?? '—'} → ${detail.to_name ?? '—'}`)
  } else if (detail.to_name) {
    parts.push(`Sent to ${detail.to_name}`)
  }
  if (detail.approver) parts.push(`On behalf of ${detail.approver}`)
  if (detail.attachment_name) parts.push(`Evidence: ${detail.attachment_name}`)
  if (detail.filename) parts.push(String(detail.filename))
  if (detail.section) parts.push(`Section: ${BIANCA_SECTION_NAMES[String(detail.section)] ?? String(detail.section)}`)
  if (detail.tab && (action === 'comment_added' || action === 'monitoring_exported')) parts.push(`Tab: ${detail.tab}`)
  if (detail.renewal_of) parts.push(`Renews ${detail.renewal_of}`)
  if (detail.draft_ref) parts.push(`Draft ${detail.draft_ref}`)
  if (typeof detail.working_days === 'number') parts.push(`${detail.working_days} working days waiting`)
  if (typeof detail.days_left === 'number') {
    parts.push(detail.days_left < 0 ? `${-detail.days_left} days overdue` : `${detail.days_left} days left`)
  } else if (detail.kind === 'overdue') {
    parts.push('Overdue annual review')
  }
  if (typeof detail.renewal_date === 'string' && detail.renewal_date) parts.push(`Due ${detail.renewal_date}`)
  if (detail.via === 'email' && !action.startsWith('email_')) parts.push('Via email')
  if (detail.note) parts.push(`“${detail.note}”`)
  if (options?.includeFailure !== false) {
    const failureReason = biancaActivityFailureReason(row)
    if (failureReason) parts.push(`Reason: ${failureReason}`)
  }
  return parts.join(' · ')
}

export function biancaAuditExportUrl(
  format: 'xlsx' | 'pdf',
  filters: {
    assessment_id?: number
    group?: string
    status?: string
    event?: string
    q?: string
    from?: string
    to?: string
  },
) {
  const query = new URLSearchParams({ kind: 'bianca' })
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== '') query.set(key, String(value))
  }
  return `/api/admin/audit/events.${format}?${query.toString()}`
}

// --- BCP activity (Administration > Audit log > BCP activity) -----------------------------

export const BCP_ACTIVITY: Record<string, { label: string, icon: string, tone: ActivityTone }> = {
  created: { label: 'Created BCP', icon: 'i-lucide-file-plus', tone: 'primary' },
  saved: { label: 'Saved BCP tab', icon: 'i-lucide-pencil', tone: 'neutral' },
  function_removed: { label: 'Removed business function', icon: 'i-lucide-trash-2', tone: 'warning' },
  attachment_added: { label: 'Uploaded attachment', icon: 'i-lucide-paperclip', tone: 'neutral' },
  attachment_removed: { label: 'Removed attachment', icon: 'i-lucide-trash-2', tone: 'warning' },
  image_added: { label: 'Uploaded diagram/image', icon: 'i-lucide-file-up', tone: 'neutral' },
  image_removed: { label: 'Removed diagram/image', icon: 'i-lucide-trash-2', tone: 'warning' },
  template_filled: { label: 'Filled template tabs', icon: 'i-lucide-wand-sparkles', tone: 'info' },
  synced: { label: 'Synced with BIA', icon: 'i-lucide-refresh-cw', tone: 'info' },
  moved_version: { label: 'Moved configuration version', icon: 'i-lucide-rotate-ccw', tone: 'info' },
  invalidated: { label: 'Invalidated', icon: 'i-lucide-circle-x', tone: 'error' },
  submitted: { label: 'Submitted for approval', icon: 'i-lucide-send', tone: 'info' },
  approved: { label: 'Approved step', icon: 'i-lucide-circle-check', tone: 'success' },
  rejected: { label: 'Returned for changes', icon: 'i-lucide-undo-2', tone: 'warning' },
  finalised: { label: 'Final approved', icon: 'i-lucide-badge-check', tone: 'success' },
  reassigned: { label: 'Step reassigned', icon: 'i-lucide-user-round-cog', tone: 'warning' },
  approved_on_behalf: { label: 'Approved on behalf', icon: 'i-lucide-badge-check', tone: 'warning' },
  commented: { label: 'Added review comment', icon: 'i-lucide-message-square', tone: 'neutral' },
  approval_reminded: { label: 'Approval reminder sent', icon: 'i-lucide-bell-ring', tone: 'info' },
  approval_escalated: { label: 'Approval escalated', icon: 'i-lucide-siren', tone: 'error' },
  renewal_reminded: { label: 'Manual review reminder sent', icon: 'i-lucide-bell-ring', tone: 'info' },
  renewal_notice: { label: 'Review notice sent', icon: 'i-lucide-calendar-clock', tone: 'neutral' },
  exported: { label: 'Exported BCP', icon: 'i-lucide-file-spreadsheet', tone: 'neutral' },
  settings_updated: { label: 'Reminder settings changed', icon: 'i-lucide-sliders-horizontal', tone: 'neutral' },
}

export const BCP_ACTIVITY_GROUPS = [
  { label: 'All BCP activity', value: 'all' },
  { label: 'Plans & edits', value: 'plans' },
  { label: 'Sign-off & approvals', value: 'signoff' },
  { label: 'Reminders & renewals', value: 'reminders' },
  { label: 'Exports & reports', value: 'exports' },
  { label: 'Settings', value: 'settings' },
]

export function bcpActivity(event: string) {
  const action = event.replace(/^bcp\./, '')
  return BCP_ACTIVITY[action] ?? { label: action.replaceAll('_', ' '), icon: 'i-lucide-dot', tone: 'neutral' as const }
}

const BCP_SECTION_NAMES: Record<string, string> = {
  summary: 'Summary BIA',
  locations: 'Locations',
  recovery: 'Recovery strategy',
  teams: 'Crisis teams',
  staff: 'Critical staff',
  contacts: 'Contacts',
  readiness: 'Readiness',
  document: 'Document control',
}

function bcpSectionName(code: unknown) {
  const key = String(code)
  return BCP_SECTION_NAMES[key] ?? key.replaceAll('_', ' ')
}

export function bcpActivityRecord(row: AuditEvent): { label: string, ref: string | null, to: string | null } {
  const detail = (row.detail ?? {}) as Record<string, unknown>
  const orgGroup = (detail.org_group as string | undefined) ?? (detail.group as string | undefined) ?? null
  const ref = (detail.ref_no as string | undefined) ?? null
  if (row.target_type === 'bcp_plans' && row.target_id) {
    return {
      label: orgGroup ?? `BCP #${row.target_id}`,
      ref,
      to: `/bcp/monitoring/${row.target_id}`,
    }
  }
  if (row.event === 'bcp.settings_updated') {
    return { label: 'BCP reminder settings', ref: null, to: '/admin/bcp-config?tab=reminders' }
  }
  if (row.event === 'bcp.exported') {
    const view = typeof detail.view === 'string' ? detail.view : ''
    if (view.startsWith('monitoring')) return { label: 'BCP Monitoring', ref: null, to: '/bcp/monitoring' }
    if (view.startsWith('approval')) return { label: 'BCP Approval', ref: null, to: '/bcp/approval' }
    return { label: 'BCP Manage', ref: null, to: '/bcp/manage' }
  }
  return { label: orgGroup ?? 'BCP', ref, to: null }
}

export function bcpActivityDetail(row: AuditEvent): string {
  const detail = (row.detail ?? {}) as Record<string, unknown>
  const action = row.event.replace(/^bcp\./, '')
  const parts: string[] = []
  if (typeof detail.section === 'string' && detail.section) parts.push(bcpSectionName(detail.section))
  if (Array.isArray(detail.sections) && detail.sections.length) {
    parts.push(detail.sections.map(bcpSectionName).join(', '))
  }
  const tab = detail.tab_label ?? detail.tab
  if (typeof tab === 'string' && tab) parts.push(tab)
  const step = detail.title ?? detail.step
  if (typeof step === 'string' && step) parts.push(step)
  if ((action === 'reassigned' || action === 'moved_version') && (detail.from || detail.to)) {
    parts.push(`${detail.from ?? '—'} → ${detail.to ?? '—'}`)
  }
  if (typeof detail.on_behalf_of === 'string' && detail.on_behalf_of) parts.push(`For ${detail.on_behalf_of}`)
  if (action === 'synced') {
    if (detail.from_bia && detail.to_bia && detail.from_bia !== detail.to_bia) {
      parts.push(`${detail.from_bia} → ${detail.to_bia}`)
    } else if (typeof detail.to_bia === 'string' && detail.to_bia) {
      parts.push(`From ${detail.to_bia}`)
    }
    if (Array.isArray(detail.reasons) && detail.reasons.length) {
      parts.push(detail.reasons.map((r) => String(r).replaceAll('_', ' ')).join(', '))
    }
  }
  if (typeof detail.name === 'string' && detail.name) parts.push(detail.name)
  if (typeof detail.purpose === 'string' && detail.purpose) parts.push(detail.purpose.replaceAll('_', ' '))
  if (typeof detail.filename === 'string' && detail.filename) parts.push(detail.filename)
  if (typeof detail.view === 'string' && detail.view) parts.push(detail.view.replaceAll('_', ' ').replaceAll('.', ' · '))
  if (typeof detail.format === 'string' && detail.format) parts.push(detail.format.toUpperCase())
  if (typeof detail.rows === 'number') parts.push(`${detail.rows} rows`)
  if (typeof detail.working_days === 'number') parts.push(`${detail.working_days} working days waiting`)
  if (detail.auto === true) parts.push('Automatic')
  if (typeof detail.days_left === 'number') {
    parts.push(detail.days_left < 0 ? `${-detail.days_left} days overdue` : `${detail.days_left} days left`)
  } else if (detail.kind === 'overdue') {
    parts.push('Overdue')
  }
  if (typeof detail.renewal_date === 'string' && detail.renewal_date) parts.push(`Due ${detail.renewal_date}`)
  const reason = detail.reason ?? detail.note
  if (typeof reason === 'string' && reason) parts.push(`“${reason}”`)
  return parts.join(' · ')
}

export function bcpAuditExportUrl(
  format: 'xlsx' | 'pdf',
  filters: {
    plan_id?: number
    group?: string
    event?: string
    q?: string
    from?: string
    to?: string
  },
) {
  const query = new URLSearchParams({ kind: 'bcp' })
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== '') query.set(key, String(value))
  }
  return `/api/admin/audit/events.${format}?${query.toString()}`
}

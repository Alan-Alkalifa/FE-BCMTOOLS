import type { Page } from '@playwright/test'

export const ALL_PERMISSIONS = [
  'scca.access',
  'scca.create',
  'scca.view_all',
  'scca.report.download',
  'scca.monitor',
  'scca.approval.manage',
  'scca.settings.manage',
  'scca.config.view',
  'scca.config.manage',
  'scca.config.publish',
  'scca.migrate',
  'scca.window.exception',
  'scca.control_center.view',
  'sites.access',
  'ra.access',
  'ra.edit',
  'ra.manage',
  'ra_branch.access',
  'ra_branch.edit',
  'ra_branch.manage',
  'sites.disaster.declare',
  'sites.disaster.update',
  'sites.incident.declare',
  'sites.incident.update',
  'sites.approve',
  'sites.config.view',
  'sites.config.manage',
  'ra.config.view',
  'ra.config.manage',
  'ra.config.publish',
  'ra.migrate',
  'ra.window.exception',
  'ra_branch.window.exception',
  'ra.control_center.view',
  'ra_branch.control_center.view',
  'admin.users.manage',
  'admin.roles.manage',
  'admin.menus.manage',
  'admin.settings.mail',
  'admin.audit.view',
  'sites.master',
]

/** The signed-in user (GET /api/me): an Administrator unless a test says otherwise. */
export const USER = {
  id: 1,
  username: 'test@example.com',
  name: 'Test User',
  email: 'test@example.com',
  job_title: 'Engineer',
  department: 'IT',
  has_photo: false,
  roles: [{ code: 'administrator', name: 'Administrator' }],
  permissions: ALL_PERMISSIONS,
  must_change_password: false,
  csrf_token: 'csrf-test',
}

export type TestUser = typeof USER

const MENUS = [
  { code: 'home', label: 'Home', icon: 'i-lucide-house', route: '/', parent: null, permission: null },
  { code: 'scca', label: 'SCCA', icon: 'i-lucide-shield-check', route: null, parent: null, permission: null },
  { code: 'scca.monitoring', label: 'Monitoring', icon: 'i-lucide-chart-column', route: '/scca/monitoring', parent: 'scca', permission: 'scca.access' },
  { code: 'scca.manage', label: 'Manage', icon: 'i-lucide-list-checks', route: '/scca/manage', parent: 'scca', permission: 'scca.access' },
  { code: 'scca.approval', label: 'Approval', icon: 'i-lucide-badge-check', route: '/scca/approval', parent: 'scca', permission: 'scca.access' },
  { code: 'admin', label: 'Administration', icon: 'i-lucide-settings', route: null, parent: null, permission: null },
  { code: 'admin.users', label: 'Users', icon: 'i-lucide-users', route: '/admin/users', parent: 'admin', permission: 'admin.users.manage' },
  { code: 'admin.roles', label: 'Roles and permissions', icon: 'i-lucide-key-round', route: '/admin/roles', parent: 'admin', permission: 'admin.roles.manage' },
  { code: 'admin.menus', label: 'Menus', icon: 'i-lucide-panel-left', route: '/admin/menus', parent: 'admin', permission: 'admin.menus.manage' },
  { code: 'admin.mail', label: 'Email settings', icon: 'i-lucide-mail', route: '/admin/settings/email', parent: 'admin', permission: 'admin.settings.mail' },
  { code: 'admin.scca_config', label: 'SCCA configuration', icon: 'i-lucide-file-cog', route: '/admin/scca-config', parent: 'admin', permission: 'scca.config.view' },
  { code: 'admin.audit', label: 'Audit log', icon: 'i-lucide-scroll-text', route: '/admin/audit', parent: 'admin', permission: 'admin.audit.view' },
  { code: 'ra', label: 'RA HO', icon: 'i-lucide-building-2', route: null, parent: null, permission: null },
  { code: 'ra.monitoring', label: 'Monitoring', icon: 'i-lucide-chart-column', route: '/ra/monitoring', parent: 'ra', permission: 'ra.access' },
  { code: 'ra.manage', label: 'Manage', icon: 'i-lucide-list-checks', route: '/ra/manage', parent: 'ra', permission: 'ra.access' },
  { code: 'ra.approval', label: 'Approval', icon: 'i-lucide-badge-check', route: '/ra/approval', parent: 'ra', permission: 'ra.access' },
  { code: 'ra_branch', label: 'RA Branch', icon: 'i-lucide-landmark', route: null, parent: null, permission: null },
  { code: 'ra_branch.monitoring', label: 'Monitoring', icon: 'i-lucide-chart-column', route: '/ra-branch/monitoring', parent: 'ra_branch', permission: 'ra_branch.access' },
  { code: 'ra_branch.manage', label: 'Manage', icon: 'i-lucide-list-checks', route: '/ra-branch/manage', parent: 'ra_branch', permission: 'ra_branch.access' },
  { code: 'ra_branch.approval', label: 'Approval', icon: 'i-lucide-badge-check', route: '/ra-branch/approval', parent: 'ra_branch', permission: 'ra_branch.access' },
  { code: 'locations', label: 'Sites', icon: 'i-lucide-map-pinned', route: null, parent: null, permission: null },
  { code: 'locations.map', label: 'Building map', icon: 'i-lucide-map', route: '/sites/map', parent: 'locations', permission: 'sites.access' },
  { code: 'disaster', label: 'Disaster', icon: 'i-lucide-siren', route: null, parent: 'locations', permission: null },
  { code: 'disaster.monitoring', label: 'Monitoring', icon: 'i-lucide-chart-column', route: '/disasters/monitoring', parent: 'disaster', permission: 'sites.access' },
  { code: 'disaster.manage', label: 'Manage', icon: 'i-lucide-list-checks', route: '/disasters', parent: 'disaster', permission: 'sites.access' },
  { code: 'disaster.approval', label: 'Approval', icon: 'i-lucide-badge-check', route: '/disasters/approval', parent: 'disaster', permission: 'sites.access' },
  { code: 'disaster.guidebook', label: 'Guidebook', icon: 'i-lucide-book-marked', route: '/disasters/guidebook', parent: 'disaster', permission: 'sites.access' },
  { code: 'incident', label: 'Incident', icon: 'i-lucide-triangle-alert', route: null, parent: 'locations', permission: null },
  { code: 'incident.monitoring', label: 'Monitoring', icon: 'i-lucide-chart-column', route: '/incidents/monitoring', parent: 'incident', permission: 'sites.access' },
  { code: 'incident.manage', label: 'Manage', icon: 'i-lucide-list-checks', route: '/incidents', parent: 'incident', permission: 'sites.access' },
  { code: 'incident.approval', label: 'Approval', icon: 'i-lucide-badge-check', route: '/incidents/approval', parent: 'incident', permission: 'sites.access' },
  // Added last so the other menus keep their ids (the menu admin tests use them).
  { code: 'admin.ra_config', label: 'RA configuration', icon: 'i-lucide-file-cog', route: '/admin/ra-config', parent: 'admin', permission: 'ra.config.view' },
  { code: 'tasks', label: 'Task Management', icon: 'i-lucide-list-todo', route: '/tasks', parent: null, permission: 'scca.access' },
  { code: 'masterdata.building', label: 'Master building', icon: 'i-lucide-building', route: '/masterdata/masterbuilding', parent: 'admin.masterdata', permission: 'sites.master' },
  { code: 'incident.guidebook', label: 'Guidebook', icon: 'i-lucide-book-marked', route: '/incidents/guidebook', parent: 'incident', permission: 'sites.access' },
  { code: 'admin.sites_config', label: 'Sites configuration', icon: 'i-lucide-map-pinned', route: '/admin/sites-config', parent: 'admin', permission: 'sites.config.view' },
  { code: 'admin.ra_migration', label: 'RA migration', icon: 'i-lucide-file-up', route: '/admin/ra-migration', parent: 'admin', permission: 'ra.migrate' },
  { code: 'admin.masterdata', label: 'Master data', icon: 'i-lucide-database', route: null, parent: 'admin', permission: null },
  { code: 'masterdata.mtd', label: 'Master MTD', icon: 'i-lucide-timer', route: '/masterdata/mtd', parent: 'admin.masterdata', permission: 'masterdata.mtd.view' },
  // Administration > BIA configuration: a group with a submenu per tab of the page.
  { code: 'admin.bianca-config', label: 'BIA configuration', icon: 'i-lucide-file-cog', route: null, parent: 'admin', permission: null },
  { code: 'bianca_config.versions', label: 'Versions', icon: 'i-lucide-git-branch', route: '/admin/bianca-config?tab=versions', parent: 'admin.bianca-config', permission: 'bianca.config.view' },
  { code: 'bianca_config.personnel', label: 'Personnel levels', icon: 'i-lucide-users', route: '/admin/bianca-config?tab=personnel', parent: 'admin.bianca-config', permission: 'bianca.config.view' },
  { code: 'bianca_config.lists', label: 'Lists', icon: 'i-lucide-list', route: '/admin/bianca-config?tab=lists', parent: 'admin.bianca-config', permission: 'bianca.config.view' },
  { code: 'bianca_config.impact', label: 'Impact and MTD', icon: 'i-lucide-calculator', route: '/admin/bianca-config?tab=impact', parent: 'admin.bianca-config', permission: 'bianca.config.view' },
  { code: 'bianca_config.locations', label: 'Office location types', icon: 'i-lucide-map-pin', route: '/admin/bianca-config?tab=locations', parent: 'admin.bianca-config', permission: 'bianca.config.view' },
  { code: 'bianca_config.guides', label: 'Guides and statements', icon: 'i-lucide-list-checks', route: '/admin/bianca-config?tab=guides', parent: 'admin.bianca-config', permission: 'bianca.config.view' },
  { code: 'bianca_config.steps', label: 'Approval template', icon: 'i-lucide-signature', route: '/admin/bianca-config?tab=steps', parent: 'admin.bianca-config', permission: 'bianca.config.view' },
  { code: 'bianca_config.reminders', label: 'Reminders and escalation', icon: 'i-lucide-bell-ring', route: '/admin/bianca-config?tab=reminders', parent: 'admin.bianca-config', permission: 'bianca.approval.manage' },
  { code: 'bianca_config.changes', label: 'Changes', icon: 'i-lucide-git-compare', route: '/admin/bianca-config?tab=changes', parent: 'admin.bianca-config', permission: 'bianca.config.view' },
  { code: 'admin.bcp-config', label: 'BCP configuration', icon: 'i-lucide-file-cog', route: null, parent: 'admin', permission: null },
  { code: 'bcp_config.versions', label: 'Versions', icon: 'i-lucide-git-branch', route: '/admin/bcp-config?tab=versions', parent: 'admin.bcp-config', permission: 'bcp.config.view' },
  { code: 'bcp_config.scope', label: 'Scope and triggers', icon: 'i-lucide-target', route: '/admin/bcp-config?tab=scope', parent: 'admin.bcp-config', permission: 'bcp.config.view' },
  { code: 'bcp_config.text', label: 'Standard text', icon: 'i-lucide-file-text', route: '/admin/bcp-config?tab=text', parent: 'admin.bcp-config', permission: 'bcp.config.view' },
  { code: 'bcp_config.glossary', label: 'Glossary', icon: 'i-lucide-book-open', route: '/admin/bcp-config?tab=glossary', parent: 'admin.bcp-config', permission: 'bcp.config.view' },
  { code: 'bcp_config.teams', label: 'Crisis teams', icon: 'i-lucide-users', route: '/admin/bcp-config?tab=teams', parent: 'admin.bcp-config', permission: 'bcp.config.view' },
  { code: 'bcp_config.lod', label: 'Level of disruption', icon: 'i-lucide-siren', route: '/admin/bcp-config?tab=lod', parent: 'admin.bcp-config', permission: 'bcp.config.view' },
  { code: 'bcp_config.workaround', label: 'Workaround conditions', icon: 'i-lucide-route', route: '/admin/bcp-config?tab=workaround', parent: 'admin.bcp-config', permission: 'bcp.config.view' },
  { code: 'bcp_config.contacts', label: 'Contacts and checklists', icon: 'i-lucide-contact', route: '/admin/bcp-config?tab=contacts', parent: 'admin.bcp-config', permission: 'bcp.config.view' },
  { code: 'bcp_config.steps', label: 'Approval template', icon: 'i-lucide-signature', route: '/admin/bcp-config?tab=steps', parent: 'admin.bcp-config', permission: 'bcp.config.view' },
  { code: 'bcp_config.rules', label: 'Document rules', icon: 'i-lucide-settings-2', route: '/admin/bcp-config?tab=rules', parent: 'admin.bcp-config', permission: 'bcp.config.view' },
  { code: 'bcp_config.changes', label: 'Changes', icon: 'i-lucide-git-compare', route: '/admin/bcp-config?tab=changes', parent: 'admin.bcp-config', permission: 'bcp.config.view' },
  { code: 'masterdata.bcp_scenario', label: 'BCP scenario and procedure', icon: 'i-lucide-route', route: '/masterdata/bcp-scenarios', parent: 'admin.masterdata', permission: 'masterdata.bcp_scenario.view' },
  { code: 'bcp', label: 'BCP', icon: 'i-lucide-life-buoy', route: null, parent: null, permission: null },
  { code: 'bcp.manage', label: 'Manage', icon: 'i-lucide-list-checks', route: '/bcp/manage', parent: 'bcp', permission: 'bcp.access' },
  // Added last so the ids of the menus above stay as the menu tests expect.
  { code: 'scca.control_center', label: 'BCM Control Center', icon: 'i-lucide-layout-dashboard', route: '/scca/control-center', parent: 'scca', permission: 'scca.control_center.view' },
  { code: 'ra.control_center', label: 'BCM Control Center', icon: 'i-lucide-layout-dashboard', route: '/ra/control-center', parent: 'ra', permission: 'ra.control_center.view' },
  { code: 'ra_branch.control_center', label: 'BCM Control Center', icon: 'i-lucide-layout-dashboard', route: '/ra-branch/control-center', parent: 'ra_branch', permission: 'ra_branch.control_center.view' },
  // Master data › Historical data (2026-12-15); last, so the ids of the items above stay.
  { code: 'masterdata.hazards', label: 'Master hazard', icon: 'i-lucide-triangle-alert', route: '/masterdata/hazards', parent: 'admin.masterdata', permission: 'ra.config.view' },
  { code: 'masterdata.historical_data', label: 'Historical data', icon: 'i-lucide-history', route: '/masterdata/historical-data', parent: 'admin.masterdata', permission: 'ra.config.view' },
] as const

/** GET /api/me/menu for these permissions, built the way the backend builds it. */
export function menuFor(permissions: string[]) {
  // As the backend: the Sites menus have their own permission (sites.access).
  // Task Management spans every module: any module's access opens it.
  const anyModule = ['scca.access', 'ra.access', 'ra_branch.access'].some((code) => permissions.includes(code))
  const visible = MENUS.filter((m) => !m.permission || permissions.includes(m.permission)
    || (m.code === 'tasks' && anyModule))
  const node = (m: (typeof MENUS)[number], id: number) => ({
    id,
    code: m.code,
    label: m.label,
    icon: m.icon,
    route: m.route,
    children: visible
      .filter((child) => child.parent === m.code)
      .map((child) => node(child, MENUS.indexOf(child) + 1))
      .filter((child): boolean => child.route !== null || child.children.length > 0),
  })
  // Administration comes last, as its sort order (90) puts it after Task Management (60).
  return visible
    .filter((m) => m.parent === null)
    .sort((a, b) => Number(a.code === 'admin') - Number(b.code === 'admin'))
    .map((m) => node(m, MENUS.indexOf(m) + 1))
    .filter((n) => n.route !== null || n.children.length > 0)
}

export const ADMIN_MENU = MENUS

/** Mock the signed-in user and their menu. */
export async function signIn(page: Page, user: Partial<TestUser> = {}) {
  const me = { ...USER, ...user }
  await page.route('**/api/me', (route) => route.fulfill({ json: me }))
  await page.route('**/api/me/menu', (route) => route.fulfill({ json: { items: menuFor(me.permissions) } }))
  return me
}

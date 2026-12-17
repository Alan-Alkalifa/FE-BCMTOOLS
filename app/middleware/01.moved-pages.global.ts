/**
 * Old links to settings that changed pages:
 * - Sites configuration's Past disasters and Emergency places moved to RA configuration: the old
 *   link opens the tab there, with the rest of the query.
 * - RA configuration's Disaster or incident and Earthquakes tabs (their first home, before Sites
 *   configuration) open Sites configuration.
 * - SCCA > Approval's BCM board (`?tab=board`) is a tab of SCCA > BCM Control Center
 *   (10 Dec 2026): the old link opens it there, with the board's filters. RA HO's and RA
 *   Branch's (`/ra/approval?tab=board`, `/ra-branch/approval?tab=board`) open their module's
 *   BCM Control Center (11 Dec 2026), and BIA > Approval's (`/bianca/approval?tab=board`)
 *   BIA's (14 Dec 2026).
 * - Master data > Master hazard is Data sources of RA configuration > Hazards and guides.
 * It runs before the sign-in and permission check (auth.global.ts), so someone who holds only
 * the RA configuration permission isn't sent to Forbidden by the old page's permission. The
 * targets are fixed here: nothing in the link decides where it goes.
 */
export default defineNuxtRouteMiddleware((to) => {
  const tab = typeof to.query.tab === 'string' ? to.query.tab : ''
  const path = to.path.replace(/\/+$/, '')
  if (path === '/masterdata/hazards') {
    return navigateTo({ path: RA_CONFIG_PATH, query: { tab: 'hazards', item: 'sources' } }, { replace: true })
  }
  if (path === SITES_CONFIG_PATH && (SITES_CONFIG_MOVED_TABS as readonly string[]).includes(tab)) {
    return navigateTo({ path: RA_CONFIG_PATH, query: to.query, hash: to.hash }, { replace: true })
  }
  if (path === RA_CONFIG_PATH && (SITES_CONFIG_TABS as readonly string[]).includes(tab)) {
    return navigateTo({ path: SITES_CONFIG_PATH, query: { tab } }, { replace: true })
  }
  if (path === SCCA_SECTIONS.approval.to && tab === 'board') {
    return navigateTo({ path: SCCA_CONTROL_CENTER_PATH, query: to.query, hash: to.hash }, { replace: true })
  }
  if (path === '/bianca/approval' && tab === 'board') {
    return navigateTo({ path: BIANCA_CONTROL_CENTER_PATH, query: to.query, hash: to.hash }, { replace: true })
  }
  if (tab === 'board') {
    const kind = path === '/ra/approval' ? 'head_office' : path === '/ra-branch/approval' ? 'branch' : null
    if (kind) return navigateTo({ path: raControlCenterPath(kind), query: to.query, hash: to.hash }, { replace: true })
  }
})

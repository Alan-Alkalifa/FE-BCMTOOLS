import { expect, test, type Page } from '@playwright/test'
import { signIn } from '../fixtures/auth'
import { hazardTypes } from '../fixtures/ra'

test.setTimeout(90_000)

type Call = { method: string, path: string, body: unknown }

/** Administration > Sites configuration: GET and PUT /api/admin/sites-config/* answered from
 *  state, every call kept. */
async function mockSitesConfig(page: Page, permissions?: string[]) {
  await signIn(page, permissions ? { permissions } : undefined)
  const calls: Call[] = []
  // Sites configuration > Earthquakes (BMKG).
  let bmkg = { enabled: true, min_magnitude: 5, polled_at: '2026-11-06T06:44:00Z', poll_error: null, stale: false }
  await page.route(/\/api\/ra\/hazard-types/, (route) => route.fulfill({ json: { items: [
    { code: 'H01', no: 1, short_name: 'Banjir/ Banjir Bandang', name: 'Banjir/ Banjir Bandang', category: null, type: 'disaster', default_type: 'disaster' },
    { code: 'H06', no: 6, short_name: 'Cuaca ekstrem', name: 'Cuaca ekstrem', category: null, type: 'disaster', default_type: 'disaster' },
    { code: 'H09', no: 9, short_name: 'Kebakaran dalam skala besar', name: 'Kebakaran dalam skala besar', category: null, type: 'disaster', default_type: 'disaster' },
    { code: 'H10', no: 10, short_name: 'Kabut/Kualitas udara yang buruk', name: 'Kabut / Kualitas udara yang buruk', category: null, type: 'incident', default_type: 'incident' },
    { code: 'H11', no: 11, short_name: 'Wabah Penyakit Epidemi /Pandemi', name: 'Wabah Penyakit Epidemi /Pandemi', category: null, type: 'incident', default_type: 'incident' },
    { code: 'H12', no: 12, short_name: 'Kontaminasi Air', name: 'Kontaminasi Air', category: null, type: 'incident', default_type: 'incident' },
  ], updated_at: null, updated_by: null, can_edit: true } }))
  await page.route(/\/api\/admin\/sites-config/, async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    let body: unknown
    try {
      body = request.postDataJSON()
    } catch {
      body = null
    }
    calls.push({ method: request.method(), path, body })
    if (path.endsWith('/bmkg') && request.method() === 'PUT') {
      bmkg = { ...bmkg, ...(body as object) }
      return route.fulfill({ json: bmkg })
    }
    if (path.endsWith('/bmkg')) return route.fulfill({ json: bmkg })
    return route.fulfill({ status: 404, json: { error: 'not_found' } })
  })
  return calls
}

test('Sites configuration is under Administration, apart from RA configuration', async ({ page }) => {
  await mockSitesConfig(page)
  await page.goto('/admin/sites-config')
  const nav = page.getByRole('navigation', { name: 'Main' })
  await expect(nav.getByRole('link', { name: 'Sites configuration' })).toHaveAttribute('aria-current', 'page', { timeout: 60_000 })
  await expect(page.getByRole('heading', { name: 'Sites configuration' })).toBeVisible()
  // Sites configuration is closed: exactly these two tabs. A new tab fails here (the rule is in
  // CLAUDE.md and at the top of pages/admin/sites-config.vue): new live settings go to RA
  // configuration as a live tab. The page's own tabs (the open-pages bar above has tabs too).
  await expect(page.getByRole('main').getByRole('tab')).toHaveText(['Disaster or incident', 'Earthquakes'])
  await expect(page.getByRole('main').getByRole('tab')).toHaveCount(2)
  // An old RA configuration link to one of its tabs opens it.
  await page.goto('/admin/ra-config?tab=earthquakes')
  await expect(page).toHaveURL(/\/admin\/sites-config\?tab=earthquakes$/, { timeout: 60_000 })
  await expect(page.getByRole('tab', { name: 'Earthquakes' })).toHaveAttribute('aria-selected', 'true')
})

test('without sites.config.manage the Sites configuration is read-only', async ({ page }) => {
  await mockSitesConfig(page, ['sites.access', 'sites.config.view'])
  await page.goto('/admin/sites-config?tab=earthquakes')
  await expect(page.getByTestId('bmkg-status')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('button', { name: 'Save earthquake settings' })).toHaveCount(0)
})

test('each hazard is a disaster or an incident, saved at once', async ({ page }) => {
  const calls = await mockSitesConfig(page)
  let types = hazardTypes()
  await page.route(/\/api\/ra\/hazard-types/, (route) => route.fulfill({ json: { items: types, updated_at: null, updated_by: null, can_edit: true } }))
  await page.route(/\/api\/admin\/sites-config\/hazard-types/, async (route) => {
    const body = route.request().postDataJSON() as { types: Record<string, 'disaster' | 'incident'> }
    calls.push({ method: 'PUT', path: '/api/admin/sites-config/hazard-types', body })
    types = types.map((item) => ({ ...item, type: body.types[item.code] ?? item.type }))
    await route.fulfill({ json: { types: Object.fromEntries(types.map((item) => [item.code, item.type])) } })
  })
  await page.goto('/admin/sites-config?tab=hazard-types')
  await expect(page.getByRole('tab', { name: 'Disaster or incident' })).toHaveAttribute('aria-selected', 'true', { timeout: 60_000 })
  await expect(page.getByText('9 disaster hazards, 24 incident hazards.')).toBeVisible()
  // A live setting: no version picker.
  await expect(page.getByRole('combobox', { name: 'Version' })).toHaveCount(0)
  const fire = page.getByRole('radiogroup', { name: 'H14 Kebakaran' })
  await fire.getByRole('radio', { name: 'Disaster' }).click()
  await expect(page.getByText('10 disaster hazards, 23 incident hazards.')).toBeVisible()
  await page.getByRole('button', { name: 'Save 1 change' }).click()
  await expect(page.getByText('Default: Incident')).toBeVisible()
  expect(calls.find((call) => call.path.endsWith('/hazard-types'))!.body).toEqual({ types: { H14: 'disaster' } })
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeDisabled()
})

test('earthquakes from BMKG: on or off, the minimum magnitude and the alert radius', async ({ page }) => {
  const calls = await mockSitesConfig(page)
  await page.goto('/admin/sites-config?tab=earthquakes')
  await expect(page.getByRole('tab', { name: 'Earthquakes' })).toHaveAttribute('aria-selected', 'true', { timeout: 60_000 })
  await expect(page.getByTestId('bmkg-status')).toContainText('Last read 6 Nov 2026, 13:44 WIB.')
  await expect(page.getByRole('switch', { name: 'Read BMKG' })).toBeChecked()
  // The alert radius follows the magnitude: the formula, and the radius at a few magnitudes.
  const radius = page.getByTestId('bmkg-radius')
  await expect(radius).toContainText('(M ÷ 1,01 − 0,13) km')
  await expect(radius).toContainText('M6,0 334 km')
  await expect(page.getByRole('spinbutton', { name: 'Alert radius' })).toHaveCount(0)
  await page.getByRole('spinbutton', { name: 'Minimum magnitude' }).fill('5.5')
  await page.getByRole('spinbutton', { name: 'Minimum magnitude' }).blur()
  await expect(radius).toContainText('M5,5 204 km')
  await page.getByRole('button', { name: 'Save earthquake settings' }).click()
  await expect(page.getByText('Earthquake settings saved').first()).toBeVisible()
  expect(calls.find((call) => call.method === 'PUT' && call.path.endsWith('/bmkg'))!.body).toEqual({ enabled: true, min_magnitude: 5.5 })
})

import { expect, test, type Page } from '@playwright/test'
import { signIn } from '../fixtures/auth'
import { BRANCH_ASSESSMENT_ID, mockRa } from '../fixtures/ra'

/** The RA hazard page's "Declared in Sites" part (the Sites app's disasters and incidents that
 *  affected the building) and RA configuration > Past disasters > Disasters and incidents from
 *  Sites. The API is mocked; the clock is fixed. */

test.setTimeout(90_000)
test.beforeEach(({ page }) => page.clock.setFixedTime(new Date('2026-12-04T03:00:00Z')))

const crisis = (fields: Record<string, unknown>) => ({
  source: 'sites', type: 'disaster', status: 'closed', closed_at: '2026-03-05T00:00:00Z', distance_km: 0,
  magnitude: null, url: null, crisis_id: null, ...fields,
})

const SITES = {
  enabled: true, configured: true, read_at: '2026-12-04T02:30:00Z', tried_at: '2026-12-04T02:30:00Z', failed: false,
  context_km: 25, source: 'BCM Sites',
  hazards: {
    H01: {
      events: 2, disasters: 2, incidents: 0, rating: 2, last: '2026-11-20T02:00:00Z',
      nearby: { disasters: 5, incidents: 0 },
      items: [
        crisis({ ref_no: 'DS-2026-0012', status: 'open', started_at: '2026-11-20T02:00:00Z', closed_at: null, url: 'https://sites.example.co.id/disasters/12' }),
        crisis({ ref_no: 'DS-2026-0003', started_at: '2026-03-02T02:00:00Z', distance_km: 1.25, magnitude: 5.6, source: 'bcm_tools', crisis_id: 3 }),
      ],
    },
    H17: {
      events: 1, disasters: 0, incidents: 1, rating: 1, last: '2026-06-01T00:00:00Z', nearby: { disasters: 0, incidents: 3 },
      items: [crisis({ ref_no: 'IC-2026-0007', type: 'incident', started_at: '2026-06-01T00:00:00Z', url: 'https://sites.example.co.id/incidents/7' })],
    },
    H03: { events: 0, disasters: 0, incidents: 0, rating: null, last: null, items: [], nearby: { disasters: 2, incidents: 0 } },
  },
}

async function hint(page: Page, path = '/ra/manage/1?tab=hazards&hazard=H01') {
  await page.goto(path)
  const part = page.getByTestId('sites-crises')
  await expect(part).toBeVisible({ timeout: 60_000 })
  return part
}

test('the hazard page lists the disasters that affected the building, with links to Sites', async ({ page }) => {
  await mockRa(page, { sites: SITES })
  const part = await hint(page)
  await expect(part).toContainText('This building was affected by 2 disasters of this hazard from 2017 to 2026.')
  const link = part.getByRole('link', { name: /DS-2026-0012/ })
  await expect(link).toHaveAttribute('href', 'https://sites.example.co.id/disasters/12')
  await expect(link).toHaveAttribute('target', '_blank')
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  await expect(link).toHaveAccessibleName('DS-2026-0012 (opens the Sites app in a new tab)')
  const items = part.getByRole('listitem')
  await expect(items.nth(0)).toContainText('DS-2026-0012')
  await expect(items.nth(0)).toContainText('Disaster')
  await expect(items.nth(0)).toContainText('Started 20 Nov 2026')
  await expect(items.nth(0)).toContainText('still open')
  await expect(items.nth(0)).toContainText('· 0 km away')
  // A BCM Tools crisis opens here; an earthquake says its magnitude.
  await expect(items.nth(1).getByRole('link', { name: 'DS-2026-0003' })).toHaveAttribute('href', '/disasters/3')
  await expect(items.nth(1)).toContainText('closed 5 Mar 2026')
  await expect(items.nth(1)).toContainText('1,3 km away')
  await expect(items.nth(1)).toContainText('magnitude 5,6')
  await expect(page.getByTestId('sites-context')).toHaveText('5 disasters declared within 25 km from 2017 to 2026.')
  await expect(part).toContainText('Source: Declared in Sites')
  await expect(page.getByTestId('sites-failed')).toHaveCount(0)
})

test('an incident hazard, and one with only nearby crises, say so', async ({ page }) => {
  await mockRa(page, { sites: SITES })
  const part = await hint(page, '/ra/manage/1?tab=hazards&hazard=H17')
  await expect(part).toContainText('This building was affected by 1 incident of this hazard')
  await expect(part.getByRole('listitem').first()).toContainText('Incident')
  await expect(page.getByTestId('sites-context')).toContainText('3 incidents declared within 25 km')
  const none = await hint(page, '/ra/manage/1?tab=hazards&hazard=H03')
  await expect(none).toContainText('No disaster or incident of this hazard affected this building from 2017 to 2026.')
  await expect(page.getByTestId('sites-context')).toContainText('2 disasters declared within 25 km')
  await expect(page.getByTestId('sites-suggestion')).toHaveCount(0)
})

test('the Sites suggestion fills an empty Historical of occurrence when DIBI has none', async ({ page }) => {
  await mockRa(page, { sites: SITES, noDibi: true, emptyHistorical: 'H01' })
  await hint(page)
  const historical = page.getByRole('combobox', { name: '1 - Historical of occurrence' })
  await expect(historical).toContainText('2')
  await expect(page.getByTestId('dibi-suggestion')).toHaveCount(0)
})

test('with DIBI and Sites both suggesting, each has Use and the assessor picks', async ({ page }) => {
  await mockRa(page, { sites: SITES, emptyHistorical: 'H01' })
  await hint(page)
  const historical = page.getByRole('combobox', { name: '1 - Historical of occurrence' })
  // DIBI's (4) fills the empty field; Sites' (2) waits for a click.
  await expect(historical).toContainText('4')
  await expect(page.getByTestId('dibi-suggestion')).toContainText('Suggested Historical of occurrence from DIBI: 4')
  await expect(page.getByTestId('sites-suggestion')).toContainText('Suggested Historical of occurrence from Sites: 2')
  await page.getByRole('button', { name: 'Use 2 from Sites for Historical of occurrence' }).click()
  await expect(historical).toContainText('2')
  await page.getByRole('button', { name: 'Use 4 from DIBI for Historical of occurrence' }).click()
  await expect(historical).toContainText('4')
})

test('a rating already set is not changed until Use is clicked', async ({ page }) => {
  await mockRa(page, { sites: SITES, noDibi: true })
  await hint(page)
  const historical = page.getByRole('combobox', { name: '1 - Historical of occurrence' })
  const before = await historical.textContent()
  expect(before).not.toBe('2')
  await page.getByRole('button', { name: 'Use 2 from Sites for Historical of occurrence' }).click()
  await expect(historical).toContainText('2')
})

test('nothing shows while the source is off or never read, and a failed read says so', async ({ page }) => {
  await mockRa(page, { sites: { ...SITES, enabled: false } })
  await page.goto('/ra/manage/1?tab=hazards&hazard=H01')
  await expect(page.getByTestId('past-disasters')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('sites-crises')).toHaveCount(0)

  await mockRa(page, { sites: { ...SITES, read_at: null, hazards: {} } })
  await page.goto('/ra/manage/1?tab=hazards&hazard=H01')
  await expect(page.getByTestId('past-disasters')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('sites-crises')).toHaveCount(0)

  await mockRa(page, { sites: { ...SITES, failed: true, tried_at: '2026-12-04T02:30:00Z' } })
  await hint(page)
  await expect(page.getByTestId('sites-failed')).toHaveText('Sites couldn\'t be read: 4 Dec 2026, 09:30 WIB.')
})

test('RA Branch shows the crises that affected the branch', async ({ page }) => {
  await mockRa(page, { sites: SITES })
  const part = await hint(page, `/ra-branch/manage/${BRANCH_ASSESSMENT_ID}?tab=hazards&hazard=H01`)
  await expect(part).toContainText('This building was affected by 2 disasters of this hazard')
})

// --- RA configuration > Past disasters ------------------------------------------------------------

const STATUS = {
  enabled: true, every_minutes: 30, configured: true, read_at: '2026-12-04T02:30:00Z', full_at: '2026-12-04T00:00:00Z',
  tried_at: '2026-12-04T02:30:00Z', error: null as string | null, skipped_buildings: 2, crises: 41, source: 'BCM Sites',
}

const VERSION = {
  id: 1, code: '2025-r4', kind: 'head_office', name: 'RA 2025 r4', status: 'active', notes: null, based_on: null, created_by: null,
  created_at: '2026-10-20T02:00:00Z', requested_by: null, requested_by_id: null, requested_at: null, published_by: null, published_at: null,
  used_by: 3, problems: [], can: { edit: false, request_publish: false, withdraw_request: false, publish: false, discard: false },
}

async function mockSettings(page: Page, permissions?: string[], status = STATUS) {
  await signIn(page, permissions ? { permissions } : undefined)
  const calls: { method: string, path: string, body: unknown }[] = []
  let state = { ...status }
  await page.route(/\/api\/admin\/ra-config/, async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    const body = request.method() === 'GET' ? null : request.postDataJSON()
    calls.push({ method: request.method(), path, body })
    if (path.endsWith('/versions')) return route.fulfill({ json: { items: [VERSION], can_start_draft: { head_office: true, branch: true } } })
    if (path.endsWith(`/versions/${VERSION.code}`)) return route.fulfill({ json: VERSION })
    if (path.endsWith('/sites-crises/read')) {
      state = { ...state, tried_at: null as unknown as string, full_at: null as unknown as string }
      return route.fulfill({ json: state })
    }
    if (path.endsWith('/sites-crises') && request.method() === 'PUT') {
      state = { ...state, ...(body as object) }
      return route.fulfill({ json: state })
    }
    if (path.endsWith('/sites-crises')) return route.fulfill({ json: state })
    return route.fulfill({ status: 404, json: { error: 'not_found' } })
  })
  return calls
}

test('the Sites section shows the last read and saves its settings at once', async ({ page }) => {
  const calls = await mockSettings(page)
  await page.goto('/admin/ra-config?tab=past-disasters')
  const card = page.getByTestId('sites-crises-source')
  await expect(card.getByRole('heading', { name: 'Disasters and incidents from Sites' })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('sites-crises-status')).toContainText('Last read 4 Dec 2026, 09:30 WIB (in full 4 Dec 2026, 07:00 WIB).')
  await expect(page.getByTestId('sites-crises-status')).toContainText('41 disasters and incidents kept.')
  await expect(page.getByTestId('sites-crises-status')).toContainText('2 buildings the last read named aren\'t in BCM Tools.')
  await expect(page.getByTestId('sites-crises-not-configured')).toHaveCount(0)
  await card.getByRole('spinbutton', { name: 'Read every' }).fill('60')
  await card.getByRole('switch', { name: 'Read Sites' }).click()
  await card.getByRole('button', { name: 'Save Sites settings' }).click()
  await expect(page.getByText('Sites settings saved').first()).toBeVisible()
  expect(calls.filter((call) => call.method === 'PUT').at(-1)).toEqual({
    method: 'PUT', path: '/api/admin/ra-config/sites-crises', body: { enabled: false, every_minutes: 60 },
  })
})

test('Read at the next run asks for a full read, and the last error shows', async ({ page }) => {
  const calls = await mockSettings(page, undefined, { ...STATUS, error: 'The Sites app refused the key (HTTP 401).', configured: false })
  await page.goto('/admin/ra-config?tab=past-disasters')
  await expect(page.getByTestId('sites-crises-error')).toContainText('The Sites app refused the key (HTTP 401).', { timeout: 60_000 })
  await expect(page.getByTestId('sites-crises-not-configured')).toContainText('Set SITES_URL and the shared key')
  await page.getByTestId('sites-crises-source').getByRole('button', { name: 'Read at the next run' }).click()
  await expect(page.getByText('Sites is read in full at the next run').first()).toBeVisible()
  expect(calls.some((call) => call.method === 'POST' && call.path === '/api/admin/ra-config/sites-crises/read')).toBe(true)
})

test('without ra.config.manage the Sites section is read-only', async ({ page }) => {
  await mockSettings(page, ['ra.config.view'])
  await page.goto('/admin/ra-config?tab=past-disasters')
  const card = page.getByTestId('sites-crises-source')
  await expect(card.getByRole('switch', { name: 'Read Sites' })).toBeDisabled({ timeout: 60_000 })
  await expect(card.getByRole('spinbutton', { name: 'Read every' })).toBeDisabled()
  await expect(card.getByRole('button', { name: 'Save Sites settings' })).toHaveCount(0)
  await expect(card.getByRole('button', { name: 'Read at the next run' })).toHaveCount(0)
})

import { expect, test, type Page } from '@playwright/test'
import { signIn } from '../fixtures/auth'
import { BRANCH_ASSESSMENT_ID, mockRa } from '../fixtures/ra'

/** The RA hazard page's "Disasters and incidents" card (the Sites app's disasters and incidents,
 *  and BCM Tools' own, that affected the building) and RA configuration > Past disasters >
 *  Disasters and incidents from Sites. The API is mocked; the clock is fixed. */

test.setTimeout(90_000)
test.beforeEach(({ page }) => page.clock.setFixedTime(new Date('2026-12-04T03:00:00Z')))

const LONG = 'Heavy rain from the night before raised the river past its banks, and the water reached the ground floor and the basement parking of the building. The generator room was switched off for safety and the staff worked from the second floor until the water went down.'

const event = (fields: Record<string, unknown>) => ({
  source: 'sites', type: 'disaster', status: 'closed', closed_at: '2026-03-05T00:00:00Z', distance_km: 0, radius_km: 5,
  description: null, magnitude: null, url: null, event_id: null, ...fields,
})

const SITES = {
  enabled: true, configured: true, read_at: '2026-12-04T02:30:00Z', tried_at: '2026-12-04T02:30:00Z', failed: false,
  context_km: 25, source: 'BCM Sites',
  hazards: {
    H01: {
      events: 3, disasters: 3, incidents: 0, rating: 2, last: '2026-11-20T02:00:00Z',
      nearby: { disasters: 5, incidents: 1 },
      items: [
        event({ ref_no: 'DS-2026-0012', status: 'open', started_at: '2026-11-20T02:00:00Z', closed_at: null, radius_km: 3.5, description: LONG, url: 'https://sites.example.co.id/disasters/12' }),
        event({ ref_no: 'DS-2026-0003', started_at: '2026-03-02T02:00:00Z', distance_km: 1.25, radius_km: 1.2, magnitude: 5.6, description: 'Felt strongly.', source: 'bcm_tools', event_id: 3 }),
        event({ ref_no: 'DS-2026-0001', started_at: '2026-01-10T02:00:00Z', closed_at: '2026-01-12T00:00:00Z' }),
      ],
    },
    H17: {
      events: 1, disasters: 0, incidents: 1, rating: 1, last: '2026-06-01T00:00:00Z', nearby: { disasters: 0, incidents: 3 },
      items: [event({ ref_no: 'IC-2026-0007', type: 'incident', started_at: '2026-06-01T00:00:00Z', source: 'bcm_tools', event_id: 7 })],
    },
    H03: { events: 0, disasters: 0, incidents: 0, rating: null, last: null, items: [], nearby: { disasters: 2, incidents: 0 } },
  },
}

async function card(page: Page, path = '/ra/manage/1?tab=hazards&hazard=H01') {
  await page.goto(path)
  const part = page.getByTestId('sites-events')
  await expect(part).toBeVisible({ timeout: 60_000 })
  return part
}

test('the card lists each disaster with its reference, start, status, radius, distance and description', async ({ page }) => {
  await mockRa(page, { sites: SITES })
  const part = await card(page)
  await expect(part.getByRole('heading', { name: 'Disasters and incidents' })).toBeVisible()
  await expect(part).toContainText('From 2017 to 2026')
  await expect(part.getByRole('columnheader')).toHaveText(['Reference', 'Started', 'Status', 'Radius', 'Distance', 'Description'])
  // Newest first.
  const rows = part.locator('tbody').getByRole('row')
  await expect(rows).toHaveCount(3)
  const open = rows.nth(0)
  await expect(open.getByRole('cell').nth(0)).toContainText('DS-2026-0012')
  await expect(open.getByRole('cell').nth(1)).toContainText('20 Nov 2026')
  await expect(open.getByRole('cell').nth(2)).toHaveText('Open')
  await expect(open.getByRole('cell').nth(3)).toHaveText('3,5 km')
  await expect(open.getByRole('cell').nth(4)).toHaveText('0 km')
  await expect(open.getByRole('cell').nth(3)).toHaveClass(/text-right/)
  await expect(open.getByRole('cell').nth(4)).toHaveClass(/text-right/)
  // A closed one shows its closed date under it; an earthquake its magnitude after the reference.
  const closed = rows.nth(1)
  await expect(closed.getByRole('cell').nth(2)).toContainText('Closed')
  await expect(closed.getByRole('cell').nth(2)).toContainText('5 Mar 2026')
  await expect(closed.getByRole('cell').nth(0)).toContainText('M5,6')
  await expect(closed.getByRole('cell').nth(4)).toHaveText('1,3 km')
  await expect(closed.getByRole('cell').nth(5)).toHaveText('Felt strongly.')
  await expect(part.getByRole('columnheader', { name: 'Type' })).toHaveCount(0)
  // No description: empty.
  await expect(rows.nth(2).getByRole('cell').nth(5)).toHaveText('')
})

test('a Sites event links to its page in Sites and a BCM Tools one to its own page', async ({ page }) => {
  await mockRa(page, { sites: SITES })
  const part = await card(page)
  const link = part.getByRole('link', { name: /DS-2026-0012/ })
  await expect(link).toHaveAttribute('href', 'https://sites.example.co.id/disasters/12')
  await expect(link).toHaveAttribute('target', '_blank')
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  await expect(link).toHaveAccessibleName('DS-2026-0012 (opens the Sites app in a new tab)')
  await expect(part.getByRole('link', { name: 'DS-2026-0003' })).toHaveAttribute('href', '/disasters/3')
  // Neither a link nor a page: plain text.
  await expect(part.getByRole('link', { name: 'DS-2026-0001' })).toHaveCount(0)
  await expect(part.getByRole('cell', { name: 'DS-2026-0001' })).toBeVisible()
})

test('the hint says how often BCM Sites recorded the hazard, with its last date and source', async ({ page }) => {
  await mockRa(page, { sites: SITES })
  await card(page)
  const line = page.getByTestId('sites-recorded')
  await expect(line).toContainText('BCM Sites recorded it 3 times affecting the building from 2017 to 2026.')
  await expect(line).toContainText('Banjir/ Banjir Bandang · last on 20 Nov 2026 · Source: BCM Sites')
  await expect(line).not.toContainText('disasters, 0 incidents')
  // A hazard with no event: said as none.
  await card(page, '/ra/manage/1?tab=hazards&hazard=H03')
  await expect(page.getByTestId('sites-recorded')).toContainText('BCM Sites recorded none affecting the building from 2017 to 2026.')
})

test('the table shows ten events a page', async ({ page }) => {
  const many = Array.from({ length: 23 }, (_, index) => event({
    ref_no: `DS-2026-${String(100 + index).padStart(4, '0')}`, status: 'open', closed_at: null,
    started_at: new Date(Date.UTC(2026, 10, 28 - index, 2)).toISOString(),
  }))
  await mockRa(page, { sites: { ...SITES, hazards: { ...SITES.hazards, H01: { ...SITES.hazards.H01, events: 23, disasters: 23, items: many } } } })
  const part = await card(page)
  const rows = part.locator('tbody').getByRole('row')
  await expect(rows).toHaveCount(10)
  await expect(part.getByTestId('sites-events-pages')).toContainText('1–10 of 23')
  await expect(rows.nth(0).getByRole('cell').nth(0)).toContainText('DS-2026-0100')
  await part.getByRole('button', { name: 'Page 3' }).click()
  await expect(rows).toHaveCount(3)
  await expect(part.getByTestId('sites-events-pages')).toContainText('21–23 of 23')
  await expect(rows.nth(0).getByRole('cell').nth(0)).toContainText('DS-2026-0120')
  // Few events: no pager.
  await card(page, '/ra/manage/1?tab=hazards&hazard=H17')
  await expect(page.getByTestId('sites-events-pages')).toHaveCount(0)
})

test('a long description is clamped to two lines and Show more opens it', async ({ page }) => {
  await mockRa(page, { sites: SITES })
  const part = await card(page)
  const text = part.getByText(LONG)
  await expect(text).toHaveClass(/line-clamp-2/)
  const more = part.getByRole('button', { name: 'Show more' })
  await expect(more).toHaveCount(1)
  await expect(more).toHaveAttribute('aria-expanded', 'false')
  await more.click()
  await expect(text).not.toHaveClass(/line-clamp-2/)
  await part.getByRole('button', { name: 'Show less' }).click()
  await expect(text).toHaveClass(/line-clamp-2/)
  // A short one has no toggle: the other description fits.
  await expect(part.getByRole('button', { name: /^Show/ })).toHaveCount(1)
})

test('the description is plain text, never HTML', async ({ page }) => {
  const markup = '<img src=x onerror="window.__xss = 1"><b>bold</b>'
  await mockRa(page, { sites: { ...SITES, hazards: { ...SITES.hazards, H01: { ...SITES.hazards.H01, items: [event({ ref_no: 'DS-2026-0020', status: 'open', closed_at: null, started_at: '2026-11-20T02:00:00Z', description: markup })] } } } })
  const part = await card(page)
  await expect(part.getByText(markup)).toBeVisible()
  await expect(part.locator('img, b')).toHaveCount(0)
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined()
})

test('the table scrolls sideways on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await mockRa(page, { sites: SITES })
  const part = await card(page)
  const region = part.getByRole('region', { name: 'Disasters and incidents that affected this building' })
  const { scroll, client } = await region.evaluate((element) => ({ scroll: element.scrollWidth, client: element.clientWidth }))
  expect(scroll).toBeGreaterThan(client)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('under the table: the disasters and incidents within 25 km and the last read', async ({ page }) => {
  await mockRa(page, { sites: SITES })
  const part = await card(page)
  await expect(page.getByTestId('sites-context')).toHaveText('5 disasters and 1 incident declared within 25 km from 2017 to 2026. · Last read 4 Dec 2026, 09:30 WIB.')
  await expect(part.getByTestId('sites-failed')).toHaveCount(0)
  await expect(page.getByTestId('past-disasters')).not.toContainText('Declared in Sites')
  await expect(page.getByTestId('past-disasters')).not.toContainText('This building was affected by')
})

test('an incident hazard shows its BCM Tools page', async ({ page }) => {
  await mockRa(page, { sites: SITES })
  const part = await card(page, '/ra/manage/1?tab=hazards&hazard=H17')
  await expect(part.getByRole('link', { name: 'IC-2026-0007' })).toHaveAttribute('href', '/incidents/7')
  await expect(page.getByTestId('sites-context')).toContainText('0 disasters and 3 incidents declared within 25 km')
})

test('a hazard no event affected shows the empty state and the 25 km line', async ({ page }) => {
  await mockRa(page, { sites: SITES })
  const part = await card(page, '/ra/manage/1?tab=hazards&hazard=H03')
  await expect(part).toContainText('No disasters or incidents affected this building from 2017 to 2026.')
  await expect(part.locator('tbody').getByRole('row')).toHaveCount(1)
  await expect(page.getByTestId('sites-context')).toContainText('2 disasters and 0 incidents declared within 25 km')
  await expect(page.getByTestId('sites-suggestion')).toHaveCount(0)
})

test('the events fill an empty Historical of occurrence when DIBI has none, and show no suggestion line', async ({ page }) => {
  await mockRa(page, { sites: SITES, noDibi: true, emptyHistorical: 'H01' })
  const part = await card(page)
  const historical = page.getByRole('combobox', { name: '1 - Historical of occurrence' })
  await expect(historical).toContainText('2')
  await expect(part).not.toContainText('Suggested')
  await expect(part.getByRole('button', { name: /^Use/ })).toHaveCount(0)
})

test('The DIBI rating fills an empty Historical of occurrence first, and a rating already set is kept', async ({ page }) => {
  await mockRa(page, { sites: SITES, emptyHistorical: 'H01' })
  await card(page)
  await expect(page.getByRole('combobox', { name: '1 - Historical of occurrence' })).toContainText('4')
  await mockRa(page, { sites: SITES, noDibi: true })
  await card(page)
  const historical = page.getByRole('combobox', { name: '1 - Historical of occurrence' })
  expect(await historical.textContent()).not.toBe('2')
})

test('the hint and the card share one past-disasters request', async ({ page }) => {
  const requests: string[] = []
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.endsWith('/past-disasters')) requests.push(request.url())
  })
  await mockRa(page, { sites: SITES })
  await card(page)
  await expect(page.getByTestId('past-disasters')).toBeVisible()
  expect(requests).toHaveLength(1)
})

test('the card is hidden while the source is off or never read, and a failed read says so', async ({ page }) => {
  // The API sends no events while the source is off or was never read.
  await mockRa(page, { sites: { ...SITES, enabled: false, hazards: {} } })
  await page.goto('/ra/manage/1?tab=hazards&hazard=H01')
  await expect(page.getByTestId('past-disasters')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('sites-events')).toHaveCount(0)

  await mockRa(page, { sites: { ...SITES, read_at: null, hazards: {} } })
  await page.goto('/ra/manage/1?tab=hazards&hazard=H01')
  await expect(page.getByTestId('past-disasters')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('sites-events')).toHaveCount(0)

  await mockRa(page, { sites: { ...SITES, failed: true, tried_at: '2026-12-04T02:30:00Z' } })
  const part = await card(page)
  await expect(part.getByTestId('sites-failed')).toHaveText('Sites couldn\'t be read: 4 Dec 2026, 09:30 WIB.')
  await expect(part.locator('tbody').getByRole('row')).toHaveCount(3)
})

test('BCM Tools own events show even when the Sites source is off', async ({ page }) => {
  await mockRa(page, { sites: { ...SITES, enabled: false, read_at: null } })
  const part = await card(page)
  await expect(part.getByRole('link', { name: 'DS-2026-0003' })).toHaveAttribute('href', '/disasters/3')
  await expect(page.getByTestId('sites-context')).not.toContainText('Last read')
})

test('the hint carries the BCM Sites line but not the table, its links or a suggestion', async ({ page }) => {
  await mockRa(page, { sites: SITES })
  await card(page)
  const hint = page.getByTestId('past-disasters')
  await expect(hint).toContainText('BNPB recorded it 12 times')
  await expect(hint.getByTestId('sites-recorded')).toContainText('BCM Sites recorded it 3 times')
  await expect(hint.getByRole('link', { name: /DS-2026/ })).toHaveCount(0)
  await expect(hint.getByTestId('sites-events')).toHaveCount(0)
  await expect(hint).not.toContainText('Suggested')
  await expect(hint.getByRole('button', { name: /^Use/ })).toHaveCount(0)
})

test('RA Branch shows the events that affected the branch', async ({ page }) => {
  await mockRa(page, { sites: SITES })
  const part = await card(page, `/ra-branch/manage/${BRANCH_ASSESSMENT_ID}?tab=hazards&hazard=H01`)
  await expect(part.locator('tbody').getByRole('row')).toHaveCount(3)
  await expect(part.getByRole('link', { name: /DS-2026-0012/ })).toBeVisible()
})

// --- RA configuration > Past disasters ------------------------------------------------------------

const STATUS = {
  enabled: true, every_minutes: 30, configured: true, read_at: '2026-12-04T02:30:00Z', full_at: '2026-12-04T00:00:00Z',
  tried_at: '2026-12-04T02:30:00Z', error: null as string | null, skipped_buildings: 2, events: 41, source: 'BCM Sites',
}

const VERSION = {
  id: 1, code: '2025-r4', kind: 'head_office', name: 'RA 2025 r4', status: 'active', notes: null, based_on: null, created_by: null,
  created_at: '2026-10-20T02:00:00Z', requested_by: null, requested_by_id: null, requested_at: null, published_by: null, published_at: null,
  used_by: 3, problems: [], can: { edit: false, request_publish: false, withdraw_request: false, publish: false, discard: false },
}

async function mockSettings(page: Page, permissions?: string[], status = STATUS) {
  await signIn(page, permissions ? { permissions } : undefined)
  // The page reads the hazard types; an unmocked /api call answers 401 and signs the test out.
  await page.route(/\/api\/ra\/hazard-types/, (route) => route.fulfill({ json: { items: [], updated_at: null, updated_by: null, can_edit: true } }))
  const calls: { method: string, path: string, body: unknown }[] = []
  let state = { ...status }
  await page.route(/\/api\/admin\/ra-config/, async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    const body = request.method() === 'GET' ? null : request.postDataJSON()
    calls.push({ method: request.method(), path, body })
    if (path.endsWith('/versions')) return route.fulfill({ json: { items: [VERSION], can_start_draft: { head_office: true, branch: true } } })
    if (path.endsWith(`/versions/${VERSION.code}`)) return route.fulfill({ json: VERSION })
    if (path.endsWith('/sites-events/read')) {
      state = { ...state, tried_at: null as unknown as string, full_at: null as unknown as string }
      return route.fulfill({ json: state })
    }
    if (path.endsWith('/sites-events') && request.method() === 'PUT') {
      state = { ...state, ...(body as object) }
      return route.fulfill({ json: state })
    }
    if (path.endsWith('/sites-events')) return route.fulfill({ json: state })
    return route.fulfill({ status: 404, json: { error: 'not_found' } })
  })
  return calls
}

test('the Sites section shows the last read and saves its settings at once', async ({ page }) => {
  const calls = await mockSettings(page)
  await page.goto('/admin/ra-config?tab=past-disasters')
  const card = page.getByTestId('sites-events-source')
  await expect(card.getByRole('heading', { name: 'Disasters and incidents from Sites' })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('sites-events-status')).toContainText('Last read 4 Dec 2026, 09:30 WIB (in full 4 Dec 2026, 07:00 WIB).')
  await expect(page.getByTestId('sites-events-status')).toContainText('41 disasters and incidents kept.')
  await expect(page.getByTestId('sites-events-status')).toContainText('2 buildings the last read named aren\'t in BCM Tools.')
  await expect(page.getByTestId('sites-events-not-configured')).toHaveCount(0)
  await card.getByRole('spinbutton', { name: 'Read every' }).fill('60')
  await card.getByRole('switch', { name: 'Read Sites' }).click()
  await card.getByRole('button', { name: 'Save Sites settings' }).click()
  await expect(page.getByText('Sites settings saved').first()).toBeVisible()
  expect(calls.filter((call) => call.method === 'PUT').at(-1)).toEqual({
    method: 'PUT', path: '/api/admin/ra-config/sites-events', body: { enabled: false, every_minutes: 60 },
  })
})

test('Read at the next run asks for a full read, and the last error shows', async ({ page }) => {
  const calls = await mockSettings(page, undefined, { ...STATUS, error: 'The Sites app refused the key (HTTP 401).', configured: false })
  await page.goto('/admin/ra-config?tab=past-disasters')
  await expect(page.getByTestId('sites-events-error')).toContainText('The Sites app refused the key (HTTP 401).', { timeout: 60_000 })
  await expect(page.getByTestId('sites-events-not-configured')).toContainText('Set SITES_URL and the shared key')
  await page.getByTestId('sites-events-source').getByRole('button', { name: 'Read at the next run' }).click()
  await expect(page.getByText('Sites is read in full at the next run').first()).toBeVisible()
  expect(calls.some((call) => call.method === 'POST' && call.path === '/api/admin/ra-config/sites-events/read')).toBe(true)
})

test('without ra.config.manage the Sites section is read-only', async ({ page }) => {
  await mockSettings(page, ['ra.config.view'])
  await page.goto('/admin/ra-config?tab=past-disasters')
  const card = page.getByTestId('sites-events-source')
  await expect(card.getByRole('switch', { name: 'Read Sites' })).toBeDisabled({ timeout: 60_000 })
  await expect(card.getByRole('spinbutton', { name: 'Read every' })).toBeDisabled()
  await expect(card.getByRole('button', { name: 'Save Sites settings' })).toHaveCount(0)
  await expect(card.getByRole('button', { name: 'Read at the next run' })).toHaveCount(0)
})

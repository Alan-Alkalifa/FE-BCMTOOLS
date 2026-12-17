import { expect, test, type Page } from '@playwright/test'
import { ALL_PERMISSIONS, signIn } from '../fixtures/auth'

test.setTimeout(90_000)

type Call = { path: string, query: URLSearchParams }

const BNPB_COLUMNS = [
  { key: 'occurred_at', label: 'Date', kind: 'datetime', group: 'When and where', sortable: true },
  { key: 'regency', label: 'Regency or city', kind: 'text', group: 'When and where', sortable: false },
  { key: 'province', label: 'Province', kind: 'text', group: 'When and where', sortable: false },
  { key: 'event_type', label: 'Type', kind: 'text', group: 'What happened', sortable: false },
  { key: 'hazard_type', label: 'Hazard type', kind: 'text', group: 'What happened', sortable: false },
  { key: 'hazard', label: 'Hazard', kind: 'text', group: 'What happened', sortable: false },
  { key: 'deaths', label: 'Deaths', kind: 'number', group: 'People', sortable: true },
  { key: 'missing', label: 'Missing', kind: 'number', group: 'People', sortable: true },
  { key: 'houses_heavy', label: 'Heavily damaged', kind: 'number', group: 'Houses', sortable: true },
  { key: 'houses_flooded', label: 'Flooded', kind: 'number', group: 'Houses', sortable: true },
  { key: 'schools_damaged', label: 'Schools', kind: 'number', group: 'Facilities damaged', sortable: true },
  { key: 'bridges_damaged', label: 'Bridges', kind: 'number', group: 'Land and roads', sortable: true },
]
const BNPB_ITEMS = [
  {
    id: 'a1', year: 2026, month: 3, month_name: 'March', nearby: 2, source_url: null,
    values: { occurred_at: '2026-03-01T00:00:00', regency: 'Kota Adm. Jakarta Selatan', province: 'DKI Jakarta', event_type: 'Disaster', hazard_type: 'Banjir', hazard: 'Banjir', deaths: 5, missing: 0, houses_heavy: 2, houses_flooded: 120, schools_damaged: null, bridges_damaged: 1 },
  },
  {
    id: 'b1', year: 2025, month: 6, month_name: 'June', nearby: 0, source_url: null,
    values: { occurred_at: '2025-06-02T14:30:00', regency: 'Bogor', province: 'Jawa Barat', event_type: null, hazard_type: 'Longsor', hazard: 'Tanah Longsor', deaths: null, missing: null, houses_heavy: null, houses_flooded: null, schools_damaged: null, bridges_damaged: null },
  },
]
const LONG_FELT = 'III Jakarta, II-III Bogor, II Sukabumi, II Cianjur, II Bandung, II Tangerang Selatan, II Depok, II Bekasi'
const PLACES = 'Thunderstorms are forecast in parts of Nusa Tenggara Timur especially in: ADONARA, ADONARA BARAT, ALOR BARAT LAUT, KUPANG TENGAH.\nThe public is advised to remain vigilant during this period.'
const PAGES: Record<string, { columns: unknown[], items: unknown[] }> = {
  bnpb: { columns: BNPB_COLUMNS, items: BNPB_ITEMS },
  earthquakes: {
    columns: [
      { key: 'occurred_at', label: 'Day and time (WIB)', kind: 'datetime', group: null, sortable: true },
      { key: 'magnitude', label: 'Magnitude', kind: 'decimal', group: null, sortable: true },
      { key: 'region', label: 'Where', kind: 'long', group: null, sortable: false },
      { key: 'felt', label: 'Felt in', kind: 'long', group: null, sortable: false },
      { key: 'tsunami', label: 'Tsunami possible', kind: 'yesno', group: null, sortable: false },
    ],
    items: [{ id: 11, year: 2026, month: 1, month_name: 'January', nearby: 1, source_url: null, values: { occurred_at: '2026-01-01T03:00:00', magnitude: 5, region: '24 km BaratDaya Kab. Bogor', felt: LONG_FELT, tsunami: false } }],
  },
  weather: { columns: [{ key: 'effective_at', label: 'From', kind: 'datetime', group: null, sortable: true }, { key: 'level', label: 'Level', kind: 'level', group: null, sortable: false }, { key: 'places', label: 'Places covered', kind: 'long', group: null, sortable: false }], items: [{ id: 'w1', year: 2025, month: 5, month_name: 'May', nearby: 1, source_url: null, values: { effective_at: '2025-05-01T08:00:00', level: { label: 'Siaga', severity: 'Severe' }, places: PLACES } }] },
  gdacs: {
    columns: [{ key: 'from_at', label: 'From', kind: 'datetime', group: null, sortable: true }, { key: 'alert', label: 'Alert', kind: 'alert', group: null, sortable: false }],
    items: [
      { id: 21, year: 2025, month: 2, month_name: 'February', nearby: 1, source_url: 'https://www.gdacs.org/report.aspx?eventid=1', values: { from_at: '2025-02-01T07:00:00', alert: 'Orange' } },
      { id: 22, year: 2025, month: 1, month_name: 'January', nearby: 0, source_url: 'javascript:alert(1)', values: { from_at: '2025-01-01T07:00:00', alert: 'Red' } },
    ],
  },
  fires: { columns: [{ key: 'day', label: 'Day', kind: 'date', group: null, sortable: true }, { key: 'strength', label: 'Strongest fire', kind: 'strength', group: null, sortable: false }], items: [{ id: '7-2025-08-01', year: 2025, month: 8, month_name: 'August', nearby: null, source_url: null, values: { day: '2025-08-01', strength: 'Strong' } }] },
  sites: { columns: [{ key: 'ref_no', label: 'Event', kind: 'text', group: null, sortable: false }], items: [{ id: 31, year: 2025, month: 3, month_name: 'March', nearby: 1, source_url: 'https://sites.example/disasters/1', values: { ref_no: 'DS-2025-0001' } }] },
}
const OPTIONS = {
  tabs: [],
  provinces: ['DKI Jakarta', 'Jawa Barat'],
  cities: ['Bogor', 'Kota Adm. Jakarta Selatan'],
  buildings: [{ value: 7, label: 'HO-0007 · Griya CIMB Niaga 2', city: 'Jakarta Selatan' }],
  years: [2026, 2025, 2024],
  hazards: { bnpb: [{ value: 'H01', label: 'Banjir' }], earthquakes: [{ value: 'H03', label: 'Gempa Bumi' }], weather: [], gdacs: [{ value: 'H01', label: 'Banjir' }], fires: [], sites: [] },
  hazard_types: ['Banjir', 'Longsor'],
}

async function mockHistorical(page: Page, { fail = false, empty = false, permissions = ALL_PERMISSIONS } = {}) {
  await signIn(page, { permissions })
  const calls: Call[] = []
  await page.route(/\/api\/ra\/historical-data/, async (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname.replace('/api/ra/historical-data', '')
    calls.push({ path, query: url.searchParams })
    if (path === '/filters') return route.fulfill({ json: OPTIONS })
    if (path.endsWith('/export')) {
      return route.fulfill({ body: 'xlsx', headers: { 'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'content-disposition': 'attachment; filename="BNPB disaster records - 2026-12-15.xlsx"' } })
    }
    if (path.endsWith('/buildings')) {
      return route.fulfill({ json: { items: [
        { id: 7, code: 'HO-0007', name: 'Griya CIMB Niaga 2', city: 'Jakarta Selatan', distance_km: null },
        { id: 9, code: 'BR-0009', name: 'KC Fatmawati', city: null, distance_km: null },
      ] } })
    }
    if (fail) return route.fulfill({ status: 500, json: { error: 'server_error' } })
    const tab = path.slice(1)
    const source = PAGES[tab]!
    const items = empty ? [] : source.items
    return route.fulfill({ json: { tab, name: tab, columns: source.columns, items, total: empty ? 0 : 1234, page: Number(url.searchParams.get('page') ?? 1), page_size: 25, pages: empty ? 0 : 50 } })
  })
  return calls
}

const lastPage = (calls: Call[], tab: string) => calls.filter((call) => call.path === `/${tab}`).at(-1)!

test('Historical data is in RA HO and RA Branch after Approval, for every RA user', async ({ page }) => {
  const calls = await mockHistorical(page, { permissions: ['ra.access', 'ra_branch.access'] })
  await page.goto('/ra/historical-data')
  await expect(page.getByTestId('historical-total')).toBeVisible({ timeout: 60_000 })
  await expect(page.locator('a[href="/ra/historical-data"]').first()).toBeVisible()
  await expect(page.locator('a[href="/ra-branch/historical-data"]').first()).toBeVisible()
  expect(lastPage(calls, 'bnpb').query.get('kind')).toBe('ho')
  await page.goto('/ra-branch/historical-data')
  await expect(page.getByRole('main')).toContainText('RA Branch', { timeout: 60_000 })
  await expect.poll(() => lastPage(calls, 'bnpb').query.get('kind')).toBe('branch')
  expect(calls.filter((call) => call.path === '/filters').at(-1)!.query.get('kind')).toBe('branch')
})

test('the former Master data address opens the module the user has, keeping the filters', async ({ page }) => {
  await mockHistorical(page)
  await page.goto('/masterdata/historical-data?tab=gdacs')
  await expect(page).toHaveURL(/\/ra\/historical-data\?tab=gdacs$/, { timeout: 60_000 })

  await mockHistorical(page, { permissions: ['ra_branch.access'] })
  await page.goto('/masterdata/historical-data?tab=gdacs')
  await expect(page).toHaveURL(/\/ra-branch\/historical-data\?tab=gdacs$/, { timeout: 60_000 })
  await page.goto('/ra/historical-data')
  await expect(page.getByRole('heading', { name: 'You don\'t have access to this page' })).toBeVisible({ timeout: 30_000 })
})

test('BNPB records: every record its own row under group headers, "—" when empty, newest first', async ({ page }) => {
  const calls = await mockHistorical(page)
  await page.goto('/ra/historical-data')
  await expect(page.getByTestId('historical-total')).toHaveText('1.234 in all', { timeout: 60_000 })
  await expect(page.getByRole('tab', { name: 'BNPB disaster records' })).toHaveAttribute('aria-selected', 'true')
  expect(lastPage(calls, 'bnpb').query.get('page_size')).toBe('25')
  const table = page.getByRole('table', { name: 'BNPB disaster records' })
  for (const group of ['When and where', 'What happened', 'People', 'Houses', 'Facilities damaged', 'Land and roads']) {
    await expect(table.getByRole('columnheader', { name: group, exact: true })).toBeVisible()
  }
  for (const header of ['Year', 'Month', 'Buildings nearby']) {
    await expect(table.getByRole('columnheader', { name: header, exact: true })).toBeVisible()
  }
  const first = table.getByRole('row').filter({ hasText: 'Kota Adm. Jakarta Selatan' })
  await expect(first).toContainText('2026')
  await expect(first).toContainText('March')
  await expect(first).toContainText('1 Mar 2026')
  const second = table.getByRole('row').filter({ hasText: 'Bogor' })
  await expect(second).toContainText('2 Jun 2025, 14:30')
  await expect(second.getByRole('cell', { name: '—' }).first()).toBeVisible()
  await expect(second.getByText('None')).toBeVisible()
  // Scrolled sideways, YEAR and MONTH stay in view with no gap between them for other cells to show through.
  await page.setViewportSize({ width: 900, height: 800 })
  await table.locator('xpath=..').evaluate((box) => box.scrollTo({ left: 400 }))
  const [year, month] = await Promise.all([first.getByRole('cell').nth(0).boundingBox(), first.getByRole('cell').nth(1).boundingBox()])
  expect(Math.abs(year!.x + year!.width - month!.x)).toBeLessThan(1)
  // BNPB gives no page per record, so there is no SOURCE column.
  await expect(table.getByRole('columnheader', { name: 'Source' })).toHaveCount(0)
  // A number column sorts on the server, most first.
  await table.getByRole('button', { name: 'Deaths' }).click()
  await expect(page).toHaveURL(/sort=deaths&order=desc/)
  await expect.poll(() => lastPage(calls, 'bnpb').query.get('sort')).toBe('deaths')
})

test('buildings nearby open in a modal with Building, City and Distance', async ({ page }) => {
  await mockHistorical(page)
  await page.goto('/ra/historical-data?tab=bnpb')
  await page.getByRole('button', { name: '2 buildings' }).click({ timeout: 60_000 })
  const dialog = page.getByRole('dialog', { name: 'Buildings near this disaster record' })
  await expect(dialog).toContainText('2 buildings')
  for (const header of ['Building', 'City', 'Distance']) {
    await expect(dialog.getByRole('columnheader', { name: header })).toBeVisible()
  }
  await expect(dialog.getByRole('link', { name: 'Griya CIMB Niaga 2' })).toHaveAttribute('href', '/masterdata/masterbuilding/7')
  await expect(dialog.getByRole('row').filter({ hasText: 'KC Fatmawati' })).toContainText('—')
  await expect(dialog.getByRole('row').filter({ hasText: 'Griya' })).toContainText('Same regency or city')
})

test('the Columns menu hides a group or a column, remembered in this browser', async ({ page }) => {
  await mockHistorical(page)
  await page.goto('/ra/historical-data?tab=bnpb')
  const table = page.getByRole('table', { name: 'BNPB disaster records' })
  await expect(table.getByRole('columnheader', { name: 'People', exact: true })).toBeVisible({ timeout: 60_000 })
  await page.getByRole('button', { name: 'Columns' }).click()
  await page.getByRole('menuitemcheckbox', { name: 'People' }).click()
  await page.getByRole('menuitemcheckbox', { name: 'Flooded' }).click()
  await page.keyboard.press('Escape')
  await expect(table.getByRole('columnheader', { name: 'People', exact: true })).toHaveCount(0)
  await expect(table.getByRole('columnheader', { name: 'Flooded' })).toHaveCount(0)
  await expect(table.getByRole('columnheader', { name: 'Heavily damaged' })).toBeVisible()
  await page.reload()
  await expect(table.getByRole('columnheader', { name: 'Houses', exact: true })).toBeVisible({ timeout: 60_000 })
  await expect(table.getByRole('columnheader', { name: 'People', exact: true })).toHaveCount(0)
  await expect(table.getByRole('columnheader', { name: 'Flooded' })).toHaveCount(0)
})

test('each tab is in the URL; the shared filters stay when switching, BNPB\'s own go', async ({ page }) => {
  const calls = await mockHistorical(page)
  await page.goto('/ra/historical-data?tab=bnpb&province=Jawa%20Barat&year_from=2020&year_to=2026&hazard_type=Longsor')
  await expect(page.getByRole('button', { name: 'Remove the filter Province: Jawa Barat' })).toBeVisible({ timeout: 60_000 })
  expect(lastPage(calls, 'bnpb').query.get('hazard_type')).toBe('Longsor')
  await page.getByRole('tab', { name: 'GDACS disaster alerts' }).click()
  await expect(page).toHaveURL(/tab=gdacs/)
  await expect(page).not.toHaveURL(/hazard_type/)
  await expect.poll(() => lastPage(calls, 'gdacs')?.query.get('province')).toBe('Jawa Barat')
  const asked = lastPage(calls, 'gdacs').query
  expect([asked.get('year_from'), asked.get('year_to'), asked.get('hazard_type')]).toEqual(['2020', '2026', null])
  // The source's own page, as a link; an address that isn't a web address isn't one.
  await expect(page.getByRole('link', { name: 'View on GDACS' })).toHaveCount(1)
  await expect(page.getByRole('link', { name: 'View on GDACS' })).toHaveAttribute('href', 'https://www.gdacs.org/report.aspx?eventid=1')
  await expect(page.getByText('Orange')).toBeVisible()
})

test('a long text shows View more, which opens it', async ({ page }) => {
  await mockHistorical(page)
  await page.goto('/ra/historical-data?tab=earthquakes')
  await expect(page.getByText('24 km BaratDaya Kab. Bogor')).toBeVisible({ timeout: 60_000 })
  await page.getByRole('button', { name: 'View more of the felt in' }).click()
  const dialog = page.getByRole('dialog', { name: 'Felt in' })
  // A text that is only a list shows each place as a bullet.
  await expect(dialog.getByRole('listitem')).toHaveCount(8)
  await expect(dialog.getByRole('listitem').first()).toHaveText('III Jakarta')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('row').filter({ hasText: '1 Jan 2026, 03:00' })).toContainText('No')
})

test('the records download with the filters as Excel', async ({ page }) => {
  const calls = await mockHistorical(page)
  await page.goto('/ra/historical-data?tab=bnpb&city=Bogor')
  await expect(page.getByTestId('historical-total')).toBeVisible({ timeout: 60_000 })
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download records' }).click()
  expect((await download).suggestedFilename()).toBe('BNPB disaster records - 2026-12-15.xlsx')
  expect(calls.find((call) => call.path === '/bnpb/export')!.query.get('city')).toBe('Bogor')
})

test('no records says so in plain words', async ({ page }) => {
  await mockHistorical(page, { empty: true })
  await page.goto('/ra/historical-data?tab=gdacs&province=Jawa%20Barat&year_from=2020&year_to=2026')
  await expect(page.getByTestId('historical-empty')).toHaveText('No GDACS alerts in Jawa Barat from 2020 to 2026.', { timeout: 60_000 })
  await expect(page.getByRole('button', { name: 'Download records' })).toBeDisabled()
})

test('records that can\'t load say what to do', async ({ page }) => {
  await mockHistorical(page, { fail: true })
  await page.goto('/ra/historical-data?tab=sites')
  await expect(page.getByTestId('historical-error')).toContainText('The records couldn\'t load. Try again in a minute.', { timeout: 60_000 })
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
})

test('a user without Master building\'s permission sees the buildings nearby, without links', async ({ page }) => {
  await mockHistorical(page, { permissions: ['ra.access'] })
  await page.goto('/ra/historical-data?tab=bnpb')
  await page.getByRole('button', { name: '2 buildings' }).click({ timeout: 60_000 })
  const dialog = page.getByRole('dialog', { name: 'Buildings near this disaster record' })
  await expect(dialog.getByRole('row').filter({ hasText: 'Griya' })).toBeVisible()
  await expect(dialog.getByRole('link')).toHaveCount(0)
})

test('the places a weather warning covers are bullet points, its other lines plain text', async ({ page }) => {
  await mockHistorical(page)
  await page.goto('/ra/historical-data?tab=weather')
  await page.getByRole('button', { name: 'View more of the places covered' }).click({ timeout: 60_000 })
  const dialog = page.getByRole('dialog', { name: 'Places covered' })
  await expect(dialog.getByRole('listitem')).toHaveText(['ADONARA', 'ADONARA BARAT', 'ALOR BARAT LAUT', 'KUPANG TENGAH'])
  await expect(dialog.getByTestId('historical-text').locator('p')).toHaveText([
    'Thunderstorms are forecast in parts of Nusa Tenggara Timur especially in:',
    'The public is advised to remain vigilant during this period.',
  ])
})

import { expect, test } from '@playwright/test'
import { mockRa } from '../fixtures/ra'

/** The hazard rating form's Historical and Probability cards: the Historical card's per-source
 *  sections (open with rows, closed without), their columns, sorting, and the Export button. The
 *  API is mocked; the clock is fixed. */

test.setTimeout(90_000)
test.beforeEach(({ page }) => page.clock.setFixedTime(new Date('2026-12-04T03:00:00Z')))

async function open(page: import('@playwright/test').Page, hazard: string, path = '/ra/manage/1') {
  await page.goto(`${path}?tab=hazards&hazard=${hazard}`)
  const card = page.getByTestId('historical-card')
  await expect(card).toBeVisible({ timeout: 60_000 })
  return card
}

test('the form has a Historical card and a Probability card, without numbers in the labels', async ({ page }) => {
  await mockRa(page)
  const historical = await open(page, 'H01')
  const probability = page.getByTestId('probability-card')
  await expect(historical.getByRole('heading', { name: 'Historical' })).toBeVisible()
  await expect(historical.getByRole('combobox', { name: 'Historical of occurrence' })).toBeVisible()
  await expect(historical.getByRole('button', { name: 'Review past occurrences from' })).toBeVisible()
  await expect(historical.getByRole('button', { name: 'Review past occurrences to' })).toBeVisible()
  await expect(historical.getByRole('button', { name: 'Export' })).toBeVisible()
  await expect(probability.getByRole('heading', { name: 'Probability' })).toBeVisible()
  await expect(probability.getByRole('combobox', { name: 'Probability of occurrence' })).toBeVisible()
  await expect(probability.getByRole('textbox', { name: 'Probability rating' })).toBeDisabled()
  await expect(probability.getByText('Highest value of the between Historical and Probability')).toBeVisible()
  // Not in the Historical card: the probability, and the other way round.
  await expect(historical.getByRole('combobox', { name: 'Probability of occurrence' })).toHaveCount(0)
  await expect(probability.getByRole('combobox', { name: 'Historical of occurrence' })).toHaveCount(0)
  // The other ratings lose their numbers too; the hazard picker keeps its number.
  await expect(page.getByRole('combobox', { name: /Monetary impact/ }).first()).toBeVisible()
  await expect(page.getByText(/^\d - (Historical|Probability|Monetary|Human|Reputation|Infrastructure)/)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Type of hazard', exact: true })).toContainText('1 - Banjir')
})

test('a section is open with rows and closed without, in the sources\' order', async ({ page }) => {
  await mockRa(page, { sites: { enabled: true, read_at: '2026-12-04T02:30:00Z', hazards: { H01: { items: [] } } } })
  const card = await open(page, 'H01')
  const sections = card.getByTestId('past-sources').locator('> [data-testid^="past-source-"]')
  await expect(sections).toHaveCount(4)
  await expect(sections.nth(0)).toHaveAttribute('data-testid', 'past-source-dibi')
  await expect(sections.nth(1)).toHaveAttribute('data-testid', 'past-source-sites')
  await expect(sections.nth(2)).toHaveAttribute('data-testid', 'past-source-gdacs')
  await expect(sections.nth(3)).toHaveAttribute('data-testid', 'past-source-gdelt')

  // BNPB DIBI has rows: open, with its total and last read time.
  const dibi = card.getByTestId('past-source-dibi')
  await expect(dibi.getByRole('button', { name: /BNPB DIBI/ })).toHaveAttribute('aria-expanded', 'true')
  // How many times, in red and larger, next to the source's name.
  const total = dibi.getByTestId('past-source-total')
  await expect(total).toHaveText('has recorded 12 times')
  await expect(total).toHaveClass(/text-error/)
  await expect(total).toHaveCSS('font-size', '17px')
  await expect(dibi.getByTestId('past-source-state')).toHaveText('Last read 23 Nov 2026, 10:00 WIB')
  await expect(dibi.getByRole('table')).toBeVisible()
  // Sites has none: closed, and says so.
  const sites = card.getByTestId('past-source-sites')
  await expect(sites.getByRole('button', { name: /BCM Sites/ })).toHaveAttribute('aria-expanded', 'false')
  await expect(sites.getByTestId('past-source-state')).toContainText('None from 2017 to 2026')
  await expect(sites.getByRole('table')).toHaveCount(0)

  // Collapsing and opening by hand.
  await dibi.getByRole('button', { name: /BNPB DIBI/ }).click()
  await expect(dibi.getByRole('table')).toHaveCount(0)
  await dibi.getByRole('button', { name: /BNPB DIBI/ }).click()
  await expect(dibi.getByRole('table')).toBeVisible()
})

test('a source never read says so, with the error of its last read', async ({ page }) => {
  await mockRa(page)
  const card = await open(page, 'H17')
  const media = card.getByTestId('past-source-mediacloud')
  await expect(media.getByRole('button', { name: /Media Cloud/ })).toHaveAttribute('aria-expanded', 'false')
  await expect(media.getByTestId('past-source-state')).toHaveText('Not read yet')
  await media.getByRole('button', { name: /Media Cloud/ }).click()
  await expect(media.getByTestId('past-source-error')).toHaveText('Media Cloud refused the key (HTTP 401).')
})

test('BNPB DIBI shows its columns, values as stored and one row per month', async ({ page }) => {
  await mockRa(page)
  const dibi = (await open(page, 'H01')).getByTestId('past-source-dibi')
  // The labels are as written (screen readers read them so); the style shows them in capitals.
  await expect(dibi.getByRole('columnheader')).toHaveText(['Type of event', 'Type of hazard', 'Name of hazard', 'Area', 'Year', 'Month', 'Times'])
  await expect(dibi.getByRole('button', { name: 'Sort by Type of event' })).toHaveCSS('text-transform', 'uppercase')
  await expect(dibi.getByRole('button', { name: 'Sort by Year' })).toHaveCSS('text-transform', 'uppercase')
  const rows = dibi.locator('tbody').getByRole('row')
  await expect(rows).toHaveCount(2)
  await expect(rows.nth(0).getByRole('cell')).toHaveText(['Disaster', 'Banjir', 'Banjir', 'Kota Adm. Jakarta Selatan, DKI Jakarta', '2026', 'February', '9'])
  await expect(rows.nth(1).getByRole('cell').nth(4)).toHaveText('2024')
  await expect(rows.nth(1).getByRole('cell').nth(5)).toHaveText('November')
  await expect(rows.nth(1).getByRole('cell').nth(6)).toHaveClass(/text-right/)
})

test('GDACS and GDELT show their columns and months', async ({ page }) => {
  await mockRa(page)
  const gdacs = (await open(page, 'H01')).getByTestId('past-source-gdacs')
  await expect(gdacs.getByRole('columnheader')).toHaveText(['Year', 'Month', 'Alerts', 'Highest alert level', 'Nearest distance'])
  await expect(gdacs.getByRole('cell')).toHaveText(['2026', 'February', '2', 'Orange', '42,3 km'])

  const gdelt = page.getByTestId('past-source-gdelt')
  await expect(gdelt.getByRole('columnheader')).toHaveText(['Year', 'Month', 'Articles', 'Latest headline'])
  await expect(gdelt.getByRole('link', { name: /Banjir rendam Kemang/ })).toHaveAttribute('href', 'https://news.example.id/banjir-kemang')
  // The month's headline is no longer kept: empty.
  await expect(gdelt.locator('tbody').getByRole('row').nth(1).getByRole('cell').nth(3)).toHaveText('')
})

const OTHERS = [
  { hazard: 'H09', key: 'firms', headers: ['Year', 'Month', 'Days with hotspots', 'Hotspots'], cells: ['2026', 'September', '2', '6'] },
  { hazard: 'H06', key: 'weather', headers: ['Year', 'Month', 'Warnings', 'Warning types'], cells: ['2026', 'November', '3', 'Hujan Lebat dan Petir'] },
  { hazard: 'H11', key: 'who', headers: ['Year', 'Month', 'News items'], cells: ['2024', 'January', '3'] },
  { hazard: 'H10', key: 'openaq', headers: ['Year', 'Month', 'Days above the threshold', 'Highest daily PM2.5'], cells: ['2026', 'November', '12', '140,3'] },
  { hazard: 'H16', key: 'mediacloud', headers: ['Year', 'Month', 'Stories', 'Latest headline'], cells: ['2026', 'October', '23', /^Perampokan toko emas di Jakarta Selatan/] },
]
for (const { hazard, key, headers, cells } of OTHERS) {
  test(`${key} shows its columns and months`, async ({ page }) => {
    await mockRa(page)
    const section = (await open(page, hazard)).getByTestId(`past-source-${key}`)
    await expect(section.getByRole('columnheader')).toHaveText(headers)
    await expect(section.locator('tbody').getByRole('row').nth(0).getByRole('cell')).toHaveText(cells)
  })
}

test('a source switched off or not linked to the hazard has no section', async ({ page }) => {
  await mockRa(page)
  const card = await open(page, 'H09')
  await expect(card.getByTestId('past-source-firms')).toBeVisible()
  await expect(card.getByTestId('past-source-gdacs')).toHaveCount(0)
  await expect(card.getByTestId('past-source-dibi')).toHaveCount(0)
  await expect(card.getByTestId('past-source-weather')).toHaveCount(0)
})

test('the rows sort by a column and the table pages when long', async ({ page }) => {
  await mockRa(page, { sites: { enabled: true, read_at: '2026-12-04T02:30:00Z', hazards: { H01: { items: Array.from({ length: 12 }, (_, index) => ({
    ref_no: `DS-2026-${String(index + 1).padStart(4, '0')}`, type: 'disaster', status: 'open', closed_at: null, radius_km: index + 1, distance_km: 0,
    started_at: new Date(Date.UTC(2026, 10, 28 - index, 2)).toISOString(), description: null, magnitude: null, url: null, event_id: null,
  })) } } } })
  const sites = (await open(page, 'H01')).getByTestId('past-source-sites')
  const first = sites.locator('tbody').getByRole('row').nth(0).getByRole('cell').nth(2)
  await expect(first).toContainText('DS-2026-0001')
  await expect(sites.locator('tbody').getByRole('row')).toHaveCount(10)
  // Radius: the largest first, then the smallest first.
  await sites.getByRole('columnheader', { name: 'Sort by Radius' }).getByRole('button').click()
  await expect(first).toContainText('DS-2026-0012')
  await sites.getByRole('columnheader', { name: 'Sort by Radius' }).getByRole('button').click()
  await expect(first).toContainText('DS-2026-0001')
  // The second page has the last two.
  await sites.getByRole('button', { name: 'Page 2' }).click()
  await expect(sites.locator('tbody').getByRole('row')).toHaveCount(2)
  await expect(page.getByTestId('past-source-pages-sites')).toContainText('11–12 of 12')
})

test('Export downloads one workbook for the hazard and the review years', async ({ page }) => {
  const log = await mockRa(page)
  const card = await open(page, 'H01')
  await expect(card.getByRole('button', { name: 'Export' })).toHaveCount(1)
  await expect(card.getByTestId('past-source-dibi')).toBeVisible()
  const download = page.waitForEvent('download')
  await card.getByRole('button', { name: 'Export' }).click()
  expect((await download).suggestedFilename()).toBe('HO-001 H01 past occurrences 2017-2026.xlsx')
  expect(log.exports).toEqual(['?code=H01'])

  await page.getByRole('button', { name: 'Review past occurrences from' }).click()
  await page.getByRole('listbox', { name: 'Review past occurrences from' }).getByRole('option', { name: '2022', exact: true }).click()
  await expect(card.getByTestId('past-source-dibi')).toBeVisible()
  const again = page.waitForEvent('download')
  await card.getByRole('button', { name: 'Export' }).click()
  await again
  expect(log.exports.at(-1)).toBe('?code=H01&from=2022')
})

test('the Export button is off when no source has a section', async ({ page }) => {
  await mockRa(page)
  const card = await open(page, 'H02')
  await expect(card.getByTestId('past-sources')).toHaveCount(0)
  await expect(card.getByRole('button', { name: 'Export' })).toBeDisabled()
})

test('the cards are disabled when the RA can no longer be edited', async ({ page }) => {
  await mockRa(page, { status: 'approved' })
  const card = await open(page, 'H01')
  await expect(card.getByRole('combobox', { name: 'Historical of occurrence' })).toBeDisabled()
  await expect(card.getByRole('button', { name: 'Review past occurrences from' })).toBeDisabled()
  await expect(page.getByTestId('probability-card').getByRole('combobox', { name: 'Probability of occurrence' })).toBeDisabled()
  // Reading and exporting stay open.
  await expect(card.getByRole('button', { name: 'Export' })).toBeEnabled()
  await expect(card.getByTestId('past-source-dibi').getByRole('button', { name: /BNPB DIBI/ })).toBeEnabled()
})

test('RA Branch has the same two cards', async ({ page }) => {
  await mockRa(page)
  const card = await open(page, 'H01', '/ra-branch/manage/2')
  await expect(card.getByRole('combobox', { name: 'Historical of occurrence' })).toBeVisible()
  await expect(page.getByTestId('probability-card').getByRole('textbox', { name: 'Probability rating' })).toBeVisible()
  await expect(card.getByTestId('past-source-dibi')).toBeVisible()
})

/** Five Sites events over two years, and the Year and Month cells of the rows as shown. */
function sortEvent(ref: string, startedAt: string, radius: number) {
  return { ref_no: ref, type: 'disaster', status: 'open', closed_at: null, radius_km: radius, distance_km: 0, started_at: startedAt, description: null, magnitude: null, url: null, event_id: null }
}
const SORT_EVENTS = [
  sortEvent('DS-A', '2026-03-10T02:00:00Z', 2),
  sortEvent('DS-B', '2025-11-02T02:00:00Z', 5),
  sortEvent('DS-C', '2026-11-20T02:00:00Z', 2),
  sortEvent('DS-D', '2025-03-05T02:00:00Z', 2),
  sortEvent('DS-E', '2026-03-01T02:00:00Z', 9),
]

test('the rows always sort year first: by default, by Year, by Month and by another column', async ({ page }) => {
  await mockRa(page, { sites: { enabled: true, read_at: '2026-12-04T02:30:00Z', hazards: { H01: { items: SORT_EVENTS } } } })
  const sites = (await open(page, 'H01')).getByTestId('past-source-sites')
  const rows = sites.locator('tbody').getByRole('row')
  const shown = async () => (await rows.evaluateAll((list) => list.map((row) => [...row.querySelectorAll('td')].slice(0, 3).map((cell) => cell.textContent!.trim()).join(' '))))
  // Year and Month come first, before Started with the exact date.
  await expect(sites.getByRole('columnheader')).toHaveText(['Year', 'Month', 'Reference', 'Started', 'Status', 'Radius', 'Distance', 'Description'])
  await expect(rows.nth(0).getByRole('cell').nth(3)).toContainText('20 Nov 2026')
  // Default: newest year, then month, then the newest start.
  await expect.poll(shown).toEqual(['2026 November DS-C', '2026 March DS-A', '2026 March DS-E', '2025 November DS-B', '2025 March DS-D'])
  // Year: year then month, newest first, then oldest first.
  const sortBy = (name: string) => sites.getByRole('button', { name: `Sort by ${name}` }).click()
  await sortBy('Year')
  await expect.poll(shown).toEqual(['2026 November DS-C', '2026 March DS-A', '2026 March DS-E', '2025 November DS-B', '2025 March DS-D'])
  await sortBy('Year')
  await expect.poll(shown).toEqual(['2025 March DS-D', '2025 November DS-B', '2026 March DS-A', '2026 March DS-E', '2026 November DS-C'])
  // Month: the years stay together, newest first; the months in the chosen direction.
  await sortBy('Month')
  await expect.poll(shown).toEqual(['2026 November DS-C', '2026 March DS-A', '2026 March DS-E', '2025 November DS-B', '2025 March DS-D'])
  await sortBy('Month')
  await expect.poll(shown).toEqual(['2026 March DS-A', '2026 March DS-E', '2026 November DS-C', '2025 March DS-D', '2025 November DS-B'])
  // Another column: by it, then the newest year and month.
  await sortBy('Radius')
  await expect.poll(shown).toEqual(['2026 March DS-E', '2025 November DS-B', '2026 November DS-C', '2026 March DS-A', '2025 March DS-D'])
})

test('one event is "has recorded 1 time"', async ({ page }) => {
  await mockRa(page, { sites: { enabled: true, read_at: '2026-12-04T02:30:00Z', hazards: { H01: { items: [SORT_EVENTS[0]!] } } } })
  const sites = (await open(page, 'H01')).getByTestId('past-source-sites')
  await expect(sites.getByTestId('past-source-total')).toHaveText('has recorded 1 time')
})

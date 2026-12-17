import { expect, test, type Page } from '@playwright/test'
import { ALL_PERMISSIONS, signIn } from '../fixtures/auth'
import { FORMULA, RA_VERSION_WINDOWS, withTexts } from '../fixtures/ra'

test.setTimeout(90_000)

type Source = 'bnpb' | 'gdacs' | 'bmkg' | 'firms' | 'who' | 'openaq'
type Put = Record<Source, { value: string, hazard_code: string }[]>

const value = (code: string, label: string, hazard_code: string | null, records = 0, last: string | null = null) =>
  ({ value: code, label, hazard_code, records, last })

async function mockSources(page: Page, permissions = ALL_PERMISSIONS) {
  await signIn(page, { permissions })
  const links = {
    hazards: [
      { code: 'H01', name: 'Flood', type: 'disaster' },
      { code: 'H09', name: 'Large fire', type: 'disaster' },
      { code: 'H11', name: 'Epidemic', type: 'incident' },
    ],
    sources: {
      bnpb: [
        value('banjir', 'Banjir', 'H01', 1284, '2026-03-01'),
        value('kebakaran', 'Kebakaran hutan', null, 77, '2026-10-02'),
        value('kekeringan', 'Kekeringan', null, 52, '2026-09-10'),
      ],
      gdacs: [value('FL', 'Floods', 'H01', 48, '2026-11-20'), value('WF', 'Wildfires', null)],
      bmkg: [value('quake', 'Earthquakes', 'H01', 310, '2026-12-16'), value('weather', 'Weather warnings', 'H01', 95, '2026-12-17')],
      firms: [value('fires', 'Fires', 'H09', 1920, '2026-12-16')],
      who: [value('news', 'Outbreak news', 'H11', 154, '2024-01-11')],
      openaq: [value('air', 'Air quality', 'H11')],
    } as Record<Source, ReturnType<typeof value>[]>,
  }
  const calls: Put[] = []
  const version = {
    ...withTexts(FORMULA),
    id: 1,
    code: 'V.10',
    status: 'active',
    hazard_types: { H01: 'disaster' },
    windows: RA_VERSION_WINDOWS,
    problems: [],
    can: { edit: false, request_publish: false, withdraw_request: false, publish: false, discard: false, set_hazard_type: true },
  }
  await page.route(/\/api\/admin\/ra-config\/versions/, (route) => {
    const url = new URL(route.request().url())
    if (/\/versions$/.test(url.pathname)) {
      return route.fulfill({ json: { items: [{ id: 1, kind: 'head_office', code: 'V.10', status: 'active', name: 'RA' }], can_start_draft: { head_office: true, branch: true } } })
    }
    return route.fulfill({ json: version })
  })
  await page.route(/\/api\/admin\/ra-config\/hazard-links/, (route) => {
    if (route.request().method() === 'PUT') {
      const body = route.request().postDataJSON() as Put
      calls.push(body)
      for (const source of Object.keys(body) as Source[]) {
        for (const item of links.sources[source]) {
          item.hazard_code = body[source].find((row) => row.value === item.value)?.hazard_code ?? null
        }
      }
    }
    return route.fulfill({ json: links })
  })
  return calls
}

const URL_ = '/admin/ra-config?tab=hazards&item=sources'
const card = (page: Page, source: Source) => page.getByTestId(`source-${source}`)

test('Data sources sits under Hazards, keeps its address and shows a card per source', async ({ page }) => {
  await mockSources(page)
  await page.goto('/admin/ra-config?tab=hazards')
  const list = page.getByRole('navigation', { name: 'Hazards and guides' })
  await list.getByRole('button', { name: /^Data sources/ }).click({ timeout: 60_000 })
  await expect(page).toHaveURL(/item=sources/)
  await expect(page.getByTestId('data-sources').getByRole('heading', { level: 3 })).toHaveText([
    'BNPB disaster records', 'GDACS disaster alerts', 'BMKG', 'NASA FIRMS', 'WHO', 'OpenAQ',
  ])
  await expect(card(page, 'bnpb').getByRole('row').filter({ hasText: 'Banjir' })).toContainText('Disaster')
  await expect(card(page, 'bnpb').getByRole('row').filter({ hasText: 'Banjir' })).toContainText('Mar 2026')
  await expect(card(page, 'bmkg').getByRole('row')).toHaveCount(3)
  await expect(card(page, 'bmkg').getByRole('button', { name: /^Remove/ })).toHaveCount(0)
  await expect(card(page, 'firms')).toContainText('days')
  // Live: the active version's read-only note is not about these.
  await expect(page.getByText('so it is read-only')).toHaveCount(0)
})

test('categories are added from the picker, hazards picked, and saved after the confirmation', async ({ page }) => {
  const calls = await mockSources(page)
  await page.goto(URL_)
  await card(page, 'bnpb').getByRole('button', { name: 'Add categories' }).click({ timeout: 60_000 })
  const picker = page.getByRole('dialog', { name: 'Add BNPB categories' })
  await expect(picker.getByRole('checkbox', { name: 'Add Banjir' })).toBeDisabled()
  await picker.getByRole('checkbox', { name: 'Add Kebakaran hutan' }).click()
  await picker.getByRole('checkbox', { name: 'Add Kekeringan' }).click()
  await picker.getByRole('button', { name: 'Add 2 categories' }).click()

  await page.getByRole('button', { name: 'Save data sources' }).click()
  await expect(page.getByText('BNPB 2 (Kebakaran hutan): counts as hazard')).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  await card(page, 'bnpb').getByRole('button', { name: 'Remove Kekeringan' }).click()
  await page.getByRole('dialog', { name: 'Remove Kekeringan?' }).getByRole('button', { name: 'Remove' }).click()
  await page.getByRole('button', { name: 'Hazard Kebakaran hutan counts as' }).click()
  await page.getByRole('option', { name: /^Large fire/ }).click()

  await page.getByRole('button', { name: 'Save data sources' }).click()
  const confirm = page.getByRole('dialog', { name: 'Save data sources?' })
  await expect(confirm).toContainText('Records from these sources count as the hazards picked here from now on, everywhere in BCM Tools.')
  await confirm.getByRole('button', { name: 'Cancel' }).click()
  expect(calls).toHaveLength(0)

  await page.getByRole('button', { name: 'Save data sources' }).click()
  await confirm.getByRole('button', { name: 'Save data sources' }).click()
  await expect(page.getByText('Data sources saved').first()).toBeVisible()
  expect(calls).toHaveLength(1)
  expect(calls[0]!.bnpb).toEqual([{ value: 'banjir', hazard_code: 'H01' }, { value: 'kebakaran', hazard_code: 'H09' }])
  expect(calls[0]!.who).toEqual([{ value: 'news', hazard_code: 'H11' }])
})

test('leaving Data sources with changes asks first', async ({ page }) => {
  await mockSources(page)
  await page.goto(URL_)
  await card(page, 'gdacs').getByRole('button', { name: 'Remove Floods' }).click({ timeout: 60_000 })
  await page.getByRole('dialog', { name: 'Remove Floods?' }).getByRole('button', { name: 'Remove' }).click()
  await expect(card(page, 'gdacs')).toContainText('No GDACS event types linked yet.')
  const list = page.getByRole('navigation', { name: 'Hazards and guides' })
  await list.getByRole('button', { name: /^Hazards/ }).click()
  const leave = page.getByRole('dialog', { name: 'Discard unsaved changes?' })
  await leave.getByRole('button', { name: 'Cancel' }).click()
  await expect(page).toHaveURL(/item=sources/)
  await list.getByRole('button', { name: /^Hazards/ }).click()
  await leave.getByRole('button', { name: 'Discard changes' }).click()
  await expect(page).not.toHaveURL(/item=sources/)
})

test('without ra.config.manage Data sources is read-only', async ({ page }) => {
  await mockSources(page, ['ra.config.view'])
  await page.goto(URL_)
  await expect(card(page, 'bnpb')).toContainText('Flood', { timeout: 60_000 })
  await expect(page.getByRole('button', { name: /^(Save data sources|Add categories|Add event types|Remove )/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /counts as$/ })).toHaveCount(0)
})

test('the former Master hazard address opens Data sources', async ({ page }) => {
  await mockSources(page)
  await page.goto('/masterdata/hazards')
  await expect(page).toHaveURL(/\/admin\/ra-config\?tab=hazards&item=sources$/, { timeout: 60_000 })
  await expect(card(page, 'bnpb')).toBeVisible()
})

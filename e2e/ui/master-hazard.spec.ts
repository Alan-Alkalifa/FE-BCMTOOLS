import { expect, test, type Page } from '@playwright/test'
import { ALL_PERMISSIONS, signIn } from '../fixtures/auth'

test.setTimeout(90_000)

type Source = 'bnpb' | 'gdacs' | 'bmkg' | 'firms' | 'who' | 'openaq'

function row(code: string, name: string, type: 'disaster' | 'incident', links: Partial<Record<Source, string[]>> = {}) {
  return { code, name, group: type === 'disaster' ? 'Natural disasters' : 'Social', type, bnpb: [], gdacs: [], bmkg: [], firms: [], who: [], openaq: [], ...links }
}

async function mockHazardLinks(page: Page, permissions = ALL_PERMISSIONS) {
  await signIn(page, { permissions })
  const links = {
    hazards: [
      row('H01', 'Flood', 'disaster', { bnpb: ['banjir', 'banjir bandang'], gdacs: ['FL'] }),
      row('H02', 'Flash flood', 'disaster'),
      row('H03', 'Earthquake', 'disaster', { bmkg: ['quake'], gdacs: ['EQ'] }),
      row('H06', 'Extreme weather', 'disaster', { bmkg: ['weather'] }),
      row('H11', 'Epidemic', 'disaster', { who: ['news'] }),
      row('H16', 'Robbery', 'incident'),
    ],
    options: {
      bnpb: [{ value: 'banjir', label: 'Banjir' }, { value: 'banjir bandang', label: 'Banjir bandang' }],
      gdacs: [{ value: 'EQ', label: 'Earthquakes' }, { value: 'FL', label: 'Floods' }],
      bmkg: [{ value: 'weather', label: 'Weather warnings' }, { value: 'quake', label: 'Earthquakes' }],
      firms: [{ value: 'fires', label: 'Fires' }],
      who: [{ value: 'news', label: 'Outbreak news' }],
      openaq: [{ value: 'air', label: 'Air quality' }],
    },
  }
  const calls: { path: string, body: unknown }[] = []
  await page.route('**/api/admin/ra-config/hazard-links**', (route) => {
    const request = route.request()
    if (request.method() === 'PUT') {
      const code = new URL(request.url()).pathname.split('/').pop()!
      const body = request.postDataJSON() as Record<Source, string[]>
      calls.push({ path: code, body })
      for (const hazard of links.hazards) {
        for (const source of ['bnpb', 'gdacs', 'bmkg', 'firms', 'who', 'openaq'] as const) {
          hazard[source] = hazard.code === code ? body[source] : hazard[source].filter((value) => !body[source].includes(value))
        }
      }
    }
    return route.fulfill({ json: links })
  })
  return calls
}

const table = (page: Page) => page.getByRole('table', { name: 'Hazards and their sources' })
const hazardRow = (page: Page, name: string) => table(page).getByRole('row').filter({ has: page.getByRole('rowheader', { name: new RegExp(`^${name}`) }) })

test('Master hazard is in the menu and lists each hazard by type with what counts as it', async ({ page }) => {
  await mockHazardLinks(page)
  await page.goto('/masterdata/hazards')
  await expect(page.getByRole('heading', { name: 'Master hazard' }).first()).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('link', { name: 'Master hazard' }).first()).toHaveAttribute('href', '/masterdata/hazards')
  await expect(table(page)).toContainText('Disaster · 5')
  await expect(table(page)).toContainText('Incident · 1')
  await expect(hazardRow(page, 'Flood')).toContainText('Banjir, Banjir bandang')
  await expect(hazardRow(page, 'Flood')).toContainText('Floods')
  await expect(hazardRow(page, 'Extreme weather')).toContainText('Weather warnings')
  await expect(hazardRow(page, 'Epidemic')).toContainText('Outbreak news')
  await expect(page.getByRole('link', { name: 'Edit hazards in RA configuration' })).toHaveAttribute('href', '/admin/ra-config?tab=hazards')

  await page.getByRole('textbox', { name: 'Search hazards' }).fill('rob')
  await expect(page.getByTestId('hazard-count')).toHaveText('1 hazard')
  await page.getByRole('textbox', { name: 'Search hazards' }).fill('')
  await page.getByRole('combobox', { name: 'Type', exact: true }).click()
  await page.getByRole('option', { name: 'Incident' }).click()
  await expect(page.getByTestId('hazard-count')).toHaveText('1 hazard')
  await expect(table(page)).not.toContainText('Flood')
})

test('the type of event is the group heading, not a column', async ({ page }) => {
  await mockHazardLinks(page)
  await page.goto('/masterdata/hazards')
  await expect(table(page)).toContainText('Disaster · 5', { timeout: 60_000 })
  await expect(table(page).getByRole('columnheader', { name: 'Type' })).toHaveCount(0)
  await expect(table(page).getByRole('combobox')).toHaveCount(0)
})

test('editing a hazard says what moves, confirms, and saves every source at once', async ({ page }) => {
  const calls = await mockHazardLinks(page)
  await page.goto('/masterdata/hazards')
  await page.getByRole('button', { name: 'Edit Flash flood' }).click({ timeout: 60_000 })
  const form = page.getByRole('dialog', { name: 'Flash flood' })
  await expect(form.getByRole('button', { name: 'Save', exact: true })).toBeDisabled()
  await form.getByRole('button', { name: 'BNPB records' }).click()
  await page.getByRole('option', { name: 'Banjir bandang' }).click()
  await page.keyboard.press('Escape')
  await form.getByRole('checkbox', { name: 'Earthquakes' }).check()
  await expect(form.getByTestId('hazard-moves')).toContainText('Moves "Banjir bandang" from Flood to this hazard.')
  await expect(form.getByTestId('hazard-moves')).toContainText('Moves "Earthquakes" from Earthquake to this hazard.')

  await form.getByRole('button', { name: 'Save', exact: true }).click()
  const confirm = page.getByRole('dialog', { name: 'Save links for Flash flood?' })
  await expect(confirm).toContainText('Records from these sources count as Flash flood from now on, everywhere in BCM Tools.')
  await confirm.getByRole('button', { name: 'Cancel' }).click()
  expect(calls).toHaveLength(0)

  await form.getByRole('button', { name: 'Save', exact: true }).click()
  await confirm.getByRole('button', { name: 'Save links' }).click()
  await expect(page.getByText('Links for Flash flood saved').first()).toBeVisible()
  expect(calls).toEqual([{ path: 'H02', body: { bnpb: ['banjir bandang'], gdacs: [], bmkg: ['quake'], firms: [], who: [], openaq: [] } }])
  await expect(hazardRow(page, 'Flash flood')).toContainText('Banjir bandang')

  // The hazard that has a BMKG feed can't give it up: it is moved from the other hazard.
  await page.getByRole('button', { name: 'Edit Flash flood' }).click()
  await expect(form.getByRole('checkbox', { name: 'Earthquakes' })).toBeDisabled()
})

test('without ra.config.manage Master hazard is read-only', async ({ page }) => {
  await mockHazardLinks(page, ['ra.config.view'])
  await page.goto('/masterdata/hazards')
  await expect(hazardRow(page, 'Flood')).toContainText('Banjir', { timeout: 60_000 })
  await expect(page.getByRole('button', { name: /^Edit / })).toHaveCount(0)
})

import { expect, test, type Locator, type Page } from '@playwright/test'
import { mockRaLookups, NEARBY, type LookupOptions } from '../fixtures/lookups'
import { ADDRESS, EMPTY_LOCATION, mockRa } from '../fixtures/ra'
import { mockUserSearch, typeName, type MockUser } from '../fixtures/users'

/**
 * A building's data: the head office Region and Group, the address lists and the zip code area on
 * the map, the user lookup of the recovery team and call tree, the Risk Summary search with its
 * merged matrix, and the nearby emergency places (Geoapify, or the Overpass fallback).
 */
test.setTimeout(90_000)

const NEW_BUILDING = '/masterdata/masterbuilding/new'
const PIN = { latitude: -6.2456, longitude: 106.8022 }
const CITY = { province: 'DKI Jakarta', city: 'Jakarta Selatan', regency_code: '31.74' }

async function mocks(page: Page, options: LookupOptions = {}) {
  const log = await mockRa(page)
  const lookups = await mockRaLookups(page, options)
  return { log, lookups }
}

/** Building 1 as saved with these fields. */
async function building(page: Page, fields: Record<string, unknown>) {
  const location = { ...EMPTY_LOCATION, id: 1, name: 'Griya CIMB Niaga 2', code: 'HO-0001', ...fields }
  await page.route(/\/api\/ra\/locations\/1$/, (route) => (route.request().method() === 'GET'
    ? route.fulfill({ json: location })
    : route.fulfill({ json: { ...location, ...route.request().postDataJSON() as object } })))
}

function select(page: Page, label: string) {
  return page.getByRole('button', { name: label, exact: true })
}

async function pick(page: Page, label: string, option: string | RegExp) {
  await select(page, label).click()
  await page.getByRole('option', { name: option, exact: typeof option === 'string' }).click()
  await expect(page.getByRole('listbox')).toHaveCount(0)
}

async function typeZip(page: Page, zip: string) {
  await select(page, 'Zip code').click()
  await page.getByPlaceholder('Search or type five digits…').fill(zip)
  await page.getByRole('option', { name: `Use zip code ${zip}`, exact: true }).click()
  await expect(page.getByRole('listbox')).toHaveCount(0)
}

/** A head office building needs its region (Sub Directorate) and Group. */
const ORGANIZATION = { sub_directorate: 'General Services', org_group: 'Facilities', directorate: 'OPS' }
async function pickOrganization(page: Page) {
  await pick(page, 'Sub-directorate', 'General Services')
  await pick(page, 'Group of the sub-directorate', 'Facilities')
}

async function nameAndAddress(page: Page) {
  await page.getByRole('textbox', { name: /Building name/ }).fill('Menara Sentraya')
  await page.getByRole('textbox', { name: /^Address/ }).fill('Jl. Iskandarsyah Raya')
}

// --- a head office building's Region and Group ---------------------------------------------------

test('a head office building picks its region and group, and the directorate follows', async ({ page }) => {
  const { log } = await mocks(page)
  await page.goto(NEW_BUILDING)
  await expect(select(page, 'Sub-directorate')).toBeVisible({ timeout: 60_000 })
  await expect(select(page, 'Group of the sub-directorate')).toBeDisabled()
  await expect(page.getByText('Choose the region first.')).toBeVisible()
  await expect(page.getByText('In the building\'s own words. Optional.')).toBeVisible()
  // All three follow the region and are read-only.
  for (const label of ['Directorate', 'Sub Directorate', 'Group']) {
    await expect(page.getByRole('textbox', { name: label, exact: true })).toBeDisabled()
  }
  await expect(page.getByText('Autofilled from the form.')).toHaveCount(3)

  await pick(page, 'Sub-directorate', 'General Services')
  await expect(page.getByRole('textbox', { name: 'Directorate', exact: true })).toHaveValue('OPS')
  await expect(page.getByRole('textbox', { name: 'Sub Directorate', exact: true })).toHaveValue('General Services')
  await pick(page, 'Group of the sub-directorate', 'Facilities')
  await expect(page.getByRole('textbox', { name: 'Group', exact: true })).toHaveValue('Facilities')

  await page.getByRole('textbox', { name: 'Region Description' }).fill('The head office floors')
  await nameAndAddress(page)
  await typeZip(page, '12920')
  await page.getByRole('button', { name: 'Add head office' }).click()
  await expect.poll(() => log.created.length).toBe(1)
  expect(log.created[0]).toMatchObject({
    kind: 'head_office', region_description: 'The head office floors', sub_directorate: 'General Services', org_group: 'Facilities', directorate: 'OPS',
  })
  expect(log.created[0]).not.toHaveProperty('region')
  expect(log.created[0]).not.toHaveProperty('area')
})

test('a new head office building starts with the user\'s own region and group; a shared region asks for the directorate', async ({ page }) => {
  await mocks(page)
  await page.route('**/api/me/profile', (route) => route.fulfill({ json: {
    id: 1, display_name: 'Test User', email: 'test@example.com', directorate: 'OPS', sub_directorate: 'General Services', org_group: 'Facilities',
  } }))
  await page.goto(NEW_BUILDING)
  await expect(select(page, 'Sub-directorate')).toContainText('General Services', { timeout: 60_000 })
  await expect(select(page, 'Group of the sub-directorate')).toContainText('Facilities')
  await expect(page.getByRole('textbox', { name: 'Directorate', exact: true })).toHaveValue('OPS')

  // In two directorates: the user's stays, and they may pick the other of the two.
  await pick(page, 'Sub-directorate', 'Shared Services')
  await expect(page.getByText('This region is in more than one directorate. Pick one.')).toBeVisible()
  await expect(select(page, 'Directorate')).toContainText('OPS')
  await select(page, 'Directorate').click()
  await expect(page.getByRole('option')).toHaveText(['OPS', 'Technology'])
  await page.getByRole('option', { name: 'Technology', exact: true }).click()
  await expect(select(page, 'Directorate')).toContainText('Technology')

  await pick(page, 'Sub-directorate', 'Digital')
  await expect(page.getByText('This region has no groups.')).toBeVisible()
  await expect(select(page, 'Group of the sub-directorate')).toBeDisabled()
  await expect(page.getByRole('textbox', { name: 'Directorate', exact: true })).toHaveValue('Technology')
})

test('a saved head office building keeps a region and group that are no longer listed', async ({ page }) => {
  await mocks(page)
  await building(page, { sub_directorate: 'Closed Unit', org_group: 'Old Group', directorate: 'OPS' })
  await page.goto('/admin/buildings/1')
  await expect(select(page, 'Sub-directorate')).toContainText('Closed Unit', { timeout: 60_000 })
  await expect(select(page, 'Group of the sub-directorate')).toContainText('Old Group')
  await expect(page.getByRole('textbox', { name: 'Directorate', exact: true })).toHaveValue('OPS')
  await select(page, 'Sub-directorate').click()
  await expect(page.getByRole('option').first()).toHaveText('Closed Unit')
})

// --- the address lists ---------------------------------------------------------------------------

test('province, city, district and zip code follow each other, and a change clears what comes after', async ({ page }) => {
  const { log } = await mocks(page)
  await page.goto(NEW_BUILDING)
  await expect(select(page, 'Province')).toBeEnabled({ timeout: 60_000 })
  await expect(select(page, 'City')).toBeDisabled()
  await expect(select(page, 'District')).toBeDisabled()

  await pick(page, 'Province', 'DKI Jakarta')
  await expect(select(page, 'District')).toBeDisabled()
  await pick(page, 'City', 'Kota Jakarta Selatan')
  await pick(page, 'District', 'Kebayoran Baru')
  await select(page, 'Zip code').click()
  // The district's postal codes, each once, with the villages that use it.
  await expect(page.getByRole('option')).toHaveCount(2)
  await expect(page.getByRole('option', { name: /^12160/ })).toContainText('Melawai, Pulo')
  await page.getByRole('option', { name: /^12160/ }).click()
  await expect(select(page, 'Zip code')).toContainText('12160')

  await pick(page, 'Province', 'Jawa Barat')
  await expect(select(page, 'City')).not.toContainText('Jakarta')
  await expect(select(page, 'District')).toBeDisabled()
  await expect(select(page, 'Zip code')).not.toContainText('12160')

  await pick(page, 'City', 'Kota Bandung')
  await pick(page, 'District', 'Bandung Wetan')
  await pick(page, 'Zip code', /^10330/)
  await pickOrganization(page)
  await nameAndAddress(page)
  await page.getByRole('button', { name: 'Add head office' }).click()
  await expect.poll(() => log.created.length).toBe(1)
  expect(log.created[0]).toMatchObject({
    province: 'Jawa Barat', province_code: '32', city: 'Kota Bandung', regency_code: '32.73', district: 'Bandung Wetan', district_code: '32.73.09', zip_code: '10330',
  })
})

test('a zip code typed first fills the places, and asks when it is in several districts', async ({ page }) => {
  await mocks(page)
  await page.goto(NEW_BUILDING)
  await expect(select(page, 'Province')).toBeEnabled({ timeout: 60_000 })
  await page.getByRole('button', { name: 'Add head office' }).click()
  await expect(page.getByText('Enter the province.')).toBeVisible()
  await typeZip(page, '12120')
  // Filled places drop their messages.
  await expect(page.getByText(/^Enter the (province|city|district|zip code)\.$/)).toHaveCount(0)
  await expect(select(page, 'Province')).toContainText('DKI Jakarta')
  await expect(select(page, 'City')).toContainText('Kota Jakarta Selatan')
  await expect(select(page, 'District')).toContainText('Kebayoran Baru')
  await expect(select(page, 'Zip code')).toContainText('12120')

  await typeZip(page, '10330')
  await expect(page.getByText('Zip code 10330 covers several districts. Pick one.')).toBeVisible()
  await expect(select(page, 'District')).toBeDisabled()
  await page.getByRole('button', { name: 'Bandung Wetan, Kota Bandung, Jawa Barat' }).click()
  await expect(select(page, 'Province')).toContainText('Jawa Barat')
  await expect(select(page, 'City')).toContainText('Kota Bandung')
  await expect(select(page, 'District')).toContainText('Bandung Wetan')
  await expect(page.getByText('covers several districts')).toHaveCount(0)
})

test('a saved address that is not in the list stays, with a hint to pick it', async ({ page }) => {
  await mocks(page)
  await building(page, { province: 'DKI Jakarta', city: 'Jakarta Selatan', district: 'Setiabudi', zip_code: '12920', address: 'Jl. Sudirman', ...ORGANIZATION })
  await page.goto('/admin/buildings/1')
  await expect(select(page, 'City')).toContainText('Jakarta Selatan', { timeout: 60_000 })
  await expect(page.getByText('Pick it from the list.')).toBeVisible()
  await expect(select(page, 'District')).toBeDisabled()
  await expect(select(page, 'District')).toContainText('Setiabudi')

  const request = page.waitForRequest((r) => r.method() === 'PUT' && r.url().endsWith('/api/ra/locations/1'))
  await page.getByRole('button', { name: 'Save head office' }).click()
  const sent = (await request).postDataJSON() as Record<string, unknown>
  expect(sent).toMatchObject({ province: 'DKI Jakarta', city: 'Jakarta Selatan', district: 'Setiabudi', zip_code: '12920' })
  expect(sent).not.toHaveProperty('regency_code')
})

test('without the region list the address is typed, and the building still saves', async ({ page }) => {
  const { log } = await mocks(page, { wilayahDown: true })
  await page.goto(NEW_BUILDING)
  await expect(page.getByText('The region list can\'t be reached right now. Type the address instead.')).toBeVisible({ timeout: 60_000 })
  await pickOrganization(page)
  await nameAndAddress(page)
  await page.getByRole('textbox', { name: /^Province/ }).fill('DKI Jakarta')
  await page.getByRole('textbox', { name: /^City/ }).fill('Jakarta Selatan')
  await page.getByRole('textbox', { name: /^District/ }).fill('Setiabudi')
  await page.getByRole('textbox', { name: /^Zip code/ }).fill('12920')
  await page.getByRole('button', { name: 'Add head office' }).click()
  await expect.poll(() => log.created.length).toBe(1)
  expect(log.created[0]).toMatchObject({ province: 'DKI Jakarta', city: 'Jakarta Selatan', zip_code: '12920' })
  expect(log.created[0]).not.toHaveProperty('province_code')
})

// --- while a list is being read ------------------------------------------------------------------

/** Keeps the requests matching `pattern` unanswered until the returned function is called. */
async function hold(page: Page, pattern: RegExp) {
  let release = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(pattern, async (route) => {
    await gate
    await route.fallback()
  })
  return release
}

test('an address list being read says what is loading, never that there is no data', async ({ page }) => {
  await mocks(page)
  const provinces = await hold(page, /\/api\/wilayah\/provinces/)
  const cities = await hold(page, /\/api\/wilayah\/regencies\//)
  const districts = await hold(page, /\/api\/wilayah\/districts\//)
  const zips = await hold(page, /\/api\/wilayah\/villages\//)
  await page.goto(NEW_BUILDING)
  await expect(select(page, 'Province')).toContainText('Loading provinces…', { timeout: 60_000 })
  await expect(page.getByRole('status').filter({ hasText: 'Loading provinces…' })).toBeVisible()
  provinces()

  await pick(page, 'Province', 'DKI Jakarta')
  await expect(page.getByRole('status').filter({ hasText: 'Loading cities of DKI Jakarta…' })).toBeVisible()
  await select(page, 'City').click()
  // The open list, still empty, says why.
  const empty = page.locator('[data-slot="empty"]')
  await expect(empty).toHaveText('Loading cities of DKI Jakarta…')
  await expect(page.getByText('No data')).toHaveCount(0)
  cities()
  await page.getByRole('option', { name: 'Kota Jakarta Selatan', exact: true }).click()

  await select(page, 'District').click()
  await expect(empty).toHaveText('Loading districts of Kota Jakarta Selatan…')
  await expect(page.getByText('No data')).toHaveCount(0)
  districts()
  await page.getByRole('option', { name: 'Kebayoran Baru', exact: true }).click()

  await select(page, 'Zip code').click()
  await expect(empty).toHaveText('Loading zip codes of Kebayoran Baru…')
  await expect(page.getByText('No data')).toHaveCount(0)
  zips()
  await expect(page.getByRole('option')).toHaveCount(2)
  await expect(page.getByText(/^Loading /)).toHaveCount(0)
})

test('looking up a typed zip code and a region\'s groups are said to be loading', async ({ page }) => {
  await mocks(page)
  const groups = await hold(page, /\/api\/ra\/org-options\?/)
  const lookup = await hold(page, /\/api\/wilayah\/postal-codes\//)
  await page.goto(NEW_BUILDING)
  await expect(select(page, 'Province')).toBeEnabled({ timeout: 60_000 })
  await pick(page, 'Sub-directorate', 'General Services')
  await expect(page.getByRole('status').filter({ hasText: 'Loading groups of General Services…' })).toBeVisible()
  groups()
  await expect(select(page, 'Group of the sub-directorate')).toBeEnabled()
  await expect(page.getByText(/^Loading groups/)).toHaveCount(0)

  await typeZip(page, '12120')
  await expect(page.getByRole('status').filter({ hasText: 'Looking up zip code 12120…' })).toBeVisible()
  lookup()
  await expect(select(page, 'Province')).toContainText('DKI Jakarta')
  await expect(page.getByText(/^Looking up zip code/)).toHaveCount(0)
})

test('the zip code area, the nearby places and a user search say they are loading', async ({ page }) => {
  await mocks(page)
  await mockUserSearch(page, PEOPLE)
  await building(page, { ...PIN, zip_code: '12160', contacts: [] })
  const area = await hold(page, /\/api\/wilayah\/postal-codes\//)
  const nearby = await hold(page, /nearby-emergency/)
  const users = await hold(page, /\/api\/users\?/)

  await page.goto('/admin/buildings/1?tab=map')
  await expect(page.getByTestId('zip-area')).toHaveText('Loading the area of zip code 12160…', { timeout: 60_000 })
  area()
  await expect(page.getByTestId('zip-area')).toHaveText('Showing the area of zip code 12160.')

  await page.getByRole('tab', { name: 'Emergency contacts' }).click()
  await expect(page.getByText('Looking for nearby hospitals, police and fire stations…')).toBeVisible()
  nearby()
  await expect(page.getByRole('textbox', { name: 'Hospital 1' })).toHaveValue('RS Pondok Indah')
  await expect(page.getByText(/^Looking for nearby/)).toHaveCount(0)

  // The suggestions are untouched drafts, so leaving the tab asks nothing.
  await page.getByRole('tab', { name: 'Recovery team' }).click()
  await page.getByRole('button', { name: 'Add role to Core Support Team' }).click()
  await select(page, 'Name, Core Support Team role 1 row 1').click()
  await expect(page.getByText('Searching users…')).toBeVisible()
  await expect(page.getByText('No data')).toHaveCount(0)
  users()
  await expect(page.getByRole('option', { name: /Citra/ })).toBeVisible()
  await expect(page.getByText('Searching users…')).toHaveCount(0)
})

// --- the zip code area on the map ----------------------------------------------------------------

/** How the drawn area sits in the map: its width as a share of the map's, and how far its middle
 *  is from the map's. */
async function framing(map: Locator) {
  const frame = (await map.boundingBox())!
  const boxes = await map.locator('path.ra-focus').evaluateAll((paths) => paths.map((path) => path.getBoundingClientRect().toJSON() as DOMRect))
  if (!boxes.length) return null
  const left = Math.min(...boxes.map((box) => box.left))
  const right = Math.max(...boxes.map((box) => box.right))
  const top = Math.min(...boxes.map((box) => box.top))
  const bottom = Math.max(...boxes.map((box) => box.bottom))
  const { x, y } = await map.evaluate((element) => element.getBoundingClientRect().toJSON() as DOMRect)
  return {
    share: Math.max((right - left) / frame.width, (bottom - top) / frame.height),
    off: Math.hypot((left + right) / 2 - (x + frame.width / 2), (top + bottom) / 2 - (y + frame.height / 2)),
  }
}

async function expectFitted(map: Locator) {
  // Large enough to read, small enough to be wholly in view, and in the middle.
  await expect.poll(async () => {
    const found = await framing(map)
    return Boolean(found && found.share > 0.25 && found.share <= 1 && found.off < 30)
  }).toBe(true)
}

test('the Map tab outlines the zip code area and fits it, with the pin', async ({ page }) => {
  await mocks(page)
  await building(page, { ...PIN, zip_code: '12160' })
  await page.goto('/admin/buildings/1?tab=map')
  const map = page.getByRole('region', { name: /^Map of Griya/ })
  await expect(map.locator('path.ra-focus')).toHaveCount(2, { timeout: 60_000 })
  await expect(page.getByTestId('zip-area')).toHaveText('Showing the area of zip code 12160.')
  await expectFitted(map)
  await expect(map.getByRole('button', { name: 'Location pin' })).toBeVisible()
})

test('on a new building the map follows the zip code picked', async ({ page }) => {
  await mocks(page)
  await page.goto('/ra/manage/new')
  await page.getByLabel('Reason for assessment').click({ timeout: 60_000 })
  await page.getByRole('option', { name: /New building/ }).click()
  await typeZip(page, '12160')
  await page.getByRole('tab', { name: 'Map' }).click()
  const map = page.getByRole('region', { name: /^Map of/ })
  await expect(map.locator('path.ra-focus')).toHaveCount(2)
  await expectFitted(map)

  await page.getByRole('tab', { name: 'Details' }).click()
  await pick(page, 'Zip code', /^12120/)
  await page.getByRole('tab', { name: 'Map' }).click()
  await expect(page.getByTestId('zip-area')).toHaveText('Showing the area of zip code 12120.')
  await expect(map.locator('path.ra-focus')).toHaveCount(1)
  await expectFitted(map)
})

test('without boundaries the map goes to the villages of the zip code', async ({ page }) => {
  await mocks(page)
  await page.route(/\/api\/wilayah\/paths\//, (route) => route.fulfill({ status: 404, json: { error: 'not_found' } }))
  await building(page, { zip_code: '12160' })
  const tiles: number[] = []
  page.on('request', (request) => {
    const zoom = /\/e2e-tiles\/(\d+)\//.exec(request.url())?.[1]
    if (zoom) tiles.push(Number(zoom))
  })
  await page.goto('/admin/buildings/1?tab=map')
  await expect(page.getByTestId('zip-area')).toHaveText('Showing the area of zip code 12160.', { timeout: 60_000 })
  // From the whole country down to the streets.
  await expect.poll(() => tiles.at(-1) ?? 0).toBeGreaterThanOrEqual(14)
})

// --- the recovery team and call tree -------------------------------------------------------------

const PEOPLE: MockUser[] = [
  { id: 1, display_name: 'Andi', email: 'andi@example.com', directorate: 'Operations', mobile_phone: '0811-1111', division: 'Cash' },
  { id: 3, display_name: 'Citra', email: 'citra@example.com', directorate: 'Finance', mobile_phone: '0813-3333', division: 'Tax' },
]

test('a recovery team name is picked from the users, narrowed by a filter, or typed as a note', async ({ page }) => {
  const { log } = await mocks(page)
  await mockUserSearch(page, PEOPLE)
  await building(page, {})
  await page.goto('/admin/buildings/1?tab=team')
  await page.getByRole('button', { name: 'Add role to Core Support Team' }).click({ timeout: 60_000 })
  const role = page.getByRole('region', { name: 'Role 1, Core Support Team' })
  await role.getByRole('textbox', { name: 'Role 1, Core Support Team' }).fill('Legal')

  await role.getByRole('button', { name: 'Filters', exact: true }).click()
  const filters = page.getByRole('dialog', { name: /^Filters/ })
  await filters.getByRole('button', { name: 'Directorate', exact: true }).click()
  await page.getByRole('option', { name: 'Finance', exact: true }).click()
  await expect(page.getByRole('listbox')).toHaveCount(0)
  // Its button, now counting the pick, closes the filters again.
  await role.getByRole('button', { name: 'Filters, 1 active' }).click()
  await expect(filters).toHaveCount(0)
  const name = 'Name, Core Support Team role 1 row 1'
  await select(page, name).click()
  await expect(page.getByRole('option', { name: /Citra/ })).toBeVisible()
  await expect(page.getByRole('option', { name: /Andi/ })).toHaveCount(0)
  await page.getByRole('option', { name: /Citra/ }).click()
  await expect(select(page, name)).toHaveText('Citra')
  const mobile = page.getByRole('textbox', { name: 'Mobile, Core Support Team role 1 row 1' })
  await expect(mobile).toHaveValue('0813-3333')
  // Still editable.
  await mobile.fill('Ext. 2101')

  await page.getByRole('button', { name: 'Add member for role 1, Core Support Team' }).click()
  await typeName(page, 'Name, Core Support Team role 1 row 2', '(Sesuai Shift)')
  await page.getByRole('textbox', { name: 'Mobile, Core Support Team role 1 row 2' }).fill('(Sesuai Shift)')
  await page.getByRole('button', { name: 'Save recovery team' }).click()
  await expect(page.getByText('Recovery team saved').first()).toBeVisible()
  // The picked user goes with the name; the note is no user.
  expect(log.lists['recovery-team']![0]).toEqual({ members: [
    { team: 'core_support_team', role: 'Legal', name: 'Citra', mobile: 'Ext. 2101', home_phone: null, user_id: 3 },
    { team: 'core_support_team', role: 'Legal', name: '(Sesuai Shift)', mobile: '(Sesuai Shift)', home_phone: null },
  ] })
})

test('a call tree contact picked from the users fills the empty mobile and division, and sends the user', async ({ page }) => {
  await mocks(page)
  await mockUserSearch(page, PEOPLE)
  await building(page, {})
  const sent: Record<string, unknown>[] = []
  await page.route(/\/api\/ra\/locations\/1\/call-tree$/, (route) => {
    sent.push(route.request().postDataJSON() as Record<string, unknown>)
    return route.fulfill({ json: { ...EMPTY_LOCATION, id: 1 } })
  })
  await page.goto('/admin/buildings/1?tab=calltree')
  await page.getByRole('button', { name: 'Add caller to Level 1 call tree' }).click({ timeout: 60_000 })
  await page.getByRole('textbox', { name: 'Caller 1, Level 1 call tree' }).fill('LICOM')
  await page.getByRole('textbox', { name: 'Mobile, Level 1 call tree caller 1 row 1' }).fill('Ext. 1')
  await select(page, 'Contact, Level 1 call tree caller 1 row 1').click()
  await page.getByRole('option', { name: /Andi/ }).click()
  // The mobile typed stays; the empty division comes from the profile.
  await expect(page.getByRole('textbox', { name: 'Mobile, Level 1 call tree caller 1 row 1' })).toHaveValue('Ext. 1')
  await expect(page.getByRole('textbox', { name: 'Division or role, Level 1 call tree caller 1 row 1' })).toHaveValue('Cash')
  await page.getByRole('button', { name: 'Add contact for caller 1, Level 1 call tree' }).click()
  await typeName(page, 'Contact, Level 1 call tree caller 1 row 2', 'Vendor security')
  await page.getByRole('textbox', { name: 'Mobile, Level 1 call tree caller 1 row 2' }).fill('0800')
  await page.getByRole('button', { name: 'Save call tree' }).click()
  await expect.poll(() => sent.length).toBe(1)
  expect(sent[0]).toEqual({ entries: [
    { level: 1, caller: 'LICOM', contact_name: 'Andi', division: 'Cash', mobile: 'Ext. 1', home_phone: null, user_id: 1 },
    { level: 1, caller: 'LICOM', contact_name: 'Vendor security', division: null, mobile: '0800', home_phone: null },
  ] })
})

// --- the Risk Summary ----------------------------------------------------------------------------

test('the Risk Summary search narrows the levels and the matrix, and stays in the URL', async ({ page }) => {
  await mockRa(page)
  await page.goto('/ra/manage/1?tab=summary')
  const search = page.getByRole('textbox', { name: 'Search hazards' })
  await expect(search).toBeVisible({ timeout: 60_000 })
  const high = page.getByRole('button', { name: /^High: \d+ hazards?$/ })
  await expect(high.locator('[class*="eye-off"]')).toHaveCount(1)
  await high.click()
  await expect(high).toHaveAttribute('aria-expanded', 'false')
  await expect(high.locator('[class*="eye-off"]')).toHaveCount(0)
  await expect(high.locator('[class*="eye"]')).toHaveCount(1)

  await search.fill('Peretasan Sistem')
  await expect(page.getByText('1 of 32 hazards', { exact: true })).toBeVisible()
  await expect(page).toHaveURL(/hazard_q=Peretasan(\+|%20)Sistem/)
  // The level with the match opens on its own; the others say there is none.
  await expect(page.getByRole('button', { name: 'High: 1 hazard' })).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByRole('button', { name: 'Peretasan Sistem Komputer' })).toBeVisible()
  await expect(page.getByText('No matching hazards', { exact: true })).toHaveCount(3)
  await page.getByRole('button', { name: 'Show the risk assessment matrix table' }).click()
  const matrix = page.getByRole('table', { name: 'Risk assessment matrix' })
  await expect(matrix.locator('tbody tr')).toHaveCount(1)

  // By the hazard's code too, and the term comes back with the page.
  await search.fill('H28')
  await expect(page.getByText('1 of 32 hazards', { exact: true })).toBeVisible()
  await page.reload()
  await expect(search).toHaveValue('H28', { timeout: 60_000 })
  await expect(page.getByText('1 of 32 hazards', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Clear search' }).click()
  await expect(search).toHaveValue('')
  await expect(page).not.toHaveURL(/hazard_q/)
  await expect(page.getByText(/of 32 hazards/)).toHaveCount(0)
  await expect(page.getByText('No matching hazards')).toHaveCount(0)
})

test('the Risk Assessment Matrix lists the highest residual risk first, without a change column', async ({ page }) => {
  await mockRa(page)
  await page.goto('/ra/manage/1?tab=summary')
  const toggle = page.getByRole('button', { name: 'Show the risk assessment matrix table' })
  await expect(toggle.locator('[class*="eye"]')).toHaveCount(1, { timeout: 60_000 })
  await toggle.click()
  await expect(page.getByRole('button', { name: 'Hide the risk assessment matrix table' }).locator('[class*="eye-off"]')).toHaveCount(1)
  const matrix = page.getByRole('table', { name: 'Risk assessment matrix' })
  await expect(matrix.getByRole('columnheader', { name: 'Gross risk' })).toBeVisible()
  await expect(matrix.getByRole('columnheader', { name: 'Change' })).toHaveCount(0)
  const rows = matrix.locator('tbody tr')
  const cells = await rows.evaluateAll((list) => list.map((row) => [...row.querySelectorAll('td')].map((cell) => cell.textContent!.trim())))
  expect(cells.length).toBeGreaterThan(5)
  const rank: Record<string, number> = { 'High': 3, 'Medium': 2, 'Low': 1, 'Not applicable': 0 }
  const order = cells.map((row) => rank[row[5]!]! * 10 + rank[row[2]!]!)
  expect(order).toEqual([...order].sort((a, b) => b - a))
  // Gross and residual only: probability, impact and level of each.
  for (const row of cells) expect(row).toHaveLength(6)
})

// --- nearby emergency places ---------------------------------------------------------------------

const WARDEN = { kind: 'floor_warden', seq: 1, name: 'Satrio', phone: '0819', group_name: 'SCRG', floor: '1', address: null }

test('hospital, police and fire brigade start with the nearest places, saved only by Save contacts', async ({ page }) => {
  const { log, lookups } = await mocks(page)
  await building(page, { ...PIN, ...CITY, contacts: [WARDEN] })
  await page.goto('/admin/buildings/1?tab=contacts')
  await expect(page.getByRole('textbox', { name: 'Hospital 1' })).toHaveValue('RS Pondok Indah', { timeout: 60_000 })
  await expect(page.getByRole('textbox', { name: 'Police station 1' })).toHaveValue('Polsek Pondok Aren')
  await expect(page.getByRole('textbox', { name: 'Fire brigade 1' })).toHaveValue('Pos Damkar Bintaro')
  await expect(page.getByText('From the nearby places, check before saving')).toHaveCount(3)
  await expect(page.getByText('1,2 km away')).toBeVisible()
  // Geoapify's credit, in the form it asks for, beside OpenStreetMap's.
  await expect(page.getByText('Places from OpenStreetMap, via Geoapify. Powered by')).toBeVisible()
  const geoapify = page.getByRole('link', { name: 'Geoapify', exact: true })
  await expect(geoapify).toHaveAttribute('href', 'https://www.geoapify.com/')
  await expect(geoapify).not.toHaveAttribute('rel', /nofollow/)
  await expect(page.getByRole('link', { name: '© OpenStreetMap contributors' })).toHaveAttribute('href', 'https://www.openstreetmap.org/copyright')
  // Asked with the pin and the building's city, not its id: the same lookup an unsaved form makes.
  expect(lookups.nearby).toHaveLength(1)
  const asked = new URL(lookups.nearby[0]!, 'http://localhost').searchParams
  expect(Object.fromEntries(asked)).toMatchObject({ lat: '-6.2456', lng: '106.8022', province: 'DKI Jakarta', city: 'Jakarta Selatan' })

  // Drafts: nothing saved, and leaving the tab asks nothing.
  await page.getByRole('tab', { name: 'Details' }).click()
  await expect(page.getByRole('tab', { name: 'Details' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('dialog', { name: 'Discard unsaved changes?' })).toHaveCount(0)
  expect(log.lists.contacts).toBeUndefined()
  await page.getByRole('tab', { name: 'Emergency contacts' }).click()
  await expect(page.getByRole('textbox', { name: 'Police station 1' })).toHaveValue('Polsek Pondok Aren')

  // OpenStreetMap had no phone for the police: it is asked for, never made up.
  await page.getByRole('button', { name: 'Save contacts' }).click()
  await expect(page.getByText('Required.')).toHaveCount(1)
  expect(log.lists.contacts).toBeUndefined()
  await page.getByRole('textbox', { name: 'Phone' }).nth(2).fill('(021) 555 0110')
  await page.getByRole('button', { name: 'Save contacts' }).click()
  await expect(page.getByText('Contacts saved').first()).toBeVisible()
  const contacts = log.lists.contacts![0]!.contacts as Record<string, unknown>[]
  expect(contacts.map((row) => [row.kind, row.name, row.osm_ref])).toEqual([
    ['floor_warden', 'Satrio', undefined],
    ['hospital', 'RS Pondok Indah', 'osm:node/1'],
    ['police', 'Polsek Pondok Aren', 'osm:way/3'],
    ['fire_brigade', 'Pos Damkar Bintaro', 'osm:node/4'],
  ])
})

test('an edited suggestion is an unsaved change, and Nearby places adds others once', async ({ page }) => {
  await mocks(page)
  await building(page, { ...PIN, contacts: [WARDEN] })
  await page.goto('/admin/buildings/1?tab=contacts')
  await expect(page.getByRole('textbox', { name: 'Hospital 1' })).toHaveValue('RS Pondok Indah', { timeout: 60_000 })

  await page.getByRole('button', { name: 'Nearby places: Hospitals' }).click()
  const list = page.getByRole('dialog', { name: 'Nearby: Hospitals' })
  const first = list.getByRole('listitem', { name: 'RS Pondok Indah' })
  await expect(first.getByText('Already added')).toBeVisible()
  await expect(first.getByText('1,2 km away')).toBeVisible()
  const second = list.getByRole('listitem', { name: NEARBY.kinds.hospital[1]!.name })
  await expect(first.getByRole('link', { name: 'View on OpenStreetMap' })).toHaveAttribute('href', 'https://www.openstreetmap.org/node/1')
  // A place without an OpenStreetMap link has no "View on OpenStreetMap".
  await expect(second.getByRole('link', { name: 'View on OpenStreetMap' })).toHaveCount(0)
  await expect(list.getByRole('link', { name: 'Geoapify', exact: true })).toBeVisible()
  await expect(list.getByRole('link', { name: '© OpenStreetMap contributors' })).toBeVisible()
  await second.getByRole('button', { name: 'Use RS Premier Bintaro' }).click()
  await expect(list).toHaveCount(0)
  await expect(page.getByRole('textbox', { name: 'Hospital 2' })).toHaveValue('RS Premier Bintaro')

  await page.getByRole('tab', { name: 'Details' }).click()
  await expect(page.getByRole('dialog', { name: 'Discard unsaved changes?' })).toBeVisible()
})

test('a contact whose name or address is changed is no longer linked to its nearby place', async ({ page }) => {
  const { log } = await mocks(page)
  await building(page, { ...PIN, contacts: [WARDEN] })
  await page.goto('/admin/buildings/1?tab=contacts')
  const hospital = page.getByRole('textbox', { name: 'Hospital 1' })
  await expect(hospital).toHaveValue('RS Pondok Indah', { timeout: 60_000 })
  await expect(page.getByText('From the nearby places, check before saving')).toHaveCount(3)

  // Only the case and the spaces differ: still the place's own name.
  await hospital.fill('  rs   pondok INDAH ')
  await expect(page.getByText('From the nearby places, check before saving')).toHaveCount(3)
  // Another name: the user's own contact, with no badge, distance or update.
  await hospital.fill('RS Pondok Indah Wing B')
  await expect(page.getByText('From the nearby places, check before saving')).toHaveCount(2)
  await expect(page.getByText('Typed in by you. Not linked to a nearby place.')).toHaveCount(1)
  // Changing it back doesn't link it again: the place is added again from Nearby places.
  await hospital.fill('RS Pondok Indah')
  await expect(page.getByText('Typed in by you. Not linked to a nearby place.')).toHaveCount(1)
  await page.getByRole('button', { name: 'Nearby places: Hospitals' }).click()
  const list = page.getByRole('dialog', { name: 'Nearby: Hospitals' })
  await expect(list.getByRole('listitem', { name: 'RS Pondok Indah' }).getByText('Already added')).toHaveCount(0)
  await expect(list.getByRole('button', { name: 'Use RS Pondok Indah' })).toBeVisible()
  await page.keyboard.press('Escape')

  // A changed address unlinks too; a phone number added keeps the link (the police station).
  await page.getByRole('textbox', { name: 'Address' }).nth(2).fill('Jl. Lain No. 1')
  await expect(page.getByText('Typed in by you. Not linked to a nearby place.')).toHaveCount(2)
  await page.getByRole('textbox', { name: 'Phone' }).nth(2).fill('(021) 555 0110')
  await page.getByRole('button', { name: 'Save contacts' }).click()
  await expect(page.getByText('Contacts saved').first()).toBeVisible()
  const contacts = log.lists.contacts![0]!.contacts as Record<string, unknown>[]
  expect(contacts.map((row) => [row.kind, row.osm_ref])).toEqual([
    ['floor_warden', undefined],
    ['hospital', undefined],
    ['police', 'osm:way/3'],
    ['fire_brigade', undefined],
  ])
})

test('the Overpass fallback is credited to OpenStreetMap alone', async ({ page }) => {
  await mocks(page, { source: 'overpass' })
  await building(page, { ...PIN, contacts: [] })
  await page.goto('/admin/buildings/1?tab=contacts')
  await expect(page.getByRole('textbox', { name: 'Hospital 1' })).toHaveValue('RS Pondok Indah', { timeout: 60_000 })
  await expect(page.getByRole('link', { name: '© OpenStreetMap contributors' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Geoapify', exact: true })).toHaveCount(0)
  await expect(page.getByText('via Geoapify')).toHaveCount(0)
})

test('contacts saved with the older or Geoapify reference are marked as already added', async ({ page }) => {
  await mocks(page)
  const saved = (name: string, osm_ref: string, seq: number) => ({ kind: 'hospital', seq, name, phone: '1', group_name: null, floor: null, address: 'Jl. A', osm_ref })
  // Saved under other names: only the reference tells.
  await building(page, { ...PIN, contacts: [saved('Old name', 'node/1', 1), saved('Other name', 'geoapify:51abc', 2)] })
  await page.goto('/admin/buildings/1?tab=contacts')
  // Credited while the places they came from are shown.
  await expect(page.getByRole('link', { name: '© OpenStreetMap contributors' })).toBeVisible({ timeout: 60_000 })
  await page.getByRole('button', { name: 'Nearby places: Hospitals' }).click()
  const list = page.getByRole('dialog', { name: 'Nearby: Hospitals' })
  await expect(list.getByText('Already added')).toHaveCount(2)
  await expect(list.getByRole('button', { name: /^Use / })).toHaveCount(0)
})

test('a contact saved from a record merged into a place marks that place as added', async ({ page }) => {
  await mocks(page)
  // The hospital's building (a way) was saved before it was merged into the point shown now.
  await page.route(/nearby-emergency/, (route) => route.fulfill({ json: {
    ...NEARBY,
    kinds: { ...NEARBY.kinds, hospital: [{ ...NEARBY.kinds.hospital[0]!, also_refs: ['osm:way/99'] }, NEARBY.kinds.hospital[1]!] },
  } }))
  await building(page, { ...PIN, contacts: [{ kind: 'hospital', seq: 1, name: 'Old name', phone: '1', group_name: null, floor: null, address: 'Jl. A', osm_ref: 'way/99' }] })
  await page.goto('/admin/buildings/1?tab=contacts')
  await page.getByRole('button', { name: 'Nearby places: Hospitals' }).click({ timeout: 60_000 })
  const list = page.getByRole('dialog', { name: 'Nearby: Hospitals' })
  await expect(list.getByRole('listitem', { name: 'RS Pondok Indah' }).getByText('Already added')).toBeVisible()
  await expect(list.getByRole('button', { name: 'Use RS Premier Bintaro' })).toBeVisible()
})

test('without a pin the contacts list the places of the building\'s city by name', async ({ page }) => {
  const { lookups } = await mocks(page)
  await building(page, { ...CITY, contacts: [] })
  await page.goto('/admin/buildings/1?tab=contacts')
  await page.getByRole('button', { name: 'Nearby places: Hospitals' }).click({ timeout: 60_000 })
  const list = page.getByRole('dialog', { name: 'Nearby: Hospitals' })
  await expect(list.getByText('The places of Jakarta Selatan, by name.')).toBeVisible()
  // By name, with no distance, and nothing is put in the contacts by itself.
  await expect(list.getByRole('listitem').first()).toHaveAccessibleName('RS Pondok Indah')
  await expect(list.getByText(/km away/)).toHaveCount(0)
  await expect(page.getByText('From the nearby places, check before saving')).toHaveCount(0)
  expect(lookups.nearby).toHaveLength(1)
  const asked = new URL(lookups.nearby[0]!, 'http://localhost').searchParams
  expect(asked.has('lat')).toBe(false)
  expect(asked.get('city')).toBe('Jakarta Selatan')
})

test('a city whose places are not read yet says so', async ({ page }) => {
  await mocks(page, { cityNotRead: true })
  await building(page, { ...CITY, contacts: [] })
  await page.goto('/admin/buildings/1?tab=contacts')
  await page.getByRole('button', { name: 'Nearby places: Hospitals' }).click({ timeout: 60_000 })
  const list = page.getByRole('dialog', { name: 'Nearby: Hospitals' })
  await expect(list.getByText('Places for Jakarta Selatan aren\'t read yet.')).toBeVisible()
})

test('a place without a phone says so, and complete places come first', async ({ page }) => {
  await mocks(page)
  await building(page, { ...PIN, contacts: [] })
  await page.goto('/admin/buildings/1?tab=contacts')
  await page.getByRole('button', { name: 'Nearby places: Police' }).click({ timeout: 60_000 })
  const list = page.getByRole('dialog', { name: 'Nearby: Police' })
  await expect(list.getByRole('listitem', { name: 'Polsek Pondok Aren' }).getByText('No phone yet')).toBeVisible()
  await expect(list.getByText('No phone number')).toHaveCount(0)
})

for (const [nearby, note] of [
  ['down', 'Nearby places can\'t be looked up right now. Add the contacts by hand.'],
  ['limit', 'Nearby places can\'t be looked up again today. Add the contacts by hand.'],
  ['off', 'Nearby places are switched off in RA configuration.'],
] as const) {
  test(`the contacts work as before when the nearby lookup is ${nearby}`, async ({ page }) => {
    const { log } = await mocks(page, { nearby })
    await building(page, { ...PIN, contacts: [] })
    await page.goto('/admin/buildings/1?tab=contacts')
    await expect(page.getByText(note)).toBeVisible({ timeout: 60_000 })
    await expect(page.getByRole('button', { name: /^Nearby places/ })).toHaveCount(0)
    await expect(page.getByText('From the nearby places, check before saving')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(nearby === 'off' ? 0 : 1)
    await page.getByRole('button', { name: 'Add police station' }).click()
    await page.getByPlaceholder('Name').fill('Polsek Bintaro')
    await page.getByRole('textbox', { name: 'Phone' }).fill('110')
    await page.getByRole('textbox', { name: 'Address' }).fill('Jl. Bintaro')
    await page.getByRole('button', { name: 'Save contacts' }).click()
    await expect(page.getByText('Contacts saved').first()).toBeVisible()
    expect(log.lists.contacts![0]!.contacts).toEqual([
      { kind: 'police', name: 'Polsek Bintaro', phone: '110', group_name: null, floor: null, address: 'Jl. Bintaro' },
    ])
  })
}

test('a new building suggests places around its pin once the contacts are opened', async ({ page }) => {
  const { lookups } = await mocks(page)
  await page.goto('/ra/manage/new')
  await page.getByLabel('Reason for assessment').click({ timeout: 60_000 })
  await page.getByRole('option', { name: /New building/ }).click()
  await page.getByRole('tab', { name: 'Map' }).click()
  await page.getByPlaceholder('-6.271633, 106.719358').fill('-6.2, 106.8')
  await page.getByRole('button', { name: 'Show on map' }).click()
  // Nothing is asked before the user looks at the contacts.
  expect(lookups.nearby).toEqual([])
  await page.getByRole('tab', { name: 'Emergency contacts' }).click()
  await expect(page.getByRole('textbox', { name: 'Hospital 1' })).toHaveValue('RS Pondok Indah')
  expect(lookups.nearby).toEqual(['/api/ra/nearby-emergency?lat=-6.2&lng=106.8'])
  await expect(page.getByRole('button', { name: 'Save contacts' })).toHaveCount(0)
})

test('a head office building cannot be saved without its Sub Directorate and Group', async ({ page }) => {
  const { log } = await mocks(page)
  await page.goto(NEW_BUILDING)
  await expect(select(page, 'Sub-directorate')).toBeVisible({ timeout: 60_000 })
  await nameAndAddress(page)
  await typeZip(page, '12920')
  await page.getByRole('button', { name: 'Add head office' }).click()
  // Each message once, under the field to fill in.
  await expect(page.getByText('Choose the Sub Directorate.', { exact: true })).toHaveCount(1)
  await expect(page.getByText('Choose the group.', { exact: true })).toHaveCount(1)
  expect(log.created).toHaveLength(0)

  await pick(page, 'Sub-directorate', 'General Services')
  await page.getByRole('button', { name: 'Add head office' }).click()
  await expect(page.getByText('Choose the group.', { exact: true })).toHaveCount(1)
  expect(log.created).toHaveLength(0)

  await pick(page, 'Group of the sub-directorate', 'Facilities')
  await page.getByRole('button', { name: 'Add head office' }).click()
  await expect.poll(() => log.created.length).toBe(1)
})

// --- on-site capacity and the Hyspace floor ---------------------------------------------------------

async function fillNewBuilding(page: Page) {
  await pickOrganization(page)
  await nameAndAddress(page)
  await typeZip(page, '12920')
}

test('a new building\'s on-site capacity starts at 0 and is never sent empty', async ({ page }) => {
  const { log } = await mocks(page)
  await page.goto(NEW_BUILDING)
  const capacity = page.getByRole('spinbutton', { name: 'On-site capacity' })
  await expect(capacity).toHaveValue('0', { timeout: 60_000 })
  await fillNewBuilding(page)
  await page.getByRole('button', { name: 'Add head office' }).click()
  await expect.poll(() => log.created.length).toBe(1)
  expect(log.created[0]).toMatchObject({ onsite_capacity: 0 })

  // A typed capacity is kept; a cleared one is 0 again.
  await page.goto(NEW_BUILDING)
  await expect(capacity).toHaveValue('0', { timeout: 60_000 })
  await capacity.fill('150')
  await fillNewBuilding(page)
  await page.getByRole('button', { name: 'Add head office' }).click()
  await expect.poll(() => log.created.length).toBe(2)
  expect(log.created[1]).toMatchObject({ onsite_capacity: 150 })
  await page.goto(NEW_BUILDING)
  await capacity.fill('150', { timeout: 60_000 })
  await capacity.fill('')
  await fillNewBuilding(page)
  await page.getByRole('button', { name: 'Add head office' }).click()
  await expect.poll(() => log.created.length).toBe(3)
  expect(log.created[2]).toMatchObject({ onsite_capacity: 0 })
})

test('a saved building shows its capacity, and one saved without any shows 0', async ({ page }) => {
  await mocks(page)
  await building(page, { onsite_capacity: 250 })
  await page.goto('/admin/buildings/1')
  await expect(page.getByRole('spinbutton', { name: 'On-site capacity' })).toHaveValue('250', { timeout: 60_000 })
  await building(page, { onsite_capacity: null })
  await page.goto('/admin/buildings/1')
  await expect(page.getByRole('spinbutton', { name: 'On-site capacity' })).toHaveValue('0', { timeout: 60_000 })
})

test('the evacuees a building can receive sit next to its capacity and never exceed it', async ({ page }) => {
  const { log } = await mocks(page)
  await page.goto(NEW_BUILDING)
  const capacity = page.getByRole('spinbutton', { name: 'On-site capacity' })
  const evacuees = page.getByRole('spinbutton', { name: 'Evacuees it can receive' })
  // 0 by default (receives nobody), on the same row as the capacity, as a number input.
  await expect(evacuees).toHaveValue('0', { timeout: 60_000 })
  const [capacityBox, evacueesBox] = [await capacity.boundingBox(), await evacuees.boundingBox()]
  expect(Math.abs((capacityBox?.y ?? 0) - (evacueesBox?.y ?? 1))).toBeLessThan(2)
  await fillNewBuilding(page)
  await page.getByRole('button', { name: 'Add head office' }).click()
  await expect.poll(() => log.created.length).toBe(1)
  expect(log.created[0]).toMatchObject({ evacuee_allowance: 0 })

  // Above the capacity: refused on the field, nothing sent.
  await page.goto(NEW_BUILDING)
  await capacity.fill('100', { timeout: 60_000 })
  await evacuees.fill('120')
  await fillNewBuilding(page)
  await page.getByRole('button', { name: 'Add head office' }).click()
  await expect(page.getByText('Can\'t be more than the on-site capacity (100).')).toBeVisible()
  expect(log.created).toHaveLength(1)
  // Within it: sent.
  await evacuees.fill('80')
  await page.getByRole('button', { name: 'Add head office' }).click()
  await expect.poll(() => log.created.length).toBe(2)
  expect(log.created[1]).toMatchObject({ onsite_capacity: 100, evacuee_allowance: 80 })

  // Cleared, it can't stay empty: it saves as 0.
  await page.goto(NEW_BUILDING)
  await evacuees.fill('', { timeout: 60_000 })
  await evacuees.blur()
  await expect(evacuees).toHaveValue('0')
  await fillNewBuilding(page)
  await page.getByRole('button', { name: 'Add head office' }).click()
  await expect.poll(() => log.created.length).toBe(3)
  expect(log.created[2]).toMatchObject({ evacuee_allowance: 0 })
})

test('a saved building shows the evacuees it can receive and saves a change', async ({ page }) => {
  await mocks(page)
  await building(page, { province: 'DKI Jakarta', city: 'Jakarta Selatan', district: 'Setiabudi', zip_code: '12920', address: 'Jl. Sudirman', ...ORGANIZATION, onsite_capacity: 250, evacuee_allowance: 60 })
  await page.goto('/admin/buildings/1')
  const evacuees = page.getByRole('spinbutton', { name: 'Evacuees it can receive' })
  await expect(evacuees).toHaveValue('60', { timeout: 60_000 })
  await evacuees.fill('90')
  const sent = page.waitForRequest((request) => request.method() === 'PUT' && /\/api\/ra\/locations\/1$/.test(request.url()))
  await page.getByRole('button', { name: 'Save head office' }).click()
  expect((await sent).postDataJSON()).toMatchObject({ evacuee_allowance: 90 })
})

async function openHyspace(page: Page) {
  await page.goto(NEW_BUILDING)
  await page.getByRole('combobox', { name: 'Hyspace Available?' }).click({ timeout: 60_000 })
  await page.getByRole('option', { name: 'Yes', exact: true }).click()
  await page.getByRole('spinbutton', { name: 'Hyspace Capacity' }).fill('40')
  await fillNewBuilding(page)
}

test('the Hyspace floor is typed after a fixed Lantai and saved as Lantai 12', async ({ page }) => {
  const { log } = await mocks(page)
  await openHyspace(page)
  const floor = page.getByRole('textbox', { name: 'Hyspace floor' })
  await expect(page.getByTestId('hyspace-floor-prefix')).toHaveText('Lantai')
  await expect(page.getByText('The floor, e.g. 12 or B1.')).toBeVisible()
  await expect(floor).toHaveAttribute('placeholder', '12')

  // Required with a Hyspace.
  await page.getByRole('button', { name: 'Add head office' }).click()
  await expect(page.getByText('Enter the Hyspace floor.')).toBeVisible()
  expect(log.created).toHaveLength(0)

  await floor.fill(' 12 ')
  await page.getByRole('button', { name: 'Add head office' }).click()
  await expect.poll(() => log.created.length).toBe(1)
  expect(log.created[0]).toMatchObject({ hyspace_available: true, hyspace_floor: 'Lantai 12', hyspace_capacity: 40 })
})

test('"Lantai" typed by habit is not stored twice', async ({ page }) => {
  const { log } = await mocks(page)
  await openHyspace(page)
  await page.getByRole('textbox', { name: 'Hyspace floor' }).fill(' lantai B1 ')
  await page.getByRole('button', { name: 'Add head office' }).click()
  await expect.poll(() => log.created.length).toBe(1)
  expect(log.created[0]).toMatchObject({ hyspace_floor: 'Lantai B1' })
})

test('the whole stored floor is at most 32 characters, and a floor that was too long can be corrected', async ({ page }) => {
  const { log } = await mocks(page)
  await openHyspace(page)
  const floor = page.getByRole('textbox', { name: 'Hyspace floor' })
  await floor.fill('x'.repeat(25))
  await page.getByRole('button', { name: 'Add head office' }).click()
  await expect.poll(() => log.created.length).toBe(1)
  expect(log.created[0]).toMatchObject({ hyspace_floor: `Lantai ${'x'.repeat(25)}` })

  await openHyspace(page)
  await page.getByRole('textbox', { name: 'Hyspace floor' }).fill('x'.repeat(26))
  await page.getByRole('button', { name: 'Add head office' }).click()
  await expect(page.getByText('At most 32 characters with "Lantai " in front.')).toBeVisible()
  expect(log.created).toHaveLength(1)
  await page.getByRole('textbox', { name: 'Hyspace floor' }).fill('7')
  // The message goes as the floor is corrected.
  await expect(page.getByText('At most 32 characters with "Lantai " in front.')).toHaveCount(0)
  await page.getByRole('button', { name: 'Add head office' }).click()
  await expect.poll(() => log.created.length).toBe(2)
  expect(log.created[1]).toMatchObject({ hyspace_floor: 'Lantai 7' })
})

test('a saved Lantai 12 shows 12 once, and is saved as Lantai 5 when changed to 5', async ({ page }) => {
  await mocks(page)
  const fields = { ...ADDRESS, hyspace_available: true, hyspace_capacity: 40, ...ORGANIZATION }
  await building(page, { ...fields, hyspace_floor: 'Lantai 12' })
  await page.goto('/admin/buildings/1')
  const floor = page.getByRole('textbox', { name: 'Hyspace floor' })
  await expect(floor).toHaveValue('12', { timeout: 60_000 })
  await expect(page.getByTestId('hyspace-floor-prefix')).toHaveText('Lantai')
  // Saved with other spellings, "Lantai" is taken off too.
  await building(page, { ...fields, hyspace_floor: 'lantai12' })
  await page.goto('/admin/buildings/1')
  await expect(floor).toHaveValue('12', { timeout: 60_000 })
  await floor.fill('5')
  const saved = page.waitForRequest((request) => request.url().endsWith('/api/ra/locations/1') && request.method() === 'PUT')
  await page.getByRole('button', { name: 'Save head office' }).click()
  expect((await saved).postDataJSON()).toMatchObject({ hyspace_floor: 'Lantai 5' })
})

// --- the sign-off history as Excel ------------------------------------------------------------------

test('the Sign-off history downloads as Excel from the report page, for RA and RA Branch', async ({ page }) => {
  await mockRa(page, { history: true })
  await page.goto('/ra/manage/1/report')
  // As SCCA's, downloads are on the report page only.
  const button = page.getByRole('link', { name: 'Sign-off history (Excel)' })
  await expect(button).toHaveAttribute('href', '/api/ra/assessments/1/signoff-history.xlsx', { timeout: 60_000 })
  await expect(button).toHaveAttribute('download', '')

  await page.goto('/ra/manage/1?tab=signoff')
  await expect(page.getByTestId('ra-approval').getByRole('heading', { name: 'History' })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('link', { name: 'Download (Excel)' })).toHaveCount(0)

  await page.goto('/ra-branch/manage/12/report')
  await expect(page.getByRole('link', { name: 'Sign-off history (Excel)' })).toHaveAttribute('href', '/api/ra/assessments/12/signoff-history.xlsx', { timeout: 60_000 })
})

test('without a sign-off history there is nothing to download', async ({ page }) => {
  await mockRa(page)
  await page.goto('/ra/manage/1/report')
  await expect(page.getByRole('button', { name: 'Print' })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('link', { name: 'Sign-off history (Excel)' })).toHaveCount(0)
})

// --- the hazard search on the report page ----------------------------------------------------------

test('the report page has the hazard search too, for RA and RA Branch', async ({ page }) => {
  await mockRa(page)
  await page.goto('/ra/manage/1/report')
  const search = page.getByRole('textbox', { name: 'Search hazards' })
  await expect(search).toBeVisible({ timeout: 60_000 })
  await search.fill('Peretasan Sistem')
  await expect(page.getByText('1 of 32 hazards', { exact: true })).toBeVisible()
  await expect(page).toHaveURL(/hazard_q=Peretasan(\+|%20)Sistem/)
  await expect(page.getByRole('button', { name: 'High: 1 hazard' })).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByRole('button', { name: 'Peretasan Sistem Komputer' })).toBeVisible()
  await expect(page.getByText('No matching hazards', { exact: true })).toHaveCount(3)
  // The printable report has no Risk Assessment Matrix; the term comes back with the page.
  await expect(page.getByRole('heading', { name: 'Risk Assessment Matrix' })).toHaveCount(0)
  await page.reload()
  await expect(search).toHaveValue('Peretasan Sistem', { timeout: 60_000 })
  await page.getByRole('button', { name: 'Clear search' }).click()
  await expect(page).not.toHaveURL(/hazard_q/)

  await page.goto('/ra-branch/manage/12/report')
  await page.getByRole('textbox', { name: 'Search hazards' }).fill('Gempa Bumi')
  await expect(page.getByText('1 of 26 hazards', { exact: true })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('button', { name: 'Gempabumi', exact: true })).toBeVisible()
})

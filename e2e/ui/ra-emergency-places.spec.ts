import { expect, test, type Page } from '@playwright/test'
import { mockRaLookups, type LookupOptions } from '../fixtures/lookups'
import { EMPTY_LOCATION, mockRa } from '../fixtures/ra'

/**
 * The emergency places behind a building's contacts: what a place shows now ("Update from
 * place", never by itself). The lookups are mocked: the backend is never called.
 */
test.setTimeout(90_000)

// No pin: the contacts are the saved ones, with nothing suggested beside them.
const CITY = { province: 'DKI Jakarta', city: 'Jakarta Selatan', regency_code: '31.74' }
const HOSPITAL = (name: string, phone: string, osmRef: string) =>
  ({ kind: 'hospital', seq: 1, name, phone, group_name: null, floor: null, address: 'Jl. Metro Duta Kav. UE, Jakarta Selatan', osm_ref: osmRef })

async function open(page: Page, contacts: unknown[], options: LookupOptions = {}) {
  const log = await mockRa(page)
  const lookups = await mockRaLookups(page, options)
  const location = { ...EMPTY_LOCATION, id: 1, name: 'Griya CIMB Niaga 2', code: 'HO-0001', ...CITY, contacts }
  await page.route(/\/api\/ra\/locations\/1$/, (route) => route.fulfill({ json: location }))
  await page.goto('/admin/buildings/1?tab=contacts')
  return { log, lookups }
}

test('a contact shows what its place shows now, and Update from place copies it only when asked', async ({ page }) => {
  const { log } = await open(
    page,
    [HOSPITAL('RS Pondok Indah Lama', '(021) 000 0000', 'osm:node/1')],
    { shown: { 'osm:node/1': { name: 'RS Pondok Indah (corrected)', phone: '(021) 765 0000' } } },
  )
  const hospital = page.getByRole('textbox', { name: 'Hospital 1' })
  await expect(hospital).toHaveValue('RS Pondok Indah Lama', { timeout: 60_000 })
  // The place line shows the shown values; the contact is left as it was saved.
  const line = page.getByTestId(/^place-/).first()
  await expect(line).toContainText('RS Pondok Indah (corrected)')
  await expect(line).toContainText('(021) 765 0000')
  await expect(page.getByRole('textbox', { name: 'Phone' }).first()).toHaveValue('(021) 000 0000')
  // Credited wherever its places show.
  await expect(page.getByText('Places from OpenStreetMap, via Geoapify. Powered by')).toBeVisible()

  await page.getByRole('button', { name: 'Update hospital 1 from place' }).click()
  await expect(hospital).toHaveValue('RS Pondok Indah (corrected)')
  await expect(page.getByRole('textbox', { name: 'Phone' }).first()).toHaveValue('(021) 765 0000')
  await expect(page.getByRole('button', { name: 'Update hospital 1 from place' })).toHaveCount(0)
  // Not saved until the user saves.
  expect(log.lists.contacts).toBeUndefined()
  await page.getByRole('button', { name: 'Save contacts' }).click()
  await expect(page.getByText('Contacts saved').first()).toBeVisible()
  expect(log.lists.contacts![0]!.contacts).toMatchObject([
    { kind: 'hospital', name: 'RS Pondok Indah (corrected)', phone: '(021) 765 0000', osm_ref: 'osm:node/1' },
  ])
})

test('a contact that matches its place offers no update, and one saved with the older reference is found', async ({ page }) => {
  const { lookups } = await open(page, [
    HOSPITAL('RS Pondok Indah', '(021) 765 7525', 'node/1'),
  ])
  await expect(page.getByRole('textbox', { name: 'Hospital 1' })).toHaveValue('RS Pondok Indah', { timeout: 60_000 })
  await expect.poll(() => lookups.places.length).toBe(1)
  await expect(page.getByTestId(/^place-/)).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Update .* from place/ })).toHaveCount(0)
  // Asked as "osm:node/1": the reference as the table keeps it.
  expect(lookups.places).toEqual([['osm:node/1']])
})

test('a place the lookup has no value for is not blanked: only what it has is copied', async ({ page }) => {
  await open(
    page,
    [HOSPITAL('RS Pondok Indah', '(021) 765 7525', 'osm:node/1')],
    { shown: { 'osm:node/1': { phone: '', name: 'RS Pondok Indah Raya' } } },
  )
  await expect(page.getByRole('textbox', { name: 'Hospital 1' })).toHaveValue('RS Pondok Indah', { timeout: 60_000 })
  await expect(page.getByTestId(/^place-/).first()).toContainText('No phone yet')
  await page.getByRole('button', { name: 'Update hospital 1 from place' }).click()
  await expect(page.getByRole('textbox', { name: 'Hospital 1' })).toHaveValue('RS Pondok Indah Raya')
  await expect(page.getByRole('textbox', { name: 'Phone' }).first()).toHaveValue('(021) 765 7525')
})

test('a contact typed by hand has no place line', async ({ page }) => {
  const { lookups } = await open(page, [{ ...HOSPITAL('Klinik Sehat', '021 1', ''), osm_ref: null }])
  await expect(page.getByRole('textbox', { name: 'Hospital 1' })).toHaveValue('Klinik Sehat', { timeout: 60_000 })
  await expect(page.getByTestId(/^place-/)).toHaveCount(0)
  expect(lookups.places).toEqual([])
})

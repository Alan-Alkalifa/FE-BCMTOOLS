import { expect, test, type Page } from '@playwright/test'
import { mockRaLookups, type LookupOptions } from '../fixtures/lookups'
import { EMPTY_LOCATION, mockRa } from '../fixtures/ra'

/**
 * The emergency places behind a building's contacts: what a place shows now ("Update from
 * place", never by itself) and a BCM Administrator's "Edit place" while reviewing an RA, which
 * changes the place only. The lookups are mocked: the backend is never called.
 */
test.setTimeout(90_000)

// No pin: the contacts are the saved ones, with nothing suggested beside them.
const CITY = { province: 'DKI Jakarta', city: 'Jakarta Selatan', regency_code: '31.74' }
const HOSPITAL = (name: string, phone: string, osmRef: string) =>
  ({ kind: 'hospital', seq: 1, name, phone, group_name: null, floor: null, address: 'Jl. Metro Duta Kav. UE, Jakarta Selatan', osm_ref: osmRef })

async function open(page: Page, contacts: unknown[], options: LookupOptions & { permissions?: string[] } = {}) {
  const { permissions, ...lookupOptions } = options
  const log = await mockRa(page, permissions ? { permissions } : {})
  const lookups = await mockRaLookups(page, lookupOptions)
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
  await expect(page.getByTestId(/^place-/).first()).toContainText('RS Pondok Indah', { timeout: 60_000 })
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

test('a BCM Administrator edits the place while reviewing: the place changes, the contacts stay', async ({ page }) => {
  const { log, lookups } = await open(page, [HOSPITAL('RS Pondok Indah', '(021) 765 7525', 'osm:node/1')])
  await expect(page.getByRole('textbox', { name: 'Hospital 1' })).toHaveValue('RS Pondok Indah', { timeout: 60_000 })
  await page.getByRole('button', { name: 'Edit place of hospital 1' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit place' })
  await expect(dialog.getByRole('textbox', { name: /^Name/ })).toHaveValue('RS Pondok Indah')
  await dialog.getByRole('textbox', { name: 'Phone' }).fill('(021) 765 9999')
  await dialog.getByRole('textbox', { name: 'Notes' }).fill('Ask for the emergency desk')
  await dialog.getByRole('button', { name: 'Save place' }).click()
  await expect(page.getByText('Place saved').first()).toBeVisible()
  await expect(dialog).toHaveCount(0)
  // Only what changed is sent: the name, address and listing stay Geoapify's.
  expect(log).toBeTruthy()
  expect(lookups.edits).toEqual([{ id: 1, body: { phone: '(021) 765 9999', notes: 'Ask for the emergency desk' } }])
  await expect(page.getByTestId(/^place-/).first()).toContainText('(021) 765 9999')
  // The contact is the building's own: unchanged until Update from place.
  await expect(page.getByRole('textbox', { name: 'Phone' }).first()).toHaveValue('(021) 765 7525')
  await expect(page.getByRole('button', { name: 'Update hospital 1 from place' })).toBeVisible()
  expect(log.lists.contacts).toBeUndefined()
})

test('a place is hidden, marked closed or listed again from the same dialog', async ({ page }) => {
  const { lookups } = await open(page, [HOSPITAL('RS Pondok Indah', '(021) 765 7525', 'osm:node/1')])
  await expect(page.getByRole('textbox', { name: 'Hospital 1' })).toHaveValue('RS Pondok Indah', { timeout: 60_000 })
  await page.getByRole('button', { name: 'Edit place of hospital 1' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit place' })
  await dialog.getByRole('radio', { name: 'Closed' }).click()
  await dialog.getByRole('button', { name: 'Save place' }).click()
  await expect(page.getByTestId(/^place-/).first().getByText('Closed')).toBeVisible()
  await page.getByRole('button', { name: 'Edit place of hospital 1' }).click()
  await expect(dialog.getByRole('radio', { name: 'Closed' })).toBeChecked()
  await dialog.getByRole('radio', { name: 'Listed' }).click()
  await dialog.getByRole('button', { name: 'Save place' }).click()
  await expect(page.getByTestId(/^place-/).first().getByText('Closed')).toHaveCount(0)
  expect(lookups.edits.map((edit) => edit.body)).toEqual([{ status: 'closed' }, { status: null }])
})

test('saving the dialog without a change asks nothing, and the name is required', async ({ page }) => {
  const { lookups } = await open(page, [HOSPITAL('RS Pondok Indah', '(021) 765 7525', 'osm:node/1')])
  await page.getByRole('button', { name: 'Edit place of hospital 1' }).click({ timeout: 60_000 })
  const dialog = page.getByRole('dialog', { name: 'Edit place' })
  await dialog.getByRole('button', { name: 'Save place' }).click()
  await expect(dialog).toHaveCount(0)
  expect(lookups.edits).toEqual([])
  await page.getByRole('button', { name: 'Edit place of hospital 1' }).click()
  await dialog.getByRole('textbox', { name: /^Name/ }).fill('')
  await dialog.getByRole('button', { name: 'Save place' }).click()
  await expect(dialog.getByText('Enter the name.')).toBeVisible()
  expect(lookups.edits).toEqual([])
})

test('a reviewer who can manage but not edit sees the contacts read-only and can still edit a place', async ({ page }) => {
  const { lookups } = await open(
    page,
    [HOSPITAL('RS Pondok Indah', '(021) 765 7525', 'osm:node/1')],
    { permissions: ['sites.master', 'ra.access', 'ra.manage'] },
  )
  await expect(page.getByRole('textbox', { name: 'Hospital 1' })).toBeDisabled({ timeout: 60_000 })
  await expect(page.getByRole('button', { name: 'Save contacts' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Add hospital' })).toBeDisabled()
  // The places are credited in the review too.
  await expect(page.getByRole('link', { name: 'Geoapify', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Edit place of hospital 1' }).click()
  await page.getByRole('dialog', { name: 'Edit place' }).getByRole('textbox', { name: 'Notes' }).fill('Checked')
  await page.getByRole('dialog', { name: 'Edit place' }).getByRole('button', { name: 'Save place' }).click()
  await expect(page.getByText('Place saved').first()).toBeVisible()
  expect(lookups.edits).toEqual([{ id: 1, body: { notes: 'Checked' } }])
})

test('without ra.manage there is no Edit place', async ({ page }) => {
  await open(
    page,
    [HOSPITAL('RS Pondok Indah', '(021) 765 7525', 'osm:node/1')],
    { permissions: ['sites.master', 'ra.access', 'ra.edit'] },
  )
  await expect(page.getByTestId(/^place-/).first()).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('button', { name: /^Edit place/ })).toHaveCount(0)
})

test('a contact typed by hand has no place line', async ({ page }) => {
  const { lookups } = await open(page, [{ ...HOSPITAL('Klinik Sehat', '021 1', ''), osm_ref: null }])
  await expect(page.getByRole('textbox', { name: 'Hospital 1' })).toHaveValue('Klinik Sehat', { timeout: 60_000 })
  await expect(page.getByTestId(/^place-/)).toHaveCount(0)
  expect(lookups.places).toEqual([])
})

import { expect, test, type Page } from '@playwright/test'
import { mockRa } from '../fixtures/ra'
import { mockScca, mockSccaWorkflow } from '../fixtures/scca'
import { mockUserSearch, type MockUser } from '../fixtures/users'

test.setTimeout(90_000)

const LABELS = ['Directorate', 'Sub-directorate', 'Group', 'Province', 'City', 'District']

function person(id: number, name: string, [directorate, sub_directorate, org_group, province, city, district]: (string | null)[]): MockUser {
  return {
    id,
    display_name: name,
    email: `${name.toLowerCase().replaceAll(' ', '.')}@example.com`,
    job_title: 'Officer',
    department: 'Bank',
    directorate,
    sub_directorate,
    org_group,
    province,
    city,
    district,
  }
}

const PEOPLE = [
  person(1, 'Andi', ['Operations', 'IT', 'IT Ops', 'DKI Jakarta', 'Jakarta Selatan', 'Setiabudi']),
  person(2, 'Budi', ['Operations', 'Service', 'Contact', 'Jawa Barat', 'Bandung', 'Coblong']),
  person(3, 'Citra', ['Finance', 'Tax', 'Tax Ops', 'Jawa Barat', 'Bogor', null]),
  person(4, 'Dedi', ['Finance', 'Treasury', 'Dealing', 'Banten', 'Serang', null]),
]
/** More than the search returns at once: 4 people and 21 in Retail. */
const MANY = [
  ...PEOPLE,
  ...Array.from({ length: 21 }, (_, n) => person(100 + n, `Retail ${n + 1}`, ['Retail', 'Sales', 'Direct', 'Bali', 'Denpasar', null])),
]

/** The SCCA contributor picker, which has the filters, with its popover open. */
async function openFilters(page: Page, people: MockUser[] = PEOPLE) {
  await mockScca(page)
  const search = await mockUserSearch(page, people)
  await page.goto('/scca/1')
  await page.getByRole('button', { name: 'Filters', exact: true }).first().click({ timeout: 60_000 })
  const panel = filtersPopover(page)
  await expect(select(page, 'Directorate')).toBeEnabled()
  return { panel, search }
}

/** The popover is a dialog named by its button. */
function filtersPopover(page: Page) {
  return page.getByRole('dialog', { name: /^Filters/ })
}

function select(page: Page, label: string) {
  return filtersPopover(page).getByRole('button', { name: label, exact: true })
}

async function pick(page: Page, label: string, value: string) {
  await select(page, label).click()
  await page.getByRole('option', { name: value, exact: true }).click()
  await expect(page.getByRole('listbox')).toHaveCount(0)
}

/** The values a filter offers, without its "All …" item. */
async function expectOptions(page: Page, label: string, values: string[]) {
  await select(page, label).click()
  await expect(page.getByRole('option')).toHaveText([/^All /, ...values])
  await page.keyboard.press('Escape')
  await expect(page.getByRole('listbox')).toHaveCount(0)
}

test('the picker offers the six filters in order', async ({ page }) => {
  const { panel } = await openFilters(page)
  await expect(panel.locator('label')).toHaveText(LABELS)
  for (const label of LABELS) await expect(select(page, label)).toBeVisible()
})

test('picking a directorate narrows the sub-directorates, and a province the cities', async ({ page }) => {
  await openFilters(page)
  await expectOptions(page, 'Sub-directorate', ['IT', 'Service', 'Tax', 'Treasury'])
  await pick(page, 'Directorate', 'Finance')
  await expectOptions(page, 'Sub-directorate', ['Tax', 'Treasury'])
  await expectOptions(page, 'Group', ['Dealing', 'Tax Ops'])
  await pick(page, 'Province', 'Jawa Barat')
  await expectOptions(page, 'City', ['Bogor'])
  // A later pick narrows the earlier lists too.
  await pick(page, 'City', 'Bogor')
  await expectOptions(page, 'Province', ['Jawa Barat'])
})

test('changing an earlier filter clears the later picks that no longer fit', async ({ page }) => {
  const { search } = await openFilters(page)
  // The lists are still those of before the later picks when the earlier one is changed.
  search.holdOptions()
  await pick(page, 'Sub-directorate', 'IT')
  await pick(page, 'Group', 'IT Ops')
  await pick(page, 'City', 'Jakarta Selatan')
  await pick(page, 'District', 'Setiabudi')
  await pick(page, 'Directorate', 'Finance')
  await pick(page, 'Province', 'Banten')
  search.releaseOptions()
  await expect(select(page, 'Sub-directorate')).toContainText('All sub-directorates')
  await expect(select(page, 'Group')).toContainText('All groups')
  await expect(select(page, 'City')).toContainText('All cities')
  await expect(select(page, 'District')).not.toContainText('Setiabudi')
  await expect(select(page, 'Directorate')).toContainText('Finance')
  await expect(select(page, 'Province')).toContainText('Banten')
  await expect(page.getByText('2 filters active')).toBeVisible()
  await expect.poll(() => search.log.searches.at(-1)).toEqual({
    q: '', permission: 'scca.access', directorate: 'Finance', province: 'Banten',
  })
})

test('the search and the lists carry the picks', async ({ page }) => {
  const { search } = await openFilters(page)
  await pick(page, 'Directorate', 'Operations')
  await pick(page, 'Province', 'Jawa Barat')
  await expect.poll(() => search.log.searches.at(-1)).toEqual({
    q: '', permission: 'scca.access', directorate: 'Operations', province: 'Jawa Barat',
  })
  await expect.poll(() => search.log.options.at(-1)).toEqual({
    permission: 'scca.access', directorate: 'Operations', province: 'Jawa Barat',
  })
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Contributor (IT support)' }).click()
  await expect(page.getByRole('option')).toHaveText([/^Budi/])
})

test('a list cut short says how many match, until the filters narrow it', async ({ page }) => {
  await mockScca(page)
  await mockUserSearch(page, MANY)
  await page.goto('/scca/1')
  const contributor = page.getByRole('button', { name: 'Contributor (IT support)' })
  await contributor.click({ timeout: 60_000 })
  await expect(page.getByText('Showing 20 of 25. Narrow with the filters.')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Filters', exact: true }).first().click()
  await pick(page, 'Directorate', 'Finance')
  await page.keyboard.press('Escape')
  await contributor.click()
  await expect(page.getByRole('option', { name: /^Citra/ })).toBeVisible()
  await expect(page.getByRole('option', { name: /^Dedi/ })).toBeVisible()
  await expect(page.getByRole('option', { name: /^Retail \d/ })).toHaveCount(0)
  await expect(page.getByText(/Narrow with the filters/)).toHaveCount(0)
})

test('clear filters empties every pick and the count', async ({ page }) => {
  const { panel, search } = await openFilters(page)
  await expect(panel.getByText('No filters active')).toBeVisible()
  await expect(panel.getByRole('button', { name: 'Clear filters' })).toBeDisabled()
  await pick(page, 'Directorate', 'Operations')
  await pick(page, 'City', 'Bandung')
  await expect(panel.getByText('2 filters active')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Filters, 2 active' })).toBeVisible()
  await panel.getByRole('button', { name: 'Clear filters' }).click()
  await expect(panel.getByText('No filters active')).toBeVisible()
  await expect(select(page, 'Directorate')).toContainText('All directorates')
  await expect(page.getByRole('button', { name: 'Filters, 2 active' })).toHaveCount(0)
  await expect.poll(() => search.log.searches.at(-1)).toEqual({ q: '', permission: 'scca.access' })
})

test('a filter without values is disabled and says so', async ({ page }) => {
  const { panel } = await openFilters(page, PEOPLE.map((user) => ({ ...user, district: null })))
  await expect(select(page, 'District')).toBeDisabled()
  await expect(panel.getByText('No districts yet')).toBeVisible()
  await expect(select(page, 'City')).toBeEnabled()
})

test('the filters work with the keyboard', async ({ page }) => {
  await mockScca(page)
  const search = await mockUserSearch(page, PEOPLE)
  await page.goto('/scca/1')
  const button = page.getByRole('button', { name: 'Filters', exact: true }).first()
  await button.focus({ timeout: 60_000 })
  await page.keyboard.press('Enter')
  await expect(select(page, 'Directorate')).toBeEnabled()
  await select(page, 'Directorate').focus()
  await page.keyboard.press('Enter')
  // Typing starts once the list's own search has the focus, and Enter once it has narrowed.
  await expect(page.getByRole('combobox', { name: 'Search directorate' })).toBeFocused()
  await page.keyboard.type('Fin')
  await expect(page.getByRole('option')).toHaveText(['Finance'])
  await expect(page.getByRole('option', { name: 'Finance' })).toHaveAttribute('data-highlighted', '')
  await page.keyboard.press('Enter')
  await expect(select(page, 'Directorate')).toContainText('Finance')
  await expect.poll(() => search.log.searches.at(-1)?.directorate).toBe('Finance')
  // The list closes and its filter has the focus again; Escape then closes the popover and goes
  // back to its button.
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await expect(select(page, 'Directorate')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(filtersPopover(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Filters, 1 active' })).toBeFocused()
})

test('the filters work inside a dialog, and the new approver is picked from the narrowed list', async ({ page }) => {
  await mockScca(page)
  await mockSccaWorkflow(page)
  const search = await mockUserSearch(page, PEOPLE)
  await page.goto('/scca/approval?tab=board')
  await page.getByRole('button', { name: 'Act on SCCA-2026-0001' }).click({ timeout: 60_000 })
  await page.getByRole('menuitem', { name: 'Reassign the step' }).click()
  const dialog = page.getByRole('dialog', { name: 'Reassign the step' })
  await dialog.getByRole('button', { name: 'Filters', exact: true }).click()
  await pick(page, 'Directorate', 'Finance')
  await pick(page, 'Sub-directorate', 'Treasury')
  await page.keyboard.press('Escape')
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'New approver' }).click()
  await page.getByRole('option', { name: /^Dedi/ }).click()
  await expect(dialog.getByRole('button', { name: 'New approver' })).toContainText('Dedi')
  // Narrowing again keeps the name of the user already picked.
  await dialog.getByRole('button', { name: 'Filters, 2 active' }).click()
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await pick(page, 'Directorate', 'Operations')
  await page.keyboard.press('Escape')
  await expect(dialog.getByRole('button', { name: 'New approver' })).toContainText('Dedi')
  expect(search.log.searches.at(-1)).toEqual({ q: '', permission: 'scca.access', directorate: 'Operations' })
})

test('an RA signer search is narrowed within the users who hold RA access', async ({ page }) => {
  await mockRa(page)
  const search = await mockUserSearch(page, PEOPLE)
  await page.goto('/ra/manage/1?tab=signoff')
  await page.getByRole('button', { name: 'Filters', exact: true }).first().click({ timeout: 60_000 })
  await pick(page, 'Province', 'Banten')
  await expect.poll(() => search.log.searches.at(-1)).toEqual({ q: '', permission: 'ra.access', province: 'Banten' })
})

test('a picker without filters is as before', async ({ page }) => {
  await mockScca(page)
  const search = await mockUserSearch(page, PEOPLE)
  await page.goto('/scca/1?tab=result')
  await expect(page.getByRole('heading', { name: 'Sign-off' })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('button', { name: /^Filters/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'Reviewed by BCM Reviewer user' }).click()
  await expect(page.getByRole('option')).toHaveCount(4)
  await expect(page.getByText(/Narrow with the filters/)).toHaveCount(0)
  // The searches send the term and the permission, as before: no filter.
  for (const query of search.log.searches) {
    expect(Object.keys(query).filter((key) => key !== 'q' && key !== 'permission')).toEqual([])
  }
  expect(search.log.options).toEqual([])
})

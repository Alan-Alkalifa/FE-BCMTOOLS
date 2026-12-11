import { expect, test } from '@playwright/test'
import { signIn } from '../fixtures/auth'
import { ORGANIZATION_MANAGE, ORGANIZATION_PATH, ORGANIZATION_READ, routeOrganization } from '../fixtures/organization'

// Organization structure › Unit check and Data sources (D94, D97, 10 Dec 2026): the directory is
// the primary source, the HR data is compared with it, and the screens never say "LDAP".

const path = (directorate = '', sub = '', group = '') => ({ directorate, sub_directorate: sub, org_group: group })
const upload = (source: string, extra = {}) => ({
  id: source === 'directory' ? 3 : 4, source, file_name: `${source}.csv`, people: 1248, warning: null,
  uploaded_by: { id: 1, name: 'Test User' }, uploaded_at: '2026-12-09T15:00:00Z', ...extra,
})
const andi = {
  nip: '7301001', name: 'Andi Pratama', level: 'org_group',
  directory: path('Bank', 'Ops', 'Retail Ops'), hr: path('Bank', 'Ops', 'Retail Banking Operations'),
  used: 'directory', used_unit: path('Bank', 'Ops', 'Retail Ops'), override: null,
}

async function routeSources(page: import('@playwright/test').Page) {
  let person: Record<string, unknown> = { ...andi }
  const chosen: { reason?: string } = {}
  await routeOrganization(page)
  await page.route('**/api/masterdata/organization/unit-check?*', (route) => {
    const view = new URL(route.request().url()).searchParams.get('view')
    const items = view === 'unit'
      ? [{ ...path('Bank', 'Ops', 'Retail Ops'), people: 1, using_hr: person.used === 'hr' ? 1 : 0 }]
      : [person]
    return route.fulfill({ json: { items, total: 1, directory: upload('directory'), hr: upload('hr') } })
  })
  await page.route('**/api/masterdata/organization/unit-check/7301001/use-hr', (route) => {
    chosen.reason = route.request().postDataJSON().reason
    person = {
      ...andi, used: 'hr', used_unit: andi.hr,
      override: { unit: andi.hr, reason: chosen.reason, set_by: { id: 1, name: 'Test User' }, set_at: '2026-12-10T03:00:00Z' },
    }
    return route.fulfill({ json: person })
  })
  await page.route('**/api/masterdata/organization/sources', (route) => route.fulfill({
    json: { directory: upload('directory'), hr: null, proposals_pending: 4, hr_choices: 0 },
  }))
  await page.route('**/api/masterdata/organization/sources/hr', (route) => route.fulfill({
    status: 201,
    json: { ...upload('hr', { people: 1250 }), directory: upload('directory'), hr: upload('hr', { people: 1250 }), proposals_pending: 4, hr_choices: 0 },
  }))
  return chosen
}

test('a BCM Admin places a person in the HR unit from the person, with a reason', async ({ page }) => {
  test.setTimeout(60000)
  await signIn(page, { permissions: ORGANIZATION_MANAGE })
  const chosen = await routeSources(page)
  await page.goto(`${ORGANIZATION_PATH}?tab=unitcheck`)
  await expect(page.getByRole('cell', { name: 'Bank › Ops › Retail Banking Operations' })).toBeVisible({ timeout: 45000 })
  await expect(page.getByText('LDAP')).toHaveCount(0)
  await expect(page.getByRole('cell', { name: 'Directory', exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Open Andi Pratama' }).click()
  const dialog = page.getByRole('dialog', { name: 'Andi Pratama' })
  await dialog.getByRole('button', { name: 'Use HR data' }).click()
  await expect(dialog.getByText('Say why the HR data is right for this person.')).toBeVisible()
  expect(chosen.reason).toBeUndefined()
  await dialog.getByRole('textbox', { name: 'Reason' }).fill('HR decree 120/2026')
  await dialog.getByRole('button', { name: 'Use HR data' }).click()
  await expect(dialog).toBeHidden()
  expect(chosen.reason).toBe('HR decree 120/2026')
  await expect(page.getByRole('cell', { name: 'HR data', exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'By unit' }).click()
  await expect(page.getByRole('columnheader', { name: 'Unit the app uses now' })).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Bank › Ops › Retail Ops' })).toBeVisible()
})

test('the data sources show the latest uploads and take a new HR export', async ({ page }) => {
  test.setTimeout(60000)
  await signIn(page, { permissions: ORGANIZATION_MANAGE })
  await routeSources(page)
  await page.goto(ORGANIZATION_PATH)
  await page.getByRole('button', { name: 'Data sources' }).click()
  const panel = page.getByRole('dialog', { name: 'Data sources' })
  await expect(panel.getByRole('heading', { name: 'Directory' })).toBeVisible({ timeout: 45000 })
  await expect(panel.getByText('directory.csv')).toBeVisible()
  await expect(panel.getByText('Not uploaded yet')).toBeVisible()
  await panel.getByRole('button', { name: 'Upload HR data' }).click()
  await expect(panel.getByText('Choose the export file (.xlsx or .csv).')).toBeVisible()
  await panel.locator('input[type="file"]').nth(1).setInputFiles({ name: 'hr.csv', mimeType: 'text/csv', buffer: Buffer.from('NIP,Directorate\n1,Bank\n') })
  await panel.getByRole('button', { name: 'Upload HR data' }).click()
  await expect(panel.getByText('hr.csv')).toBeVisible()
  await expect(panel.getByText('Not uploaded yet')).toHaveCount(0)
})

test('who can only read sees the unit check without the decision', async ({ page }) => {
  test.setTimeout(60000)
  await signIn(page, { permissions: ORGANIZATION_READ })
  await routeSources(page)
  await page.goto(`${ORGANIZATION_PATH}?tab=unitcheck`)
  await page.getByRole('button', { name: 'Open Andi Pratama' }).click({ timeout: 45000 })
  const dialog = page.getByRole('dialog', { name: 'Andi Pratama' })
  await expect(dialog.getByText('Bank', { exact: true }).first()).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Use HR data' })).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Close' }).first().click()
  await page.getByRole('button', { name: 'Data sources' }).click()
  await expect(page.getByRole('dialog', { name: 'Data sources' }).getByRole('button', { name: /Upload/ })).toHaveCount(0)
})

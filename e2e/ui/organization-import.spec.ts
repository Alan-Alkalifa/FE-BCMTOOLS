import { expect, test } from '@playwright/test'
import { signIn } from '../fixtures/auth'
import { ORGANIZATION_MANAGE, ORGANIZATION_PATH, ORGANIZATION_READ, PAY, PAYROLL, STALE, TAX, organizationImport, previewRow, routeOrganization } from '../fixtures/organization'

// Administration › Organization structure › Import from HR: upload, preview, confirm.

test('an HR file opens its preview and confirming sends the unchecked rows and pairs', async ({ page }) => {
  test.setTimeout(60000)
  await signIn(page, { permissions: ORGANIZATION_MANAGE })
  await routeOrganization(page)
  let uploaded = ''
  let confirmed: unknown = null
  let previewed: unknown = null
  const pair = { closed: PAY.key, new: PAYROLL.key }
  // With the pair, the backend compares again: one rename, and what it closes under Pay.
  const renamed = previewRow('rename', 'org_group', PAY.previous, PAYROLL.current, { pair, bia_impact: 2 })
  const under = previewRow('closed', 'org_group', { directorate: 'Bank', sub_directorate: 'Ops', org_group: 'Pay Desk' }, { directorate: '', sub_directorate: '', org_group: '' })
  await page.route(/\/api\/masterdata\/organization\/imports$/, (route) => {
    uploaded = route.request().postData() ?? ''
    return route.fulfill({ status: 201, json: organizationImport() })
  })
  await page.route('**/api/masterdata/organization/imports/9', (route) => route.fulfill({ json: organizationImport() }))
  await page.route('**/api/masterdata/organization/imports/9/preview', (route) => {
    previewed = route.request().postDataJSON()
    return route.fulfill({ json: organizationImport({ rows: [renamed, TAX, under] }) })
  })
  await page.route('**/api/masterdata/organization/imports/9/confirm', (route) => {
    confirmed = route.request().postDataJSON()
    return route.fulfill({ json: organizationImport({ status: 'confirmed', rows: [], confirmed_by: { id: 1, name: 'Test User' } }) })
  })

  await page.goto(ORGANIZATION_PATH)
  await page.getByRole('button', { name: 'Import from HR' }).click({ timeout: 45000 })
  const dialog = page.getByRole('dialog', { name: 'Import from HR' })
  await expect(dialog.getByRole('link', { name: 'Download template' })).toHaveAttribute('href', '/api/masterdata/organization/imports/template.xlsx')
  await dialog.locator('input[type=file]').setInputFiles({ name: 'units.csv', mimeType: 'text/csv', buffer: Buffer.from('Directorate\nBank') })
  await dialog.getByRole('textbox', { name: 'Reference' }).fill('SK-DIR/2026/040')
  await dialog.getByRole('button', { name: 'Upload and preview' }).click()

  await expect(page).toHaveURL(/\/admin\/organization\/imports\/9$/)
  expect(uploaded).toContain('name="source"')
  expect(uploaded).toContain('SK-DIR/2026/040')
  expect(uploaded).toMatch(/name="effective_date"\r\n\r\n\d{4}-\d{2}-\d{2}/)
  await expect(page.getByRole('heading', { name: 'HR import · units.csv' })).toBeVisible()
  await expect(page.getByText('2 running BIAs')).toBeVisible()

  await page.getByRole('button', { name: 'Pair Bank › Ops › Pay as a rename' }).click()
  await page.getByRole('menuitem', { name: /Bank › Ops › Payroll/ }).click()
  await expect(page.getByText('Renamed to Bank › Ops › Payroll')).toBeVisible()
  expect(previewed).toEqual({ pairs: [pair] })
  // What the pair brings shows before confirming, and can be unchecked like any row.
  await expect(page.getByRole('checkbox', { name: 'Apply: Closed Bank › Ops › Pay Desk' })).toBeChecked()
  await page.getByRole('checkbox', { name: 'Apply: Closed Bank › Ops › Tax' }).click()
  await page.getByRole('button', { name: 'Confirm import' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click()
  await expect.poll(() => confirmed).toEqual({ skip: [TAX.key], pairs: [pair] })
  await expect(page.getByText('Confirmed by Test User')).toBeVisible()
})

test('stale rows cannot be checked and say why', async ({ page }) => {
  await signIn(page, { permissions: ORGANIZATION_MANAGE })
  await page.route('**/api/masterdata/organization/imports/9', (route) => route.fulfill({ json: organizationImport({ rows: [STALE, TAX] }) }))
  await page.goto(`${ORGANIZATION_PATH}/imports/9`)
  await expect(page.getByRole('checkbox', { name: 'Apply: Stale Bank › Operations' })).toBeDisabled({ timeout: 45000 })
  await expect(page.getByText('Older than the structure: renamed on 1 Nov 2026 (SK-1). The structure has Bank › Ops.')).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'Apply: Closed Bank › Ops › Tax' })).toBeChecked()
})

test('the Imports tab lists uploads and opens an open preview', async ({ page }) => {
  await signIn(page, { permissions: ORGANIZATION_MANAGE })
  await routeOrganization(page, [
    organizationImport({ rows: undefined }),
    organizationImport({ id: 8, file_name: 'old.xlsx', status: 'confirmed', rows: undefined, confirmed_by: { id: 2, name: 'Sari' }, confirmed_at: '2026-11-20T02:00:00Z' }),
  ])
  await page.route('**/api/masterdata/organization/imports/9', (route) => route.fulfill({ json: organizationImport() }))
  await page.goto(ORGANIZATION_PATH)
  await expect(page.getByLabel('Waiting confirmation: 1')).toBeVisible({ timeout: 45000 })
  await page.getByRole('tab', { name: /Imports/ }).click()
  await expect(page).toHaveURL(/tab=imports/)
  // Changes to review is always there since 10 Dec 2026; with nothing waiting it has no count.
  await expect(page.getByRole('tab', { name: 'Changes to review' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Download old.xlsx' })).toHaveAttribute('href', '/api/masterdata/organization/imports/8/file')
  await expect(page.getByText('Confirmed', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Review units.csv' }).click()
  await expect(page).toHaveURL(/\/admin\/organization\/imports\/9$/)
})

test('without manage there is no Import button and the preview is read-only', async ({ page }) => {
  await signIn(page, { permissions: ORGANIZATION_READ })
  await routeOrganization(page)
  await page.route('**/api/masterdata/organization/imports/9', (route) => route.fulfill({ json: organizationImport() }))
  await page.goto(ORGANIZATION_PATH)
  await expect(page.getByRole('heading', { name: 'Organization structure' })).toBeVisible({ timeout: 45000 })
  await expect(page.getByRole('button', { name: 'Import from HR' })).toHaveCount(0)
  await page.goto(`${ORGANIZATION_PATH}/imports/9`)
  await expect(page.getByRole('heading', { name: 'HR import · units.csv' })).toBeVisible({ timeout: 45000 })
  await expect(page.getByRole('button', { name: 'Confirm import' })).toHaveCount(0)
  await expect(page.getByRole('checkbox', { name: 'Apply: Closed Bank › Ops › Tax' })).toBeDisabled()
})

test('a refused file shows the line under the file field', async ({ page }) => {
  await signIn(page, { permissions: ORGANIZATION_MANAGE })
  await routeOrganization(page)
  await page.route(/\/api\/masterdata\/organization\/imports$/, (route) => route.fulfill({
    status: 422,
    json: { error: 'validation_failed', message: 'Check the highlighted fields.', details: { file: 'Line 2: Group needs a Sub Directorate.' } },
  }))
  await page.goto(ORGANIZATION_PATH)
  await page.getByRole('button', { name: 'Import from HR' }).click({ timeout: 45000 })
  const dialog = page.getByRole('dialog', { name: 'Import from HR' })
  await dialog.locator('input[type=file]').setInputFiles({ name: 'units.csv', mimeType: 'text/csv', buffer: Buffer.from('x') })
  await dialog.getByRole('button', { name: 'Upload and preview' }).click()
  await expect(dialog.getByText('Line 2: Group needs a Sub Directorate.')).toBeVisible()
  await expect(page).toHaveURL(/\/admin\/organization$/)
})

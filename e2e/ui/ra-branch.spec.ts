import { expect, test } from '@playwright/test'
import { BRANCH_ASSESSMENT_ID, BRANCH_ID, fillAddress, mockRa } from '../fixtures/ra'

test.setTimeout(90_000)

const ASSESSMENT = `/ra-branch/manage/${BRANCH_ASSESSMENT_ID}`

test('the home page links to RA Branch', async ({ page }) => {
  await mockRa(page)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'RA Branch', exact: true })).toBeVisible({ timeout: 60_000 })
  const main = page.getByRole('main')
  await expect(main.getByRole('link', { name: 'Branches' })).toHaveCount(0)
  await main.locator('a[href="/ra-branch/monitoring"]').click()
  await expect(page).toHaveURL(/\/ra-branch\/monitoring$/)
})

test('the branch drafts show their region', async ({ page }) => {
  await mockRa(page)
  const request = page.waitForRequest((r) => r.url().includes('/api/ra/assessments') && r.method() === 'GET')
  await page.goto('/ra-branch/manage')
  expect(new URL((await request).url()).searchParams.get('kind')).toBe('branch')
  await expect(page.getByRole('link', { name: 'KCP Bogor Pajajaran' })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByText('Region Jabar')).toBeVisible()
  await expect(page.getByRole('columnheader', { name: 'Sort by Branch', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'New assessment' })).toHaveAttribute('href', '/ra-branch/manage/new')
})

test('a branch hazard is one risk on the branch matrix', async ({ page }) => {
  const log = await mockRa(page)
  await page.goto(`${ASSESSMENT}?tab=hazards&hazard=H14`)
  await expect(page.getByRole('button', { name: 'Type of hazard', exact: true })).toContainText('14 - Kebakaran', { timeout: 60_000 })
  await expect(page.getByRole('heading', { name: 'Gross impact' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'After mitigation', exact: true })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Impact after mitigation' })).toBeVisible()
  // 1 x 3 is Low on the branch matrix (Medium on the HO one).
  await expect(page.getByRole('textbox', { name: 'Probability rating' })).toHaveValue('1')
  await expect(page.getByRole('textbox', { name: 'Impact rating' })).toHaveValue('3')
  const risk = page.getByRole('heading', { name: 'Risk rating' }).locator('..')
  await expect(risk.getByText('Low')).toBeVisible()

  await page.getByRole('combobox', { name: /Infrastructure impact/ }).click()
  await page.getByRole('option', { name: '5 - Critical' }).click()
  await expect(page.getByRole('textbox', { name: 'Impact rating' })).toHaveValue('5')
  await expect(risk.getByText('Medium')).toBeVisible()

  await page.getByRole('button', { name: 'Save ratings', exact: true }).click()
  await expect(page.getByText('1 hazard saved').first()).toBeVisible()
  const sent = log.ratings[0]![0] as Record<string, unknown>
  expect(sent).toMatchObject({ code: 'H14', residual_infrastructure: 5, historical: 1, probability: 1 })
  expect(Object.keys(sent)).not.toContain('monetary')
  expect(Object.keys(sent)).not.toContain('residual_probability')
})

test('the branch Risk Assessment Matrix has only the residual risk', async ({ page }) => {
  await mockRa(page)
  await page.goto(`${ASSESSMENT}?tab=summary`)
  await expect(page.getByRole('heading', { name: 'Risk Assessment Matrix' })).toBeVisible({ timeout: 60_000 })
  await page.getByRole('button', { name: 'Show the risk assessment matrix table' }).click()
  const matrix = page.getByRole('table', { name: 'Risk assessment matrix' })
  await expect(matrix.getByRole('columnheader', { name: 'Residual risk' })).toBeVisible()
  await expect(matrix.getByRole('columnheader', { name: 'Gross risk' })).toHaveCount(0)
  await expect(matrix.getByRole('columnheader', { name: 'Change' })).toHaveCount(0)
  const quake = matrix.getByRole('row', { name: /Gempabumi/ })
  await expect(quake.getByRole('cell')).toHaveCount(3)
  await expect(quake.getByRole('cell').nth(0)).toHaveText('3')
  await expect(quake.getByRole('cell').nth(1)).toHaveText('3')
  // 3 x 3 is Medium on the branch matrix.
  await expect(quake.getByText('Medium')).toBeVisible()
})

test('the branch sign-off has the three branch roles, in order', async ({ page }) => {
  const log = await mockRa(page)
  await page.goto(`${ASSESSMENT}?tab=signoff`)
  await expect(page.getByRole('heading', { name: 'Approved by' })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('heading', { name: 'Approved by Branch Manager (BM)' })).toBeVisible()
  await expect(page.getByText('Step 3 of 3')).toBeVisible()
  await expect(page.getByRole('heading', { name: /Acknowledged by/ })).toHaveCount(0)

  const step = page.getByRole('listitem').filter({ hasText: 'Step 2 of 3' })
  await step.getByRole('combobox').or(step.getByRole('button').first()).first().click()
  await page.getByRole('option', { name: /Dewi Lestari/ }).click()
  await page.getByRole('button', { name: 'Save signers' }).click()
  await expect(page.getByText('Signers saved').first()).toBeVisible()
  // The BOSM prepares and the NRSOH reviews: only the branch manager is sent.
  const roles = (log.signoff[0]![1] as { signoffs: { role: string }[] }).signoffs.map((row) => row.role)
  expect(roles).toEqual(['approved_by'])
  await expect(page.getByLabel('Signer: Prepared by')).toContainText('Legiran')
})

test('a branch assessment labels its location team BOSM and NRSOH', async ({ page }) => {
  await mockRa(page)
  await page.goto(`/ra-branch/manage/new?location_id=${BRANCH_ID}`)
  await expect(page.getByRole('heading', { name: 'Location incident team' })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByLabel('BOSM: BOSM')).toBeVisible()
  await expect(page.getByLabel('NRSOH: NRSOH')).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'BOSM mobile number' })).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'NRSOH mobile number' })).toBeVisible()
})

test('a branch has occupants, a recovery team and a call tree; without the region list its Sub Directorate and Group are picked', async ({ page }) => {
  await mockRa(page)
  await page.goto(`/admin/buildings/${BRANCH_ID}`)
  await expect(page.getByRole('textbox', { name: /Branch name/ })).toHaveValue('KCP Bogor Pajajaran', { timeout: 60_000 })
  // No region directory loaded (it comes from LDAP in production): no Region field; the
  // branch's Sub Directorate (its region) and Group (its area) are picked in Organization.
  await expect(page.getByRole('textbox', { name: 'Region', exact: true })).toHaveCount(0)
  await expect(page.getByLabel('Area', { exact: true })).toHaveCount(0)
  await expect(page.getByText('The branch\'s region.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Group (area)', exact: true })).toBeEnabled()
  for (const name of ['Emergency contacts', 'Occupants', 'Recovery team', 'Call tree']) {
    await expect(page.getByRole('tab', { name })).toBeVisible()
  }
  await expect(page.getByRole('link', { name: 'New assessment' })).toHaveAttribute('href', `/ra-branch/manage/new?location_id=${BRANCH_ID}`)
  await page.getByRole('tab', { name: 'Occupants' }).click()
  await expect(page.getByRole('button', { name: /Add/ }).first()).toBeVisible()
})

test('RA Branch has its own Monitoring, Manage and Approval', async ({ page }) => {
  const log = await mockRa(page)
  await page.goto('/ra-branch/monitoring')
  await expect(page.getByRole('heading', { name: 'RA Branch monitoring' })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByLabel('Region')).toBeVisible()
  expect(log.workflow.some((path) => path.startsWith('/api/ra/monitoring/overview') && path.includes('kind=branch'))).toBe(true)
  // The same overview as RA HO, grouped as SCCA's, with BIA's renewal cards.
  for (const heading of ['Draft', 'In approval', 'Final', 'In renewal']) {
    await expect(page.getByRole('region', { name: heading, exact: true })).toBeVisible()
  }
  await expect(page.getByRole('region', { name: 'Final', exact: true }).getByLabel('Branches assessed: 2')).toBeVisible()
  await expect(page.getByRole('region', { name: 'In approval', exact: true }).getByLabel('Escalated: 0')).toBeVisible()
  await expect(page.getByRole('region', { name: 'In renewal', exact: true }).getByRole('link')).toHaveText([/^Overdue/, /^Due in 30 days/, /^Due in 60 days/, /^Due in 90 days/])
  // The List names the branch's LICOM as NRSOH, after Assessor.
  await page.getByRole('tab', { name: 'List' }).click()
  const list = page.getByRole('table').filter({ visible: true })
  await expect(list.getByRole('columnheader', { name: 'Sort by NRSOH', exact: true })).toBeVisible()

  await page.goto('/ra-branch/approval')
  await expect(page.getByRole('link', { name: 'KCP Bogor Pajajaran' }).first()).toHaveAttribute('href', `/ra-branch/approval/${BRANCH_ASSESSMENT_ID}`, { timeout: 60_000 })
  await expect(page.getByRole('heading', { name: 'Waiting for my approval' })).toBeVisible()
  // Coming up names the branch steps: now at the Branch Manager, mine is the NRSOH's, next.
  const coming = page.getByTestId('ra-coming-up').getByRole('listitem')
  await expect(coming).toContainText('now at Branch Manager')
  await expect(coming).toContainText(/Your step:\s*NRSOH,\s*1 step away/)
})

test('adding a branch needs every field and sends the branch kind', async ({ page }) => {
  const log = await mockRa(page)
  // The old RA Branch link lands on Building Data Entry with the type fixed to branch.
  await page.goto('/ra-branch/locations/new')
  await expect(page).toHaveURL(/\/masterdata\/masterbuilding\/new\?type=branch$/, { timeout: 60_000 })
  await expect(page.getByRole('combobox', { name: 'Type of building' })).toBeDisabled({ timeout: 60_000 })
  await expect(page.getByTestId('building-type-hint')).toContainText('The branch that is assessed each RA cycle.')
  await page.getByRole('textbox', { name: /Branch name/ }).fill('KC Bandung Asia Afrika', { timeout: 60_000 })
  // Region Description sits right below the branch name (free text, optional).
  const description = page.getByRole('textbox', { name: 'Region Description' })
  const nameBox = await page.getByRole('textbox', { name: /Branch name/ }).boundingBox()
  const descriptionBox = await description.boundingBox()
  expect(descriptionBox!.y).toBeGreaterThan(nameBox!.y)
  await description.fill('Region Jabar, Bandung Raya')
  await page.getByRole('button', { name: 'Add branch' }).click()
  for (const message of ['Enter the address.', 'Enter the province.', 'Enter the city.', 'Enter the district.', 'Enter the zip code.']) {
    await expect(page.getByText(message)).toBeVisible()
  }
  expect(log.created).toHaveLength(0)
  await fillAddress(page)
  await expect(page.getByText('Enter the address.')).toHaveCount(0)
  // Without the region directory there is no Region field: the branch's Sub Directorate (its
  // region) and Group (its area) are picked in Organization.
  await expect(page.getByRole('textbox', { name: 'Region', exact: true })).toHaveCount(0)
  await expect(page.getByText('The region list comes from LDAP.')).toHaveCount(0)
  await page.getByLabel('Group (area)', { exact: true }).click()
  await page.getByRole('option', { name: 'Building Management' }).click()
  await page.getByRole('button', { name: 'Add branch' }).click()
  await expect(page).toHaveURL(/\/masterdata\/masterbuilding\/3\?tab=contacts$/)
  expect(log.created[0]).toMatchObject({ kind: 'branch', name: 'KC Bandung Asia Afrika', address: 'Jl. Jend. Sudirman Kav. 25', province: 'DKI Jakarta', org_group: 'Building Management', region_description: 'Region Jabar, Bandung Raya' })
  expect(log.created[0]).not.toHaveProperty('region')
})

test('a branch\'s region and area are picked from the region directory', async ({ page }) => {
  const log = await mockRa(page, { regions: true })
  await page.goto('/admin/buildings/new?type=branch')
  await page.getByRole('textbox', { name: /Branch name/ }).fill('KC Bandung Dago', { timeout: 60_000 })
  await fillAddress(page)
  const area = page.getByRole('button', { name: 'Area', exact: true })
  await expect(area).toBeDisabled()
  await page.getByRole('button', { name: 'Add branch' }).click()
  await expect(page.getByText('Choose the region.')).toBeVisible()
  expect(log.created).toHaveLength(0)

  await page.getByRole('button', { name: 'Region', exact: true }).click()
  await expect(page.getByRole('option', { name: 'Network - Jakarta Region' })).not.toContainText('Tangerang Selatan')
  await page.getByRole('option', { name: /Network - Jabar & Jateng Region/ }).click()
  await expect(page.getByTestId('branch-organisation')).toHaveCount(0)
  await page.getByRole('button', { name: 'Add branch' }).click()
  await expect(page.getByText('Choose the area.')).toBeVisible()
  await area.click()
  // Only the areas of the region picked.
  await expect(page.getByRole('option', { name: /Jakarta Region Area I/ })).toHaveCount(0)
  await page.getByRole('option', { name: /Jabar Area II/ }).click()
  // Another region drops an area that isn't its own.
  await page.getByRole('button', { name: 'Region', exact: true }).click()
  await page.getByRole('option', { name: /Network - Jakarta Region/ }).click()
  await expect(area).not.toContainText('Jabar')
  await area.click()
  const groupHead = page.getByRole('option', { name: /^Group Head/ })
  await expect(groupHead).toContainText('Jakarta Selatan')
  await groupHead.click()
  await area.click()
  await page.getByRole('option', { name: /Jakarta Region Area I/ }).click()
  await page.getByRole('button', { name: 'Add branch' }).click()
  await expect(page).toHaveURL(/\/masterdata\/masterbuilding\/3\?tab=contacts$/)
  expect(log.created[0]).toMatchObject({ kind: 'branch', region: 'Network - Jakarta Region', area: 'Jakarta Region Area I' })
})

test('a branch assessment opened under RA moves to RA Branch', async ({ page }) => {
  await mockRa(page)
  await page.goto(`/ra/${BRANCH_ASSESSMENT_ID}?tab=summary`)
  await expect(page).toHaveURL(new RegExp(`/ra-branch/manage/${BRANCH_ASSESSMENT_ID}\\?tab=result$`), { timeout: 60_000 })
  await expect(page.getByRole('link', { name: 'RA Branch' })).toBeVisible()
})

test('an RA Branch user works on branches only', async ({ page }) => {
  // RA (head office) and RA Branch are granted separately (ra.* and ra_branch.*); the Sites
  // menu has its own permission, which the default RA Branch User role holds.
  await mockRa(page, { permissions: ['sites.access', 'ra_branch.access', 'ra_branch.edit'] })
  await page.goto('/')
  const sidebar = page.getByRole('navigation', { name: 'Main' })
  await expect(sidebar.getByRole('link', { name: 'Building map' })).toBeVisible({ timeout: 60_000 })
  await expect(sidebar.getByRole('link', { name: 'Buildings' })).toHaveCount(0)
  await expect(sidebar.locator('a[href="/ra-branch/manage"]')).toHaveCount(1)
  await expect(sidebar.locator('a[href="/ra/manage"]')).toHaveCount(0)
  await page.goto('/ra/manage')
  await expect(page).toHaveURL(/\/forbidden\?from=/, { timeout: 60_000 })
})

test('without the Location permission, RA Branch access opens only its branches and no Sites menu', async ({ page }) => {
  await mockRa(page, { permissions: ['ra_branch.access', 'ra_branch.edit'] })
  await page.goto('/ra-branch/manage')
  const sidebar = page.getByRole('navigation', { name: 'Main' })
  await expect(sidebar.locator('a[href="/ra-branch/manage"]')).toHaveCount(1, { timeout: 60_000 })
  await expect(sidebar.locator('a[href="/ra-branch/manage"]')).toHaveCount(1)
  await expect(sidebar.getByRole('link', { name: 'Building map' })).toHaveCount(0)
  await expect(sidebar.getByRole('button', { name: 'Sites' })).toHaveCount(0)
})

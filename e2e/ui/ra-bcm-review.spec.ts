import { expect, test } from '@playwright/test'
import { MITIGATION_NOTE, mockRa } from '../fixtures/ra'

/**
 * BCM's review of RA HO (Dec 2026): the assessment date, the LICOM, the occupants' divisions,
 * the hazard buttons, existing mitigation, read-only views and Need revision in Manage. The API
 * is mocked: the backend is never called.
 */
test.setTimeout(90_000)

const DATE_PROBLEM = 'Pick a date from 1 January 2026 to today.'
const LICOM_PROBLEM = 'The LICOM must be someone other than the assessor.'

test('a draft dated outside this year shows the error on the date and in what still blocks Submit', async ({ page }) => {
  await mockRa(page, { ready: true, record: { assessment_date_problem: DATE_PROBLEM } })
  await page.goto('/ra/manage/1')
  await expect(page.getByText(DATE_PROBLEM).first()).toBeVisible({ timeout: 60_000 })
  await page.getByRole('tab', { name: 'Result and sign-off' }).click()
  await expect(page.getByTestId('ra-approval-checks')).toContainText('Assessment date from 1 January to today')
})

test('the assigned LICOM sees the LICOM locked on Details and Sign-off, and edits their own mobile number', async ({ page }) => {
  await mockRa(page, { record: { is_assessor: false } })
  await page.goto('/ra/manage/1')
  const licom = page.getByLabel('LICOM: Location incident commander (LICOM) / alternate')
  await expect(licom).toHaveValue('Budi Hartono', { timeout: 60_000 })
  await expect(licom).toBeDisabled()
  await expect(page.getByText('Only the assessor can pick another LICOM.').first()).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'LICOM mobile number' })).toBeEditable()

  await page.getByRole('tab', { name: 'Result and sign-off' }).click()
  const step = page.getByRole('listitem').filter({ hasText: 'Step 3 of 4' })
  await expect(step.getByLabel('Signer: Reviewed by')).toBeVisible()
  await expect(step.getByText('Only the assessor can pick another LICOM.')).toBeVisible()
})

test('a draft with the assessor as LICOM shows the error on the LICOM and on its sign-off step', async ({ page }) => {
  await mockRa(page, { record: { licom_problem: LICOM_PROBLEM, is_assessor: true } })
  await page.goto('/ra/manage/1')
  await expect(page.getByText(LICOM_PROBLEM).first()).toBeVisible({ timeout: 60_000 })
  await page.getByRole('tab', { name: 'Result and sign-off' }).click()
  const step = page.getByRole('listitem').filter({ hasText: 'Step 3 of 4' })
  await expect(step.getByText(LICOM_PROBLEM)).toBeVisible()
  await expect(page.getByTestId('ra-approval-checks')).toContainText('Another LICOM')
})

test('the LICOM picker leaves the assessor out', async ({ page }) => {
  await mockRa(page)
  await page.goto('/ra/manage/1')
  const licom = page.getByLabel('LICOM: Location incident commander (LICOM) / alternate')
  await licom.click({ timeout: 60_000 })
  await expect(page.getByRole('option', { name: /Rina Kartika/ })).toBeVisible()
  // Legiran is the assessor (the LIC).
  await expect(page.getByRole('option', { name: /Legiran/ })).toHaveCount(0)
})

test('the division dialog reads the division list again and takes the directorate from the division', async ({ page }) => {
  const log = await mockRa(page)
  let reads = 0
  page.on('request', (request) => {
    if (/\/api\/ra\/divisions/.test(request.url()) && request.method() === 'GET') reads += 1
  })
  await page.goto('/admin/buildings/1?tab=occupants')
  await expect(page.getByRole('heading', { name: 'Divisions in this building' })).toBeVisible({ timeout: 60_000 })
  // No disability or pregnant columns.
  const table = page.getByRole('table').filter({ visible: true })
  await expect(table.getByRole('columnheader', { name: 'Disability' })).toHaveCount(0)
  await expect(table.getByRole('columnheader', { name: 'Pregnant' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Add division' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add division' })
  const directorate = dialog.getByRole('textbox', { name: 'Directorate' })
  await expect(directorate).toBeDisabled()
  await expect(directorate).toHaveValue('—')
  await dialog.getByRole('button', { name: 'Division name' }).click()
  await page.getByRole('option', { name: 'Cash & Payment Operations' }).click()
  await expect(directorate).toHaveValue('Operations')
  await dialog.getByRole('button', { name: 'Add division' }).click()
  await expect(page.getByText('Division added').first()).toBeVisible()
  const sent = log.lists.occupants?.[0]?.occupants as Record<string, unknown>[]
  expect(sent.at(-1)).toMatchObject({ division_id: 101, directorate: 'Operations' })

  // Opened again: the list is read again (a first read that failed doesn't stay empty).
  const before = reads
  await page.getByRole('button', { name: 'Add division' }).click()
  await expect(page.getByRole('dialog', { name: 'Add division' })).toBeVisible()
  await expect.poll(() => reads).toBeGreaterThan(before)
})

test('the first hazard has no Previous hazard and the last no Next hazard', async ({ page }) => {
  await mockRa(page)
  await page.goto('/ra/manage/1?tab=hazards&hazard=H01')
  await expect(page.getByRole('button', { name: 'Next hazard' })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('button', { name: 'Previous hazard' })).toHaveCount(0)
  await page.goto('/ra/manage/1?tab=hazards&hazard=H33')
  await expect(page.getByRole('button', { name: 'Previous hazard' })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('button', { name: 'Next hazard' })).toHaveCount(0)
})

test('a gross risk with a probability of 1 needs no existing mitigation, and the note says so', async ({ page }) => {
  await mockRa(page)
  // H01: gross probability 1 × impact 3.
  await page.goto('/ra/manage/1?tab=hazards&hazard=H01')
  await expect(page.getByText(MITIGATION_NOTE)).toBeVisible({ timeout: 60_000 })
  const counter = page.getByRole('tabpanel', { name: 'Hazards' }).getByText(/^\d+ of 33 hazards rated/)
  const rated = async () => Number((await counter.textContent())!.match(/^(\d+)/)![1])
  const before = await rated()
  await page.getByRole('textbox', { name: /Existing mitigation measures/ }).fill('')
  await page.waitForTimeout(300)
  expect(await rated()).toBe(before)
})

test('a reviewer switches the Occupants table to Continuity strategy on a read-only assessment', async ({ page }) => {
  await mockRa(page, { status: 'in_signoff' })
  await page.goto('/ra/manage/1')
  await page.getByRole('tab', { name: 'Details' }).click({ timeout: 60_000 })
  await page.getByRole('tab', { name: 'Occupants', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Add division' })).toHaveCount(0)
  const strategy = page.getByRole('tab', { name: 'Continuity strategy' })
  await expect(strategy).toBeEnabled()
  await strategy.click()
  const table = page.getByRole('table').filter({ visible: true })
  await expect(table.getByRole('columnheader', { name: 'MTD' })).toBeVisible()
  await expect(page.getByLabel('Search by division, directorate or floor')).toBeEditable()
})

test('a rejected draft is Need revision in Manage, with where it was rejected, and the status filter', async ({ page }) => {
  const log = await mockRa(page, {
    manageRow: { is_returned: true, revision_state: 'need_revision', next_step: 'Rejected at Reviewed by: fix and resubmit' },
  })
  await page.goto('/ra/manage')
  const row = page.getByRole('row', { name: /Griya CIMB Niaga 2/ })
  await expect(row.getByText('Need revision', { exact: true })).toBeVisible({ timeout: 60_000 })
  await expect(row.getByText('Draft', { exact: true })).toHaveCount(0)
  await expect(row.getByText('Rejected at Reviewed by: fix and resubmit')).toHaveClass(/text-error/)
  await expect(page.getByText(/Showing 1/).first()).toBeVisible()

  await page.getByLabel('Filter by status').click()
  await page.getByRole('option', { name: 'Need revision' }).click()
  await expect(page).toHaveURL(/state=need_revision/)
  await expect.poll(() => log.assessmentQueries.some((query) => query.includes('state=need_revision'))).toBe(true)
  // The export takes the same filter.
  await expect(page.getByRole('link', { name: 'Export to Excel' })).toHaveAttribute('href', /state=need_revision/)
})

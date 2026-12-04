import { expect, test, type Page } from '@playwright/test'
import { mockRa } from '../fixtures/ra'

/**
 * The RA's Approval card on the Sign-off tab, as SCCA's: status, checks, actions and the
 * history timeline, for RA and RA Branch.
 */
test.setTimeout(90_000)

const card = (page: Page) => page.getByTestId('ra-approval')

async function open(page: Page, path = '/ra/manage/1?tab=signoff') {
  await page.goto(path)
  await expect(card(page).getByRole('heading', { name: 'Approval' })).toBeVisible({ timeout: 60_000 })
}

test('a draft shows its status, what still blocks Submit, and Submit disabled', async ({ page }) => {
  await mockRa(page)
  await open(page)
  await expect(card(page).getByText('Draft', { exact: true })).toBeVisible()
  await expect(card(page).getByTestId('ra-approval-status')).toHaveText(
    'Draft. When the RA is complete, submit it: the signers approve one by one and each person is emailed when it\'s their turn.')
  const checks = card(page).getByTestId('ra-approval-checks')
  await expect(checks).toContainText('to fill in before you submit')
  await expect(checks).toContainText('1 hazard to rate, or with open issues')
  await expect(checks.getByRole('link', { name: 'Hazards' })).toHaveAttribute('href', /tab=hazards/)
  await expect(checks).toContainText('Signer: Acknowledged by')
  await expect(card(page).getByText('Fill in what is listed above first.')).toBeVisible()
  await expect(card(page).getByRole('button', { name: 'Submit for sign-off' })).toBeDisabled()
  // Nothing has happened yet.
  await expect(card(page).getByRole('heading', { name: 'History' })).toHaveCount(0)
  await expect(card(page).getByRole('link', { name: 'Download (Excel)' })).toHaveCount(0)
})

test('a complete draft is submitted after a confirmation', async ({ page }) => {
  const log = await mockRa(page, { ready: true })
  await open(page)
  await expect(card(page).getByTestId('ra-approval-checks')).toHaveText('Checks: nothing is missing')
  await card(page).getByRole('button', { name: 'Submit for sign-off' }).click()
  const confirm = page.getByRole('dialog', { name: 'Submit for sign-off?' })
  await confirm.getByRole('button', { name: 'Cancel' }).click()
  expect(log.signoff).toEqual([])
  await card(page).getByRole('button', { name: 'Submit for sign-off' }).click()
  await confirm.getByRole('button', { name: 'Submit for sign-off' }).click()
  await expect(page.getByText('Submitted for sign-off').first()).toBeVisible()
  await expect(card(page).getByTestId('ra-approval-status')).toHaveText(
    'Waiting for Prepared by Location Incident Coordinator (LIC): Legiran.')
  await expect(card(page).getByText('In approval', { exact: true })).toBeVisible()
  await expect(card(page).getByTestId('ra-approval-checks')).toHaveCount(0)
  expect(log.signoff.map((row) => row[0])).toEqual(['submit'])
})

test('the waiting signer approves with an optional note', async ({ page }) => {
  const log = await mockRa(page, { status: 'in_signoff' })
  await open(page, '/ra/approval/1')
  await card(page).getByRole('button', { name: 'Approve as LIC' }).click()
  await expect(page.getByText('Approval recorded').first()).toBeVisible()
  expect(log.signoff.at(-1)).toEqual(['approve', { comment: null }])
})

test('Return for changes needs the note, and asks first', async ({ page }) => {
  const log = await mockRa(page, { status: 'in_signoff' })
  await open(page, '/ra/approval/1')
  await expect(card(page).getByText('Optional when you approve; required when you return.')).toBeVisible()
  await card(page).getByRole('button', { name: 'Return for changes' }).click()
  await expect(card(page).getByText('Say what needs to change.')).toBeVisible()
  await expect(card(page).getByRole('textbox', { name: 'Approval note' })).toBeFocused()
  expect(log.signoff).toEqual([])
  await card(page).getByRole('textbox', { name: 'Approval note' }).fill('Floor wardens are out of date.')
  await expect(card(page).getByText('Say what needs to change.')).toHaveCount(0)
  await card(page).getByRole('button', { name: 'Return for changes' }).click()
  await page.getByRole('dialog', { name: 'Return this RA for changes?' }).getByRole('button', { name: 'Return to draft' }).click()
  await expect(page.getByText('Returned to draft').first()).toBeVisible()
  expect(log.signoff.at(-1)).toEqual(['return', { comment: 'Floor wardens are out of date.' }])
})

test('BCM acts for the signer, and the history shows it newest first', async ({ page }) => {
  await mockRa(page, { status: 'in_signoff', actForSigner: true, history: true })
  await open(page, '/ra/approval/1')
  const panel = card(page)
  await expect(panel.getByRole('button', { name: /^Approve as/ })).toHaveCount(0)

  await panel.getByRole('button', { name: 'Change the signer' }).click()
  const change = page.getByRole('dialog', { name: 'Change the signer' })
  await change.getByLabel('New signer').click()
  await page.keyboard.type('Rina')
  await page.getByRole('option', { name: /Rina Kartika/ }).click()
  await change.getByLabel('Reason').fill('Legiran is on leave.')
  await change.getByRole('button', { name: 'Change signer' }).click()
  const events = panel.getByRole('list', { name: 'Sign-off history' }).getByRole('listitem')
  await expect(panel.getByText('3 events, newest first')).toBeVisible()
  await expect(events.nth(0)).toContainText('Step reassigned by BCM')
  await expect(events.nth(0)).toContainText(/Legiran\s*to\s*Rina Kartika/)
  await expect(events.nth(0)).toContainText('LIC')
  await expect(events.nth(0).locator('blockquote')).toHaveText('Legiran is on leave.')
  await expect(events.nth(1)).toContainText('Returned for changes')
  await expect(events.nth(1)).toContainText('Rina')
  await expect(events.nth(2)).toContainText('Submitted for approval')

  await panel.getByRole('button', { name: 'Approve on behalf' }).click()
  const behalf = page.getByRole('dialog', { name: 'Approve on behalf' })
  await behalf.getByLabel('Reason').fill('Approved by email on 12 Oct 2026')
  await behalf.getByLabel('Evidence file').setInputFiles({ name: 'approval.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') })
  await behalf.getByRole('button', { name: 'Approve on behalf' }).click()
  await expect(events.nth(0)).toContainText('Approved on behalf')
  await expect(events.nth(0)).toContainText('For Rina Kartika')
  await expect(events.nth(0).getByRole('link', { name: 'approval.pdf' })).toHaveAttribute('href', '/api/ra/assessments/1/attachments/1')
  await expect(panel.getByRole('link', { name: 'Download (Excel)' })).toHaveAttribute('href', '/api/ra/assessments/1/signoff-history.xlsx')
})

test('a final RA says when, leads its history with Final, and can be reopened', async ({ page }) => {
  await mockRa(page, { status: 'approved', history: true })
  await open(page)
  await expect(card(page).getByText('Final', { exact: true })).toBeVisible()
  await expect(card(page).getByTestId('ra-approval-status')).toHaveText(/All sign-off steps approved on .*WIB\. The RA is final\./)
  const events = card(page).getByRole('list', { name: 'Sign-off history' }).getByRole('listitem')
  await expect(events.nth(0)).toContainText('Final: all steps approved')
  await expect(card(page).getByRole('button', { name: 'Reopen assessment' })).toBeVisible()
  await expect(card(page).getByRole('button', { name: /^Submit|^Approve/ })).toHaveCount(0)
})

test('Monitoring shows the card with its history and no actions', async ({ page }) => {
  await mockRa(page, { status: 'in_signoff', actForSigner: true, history: true })
  await open(page, '/ra/monitoring/1?tab=signoff')
  await expect(card(page).getByTestId('ra-approval-status')).toContainText('Waiting for')
  await expect(card(page).getByRole('list', { name: 'Sign-off history' })).toBeVisible()
  await expect(card(page).getByRole('link', { name: 'Download (Excel)' })).toBeVisible()
  await expect(card(page).getByRole('button')).toHaveCount(0)
})

test('RA Branch has the same card', async ({ page }) => {
  await mockRa(page, { history: true })
  await open(page, '/ra-branch/manage/12?tab=signoff')
  await expect(card(page).getByTestId('ra-approval-status')).toBeVisible()
  await expect(card(page).getByRole('list', { name: 'Sign-off history' }).getByRole('listitem')).toHaveCount(2)
  await expect(card(page).getByRole('link', { name: 'Download (Excel)' })).toHaveAttribute('href', '/api/ra/assessments/12/signoff-history.xlsx')
})

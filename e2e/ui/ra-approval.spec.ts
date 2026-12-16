import { expect, test, type Page } from '@playwright/test'
import { mockRa } from '../fixtures/ra'

/**
 * The RA's Approval card, as SCCA's: status, checks, actions and the history timeline, for RA
 * and RA Branch. On the Sign-off tab in Manage and Monitoring; above the tabs in Approval. An RA
 * opened in the wrong section moves to the right one.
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
  await expect(card(page).getByRole('button', { name: 'Submit for approval' })).toBeDisabled()
  // Nothing has happened yet.
  await expect(card(page).getByRole('heading', { name: 'History' })).toHaveCount(0)
})

test('a complete draft is submitted after a confirmation', async ({ page }) => {
  const log = await mockRa(page, { ready: true })
  await open(page)
  await expect(card(page).getByTestId('ra-approval-checks')).toHaveText('Checks: nothing is missing')
  await card(page).getByRole('button', { name: 'Submit for approval' }).click()
  const confirm = page.getByRole('dialog', { name: 'Submit for approval?' })
  await expect(confirm).toContainText('To change it, an approver or BCM must reject it back to draft.')
  await confirm.getByRole('button', { name: 'Cancel' }).click()
  expect(log.signoff).toEqual([])
  await card(page).getByRole('button', { name: 'Submit for approval' }).click()
  await confirm.getByRole('button', { name: 'Submit for approval' }).click()
  await expect(page.getByText('Submitted for approval').first()).toBeVisible()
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

test('Reject needs the note, and asks first, as SCCA\'s', async ({ page }) => {
  const log = await mockRa(page, { status: 'in_signoff' })
  await open(page, '/ra/approval/1')
  await expect(card(page).getByText('Optional when you approve; required when you reject.')).toBeVisible()
  await expect(card(page).getByRole('button', { name: 'Return for changes' })).toHaveCount(0)
  await card(page).getByRole('button', { name: 'Reject' }).click()
  await expect(card(page).getByText('Give a reason for the rejection.')).toBeVisible()
  await expect(card(page).getByRole('textbox', { name: 'Approval note' })).toBeFocused()
  expect(log.signoff).toEqual([])
  await card(page).getByRole('textbox', { name: 'Approval note' }).fill('Floor wardens are out of date.')
  await expect(card(page).getByText('Give a reason for the rejection.')).toHaveCount(0)
  await card(page).getByRole('button', { name: 'Reject' }).click()
  await page.getByRole('dialog', { name: 'Reject this RA?' }).getByRole('button', { name: 'Reject' }).click()
  await expect(page.getByText('Rejected and returned to draft').first()).toBeVisible()
  expect(log.signoff.at(-1)).toEqual(['return', { comment: 'Floor wardens are out of date.' }])
})

test('BCM acts for the signer, and the history shows it newest first', async ({ page }) => {
  await mockRa(page, { status: 'in_signoff', waiting: 'acknowledged_by_unit', actForSigner: true, history: true })
  await open(page, '/ra/approval/1')
  const panel = card(page)
  await expect(panel.getByRole('button', { name: /^Approve as/ })).toHaveCount(0)

  await panel.getByRole('button', { name: 'Change the signer' }).click()
  const change = page.getByRole('dialog', { name: 'Change the signer' })
  await change.getByLabel('New signer').click()
  await page.keyboard.type('Dewi')
  await page.getByRole('option', { name: /Dewi Lestari/ }).click()
  await change.getByLabel('Reason').fill('Rina is on leave.')
  await change.getByRole('button', { name: 'Change signer' }).click()
  const events = panel.getByRole('list', { name: 'Sign-off history' }).getByRole('listitem')
  await expect(panel.getByText('3 events, newest first')).toBeVisible()
  await expect(events.nth(0)).toContainText('Step reassigned by BCM')
  await expect(events.nth(0)).toContainText(/Rina Kartika\s*to\s*Dewi Lestari/)
  await expect(events.nth(0).locator('blockquote')).toHaveText('Rina is on leave.')
  await expect(events.nth(1)).toContainText('Rejected')
  await expect(events.nth(1)).toContainText('Rina')
  await expect(events.nth(2)).toContainText('Submitted for approval')

  await panel.getByRole('button', { name: 'Approve on behalf' }).click()
  const behalf = page.getByRole('dialog', { name: 'Approve on behalf' })
  await behalf.getByLabel('Reason').fill('Approved by email on 12 Oct 2026')
  await behalf.getByLabel('Evidence file').setInputFiles({ name: 'approval.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') })
  await behalf.getByRole('button', { name: 'Approve on behalf' }).click()
  await expect(events.nth(0)).toContainText('Approved on behalf')
  await expect(events.nth(0)).toContainText('For Dewi Lestari')
  await expect(events.nth(0).getByRole('link', { name: 'approval.pdf' })).toHaveAttribute('href', '/api/ra/assessments/1/attachments/1')
  // As SCCA's, downloads are on the report page, not the card.
  await expect(panel.getByRole('link', { name: 'Download (Excel)' })).toHaveCount(0)
})

test('a final RA says when, leads its history with Final, and BCM reopens it from Monitoring', async ({ page }) => {
  await mockRa(page, { status: 'approved', history: true })
  // Opened in Manage, a final RA moves to Monitoring and keeps the tab.
  await open(page)
  await expect(page).toHaveURL(/\/ra\/monitoring\/1\?tab=signoff$/)
  await expect(card(page).getByText('Final', { exact: true })).toBeVisible()
  await expect(card(page).getByTestId('ra-approval-status')).toHaveText(/All sign-off steps approved on .*WIB\. The RA is final\./)
  const events = card(page).getByRole('list', { name: 'Sign-off history' }).getByRole('listitem')
  await expect(events.nth(0)).toContainText('Final: all steps approved')
  await expect(card(page).getByRole('button', { name: /^Submit|^Approve/ })).toHaveCount(0)
})

test('BCM reopens a final RA with a reason, and the history says Reopened', async ({ page }) => {
  const log = await mockRa(page, { status: 'approved', history: true })
  await open(page, '/ra/monitoring/1?tab=signoff')
  await card(page).getByRole('button', { name: 'Reopen', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Reopen this RA?' })
  await expect(dialog).toContainText('It goes back to draft and every approval is cleared. The signers stay assigned.')
  await dialog.getByRole('button', { name: 'Reopen' }).click()
  await expect(dialog.getByText('Give a reason for reopening.')).toBeVisible()
  expect(log.signoff).toEqual([])
  await dialog.getByLabel('Note').fill('Building renovated.')
  await dialog.getByRole('button', { name: 'Reopen' }).click()
  await expect(page.getByText('Reopened and returned to draft').first()).toBeVisible()
  expect(log.signoff.at(-1)).toEqual(['return', { comment: 'Building renovated.' }])
  const events = card(page).getByRole('list', { name: 'Sign-off history' }).getByRole('listitem')
  await expect(events.nth(0)).toContainText('Reopened')
  await expect(events.nth(0).locator('blockquote')).toHaveText('Building renovated.')
})

test('BCM rejects an RA in approval: Reject, with a dialog worded like the signer\'s', async ({ page }) => {
  const log = await mockRa(page, { status: 'in_signoff', actForSigner: true })
  await open(page, '/ra/approval/1')
  await expect(card(page).getByRole('button', { name: 'Return for changes' })).toHaveCount(0)
  await card(page).getByRole('button', { name: 'Reject', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Reject this RA?' })
  await expect(dialog).toContainText('It goes back to draft so it can be changed. Approvals given so far are cleared. The signers stay assigned.')
  await dialog.getByRole('button', { name: 'Reject' }).click()
  await expect(dialog.getByText('Give a reason for the rejection.')).toBeVisible()
  await dialog.getByLabel('Note').fill('Wrong building photo.')
  await dialog.getByRole('button', { name: 'Reject' }).click()
  await expect(page.getByText('Rejected and returned to draft').first()).toBeVisible()
  expect(log.signoff.at(-1)).toEqual(['return', { comment: 'Wrong building photo.' }])
})

test('Monitoring shows the card with its history and no actions', async ({ page }) => {
  await mockRa(page, { status: 'in_signoff', actForSigner: true, history: true })
  await open(page, '/ra/monitoring/1?tab=signoff')
  await expect(card(page).getByTestId('ra-approval-status')).toContainText('Waiting for')
  await expect(card(page).getByRole('list', { name: 'Sign-off history' })).toBeVisible()
  await expect(card(page).getByRole('button')).toHaveCount(0)
})

test('the sign-off history downloads from the report page', async ({ page }) => {
  await mockRa(page, { status: 'in_signoff', history: true })
  await page.goto('/ra/monitoring/1/report')
  await expect(page.getByRole('link', { name: 'Sign-off history (Excel)' })).toHaveAttribute('href', '/api/ra/assessments/1/signoff-history.xlsx', { timeout: 60_000 })
})

test('in Approval the decision is above the tabs, so the signer decides from any tab', async ({ page }) => {
  const log = await mockRa(page, { status: 'in_signoff' })
  await page.goto('/ra/approval/1?tab=details')
  await expect(card(page).getByRole('button', { name: 'Approve as LIC' })).toBeVisible({ timeout: 60_000 })
  const tabs = page.getByRole('main').getByRole('tablist').first()
  await expect(tabs.getByRole('tab', { name: 'Details' })).toHaveAttribute('aria-selected', 'true')
  // The card comes before the tabs, and only once.
  await expect(card(page)).toHaveCount(1)
  const above = await card(page).evaluate((node) => {
    const tabs = document.querySelector('main [role="tablist"]')
    return !!tabs && !!(node.compareDocumentPosition(tabs) & Node.DOCUMENT_POSITION_FOLLOWING)
  })
  expect(above).toBe(true)
  await tabs.getByRole('tab', { name: 'Hazards' }).click()
  await expect(card(page).getByRole('button', { name: 'Approve as LIC' })).toBeVisible()
  await card(page).getByRole('button', { name: 'Approve as LIC' }).click()
  await expect(page.getByText('Approval recorded').first()).toBeVisible()
  expect(log.signoff.at(-1)).toEqual(['approve', { comment: null }])
})

test('an RA opened in the wrong section moves to the right one and keeps the tab', async ({ page }) => {
  // Submitted, opened in Manage by its signer: Approval.
  await mockRa(page, { status: 'in_signoff' })
  await page.goto('/ra/manage/1?tab=hazards')
  await expect(page).toHaveURL(/\/ra\/approval\/1\?tab=hazards$/, { timeout: 60_000 })
  await expect(page.getByRole('main').getByRole('tablist').first().getByRole('tab', { name: 'Hazards' })).toHaveAttribute('aria-selected', 'true')
})

test('a submitted RA opened in Manage by someone who doesn\'t sign it goes to Monitoring', async ({ page }) => {
  await mockRa(page, { status: 'in_signoff', record: { can_approve: false, can_act_for_signer: false } })
  await page.goto('/ra/manage/1?tab=summary')
  await expect(page).toHaveURL(/\/ra\/monitoring\/1\?tab=summary$/, { timeout: 60_000 })
})

test('a final RA opened in Approval goes to Monitoring', async ({ page }) => {
  await mockRa(page, { status: 'approved' })
  await page.goto('/ra/approval/1')
  await expect(page).toHaveURL(/\/ra\/monitoring\/1$/, { timeout: 60_000 })
})

test('an approver may stay in Monitoring', async ({ page }) => {
  await mockRa(page, { status: 'in_signoff' })
  await page.goto('/ra/monitoring/1?tab=signoff')
  await expect(card(page).getByTestId('ra-approval-status')).toContainText('Waiting for', { timeout: 60_000 })
  await expect(page).toHaveURL(/\/ra\/monitoring\/1\?tab=signoff$/)
  await expect(page.getByRole('link', { name: 'Open in Approval' })).toBeVisible()
})

test('RA Branch has the same card', async ({ page }) => {
  await mockRa(page, { history: true })
  await open(page, '/ra-branch/manage/12?tab=signoff')
  await expect(card(page).getByTestId('ra-approval-status')).toBeVisible()
  await expect(card(page).getByRole('list', { name: 'Sign-off history' }).getByRole('listitem')).toHaveCount(2)
})

test('BCM reassigns the LICOM step: the dialog says who becomes the LICOM, and the assessor is not offered', async ({ page }) => {
  const log = await mockRa(page, { status: 'in_signoff', waiting: 'reviewed_by', actForSigner: true })
  await open(page, '/ra/approval/1')
  await card(page).getByRole('button', { name: 'Reassign the LICOM' }).click()
  const change = page.getByRole('dialog', { name: 'Reassign the LICOM?' })
  await change.getByRole('button', { name: 'Reassign the LICOM' }).click()
  await expect(change.getByText('Pick the new LICOM.')).toBeVisible()
  await change.getByLabel('New LICOM').click()
  // The assessor (Legiran) and the current LICOM (Budi Hartono) are left out.
  await page.keyboard.type('Legiran')
  await expect(page.getByRole('option', { name: /Legiran/ })).toHaveCount(0)
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('Budi')
  await expect(page.getByRole('option', { name: /Budi Hartono/ })).toHaveCount(0)
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('Dewi')
  await page.getByRole('option', { name: /Dewi Lestari/ }).click()
  await expect(change.getByText('Dewi Lestari becomes the LICOM and signs step 3. The assessor cannot be picked as LICOM.')).toBeVisible()
  await change.getByLabel('Reason').fill('Budi is on leave.')
  await change.getByRole('button', { name: 'Reassign the LICOM' }).click()
  await expect(page.getByText('LICOM reassigned', { exact: true })).toBeVisible()
  expect(log.signoff.at(-1)).toEqual(['change-signer', { user_id: 4, reason: 'Budi is on leave.' }])
})

test('the LIC step is the assessor\'s: BCM cannot reassign it', async ({ page }) => {
  await mockRa(page, { status: 'in_signoff', actForSigner: true })
  await open(page, '/ra/approval/1')
  await expect(card(page).getByRole('button', { name: 'Approve on behalf' })).toBeVisible()
  await expect(card(page).getByRole('button', { name: 'Change the signer' })).toHaveCount(0)
  await expect(card(page).getByRole('button', { name: /^Reassign/ })).toHaveCount(0)
})

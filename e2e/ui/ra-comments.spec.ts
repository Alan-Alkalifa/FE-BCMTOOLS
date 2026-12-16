import { expect, test, type Page } from '@playwright/test'
import { mockRa, raComment } from '../fixtures/ra'

/**
 * Review comments on the RA's tabs, as SCCA's: every approver comments on Sign-off, the current
 * step's signer on every tab when that step has comments on every tab; the assessor and the
 * LICOM only read them; Monitoring shows them read-only.
 */
test.setTimeout(90_000)

const comments = (page: Page, tab: string) => page.getByTestId(`ra-comments-${tab}`)

async function open(page: Page, path: string) {
  await page.goto(path)
  await expect(page.getByTestId('ra-approval').getByRole('heading', { name: 'Approval' })).toBeVisible({ timeout: 60_000 })
}

test('an approver comments on Sign-off, and is told where they comment on the other tabs', async ({ page }) => {
  const log = await mockRa(page, { status: 'in_signoff', commentTabs: ['signoff'] })
  await open(page, '/ra/approval/1?tab=signoff')
  const signoff = comments(page, 'signoff')
  await expect(signoff.getByRole('heading', { name: 'Review comments · Sign-off' })).toBeVisible()
  await expect(signoff.getByText('No comments on this tab yet.')).toBeVisible()
  const box = signoff.getByRole('textbox', { name: 'Comment on Sign-off' })
  await expect(signoff.getByRole('button', { name: 'Add comment' })).toBeDisabled()
  await box.fill('Floor wardens are out of date.')
  await signoff.getByRole('button', { name: 'Add comment' }).click()
  await expect(page.getByText('Comment added').first()).toBeVisible()
  await expect(signoff.getByRole('listitem')).toHaveCount(1)
  await expect(signoff.getByRole('listitem')).toContainText('Floor wardens are out of date.')
  await expect(signoff.getByRole('listitem')).toContainText('Test User · LIC')
  await expect(box).toHaveValue('')
  expect(log.comments).toEqual([{ tab: 'signoff', body: 'Floor wardens are out of date.' }])

  // On Hazards no box: the line says where this step comments.
  await page.getByRole('tab', { name: 'Hazards' }).click()
  const hazards = comments(page, 'hazards')
  await expect(hazards).toContainText('At your step you comment on Sign-off. BCM turns on comments on every tab for a step in RA configuration > Sign-off steps.')
  await expect(hazards.getByRole('textbox')).toHaveCount(0)
})

test('the signer of a step with comments on every tab comments on Hazards too', async ({ page }) => {
  const log = await mockRa(page, { status: 'in_signoff', commentTabs: ['details', 'hazards', 'summary', 'signoff'] })
  await open(page, '/ra/approval/1?tab=hazards')
  const hazards = comments(page, 'hazards')
  await hazards.getByRole('textbox', { name: 'Comment on Hazards' }).fill('H05: the mitigation needs a date.')
  await hazards.getByRole('button', { name: 'Add comment' }).click()
  await expect(hazards.getByRole('listitem')).toContainText('H05: the mitigation needs a date.')
  expect(log.comments).toEqual([{ tab: 'hazards', body: 'H05: the mitigation needs a date.' }])
  await expect(hazards).not.toContainText('At your step')
})

test('the assessor reads the comments and can\'t add any', async ({ page }) => {
  await mockRa(page, {
    status: 'in_signoff',
    myRole: 'assessor',
    comments: [raComment(1, 'signoff', 'Floor wardens are out of date.'), raComment(2, 'details', 'Check the phone number.', 'BCM Admin', 'admin')],
  })
  await open(page, '/ra/approval/1?tab=signoff')
  const signoff = comments(page, 'signoff')
  await expect(signoff.getByRole('listitem')).toContainText('Rina Kartika · Unit Critical Business Function')
  await expect(signoff).toContainText('You assess this RA, so you can read the approvers\' comments but not add any. If it needs changes, an approver rejects it back to draft.')
  await expect(signoff.getByRole('textbox')).toHaveCount(0)
  await page.getByRole('tab', { name: 'Details' }).click()
  await expect(comments(page, 'details').getByRole('listitem')).toContainText('BCM Admin · BCM')
  // A tab without comments shows no card to someone who can't comment.
  await page.getByRole('tab', { name: 'Result and sign-off' }).click()
  await expect(comments(page, 'summary')).toHaveCount(0)
})

test('Monitoring shows the comments read-only', async ({ page }) => {
  await mockRa(page, {
    status: 'in_signoff',
    commentTabs: ['signoff'],
    comments: [raComment(1, 'signoff', 'Floor wardens are out of date.')],
  })
  await open(page, '/ra/monitoring/1?tab=signoff')
  const signoff = comments(page, 'signoff')
  await expect(signoff.getByRole('listitem')).toContainText('Floor wardens are out of date.')
  await expect(signoff.getByRole('textbox')).toHaveCount(0)
  await expect(signoff.getByRole('button', { name: 'Add comment' })).toHaveCount(0)
})

test('the comments stay after a rejection, so the assessor sees them while revising', async ({ page }) => {
  await mockRa(page, {
    status: 'in_signoff',
    commentTabs: ['signoff'],
    comments: [raComment(1, 'signoff', 'Floor wardens are out of date.')],
  })
  await open(page, '/ra/approval/1?tab=signoff')
  const panel = page.getByTestId('ra-approval')
  await panel.getByRole('textbox', { name: 'Approval note' }).fill('See my comment.')
  await panel.getByRole('button', { name: 'Reject' }).click()
  await page.getByRole('dialog', { name: 'Reject this RA?' }).getByRole('button', { name: 'Reject' }).click()
  await expect(page.getByText('Rejected and returned to draft').first()).toBeVisible()
  await page.goto('/ra/manage/1?tab=signoff')
  const signoff = comments(page, 'signoff')
  await expect(signoff.getByRole('listitem')).toContainText('Floor wardens are out of date.', { timeout: 60_000 })
  await expect(signoff.getByRole('textbox')).toHaveCount(0)
})

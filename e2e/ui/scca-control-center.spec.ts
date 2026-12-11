import { expect, test } from '@playwright/test'
import { ALL_PERMISSIONS, signIn } from '../fixtures/auth'
import { CONTROL_OVERVIEW, mockScca } from '../fixtures/scca'

/** SCCA > BCM Control Center (PRD 10 Dec 2026): the Overview's KPIs, panels and Needs
 *  attention, its filters in the URL, its quick actions, and who sees which tab. */

test.setTimeout(90_000)

test('the menu opens the BCM Control Center with the KPIs and every panel', async ({ page }) => {
  await mockScca(page)
  // Home reads the task summary: an unmocked call would sign the test user out.
  await page.route('**/api/tasks/summary', (route) => route.fulfill({ json: { modules: [] } }))
  await page.goto('/')
  await page.getByRole('link', { name: 'BCM Control Center' }).first().click()
  await expect(page).toHaveURL(/\/scca\/control-center$/)
  await expect(page.getByRole('heading', { name: 'Needs attention' })).toBeVisible({ timeout: 60_000 })

  const figures = page.getByRole('region', { name: 'Key figures' })
  await expect(figures.getByRole('link', { name: 'Drafts: 38' })).toHaveAttribute('href', /tab=register.*status=draft|status=draft.*tab=register/)
  await expect(figures.getByRole('link', { name: 'In approval: 23' })).toHaveAttribute('href', /tab=board/)
  await expect(figures.getByRole('link', { name: 'Escalated: 4' })).toHaveAttribute('href', /level=escalated/)
  await expect(figures.getByRole('link', { name: 'Overdue renewals: 7' })).toHaveAttribute('href', /bucket=overdue/)
  await expect(figures.getByRole('link', { name: 'Active exceptions: 6' })).toHaveAttribute('href', /tab=exceptions/)
  await expect(figures.getByRole('link', { name: 'Annual review window: 21' })).toBeVisible()

  for (const name of ['Window campaign', 'BCM board', 'Window exceptions', 'Renewal pipeline', 'Configuration status', 'Reminder and email health']) {
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
  }
  // The campaign's progress has a text alternative and its numbers in words.
  await expect(page.getByRole('img', { name: /36 of 50 applications started \(72%\)/ })).toBeVisible()
  await expect(page.getByText('Opened  ·  18 sent 1 Dec 2026')).toBeVisible()
  await expect(page.getByText('14 days before  ·  scheduled 17 Dec 2026')).toBeVisible()
  await expect(page.getByText('New application  ·')).toBeVisible()
  // Configuration waits for its second person; email health shows the failures.
  await expect(page.getByText('V4.4 draft waiting for approval')).toBeVisible()
  await expect(page.getByText('Running', { exact: true })).toBeVisible()
  await expect(page.getByRole('main').getByRole('link', { name: 'Open email outbox' }).first()).toHaveAttribute('href', /tab=emails/)

  const attention = page.getByRole('region', { name: 'Needs attention' })
  await expect(attention.locator('tbody tr')).toHaveCount(4)
  await expect(attention.getByText('34 days overdue')).toBeVisible()
  await expect(attention.getByText('Ends in 3 days')).toBeVisible()
  await expect(attention.getByText('8 working days')).toBeVisible()
})

test('Overview filters live in the URL and go to the API', async ({ page }) => {
  await mockScca(page)
  await page.goto('/scca/control-center')
  await expect(page.getByRole('heading', { name: 'Needs attention' })).toBeVisible({ timeout: 60_000 })
  const request = page.waitForRequest((req) => req.url().includes('/api/scca/control-center/overview') && req.url().includes('reason=annual_review'))
  await page.getByRole('button', { name: 'Reason for assessment' }).click()
  await page.getByRole('option', { name: 'Annual review' }).click()
  await request
  await expect(page).toHaveURL(/reason=annual_review/)
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(page).not.toHaveURL(/reason=/)
})

test('quick actions: remind an approver, extend an exception', async ({ page }) => {
  const { calls } = await mockScca(page)
  await page.route(/\/api\/scca\/window-exceptions/, (route) => route.fulfill({
    json: {
      items: CONTROL_OVERVIEW.exceptions.expiring_items,
      reasons: [{ code: 'system_change', label: 'System change', kind: 'change', availability: 'all_year' }],
    },
  }))
  await page.goto('/scca/control-center')
  await expect(page.getByRole('heading', { name: 'Needs attention' })).toBeVisible({ timeout: 60_000 })

  await page.getByRole('button', { name: 'Send a reminder for SCCA-2026-0001' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Send reminder' }).click()
  await expect(page.getByText('Reminder sent', { exact: true })).toBeVisible()
  expect(calls.some((call) => call.url === '/api/scca/assessments/1/nudge')).toBe(true)

  // An SCCA the BCM user assesses can't be reassigned by them.
  await expect(page.getByRole('button', { name: 'Reassign the step of SCCA-2026-0003' })).toBeDisabled()

  await page.getByRole('button', { name: 'Extend the exception for TRS' }).click()
  await expect(page.getByRole('dialog', { name: 'Change the exception for Treasury' })).toBeVisible()
})

test('each tab follows its permission, and a user without the page is refused', async ({ page }) => {
  await mockScca(page)
  await signIn(page, { permissions: ALL_PERMISSIONS.filter((code) => !['scca.approval.manage', 'scca.window.exception'].includes(code)) })
  await page.goto('/scca/control-center?tab=exceptions')
  await expect(page.getByRole('heading', { name: 'Needs attention' })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('tab', { name: 'BCM board' })).toHaveCount(0)
  await expect(page.getByRole('tab', { name: 'Window exceptions' })).toHaveCount(0)
})

test('a user without the Control Center permission is sent to Forbidden', async ({ page }) => {
  await mockScca(page)
  await signIn(page, { permissions: ALL_PERMISSIONS.filter((code) => code !== 'scca.control_center.view') })
  await page.goto('/scca/control-center')
  await expect(page).toHaveURL(/\/forbidden\?from=/, { timeout: 60_000 })
})

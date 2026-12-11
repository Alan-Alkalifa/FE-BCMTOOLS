import { expect, test } from '@playwright/test'
import { ALL_PERMISSIONS } from '../fixtures/auth'
import { mockRa } from '../fixtures/ra'

/** RA HO and RA Branch > BCM Control Center, as SCCA's: the Overview's key figures, panels and
 *  Needs attention, its filters in the URL, its quick actions, and who sees which tab. */

test.setTimeout(90_000)

const MODULES = [
  { kind: 'head_office', base: '/ra', title: 'RA HO', ref: 'RA-2025-0001', code: 'HO-0001', perm: 'ra' },
  { kind: 'branch', base: '/ra-branch', title: 'RA Branch', ref: 'RAB-2025-0001', code: 'BR-0001', perm: 'ra_branch' },
] as const

for (const module of MODULES) {
  test(`${module.title}: the menu opens the BCM Control Center with the key figures and every panel`, async ({ page }) => {
    await mockRa(page)
    await page.goto(`${module.base}/monitoring`)
    // The module's own menu item (SCCA has one too).
    await page.locator(`a[href="${module.base}/control-center"]`).filter({ visible: true }).first().click()
    await expect(page).toHaveURL(new RegExp(`${module.base}/control-center$`))
    await expect(page.getByRole('heading', { name: 'Needs attention' })).toBeVisible({ timeout: 60_000 })

    const figures = page.getByRole('region', { name: 'Key figures' })
    await expect(figures.getByRole('link', { name: 'Drafts: 9' })).toHaveAttribute('href', new RegExp(`${module.base}/monitoring\\?.*state=draft`))
    await expect(figures.getByRole('link', { name: 'In approval: 5' })).toHaveAttribute('href', /tab=board/)
    await expect(figures.getByRole('link', { name: 'Escalated: 1' })).toHaveAttribute('href', /wait=escalated/)
    await expect(figures.getByRole('link', { name: 'Overdue renewals: 3' })).toHaveAttribute('href', /bucket=overdue/)
    await expect(figures.getByRole('link', { name: 'Active exceptions: 2' })).toHaveAttribute('href', /tab=exceptions/)
    await expect(figures.getByRole('link', { name: 'Annual review window: 20' })).toBeVisible()

    for (const name of ['Window campaign', 'BCM board', 'Window exceptions', 'Renewal pipeline', 'Configuration status', 'Reminder and email health']) {
      await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
    }
    await expect(page.getByRole('img', { name: /15 of 20 .* started \(75%\)/ })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Assessment windows' })).toHaveAttribute('href', /\/admin\/ra-config\?.*tab=windows/)
    await expect(page.getByText('V3 draft waiting for approval')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Monitoring > Renewals' })).toHaveAttribute('href', new RegExp(`${module.base}/monitoring\\?tab=renewals`))
    await expect(page.getByRole('main').getByRole('link', { name: 'Open email outbox' }).first()).toHaveAttribute('href', /tab=emails/)

    const attention = page.getByRole('region', { name: 'Needs attention' })
    await expect(attention.locator('tbody tr')).toHaveCount(4)
    await expect(attention.getByText('21 days overdue')).toBeVisible()
    await expect(attention.getByText('Ends in 3 days')).toBeVisible()
    // A building or branch waiting for approval longer than the reminder days.
    await expect(attention.getByText('Waiting for approval', { exact: true })).toBeVisible()
    await expect(attention.getByRole('link', { name: 'Review' })).toHaveAttribute('href', '/masterdata/masterbuilding/3')
  })

  test(`${module.title}: Overview filters live in the URL and go to the API`, async ({ page }) => {
    await mockRa(page)
    await page.goto(`${module.base}/control-center`)
    await expect(page.getByRole('heading', { name: 'Needs attention' })).toBeVisible({ timeout: 60_000 })
    const request = page.waitForRequest((req) => req.url().includes('/api/ra/control-center/overview')
      && req.url().includes(`kind=${module.kind}`) && req.url().includes('reason=annual_review'))
    await page.getByRole('button', { name: 'Reason for assessment' }).click()
    await page.getByRole('option', { name: 'Annual review' }).click()
    await request
    await expect(page).toHaveURL(/reason=annual_review/)
    await page.getByRole('button', { name: 'Clear filters' }).click()
    await expect(page).not.toHaveURL(/reason=/)
  })

  test(`${module.title}: quick actions remind a signer and extend an exception`, async ({ page }) => {
    const log = await mockRa(page)
    await page.route(/\/api\/ra\/window-exceptions/, (route) => route.fulfill({
      json: { items: [], reasons: [{ code: 'annual_review', label: 'Annual review', availability: 'windows' }] },
    }))
    await page.goto(`${module.base}/control-center`)
    await expect(page.getByRole('heading', { name: 'Needs attention' })).toBeVisible({ timeout: 60_000 })

    await page.getByRole('button', { name: `Send a reminder for ${module.ref}` }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Send reminder' }).click()
    await expect(page.getByText('Reminder sent', { exact: true }).first()).toBeVisible()
    expect(log.signoff.at(-1)?.[0]).toBe('nudge')

    // An RA the BCM user made can't be reassigned by them.
    await expect(page.getByRole('button', { name: `Reassign the step of ${module.kind === 'branch' ? 'RAB' : 'RA'}-2026-0009` })).toBeDisabled()

    await page.getByRole('button', { name: `Extend the exception for ${module.code}` }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
  })

  test(`${module.title}: each tab follows its permission, and a user without the page is refused`, async ({ page }) => {
    await mockRa(page, { permissions: ALL_PERMISSIONS.filter((code) => ![`${module.perm}.manage`, `${module.perm}.window.exception`].includes(code)) })
    await page.goto(`${module.base}/control-center?tab=exceptions`)
    await expect(page.getByRole('heading', { name: 'Needs attention' })).toBeVisible({ timeout: 60_000 })
    await expect(page.getByRole('tab', { name: 'BCM board' })).toHaveCount(0)
    await expect(page.getByRole('tab', { name: 'Window exceptions' })).toHaveCount(0)
  })

  test(`${module.title}: a user without the Control Center permission is sent to Forbidden`, async ({ page }) => {
    await mockRa(page, { permissions: ALL_PERMISSIONS.filter((code) => code !== `${module.perm}.control_center.view`) })
    await page.goto(`${module.base}/control-center`)
    await expect(page).toHaveURL(/\/forbidden\?from=/, { timeout: 60_000 })
  })
}

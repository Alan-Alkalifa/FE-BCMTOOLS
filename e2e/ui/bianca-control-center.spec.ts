import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { ALL_PERMISSIONS, signIn } from '../fixtures/auth'

/** BIA > BCM Control Center (MoM 14 Dec 2026), as SCCA's and RA's: the Overview's KPIs, panels
 *  and Needs attention, its filters in the URL, a quick action, and the tabs moved from
 *  BIA > Approval and BIA > Window exceptions. */

test.setTimeout(90_000)

const PERMISSIONS = [
  ...ALL_PERMISSIONS,
  'bianca.access',
  'bianca.monitor',
  'bianca.approval.manage',
  'bianca.config.view',
  'bianca.window.exception',
  'bianca.control_center.view',
]

const WINDOW = {
  id: 3,
  key: 'annual-2026',
  name: 'BIA Annual Review 2026',
  reasons: ['annual_review'],
  starts_on: '2026-12-01',
  ends_on: '2026-12-31',
  grace_days: 7,
  grace_ends_on: '2027-01-07',
  reminder_days: [14, 3],
  due_by: '2027-01-31',
  days_left: 17,
}

const LONGEST = {
  id: 1,
  ref_no: 'BIA-2026-0001',
  org_group: 'Enterprise Risk',
  sub_directorate: 'Enterprise Risk Management',
  directorate: 'Risk Management',
  functions: 4,
  highest_category: 'Business Critical',
  step: 'head_of',
  step_title: 'Approved by Head of Sub Directorate',
  approver: 'Hadi Head Of',
  approver_id: 7,
  waiting_since: '2026-12-01',
  working_days_waiting: 9,
  reminders_sent: 2,
  escalated_at: '2026-12-10T02:00:00Z',
  level: 'escalated',
  can_act: true,
}

export const BIANCA_CONTROL_OVERVIEW = {
  generated_at: '2026-12-14T03:00:00Z',
  today: '2026-12-14',
  kpis: {
    groups: 64,
    not_started: 9,
    drafts: 12,
    need_revision: 2,
    in_revision: 1,
    in_approval: 8,
    escalated: 3,
    final: 40,
    overdue: 5,
    overdue_no_draft: 3,
    due_30: 6,
    due_90: 14,
    active_exceptions: 4,
    expiring_exceptions: 1,
  },
  windows: {
    off: false,
    reasons: [
      { code: 'new_group', label: 'Initial assessment', open: null, next: { ...WINDOW, id: 4, name: 'New groups Q1', reasons: ['new_group'], starts_on: '2027-01-05', ends_on: '2027-01-31' } },
      { code: 'annual_review', label: 'Annual review', open: WINDOW, next: null },
    ],
    campaign: {
      reason: 'annual_review',
      label: 'Annual review',
      window: WINDOW,
      phase: 'open',
      days_left: 17,
      cut_off: '2027-01-31',
      in_scope: 30,
      not_started: 9,
      draft: 8,
      in_approval: 5,
      final: 8,
      started_percent: 70,
      notices: [
        { kind: 'open', days_before: 0, planned_on: '2026-12-01', state: 'sent', emails: 30, first_sent_at: '2026-12-01T01:00:00Z' },
        { kind: 'reminder', days_before: 14, planned_on: '2026-12-17', state: 'scheduled', emails: 0, first_sent_at: null },
        { kind: 'reminder', days_before: 3, planned_on: '2026-12-28', state: 'scheduled', emails: 0, first_sent_at: null },
      ],
      open_drafts: 8,
    },
  },
  board: {
    total: 8,
    escalated: 3,
    steps: [
      { step: 'group_head', step_title: 'Acknowledged by Group Head / IMT', waiting: 3, oldest_working_days: 4, escalated: 0 },
      { step: 'head_of', step_title: 'Approved by Head of Sub Directorate', waiting: 4, oldest_working_days: 9, escalated: 3 },
      { step: 'bcm_head', step_title: 'Approved by BCM Head', waiting: 1, oldest_working_days: 1, escalated: 0 },
    ],
    longest: [
      LONGEST,
      { ...LONGEST, id: 2, ref_no: 'BIA-2026-0002', org_group: 'Treasury Ops', working_days_waiting: 8, can_act: false },
    ],
  },
  exceptions: {
    active: 4,
    expiring: 1,
    unused: 2,
    granted_this_month: 3,
    expiring_items: [{
      id: 11,
      reason: 'annual_review',
      reason_label: 'Annual review',
      directorate: 'Finance',
      sub_directorate: 'Treasury',
      org_group: 'Treasury Ops',
      ends_on: '2026-12-17',
      note: 'Late annual review',
      granted_by: 'Rina Admin',
      granted_at: '2026-12-03T03:00:00Z',
      updated_by: null,
      updated_at: null,
      revoked_by: null,
      revoked_at: null,
      active: true,
      state: 'expiring',
      days_left: 3,
      bias: [],
    }],
  },
  renewals: {
    buckets: [
      { bucket: 'overdue', label: 'Overdue', total: 5, with_draft: 2, no_draft: 3 },
      { bucket: 'due_30', label: 'Due in 30 days', total: 6, with_draft: 4, no_draft: 2 },
      { bucket: 'due_60', label: 'Due in 31-60 days', total: 3, with_draft: 0, no_draft: 3 },
      { bucket: 'due_90', label: 'Due in 61-90 days', total: 5, with_draft: 1, no_draft: 4 },
    ],
  },
  config: {
    active: { code: 'V2.1', name: 'BIA 2026', published_at: '2026-11-20T03:00:00Z', published_by: 'Bayu BCM Head', requested_by: 'Rina Admin' },
    waiting: [{ id: 9, code: 'V2.2', name: 'BIA 2027', requested_by: 'Rina Admin', requested_at: '2026-12-04T03:00:00Z', working_days_waiting: 6 }],
    drafts_on_older_versions: 2,
  },
  health: {
    state: 'running',
    reminders_enabled: true,
    last_run: { started_at: '2026-12-14T02:30:00Z', finished_at: '2026-12-14T02:30:02Z', skipped: null, error: null, result: { reminders: 2, escalations: 1 } },
    last_completed_at: '2026-12-14T02:30:00Z',
    sending_hours: { start: 8, end: 17 },
    emails: { days: 7, sent: 42, retrying: 0, failed: 1 },
    outbox_link: true,
  },
  attention: {
    total: 5,
    items: [
      { kind: 'escalated', rank: 1, title: 'BIA-2026-0001  ·  Enterprise Risk', detail: 'Approved by Head of Sub Directorate  ·  Hadi Head Of', age_days: 9, age_unit: 'working_days', assessment_id: 1, can_act: true },
      { kind: 'exception_ending', rank: 2, title: 'Treasury Ops  ·  Annual review exception', detail: 'Ends 2026-12-17, no BIA started', age_days: 3, age_unit: 'days_left', exception_id: 11, ends_on: '2026-12-17' },
      { kind: 'overdue_renewal', rank: 4, title: 'Payments  ·  Operations', detail: 'Overdue renewal, no draft, no exception', age_days: 34, age_unit: 'days_overdue', assessment_id: 20, org_group: 'Payments', directorate: 'Operations', sub_directorate: 'Operations' },
      { kind: 'config_waiting', rank: 5, title: 'Configuration V2.2', detail: 'Waiting for four-eyes approval, requested by Rina Admin', age_days: 6, age_unit: 'working_days', version_id: 9 },
      { kind: 'emails_failed', rank: 6, title: 'BIA emails', detail: '1 failed in the last 7 days', age_days: null, age_unit: null },
    ],
  },
}

async function mockBianca(page: Page) {
  const calls: { method: string, url: string }[] = []
  await signIn(page, { permissions: PERMISSIONS })
  await page.route('**/api/tasks/summary', (route) => route.fulfill({ json: { modules: [] } }))
  await page.route('**/api/bianca/**', (route) => {
    const url = new URL(route.request().url())
    calls.push({ method: route.request().method(), url: url.pathname + url.search })
    if (url.pathname === '/api/bianca/control-center/overview') return route.fulfill({ json: BIANCA_CONTROL_OVERVIEW })
    if (url.pathname === '/api/bianca/monitoring/org-values') {
      return route.fulfill({ json: { directorates: ['Finance', 'Operations', 'Risk Management'], sub_directorates: ['Treasury'], groups: ['Treasury Ops'] } })
    }
    if (url.pathname === '/api/bianca/assessments/1/nudge') return route.fulfill({ json: { id: 1, email_sent: true } })
    if (url.pathname === '/api/bianca/approvals/board') {
      return route.fulfill({ json: { items: BIANCA_CONTROL_OVERVIEW.board.longest, total: 2, page: 1, pages: 1, per_page: 25, steps: [] } })
    }
    if (url.pathname === '/api/bianca/window-exceptions') {
      return route.fulfill({ json: { items: BIANCA_CONTROL_OVERVIEW.exceptions.expiring_items, reasons: [{ code: 'annual_review', label: 'Annual review', kind: 'annual', availability: 'windows' }] } })
    }
    return route.fulfill({ json: {} })
  })
  return { calls }
}

test('the Overview shows the KPIs, every panel and Needs attention', async ({ page }) => {
  await mockBianca(page)
  await page.goto('/bianca/control-center')
  await expect(page.getByRole('heading', { name: 'Needs attention' })).toBeVisible({ timeout: 60_000 })

  const figures = page.getByRole('region', { name: 'Key figures' })
  await expect(figures.getByRole('link', { name: 'Drafts: 12' })).toHaveAttribute('href', /state=draft/)
  await expect(figures.getByRole('link', { name: 'In approval: 8' })).toHaveAttribute('href', /tab=board/)
  await expect(figures.getByRole('link', { name: 'Escalated: 3' })).toHaveAttribute('href', /level=escalated/)
  await expect(figures.getByRole('link', { name: 'Overdue renewals: 5' })).toHaveAttribute('href', /bianca\/monitoring.*bucket=overdue/)
  await expect(figures.getByRole('link', { name: 'Active exceptions: 4' })).toHaveAttribute('href', /tab=exceptions/)

  for (const name of ['Window campaign', 'BCM board', 'Window exceptions', 'Renewal pipeline', 'Configuration status', 'Reminder and email health']) {
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
  }
  await expect(page.getByRole('img', { name: /21 of 30 Groups started \(70%\)/ })).toBeVisible()
  await expect(page.getByText('V2.2 draft waiting for approval')).toBeVisible()
  await expect(page.getByText('Initial assessment  ·')).toBeVisible()

  const attention = page.getByRole('region', { name: 'Needs attention' })
  await expect(attention.locator('tbody tr')).toHaveCount(5)
  await expect(attention.getByText('34 days overdue')).toBeVisible()
  await expect(attention.getByText('Ends in 3 days')).toBeVisible()
  if (process.env.SHOT) {
    await page.setViewportSize({ width: 1440, height: 2300 })
    await page.screenshot({ path: 'test-results/bianca-control-center.png' })
  }
})

test('filters live in the URL and a reminder goes out from the board panel', async ({ page }) => {
  const { calls } = await mockBianca(page)
  await page.goto('/bianca/control-center')
  await expect(page.getByRole('heading', { name: 'Needs attention' })).toBeVisible({ timeout: 60_000 })

  const request = page.waitForRequest((req) => req.url().includes('/api/bianca/control-center/overview') && req.url().includes('reason=annual_review'))
  await page.getByRole('button', { name: 'Reason for assessment' }).click()
  await page.getByRole('option', { name: 'Annual review' }).click()
  await request
  await expect(page).toHaveURL(/reason=annual_review/)

  await page.getByRole('button', { name: 'Send a reminder for BIA-2026-0001' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Send reminder' }).click()
  await expect(page.getByText('Reminder sent', { exact: true })).toBeVisible()
  expect(calls.some((call) => call.method === 'POST' && call.url === '/api/bianca/assessments/1/nudge')).toBe(true)
  // The user can't act on their own BIA.
  await expect(page.getByRole('button', { name: 'Reassign the step of BIA-2026-0002' })).toBeDisabled()
})

test('the old Window exceptions page opens its tab', async ({ page }) => {
  await mockBianca(page)
  await page.goto('/bianca/window-exceptions')
  await expect(page).toHaveURL(/\/bianca\/control-center\?tab=exceptions/)
  const panel = page.getByRole('tabpanel', { name: 'Window exceptions' })
  await expect(panel.getByText('Treasury Ops')).toBeVisible({ timeout: 60_000 })
  await expect(panel.getByRole('button', { name: 'Grant exception' })).toBeEnabled()
})

test('clicking BIA Approval never gets redirected to Control Center by a stale ?tab=board session tab', async ({ page }) => {
  await mockBianca(page)
  await page.route('**/api/bianca/approvals/inbox*', (route) => route.fulfill({ json: { items: [], total: 0, page: 1, per_page: 20 } }))
  await page.route('**/api/bianca/approvals/upcoming*', (route) => route.fulfill({ json: { items: [], total: 0, page: 1, per_page: 10 } }))
  await page.addInitScript(() => {
    window.sessionStorage.setItem('bcm.tabs.1', JSON.stringify({
      list: [
        { id: 'home', key: '/', url: '/', title: 'Home', pinned: true, dirty: false, lastSeen: 1, hiddenAt: 1, generation: 0 },
        { id: 'appr', key: '/bianca/approval', url: '/bianca/approval?tab=board', title: 'BIA approval', pinned: false, dirty: false, lastSeen: 2, hiddenAt: 2, generation: 0 },
      ],
      active: 'home',
    }))
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Modules' })).toBeVisible({ timeout: 60_000 })
  await page.waitForTimeout(300)
  await page.getByRole('tab', { name: 'BIA approval' }).click()
  await expect(page).toHaveURL(/\/bianca\/approval$/, { timeout: 15_000 })
  await expect(page.getByRole('heading', { name: 'BIA approval' })).toBeVisible({ timeout: 60_000 })
})

test('Shared BIA row in BCM board offers the same actions as normal BIAs', async ({ page }) => {
  await mockBianca(page)
  await page.route('**/api/users*', (route) => route.fulfill({ json: { items: [], total: 0 } }))
  await page.route('**/api/notifications*', (route) => route.fulfill({ json: { items: [], unread: 0 } }))
  const sharedNudgeCalls: string[] = []
  await page.route('**/api/bianca/approvals/board*', (route) => route.fulfill({
    json: {
      items: [
        {
          kind: 'shared',
          id: 7,
          shared_link_id: 7,
          ref_no: 'BIA-2026-0099',
          org_group: 'Legacy Ops',
          sub_directorate: 'Payments',
          directorate: 'Operations',
          target_id: 12,
          target_ref_no: 'BIA-2026-0100',
          target_org_group: 'Unified Ops',
          functions: 3,
          highest_category: 'Critical',
          step: 'group_head',
          step_title: 'Shared BIA · [Origin] Head of Group',
          approver: 'Rina Head',
          approver_id: 5,
          waiting_since: '2026-12-10',
          working_days_waiting: 2,
          reminders_sent: 0,
          escalated_at: null,
          level: 'ok',
          can_act: true,
        },
      ],
      total: 1,
      page: 1,
      pages: 1,
      per_page: 25,
      steps: [],
    },
  }))
  await page.route('**/api/bianca/approvals/shared/7/nudge', (route) => {
    sharedNudgeCalls.push(route.request().method())
    return route.fulfill({ json: { id: 7, status: 'pending_approval', email_sent: true } })
  })

  await page.goto('/bianca/control-center?tab=board')
  const boardPanel = page.getByRole('tabpanel', { name: 'BCM board' })
  await expect(boardPanel.getByText('Legacy Ops')).toBeVisible({ timeout: 60_000 })

  await boardPanel.getByRole('button', { name: 'Act on BIA-2026-0099' }).click()
  await expect(page.getByRole('menuitem', { name: 'Open' })).toBeVisible()
  await expect(page.getByRole('menuitem', { name: 'Send a reminder now' })).toBeVisible()
  await expect(page.getByRole('menuitem', { name: 'Assign / Reassign approver' })).toBeVisible()
  await expect(page.getByRole('menuitem', { name: 'Approve on behalf' })).toBeVisible()

  await page.getByRole('menuitem', { name: 'Send a reminder now' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Send reminder' }).click()
  await expect(page.getByText('Reminder sent', { exact: true })).toBeVisible()
  expect(sharedNudgeCalls).toEqual(['POST'])
})

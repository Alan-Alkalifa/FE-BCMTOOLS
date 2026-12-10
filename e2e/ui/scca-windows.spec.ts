import { expect, test, type Page } from '@playwright/test'
import { signIn } from '../fixtures/auth'
import { LIST, assessment, mockScca, windowsCurrent } from '../fixtures/scca'
import { sccaConfig } from '../fixtures/scca-config'

/** SCCA assessment windows: the configuration tab, the New assessment notice, a closed draft,
 *  and SCCA > Window exceptions. */
test.setTimeout(90_000)

type Call = { method: string, path: string, body: unknown }

function body(route: { request: () => { postDataJSON: () => unknown } }) {
  try {
    return route.request().postDataJSON()
  } catch {
    return null
  }
}

const WINDOW = {
  id: 4,
  key: 'a'.repeat(32),
  name: 'Annual review 2027 Q1',
  reasons: ['annual_review'],
  starts_on: '2027-01-04',
  ends_on: '2027-03-31',
  grace_days: 5,
  grace_ends_on: '2027-04-05',
  reminder_days: [30, 14, 3],
  due_by: '2027-03-31',
}

async function mockDraftVersion(page: Page) {
  await signIn(page)
  const calls: Call[] = []
  const draft = {
    ...sccaConfig({ code: 'V4.3', status: 'draft', name: 'SCCA Tools V4.3' }),
    based_on: 'V4.2',
    created_by: 'Rina',
    created_at: '2026-12-01T02:00:00Z',
    requested_by: null,
    requested_by_id: null,
    requested_at: null,
    published_by: null,
    published_at: null,
    used_by: 0,
    problems: [],
    windows: [] as unknown[],
    can: { edit: true, request_publish: true, withdraw_request: false, publish: false, discard: true },
  }
  draft.lists = {
    ...draft.lists,
    assessment_reason: draft.lists.assessment_reason.map((item: { code: string, attrs: Record<string, unknown> }) =>
      item.code === 'annual_review' ? { ...item, attrs: { ...item.attrs, availability: 'windows' } } : item),
  }
  await page.route('**/api/scca/config**', (route) => route.fulfill({ json: sccaConfig() }))
  await page.route(/\/api\/admin\/scca-config/, async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    calls.push({ method: request.method(), path, body: body(route) })
    if (path.endsWith('/versions')) return route.fulfill({ json: { items: [draft], can_start_draft: false } })
    if (path.endsWith('/windows') && request.method() === 'PUT') {
      const sent = (body(route) as { windows: Record<string, unknown>[] }).windows
      draft.windows = sent.map((row) => ({ ...row, key: row.key ?? 'b'.repeat(32), due_by: row.due_by ?? row.ends_on }))
      return route.fulfill({ json: draft })
    }
    if (path.endsWith('/versions/V4.3')) return route.fulfill({ json: draft })
    return route.fulfill({ status: 404, json: { error: 'not_found' } })
  })
  return calls
}

test('the Assessment windows tab adds a window to the draft version', async ({ page }) => {
  const calls = await mockDraftVersion(page)
  await page.goto('/admin/scca-config?tab=windows')
  await expect(page.getByText('No assessment windows.', { exact: false })).toBeVisible({ timeout: 60_000 })
  await page.getByRole('button', { name: 'Add window' }).click()
  // A new window is a quarter: pick the year and the quarter; the name follows.
  await expect(page.getByLabel('Period of window 1')).toHaveText(/Quarter of a year/)
  await page.getByLabel('Year of window 1').click()
  await page.getByRole('option', { name: '2027' }).click()
  await page.getByLabel('Quarter of window 1').click()
  await page.getByRole('option', { name: /Q2/ }).click()
  await expect(page.getByLabel('Name')).toHaveValue('Annual review 2027 Q2')
  await expect(page.getByText('Annual review can be started from 1 Apr 2027 to 30 Jun 2027.', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'Save windows' }).click()
  await expect(page.getByText('Assessment windows saved', { exact: true })).toBeVisible()
  const put = calls.find((call) => call.method === 'PUT')!
  expect(put.path).toBe('/api/admin/scca-config/versions/V4.3/windows')
  expect((put.body as { windows: { name: string, reasons: string[], reminder_days: number[] }[] }).windows[0]).toMatchObject({
    name: 'Annual review 2027 Q2',
    reasons: ['annual_review'],
    starts_on: '2027-04-01',
    ends_on: '2027-06-30',
    reminder_days: [30, 14, 3],
  })
})

test('a window can use custom dates instead of a quarter', async ({ page }) => {
  await mockDraftVersion(page)
  await page.goto('/admin/scca-config?tab=windows')
  await expect(page.getByText('No assessment windows.', { exact: false })).toBeVisible({ timeout: 60_000 })
  await page.getByRole('button', { name: 'Add window' }).click()
  const opens = page.getByRole('button', { name: /Opens on|^\d+ [A-Z][a-z]{2} \d{4}$/ }).first()
  await expect(opens).toBeDisabled()
  await page.getByLabel('Period of window 1').click()
  await page.getByRole('option', { name: 'Custom dates' }).click()
  await expect(page.getByLabel('Year of window 1')).toHaveCount(0)
  await expect(opens).toBeEnabled()
})

test('a window is a quarter that can repeat every year, or custom dates', async ({ page }) => {
  const calls = await mockDraftVersion(page)
  await page.goto('/admin/scca-config?tab=windows')
  await expect(page.getByText('No assessment windows.', { exact: false })).toBeVisible({ timeout: 60_000 })
  await page.getByRole('button', { name: 'Add window' }).click()

  // A quarter: pick Q3 of next year, then repeat it every year.
  const year = new Date().getFullYear() + 1
  await page.getByLabel('Year of window 1').click()
  await page.getByRole('option', { name: String(year), exact: true }).click()
  await page.getByLabel('Quarter of window 1').click()
  await page.getByRole('option', { name: /^Q3/ }).click()
  await expect(page.getByLabel('Name')).toHaveValue(`Annual review ${year} Q3`)
  await page.getByLabel('Repeat window 1 every year').click()
  await expect(page.getByLabel('Name')).toHaveValue('Annual review Q3')
  await expect(page.getByText(`can be started in Q3 (Jul – Sep) every year, from ${year} on.`, { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'Save windows' }).click()
  await expect(page.getByText('Assessment windows saved', { exact: true })).toBeVisible()
  const put = calls.filter((call) => call.method === 'PUT').at(-1)!
  expect((put.body as { windows: Record<string, unknown>[] }).windows[0]).toMatchObject({
    name: 'Annual review Q3',
    starts_on: `${year}-07-01`,
    ends_on: `${year}-09-30`,
    repeat_yearly: true,
  })

  // Custom dates: the date pickers open up.
  await page.getByLabel('Period of window 1').click()
  await page.getByRole('option', { name: 'Custom dates' }).click()
  await expect(page.getByRole('button', { name: 'First opens on' })).toBeEnabled()
  await expect(page.getByRole('button', { name: 'First opens on' })).toContainText('1 Jul')
})

test('the reason list shows each reason\'s availability', async ({ page }) => {
  await mockDraftVersion(page)
  await page.goto('/admin/scca-config?tab=lists&list=assessment_reason')
  await expect(page.getByLabel('Availability 2')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByLabel('Availability 1')).toHaveText(/All year/)
  await expect(page.getByLabel('Availability 2')).toHaveText(/Windows only/)
})

test('a new SCCA shows when a Windows-only reason can be started', async ({ page }) => {
  await mockScca(page)
  await page.route('**/api/scca/windows/current', (route) => route.fulfill({
    json: windowsCurrent({
      new_application: { availability: 'windows', open: false, next_window: { ...WINDOW, name: 'New apps Q1', reasons: ['new_application'] } },
    }),
  }))
  await page.goto('/scca/manage/new')
  await expect(page.getByRole('button', { name: 'Create assessment' })).toBeVisible({ timeout: 60_000 })
  await page.getByLabel('Reason for assessment').click()
  await expect(page.getByRole('option', { name: /New application/ })).toContainText('next window opens 4 Jan 2027')
  await page.getByRole('option', { name: /New application/ }).click()
  await expect(page.getByText('New application can only be started in an assessment window.')).toBeVisible()
  await expect(page.getByText('The next window opens on 4 Jan 2027', { exact: false })).toBeVisible()
  // The planned go-live date is gone (PRD 8 Dec 2026).
  await expect(page.getByText('Planned go-live date')).toHaveCount(0)
})

test('a draft whose window closed is read-only and says why', async ({ page }) => {
  const closed = assessment({
    assessment_reason: 'annual_review',
    permissions: { can_view: true, can_edit: false, can_set_contributor: false, can_submit: false, can_decide: false, comment_tabs: [] },
    window: { edit_until: '2026-11-30', phase: 'closed', window: WINDOW, exception: null },
  })
  await mockScca(page, closed)
  await page.goto('/scca/manage/1')
  await expect(page.getByText('Read only: its assessment window closed (last day 30 Nov 2026)')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByText('BCM Admin grants a window exception', { exact: false })).toBeVisible()
})

test('a draft in its grace days says when to submit by', async ({ page }) => {
  await mockScca(page, assessment({
    window: { edit_until: '2027-04-05', phase: 'grace', window: WINDOW, exception: null },
  }))
  await page.goto('/scca/manage/1')
  await expect(page.getByText('Grace days: submit by 5 Apr 2027.')).toBeVisible({ timeout: 60_000 })
})

test('BCM Admin grants, lists and revokes window exceptions', async ({ page }) => {
  await mockScca(page)
  const calls: Call[] = []
  const rows = [{
    id: 1,
    reason: 'annual_review',
    application_id: 3,
    application_code: 'CBS',
    application_name: 'Core Banking',
    ends_on: '2027-01-31',
    note: 'Audit finding: review now',
    granted_by: 'Rina',
    granted_at: '2026-12-01T03:00:00Z',
    updated_by: null,
    updated_at: null,
    revoked_by: null,
    revoked_at: null,
    active: true,
  }]
  await page.route(/\/api\/scca\/window-exceptions/, async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    calls.push({ method: request.method(), path, body: body(route) })
    if (request.method() === 'GET') {
      return route.fulfill({
        json: {
          items: rows,
          reasons: [
            { code: 'new_application', label: 'New application', kind: 'new', availability: 'windows' },
            { code: 'annual_review', label: 'Annual review', kind: 'annual', availability: 'windows' },
            { code: 'system_change', label: 'System change', kind: 'change', availability: 'all_year' },
          ],
        },
      })
    }
    if (request.method() === 'POST') {
      const sent = body(route) as Record<string, string>
      const row = { ...rows[0]!, ...sent, id: 2, application_id: null, granted_by: 'Test User' }
      rows.push(row)
      return route.fulfill({ status: 201, json: row })
    }
    if (request.method() === 'DELETE') {
      rows[0] = { ...rows[0]!, revoked_by: 'Test User', revoked_at: '2026-12-03T03:00:00Z', active: false }
      return route.fulfill({ json: rows[0] })
    }
    return route.fulfill({ status: 404, json: { error: 'not_found' } })
  })
  // The old menu's address opens the BCM Control Center's Window exceptions tab.
  await page.goto('/scca/window-exceptions')
  await expect(page.getByRole('cell', { name: 'Core Banking CBS' })).toBeVisible({ timeout: 60_000 })
  await expect(page).toHaveURL(/\/scca\/control-center\?tab=exceptions/)
  await expect(page.getByText('Audit finding: review now')).toBeVisible()

  await page.getByRole('button', { name: 'Grant exception' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByText('Not in the application list yet').click()
  await dialog.getByLabel('Application code').fill('payx')
  await dialog.getByLabel('Application name').fill('Payments X')
  await dialog.getByRole('button', { name: /Open until|Pick a date/ }).last().click()
  // The last day this month that can be picked (today or later).
  await page.locator('[role="gridcell"]:not([data-disabled]):not([data-outside-view])').last().click()
  await dialog.getByLabel('Note').fill('Go-live moved up')
  await dialog.getByRole('button', { name: 'Grant exception' }).click()
  await expect(page.getByText('Exception granted', { exact: true })).toBeVisible()
  const post = calls.find((call) => call.method === 'POST')!
  expect(post.body).toMatchObject({ reason: 'new_application', application_id: null, application_code: 'PAYX', application_name: 'Payments X', note: 'Go-live moved up' })

  await page.getByRole('button', { name: 'Actions for Core Banking' }).click()
  await page.getByRole('menuitem', { name: 'Revoke' }).click()
  const revoke = page.getByRole('dialog')
  await revoke.getByRole('button', { name: 'Revoke exception' }).click()
  await expect(revoke.getByText('Say why it ends now.')).toBeVisible()
  await revoke.getByLabel('Why it ends now').fill('Project cancelled')
  await revoke.getByRole('button', { name: 'Revoke exception' }).click()
  await expect(page.getByText('Exception revoked', { exact: true })).toBeVisible()
  const deleted = calls.find((call) => call.method === 'DELETE' && call.path === '/api/scca/window-exceptions/1')!
  expect(deleted.body).toEqual({ note: 'Project cancelled' })
})

test('Manage says which windows are closed and marks the drafts they locked', async ({ page }) => {
  await mockScca(page)
  await page.route('**/api/scca/windows/current', (route) => route.fulfill({
    json: windowsCurrent({
      annual_review: { availability: 'windows', open: false, next_window: WINDOW },
      new_application: { availability: 'windows', open: true, window: { ...WINDOW, name: 'New apps Q4', reasons: ['new_application'], starts_on: '2026-11-01', ends_on: '2026-12-31', due_by: null } },
    }),
  }))
  const draft = LIST.items.find((item) => item.status === 'draft')!
  await page.route(/\/api\/scca\/assessments\?/, (route) => route.fulfill({
    json: { ...LIST, items: [{ ...draft, window_phase: 'closed', edit_until: '2026-11-30' }], total: 1 },
  }))
  await page.goto('/scca/manage')
  const banner = page.getByRole('status').filter({ hasText: 'The Annual review window is closed' })
  await expect(banner).toBeVisible({ timeout: 60_000 })
  await expect(banner).toContainText('The next window, Annual review 2027 Q1, opens on 4 Jan 2027')
  await expect(banner).toContainText('New application: open until 31 Dec 2026.')
  await expect(banner).toContainText('System change can be started at any time.')
  await expect(page.getByText('Window closed', { exact: true })).toBeVisible()
})

test('every reason open all year: no window banner', async ({ page }) => {
  await mockScca(page)
  await page.goto('/scca/manage')
  await expect(page.getByRole('heading', { name: 'Manage SCCAs' })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('cell', { name: 'HR Portal', exact: true })).toBeVisible()
  await expect(page.getByText('Assessment windows are', { exact: false })).toHaveCount(0)
})

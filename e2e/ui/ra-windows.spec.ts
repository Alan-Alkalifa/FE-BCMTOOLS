import { expect, test, type Page, type Route } from '@playwright/test'
import { signIn } from '../fixtures/auth'
import {
  BRANCH_ASSESSMENT_ID, BRANCH_FORMULA, DIVISIONS, FORMULA, RA_VERSION_WINDOWS,
  mockRa, raWindowsCurrent, withTexts,
} from '../fixtures/ra'

/** RA and RA Branch assessment windows, as SCCA's: the configuration tab (drafted and
 *  published), the divisions in a version, the live tabs, New assessment, Manage, a draft past
 *  its window, Monitoring > Renewals and the Window exceptions pages. */
test.setTimeout(90_000)

const NOW = new Date('2026-12-03T03:00:00Z')
test.beforeEach(({ page }) => page.clock.setFixedTime(NOW))

type Call = { method: string, path: string, query: string, body: unknown }

function body(route: Route) {
  try {
    return route.request().postDataJSON() as unknown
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
  repeat_yearly: false,
}

const NO_ACTIONS = { edit: false, request_publish: false, withdraw_request: false, publish: false, discard: false }

function version(kind: 'head_office' | 'branch', code: string, status: 'draft' | 'active') {
  const formula = withTexts(kind === 'branch' ? BRANCH_FORMULA : FORMULA)
  return {
    ...formula,
    ...structuredClone(RA_VERSION_WINDOWS),
    availability: { new_building: 'all_year', annual_review: 'windows', structural_change: 'all_year' },
    code,
    kind,
    status,
    name: code,
    notes: null,
    based_on: null,
    created_by: 'Rina',
    created_at: '2026-12-01T02:00:00Z',
    requested_by: null,
    requested_by_id: null,
    requested_at: null,
    published_by: null,
    published_at: null,
    used_by: 0,
    stored_texts: { type_description: null, hazard_intro: null, signoff_statement_en: null, risk_summary_note_en: null },
    default_texts: {},
    default_steps: formula.signoff_steps,
    problems: [],
    can: status === 'draft' ? { edit: true, request_publish: true, withdraw_request: false, publish: false, discard: true } : NO_ACTIONS,
  }
}

const SETTINGS = {
  reminders_enabled: true, reminder_after_days: 3, reminder_every_days: 2, escalate_after_days: 7,
  extra_escalation_emails: [], renewal_notice_days: [90, 30, 7], overdue_repeat_days: 30,
  window_start_hour: 8, window_end_hour: 17, incident_reminder_hours: 4, incident_escalate_hours: 12,
  updated_at: null, updated_by: null,
}

/** RA configuration: both modules have 2025-r4 active; RA HO has the draft 2025-r5, RA Branch
 *  none (one can be started). */
async function mockConfig(page: Page) {
  await signIn(page)
  const calls: Call[] = []
  const active = version('head_office', FORMULA.code, 'active')
  const draft = version('head_office', '2025-r5', 'draft')
  const branch = version('branch', BRANCH_FORMULA.code, 'active')
  await page.route(/\/api\/ra\/diagrams\//, (route) => route.fulfill({ status: 204 }))
  await page.route(/\/api\/admin\/ra-config/, async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname
    calls.push({ method: request.method(), path, query: url.search, body: body(route) })
    const kind = url.searchParams.get('kind')
    if (path.endsWith('/versions')) {
      return route.fulfill({ json: { items: [draft, active, branch], can_start_draft: { head_office: false, branch: true } } })
    }
    if (path.endsWith('/windows') && request.method() === 'PUT') {
      const sent = body(route) as { windows: Record<string, unknown>[], availability: Record<string, string> }
      Object.assign(draft, { availability: sent.availability, windows: sent.windows.map((row) => ({ ...row, key: row.key ?? 'b'.repeat(32) })) })
      return route.fulfill({ json: draft })
    }
    if (path.endsWith('/divisions')) return route.fulfill({ json: { items: DIVISIONS.map((row) => ({ ...row, used_by: 0 })) } })
    if (path.endsWith('/diagrams')) {
      return route.fulfill({
        json: {
          items: ['recovery_team', 'call_tree'].map((diagram) => ({
            diagram, kind, label: diagram === 'call_tree' ? 'Location call tree' : 'Recovery team structure', custom: false,
            filename: null, content_type: 'image/png', width: 1, height: 1, size: 70, version: 'wb', updated_at: null, updated_by: null,
          })),
        },
      })
    }
    if (path.endsWith('/settings')) return route.fulfill({ json: request.method() === 'PUT' ? { ...SETTINGS, ...(body(route) as object) } : SETTINGS })
    if (path.endsWith('/access-rules')) {
      return route.fulfill({ json: { items: [], options: { levels: [], directorates: [], kinds: [], reasons: [], renewal_statuses: [], risk_levels: [] } } })
    }
    if (path.endsWith('/nearby-emergency')) {
      return route.fulfill({ json: { enabled: true, radius_km: 5, per_kind: 3, daily_limit: 1000, calls_today: 4, source: 'Geoapify', key_set: true } })
    }
    if (path.endsWith(`/versions/${draft.code}`)) return route.fulfill({ json: draft })
    if (path.endsWith(`/versions/${active.code}`)) return route.fulfill({ json: active })
    if (path.endsWith(`/versions/${branch.code}`)) return route.fulfill({ json: branch })
    return route.fulfill({ status: 404, json: { error: 'not_found' } })
  })
  return calls
}

async function pick(page: Page, label: string, option: RegExp | string) {
  await page.getByRole('combobox', { name: label, exact: true }).click()
  await page.getByRole('option', { name: option }).click()
}

test('the Assessment windows tab sets availability and adds a window in the draft', async ({ page }) => {
  const calls = await mockConfig(page)
  await page.goto('/admin/ra-config?tab=windows')
  await expect(page.getByText('No assessment windows.', { exact: false })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByLabel('Availability of Annual review')).toHaveText(/Windows only/)
  await expect(page.getByLabel('Availability of New building')).toHaveText(/All year/)
  // A reason is limited to windows: no "every reason is open" line.
  await expect(page.getByText('Every reason is open all year in this version.')).toHaveCount(0)
  await page.getByLabel('Availability of New building').click()
  await page.getByRole('option', { name: 'Windows only' }).click()
  await page.getByRole('button', { name: 'Add window' }).click()
  await page.getByLabel('Year of window 1').click()
  await page.getByRole('option', { name: '2027' }).click()
  await page.getByLabel('Quarter of window 1').click()
  await page.getByRole('option', { name: /^Q2/ }).click()
  await expect(page.getByText('can be started from 1 Apr 2027 to 30 Jun 2027.', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'Save windows' }).click()
  await expect(page.getByText('Assessment windows saved', { exact: true })).toBeVisible()
  const put = calls.find((call) => call.method === 'PUT')!
  expect(put.path).toBe('/api/admin/ra-config/versions/2025-r5/windows')
  expect(put.query).toBe('?kind=head_office')
  const sent = put.body as { windows: Record<string, unknown>[], availability: Record<string, string> }
  expect(sent.availability).toMatchObject({ new_building: 'windows', annual_review: 'windows', structural_change: 'all_year' })
  expect(sent.windows[0]).toMatchObject({ starts_on: '2027-04-01', ends_on: '2027-06-30', reminder_days: [30, 14, 3], grace_days: 0 })
})

test('with no reason limited to windows the tab says so in one plain line', async ({ page }) => {
  await mockConfig(page)
  await page.goto('/admin/ra-config?tab=windows')
  await expect(page.getByLabel('Availability of Annual review')).toHaveText(/Windows only/, { timeout: 60_000 })
  await page.getByLabel('Availability of Annual review').click()
  await page.getByRole('option', { name: 'All year' }).click()
  const line = page.getByText('Every reason is open all year in this version.', { exact: true })
  await expect(line).toBeVisible()
  expect(await line.evaluate((element) => element.tagName)).toBe('P')
  await expect(page.getByText('Windows only limit a reason')).toHaveCount(0)
})

test('windows, divisions and team diagrams are read-only outside a draft, for RA HO and RA Branch', async ({ page }) => {
  await mockConfig(page)
  // RA HO's active version, while it has a draft.
  await page.goto(`/admin/ra-config?tab=windows&version=${FORMULA.code}`)
  await expect(page.getByText(`${FORMULA.code} is active, so it is read-only.`)).toBeVisible({ timeout: 60_000 })
  await expect(page.getByLabel('Availability of Annual review')).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Add window' })).toHaveCount(0)

  await page.getByRole('tab', { name: 'Divisions' }).click()
  await expect(page.getByRole('cell', { name: 'Human Resources' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add division' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Edit Human Resources' })).toHaveCount(0)

  await page.getByRole('tab', { name: 'Team diagrams' }).click()
  const tree = page.getByRole('region', { name: 'Location call tree' })
  await expect(tree.getByText('Workbook picture')).toBeVisible()
  await expect(tree.getByRole('button', { name: /image$/ })).toHaveCount(0)

  // The draft: editable.
  await pick(page, 'Version', /2025-r5/)
  await expect(tree.getByRole('button', { name: 'Upload the location call tree image' })).toBeVisible()
  await page.getByRole('tab', { name: 'Divisions' }).click()
  await expect(page.getByRole('button', { name: 'Add division' })).toBeVisible()

  // RA Branch has no draft: read-only, and one can be started.
  await pick(page, 'Module', 'RA Branch')
  await expect(page.getByText(`${BRANCH_FORMULA.code} is active, so it is read-only.`)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add division' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Start draft' })).toBeVisible()
})

test('the live tabs save at once whichever version is picked, with the version bar', async ({ page }) => {
  const calls = await mockConfig(page)
  await page.goto(`/admin/ra-config?tab=reminders&version=${FORMULA.code}`)
  const note = page.getByTestId('live-note')
  await expect(note).toContainText('These settings are live: they apply at once and are not part of a version.', { timeout: 60_000 })
  for (const code of [FORMULA.code, '2025-r5']) {
    await pick(page, 'Version', new RegExp(`^${code} `))
    const days = page.getByRole('textbox', { name: 'Notify before the renewal date' })
    await days.fill(code === FORMULA.code ? '60, 14' : '45, 7')
    await page.getByRole('button', { name: 'Save reminder rules' }).click()
    await expect.poll(() => calls.filter((call) => call.method === 'PUT' && call.path === '/api/admin/ra-config/settings').length)
      .toBe(code === FORMULA.code ? 1 : 2)
  }
  // RA Branch has no draft: the live tabs offer Start draft too.
  await pick(page, 'Module', 'RA Branch')
  for (const tab of ['Reminders and escalation', 'Access scope', 'Past disasters', 'Emergency places']) {
    await page.getByRole('tab', { name: tab }).click()
    await expect(note).toBeVisible()
    await expect(page.getByRole('combobox', { name: 'Version', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Start draft' })).toBeVisible()
  }
})

test('the Assessment period tab is gone: its old link opens Assessment windows', async ({ page }) => {
  await mockConfig(page)
  await page.goto('/admin/ra-config?tab=assessment-period')
  await expect(page.getByRole('tab', { name: 'Assessment windows' })).toHaveAttribute('aria-selected', 'true', { timeout: 60_000 })
  await expect(page.getByRole('tab', { name: 'Assessment period' })).toHaveCount(0)
})

const CLOSED_ANNUAL = {
  annual_review: { availability: 'windows', open: false, next_window: WINDOW },
}

for (const module of [{ base: '/ra', title: 'RA HO', noun: 'building' }, { base: '/ra-branch', title: 'RA Branch', noun: 'branch' }]) {
  test(`${module.title}: New assessment shows when a Windows-only reason can be started`, async ({ page }) => {
    await mockRa(page, { windows: raWindowsCurrent(CLOSED_ANNUAL) })
    await page.goto(`${module.base}/manage/new`)
    const banner = page.getByRole('status').filter({ hasText: 'Assessment windows are closed' })
    await expect(banner).toBeVisible({ timeout: 60_000 })
    await expect(banner).toContainText('The next window, Annual review 2027 Q1, opens on 4 Jan 2027')
    await expect(banner).toContainText(`BCM Admin can open one ${module.noun} with a window exception.`)
    await page.getByRole('combobox', { name: 'Reason for assessment' }).click()
    // Still selectable: a window exception may open the building.
    const option = page.getByRole('option', { name: /Annual review/ })
    await expect(option).toContainText('next window opens 4 Jan 2027')
    await option.click()
    const note = page.getByTestId('reason-window')
    await expect(note).toContainText('Annual review can only be started in an assessment window.')
    await expect(note).toContainText(`BCM Admin granted a window exception for this ${module.noun}.`)
  })

  test(`${module.title}: Manage says which window is open`, async ({ page }) => {
    await mockRa(page, {
      windows: raWindowsCurrent({
        annual_review: { availability: 'windows', open: true, window: { ...WINDOW, name: 'Annual review 2026 Q4', starts_on: '2026-10-01', ends_on: '2026-12-31', due_by: '2027-03-31' } },
      }),
    })
    await page.goto(`${module.base}/manage`)
    // Open: one plain line with the end date, not a banner.
    const line = page.getByRole('status').filter({ hasText: 'Annual review: open until 31 Dec 2026' })
    await expect(line).toBeVisible({ timeout: 60_000 })
    await expect(line).toHaveText(`Annual review: open until 31 Dec 2026 (${module.noun === 'branch' ? 'branches' : 'buildings'} due by 31 Mar 2027).`)
    expect(await line.evaluate((element) => element.tagName)).toBe('P')
    await expect(page.getByText('Assessment windows are open')).toHaveCount(0)
  })

  test(`${module.title}: an open window is one plain line on New assessment and in Renewals`, async ({ page }) => {
    const open = { ...WINDOW, name: 'Annual review 2026 Q4', starts_on: '2026-10-01', ends_on: '2026-12-31', due_by: '2027-03-31' }
    await mockRa(page, {
      windows: raWindowsCurrent({ annual_review: { availability: 'windows', open: true, window: open } }),
      renewals: { window: { code: 'annual_review', label: 'Annual review', availability: 'windows', open: true, window: open, next_window: null }, problem: null },
    })
    await page.goto(`${module.base}/manage/new`)
    await page.getByRole('combobox', { name: 'Reason for assessment' }).click({ timeout: 60_000 })
    await page.getByRole('option', { name: /Annual review/ }).click()
    const note = page.getByTestId('reason-window')
    await expect(note).toHaveText('Annual review is open in the window Annual review 2026 Q4 until 31 Dec 2026.')
    expect(await note.evaluate((element) => element.tagName)).toBe('P')
    await expect(page.getByText('Drafts started now can be changed')).toHaveCount(0)
    await page.goto(`${module.base}/monitoring?tab=renewals`)
    const bar = page.getByTestId('annual-window')
    await expect(bar).toHaveText('Annual review window Annual review 2026 Q4 is open until 31 Dec 2026.', { timeout: 60_000 })
    expect(await bar.evaluate((element) => element.tagName)).toBe('P')
  })

  test(`${module.title}: with every reason open all year the exceptions page says so in one plain line`, async ({ page }) => {
    await mockRa(page)
    await page.route(/\/api\/ra\/window-exceptions/, (route) => route.fulfill({ json: { items: [], reasons: ['new_building', 'annual_review', 'structural_change'].map((code) => ({ code, label: code, availability: 'all_year' })) } }))
    await page.goto(`${module.base}/window-exceptions`)
    const line = page.getByText(`Every reason is open all year in the active ${module.title} configuration.`, { exact: true })
    await expect(line).toBeVisible({ timeout: 60_000 })
    expect(await line.evaluate((element) => element.tagName)).toBe('P')
    await expect(page.getByText('An exception is only needed')).toHaveCount(0)
  })

  test(`${module.title}: Renewals shows the window bar and Generate is off outside it`, async ({ page }) => {
    const problem = 'Annual review can only be started in an assessment window. The next one opens on 04 Jan 2027 and closes on 31 Mar 2027.'
    await mockRa(page, {
      renewals: { window: { code: 'annual_review', label: 'Annual review', availability: 'windows', open: false, window: null, next_window: WINDOW }, problem },
    })
    await page.goto(`${module.base}/monitoring?tab=renewals`)
    const bar = page.getByTestId('annual-window')
    await expect(bar).toContainText('Annual review can only be started in an assessment window.', { timeout: 60_000 })
    await expect(bar).toContainText('The next window, Annual review 2027 Q1, opens on 4 Jan 2027')
    await expect(page.getByRole('button', { name: 'Generate annual review (0)' })).toBeDisabled()
    await page.getByRole('button', { name: /^Act on / }).nth(1).click()
    const item = page.getByRole('menuitem', { name: /Generate annual review/ })
    await expect(item).toBeDisabled()
    await expect(item).toContainText('The next one opens on 04 Jan 2027')
  })
}

const CLOSED_RECORD = {
  can_edit: false,
  can_submit: false,
  window: { edit_until: '2026-11-30', phase: 'closed', message: 'Its assessment window closed on 30 Nov 2026. A new window or a window exception opens it again.', window: WINDOW, exception: null },
}

test('a draft whose window closed is read-only and says why', async ({ page }) => {
  await mockRa(page, { record: CLOSED_RECORD })
  await page.goto('/ra/manage/1')
  const note = page.getByTestId('window-note')
  await expect(note).toContainText('Read only: its assessment window closed (last day 30 Nov 2026)', { timeout: 60_000 })
  await expect(note).toContainText('A new window or a window exception opens it again.')
  await expect(page.getByRole('combobox', { name: 'Reason for assessment' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Save assessment' })).toHaveCount(0)
})

test('a draft started in a window says its last day in one plain line', async ({ page }) => {
  await mockRa(page, { record: { window: { edit_until: '2027-03-31', phase: 'open', message: null, window: WINDOW, exception: null } } })
  await page.goto('/ra/manage/1')
  const note = page.getByTestId('window-note')
  await expect(note).toHaveText('Started in the window Annual review 2027 Q1: submit by 31 Mar 2027.', { timeout: 60_000 })
  expect(await note.evaluate((element) => element.tagName)).toBe('P')
})

test('a branch draft in its grace days says when to submit by', async ({ page }) => {
  await mockRa(page, { record: { window: { edit_until: '2027-04-05', phase: 'grace', message: null, window: WINDOW, exception: null } } })
  await page.goto(`/ra-branch/manage/${BRANCH_ASSESSMENT_ID}`)
  await expect(page.getByTestId('window-note')).toContainText('Grace days: submit by 5 Apr 2027.', { timeout: 60_000 })
})

for (const module of [{ base: '/ra', kind: 'head_office', title: 'RA HO' }, { base: '/ra-branch', kind: 'branch', title: 'RA Branch' }]) {
  test(`${module.title}: BCM Admin grants, lists and revokes window exceptions`, async ({ page }) => {
    await mockRa(page)
    const calls: Call[] = []
    const rows: Record<string, unknown>[] = [{
      id: 1, kind: module.kind, reason: 'annual_review', reason_label: 'Annual review', location_id: 1, location_code: 'HO-0001',
      location_name: 'Griya CIMB Niaga 2', ends_on: '2027-01-31', note: 'Audit finding: review now', granted_by: 'Rina',
      granted_at: '2026-12-01T03:00:00Z', updated_by: null, updated_at: null, revoked_by: null, revoked_at: null, active: true,
    }]
    await page.route(/\/api\/ra\/window-exceptions/, async (route) => {
      const request = route.request()
      const url = new URL(request.url())
      calls.push({ method: request.method(), path: url.pathname, query: url.search, body: body(route) })
      if (request.method() === 'GET') {
        return route.fulfill({
          json: {
            items: rows,
            reasons: [
              { code: 'new_building', label: 'New building', availability: 'windows' },
              { code: 'annual_review', label: 'Annual review', availability: 'windows' },
              { code: 'structural_change', label: 'Structural change', availability: 'all_year' },
            ],
          },
        })
      }
      if (request.method() === 'POST') {
        const row = { ...rows[0], ...(body(route) as object), id: 2, reason_label: 'New building', location_code: null, granted_by: 'Test User' }
        rows.push(row)
        return route.fulfill({ status: 201, json: row })
      }
      if (request.method() === 'DELETE') {
        rows[0] = { ...rows[0], revoked_by: 'Test User', revoked_at: '2026-12-03T03:00:00Z', active: false }
        return route.fulfill({ json: rows[0] })
      }
      return route.fulfill({ status: 404, json: { error: 'not_found' } })
    })
    await page.goto(`${module.base}/window-exceptions`)
    await expect(page.getByRole('heading', { name: `${module.title} window exceptions` })).toBeVisible({ timeout: 60_000 })
    await expect(page.getByText('Audit finding: review now')).toBeVisible()
    expect(calls[0]!.query).toContain(`kind=${module.kind}`)

    await page.getByRole('button', { name: 'Grant exception' }).click()
    const dialog = page.getByRole('dialog')
    // The first reason is New building: one not registered yet is named.
    await dialog.getByText('Not registered yet').click()
    await dialog.getByRole('textbox', { name: /name/ }).fill('Menara Baru')
    await dialog.getByRole('button', { name: /Open until|Pick a date/ }).last().click()
    // The last day this month that can be picked (today or later).
    await page.locator('[role="gridcell"]:not([data-disabled]):not([data-outside-view])').last().click()
    await dialog.getByRole('textbox', { name: 'Note' }).fill('Opening moved up')
    await dialog.getByRole('button', { name: 'Grant exception' }).click()
    await expect(page.getByText('Exception granted', { exact: true }).first()).toBeVisible()
    const post = calls.find((call) => call.method === 'POST')!
    expect(post.query).toBe(`?kind=${module.kind}`)
    expect(post.body).toEqual({ reason: 'new_building', location_id: null, location_name: 'Menara Baru', ends_on: expect.stringMatching(/^202[67]-/), note: 'Opening moved up' })

    await page.getByRole('button', { name: 'Actions for Griya CIMB Niaga 2' }).click()
    await page.getByRole('menuitem', { name: 'Revoke' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Revoke exception' }).click()
    // The toast says it twice: shown, and announced to screen readers.
    await expect(page.getByText('Exception revoked', { exact: true }).first()).toBeVisible()
    expect(calls.some((call) => call.method === 'DELETE' && call.path === '/api/ra/window-exceptions/1')).toBe(true)
  })
}

test('the window exceptions page needs its module\'s permission', async ({ page }) => {
  await mockRa(page, { permissions: ['sites.access', 'ra.access', 'ra_branch.access', 'ra.window.exception'] })
  await page.goto('/ra-branch/window-exceptions')
  await expect(page).toHaveURL(/forbidden/, { timeout: 60_000 })
})

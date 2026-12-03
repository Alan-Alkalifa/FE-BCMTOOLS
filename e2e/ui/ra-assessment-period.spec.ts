import { expect, test, type Page } from '@playwright/test'
import { signIn } from '../fixtures/auth'
import { PERIOD_CLOSED, PERIOD_OPEN, PERIOD_RUNNING, mockRa } from '../fixtures/ra'

/**
 * RA configuration > Assessment period (when New building and Annual review RAs can be started),
 * and what the RA pages do with it: the line above Manage, New building and Annual review
 * disabled outside the period (a Structural change stays), Monitoring's Generate annual review.
 * The clock is fixed to 15 Sep 2026.
 */
test.setTimeout(90_000)

const TODAY = new Date('2026-09-15T05:00:00Z')

type Saved = {
  limit: boolean
  mode: 'dates' | 'quarters'
  periods: { start_date: string | null, end_date: string | null }[]
  repeat_yearly: boolean
  quarters: number[]
  same_as_head_office?: boolean
}
type Call = { method: string, path: string, kind: string | null, body: Saved | null }

const VERSION = {
  id: 1, code: '2025-r4', kind: 'head_office', name: 'RA 2025 r4', status: 'active', notes: null, based_on: null,
  created_by: null, created_at: '2026-10-20T02:00:00Z', requested_by: null, requested_by_id: null, requested_at: null,
  published_by: null, published_at: null, used_by: 3, problems: [],
  can: { edit: false, request_publish: false, withdraw_request: false, publish: false, discard: false },
}

/** The preview the server gives for what is typed (a stand-in for its sentences). */
function previewOf(body: Saved) {
  if (!body.limit && !body.same_as_head_office) {
    return { text: 'No limit: RAs can be started at any time.', limited: false, open: true, until: null, next_opens: null, next_until: null, upcoming: [] }
  }
  return {
    text: 'Closed now. Opens on 1 Oct 2026 (until 31 Dec 2026)', limited: true, open: false, until: null, next_opens: '2026-10-01', next_until: '2026-12-31',
    upcoming: [{ start: '2026-10-01', end: '2026-12-31' }, { start: '2027-10-01', end: '2027-12-31' }, { start: '2028-10-01', end: '2028-12-31' }],
  }
}

async function mockSettings(page: Page, permissions?: string[]) {
  await signIn(page, permissions ? { permissions } : undefined)
  await page.clock.setFixedTime(TODAY)
  const calls: Call[] = []
  const saved: Record<string, Saved> = {
    head_office: { limit: false, mode: 'dates', periods: [], repeat_yearly: true, quarters: [1, 2, 3, 4] },
    branch: { limit: false, mode: 'dates', periods: [], repeat_yearly: true, quarters: [1, 2, 3, 4], same_as_head_office: true },
  }
  await page.route(/\/api\/admin\/ra-config/, async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname
    const kind = url.searchParams.get('kind') ?? 'head_office'
    let body: Saved | null = null
    try {
      body = request.postDataJSON() as Saved
    } catch {
      // A read has no body.
    }
    calls.push({ method: request.method(), path, kind, body })
    if (path.endsWith('/versions')) {
      return route.fulfill({ json: { items: [VERSION, { ...VERSION, id: 2, kind: 'branch' }], can_start_draft: { head_office: false, branch: false } } })
    }
    if (path.endsWith(`/versions/${VERSION.code}`)) return route.fulfill({ json: { ...VERSION, kind } })
    if (path.endsWith('/assessment-period/preview')) return route.fulfill({ json: previewOf(body!) })
    if (path.endsWith('/assessment-period') && request.method() === 'PUT') {
      const sent = body!
      const follows = kind === 'branch' && sent.same_as_head_office !== false
      if (sent.limit && !follows && sent.mode === 'quarters' && !sent.quarters.length) {
        return route.fulfill({ status: 422, json: { error: 'validation_failed', details: { quarters: 'Tick at least one quarter.' } } })
      }
      if (sent.limit && !follows && sent.mode === 'dates') {
        const details: Record<string, string> = {}
        sent.periods.forEach((period, index) => {
          if (!period.start_date) details[`periods.${index}.start_date`] = 'Pick the first day.'
          if (!period.end_date) details[`periods.${index}.end_date`] = 'Pick the last day.'
        })
        if (Object.keys(details).length) {
          return route.fulfill({ status: 422, json: { error: 'validation_failed', details } })
        }
      }
      saved[kind] = sent
    }
    if (path.endsWith('/assessment-period')) {
      const own = saved[kind]!
      return route.fulfill({
        json: {
          ...own, kind, effective_kind: kind === 'branch' && own.same_as_head_office ? 'head_office' : kind,
          preview: previewOf(own), updated_at: request.method() === 'PUT' ? '2026-09-15T05:00:00Z' : null, updated_by: request.method() === 'PUT' ? 'Test User' : null,
        },
      })
    }
    return route.fulfill({ status: 404, json: { error: 'not_found' } })
  })
  return calls
}

const puts = (calls: Call[]) => calls.filter((call) => call.method === 'PUT')

/** A day of September 2026 (the fixed clock) in the calendar the field opens. */
function dayOf(page: Page, day: string) {
  return page.getByRole('button', { name: new RegExp(`^[A-Za-z]+, ${day} September 2026$`) })
}

async function pickDay(page: Page, field: RegExp, day: string) {
  await page.getByRole('button', { name: field }).click()
  await dayOf(page, day).click()
}

// --- the settings tab ----------------------------------------------------------------------------

test('Assessment period is a live tab after Reminders and escalation, per module', async ({ page }) => {
  await mockSettings(page)
  await page.goto('/admin/ra-config?tab=assessment-period')
  await expect(page.getByRole('heading', { name: 'When RA (head office) RAs can be started' })).toBeVisible({ timeout: 60_000 })
  const tabs = page.getByRole('main').getByRole('tab')
  const names = await tabs.allTextContents()
  expect(names.indexOf('Assessment period')).toBe(names.indexOf('Reminders and escalation') + 1)
  await expect(page.getByRole('tab', { name: 'Assessment period' })).toHaveAttribute('aria-selected', 'true')
  // Live: no version picker; the module picker stays, and the tab follows it.
  await expect(page.getByRole('combobox', { name: 'Version' })).toHaveCount(0)
  await page.getByRole('combobox', { name: 'Module' }).click()
  await page.getByRole('option', { name: 'RA Branch' }).click()
  await expect(page.getByRole('heading', { name: 'When RA Branch RAs can be started' })).toBeVisible()
  await expect(page).toHaveURL(/kind=branch/)
})

test('it is off by default; dates are picked with the date pickers, and Repeat every year is on', async ({ page }) => {
  const calls = await mockSettings(page)
  await page.goto('/admin/ra-config?tab=assessment-period')
  const limit = page.getByRole('switch', { name: 'Limit when RAs can be started' })
  await expect(limit).not.toBeChecked({ timeout: 60_000 })
  await expect(page.getByTestId('assessment-period-preview')).toHaveText('No limit: RAs can be started at any time.')
  await expect(page.getByRole('radiogroup')).toHaveCount(0)

  await limit.click()
  const how = page.getByRole('radiogroup', { name: 'How is the period set?' })
  await expect(how.getByRole('radio', { name: /Dates/ })).toBeChecked()
  await expect(page.getByRole('switch', { name: 'Repeat every year' })).toBeChecked()
  await expect(page.getByText('Only the day and month count: e.g. 1 Oct to 31 Dec each year.', { exact: false })).toBeVisible()
  await pickDay(page, /First day|Pick the first day/, '1')
  await expect(page.getByRole('button', { name: /First day/ })).toContainText('1 Sep 2026')
  await pickDay(page, /Last day|Pick the last day/, '30')
  await expect(page.getByRole('button', { name: /Last day/ })).toContainText('30 Sep 2026')
  // The sentence is the server's, for what is typed.
  await expect(page.getByTestId('assessment-period-preview')).toHaveText('Closed now. Opens on 1 Oct 2026 (until 31 Dec 2026)')
  await expect(page.getByTestId('assessment-period-next').getByRole('listitem')).toHaveText([
    '1 Oct 2026 to 31 Dec 2026', '1 Oct 2027 to 31 Dec 2027', '1 Oct 2028 to 31 Dec 2028',
  ])
  expect(calls.some((call) => call.path.endsWith('/preview') && call.body?.periods[0]?.start_date === '2026-09-01')).toBe(true)

  await page.getByRole('switch', { name: 'Repeat every year' }).click()
  await expect(page.getByText('The exact dates count once.')).toBeVisible()
  await page.getByRole('button', { name: 'Save assessment period' }).click()
  await expect(page.getByText('Assessment period saved').first()).toBeVisible()
  expect(puts(calls).at(-1)).toMatchObject({
    path: '/api/admin/ra-config/assessment-period', kind: 'head_office',
    body: { limit: true, mode: 'dates', periods: [{ start_date: '2026-09-01', end_date: '2026-09-30' }], repeat_yearly: false },
  })
})

test('the last day cannot be before the first', async ({ page }) => {
  await mockSettings(page)
  await page.goto('/admin/ra-config?tab=assessment-period')
  await page.getByRole('switch', { name: 'Limit when RAs can be started' }).click({ timeout: 60_000 })
  await pickDay(page, /First day|Pick the first day/, '20')
  await page.getByRole('button', { name: /Last day|Pick the last day/ }).click()
  // Days before the first day can't be picked.
  await expect(dayOf(page, '19')).toBeDisabled()
  await expect(dayOf(page, '21')).toBeEnabled()
})

test('several periods of dates can be added and removed, each with its own messages', async ({ page }) => {
  const calls = await mockSettings(page)
  await page.goto('/admin/ra-config?tab=assessment-period')
  await page.getByRole('switch', { name: 'Limit when RAs can be started' }).click({ timeout: 60_000 })
  const first = page.getByRole('group', { name: 'Period 1' })
  const second = page.getByRole('group', { name: 'Period 2' })
  // One period is always there to fill in.
  await expect(page.getByRole('button', { name: /^Remove period/ })).toHaveCount(0)
  const pick = async (period: typeof first, field: RegExp, day: string) => {
    await period.getByRole('button', { name: field }).click()
    await dayOf(page, day).click()
  }
  await pick(first, /First day|Pick the first day/, '1')
  await pick(first, /Last day|Pick the last day/, '10')

  await page.getByRole('button', { name: 'Add period' }).click()
  await page.getByRole('button', { name: 'Save assessment period' }).click()
  await expect(second.getByText('Pick the first day.')).toHaveCount(1)
  await expect(first.getByText('Pick the first day.')).toHaveCount(0)

  await pick(second, /First day|Pick the first day/, '20')
  await pick(second, /Last day|Pick the last day/, '25')
  await page.getByRole('button', { name: 'Save assessment period' }).click()
  await expect(page.getByText('Assessment period saved').first()).toBeVisible()
  expect(puts(calls).at(-1)?.body?.periods).toEqual([
    { start_date: '2026-09-01', end_date: '2026-09-10' },
    { start_date: '2026-09-20', end_date: '2026-09-25' },
  ])

  await page.getByRole('button', { name: 'Remove period 1' }).click()
  await expect(second).toHaveCount(0)
  await expect(first.getByRole('button', { name: /First day/ })).toContainText('20 Sep 2026')
  await page.getByRole('button', { name: 'Save assessment period' }).click()
  await expect.poll(() => puts(calls).at(-1)?.body?.periods).toEqual([{ start_date: '2026-09-20', end_date: '2026-09-25' }])
})

test('quarters are ticked, at least one, and the server\'s message is shown', async ({ page }) => {
  const calls = await mockSettings(page)
  await page.goto('/admin/ra-config?tab=assessment-period')
  await page.getByRole('switch', { name: 'Limit when RAs can be started' }).click({ timeout: 60_000 })
  await page.getByRole('radio', { name: /Quarters/ }).click()
  const group = page.getByRole('group', { name: 'Quarters' })
  for (const label of ['Q1 (Jan to Mar)', 'Q2 (Apr to Jun)', 'Q3 (Jul to Sep)', 'Q4 (Oct to Dec)']) {
    await expect(group.getByRole('checkbox', { name: label })).toBeChecked()
  }
  for (const label of ['Q1 (Jan to Mar)', 'Q2 (Apr to Jun)', 'Q3 (Jul to Sep)', 'Q4 (Oct to Dec)']) await group.getByRole('checkbox', { name: label }).click()
  await page.getByRole('button', { name: 'Save assessment period' }).click()
  await expect(page.getByText('Tick at least one quarter.')).toBeVisible()
  await group.getByRole('checkbox', { name: 'Q4 (Oct to Dec)' }).click()
  await page.getByRole('button', { name: 'Save assessment period' }).click()
  await expect(page.getByText('Assessment period saved').first()).toBeVisible()
  expect(puts(calls).at(-1)).toMatchObject({ body: { limit: true, mode: 'quarters', quarters: [4] } })
})

test('RA Branch uses the same as RA (head office) unless that is switched off', async ({ page }) => {
  const calls = await mockSettings(page)
  await page.goto('/admin/ra-config?tab=assessment-period&kind=branch')
  const same = page.getByRole('switch', { name: 'Use the same as RA (head office)' })
  await expect(same).toBeChecked({ timeout: 60_000 })
  await expect(page.getByRole('switch', { name: 'Limit when RAs can be started' })).toHaveCount(0)
  await expect(page.getByTestId('assessment-period-preview')).toContainText('Opens on 1 Oct 2026')
  await same.click()
  await expect(page.getByRole('switch', { name: 'Limit when RAs can be started' })).not.toBeChecked()
  await page.getByRole('switch', { name: 'Limit when RAs can be started' }).click()
  await page.getByRole('radio', { name: /Quarters/ }).click()
  await page.getByRole('group', { name: 'Quarters' }).getByRole('checkbox', { name: 'Q1 (Jan to Mar)' }).click()
  await page.getByRole('button', { name: 'Save assessment period' }).click()
  await expect(page.getByText('Assessment period saved').first()).toBeVisible()
  expect(puts(calls).at(-1)).toMatchObject({
    kind: 'branch', body: { limit: true, mode: 'quarters', quarters: [2, 3, 4], same_as_head_office: false },
  })
})

test('without ra.config.manage the tab is read-only', async ({ page }) => {
  await mockSettings(page, ['ra.access', 'ra.config.view'])
  await page.goto('/admin/ra-config?tab=assessment-period')
  await expect(page.getByRole('switch', { name: 'Limit when RAs can be started' })).toBeDisabled({ timeout: 60_000 })
  await expect(page.getByRole('button', { name: 'Save assessment period' })).toHaveCount(0)
})

// --- what the RA pages do with it ----------------------------------------------------------------

test('Manage says whether the assessment period is open, and nothing without a limit', async ({ page }) => {
  await mockRa(page)
  await page.goto('/ra/manage')
  await expect(page.getByRole('heading', { name: 'Manage RA HO' })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('assessment-period-line')).toHaveCount(0)

  await mockRa(page, { period: PERIOD_RUNNING })
  await page.goto('/ra/manage')
  await expect(page.getByTestId('assessment-period-line')).toHaveText('The assessment period is open until 31 Dec 2026.', { timeout: 60_000 })

  await mockRa(page, { period: PERIOD_CLOSED })
  const asked = page.waitForRequest((request) => request.url().includes('/api/ra/assessment-period?kind=branch'))
  await page.goto('/ra-branch/manage')
  await asked
  await expect(page.getByTestId('assessment-period-line')).toHaveText('The assessment period is closed. New building and Annual review open on 1 Oct 2026.')
  // A Structural change can always be started: the New button stays.
  await expect(page.getByRole('link', { name: 'New assessment' })).toBeVisible()
})

test('New assessment shows New building and Annual review disabled with when they open; a Structural change stays', async ({ page }) => {
  await mockRa(page, { period: PERIOD_CLOSED })
  await page.goto('/ra/manage/new')
  await page.getByLabel('Reason for assessment').click({ timeout: 60_000 })
  for (const name of [/New building/, /Annual review/]) {
    const option = page.getByRole('option', { name })
    await expect(option).toBeDisabled()
    await expect(option).toContainText('Opens on 1 Oct 2026')
  }
  const structural = page.getByRole('option', { name: /Structural change/ })
  await expect(structural).toBeEnabled()
  await expect(structural).not.toContainText('Opens on')
  await structural.click()
  await expect(page.getByLabel('Reason for assessment')).toContainText('Structural change')

  // Open: all three can be picked.
  await mockRa(page, { period: PERIOD_RUNNING })
  await page.goto('/ra/manage/new')
  await page.getByLabel('Reason for assessment').click({ timeout: 60_000 })
  await expect(page.getByRole('option', { name: /New building/ })).toBeEnabled()
  await expect(page.getByRole('option', { name: /Annual review/ })).toBeEnabled()
})

test('the Details tab cannot turn a draft into an Annual review while the period is closed', async ({ page }) => {
  await mockRa(page, { period: PERIOD_CLOSED })
  await page.goto('/ra/manage/1')
  await page.getByLabel('Reason for assessment').click({ timeout: 60_000 })
  const annual = page.getByRole('option', { name: /Annual review/ })
  await expect(annual).toBeDisabled()
  await expect(annual).toContainText('Opens on 1 Oct 2026')
  // The draft's own reason stays selectable, and a Structural change is free.
  await expect(page.getByRole('option', { name: /New building/ })).toBeEnabled()
  await expect(page.getByRole('option', { name: /Structural change/ })).toBeEnabled()
})

test('Monitoring Renewals cannot generate an annual review while the period is closed', async ({ page }) => {
  const log = await mockRa(page, { period: PERIOD_CLOSED })
  await page.goto('/ra/monitoring?tab=renewals')
  const table = page.getByRole('table').filter({ visible: true })
  await expect(table.getByText('Menara Sentraya')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('generate-period-closed')).toHaveText('The assessment period for New building and Annual review is closed. It opens on 1 Oct 2026.')
  await table.getByRole('checkbox', { name: 'Select Menara Sentraya' }).click()
  const generate = page.getByRole('button', { name: /^Generate annual review \(/ })
  await expect(generate).toHaveText('Generate annual review (1)')
  await expect(generate).toBeDisabled()
  await page.getByRole('button', { name: 'Act on Menara Sentraya' }).click()
  const item = page.getByRole('menuitem', { name: /Generate annual review/ })
  await expect(item).toBeDisabled()
  await expect(item).toContainText('Opens on 1 Oct 2026')
  expect(log.generated).toEqual([])
})

test('the import dialog lists New building and Annual review as closed', async ({ page }) => {
  await mockRa(page, { period: PERIOD_CLOSED })
  await page.goto('/ra/manage/new?import=1')
  const dialog = page.getByRole('dialog', { name: 'Import from Excel' })
  await dialog.getByLabel('Reason for assessment').click({ timeout: 60_000 })
  for (const name of [/New building/, /Annual review/]) {
    const option = page.getByRole('option', { name })
    await expect(option).toBeDisabled()
    await expect(option).toContainText('Opens on 1 Oct 2026')
  }
  await expect(page.getByRole('option', { name: /Structural change/ })).toBeEnabled()
})

test('with no limit nothing is disabled', async ({ page }) => {
  await mockRa(page, { period: PERIOD_OPEN })
  await page.goto('/ra/monitoring?tab=renewals')
  const table = page.getByRole('table').filter({ visible: true })
  await expect(table.getByText('Menara Sentraya')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('generate-period-closed')).toHaveCount(0)
  await table.getByRole('checkbox', { name: 'Select Menara Sentraya' }).click()
  await expect(page.getByRole('button', { name: /^Generate annual review \(/ })).toBeEnabled()
})

import { mockRaLookups } from '../fixtures/lookups'
import { expect, test } from '@playwright/test'
import { LOCATION, LOCATIONS, SIGNOFF_STEPS, SUMMARY, fillAddress, mockRa } from '../fixtures/ra'
import { typeName } from '../fixtures/users'

test.setTimeout(90_000)

test('the home page links to the RA module', async ({ page }) => {
  await mockRa(page)
  await page.goto('/')
  // RA (head office) is "RA HO", beside "RA Branch".
  await expect(page.getByRole('heading', { name: 'RA HO', exact: true })).toBeVisible({ timeout: 60_000 })
  const main = page.getByRole('main')
  await expect(main.getByRole('link', { name: 'Building map' })).toHaveAttribute('href', '/sites/map')
  await expect(main.locator('a[href="/ra/manage"]')).toHaveText('Manage')
  await expect(main.getByRole('link', { name: 'Approval', exact: true }).and(main.locator('a[href="/ra/approval"]'))).toHaveText('Approval')
  await main.locator('a[href="/ra/monitoring"]').click()
  await expect(page).toHaveURL(/\/ra\/monitoring$/)
})

test('Manage lists the drafts and keeps its filters in the URL', async ({ page }) => {
  await mockRa(page)
  const request = page.waitForRequest((r) => r.url().includes('/api/ra/assessments?') && r.method() === 'GET')
  await page.goto('/ra/manage')
  expect(new URL((await request).url()).searchParams.get('status')).toBe('draft')
  await expect(page.getByRole('link', { name: 'Griya CIMB Niaga 2' })).toBeVisible({ timeout: 60_000 })
  // As SCCA's, the ref. no. is plain text and the building is the link.
  await expect(page.getByRole('cell', { name: 'RA-2025-0001', exact: true })).toBeVisible()
  await expect(page.getByText('Griya CIMB Niaga 2')).toBeVisible()
  await expect(page.getByText('32 of 33')).toBeVisible()
  await expect(page.getByRole('cell', { name: /Draft/ })).toBeVisible()
  // The reason for assessment: a column and a filter.
  await expect(page.getByRole('cell', { name: 'New building' })).toBeVisible()
  const byReason = page.waitForRequest((r) => r.url().includes('reason=structural_change'))
  await page.getByLabel('Reason for assessment').click()
  await expect(page.getByRole('option', { name: 'After a disaster' })).toHaveCount(0)
  await page.getByRole('option', { name: 'Structural change' }).click()
  await byReason
  await expect(page).toHaveURL(/reason=structural_change/)
  // As SCCA's lists. Search first, then building, reason and period, and Clear filters.
  // Manage lists only the user's drafts (mine=1), so there is no Whose filter.
  const bar = page.getByRole('search')
  const labels = await bar.locator('[aria-label]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-label')))
  expect(labels).toEqual(['Search head office, ID or ref. no.', 'Filter by head office', 'Filter by status', 'Reason for assessment', 'Filter by period'])
  await bar.getByRole('button', { name: 'Clear filters' }).click()
  await expect(page).not.toHaveURL(/reason=/)
  expect(new URL((await request).url()).searchParams.get('mine')).toBe('1')
  // As SCCA's Manage: the count and Export to Excel with the same filters and sort.
  await expect(page.getByText('1 draft')).toBeVisible()
  // SCCA's words: a draft back for changes was rejected by an approver.
  await expect(page.getByText('The drafts being worked on, including those rejected by an approver.', { exact: false })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Export to Excel' })).toHaveAttribute('href', /^\/api\/ra\/assessments\/export\.xlsx\?kind=head_office&status=draft&mine=1/)
  // SCCA's columns, in SCCA's words.
  for (const header of ['Current RA ref. no.', 'Head Office ID', 'Assessment reason', 'Renews RA ref. no.', 'My role', 'Highest residual', 'Assessor', 'Renewal date', 'Next step']) {
    await expect(page.getByRole('columnheader', { name: `Sort by ${header}`, exact: true })).toBeVisible()
  }
  await expect(page.getByRole('cell', { name: 'Rate all 33 hazards' })).toBeVisible()

  await page.getByRole('link', { name: 'Griya CIMB Niaga 2' }).click()
  await expect(page).toHaveURL(/\/ra\/manage\/1$/)
})

test('Monitoring shows the portfolio, renewals, the register and waiting sign-offs', async ({ page }) => {
  const log = await mockRa(page)
  await page.goto('/ra/monitoring')
  await expect(page.getByRole('heading', { name: 'RA HO monitoring' })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toContainText('RA HO')
  // Grouped as SCCA's overview: Draft, In approval, Final and In renewal.
  for (const heading of ['Draft', 'In approval', 'Final', 'In renewal']) {
    await expect(page.getByRole('region', { name: heading, exact: true }).getByRole('heading', { name: heading })).toBeVisible()
  }
  const draft = page.getByRole('region', { name: 'Draft', exact: true })
  for (const card of ['Need revision: 0', 'In revision: 1', 'Waiting for submission: 0']) {
    await expect(draft.getByLabel(card)).toBeVisible()
  }
  await expect(page.getByRole('region', { name: 'In approval', exact: true }).getByLabel('Escalated: 0')).toBeVisible()
  const renewal = page.getByRole('region', { name: 'In renewal', exact: true })
  await expect(renewal.getByLabel('Overdue: 1')).toBeVisible()
  await expect(renewal.getByLabel('Due in 30 days: 1')).toBeVisible()
  // As BIA's: Overdue, then 30, 60 and 90 days.
  await expect(renewal.getByRole('link')).toHaveText([/^Overdue/, /^Due in 30 days/, /^Due in 60 days/, /^Due in 90 days/])
  await expect(renewal.getByLabel('Due in 60 days: 0')).toBeVisible()
  await expect(renewal.getByLabel('Due in 90 days: 0')).toBeVisible()
  await expect(renewal.getByLabel('Due in 90 days: 0')).toHaveAttribute('href', /bucket=due_61_90/)
  // Final has one card, the full row: no No final RA yet card.
  const final = page.getByRole('region', { name: 'Final', exact: true })
  await expect(final.getByRole('link')).toHaveCount(1)
  await expect(page.getByLabel(/^No final RA yet:/)).toHaveCount(0)
  await final.getByLabel('Head offices assessed: 2').click()
  await expect(page).toHaveURL(/tab=register/)
  await expect(page).toHaveURL(/state=approved/)
  await expect(page.getByRole('table').filter({ visible: true }).getByText('Griya CIMB Niaga 2')).toBeVisible()
  expect(log.workflow.some((path) => path.startsWith('/api/ra/monitoring/register') && path.includes('state=approved'))).toBe(true)
  // Who made the RA, as SCCA's Assessor (not the LIC).
  await expect(page.getByRole('columnheader', { name: 'Assessor' })).toBeVisible()
  await expect(page.getByRole('columnheader', { name: 'LIC', exact: true })).toHaveCount(0)

  await page.getByRole('tab', { name: 'Renewals' }).click()
  await expect(page.getByText('Griya CIMB Niaga 2').first()).toBeVisible()
  // The Renewals cards, as BIA's: Overdue, Due in 30, 60 and 90 days.
  for (const card of ['Overdue: 1', 'Due in 30 days: 1', 'Due in 60 days: 0', 'Due in 90 days: 0']) {
    await expect(page.getByLabel(card).filter({ visible: true })).toBeVisible()
  }
  await expect(page.getByRole('table').filter({ visible: true }).getByText('Rina Kartika')).toBeVisible()
  await expect(page.getByRole('table').filter({ visible: true }).getByText('Overdue', { exact: true }).first()).toBeVisible()

  await expect(page.getByRole('link', { name: 'Export to Excel' })).toHaveAttribute('href', '/api/ra/monitoring/renewals.xlsx?kind=head_office&state=approved')

  await page.getByRole('tab', { name: 'Approval', exact: true }).click()
  const approval = page.getByRole('table').filter({ visible: true })
  await expect(approval.getByText('Budi Hartono')).toBeVisible()
  for (const header of ['Current approval step', 'Approver', 'Status', 'Assess since', 'Assess days', 'Reminders sent', 'Escalated on', 'Working days in approval']) {
    await expect(approval.getByRole('columnheader', { name: `Sort by ${header}`, exact: true })).toBeVisible()
  }
  await expect(page.getByText('6 working days').first()).toBeVisible()
  // Waiting past the reminder threshold, and the average wait of each step.
  await expect(page.getByText('Reminder due').first()).toBeVisible()
  await expect(page.getByText(/Slowest step: Unit Critical Business Function, 4[.,]5 working days on average, over 4 approvals\./)).toBeVisible()
  // The step is named by its short name, like SCCA's.
  await expect(page.getByRole('table').getByRole('cell', { name: 'LICOM', exact: true })).toBeVisible()
  expect(log.workflow.some((path) => path.startsWith('/api/ra/monitoring/bottlenecks/step-averages'))).toBe(true)
})

test('Monitoring counts the same renewals on the Overview and the Renewals tab', async ({ page }) => {
  const log = await mockRa(page)
  await page.goto('/ra/monitoring?state=approved')
  const renewal = page.getByRole('region', { name: 'In renewal', exact: true })
  await expect(renewal.getByLabel('Overdue: 1')).toBeVisible({ timeout: 60_000 })
  // The same words as the Renewals tab's cards.
  const hints = ['Past the renewal date', 'Renewal date within 30 days', 'Renewal date in 31 to 60 days', 'Renewal date in 61 to 90 days']
  for (const hint of hints) await expect(renewal.getByText(hint, { exact: true })).toBeVisible()
  const overview: Record<string, string> = {}
  for (const label of ['Overdue', 'Due in 30 days', 'Due in 60 days', 'Due in 90 days']) {
    overview[label] = (await renewal.getByLabel(new RegExp(`^${label}: `)).getAttribute('aria-label'))!
  }

  // A card opens the Renewals tab with the same filters, that window only, at the list.
  await renewal.getByLabel('Overdue: 1').click()
  await expect(page).toHaveURL(/tab=renewals/)
  await expect(page).toHaveURL(/bucket=overdue/)
  await expect(page).toHaveURL(/state=approved/)
  await expect(page).toHaveURL(/#renewals-list$/)
  const list = page.locator('#renewals-list')
  await expect(list).toBeInViewport()
  await expect(list.getByText('Griya CIMB Niaga 2')).toBeVisible()
  await expect(list.getByText('Menara Sentraya')).toHaveCount(0)
  expect(log.workflow.some((path) => path.startsWith('/api/ra/monitoring/renewals') && path.includes('bucket=overdue') && path.includes('state=approved'))).toBe(true)
  // The Renewals cards give the Overview's numbers, with the same words.
  for (const [label, aria] of Object.entries(overview)) {
    await expect(page.getByLabel(aria, { exact: true }).filter({ visible: true })).toHaveCount(1)
    expect(aria.startsWith(label)).toBe(true)
  }
  for (const hint of hints.slice(1)) await expect(page.getByText(hint, { exact: true }).filter({ visible: true })).toBeVisible()
  // The export is the list shown: same filters, same window.
  await expect(page.getByRole('link', { name: 'Export to Excel' })).toHaveAttribute('href', /renewals\.xlsx\?kind=head_office&state=approved&bucket=overdue/)
})

test('Monitoring Renewals generates annual reviews from the ticked rows, as SCCA', async ({ page }) => {
  const log = await mockRa(page)
  await page.goto('/ra/monitoring?tab=renewals')
  const table = page.getByRole('table').filter({ visible: true })
  await expect(table.getByText('Menara Sentraya')).toBeVisible({ timeout: 60_000 })
  for (const header of ['Head Office ID', 'Directorate', 'Sub directorate', 'Group', 'Latest final RA ref. no.', 'Latest final RA date', 'Assessor', 'LICOM', 'Renewal status', 'Renewal RA ref. no.', 'Current renewal step']) {
    await expect(table.getByRole('columnheader', { name: `Sort by ${header}`, exact: true })).toBeVisible()
  }
  // Griya's renewal is already a draft: it can't be generated.
  await expect(table.getByRole('checkbox', { name: 'Select Griya CIMB Niaga 2' })).toBeDisabled()
  await page.getByRole('button', { name: 'Act on Griya CIMB Niaga 2' }).click()
  await expect(page.getByRole('menuitem', { name: 'Generate annual review' })).toBeDisabled()
  await expect(page.getByRole('menuitem', { name: 'Open renewal' })).toBeVisible()
  await page.keyboard.press('Escape')

  const generate = page.getByRole('button', { name: /^Generate annual review \(/ })
  await expect(generate).toHaveText('Generate annual review (0)')
  await expect(generate).toBeDisabled()
  await table.getByRole('checkbox', { name: 'Select Menara Sentraya' }).click()
  await generate.click()
  // As SCCA's contributor, the LICOM is picked. The last final's LICOM is suggested.
  const dialog = page.getByRole('dialog', { name: 'Generate annual review' })
  await expect(dialog.getByText('You are the assessor and LIC.', { exact: false })).toBeVisible()
  await expect(dialog.getByText('Suggested is the last final\'s LICOM.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Generate' }).click()
  await expect(page.getByText('Created 1, skipped 0').first()).toBeVisible()
  expect(log.generated).toEqual([{ assessment_ids: [3], licom_user_id: 7 }])
})

test('Monitoring List: org filters, SCCA\'s columns, RA(s) history; the export checkboxes stay', async ({ page }) => {
  const log = await mockRa(page)
  await page.goto('/ra/monitoring?tab=register')
  const table = page.getByRole('table').filter({ visible: true })
  await expect(table.getByText('Griya CIMB Niaga 2')).toBeVisible({ timeout: 60_000 })
  for (const header of ['Head Office ID', 'Directorate', 'Sub directorate', 'Group', 'Latest final RA date', 'Assessor', 'LICOM', 'RAs']) {
    await expect(table.getByRole('columnheader', { name: `Sort by ${header}`, exact: true })).toBeVisible()
  }
  // RA has no owner organisation: no directorate, sub-directorate or group / area column.
  for (const header of ['Directorate owner', 'Owner sub-directorate', 'Owner group / area']) {
    await expect(table.getByRole('columnheader', { name: `Sort by ${header}`, exact: true })).toHaveCount(0)
  }
  await expect(table.getByRole('columnheader', { name: 'Sort by Department', exact: true })).toHaveCount(0)
  await expect(table.getByRole('checkbox', { name: 'Select Griya CIMB Niaga 2 for the Excel export' })).toBeVisible()

  // The location's organization filters, as SCCA's.
  await page.getByLabel('Directorate', { exact: true }).click()
  await page.getByRole('option', { name: 'OPS' }).click()
  await expect(page).toHaveURL(/directorate=OPS/)
  await expect.poll(() => log.workflow.some((path) => path.startsWith('/api/ra/monitoring/register') && path.includes('directorate=OPS'))).toBe(true)
  await expect(page.getByRole('link', { name: 'Export to Excel' })).toHaveAttribute('href', /directorate=OPS/)
  // Group / Area takes Department's place.
  await page.getByLabel('Group / Area', { exact: true }).click()
  await page.getByRole('option', { name: 'Building Management' }).click()
  await expect(page).toHaveURL(/org_group=Building(\+|%20)Management/)
  await expect.poll(() => log.workflow.some((path) => path.startsWith('/api/ra/monitoring/register') && path.includes('org_group=Building'))).toBe(true)

  // RA(s): every RA of the building, the current one marked.
  await table.getByRole('button', { name: 'RA history of Griya CIMB Niaga 2' }).click()
  const dialog = page.getByRole('dialog', { name: 'RAs of Griya CIMB Niaga 2' })
  await expect(dialog.getByText('Current')).toBeVisible()
  await expect(dialog.getByRole('link', { name: 'Export to Excel' })).toHaveAttribute('href', '/api/ra/monitoring/location-ras.xlsx?kind=head_office&location_id=1')

  // The Approval tab reads as SCCA's.
  await page.keyboard.press('Escape')
  await page.getByRole('tab', { name: 'Approval', exact: true }).click()
  const approval = page.getByRole('table').filter({ visible: true })
  for (const header of ['RA ref. no.', 'Current approval step', 'Approver', 'Status', 'Assess since', 'Assess days', 'Reminders sent', 'Escalated on', 'Working days in approval']) {
    await expect(approval.getByRole('columnheader', { name: `Sort by ${header}`, exact: true })).toBeVisible()
  }
})

test('New assessment offers only the buildings the access scope opens for an Annual review', async ({ page }) => {
  await mockRa(page, { scopeIds: [2] })
  await griyaHasAFinalRa(page)
  await page.goto('/ra/manage/new')
  await page.getByLabel('Reason for assessment').click({ timeout: 60_000 })
  await page.getByRole('option', { name: /Annual review/ }).click()
  await expect(page.getByText('Only head offices with a final RA to renew, while no other RA of it is open. Only the head offices your access scope opens.')).toBeVisible()
  await page.getByRole('button', { name: /^Head office name\*?$/ }).click()
  // Griya has a final RA but is outside the scope.
  await expect(page.getByRole('option', { name: /Griya CIMB Niaga 2/ })).toHaveCount(0)
})

test('Monitoring filters by the assessment date period', async ({ page }) => {
  const log = await mockRa(page)
  await page.goto('/ra/monitoring?tab=register')
  await expect(page.getByText('Graha CIMB Niaga')).toBeVisible({ timeout: 60_000 })
  const year = new Date().getFullYear()
  await page.getByLabel('Assessment date', { exact: true }).click()
  await page.getByRole('option', { name: 'This year' }).click()
  await expect(page).toHaveURL(new RegExp(`from=${year}-01-01`))
  await expect.poll(() => log.workflow.some((path) => path.startsWith('/api/ra/monitoring/register') && path.includes(`from=${year}-01-01`))).toBe(true)
  await expect(page.getByRole('link', { name: 'Export to Excel' })).toHaveAttribute('href', `/api/ra/monitoring/register.xlsx?kind=head_office&from=${year}-01-01`)

  await page.getByLabel('Assessment date', { exact: true }).click()
  await page.getByRole('option', { name: 'Custom range' }).click()
  // A custom range starts as this year so far, with a calendar for each end.
  await expect(page).toHaveURL(new RegExp(`from=${year}-01-01&to=${year}-`))
  await expect(page.getByRole('button', { name: `1 Jan ${year}` })).toBeVisible()
})

test('the status filter is grouped like SCCA\'s and Waiting for submission goes to the API', async ({ page }) => {
  const log = await mockRa(page)
  await page.goto('/ra/monitoring?tab=register')
  await expect(page.getByText('Graha CIMB Niaga')).toBeVisible({ timeout: 60_000 })
  await page.getByLabel('Status', { exact: true }).click()
  const options = await page.getByRole('option').allTextContents()
  expect(options.map((text) => text.trim())).toEqual([
    'Any status', 'Draft: All', 'Draft: Waiting for submission', 'Draft: Need revision', 'Draft: In revision',
    'In approval: All', 'In approval: Escalated', 'Final: Assessed', 'Final: No final RA yet',
  ])
  await page.getByRole('option', { name: 'Draft: Waiting for submission' }).click()
  await expect(page).toHaveURL(/state=waiting_submission/)
  await expect.poll(() => log.workflow.some((path) => path.startsWith('/api/ra/monitoring/register') && path.includes('state=waiting_submission'))).toBe(true)
  await page.getByLabel('Status', { exact: true }).click()
  await page.getByRole('option', { name: 'In approval: Escalated' }).click()
  await expect(page).toHaveURL(/state=escalated/)
})

test('a monitoring record is read-only and offers Approval to the signer', async ({ page }) => {
  await mockRa(page, { status: 'in_signoff' })
  await page.goto('/ra/monitoring/1')
  await expect(page.getByText(/read-only/i).first()).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('link', { name: 'Open in Approval' })).toHaveAttribute('href', '/ra/approval/1')
  await expect(page.getByRole('button', { name: 'Delete assessment' })).toHaveCount(0)
  await page.getByRole('tab', { name: 'Result and sign-off' }).click()
  await expect(page.getByRole('button', { name: /^Approve/ })).toHaveCount(0)
})

test('Approval shows my inbox, what is coming and my history; the BCM board is in the BCM Control Center', async ({ page }) => {
  const log = await mockRa(page)
  await page.goto('/ra/approval')
  await expect(page.getByRole('heading', { name: 'Waiting for my approval' })).toBeVisible({ timeout: 60_000 })
  const inbox = page.getByRole('table').first()
  await expect(inbox.getByRole('link', { name: 'Griya CIMB Niaga 2' })).toHaveAttribute('href', '/ra/approval/1')
  await expect(inbox.getByText('2 working days')).toBeVisible()
  // SCCA's inbox columns, each named by the column alone (the sort state is on the header).
  for (const header of ['RA ref. no.', 'Highest residual', 'My step', 'Submitted date', 'Submitted by', 'Status', 'Assess days', 'Reminders sent']) {
    await expect(inbox.getByRole('columnheader', { name: header, exact: true })).toBeVisible()
  }
  // As SCCA's header: Longest-waiting first next to Export, no help line.
  await expect(page.getByText('Longest-waiting first')).toBeVisible()
  await expect(page.getByText('Open one to approve it or return it for changes.')).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Waiting for my approval' })).toHaveAttribute('tabindex', '0')
  await expect(page.getByRole('navigation', { name: 'My inbox pages' })).toBeVisible()

  // Coming up is SCCA's list: the building, its ref. no. and step now, and my step.
  await expect(page.getByRole('heading', { name: 'Coming up' })).toBeVisible()
  const coming = page.getByTestId('ra-coming-up').getByRole('listitem')
  await expect(coming).toHaveCount(1)
  await expect(coming.getByRole('link', { name: /Griya CIMB Niaga 2/ })).toHaveAttribute('href', '/ra/monitoring/1')
  await expect(coming).toContainText('RA-2025-0001 · now at Unit Critical Business Function')
  await expect(coming).toContainText(/Your step:\s*LICOM,\s*1 step away/)

  await page.getByRole('tab', { name: 'My history' }).click()
  await expect(page.getByText('“Checked with the floor wardens.”')).toBeVisible()
  // SCCA's filters: search, Decision, Step, Highest residual, Reason, From, To.
  const bar = page.getByRole('search').filter({ visible: true })
  const labels = await bar.locator('[aria-label]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-label')))
  expect(labels).toEqual(expect.arrayContaining(['Search my history', 'Decision', 'Step', 'Highest residual', 'Reason for assessment']))
  await expect(bar.getByRole('button', { name: 'From' })).toBeVisible()
  await expect(bar.getByRole('button', { name: 'To', exact: true })).toBeVisible()
  // Under the name: the ref. no. and the highest residual.
  await expect(page.getByRole('region', { name: 'My approval history' }).getByText('RA-2025-0001 · Medium').first()).toBeVisible()
  await page.getByLabel('Decision').click()
  await expect(page.getByRole('option')).toHaveText(['All decisions', 'Approved', 'Rejected', 'Reopened', 'Approved on my behalf', 'Reassigned away from me', 'Submitted', 'My comments'])
  await page.getByRole('option', { name: 'Submitted' }).click()
  await expect(page).toHaveURL(/decision=submitted/)
  await expect(page.getByText('“Checked with the floor wardens.”')).toHaveCount(0)
  // An approval BCM gave for me shows who gave it, and the note.
  await page.getByLabel('Decision').click()
  await page.getByRole('option', { name: 'Approved on my behalf' }).click()
  await expect(page).toHaveURL(/decision=approved_on_behalf/)
  await expect(page.getByText('by Dewi Lestari')).toBeVisible()
  await expect(page.getByText('“Approved by email on 12 Oct.”')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Export to Excel' }).filter({ visible: true })).toHaveAttribute('href', /decision=approved_on_behalf/)
  await page.getByLabel('Decision').click()
  await page.getByRole('option', { name: 'Rejected' }).click()
  await expect(page.getByText('No decisions match these filters.')).toBeVisible()
  // My comments: the review comments I wrote, as SCCA's.
  await page.getByLabel('Decision').click()
  await page.getByRole('option', { name: 'My comments' }).click()
  await expect(page).toHaveURL(/decision=comment/)
  await expect(page.getByText('“Floor wardens are out of date.”')).toBeVisible()
  await expect(page.getByRole('region', { name: 'My approval history' }).getByText('Comment', { exact: true })).toBeVisible()
  // The BCM board moved to the BCM Control Center, as SCCA's.
  await expect(page.getByRole('tab', { name: 'BCM board' })).toHaveCount(0)

  await page.goto('/ra/control-center?tab=board')
  await expect(page.getByRole('tab', { name: 'BCM board', selected: true })).toBeVisible({ timeout: 60_000 })
  const board = page.getByRole('table').filter({ visible: true })
  await expect(board.getByRole('cell', { name: 'LICOM', exact: true })).toBeVisible()
  // No reason under the building, like SCCA's.
  await expect(board.getByText('New building')).toHaveCount(0)
  await expect(board.getByText('Reminder due')).toBeVisible()
  for (const header of ['RA ref. no.', 'Highest residual', 'Current approval step', 'Approver', 'Status', 'Assess since', 'Assess days', 'Reminders sent', 'Escalated on']) {
    await expect(board.getByRole('columnheader', { name: header, exact: true })).toBeVisible()
  }
  // Like SCCA's board: send the signer a reminder now.
  await page.getByRole('button', { name: /^Act on/ }).click()
  await expect(page.getByRole('menuitem', { name: 'Open', exact: true })).toBeVisible()
  await page.getByRole('menuitem', { name: 'Send a reminder now' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Send reminder' }).click()
  await expect(page.getByText('Reminder sent').first()).toBeVisible()
  expect(log.signoff.at(-1)).toEqual(['nudge', null])

  // Like SCCA's board: change the signer of the waiting step, with a reason.
  await page.getByRole('button', { name: /^Act on/ }).click()
  await page.getByRole('menuitem', { name: 'Reassign the step' }).click()
  const change = page.getByRole('dialog', { name: 'Change the signer' })
  await change.getByRole('button', { name: 'Change signer' }).click()
  await expect(change.getByText('Pick the new signer.')).toBeVisible()
  await expect(change.getByText('Say why the step moves, e.g. the signer is on leave.')).toBeVisible()
  await change.getByLabel('New signer').click()
  await page.keyboard.type('Dewi')
  await page.getByRole('option', { name: /Dewi Lestari/ }).click()
  await change.getByLabel('Reason').fill('Rina is on leave until 30 Oct.')
  await change.getByRole('button', { name: 'Change signer' }).click()
  await expect(page.getByText('Signer changed', { exact: true })).toBeVisible()
  expect(log.signoff.at(-1)).toEqual(['change-signer', { user_id: 4, reason: 'Rina is on leave until 30 Oct.' }])

  // ... or approve it on the signer's behalf, with the evidence.
  await page.getByRole('button', { name: /^Act on/ }).click()
  await page.getByRole('menuitem', { name: 'Approve on behalf' }).click()
  const behalf = page.getByRole('dialog', { name: 'Approve on behalf' })
  await behalf.getByRole('button', { name: 'Approve on behalf' }).click()
  await expect(behalf.getByText('Attach the evidence: the signer\'s email or memo.')).toBeVisible()
  await behalf.getByLabel('Reason').fill('Approved by email on 12 Oct 2026')
  await behalf.getByLabel('Evidence file').setInputFiles({ name: 'approval.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') })
  await expect(behalf.getByText('approval.pdf')).toBeVisible()
  await behalf.getByRole('button', { name: 'Approve on behalf' }).click()
  await expect(page.getByText(/^Approved on behalf of /)).toBeVisible()
  const [sent, body] = log.signoff.at(-1)!
  expect(sent).toBe('approve-on-behalf')
  expect(String(body)).toContain('Approved by email on 12 Oct 2026')
  expect(String(body)).toContain('filename="approval.pdf"')

  await page.getByRole('search').filter({ visible: true }).getByLabel('Step', { exact: true }).click()
  await page.getByRole('option', { name: 'LIC', exact: true }).click()
  await expect(page.getByText('Nothing in approval matches these filters.')).toBeVisible()
})

test('Approval exports each tab to Excel and the BCM board filters and reminds in bulk, as SCCA\'s', async ({ page }) => {
  const log = await mockRa(page)
  await page.goto('/ra/approval')
  await expect(page.getByRole('heading', { name: 'Waiting for my approval' })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('link', { name: 'Export to Excel' }).filter({ visible: true })).toHaveAttribute('href', '/api/ra/approvals/inbox.xlsx?kind=head_office')
  // The numeric columns are right-aligned in header and cells.
  const days = page.getByRole('table').first().getByRole('columnheader', { name: 'Assess days', exact: true })
  await expect(days).toHaveClass(/text-end/)
  // Sorting marks the header (aria-sort), and the export follows the sort, as SCCA's.
  await expect(days).not.toHaveAttribute('aria-sort')
  await days.getByRole('button').click()
  await expect(page).toHaveURL(/sort=working_days_waiting&dir=desc/)
  await expect(days).toHaveAttribute('aria-sort', 'descending')
  await expect(page.getByRole('link', { name: 'Export to Excel' }).filter({ visible: true })).toHaveAttribute('href', '/api/ra/approvals/inbox.xlsx?kind=head_office&sort=working_days_waiting&dir=desc')
  await page.goto('/ra/approval')
  await expect(page.getByRole('heading', { name: 'Waiting for my approval' })).toBeVisible({ timeout: 60_000 })

  await page.getByRole('tab', { name: 'My history' }).click()
  await expect(page.getByRole('link', { name: 'Export to Excel' }).filter({ visible: true })).toHaveAttribute('href', '/api/ra/approvals/history.xlsx?kind=head_office')

  await page.goto('/ra/control-center?tab=board')
  await expect(page.getByRole('tab', { name: 'BCM board', selected: true })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('link', { name: 'Export to Excel' }).filter({ visible: true })).toHaveAttribute('href', '/api/ra/approvals/board.xlsx?kind=head_office')
  const bar = page.getByRole('search').filter({ visible: true })
  const labels = await bar.locator('[aria-label]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-label')))
  expect(labels).toEqual(expect.arrayContaining(['Step', 'Reason for assessment', 'Waiting time', 'Highest residual', 'Approver']))
  await expect(bar.getByRole('button', { name: 'From' })).toBeVisible()
  await expect(bar.getByRole('button', { name: 'To', exact: true })).toBeVisible()
  // The Step filter lists the short names, not the long titles.
  await bar.getByLabel('Step', { exact: true }).click()
  await expect(page.getByRole('option', { name: 'LIC', exact: true })).toBeVisible()
  await expect(page.getByRole('option', { name: /Location Incident Coordinator/ })).toHaveCount(0)
  await page.keyboard.press('Escape')

  const byWait = page.waitForRequest((r) => r.url().includes('/api/ra/approvals/board') && r.url().includes('wait=escalated'))
  await page.getByLabel('Waiting time').click()
  await page.getByRole('option', { name: 'Escalated' }).click()
  await byWait
  await expect(page).toHaveURL(/wait=escalated/)
  await expect(page.getByRole('link', { name: 'Export to Excel' }).filter({ visible: true })).toHaveAttribute('href', /wait=escalated/)
  await bar.getByRole('button', { name: 'Clear filters' }).click()
  await expect(page).not.toHaveURL(/wait=/)
  // The board's Reason for assessment filter, as SCCA's; the export follows it.
  await bar.getByLabel('Reason for assessment').click()
  await page.getByRole('option', { name: 'Annual review' }).click()
  await expect(page).toHaveURL(/reason=annual_review/)
  await expect(page.getByRole('link', { name: 'Export to Excel' }).filter({ visible: true })).toHaveAttribute('href', /reason=annual_review/)
  await expect(page.getByText('Nothing in approval matches these filters.')).toBeVisible()
  await bar.getByRole('button', { name: 'Clear filters' }).click()
  await expect(page).not.toHaveURL(/reason=/)

  // Send reminder (n): nothing picked, then one RA.
  const send = page.getByRole('button', { name: /^Send reminder \(/ })
  await expect(send).toBeDisabled()
  await expect(send).toHaveText('Send reminder (0)')
  await page.getByRole('checkbox', { name: /^Select RA-/ }).click()
  await expect(send).toHaveText('Send reminder (1)')
  await send.click()
  await page.getByRole('dialog').getByRole('button', { name: 'Send reminder (1)' }).click()
  await expect(page.getByText('Sent 1 · skipped 0 · failed 0').first()).toBeVisible()
  expect(log.signoff.at(-1)).toEqual(['nudge-many', { assessment_ids: [1] }])
})

test('the BCM board only reminds on an RA I made, as SCCA\'s (an old Approval link opens it)', async ({ page }) => {
  await mockRa(page)
  await page.goto('/ra/approval?tab=board&q=own')
  await expect(page).toHaveURL(/\/ra\/control-center\?tab=board&q=own$/, { timeout: 60_000 })
  const board = page.getByRole('table').filter({ visible: true })
  await expect(board.getByText('Your own RA: reminders only')).toBeVisible({ timeout: 60_000 })
  await page.getByRole('button', { name: /^Act on/ }).click()
  await expect(page.getByRole('menuitem', { name: 'Send a reminder now' })).toBeEnabled()
  await expect(page.getByRole('menuitem', { name: 'Reassign the step' })).toBeDisabled()
  await expect(page.getByRole('menuitem', { name: 'Approve on behalf' })).toBeDisabled()
})

test('in Manage, each tab shows in red what is still needed before Submit, as SCCA', async ({ page }) => {
  await mockRa(page)
  await page.goto('/ra/manage/1')
  const tabs = page.getByRole('main').getByRole('tablist').first()
  // One hazard is not finished (H09); two steps still need a signer (the LIC and LICOM sign theirs).
  await expect(tabs.getByRole('tab', { name: 'Hazards 1' })).toBeVisible({ timeout: 60_000 })
  await expect(tabs.getByRole('tab', { name: 'Result and sign-off 2' })).toBeVisible()
  await expect(tabs.getByRole('tab', { name: 'Details', exact: true })).toBeVisible()
  await expect(tabs.getByRole('tab', { name: 'Occupants', exact: true })).toBeVisible()
})

test('Monitoring shows no counts on the tabs', async ({ page }) => {
  await mockRa(page)
  await page.goto('/ra/monitoring/1')
  const tabs = page.getByRole('main').getByRole('tablist')
  await expect(tabs.getByRole('tab', { name: 'Hazards', exact: true })).toBeVisible({ timeout: 60_000 })
  await expect(tabs.getByRole('tab', { name: 'Result and sign-off', exact: true })).toBeVisible()
})

test('an approval record opens on the Sign-off tab', async ({ page }) => {
  await mockRa(page, { status: 'in_signoff' })
  await page.goto('/ra/approval/1')
  await expect(page.getByRole('button', { name: /^Approve/ })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('tab', { name: 'Result and sign-off' })).toHaveAttribute('aria-selected', 'true')
})

test('BCM acts for the signer from the Sign-off tab', async ({ page }) => {
  const log = await mockRa(page, { status: 'in_signoff', waiting: 'acknowledged_by_unit', actForSigner: true })
  await page.goto('/ra/approval/1')
  const card = page.getByTestId('ra-act-for-signer')
  await expect(card.getByText('Rina Kartika signs this step.', { exact: false })).toBeVisible({ timeout: 60_000 })
  // Approve is for the signer; BCM approves on their behalf, with the evidence.
  await expect(page.getByRole('button', { name: 'Approve', exact: true })).toHaveCount(0)

  await card.getByRole('button', { name: 'Change the signer' }).click()
  const change = page.getByRole('dialog', { name: 'Change the signer' })
  await expect(change.getByText('is with Rina Kartika.')).toBeVisible()
  await change.getByLabel('New signer').click()
  await page.keyboard.type('Dewi')
  await page.getByRole('option', { name: /Dewi Lestari/ }).click()
  await change.getByLabel('Reason').fill('Rina is on leave.')
  await change.getByRole('button', { name: 'Change signer' }).click()
  await expect(card.getByText('Dewi Lestari signs this step.', { exact: false })).toBeVisible()
  await expect(page.getByRole('list', { name: 'Sign-off history' }).getByRole('listitem').first()).toContainText(/Rina Kartika\s*to\s*Dewi Lestari/)
  expect(log.signoff.at(-1)?.[0]).toBe('change-signer')

  await card.getByRole('button', { name: 'Approve on behalf' }).click()
  const behalf = page.getByRole('dialog', { name: 'Approve on behalf' })
  await behalf.getByLabel('Reason').fill('Approved by email on 12 Oct 2026')
  await behalf.getByLabel('Evidence file').setInputFiles({ name: 'approval.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') })
  await behalf.getByRole('button', { name: 'Approve on behalf' }).click()
  await expect(page.getByText('Approved on behalf of Dewi Lestari', { exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Evidence: approval.pdf' })).toHaveAttribute('href', '/api/ra/assessments/1/attachments/1')
  await expect(page.getByRole('list', { name: 'Sign-off history' })).toContainText('For Dewi Lestari')
})

test('old links land in the right section', async ({ page }) => {
  await mockRa(page)
  await page.goto('/ra')
  await expect(page).toHaveURL(/\/ra\/monitoring$/, { timeout: 60_000 })
  await page.goto('/ra/new?location_id=1')
  await expect(page).toHaveURL(/\/ra\/manage\/new\?location_id=1$/, { timeout: 60_000 })
  await page.goto('/ra/manage/1?tab=summary')
  await expect(page).toHaveURL(/\/ra\/manage\/1\?tab=result$/, { timeout: 60_000 })
})

/** The building picker's list, with Griya's earlier RA final (so Annual review can renew it). */
async function griyaHasAFinalRa(page: import('@playwright/test').Page) {
  await page.route(/\/api\/ra\/locations\?kind=head_office&assessable=true$/, (route) => route.fulfill({
    json: { items: LOCATIONS.map((row) => (row.id === 1 ? { ...row, final_assessment: { ...SUMMARY, status: 'approved' } } : row)) },
  }))
}

test('creating an assessment can start from the previous cycle', async ({ page }) => {
  await mockRa(page)
  await griyaHasAFinalRa(page)
  await page.goto('/ra/manage/new')
  await expect(page.getByRole('heading', { name: 'Building details' })).toBeVisible({ timeout: 60_000 })
  // As SCCA: nothing else can be filled in before the reason.
  await expect(page.getByText('Pick the reason first: the other fields open once it is chosen, and it decides the renewal due date.')).toBeVisible()
  const building = page.getByRole('button', { name: /^Head office name\*?$/ })
  await expect(building).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Assessment date' })).toBeDisabled()
  // As SCCA's: the person creating it is the assessor.
  await expect(page.getByRole('textbox', { name: /^LIC:/ })).toHaveValue('Test User')
  // The LIC is always the assessor: the signed-in user, looked up, not picked.
  const lic = page.getByLabel('LIC: Location incident coordinator (LIC)')
  await expect(lic).toBeDisabled()
  await expect(lic).toHaveValue('Test User')
  await expect(page.getByText(/Signs as/)).toHaveCount(0)
  await page.getByRole('button', { name: 'Create assessment' }).click()
  await expect(page.getByText('Choose the reason for this assessment.')).toBeVisible()
  await page.getByLabel('Reason for assessment').click()
  await expect(page.getByRole('option', { name: /New building/ })).toBeVisible()
  await expect(page.getByRole('option', { name: /After an incident/ })).toHaveCount(0)
  await page.getByRole('option', { name: /Annual review/ }).click()
  // The help under the reason follows the reason picked, across the whole row.
  await expect(page.getByText('Renews the last final RA. Renewal is due one year after the assessment date.')).toBeVisible()
  await expect(building).toBeEnabled()
  await building.click()
  await page.getByRole('option', { name: /Griya CIMB Niaga 2/ }).click()
  // As SCCA's note on a picked application: no checkbox; it starts from the last RA, and its
  // last RA is still a draft.
  const note = page.getByTestId('building-note')
  await expect(note).toContainText('This head office already has an RA draft')
  await expect(note).toContainText('Copied the assessment details from its last RA (RA-2025-0001, 10 Mar 2025). Approvals start over. Check with its LIC before starting another one.')
  await expect(page.getByRole('checkbox')).toHaveCount(0)
  // The LICOM of the previous cycle comes along; the LIC stays the person making the RA.
  await expect(lic).toHaveValue('Test User')
  await expect(page.getByLabel('LICOM: Location incident commander (LICOM) / alternate')).toContainText('Budi Hartono')
  // No RA period field: the period is the year of the assessment date.
  await expect(page.getByLabel('RA period')).toHaveCount(0)
  const year = new Date().getFullYear()
  await expect(page.getByText(`RA period ${year}, the year of this date.`)).toBeVisible()
  const request = page.waitForRequest((r) => r.url().endsWith('/api/ra/assessments') && r.method() === 'POST')
  await page.getByRole('button', { name: 'Create assessment' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Create assessment' }).click()
  const sent = (await request).postDataJSON()
  expect(sent).toMatchObject({ location_id: 1, reason: 'annual_review', period_year: year, copy_from_id: 1, licom_user_id: 3, lic_phone: '081312262739' })
  expect(sent).not.toHaveProperty('lic_user_id')
  await expect(page).toHaveURL(/\/ra\/manage\/1$/)
})

test('the hazards tab is a table; its pencil opens the hazard to rate', async ({ page }) => {
  await mockRa(page)
  await page.goto('/ra/manage/1?tab=hazards')
  await expect(page.getByTestId('hazard-intro')).toContainText('Identify all threats relevant to the location.', { timeout: 60_000 })
  const table = page.getByRole('table')
  for (const header of ['No', 'Hazard group', 'Type of hazard', 'Historical of occurrence', 'Probability of occurrence', 'Probability rating', 'Monetary impact', 'Impact rating', 'Existing mitigation measures']) {
    await expect(table.getByRole('columnheader', { name: header, exact: true })).toBeVisible()
  }
  // Gempa Bumi: historical 3, probability 2 → probability rating 3; impact rating 4.
  const row = table.getByRole('row', { name: /Gempa Bumi/ })
  await expect(row.getByRole('cell').nth(5)).toHaveText('3')
  await expect(row.getByRole('cell').nth(10)).toHaveText('4')
  await page.getByLabel('Hazard group').click()
  await page.getByRole('option', { name: 'Security threats' }).click()
  await expect(table.getByRole('row', { name: /Gempa Bumi/ })).toHaveCount(0)
  await expect(table.getByRole('row', { name: /Terorisme/ })).toBeVisible()
  await table.getByRole('button', { name: 'Rate Terorisme' }).click()
  await expect(page).toHaveURL(/tab=hazards&hazard=H21/)
  await expect(page.getByRole('button', { name: 'Type of hazard', exact: true })).toContainText('21 - Terorisme')
  await page.getByRole('button', { name: 'Back to the hazards' }).click()
  await expect(page).not.toHaveURL(/hazard=/)
  await expect(page.getByRole('table')).toBeVisible()
})

test('rating a hazard fills in its ratings and saves only that hazard', async ({ page }) => {
  const log = await mockRa(page)
  await page.goto('/ra/manage/1?tab=hazards&hazard=H03')
  await expect(page.getByRole('button', { name: 'Type of hazard', exact: true })).toContainText('3 - Gempa Bumi', { timeout: 60_000 })
  await expect(page.getByRole('textbox', { name: 'Probability rating' })).toHaveValue('3')
  await expect(page.getByRole('textbox', { name: 'Impact rating' })).toHaveValue('4')
  await expect(page.getByText('3 × 4', { exact: true })).toHaveCount(0)

  await page.getByRole('combobox', { name: /Monetary impact/ }).first().click()
  await page.getByRole('option', { name: '5 - Critical' }).click()
  await expect(page.getByRole('textbox', { name: 'Impact rating' })).toHaveValue('5')
  await expect(page.getByText('1 hazard has unsaved changes')).toBeVisible()

  await page.getByRole('button', { name: 'Save ratings', exact: true }).click()
  await expect(page.getByText('1 hazard saved').first()).toBeVisible()
  expect(log.ratings).toHaveLength(1)
  expect(log.ratings[0]).toEqual([expect.objectContaining({ code: 'H03', monetary: 5, historical: 3 })])
})

test('each hazard reviews past occurrences over its own years, saved with its rating', async ({ page }) => {
  const log = await mockRa(page)
  const asked: string[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.pathname.endsWith('/past-disasters/records')) asked.push(url.search)
  })
  await page.goto('/ra/manage/1?tab=hazards&hazard=H01')
  const dibi = page.getByTestId('past-source-dibi')
  // Without years: the last 10.
  await expect(dibi).toContainText('has recorded 12 times', { timeout: 60_000 })
  expect(asked.at(-1)).toBe('?code=H01')

  await page.getByRole('button', { name: 'Review past occurrences from' }).click()
  await page.getByRole('listbox', { name: 'Review past occurrences from' }).getByRole('option', { name: '2022', exact: true }).click()
  await page.getByRole('button', { name: 'Review past occurrences to' }).click()
  await page.getByRole('listbox', { name: 'Review past occurrences to' }).getByRole('option', { name: '2023', exact: true }).click()
  await expect.poll(() => asked.at(-1)).toBe('?code=H01&from=2022&to=2023')
  await page.getByRole('button', { name: 'Save ratings', exact: true }).click()
  await expect(page.getByText('1 hazard saved').first()).toBeVisible()
  expect(log.ratings[0]).toEqual([expect.objectContaining({ code: 'H01', review_from_year: 2022, review_to_year: 2023 })])

  // None recorded for another hazard: its section is closed and says so.
  await page.goto('/ra/manage/1?tab=hazards&hazard=H03')
  await expect(page.getByTestId('past-source-dibi').getByTestId('past-source-state')).toContainText('None from 2017 to 2026', { timeout: 60_000 })
})

test('BNPB historical rating fills an empty Historical of occurrence field', async ({ page }) => {
  await mockRa(page, { emptyHistorical: 'H01' })
  await page.goto('/ra/manage/1?tab=hazards&hazard=H01')
  const historical = page.getByRole('combobox', { name: 'Historical of occurrence' })
  await expect(historical).toContainText('4', { timeout: 60_000 })
})

test('a hazard without its existing mitigation doesn\'t count as rated yet', async ({ page }) => {
  await mockRa(page)
  await page.goto('/ra/manage/1?tab=hazards&hazard=H03')
  await expect(page.getByRole('button', { name: 'Type of hazard', exact: true })).toContainText('3 - Gempa Bumi', { timeout: 60_000 })
  const counter = page.getByRole('tabpanel', { name: 'Hazards' }).getByText(/^\d+ of 33 hazards rated/)
  const rated = async () => Number((await counter.textContent())!.match(/^(\d+)/)![1])
  const before = await rated()
  const mitigation = page.getByRole('textbox', { name: /Existing mitigation measures/ })
  await mitigation.fill('')
  await expect.poll(rated).toBe(before - 1)
  await mitigation.fill('Gedung tahan gempa; jalur evakuasi.')
  await expect.poll(rated).toBe(before)
})

test('the action plan is optional, also for a high residual risk', async ({ page }) => {
  await mockRa(page)
  await page.goto('/ra/manage/1?tab=hazards&hazard=H28')
  await expect(page.getByRole('button', { name: 'Type of hazard', exact: true })).toContainText('28 - Peretasan Sistem Komputer', { timeout: 60_000 })
  await expect(page.getByText('High', { exact: true }).filter({ visible: true }).first()).toBeVisible()
  await expect(page.getByText('Optional. A high residual risk is followed up through CIM.')).toBeVisible()
  await expect(page.getByText(/needs an action plan/)).toHaveCount(0)
  await expect(page.getByText('Still needed for this hazard')).toHaveCount(0)
})

test('the questionnaire guide opens the Lampiran tables', async ({ page }) => {
  await mockRa(page)
  await page.goto('/ra/manage/1?tab=hazards')
  await page.getByRole('button', { name: 'How to fill in the questionnaire' }).click({ timeout: 60_000 })
  const dialog = page.getByRole('dialog', { name: 'How to fill in the questionnaire' })
  await expect(dialog.getByRole('tab')).toHaveText(['Historical', 'Probability', 'Impact', 'Mitigation'])
  await expect(dialog.getByRole('tab', { name: 'Historical' })).toHaveAttribute('aria-selected', 'true')
  await expect(dialog.getByRole('cell', { name: 'Once in the past 10 years' })).toBeVisible()
  await dialog.getByRole('tab', { name: 'Probability' }).click()
  await expect(dialog.getByRole('cell', { name: '5 (Almost certain)' })).toBeVisible()
  await dialog.getByRole('tab', { name: 'Impact' }).click()
  await expect(dialog.getByRole('columnheader', { name: 'Infrastructure impact' })).toBeVisible()
  await expect(dialog.getByRole('cell', { name: '5 (Critical)' })).toBeVisible()
  await expect(dialog.getByRole('cell', { name: /Rp 3.5 billion or more/ })).toBeVisible()
  await dialog.getByRole('tab', { name: 'Mitigation' }).click()
  await expect(dialog.getByRole('rowheader', { name: 'KEY PERSONNEL /LOSS OF PEOPLE' })).toBeVisible()
  await expect(dialog.getByText(/^Replacement staff are available/)).toBeVisible()
  await dialog.getByRole('button', { name: 'Close' }).last().click()
  await expect(dialog).toHaveCount(0)
})

test('marking a hazard not applicable rates it N/A', async ({ page }) => {
  await mockRa(page)
  await page.goto('/ra/manage/1?tab=hazards&hazard=H06')
  await expect(page.getByRole('button', { name: 'Type of hazard', exact: true })).toContainText('6 - Cuaca Ekstream', { timeout: 60_000 })
  await page.getByRole('button', { name: 'Mark as not applicable' }).click()
  await expect(page.getByText('N/A - Not applicable').first()).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Probability rating' })).toHaveValue('N/A')
  await expect(page.getByText('Not applicable', { exact: true }).first()).toBeVisible()
})

test('leaving a tab with unsaved ratings asks first', async ({ page }) => {
  await mockRa(page)
  await page.goto('/ra/manage/1?tab=hazards&hazard=H01')
  await expect(page.getByRole('button', { name: 'Type of hazard', exact: true })).toContainText('1 - Banjir/ Banjir Bandang', { timeout: 60_000 })
  await page.getByRole('button', { name: 'Mark as not applicable' }).click()
  // Back on the table the edit is kept, marked as unsaved.
  await page.getByRole('button', { name: 'Back to the hazards' }).click()
  await expect(page.getByText('1 hazard has unsaved changes')).toBeVisible()
  await page.getByRole('tab', { name: 'Result and sign-off' }).click()
  await expect(page.getByRole('dialog', { name: 'Discard unsaved changes?' })).toBeVisible()
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page).toHaveURL(/tab=hazards/)
})

test('the Risk Summary counts hazards by level and compares gross and residual in one table', async ({ page }) => {
  await mockRa(page)
  await page.goto('/ra/manage/1?tab=summary')
  await expect(page.getByRole('tab', { name: 'Result and sign-off' })).toHaveAttribute('aria-selected', 'true', { timeout: 60_000 })
  await expect(page.getByRole('heading', { name: 'Risk Summary' })).toBeVisible()
  const note = page.getByTestId('cim-note')
  // English only, titled Risk Summary (no colon).
  await expect(note).toContainText('Risk Summary')
  await expect(note).toContainText('All threats with a Residual Risk above "Medium"')
  await expect(note).not.toContainText('Semua Ancaman')
  await expect(note).not.toContainText('Risk Summary:')
  await expect(page.getByText('Follow up high residual risks through CIM')).toHaveCount(0)
  await expect(page.getByText(/\d × \d/)).toHaveCount(0)

  // High is open: its hazard opens on the Hazards tab.
  await expect(page.getByRole('button', { name: 'High: 1 hazard' })).toHaveAttribute('aria-expanded', 'true')
  // Each hazard shows its existing mitigation measures, not the CIM reference or action plan.
  await expect(page.getByRole('columnheader', { name: 'Existing mitigation measures' })).toBeVisible()
  await expect(page.getByRole('columnheader', { name: 'CIM ref. no.' })).toHaveCount(0)
  await expect(page.getByRole('columnheader', { name: 'Action plan' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Peretasan Sistem Komputer' }).click()
  await expect(page).toHaveURL(/tab=hazards&hazard=H28/)
  await expect(page.getByRole('button', { name: 'Type of hazard', exact: true })).toContainText('28 - Peretasan Sistem Komputer')

  await page.getByRole('tab', { name: 'Result and sign-off' }).click()
  // The Risk Assessment Matrix: gross and residual risk in one table.
  await expect(page.getByRole('heading', { name: 'Risk Assessment Matrix' })).toBeVisible()
  await page.getByRole('button', { name: 'Show the risk assessment matrix table' }).click()
  const matrix = page.getByRole('table', { name: 'Risk assessment matrix' })
  await expect(matrix.getByRole('columnheader', { name: 'Gross risk' })).toBeVisible()
  await expect(matrix.getByRole('columnheader', { name: 'Residual risk' })).toBeVisible()
  const quake = matrix.getByRole('row', { name: /Gempa Bumi/ })
  // Gross probability, impact and level, then the residual ones; no change column.
  await expect(quake.getByRole('cell').nth(0)).toHaveText('3')
  await expect(quake.getByRole('cell').nth(1)).toHaveText('4')
  await expect(quake.getByRole('cell').nth(2)).toHaveText('High')
  await expect(quake.getByRole('cell')).toHaveCount(6)
  await expect(matrix.getByRole('columnheader', { name: 'Change' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Hide the risk assessment matrix table' })).toHaveAttribute('aria-expanded', 'true')
})

test('buildings have no Delete button: a building is made inactive instead', async ({ page }) => {
  const log = await mockRa(page)
  await page.goto('/admin/buildings')
  await expect(page.getByText('Griya CIMB Niaga 2')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('button', { name: /^Delete/ })).toHaveCount(0)
  await page.goto('/admin/buildings/1')
  await expect(page.getByRole('heading', { name: 'Griya CIMB Niaga 2' })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('button', { name: /^Delete/ })).toHaveCount(0)
  expect(log.deletedLocations).toEqual([])
})

test('as SCCA, Save is in the top bar for the open tab, beside View report; no Delete', async ({ page }) => {
  await mockRa(page)
  await page.goto('/ra/manage/1')
  await expect(page.locator('p', { hasText: 'Griya CIMB Niaga 2 · 2025' })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('button', { name: /^Delete/ })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'View report' })).toHaveAttribute('href', '/ra/manage/1/report')
  // One Save per tab, in the top bar: enabled once something changed.
  const save = page.getByRole('button', { name: 'Save assessment' })
  await expect(save).toBeDisabled()
  await page.getByRole('textbox', { name: 'LIC mobile number' }).fill('0812-0000-1111')
  await expect(page.getByText('Unsaved changes')).toBeVisible()
  const sent = page.waitForRequest((request) => request.method() === 'PUT' && /\/api\/ra\/assessments\/1$/.test(request.url()))
  await save.click()
  expect((await sent).postDataJSON()).toMatchObject({ lic_phone: '0812-0000-1111' })
  await expect(page.getByText('Assessment saved').first()).toBeVisible()
  await page.getByRole('tab', { name: 'Hazards' }).click()
  await expect(page.getByRole('button', { name: 'Save ratings', exact: true })).toBeDisabled()
  await page.getByRole('tab', { name: 'Occupants' }).click()
  await expect(page.getByRole('button', { name: /^Save (assessment|ratings|signers)/ })).toHaveCount(0)
  await page.getByRole('tab', { name: 'Result and sign-off' }).click()
  await expect(page.getByRole('button', { name: 'Save signers' })).toBeDisabled()
})

test('changed signers are saved before the RA can be submitted', async ({ page }) => {
  const log = await mockRa(page, { ready: true })
  await page.goto('/ra/manage/1?tab=signoff')
  const submit = page.getByRole('button', { name: 'Submit for approval' })
  await expect(submit).toBeEnabled({ timeout: 60_000 })
  const step = page.getByRole('listitem').filter({ hasText: 'Step 2 of 4' })
  await step.getByRole('combobox').or(step.getByRole('button').first()).first().click()
  await page.getByRole('option', { name: /Budi Hartono/ }).click()
  await expect(submit).toBeDisabled()
  await expect(page.getByTestId('ra-save-signers-first')).toHaveText('Save the signers before you submit.')
  await page.getByRole('button', { name: 'Save signers' }).click()
  await expect(page.getByText('Signers saved').first()).toBeVisible()
  await expect(page.getByTestId('ra-save-signers-first')).toHaveCount(0)
  await expect(submit).toBeEnabled()
  await submit.click()
  await page.getByRole('dialog', { name: 'Submit for approval?' }).getByRole('button', { name: 'Submit for approval' }).click()
  await expect(page.getByText('Submitted for approval').first()).toBeVisible()
  expect(log.signoff.map((row) => row[0])).toEqual(['signers', 'submit'])
})

test('View report shows the RA like SCCA\'s report, and prints it', async ({ page }) => {
  await mockRa(page)
  await page.addInitScript(() => {
    const counter = window as unknown as { printed?: number }
    window.print = () => {
      counter.printed = (counter.printed ?? 0) + 1
    }
  })
  await page.goto('/ra/monitoring/1')
  await page.getByRole('link', { name: 'View report' }).click({ timeout: 60_000 })
  await expect(page).toHaveURL(/\/ra\/monitoring\/1\/report$/)
  for (const name of ['Details', 'Hazards', 'Risk Summary', 'Sign-off']) {
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
  }
  await expect(page.getByTestId('ra-report-hazards')).toContainText('Banjir/ Banjir Bandang')
  // No column heading runs into the next one, on screen or printed (the table scrolls instead),
  // and the report prints in landscape only.
  const overlaps = () => page.getByTestId('ra-report-hazards').locator('thead th').evaluateAll((cells) =>
    cells.filter((cell) => {
      const range = document.createRange()
      range.selectNodeContents(cell)
      return range.getBoundingClientRect().right > cell.getBoundingClientRect().right + 0.5
    }).map((cell) => cell.textContent?.trim()))
  expect(await overlaps()).toEqual([])
  await expect(page.locator('[data-print-landscape]')).toHaveCount(1)
  await page.emulateMedia({ media: 'print' })
  expect(await overlaps()).toEqual([])
  expect(await page.evaluate(() => getComputedStyle(document.body).getPropertyValue('page'))).toBe('landscape')
  await page.emulateMedia({ media: 'screen' })
  // As the Hazards tab: a Hazard group column, and a group filter for the screen.
  const hazards = page.getByTestId('ra-report-hazards')
  await expect(hazards.getByRole('columnheader', { name: 'Hazard group' })).toBeVisible()
  const visibleRows = () => hazards.locator('tbody tr').filter({ visible: true })
  await expect(visibleRows()).toHaveCount(33)
  await page.getByRole('combobox', { name: 'Hazard group' }).click()
  await page.getByRole('option', { name: 'Natural disasters' }).click()
  await expect(page.getByText('Showing 9 of 33 hazards')).toBeVisible()
  await expect(visibleRows()).toHaveCount(9)
  // Printed: every hazard, ten to a page.
  await page.emulateMedia({ media: 'print' })
  await expect(visibleRows()).toHaveCount(33)
  const breaks = await hazards.locator('tbody tr').evaluateAll((rows) =>
    rows.flatMap((row, index) => (getComputedStyle(row).breakAfter === 'page' ? [index + 1] : [])))
  expect(breaks).toEqual([10, 20, 30])
  await page.emulateMedia({ media: 'screen' })
  await expect(page.getByTestId('ra-report-signoff')).toContainText('Prepared by')
  await expect(page.getByTestId('ra-report-signoff')).toContainText('Legiran')
  // A draft has no downloads yet; Print is the page's main action.
  await expect(page.getByRole('button', { name: 'Download' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Print' }).click()
  expect(await page.evaluate(() => (window as unknown as { printed?: number }).printed)).toBe(1)
  // The crumbs lead back to the RA.
  await page.getByRole('link', { name: 'RA-2025-0001' }).click()
  await expect(page).toHaveURL(/\/ra\/monitoring\/1$/)
})

test('the occupants tab lists the divisions with their totals and both views', async ({ page }) => {
  await mockRa(page)
  await page.goto('/admin/buildings/1?tab=occupants')
  await expect(page.getByRole('heading', { name: 'Divisions in this building' })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByText('1.725', { exact: true })).toBeVisible()
  await expect(page.getByText('Showing 39 of 39 divisions')).toBeVisible()
  const table = page.getByRole('table').filter({ visible: true })
  await expect(table.getByRole('columnheader', { name: 'Directorate' })).toBeVisible()
  await expect(table.getByRole('columnheader', { name: 'Division' })).toBeVisible()

  await page.getByRole('tab', { name: 'Continuity strategy' }).click()
  await expect(table.getByRole('columnheader', { name: 'MTD' })).toBeVisible()
  await expect(table.getByRole('columnheader', { name: 'Critical rating' })).toBeVisible()
  await expect(table.getByRole('row', { name: /Application Access Management/ }).getByText('4 hours')).toBeVisible()

  await page.getByLabel('Search by division, directorate or floor').fill('credit documentation')
  await expect(page.getByText('Showing 1 of 39 divisions')).toBeVisible()
})

test('adding a division takes its MTD and critical rating from the division list', async ({ page }) => {
  const log = await mockRa(page)
  await page.goto('/admin/buildings/1?tab=occupants')
  await expect(page.getByRole('heading', { name: 'Divisions in this building' })).toBeVisible({ timeout: 60_000 })
  await page.getByRole('button', { name: 'Add division' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add division' })
  await dialog.getByRole('button', { name: 'Division name' }).click()
  await page.getByRole('option', { name: 'Human Resources' }).click()
  // Read-only, from the division: set in RA configuration.
  await expect(dialog.getByRole('textbox', { name: 'MTD' })).toHaveValue('24-48 hours')
  await expect(dialog.getByRole('textbox', { name: 'MTD' })).toBeDisabled()
  await expect(dialog.getByRole('textbox', { name: 'Critical rating' })).toHaveValue('Necessary')
  // Radio buttons became dropdowns.
  await expect(dialog.getByRole('radio')).toHaveCount(0)
  await dialog.getByLabel('Has a BCP', { exact: true }).click()
  await page.getByRole('option', { name: 'Yes' }).click()
  await dialog.getByRole('spinbutton', { name: 'Employees', exact: true }).fill('12')
  // No disability, pregnant or due date fields (BCM, Dec 2026).
  for (const name of ['Employees with a disability', 'Pregnant employees', 'Due dates']) {
    await expect(dialog.getByLabel(name)).toHaveCount(0)
  }
  await dialog.getByRole('button', { name: 'Add division' }).click()
  await expect(page.getByText('Division added').first()).toBeVisible()
  const sent = log.lists.occupants?.[0]?.occupants as Record<string, unknown>[]
  expect(sent).toHaveLength(40)
  expect(sent.at(-1)).toMatchObject({ division_id: 102, unit_name: 'Human Resources', mtd: '24-48 hours', employee_count: 12, has_bcp: true })
  expect(Object.keys(sent[0]!)).not.toContain('critical_rating')
  expect(Object.keys(sent.at(-1)!)).not.toContain('pregnant_count')
})

test('a division that is not listed is not added from the building: BCM adds it in a draft', async ({ page }) => {
  const log = await mockRa(page)
  await page.goto('/admin/buildings/1?tab=occupants')
  await page.getByRole('button', { name: 'Add division' }).click({ timeout: 60_000 })
  const dialog = page.getByRole('dialog', { name: 'Add division' })
  await expect(dialog.getByText('BCM adds divisions in RA configuration.', { exact: false })).toBeVisible()
  await dialog.getByRole('button', { name: 'Division name' }).click()
  await page.keyboard.type('Treasury Operations')
  await expect(page.getByRole('option', { name: /Treasury Operations/ })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await dialog.getByRole('button', { name: 'Add division' }).click()
  await expect(dialog.getByText('Pick the division.')).toBeVisible()
  expect(log.lists.occupants).toBeUndefined()
})

test('the recovery team writes a role once for its people, takes notes and needs the role, name and mobile', async ({ page }) => {
  const log = await mockRa(page)
  await page.goto('/admin/buildings/1?tab=team')
  await expect(page.getByRole('heading', { name: 'Damage Assessment Team (DAT)' })).toBeVisible({ timeout: 60_000 })
  // As in the workbook: SPAPM is written once, above its two people.
  const spapm = page.getByRole('region', { name: 'Role 1, Damage Assessment Team (DAT)' })
  await expect(spapm.getByRole('textbox', { name: 'Role 1, Damage Assessment Team (DAT)' })).toHaveValue('SPAPM')
  await expect(spapm.getByRole('button', { name: /^Name,/ })).toHaveCount(2)
  // Security has a note instead of a person.
  const security = page.getByRole('region', { name: 'Role 6, Emergency Response Team (ERT)' })
  await expect(security.getByRole('button', { name: /^Name,/ })).toHaveText('(Sesuai Shift)')

  await page.getByRole('button', { name: 'Add role to Core Support Team' }).click()
  await typeName(page, 'Name, Core Support Team role 4 row 1', 'Dewi')
  await page.getByRole('button', { name: 'Save recovery team' }).click()
  await expect(page.getByText('Enter the role, or remove it.')).toBeVisible()
  expect(log.lists['recovery-team']).toBeUndefined()

  await expect(page.getByText('Enter the mobile, or remove this row.')).toBeVisible()
  await page.getByRole('textbox', { name: 'Role 4, Core Support Team' }).fill('Legal')
  // The mobile can be a note too.
  await page.getByRole('textbox', { name: 'Mobile, Core Support Team role 4 row 1' }).fill('Sesuai dokumen BCP masing-masing')
  await page.getByRole('button', { name: 'Add member for role 4, Core Support Team' }).click()
  await page.getByRole('textbox', { name: 'Mobile, Core Support Team role 4 row 2' }).fill('Ext. 2101')
  await page.getByRole('button', { name: 'Save recovery team' }).click()
  await expect(page.getByText('Enter the name, or remove this row.')).toBeVisible()
  await typeName(page, 'Name, Core Support Team role 4 row 2', '(Sesuai jadwal piket)')
  await page.getByRole('button', { name: 'Save recovery team' }).click()
  await expect(page.getByText('Recovery team saved').first()).toBeVisible()
  const members = log.lists['recovery-team']?.[0]?.members as Record<string, unknown>[]
  expect(members).toHaveLength(27)
  expect(members.slice(-2)).toEqual([
    { team: 'core_support_team', role: 'Legal', name: 'Dewi', mobile: 'Sesuai dokumen BCP masing-masing', home_phone: null },
    { team: 'core_support_team', role: 'Legal', name: '(Sesuai jadwal piket)', mobile: 'Ext. 2101', home_phone: null },
  ])
  expect(members.filter((member) => member.role === 'SPAPM' && member.team === 'damage_assessment_team')).toHaveLength(2)
})

test('the call tree writes a caller once for everyone they call and takes notes', async ({ page }) => {
  const log = await mockRa(page)
  await page.goto('/admin/buildings/1?tab=calltree')
  await expect(page.getByRole('heading', { name: 'Level 3 call tree' })).toBeVisible({ timeout: 60_000 })
  // Level 1 has one caller for its ten contacts, written once.
  const first = page.getByRole('region', { name: 'Caller 1, Level 1 call tree' })
  await expect(first.getByRole('textbox', { name: 'Caller 1, Level 1 call tree' })).toHaveValue('Albert Suhandinata / Crispina Arumardi (Alt.)')
  await expect(first.getByRole('button', { name: /^Contact,/ })).toHaveCount(10)
  await expect(page.getByRole('region', { name: /, Level 1 call tree$/ })).toHaveCount(1)
  await page.getByRole('button', { name: 'Remove Level 1 call tree caller 1 row 1', exact: true }).click()

  // A note as the contact and the mobile, under the Core Support Team caller of level 3.
  await page.getByRole('button', { name: 'Add contact for caller 3, Level 3 call tree' }).click()
  await typeName(page, 'Contact, Level 3 call tree caller 3 row 7', 'Pihak Internal (diluar gedung)')
  await page.getByRole('textbox', { name: 'Division or role, Level 3 call tree caller 3 row 7' }).fill('(Jika ada)')
  await page.getByRole('button', { name: 'Save call tree' }).click()
  await expect(page.getByText('Enter the mobile, or remove this row.')).toBeVisible()
  expect(log.lists['call-tree']).toBeUndefined()
  await page.getByRole('textbox', { name: 'Mobile, Level 3 call tree caller 3 row 7' }).fill('(Jika ada)')
  // A caller with no one to call is refused.
  await page.getByRole('button', { name: 'Add caller to Level 2 call tree' }).click()
  await page.getByRole('textbox', { name: 'Caller 5, Level 2 call tree' }).fill('BCM')
  await page.getByRole('button', { name: 'Remove Level 2 call tree caller 5 row 1' }).click()
  await page.getByRole('button', { name: 'Save call tree' }).click()
  await expect(page.getByText('Add a contact for this caller, or remove it.')).toBeVisible()
  await page.getByRole('button', { name: 'Remove caller 5, Level 2 call tree' }).click()

  await page.getByRole('button', { name: 'Save call tree' }).click()
  await expect(page.getByText('Call tree saved').first()).toBeVisible()
  const entries = log.lists['call-tree']?.[0]?.entries as Record<string, unknown>[]
  expect(entries).toHaveLength(39)
  expect(entries[0]).toMatchObject({ level: 1, caller: 'Albert Suhandinata / Crispina Arumardi (Alt.)', contact_name: 'D-1 Level TAJINDRA PAL SINGH' })
  const levelThree = entries.filter((entry) => entry.level === 3)
  expect(levelThree).toHaveLength(18)
  expect(levelThree.filter((entry) => entry.caller === 'Core Support Team').at(-1)).toEqual({
    level: 3, caller: 'Core Support Team', contact_name: 'Pihak Internal (diluar gedung)', division: '(Jika ada)', mobile: '(Jika ada)', home_phone: null,
  })
})

test('the recovery team and call tree tabs open their charts, also without edit rights', async ({ page }) => {
  await mockRa(page, { permissions: ['sites.access', 'sites.master', 'ra.access'] })
  await page.goto('/admin/buildings/1?tab=team')
  await expect(page.getByRole('heading', { name: 'Damage Assessment Team (DAT)' })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('button', { name: 'Save recovery team' })).toBeDisabled()
  await page.getByRole('button', { name: 'View structure chart' }).click()
  const dialog = page.getByRole('dialog', { name: 'Recovery team structure (RA HO)' })
  const chart = dialog.getByRole('img', { name: /^Recovery team structure:/ })
  await expect(chart).toBeVisible()
  await expect(chart).toHaveAttribute('src', '/api/ra/diagrams/recovery_team?kind=head_office')
  await expect(dialog.getByRole('link', { name: 'Open full size' })).toHaveAttribute('href', '/api/ra/diagrams/recovery_team?kind=head_office')
  await expect(dialog.getByText('Set by BCM in Administration > RA configuration > Team diagrams.')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)

  await page.getByRole('tab', { name: 'Call tree' }).click()
  await page.getByRole('button', { name: 'View call tree chart' }).click()
  await expect(page.getByRole('dialog', { name: 'Location call tree (RA HO)' }).getByRole('img', { name: /^Location call tree:/ }))
    .toHaveAttribute('src', '/api/ra/diagrams/call_tree?kind=head_office')
})

test('adding a location opens its profile, starting with the emergency contacts', async ({ page }) => {
  const log = await mockRa(page)
  await page.goto('/admin/buildings')
  await expect(page.getByRole('link', { name: 'Griya CIMB Niaga 2' }).first()).toBeVisible({ timeout: 60_000 })
  await page.getByRole('link', { name: 'Input building data' }).click()
  await expect(page).toHaveURL(/\/masterdata\/masterbuilding\/new$/)
  await expect(page.getByRole('heading', { name: 'Building Data Entry' })).toBeVisible()
  await page.getByRole('button', { name: 'Add head office' }).click()
  await expect(page.getByText('Enter the building name.')).toBeVisible()
  await page.getByRole('textbox', { name: /Building name/ }).fill('Menara CIMB Niaga')
  // A head office building has a Region Description too, in its own words.
  await expect(page.getByRole('textbox', { name: 'Region Description' })).toBeVisible()
  await expect(page.getByText('In the building\'s own words. Optional.')).toBeVisible()
  await expect(page.getByText('Enter the building name.')).toHaveCount(0)
  await fillAddress(page)
  // Its organization, as SCCA's application owner: picked from the user master's values.
  await expect(page.getByRole('heading', { name: 'Organization' })).toBeVisible()
  await page.getByLabel('Directorate', { exact: true }).click()
  await page.getByRole('option', { name: 'OPS' }).click()
  await page.getByLabel('Sub Directorate (region)', { exact: true }).click()
  await page.getByRole('option', { name: 'Ops Support' }).click()
  await page.getByLabel('Group (area)', { exact: true }).click()
  await page.getByRole('option', { name: 'Building Management' }).click()
  await expect(page.getByLabel('Organization level', { exact: true })).toHaveCount(0)
  // Division and Department are no longer asked.
  await expect(page.getByLabel('Department', { exact: true })).toHaveCount(0)
  await expect(page.getByLabel('Division', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Add head office' }).click()
  await expect(page).toHaveURL(/\/masterdata\/masterbuilding\/3\?tab=contacts$/)

  // A new building waits for approval.
  await expect(page.getByTestId('approval-banner')).toContainText('Waiting for approval. Test User added this head office')
  await expect(page.getByText('Waiting for approval', { exact: true }).first()).toBeVisible()

  // Every contact field is required.
  await page.getByRole('button', { name: 'Add police station' }).click()
  await page.getByPlaceholder('Name').last().fill('Polsek Setiabudi')
  await page.getByRole('button', { name: 'Save contacts' }).click()
  await expect(page.getByText('Every contact needs all of its details.')).toBeVisible()
  await expect(page.getByText('Required.')).toHaveCount(2)
  expect(log.lists.contacts).toBeUndefined()
  await page.getByRole('textbox', { name: 'Phone' }).last().fill('(021) 520 0110')
  await page.getByRole('textbox', { name: 'Address' }).last().fill('Jl. Setiabudi Raya')
  await page.getByRole('button', { name: 'Save contacts' }).click()
  await expect(page.getByText('Contacts saved').first()).toBeVisible()
  expect(log.lists.contacts?.[0]).toEqual({ contacts: [expect.objectContaining({ kind: 'police', name: 'Polsek Setiabudi', phone: '(021) 520 0110', address: 'Jl. Setiabudi Raya' })] })
  expect(log.created[0]).toMatchObject({ kind: 'head_office', province: 'DKI Jakarta', city: 'Jakarta Selatan', district: 'Setiabudi', zip_code: '12920', directorate: 'OPS', org_group: 'Building Management' })
  expect(log.created[0]).not.toHaveProperty('department')
})

test('the location page lists its assessments and edits its details', async ({ page }) => {
  await mockRa(page)
  await page.goto('/admin/buildings/1')
  await expect(page.getByText('39 divisions · 1.725 employees · 1 assessment')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('link', { name: 'RA-2025-0001' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'New assessment' })).toHaveAttribute('href', '/ra/manage/new?location_id=1')
  const request = page.waitForRequest((r) => r.url().endsWith('/api/ra/locations/1') && r.method() === 'PUT')
  await page.getByRole('textbox', { name: /^Address/ }).fill('Jl. Wahid Hasyim, Bintaro')
  await expect(page.getByLabel('Type of building', { exact: true })).toBeDisabled()
  await page.getByRole('button', { name: 'Save head office' }).click()
  expect((await request).postDataJSON()).toMatchObject({ address: 'Jl. Wahid Hasyim, Bintaro', is_active: true })
})

test('Building details asks whether a Hyspace is available, then its floor and capacity', async ({ page }) => {
  await mockRa(page)
  await page.goto('/admin/buildings/1')
  const hyspace = page.getByRole('combobox', { name: 'Hyspace Available?' })
  await expect(hyspace).toContainText('No', { timeout: 60_000 })
  await expect(page.getByRole('textbox', { name: /Hyspace floor/ })).toHaveCount(0)
  await hyspace.click()
  await page.getByRole('option', { name: 'Yes', exact: true }).click()
  await page.getByRole('button', { name: 'Save head office' }).click()
  await expect(page.getByText('Enter the Hyspace floor.')).toBeVisible()
  await expect(page.getByText('Enter the Hyspace capacity, 1 or more.')).toBeVisible()
  await page.getByRole('textbox', { name: /Hyspace floor/ }).fill('Lantai 12')
  await page.getByRole('spinbutton', { name: /Hyspace Capacity/ }).fill('40')
  await page.getByRole('spinbutton', { name: /Hyspace Capacity/ }).blur()
  const saved = page.waitForRequest((r) => r.url().endsWith('/api/ra/locations/1') && r.method() === 'PUT')
  await page.getByRole('button', { name: 'Save head office' }).click()
  expect((await saved).postDataJSON()).toMatchObject({ hyspace_available: true, hyspace_floor: 'Lantai 12', hyspace_capacity: 40 })
  // No: the floor and capacity go, and are cleared.
  await hyspace.click()
  await page.getByRole('option', { name: 'No', exact: true }).click()
  await expect(page.getByRole('textbox', { name: /Hyspace floor/ })).toHaveCount(0)
  const cleared = page.waitForRequest((r) => r.url().endsWith('/api/ra/locations/1') && r.method() === 'PUT')
  await page.getByRole('button', { name: 'Save head office' }).click()
  expect((await cleared).postDataJSON()).toMatchObject({ hyspace_available: false, hyspace_floor: null, hyspace_capacity: null })
})

test('the Details tab shows the building with one name, and edits it with the RA', async ({ page }) => {
  await mockRa(page)
  await page.goto('/ra/manage/1')
  const name = page.getByRole('textbox', { name: 'Head office name' })
  await expect(name).toHaveValue('Griya CIMB Niaga 2', { timeout: 60_000 })
  await expect(name).toBeDisabled()
  // One name only, and no Building or Organization headings; the code sits beside the name.
  await expect(page.getByRole('textbox', { name: /Building name/ })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Building', exact: true })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Organization', exact: true })).toHaveCount(0)
  await expect(page.getByRole('textbox', { name: 'Head office code' })).toBeVisible()
  const tabs = page.getByRole('main').getByRole('tablist')
  for (const label of ['Details', 'Location and contacts', 'Occupants', 'Recovery', 'Hazards', 'Result and sign-off']) {
    await expect(tabs.getByRole('tab', { name: new RegExp(`^${label}`) })).toBeVisible()
  }
  // Saved with the RA from the top bar.
  const capacity = page.getByRole('spinbutton', { name: 'On-site capacity' })
  await capacity.fill('250')
  await capacity.press('Tab')
  const request = page.waitForRequest((r) => r.method() === 'PUT' && r.url().endsWith('/api/ra/locations/1'))
  await page.getByRole('button', { name: 'Save assessment' }).click()
  expect((await request).postDataJSON()).toMatchObject({ onsite_capacity: 250 })
})

test('Manage shows a returned RA as Need revision, not Draft (as SCCA\'s)', async ({ page }) => {
  await mockRa(page)
  const returned = { ...SUMMARY, status: 'draft', is_returned: true, revision_state: 'need_revision', returned_comment: 'Rate H05 again.' }
  // Registered after mockRa, so it answers the list first.
  await page.route(/\/api\/ra\/assessments\?/, (route) =>
    route.fulfill({ json: { items: [returned], page: 1, per_page: 25, total: 1, pages: 1 } }),
  )
  await page.goto('/ra/manage')
  const row = page.getByRole('row', { name: /RA-2025-0001/ })
  await expect(row).toContainText('Need revision', { timeout: 60_000 })
  await expect(row).not.toContainText('Draft')
  await expect(row).not.toContainText('Returned')
})

test('Manage shows a generated annual review of the directorate read-only, with what it renews', async ({ page }) => {
  await mockRa(page)
  const generated = {
    ...SUMMARY,
    reason: 'annual_review',
    my_role: 'directorate',
    next_step: 'Rate all 33 hazards',
    renewal_of: { id: 3, ref_no: 'RA-2025-0003', status: 'approved', can_open: false },
  }
  await page.route(/\/api\/ra\/assessments\?/, (route) =>
    route.fulfill({ json: { items: [generated], page: 1, per_page: 25, total: 1, pages: 1 } }),
  )
  await page.goto('/ra/manage')
  const row = page.getByRole('row', { name: /RA-2025-0001/ })
  await expect(row.getByText('Directorate (view)')).toBeVisible({ timeout: 60_000 })
  // The final RA it renews isn't the user's to open, so it isn't a link.
  await expect(row.getByText('RA-2025-0003')).toBeVisible()
  await expect(row.getByRole('link', { name: 'RA-2025-0003' })).toHaveCount(0)
})

test('Manage has New assessment in the top bar', async ({ page }) => {
  await mockRa(page)
  await page.goto('/ra/manage')
  await expect(page.getByRole('link', { name: 'Griya CIMB Niaga 2' })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('link', { name: 'View buildings' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'New assessment' })).toHaveAttribute('href', '/ra/manage/new')
  // In the top bar next to the bell, not in the table's toolbar.
  const main = page.getByRole('main')
  await expect(main.getByRole('link', { name: 'New assessment' })).toHaveCount(0)
  const button = await page.getByRole('link', { name: 'New assessment' }).boundingBox()
  expect(button!.y + button!.height).toBeLessThanOrEqual((await main.boundingBox())!.y)
})

test('on the hazard page, the group and type of hazard are picked from dropdowns', async ({ page }) => {
  await mockRa(page)
  await page.goto('/ra/manage/1?tab=hazards&hazard=H03')
  const type = page.getByRole('button', { name: 'Type of hazard', exact: true })
  await expect(type).toContainText('3 - Gempa Bumi', { timeout: 60_000 })
  const group = page.getByLabel('Hazard group name', { exact: true })
  await expect(group).toContainText('Natural disasters')
  // The free text boxes take up to 3,000 characters, with a counter.
  for (const name of [/^Existing mitigation measures/, /^Action plan/]) {
    await expect(page.getByRole('textbox', { name })).toHaveAttribute('maxlength', '3000')
  }
  await expect(page.getByText(/^\d+\/3,?000$/).first()).toBeVisible()
  // No CIM ref. no. on a hazard.
  await expect(page.getByRole('textbox', { name: /^CIM ref\. no\./ })).toHaveCount(0)

  await group.click()
  await page.getByRole('option', { name: 'Security threats' }).click()
  await expect(type).toContainText('14 - Kebakaran')
  await type.click()
  await page.getByRole('option', { name: '21 - Terorisme' }).click()
  await expect(page).toHaveURL(/hazard=H21/)
  // Next hazard crosses into the next group, and opens it at the top of the page.
  const next = page.getByRole('button', { name: 'Next hazard' })
  await next.scrollIntoViewIfNeeded()
  await expect(type).not.toBeInViewport()
  await next.click()
  await expect(type).toContainText('22 - Gangguan pasokan listrik')
  await expect(group).toContainText('Infrastructure')
  await expect(type).toBeInViewport()
  // So does Previous hazard.
  const previous = page.getByRole('button', { name: 'Previous hazard' })
  await previous.scrollIntoViewIfNeeded()
  await previous.click()
  await expect(type).toContainText('21 - Terorisme')
  await expect(type).toBeInViewport()
})

test('the location incident team is required', async ({ page }) => {
  await mockRa(page)
  await page.goto('/ra/manage/1')
  await expect(page.getByLabel('LIC: Location incident coordinator (LIC)')).toHaveValue('Legiran', { timeout: 60_000 })
  await expect(page.getByText(/Signs as/)).toHaveCount(0)
  const phone = page.getByRole('textbox', { name: 'LIC mobile number' })
  await expect(phone).toHaveValue('081312262739')
  let saved = false
  page.on('request', (r) => {
    if (r.method() === 'PUT' && r.url().endsWith('/api/ra/assessments/1')) saved = true
  })
  await phone.fill('')
  await page.getByRole('button', { name: 'Save assessment' }).click()
  await expect(page.getByText('Enter the LIC mobile number.')).toBeVisible()
  // A mobile number is a phone number, never text (unlike the call tree's).
  await phone.fill('Sesuai dokumen BCP')
  await expect(page.getByText('Use digits only, e.g. 0813 1226 2739. Spaces, + ( ) and - are allowed.')).toBeVisible()
  await phone.fill('0812')
  await expect(page.getByText('A phone number has 8 to 15 digits, e.g. 0813 1226 2739.')).toBeVisible()
  await page.getByRole('button', { name: 'Save assessment' }).click()
  expect(saved).toBe(false)
  await phone.fill('+62 812-0000-1111')
  await expect(page.getByText('A phone number has 8 to 15 digits')).toHaveCount(0)
  await page.getByRole('button', { name: 'Save assessment' }).click()
  await expect.poll(() => saved).toBe(true)
})

test('the assessment date is picked from a calendar; the renewal follows it', async ({ page }) => {
  // The sample is a 2025 New building: picked in 2025, when it may still move within the year.
  await page.clock.setFixedTime(new Date('2025-12-31T05:00:00Z'))
  await mockRa(page)
  await page.goto('/ra/manage/1')
  const date = page.getByRole('button', { name: 'Assessment date' })
  await expect(date).toContainText('10 Mar 2025', { timeout: 60_000 })
  await expect(page.getByRole('heading', { name: 'Building details' })).toBeVisible({ timeout: 60_000 })
  // As SCCA's: who made the RA, read-only, under the assessment date.
  const assessor = page.getByRole('textbox', { name: /^LIC:/ })
  await expect(assessor).toHaveValue('Legiran')
  await expect(assessor).toBeDisabled()
  const dateBox = (await date.boundingBox())!
  const assessorBox = (await assessor.boundingBox())!
  expect(assessorBox.y).toBeGreaterThan(dateBox.y + dateBox.height)
  expect(Math.abs(assessorBox.x - dateBox.x)).toBeLessThan(2)
  await date.click()
  await page.getByRole('gridcell', { name: /17/ }).first().click()
  await expect(date).toContainText('17 Mar 2025')
  // Standard renewal is automatic; keep its hint and the date column's layout without a field.
  const renewal = page.getByRole('button', { name: /Renewal due date/ })
  await expect(renewal).toHaveCount(0)
  await expect(page.getByText(/Renewal due .*, one year after this assessment\./)).toBeVisible()
  const request = page.waitForRequest((r) => r.method() === 'PUT' && r.url().endsWith('/api/ra/assessments/1'))
  await page.getByRole('button', { name: 'Save assessment' }).click()
  const body = (await request).postDataJSON()
  expect(body).toMatchObject({ assessment_date: '2025-03-17', period_year: 2025, reason: 'new_building' })
  expect(body).not.toHaveProperty('due_date')
})

test('New assessment uses the configured renewal period and building data heading', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-03-10T05:00:00Z'))
  await mockRa(page, { renewalMonths: 18 })
  await page.goto('/ra/manage/new')
  await page.getByLabel('Reason for assessment').click({ timeout: 60_000 })
  await page.getByRole('option', { name: /New building/ }).click()

  await expect(page.getByRole('heading', { name: 'Building details' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'New Head office building' })).toHaveCount(0)
  await expect(page.getByText('Renewal is due 18 months after the assessment date.', { exact: true })).toBeVisible()
  const renewal = page.getByRole('button', { name: /Renewal due date/ })
  await expect(renewal).toHaveCount(0)
})

test('an assessment is dated from 1 January of this year to today, whatever its reason', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-06T05:00:00Z'))
  await mockRa(page)
  // On the Details tab: the 2025 New building moved to another 2025 date is refused (BCM, Dec 2026).
  await page.goto('/ra/manage/1')
  const date = page.getByRole('button', { name: 'Assessment date' })
  await expect(date).toContainText('10 Mar 2025', { timeout: 60_000 })
  await date.click()
  // The calendar opens on the saved date; its days are before this year, so none can be picked.
  await expect(page.getByRole('gridcell', { name: /17/ }).first()).toHaveAttribute('aria-disabled', 'true')
  await page.keyboard.press('Escape')

  // On New assessment, for every reason: the days after today can't be picked.
  await page.goto('/ra/manage/new')
  await page.getByLabel('Reason for assessment').click({ timeout: 60_000 })
  await page.getByRole('option', { name: /Annual review/ }).click()
  await page.getByRole('button', { name: 'Assessment date' }).click()
  await expect(page.locator('[role="gridcell"][data-disabled]').first()).toBeAttached()
  await expect(page.locator('[role="gridcell"]:not([data-disabled]):not([data-outside-view])').last()).toHaveText('6')
})

test('a draft on an older configuration version moves to the active one, as SCCA\'s', async ({ page }) => {
  const log = await mockRa(page, { oldVersion: true })
  await page.goto('/ra/manage/1')
  const note = page.getByTestId('move-version')
  await expect(note).toContainText('This draft uses 2025-r4. 2025-r5 is the active version.', { timeout: 60_000 })
  await note.getByRole('button', { name: 'Move to 2025-r5' }).click()
  const dialog = page.getByRole('dialog', { name: 'Move this draft to 2025-r5?' })
  await expect(dialog).toContainText('hazards and their descriptions')
  await dialog.getByRole('button', { name: 'Move to 2025-r5' }).click()
  await expect(page.getByText('Now on 2025-r5').first()).toBeVisible()
  await expect(page.getByText('Redo: Ratings of H33 (Kebakaran Besar).').first()).toBeVisible()
  await expect(note).toHaveCount(0)
  expect(log.workflow).toContain('move-version')

  // Monitoring only reads: no move there.
  await mockRa(page, { oldVersion: true })
  await page.goto('/ra/monitoring/1')
  await expect(page.getByText('Monitoring is read-only')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('move-version')).toHaveCount(0)
})

test('Monitoring splits returned RAs into Need revision and In revision', async ({ page }) => {
  await mockRa(page)
  await page.goto('/ra/monitoring')
  const need = page.getByRole('link', { name: /Need revision/ }).first()
  await expect(need).toContainText('Rejected by an approver; no change saved since', { timeout: 60_000 })
  await expect(need).toContainText('0')
  const card = page.getByRole('link', { name: /In revision/ }).first()
  await expect(card).toContainText('Rejected by an approver; revision in progress')
  await expect(card).toContainText('1')
  await card.click()
  await expect(page).toHaveURL(/tab=register/)
  await expect(page).toHaveURL(/state=in_revision/)
  const row = page.getByRole('table').getByRole('row', { name: /Griya CIMB Niaga 2/ })
  await expect(row.getByRole('link', { name: /: In revision$/ })).toBeVisible()
  // Both are in the Status filter, under Draft.
  await page.getByLabel('Status', { exact: true }).click()
  await expect(page.getByRole('option', { name: 'Draft: Need revision' })).toBeVisible()
  await expect(page.getByRole('option', { name: 'Draft: In revision' })).toBeVisible()
})

test('picking the LICOM from the users makes them the Reviewed by signer', async ({ page }) => {
  const log = await mockRa(page)
  await page.goto('/ra/manage/1')
  const licom = page.getByLabel('LICOM: Location incident commander (LICOM) / alternate')
  await expect(licom).toContainText('Budi Hartono', { timeout: 60_000 })
  await licom.click()
  await page.getByRole('option', { name: /Dewi Lestari/ }).click()
  // Picking someone else puts in their mobile number from the directory.
  await expect(page.getByRole('textbox', { name: 'LICOM mobile number' })).toHaveValue('0811-5555-6666')
  const request = page.waitForRequest((r) => r.method() === 'PUT' && r.url().endsWith('/api/ra/assessments/1'))
  await page.getByRole('button', { name: 'Save assessment' }).click()
  expect((await request).postDataJSON()).toMatchObject({ licom_user_id: 4, licom_phone: '0811-5555-6666' })
  expect(log.signoff).toEqual([])

  await page.getByRole('tab', { name: 'Result and sign-off' }).click()
  const reviewed = page.getByRole('listitem').filter({ hasText: 'Step 3 of 4' })
  await expect(reviewed.getByLabel('Signer: Reviewed by')).toContainText('Dewi Lestari')
  await expect(reviewed.getByLabel('Signer: Reviewed by')).toBeVisible()
  await expect(reviewed.getByText('The LICOM: change them on the Details tab.')).toBeVisible()
  // As SCCA's: the designation is a line under the signer, from the user directory.
  await expect(reviewed.getByText('Head of BCM', { exact: true })).toBeVisible()
})

test('a new assessment without an earlier cycle asks for the LICOM; the LIC is the assessor', async ({ page }) => {
  const log = await mockRa(page)
  await page.goto('/ra/manage/new?location_id=2')
  await expect(page.getByRole('heading', { name: 'Location incident team' })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('building-note')).toContainText('Pick the LICOM below.')
  // The LIC is the person making it, with the mobile number from their profile.
  await expect(page.getByLabel('LIC: Location incident coordinator (LIC)')).toHaveValue('Test User')
  await expect(page.getByRole('textbox', { name: 'LIC mobile number' })).toHaveValue('081312262739')
  await page.getByRole('button', { name: 'Create assessment' }).click()
  await expect(page.getByText('Choose the LICOM.')).toBeVisible()
  await expect(page.getByText('Enter the LICOM mobile number.')).toBeVisible()
  await expect(page.getByText('Choose the LIC.')).toHaveCount(0)
  // As SCCA's banner: each field's message under the summary.
  expect(log.created).toHaveLength(0)
})

test('the reason decides which buildings can be picked, as SCCA\'s reason decides the application', async ({ page }) => {
  await mockRa(page)
  await page.goto('/ra/manage/new')
  const reason = page.getByLabel('Reason for assessment')
  const building = page.getByRole('button', { name: /^Head office name\*?$/ })
  await reason.click({ timeout: 60_000 })
  await page.getByRole('option', { name: /New building/ }).click()
  // A new building is entered on this page, not picked.
  await expect(page.getByRole('heading', { name: 'Building details' })).toBeVisible()
  await expect(building).toHaveCount(0)
  await reason.click()
  await page.getByRole('option', { name: /Annual review/ }).click()
  await building.click()
  // Neither has a final RA to renew.
  await expect(page.getByRole('option', { name: /CIMB Niaga/ })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await reason.click()
  await page.getByRole('option', { name: /Structural change/ }).click()
  await building.click()
  // As SCCA's System change, a Structural change follows a final RA too.
  await expect(page.getByRole('option', { name: /CIMB Niaga/ })).toHaveCount(0)
})

test('as SCCA, a building with another RA open, or overdue for a Structural change, shows greyed out with why', async ({ page }) => {
  const open = 'RA-2026-0007 is already open for Griya CIMB Niaga 2.'
  const overdue = 'Griya CIMB Niaga 2\'s renewal is overdue: start an Annual review instead of a Structural change.'
  await mockRa(page, { scopeProblems: { annual_review: { 1: open }, structural_change: { 1: overdue } } })
  await griyaHasAFinalRa(page)
  await page.goto('/ra/manage/new')
  const reason = page.getByLabel('Reason for assessment')
  await reason.click({ timeout: 60_000 })
  await page.getByRole('option', { name: /Annual review/ }).click()
  await expect(page.getByText('Only head offices with a final RA to renew, while no other RA of it is open.')).toBeVisible()
  await page.getByRole('button', { name: /^Head office name\*?$/ }).click()
  const griya = page.getByRole('option', { name: /Griya CIMB Niaga 2/ })
  await expect(griya).toHaveAttribute('data-disabled', '')
  await expect(griya).toContainText(open)
  await page.keyboard.press('Escape')
  await reason.click()
  await page.getByRole('option', { name: /Structural change/ }).click()
  await page.getByRole('button', { name: /^Head office name\*?$/ }).click()
  await expect(griya).toHaveAttribute('data-disabled', '')
  await expect(griya).toContainText(overdue)
})

test('a building picked from its page that the rule refuses says why before saving', async ({ page }) => {
  const open = 'RA-2026-0007 is already open for Griya CIMB Niaga 2.'
  await mockRa(page, { scopeProblems: { annual_review: { 1: open } } })
  await griyaHasAFinalRa(page)
  await page.goto('/ra/manage/new?location_id=1')
  await page.getByLabel('Reason for assessment').click({ timeout: 60_000 })
  await page.getByRole('option', { name: /Annual review/ }).click()
  const note = page.getByTestId('building-note')
  await expect(note).toContainText('Annual review isn\'t possible for this head office')
  await expect(note).toContainText(`${open} Pick another head office or reason.`)
})

test('a reason the picked building doesn\'t fit asks first, then clears the building', async ({ page }) => {
  await mockRa(page)
  await griyaHasAFinalRa(page)
  await page.goto('/ra/manage/new')
  const reason = page.getByLabel('Reason for assessment')
  const building = page.getByRole('button', { name: /^Head office name\*?$/ })
  await reason.click({ timeout: 60_000 })
  await page.getByRole('option', { name: /Structural change/ }).click()
  await building.click()
  await page.getByRole('option', { name: /Griya CIMB Niaga 2/ }).click()
  await expect(page.getByTestId('building-note')).toBeVisible()

  await reason.click()
  await page.getByRole('option', { name: /New building/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Change the reason?' })
  await expect(dialog).toContainText('Griya CIMB Niaga 2 already has an RA, so it isn\'t a new head office. The head office you picked is cleared.')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  // Kept: the reason and the building.
  await expect(reason).toContainText('Structural change')
  await expect(building).toContainText('Griya CIMB Niaga 2')

  await reason.click()
  await page.getByRole('option', { name: /New building/ }).click()
  await page.getByRole('dialog', { name: 'Change the reason?' }).getByRole('button', { name: 'Change reason' }).click()
  await expect(reason).toContainText('New building')
  await expect(building).toHaveCount(0)
  await expect(page.getByTestId('building-note')).toHaveCount(0)
})

test('a new building is entered in full with its RA, and saved with it in one go', async ({ page }) => {
  const log = await mockRa(page)
  // The organization structure, and the region list down (the address is typed).
  await mockRaLookups(page, { wilayahDown: true, nearby: 'off' })
  await page.goto('/ra/manage/new')
  await page.getByLabel('Reason for assessment').click({ timeout: 60_000 })
  await page.getByRole('option', { name: /New building/ }).click()
  const tabs = page.getByRole('main').getByRole('tablist')
  for (const name of ['Details', 'Location and contacts', 'Occupants', 'Recovery']) {
    await expect(tabs.getByRole('tab', { name })).toBeEnabled()
  }
  // Hazards and Result and sign-off are not shown until the assessment exists.
  for (const name of ['Hazards', 'Result and sign-off']) {
    await expect(tabs.getByRole('tab', { name: new RegExp(`^${name}`) })).toHaveCount(0)
  }
  await expect(page.getByRole('button', { name: 'Add head office' })).toHaveCount(0)

  // Nothing is sent while the building's details are missing: the tab with the problem opens.
  await page.getByRole('tab', { name: 'Location and contacts' }).click()
  await page.getByRole('button', { name: 'Create assessment' }).click()
  await expect(tabs.getByRole('tab', { name: 'Details' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByText('Enter the building name.')).toBeVisible()
  expect(log.created).toHaveLength(0)

  await page.getByRole('textbox', { name: 'Head office name' }).fill('Menara Sentraya')
  await fillAddress(page)
  for (const [label, option] of [['Directorate', 'OPS'], ['Sub Directorate (region)', 'General Services'], ['Group (area)', 'Building Management']]) {
    await page.getByRole('button', { name: label, exact: true }).click()
    await page.getByRole('option', { name: option, exact: true }).click()
  }
  await page.getByRole('tab', { name: 'Location and contacts' }).click()
  await page.getByPlaceholder('-6.271633, 106.719358').fill('-6.2, 106.8')
  await page.getByRole('button', { name: 'Show on map' }).click()
  await page.getByRole('button', { name: 'Add police station' }).click()
  await page.getByPlaceholder('Name').fill('Polsek Menteng')

  await page.getByRole('tab', { name: 'Details' }).click()
  await page.getByLabel('LICOM: Location incident commander (LICOM) / alternate').click()
  await page.getByRole('option', { name: /Budi/ }).first().click()
  await page.getByRole('textbox', { name: 'LICOM mobile number' }).fill('081234567890')
  // An incomplete contact stops it too, on its own tab.
  await page.getByRole('button', { name: 'Create assessment' }).click()
  await expect(tabs.getByRole('tab', { name: 'Location and contacts' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByText('Required.').first()).toBeVisible()
  await page.getByRole('textbox', { name: /^Phone/ }).fill('110')
  await page.getByRole('textbox', { name: /^Address/ }).last().fill('Jl. Menteng')
  await page.getByRole('button', { name: 'Create assessment' }).click()
  // It asks first.
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Create assessment?')).toBeVisible()
  await expect(dialog).toContainText('Menara Sentraya is added as a new head office waiting for approval, with a draft RA.')
  expect(log.created).toHaveLength(0)
  await dialog.getByRole('button', { name: 'Create assessment' }).click()
  await expect(page).toHaveURL(/\/ra\/manage\/\d+$/)
  expect(log.created).toHaveLength(1)
  const body = log.created[0] as Record<string, unknown>
  expect(body.location).toMatchObject({ kind: 'head_office', name: 'Menara Sentraya', latitude: -6.2, longitude: 106.8, directorate: 'OPS', sub_directorate: 'General Services' })
  expect(body.contacts).toEqual([expect.objectContaining({ kind: 'police', name: 'Polsek Menteng', phone: '110', address: 'Jl. Menteng' })])
  expect(body).toMatchObject({ occupants: [], recovery_team: [], call_tree: [], licom_phone: '081234567890' })
  expect(body).not.toHaveProperty('location_id')
})

/** Building 1 with one RA in this year's period, as a draft or final. */
async function griyaHasAnRaThisYear(page: import('@playwright/test').Page, status: 'draft' | 'approved') {
  const year = new Date().getFullYear()
  await page.route('**/api/ra/locations/1', (route) => (route.request().method() === 'GET'
    ? route.fulfill({ json: { ...LOCATION, id: 1, assessments: [{ ...SUMMARY, ref_no: `RA-${year}-0005`, period_year: year, status }] } })
    : route.fallback()))
  return year
}

test('a building that already has an RA for the period says so on the date, before saving', async ({ page }) => {
  const log = await mockRa(page)
  const year = await griyaHasAnRaThisYear(page, 'draft')
  await page.goto('/ra/manage/new?location_id=1')
  await page.getByLabel('Reason for assessment').click({ timeout: 60_000 })
  await page.getByRole('option', { name: /Annual review/ }).click()
  await page.getByRole('button', { name: 'Create assessment' }).click()
  await expect(page.getByText(`This head office already has an RA for ${year} (RA-${year}-0005). Pick a date in another year, or open that RA.`, { exact: false }).first()).toBeVisible()
  expect(log.created).toHaveLength(0)
})

test('a structural change can follow a final RA in the same period', async ({ page }) => {
  await mockRa(page)
  await griyaHasAFinalRa(page)
  const year = await griyaHasAnRaThisYear(page, 'approved')
  await page.goto('/ra/manage/new?location_id=1')
  const reason = page.getByLabel('Reason for assessment')
  // Its RA is final: renewing it is the usual reason, but not in the same year.
  await expect(reason).toContainText('Annual review', { timeout: 60_000 })
  await expect(page.getByTestId('building-note')).toContainText(`Copied the assessment details from its last RA (RA-${year}-0005, 10 Mar 2025). Approvals start over. An annual review rates every hazard from scratch.`)
  await page.getByRole('button', { name: 'Create assessment' }).click()
  const taken = page.getByText(`This head office already has an RA for ${year} (RA-${year}-0005). Pick a date in another year, or open that RA. Only a structural change can follow a final RA in the same year.`)
  await expect(taken).toBeVisible()
  await reason.click()
  await page.getByRole('option', { name: /Structural change/ }).click()
  await page.getByRole('button', { name: 'Create assessment' }).click()
  await expect(taken).toHaveCount(0)
  await expect(page.getByText(/isn't final yet/)).toHaveCount(0)
  // What's left is the structural change's own renewal date.
  await expect(page.getByText('Enter the renewal due date. It can be sooner than one year.')).toBeVisible()
})

test('on the Details tab a reason the building doesn\'t fit is offered disabled', async ({ page }) => {
  const none = 'Griya CIMB Niaga 2 has no final RA yet.'
  await mockRa(page, { scopeProblems: { annual_review: { 1: none }, structural_change: { 1: none } } })
  await page.goto('/ra/manage/1')
  await page.getByLabel('Reason for assessment').click({ timeout: 60_000 })
  // Its only RA is this one: no final RA for an Annual review or a Structural change (the API's
  // reasons, as SCCA's); it is the building's first RA.
  for (const name of [/Annual review/, /Structural change/]) {
    await expect(page.getByRole('option', { name })).toHaveAttribute('data-disabled', '')
    await expect(page.getByRole('option', { name })).toContainText(none)
  }
  await expect(page.getByRole('option', { name: /New building/ })).not.toHaveAttribute('data-disabled', '')
})

test('signers are chosen per role; an incomplete assessment cannot be submitted', async ({ page }) => {
  const log = await mockRa(page)
  await page.goto('/ra/manage/1?tab=signoff')
  const checks = page.getByTestId('ra-approval-checks')
  await expect(checks).toContainText('to rate, or with open issues', { timeout: 60_000 })
  await expect(page.getByRole('button', { name: 'Submit for approval' })).toBeDisabled()
  // Prepared by and Reviewed by are the LIC and LICOM picked on the Details tab.
  await expect(checks.getByRole('listitem').filter({ hasText: /^Signer: / })).toHaveCount(2)
  const prepared = page.getByRole('listitem').filter({ hasText: 'Step 1 of 4' })
  await expect(prepared.getByLabel('Signer: Prepared by')).toContainText('Legiran')
  await expect(prepared.getByLabel('Signer: Prepared by')).toBeVisible()

  const step = page.getByRole('listitem').filter({ hasText: 'Step 2 of 4' })
  await step.getByRole('combobox').or(step.getByRole('button').first()).first().click()
  await page.getByRole('option', { name: /Rina Kartika/ }).click()
  // The designation is the signer's job title from the user directory, shown under them (as SCCA's).
  await expect(step.getByText('Head of Retail Operations', { exact: true })).toBeVisible()
  await expect(step.getByRole('textbox', { name: 'Designation' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Save signers' }).click()
  await expect(page.getByText('Signers saved').first()).toBeVisible()
  // Only the roles picked here are sent; the team's roles follow the Details tab.
  expect(log.signoff[0]?.[1]).toEqual({
    signoffs: [
      { role: 'acknowledged_by_unit', signer_id: 2 },
      { role: 'acknowledged_by_bcm', signer_id: null },
    ],
  })
  await expect(checks.getByRole('listitem').filter({ hasText: /^Signer: / })).toHaveCount(1)
})

test('the Sign-off tab follows the configured steps: fixed and optional steps', async ({ page }) => {
  const steps = SIGNOFF_STEPS.head_office.map((row) => ({ ...row }))
  // BCM sets a fixed signer for the BCM head; the unit's step is optional.
  Object.assign(steps[3]!, { signer_mode: 'fixed' })
  Object.assign(steps[1]!, { mandatory: false })
  const log = await mockRa(page, { steps })
  await page.goto('/ra/manage/1?tab=signoff')
  const checks = page.getByTestId('ra-approval-checks')
  await expect(checks).toContainText('to rate, or with open issues', { timeout: 60_000 })
  // Nothing else to pick: the LIC and LICOM sign theirs, the fixed signer is put on at Submit.
  await expect(checks.getByRole('listitem').filter({ hasText: /^Signer: / })).toHaveCount(0)
  const fixed = page.getByRole('listitem').filter({ hasText: 'Step 4 of 4' })
  await expect(fixed.getByLabel('Signer: Acknowledged by')).toBeVisible()
  await expect(fixed.getByText('Fixed signer, set by BCM in the RA configuration. It is applied at Submit.')).toBeVisible()
  const optional = page.getByRole('listitem').filter({ hasText: 'Step 2 of 4' })
  await expect(optional.getByText('Optional', { exact: true })).toBeVisible()
  await expect(optional.getByText('Optional. The step is skipped when no one signs it.')).toBeVisible()
  await optional.getByRole('combobox').or(optional.getByRole('button').first()).first().click()
  await page.getByRole('option', { name: /Rina Kartika/ }).click()
  await page.getByRole('button', { name: 'Save signers' }).click()
  await expect(page.getByText('Signers saved').first()).toBeVisible()
  // Only the chosen step is sent: not the team's, not the fixed one.
  expect(log.signoff[0]?.[1]).toEqual({ signoffs: [{ role: 'acknowledged_by_unit', signer_id: 2 }] })
})

test('submitting, approving and returning an assessment', async ({ page }) => {
  const log = await mockRa(page, { ready: true })
  await page.goto('/ra/manage/1?tab=signoff')
  // The statement (English only), under the Approval card.
  await expect(page.getByTestId('signoff-statement-en')).toContainText('I declare that the Risk Assessment', { timeout: 60_000 })
  await page.getByRole('button', { name: 'Submit for approval' }).click()
  await page.getByRole('dialog', { name: 'Submit for approval?' }).getByRole('button', { name: 'Submit for approval' }).click()
  await expect(page.getByTestId('ra-approval-status')).toContainText('Waiting for Prepared by Location Incident Coordinator (LIC)')
  // Submitted, it belongs in Approval for its signer: the page moves there and keeps the tab.
  await expect(page).toHaveURL(/\/ra\/approval\/1\?tab=result$/)
  await expect(page.getByText('In approval', { exact: true }).first()).toBeVisible()

  await page.getByRole('textbox', { name: 'Approval note' }).fill('Checked with the floor wardens.')
  await page.getByRole('button', { name: /^Approve/ }).click()
  await expect(page.getByText('Approval recorded').first()).toBeVisible()
  expect(log.signoff.at(-1)).toEqual(['approve', { comment: 'Checked with the floor wardens.' }])
  await expect(page.getByTestId('ra-approval-status')).toContainText('Waiting for Acknowledged by Unit Critical Business Function')
  // In Approval the decision panel is above the tabs, before the sign-off statement.
  const headings = (await page.getByRole('heading', { level: 2 }).allTextContents()).map((text) => text.trim())
  expect(headings.indexOf('Approval')).toBeLessThan(headings.indexOf('Risk assessment sign-off'))
  await expect(page.getByText('Checked with the floor wardens.').first()).toBeVisible()

  await page.getByRole('button', { name: 'Reject' }).click()
  await expect(page.getByText('Give a reason for the rejection.')).toBeVisible()
  await page.getByRole('textbox', { name: 'Approval note' }).fill('Floor wardens are out of date.')
  await page.getByRole('button', { name: 'Reject' }).click()
  await page.getByRole('dialog', { name: 'Reject this RA?' }).getByRole('button', { name: 'Reject' }).click()
  expect(log.signoff.at(-1)).toEqual(['return', { comment: 'Floor wardens are out of date.' }])
  // Back to draft in Manage, editable at once, as SCCA's (no Accept revision step).
  await expect(page).toHaveURL(/\/ra\/manage\/1\?tab=result$/)
  const banner = page.getByTestId('revision-banner')
  await expect(banner).toContainText('Need revision: rejected by Test User')
  await expect(banner).toContainText('Floor wardens are out of date.')
  await expect(banner.getByRole('button')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Submit for approval' })).toBeEnabled()
  // The first saved change to its content makes it In revision.
  await page.getByRole('tab', { name: 'Details' }).first().click()
  await page.getByRole('textbox', { name: 'LIC mobile number' }).fill('0812-7777-8888')
  await page.getByRole('button', { name: 'Save assessment' }).click()
  await expect(banner).toContainText('In revision: rejected by Test User')
})

test('an assessment in sign-off is locked', async ({ page }) => {
  await mockRa(page, { status: 'in_signoff' })
  // Opened in Manage, it moves to Approval for its signer, where the decision is above the tabs.
  await page.goto('/ra/manage/1')
  await expect(page).toHaveURL(/\/ra\/approval\/1$/, { timeout: 60_000 })
  await expect(page.getByTestId('ra-approval-status')).toHaveText('Waiting for Prepared by Location Incident Coordinator (LIC): Legiran.', { timeout: 60_000 })
  await page.getByRole('tab', { name: 'Details' }).click()
  await expect(page.getByLabel('LIC: Location incident coordinator (LIC)')).toBeDisabled()
  await expect(page.getByRole('textbox', { name: 'LIC mobile number' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Save assessment' })).toHaveCount(0)
  await page.getByRole('tab', { name: 'Hazards' }).click()
  await expect(page.getByRole('button', { name: 'Save ratings', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'View Banjir/ Banjir Bandang' }).click()
  await expect(page.getByRole('button', { name: 'Mark as not applicable' })).toHaveCount(0)
  await expect(page.getByRole('textbox', { name: /Existing mitigation measures/ })).toBeDisabled()
})

test('a location gets its map pin on the Map tab', async ({ page }) => {
  const log = await mockRa(page)
  await page.goto('/admin/buildings/1?tab=map')
  const map = page.getByRole('region', { name: /Map of Griya CIMB Niaga 2/ })
  await expect(map).toBeVisible({ timeout: 60_000 })
  await expect(page.getByText('No pin yet.')).toBeVisible()
  // Coordinates are required: a location without a pin is not on the Building map (said on
  // the page and on the Map tab).
  await expect(page.getByText('Map coordinates required')).toHaveCount(1)
  const tabNote = page.getByText('Place a pin and save it so this head office shows on the map.')
  await expect(tabNote).toBeVisible()
  await expect(page.getByRole('button', { name: 'Save pin' })).toBeDisabled()

  const coordinates = page.getByRole('textbox', { name: 'Coordinates' })
  await coordinates.fill('somewhere')
  await coordinates.press('Enter')
  await expect(page.getByText('Enter latitude and longitude, e.g. -6.271633, 106.719358.')).toBeVisible()
  await coordinates.fill('-6.271633, 106.719358')
  await coordinates.press('Enter')
  await expect(map.getByRole('button', { name: 'Location pin' })).toBeVisible()

  const request = page.waitForRequest((r) => r.method() === 'PUT' && r.url().endsWith('/api/ra/locations/1'))
  await page.getByRole('button', { name: 'Save pin' }).click()
  expect((await request).postDataJSON()).toEqual({ latitude: -6.271633, longitude: 106.719358 })
  await expect(page.getByText('Map pin saved').first()).toBeVisible()
  await expect(tabNote).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Open in Google Maps' })).toHaveAttribute('href', /q=-6\.271633,106\.719358/)

  // Clicking the map moves the pin; the coordinates follow.
  const box = (await map.boundingBox())!
  await page.mouse.click(box.x + box.width * 0.25, box.y + box.height * 0.25)
  await expect(coordinates).not.toHaveValue('-6.271633, 106.719358')
  await expect(page.getByText('Unsaved changes')).toBeVisible()
  // A pin can be moved but not removed.
  await expect(page.getByRole('button', { name: 'Remove pin' })).toHaveCount(0)
  const moved = page.waitForRequest((r) => r.method() === 'PUT' && r.url().endsWith('/api/ra/locations/1'))
  await page.getByRole('button', { name: 'Save pin' }).click()
  expect((await moved).postDataJSON()).not.toEqual({ latitude: -6.271633, longitude: 106.719358 })
  expect(log.lists).toEqual({})
})

test('the location register links to the location map instead of its own map', async ({ page }) => {
  await mockRa(page)
  await page.goto('/admin/buildings')
  await expect(page.getByRole('link', { name: 'Building map' }).last()).toHaveAttribute('href', '/sites/map', { timeout: 60_000 })
  await expect(page.getByRole('button', { name: 'Map', exact: true })).toHaveCount(0)
})

test('downloads are offered only once the RA is approved, on its report', async ({ page }) => {
  await mockRa(page, { status: 'in_signoff' })
  await page.goto('/ra/monitoring/1/report')
  await expect(page.getByRole('button', { name: 'Print' })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('button', { name: 'Download' })).toHaveCount(0)
  // As SCCA's: the record itself has no downloads.
  await page.goto('/ra/monitoring/1')
  await expect(page.locator('p', { hasText: 'Griya CIMB Niaga 2 · 2025' })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('button', { name: 'Download' })).toHaveCount(0)
})

test('an approved assessment downloads as PDF or as the filled workbook', async ({ page }) => {
  await mockRa(page, { status: 'approved' })
  const requested: string[] = []
  await page.route(/\/api\/ra\/assessments\/1\/report\.(pdf|xlsx)$/, (route) => {
    const format = route.request().url().endsWith('.pdf') ? 'pdf' : 'xlsx'
    requested.push(format)
    return route.fulfill({
      body: Buffer.from('%PDF-1.4'),
      contentType: format === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      headers: { 'Content-Disposition': `attachment; filename=RA_RA-2025-0001_Griya-CIMB-Niaga-2.${format}` },
    })
  })
  await page.goto('/ra/monitoring/1/report')
  await page.getByRole('button', { name: 'Download' }).click({ timeout: 60_000 })
  const pdf = page.waitForEvent('download')
  await page.getByRole('menuitem', { name: /PDF report/ }).click()
  expect((await pdf).suggestedFilename()).toBe('RA_RA-2025-0001_Griya-CIMB-Niaga-2.pdf')
  await page.getByRole('button', { name: 'Download' }).click()
  const xlsx = page.waitForEvent('download')
  await page.getByRole('menuitem', { name: /Excel workbook/ }).click()
  expect((await xlsx).suggestedFilename()).toBe('RA_RA-2025-0001_Griya-CIMB-Niaga-2.xlsx')
  expect(requested).toEqual(['pdf', 'xlsx'])
})

test('the List tab works like SCCA\'s Register', async ({ page }) => {
  await mockRa(page)
  await page.goto('/ra/monitoring?tab=register')
  const table = page.getByRole('table')
  await expect(table.getByRole('columnheader', { name: 'Sort by Latest final RA ref. no.', exact: true })).toBeVisible({ timeout: 60_000 })
  await expect(table.getByRole('columnheader', { name: 'Sort by Status', exact: true })).toBeVisible()
  const headers = (await table.getByRole('columnheader').allTextContents()).map((text) => text.trim())
  expect(headers.at(-1)).toBe('RAs')
  // The open RA's status and its current approval step are two columns; statuses are centred.
  expect(headers.indexOf('Current approval step')).toBe(headers.indexOf('Status') + 1)
  await expect(table.getByRole('columnheader', { name: 'Sort by Status', exact: true })).toHaveClass(/text-center/)
  // The name opens the last final RA; its code is text, not a link.
  await expect(table.getByRole('link', { name: 'Griya CIMB Niaga 2' })).toHaveAttribute('href', '/ra/monitoring/1')
  await expect(table.getByText('RA-2025-0001', { exact: true })).toBeVisible()
  await expect(table.getByRole('link', { name: 'RA-2025-0001' })).toHaveCount(0)
  // Open RA: the status of the RA being worked on, in SCCA's words; a returned one the assessor
  // accepted is In revision.
  const row = table.getByRole('row', { name: /Griya CIMB Niaga 2/ })
  await expect(row.getByRole('link', { name: /: In revision$/ })).toHaveAttribute('href', '/ra/monitoring/99')
  await expect(row).not.toContainText('Returned')
  // The building's ID in its own column, as SCCA's Application code.
  await expect(row.getByText('HO-0001', { exact: true })).toBeVisible()
  // A building without an RA: plain name, not final yet.
  await expect(table.getByRole('row', { name: /Graha CIMB Niaga/ })).toContainText('Not final yet')
  // RA(s): the count opens every RA of the building, newest first, as SCCA's SCCA(s).
  await row.getByRole('button', { name: 'RA history of Griya CIMB Niaga 2' }).click()
  const history = page.getByRole('dialog', { name: 'RAs of Griya CIMB Niaga 2' })
  await expect(history.getByRole('link', { name: 'RA-2026-0002' })).toHaveAttribute('href', '/ra/monitoring/99')
  await expect(history.getByRole('link', { name: 'RA-2025-0001' })).toHaveAttribute('href', '/ra/monitoring/1')
  await expect(history.getByText('Current', { exact: true })).toBeVisible()
})

test('a structural change picks its renewal date, like SCCA\'s System change', async ({ page }) => {
  await mockRa(page)
  await page.goto('/ra/manage/new?location_id=1')
  // The reason is the first field of the form.
  const fields = page.locator('form label')
  await expect(fields.first()).toContainText('Reason for assessment', { timeout: 60_000 })
  await expect(page.getByText('Pick the reason first: the other fields open once it is chosen, and it decides the renewal due date.')).toBeVisible()
  await page.getByLabel('Reason for assessment').click()
  await page.getByRole('option', { name: /Structural change/ }).click()
  await expect(page.getByText('The building changed, e.g. a renovation or new occupants. Pick the renewal due date below: it can be sooner than one year.')).toBeVisible()
  await expect(page.getByText('Standard renewal is one year after the assessment. A structural change can be sooner.')).toBeVisible()
  // As SCCA: the reason on its own row (half width), the building under it, the dates side by side.
  const reason = await page.getByLabel('Reason for assessment').boundingBox()
  const building = await page.getByRole('button', { name: /^Head office name\*?$/ }).boundingBox()
  const date = await page.getByRole('button', { name: 'Assessment date' }).boundingBox()
  const due = await page.getByRole('button', { name: 'Renewal due date' }).boundingBox()
  expect(reason!.y).toBeLessThan(building!.y)
  expect(building!.y).toBeLessThan(date!.y)
  expect(Math.abs(date!.y - due!.y)).toBeLessThan(2)
  expect(reason!.width).toBeLessThan(building!.width)
  // The help under the reason uses the whole row, not only the half the select takes.
  const help = await page.getByText(/^The building changed/).boundingBox()
  expect(help!.width).toBeGreaterThan(reason!.width)
  await page.getByRole('button', { name: 'Create assessment' }).click()
  await expect(page.getByText('Enter the renewal due date. It can be sooner than one year.')).toBeVisible()
})

test('the List exports every RA of the ticked buildings to Excel', async ({ page }) => {
  await mockRa(page)
  await page.goto('/ra/monitoring?tab=register')
  const table = page.getByRole('table')
  const exportLink = page.getByRole('link', { name: /Export .*to Excel/ })
  await expect(exportLink).toHaveAttribute('href', '/api/ra/monitoring/register.xlsx?kind=head_office', { timeout: 60_000 })
  await table.getByRole('checkbox', { name: 'Select Griya CIMB Niaga 2 for the Excel export' }).click()
  await expect(page.getByText('1 selected', { exact: true })).toBeVisible()
  await expect(exportLink).toHaveText('Export 1 selected to Excel')
  await expect(exportLink).toHaveAttribute('href', '/api/ra/monitoring/register.xlsx?kind=head_office&ids=1')
  // The header box ticks the whole page; Clear selection empties it.
  await table.getByRole('checkbox', { name: /Select every head office on this page/ }).click()
  await expect(exportLink).toHaveAttribute('href', /ids=1%2C2|ids=2%2C1/)
  await page.getByRole('button', { name: 'Clear selection' }).click()
  await expect(exportLink).toHaveText('Export to Excel')
})

test('an assessment date whose period already has an RA says so on the date', async ({ page }) => {
  await mockRa(page)
  await page.route('**/api/ra/assessments', (route) => (route.request().method() === 'POST'
    ? route.fulfill({ status: 422, json: { error: 'validation_failed', details: { period_year: 'This location already has an assessment for 2026.' } } })
    : route.fallback()))
  await page.goto('/ra/manage/new?location_id=2')
  await expect(page.getByLabel('Reason for assessment')).toContainText('New building', { timeout: 60_000 })
  await page.getByLabel('LICOM: Location incident commander (LICOM) / alternate').click()
  await page.getByRole('option', { name: /Dewi Lestari/ }).click()
  await page.getByRole('button', { name: 'Create assessment' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Create assessment' }).click()
  // There is no period field: the message replaces the date's help ("RA period …").
  await expect(page.getByText('This location already has an assessment for 2026.', { exact: true })).toBeVisible()
  await expect(page.getByText(/^RA period \d{4}, the year of this date\.$/)).toHaveCount(0)
  // As SCCA's banner: the summary, then each field's message.
  await expect(page.getByText(/^Some fields need attention/)).toContainText('• Assessment date: This location already has an assessment for 2026.')
})

test('every column of the RA tables sorts on the server, as SCCA\'s', async ({ page }) => {
  await mockRa(page)
  await page.goto('/ra/manage')
  const table = page.getByRole('table')
  await expect(table.getByRole('link', { name: 'Griya CIMB Niaga 2' })).toBeVisible({ timeout: 60_000 })
  // A first click sorts ascending, a second turns it round; the URL keeps it.
  const ascending = page.waitForRequest((r) => r.url().includes('/api/ra/assessments?') && r.url().includes('sort=location'))
  await table.getByRole('button', { name: 'Sort by Head Office', exact: true }).click()
  expect(new URL((await ascending).url()).searchParams.get('dir')).toBe('asc')
  await expect(page).toHaveURL(/sort=location&dir=asc/)
  const descending = page.waitForRequest((r) => r.url().includes('/api/ra/assessments?') && r.url().includes('dir=desc'))
  await table.getByRole('button', { name: 'Head Office, sorted ascending. Sort descending' }).click()
  expect(new URL((await descending).url()).searchParams.get('sort')).toBe('location')
  // Dates start with the newest.
  const saved = page.waitForRequest((r) => r.url().includes('/api/ra/assessments?') && r.url().includes('sort=updated_at'))
  await table.getByRole('button', { name: 'Sort by Last saved', exact: true }).click()
  expect(new URL((await saved).url()).searchParams.get('dir')).toBe('desc')

  // Monitoring and Approval send the sort of the tab shown.
  await page.goto('/ra/monitoring?tab=register')
  const list = page.getByRole('table').filter({ visible: true })
  const register = page.waitForRequest((r) => r.url().includes('/api/ra/monitoring/register') && r.url().includes('sort=directorate'))
  await list.getByRole('button', { name: 'Sort by Directorate', exact: true }).click()
  expect(new URL((await register).url()).searchParams.get('dir')).toBe('asc')
  await page.goto('/ra/approval')
  const inbox = page.getByRole('table').first()
  const waiting = page.waitForRequest((r) => r.url().includes('/api/ra/approvals/inbox') && r.url().includes('sort=working_days_waiting'))
  await inbox.getByRole('button', { name: 'Assess days', exact: true }).click()
  expect(new URL((await waiting).url()).searchParams.get('dir')).toBe('desc')
})

test('the building tabs of an RA save with the button in the top bar', async ({ page }) => {
  const log = await mockRa(page)
  await page.goto('/ra/manage/1?tab=location')
  const saveLocation = page.getByRole('button', { name: 'Save location and contacts' })
  // Greyed out until something changes, as the other tabs' Save.
  await expect(saveLocation).toBeDisabled({ timeout: 60_000 })
  await page.getByRole('button', { name: 'Add police station' }).click()
  await page.getByPlaceholder('Name').last().fill('Polsek Menteng')
  await page.getByRole('textbox', { name: /^Phone/ }).last().fill('110')
  await page.getByRole('textbox', { name: /^Address/ }).last().fill('Jl. Menteng')
  await saveLocation.click()
  await expect.poll(() => log.lists.contacts?.length ?? 0).toBe(1)
  await expect(page.getByRole('button', { name: /^Save (pin|contacts)$/ })).toHaveCount(0)

  await page.getByRole('tab', { name: 'Occupants' }).click()
  const save = page.getByRole('button', { name: 'Save divisions' })
  await expect(save).toBeDisabled()
  await page.getByRole('button', { name: /^Remove / }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: 'Remove division' }).click()
  // Kept here until saved.
  expect(log.lists.occupants).toBeUndefined()
  await save.click()
  await expect(page.getByText('Divisions saved').first()).toBeVisible()
  expect(log.lists.occupants).toHaveLength(1)
})

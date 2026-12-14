import { test, expect, type Page } from '@playwright/test'
import { ALL_PERMISSIONS } from '../fixtures/auth'
import { typeName } from '../fixtures/users'
import { BCP_USER_PERMISSIONS, BEHIND, ELIGIBLE, bcpPlan, bcpSummary, finalBcpPlan, mockBcp, renewalBcpPlan } from '../fixtures/bcp'

test.describe.configure({ timeout: 60000 })

test('lists groups waiting to start and drafts', async ({ page }) => {
  await mockBcp(page, { eligible: [ELIGIBLE], drafts: [bcpSummary()] })
  await page.goto('/bcp/manage')
  await expect(page.getByRole('heading', { name: 'Waiting to start' })).toBeVisible({ timeout: 30000 })
  await expect(page.getByRole('button', { name: 'Create BCP for Trade Operations' })).toBeVisible()
  await expect(page.getByText('BCP-2026-0001')).toBeVisible()
  await expect(page.getByRole('row', { name: /BCP-2026-0001/ }).getByText('Draft')).toBeVisible()
})

test('create from waiting to start asks first, then opens the record', async ({ page }) => {
  const { calls } = await mockBcp(page, { eligible: [ELIGIBLE] })
  await page.goto('/bcp/manage')
  await page.getByRole('button', { name: 'Create BCP for Trade Operations' }).click({ timeout: 30000 })
  const dialog = page.getByRole('dialog', { name: 'Create the BCP of Trade Operations?' })
  await expect(dialog.getByText('It starts from BIA-2026-0001', { exact: false })).toBeVisible()
  await expect(dialog.getByText('1 business critical function of 2', { exact: false })).toBeVisible()
  await dialog.getByRole('button', { name: 'Create BCP' }).click()
  await expect(page).toHaveURL(/\/bcp\/manage\/7$/, { timeout: 30000 })
  expect(calls.find((call) => call.method === 'POST')?.body).toEqual({ bia_id: 11 })
})

test('cancelling the create dialog makes no BCP', async ({ page }) => {
  const { calls } = await mockBcp(page, { eligible: [ELIGIBLE] })
  await page.goto('/bcp/manage')
  await page.getByRole('button', { name: 'Create BCP for Trade Operations' }).click({ timeout: 30000 })
  const dialog = page.getByRole('dialog', { name: 'Create the BCP of Trade Operations?' })
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toHaveCount(0)
  expect(calls.filter((call) => call.method === 'POST')).toEqual([])
})

test('waiting to start explains when no Group is waiting, and there is no New BCP', async ({ page }) => {
  await mockBcp(page, { eligible: [] })
  await page.goto('/bcp/manage')
  await expect(page.getByRole('heading', { name: 'Waiting to start' })).toBeVisible({ timeout: 30000 })
  await expect(page.getByText('No Group is waiting to start a BCP.')).toBeVisible()
  await expect(page.getByText('Start one from Waiting to start above.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'New BCP' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'New BCP' })).toHaveCount(0)
})

test('the old New BCP address opens Manage', async ({ page }) => {
  await mockBcp(page, { eligible: [ELIGIBLE] })
  await page.goto('/bcp/manage/new')
  await expect(page).toHaveURL(/\/bcp\/manage$/, { timeout: 30000 })
  await expect(page.getByRole('heading', { name: 'Waiting to start' })).toBeVisible()
})

test('waiting to start is hidden without bcp.create', async ({ page }) => {
  await mockBcp(page, { permissions: [...ALL_PERMISSIONS, 'bcp.access'] })
  await page.goto('/bcp/manage')
  await expect(page.getByRole('heading', { name: 'Manage BCPs' })).toBeVisible({ timeout: 30000 })
  await expect(page.getByRole('heading', { name: 'Waiting to start' })).toHaveCount(0)
})

test('BCM Admin starts a BCP of any Group with bcp.manage_all only', async ({ page }) => {
  await mockBcp(page, { eligible: [ELIGIBLE], permissions: [...ALL_PERMISSIONS, 'bcp.access', 'bcp.view_all', 'bcp.manage_all'] })
  await page.goto('/bcp/manage')
  await expect(page.getByText('Every Group\'s BCP', { exact: false })).toBeVisible({ timeout: 30000 })
  await expect(page.getByRole('button', { name: 'Create BCP for Trade Operations' })).toBeVisible()
})

test('the steps of a draft show the order of work and open their tab', async ({ page }) => {
  await mockBcp(page, { plan: bcpPlan({ missing: { summary: ['Choose the signer for Approved by the related Head.'], k1_main_site: [], k2_system_network: ['Core System (A) of Kliring is required.'], locations: [], recovery: [], teams: ['Enter the director of the unit (Appendix 5).'], staff: [], contacts: [], readiness: [], document: [] } }) })
  await page.goto('/bcp/manage/7')
  const guide = page.getByRole('list', { name: 'Steps to complete this BCP' })
  await expect(page.getByRole('heading', { name: 'How to complete this BCP' })).toBeVisible({ timeout: 30000 })
  const steps = guide.getByRole('listitem')
  await expect(steps).toHaveCount(11)
  await expect(steps.nth(1)).toContainText('1 to fill')
  // Sign-off waits for the Ketua of Crisis teams, so it doesn't count as a step to do yet.
  await expect(steps.nth(2)).toContainText('Waiting')
  await expect(steps.nth(2)).toContainText('Finish step 2 first')
  await expect(steps.nth(3)).toContainText('Done')
  await expect(steps.nth(6)).toContainText('Template ver.23: Appendix 3, 4, 14')
  await guide.getByRole('button', { name: 'Open Crisis teams' }).click()
  await expect(page).toHaveURL(/tab=teams/)
  await expect(steps.nth(1)).toHaveAttribute('aria-current', 'step')
  await page.getByRole('button', { name: 'Hide steps' }).click()
  await expect(guide).toBeHidden()
})

test('the steps are not shown on a BCP the user only reads', async ({ page }) => {
  await mockBcp(page, { plan: bcpPlan({ permissions: { can_edit: false, can_view: true }, can_submit: false }) })
  await page.goto('/bcp/manage/7')
  await expect(page.getByText('or BCM Admin, can change this BCP', { exact: false })).toBeVisible({ timeout: 30000 })
  await expect(page.getByRole('heading', { name: 'How to complete this BCP' })).toHaveCount(0)
})

test('summary saves the BCP name', async ({ page }) => {
  const { calls } = await mockBcp(page)
  await page.goto('/bcp/manage/7')
  const name = page.getByRole('textbox', { name: 'BCP name' })
  await expect(name).toHaveValue('Trade Operations', { timeout: 30000 })
  await expect(page.getByText('BIA-2026-0001').first()).toBeVisible()
  await expect(page.getByText('RTO > MTD')).toBeVisible()
  await name.fill('BCP Trade Operations')
  await page.getByRole('button', { name: 'Save summary' }).click()
  await expect(page.getByText('Summary saved', { exact: true })).toBeVisible()
  expect(calls.find((call) => call.method === 'PUT')).toMatchObject({ path: '/api/bcp/plans/7/summary', body: { revision: 3, name: 'BCP Trade Operations' } })
})

test('summary needs a BCP name', async ({ page }) => {
  const { calls } = await mockBcp(page)
  await page.goto('/bcp/manage/7')
  const name = page.getByRole('textbox', { name: 'BCP name' })
  await expect(name).toHaveValue('Trade Operations', { timeout: 30000 })
  await name.fill('  ')
  await page.getByRole('button', { name: 'Save summary' }).click()
  await expect(page.getByText('Enter the BCP name.')).toBeVisible()
  expect(calls.some((call) => call.method === 'PUT')).toBe(false)
})

test('edits a procedure and saves the condition', async ({ page }) => {
  const { calls } = await mockBcp(page)
  await page.goto('/bcp/manage/7?tab=k1_main_site')
  await page.getByRole('button', { name: 'Actions for Menggunakan lokasi kerja alternatif' }).click({ timeout: 30000 })
  await page.getByRole('menuitem', { name: 'Edit' }).click()
  await page.getByRole('textbox', { name: 'Procedure', exact: true }).fill('- Pindah ke Griya Niaga 2')
  await page.getByRole('button', { name: 'Apply' }).click()
  await expect(page.getByText('Unsaved changes')).toBeVisible()
  await page.getByRole('button', { name: 'Save condition 1' }).click()
  await expect(page.getByText('Condition saved', { exact: true })).toBeVisible()
  const put = calls.find((call) => call.method === 'PUT')
  expect(put?.path).toBe('/api/bcp/plans/7/conditions/k1_main_site')
  expect(put?.body).toMatchObject({ revision: 3, rows: [{ id: 101, procedure: '- Pindah ke Griya Niaga 2', functions: 'all' }] })
})

test('adds a manual procedure for selected functions', async ({ page }) => {
  const { calls } = await mockBcp(page)
  await page.goto('/bcp/manage/7?tab=k1_main_site')
  await page.getByRole('button', { name: 'Add procedure' }).click({ timeout: 30000 })
  await page.getByRole('textbox', { name: 'Scenario', exact: true }).fill('Akses gedung dibatasi')
  await page.getByRole('radio', { name: 'Selected functions' }).check()
  await page.getByRole('checkbox', { name: 'Kliring' }).check()
  await page.getByRole('textbox', { name: 'Procedure', exact: true }).fill('- Kerja bergiliran')
  await page.getByRole('textbox', { name: 'PIC', exact: true }).fill('Ketua RTF')
  await page.getByRole('button', { name: 'Apply' }).click()
  await page.getByRole('button', { name: 'Save condition 1' }).click()
  await expect(page.getByText('Condition saved', { exact: true })).toBeVisible()
  const body = calls.find((call) => call.method === 'PUT')?.body as { rows: { scenario_name: string, functions: unknown, id: unknown }[] }
  expect(body.rows.at(-1)).toMatchObject({ id: null, scenario_name: 'Akses gedung dibatasi', functions: [21] })
})

test('fills the system fields of condition 2', async ({ page }) => {
  const { calls } = await mockBcp(page)
  await page.goto('/bcp/manage/7?tab=k2_system_network')
  await page.getByRole('textbox', { name: 'Core System (A) of Kliring' }).fill('SIBS-ETP', { timeout: 30000 })
  await page.getByRole('button', { name: 'Save condition 2' }).click()
  await expect(page.getByText('Condition saved', { exact: true })).toBeVisible()
  const body = calls.find((call) => call.method === 'PUT')?.body as { fields: unknown[] }
  expect(body.fields).toContainEqual({ function_id: 21, values: { core_banking: 'SIBS-ETP', other_system: '' } })
})

test('condition 2 shows the applications of each function from the BIA', async ({ page }) => {
  await mockBcp(page)
  await page.goto('/bcp/manage/7?tab=k2_system_network')
  await expect(page.getByText('From the BIA: Murex (2-6)')).toBeVisible({ timeout: 30000 })
})

test('a viewer sees the BCP read-only', async ({ page }) => {
  await mockBcp(page, { plan: bcpPlan({ permissions: { can_edit: false, can_view: true } }) })
  await page.goto('/bcp/manage/7')
  await expect(page.getByRole('textbox', { name: 'BCP name' })).toBeDisabled({ timeout: 30000 })
  await expect(page.getByRole('button', { name: /^Save/ })).toHaveCount(0)
})

test('unsaved changes ask before switching tab', async ({ page }) => {
  await mockBcp(page)
  await page.goto('/bcp/manage/7')
  await page.getByRole('textbox', { name: 'BCP name' }).fill('Berubah', { timeout: 30000 })
  await page.getByRole('tab', { name: /Condition 1/ }).click()
  await expect(page.getByText('Discard unsaved changes?')).toBeVisible()
})

async function pickUser(page: Page, field: string, name: string, exact = false) {
  // `exact` where another field's name contains this one ("Lead of …" in "Alternate lead of …").
  await page.getByRole('button', { name: field, exact }).click()
  await page.getByRole('option', { name: new RegExp(`^${name}`) }).click()
  await expect(page.getByRole('listbox')).toHaveCount(0)
}

test('the signer picker offers only users with BCP access', async ({ page }) => {
  const { searches } = await mockBcp(page)
  await page.goto('/bcp/manage/7')
  await expect(page.getByRole('heading', { name: 'Sign-off' })).toBeVisible({ timeout: 30000 })
  await pickUser(page, 'Signer of Approved by the related Head', 'Sari Signer')
  expect(searches.length).toBeGreaterThan(0)
  expect(searches.every((query) => query.permission === 'bcp.access')).toBe(true)
  await expect(page.getByText('Only users with BCP access.').first()).toBeVisible()
})

test('uploads and removes the supporting document', async ({ page }) => {
  const { calls } = await mockBcp(page)
  await page.goto('/bcp/manage/7')
  await expect(page.getByRole('button', { name: 'Upload supporting document' })).toBeVisible({ timeout: 30000 })
  await page.getByLabel('Supporting document file').setInputFiles({ name: 'Lampiran BCP.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: Buffer.from('PK') })
  await expect(page.getByRole('link', { name: 'Lampiran BCP.docx' })).toBeVisible()
  expect(calls.some((call) => call.method === 'POST' && call.path.endsWith('/attachment'))).toBe(true)
  await page.getByRole('button', { name: 'Remove the supporting document' }).click()
  await page.getByRole('button', { name: 'Remove', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Upload supporting document' })).toBeVisible()
})

test('picks signers and saves the summary', async ({ page }) => {
  const { calls } = await mockBcp(page)
  await page.goto('/bcp/manage/7')
  await expect(page.getByRole('heading', { name: 'Sign-off' })).toBeVisible({ timeout: 30000 })
  await expect(page.getByText('Bernard Budidharma')).toBeVisible()
  await pickUser(page, 'Signer of Approved by the related Head', 'Sari Signer')
  await expect(page.getByText('Unsaved changes')).toBeVisible()
  await page.getByRole('button', { name: 'Save summary' }).click()
  await expect(page.getByText('Summary saved', { exact: true })).toBeVisible()
  // Ketua RTF/IMT come from Crisis teams (D79): only the chosen steps are picked here.
  expect(calls.find((call) => call.method === 'PUT')?.body).toMatchObject({ signoff_users: { head_of: 43 } })
})

test('submit says how much is missing and opens the first one', async ({ page }) => {
  await mockBcp(page, { plan: bcpPlan({ missing: { summary: ['Choose the signer for Approved by the related Head.'], k1_main_site: [], k2_system_network: ['Core System (A) of Kliring is required.', 'Other System (B) of Kliring is required.'], teams: ['Enter the director of the unit (Appendix 5).'] } }) })
  await page.goto('/bcp/manage/7')
  await expect(page.getByRole('tab', { name: /Condition 2\s*2/ })).toBeVisible({ timeout: 30000 })
  // The button says how much is left before anyone tries.
  const submit = page.getByRole('button', { name: /Submit for approval/ })
  await expect(submit).toContainText('4 to fill in')
  await page.getByRole('tab', { name: /Condition 2/ }).click()
  await submit.click()
  // Submit opens the first thing missing, in tab order: here the Summary BIA, whose item points
  // at no single input, so its list takes the focus.
  const toast = page.getByRole('region', { name: /Notifications/ })
  await expect(toast.getByText('4 things to fill in before Submit')).toBeVisible()
  await expect(toast.getByText('Opened the first one: Summary BIA: Choose the signer for Approved by the related Head.')).toBeVisible()
  await expect(page).not.toHaveURL(/tab=/)
  await expect(page.locator('#bcp-missing-summary')).toBeFocused()
})

test('submit opens the field of the first thing missing on another tab', async ({ page }) => {
  const plan = bcpPlan()
  plan.functions = plan.functions.map((fn) => (fn.id === 21 ? { ...fn, recovery_unit: '' } : fn))
  plan.missing = { ...plan.missing, recovery: ['Set the priority, order and unit of Kliring.'], document: ['Enter the rationale of the Proposal for Approval.'] }
  plan.missing_items = {
    recovery: [{ text: 'Set the priority, order and unit of Kliring.', field: 'recovery.21.recovery_unit' }],
    document: [{ text: 'Enter the rationale of the Proposal for Approval.', field: 'document.rational' }],
  }
  await mockBcp(page, { plan })
  await page.goto('/bcp/manage/7')
  const submit = page.getByRole('button', { name: /Submit for approval/ })
  await expect(submit).toContainText('2 to fill in', { timeout: 30000 })
  await submit.click()
  await expect(page).toHaveURL(/tab=recovery/)
  await expect(page.getByRole('textbox', { name: 'Unit recovering Kliring' })).toBeFocused()
  // An empty field shows an example of what goes in it.
  await expect(page.getByRole('textbox', { name: 'Unit recovering Kliring' })).toHaveAttribute('placeholder', 'e.g. Trade Operations')
})

test('a tab lists what it still misses at its top', async ({ page }) => {
  await mockBcp(page, { plan: bcpPlan({ missing: { summary: [], k1_main_site: [], k2_system_network: [], teams: ['Enter the director of the unit (Appendix 5).', 'Rina: enter the mobile number.'] } }) })
  await page.goto('/bcp/manage/7?tab=teams')
  await expect(page.getByText('Still to fill in before Submit (2)')).toBeVisible({ timeout: 30000 })
  const missing = page.getByRole('list').filter({ hasText: 'Enter the director of the unit (Appendix 5).' })
  await expect(missing.getByRole('listitem')).toHaveText(['Enter the director of the unit (Appendix 5).', 'Rina: enter the mobile number.'])
  await page.getByRole('tab', { name: /Locations/ }).click()
  await expect(page.getByText(/Still to fill in before Submit/)).toHaveCount(0)
})

test('submit waits for unsaved changes', async ({ page }) => {
  await mockBcp(page)
  await page.goto('/bcp/manage/7')
  const name = page.getByRole('textbox', { name: 'BCP name' })
  await expect(name).toHaveValue('Trade Operations', { timeout: 30000 })
  await expect(page.getByRole('button', { name: 'Submit for approval' })).toBeEnabled()
  await name.fill('BCP Trade Operations')
  await expect(page.getByRole('button', { name: 'Submit for approval' })).toBeDisabled()
})

test('submits a complete BCP', async ({ page }) => {
  const { calls } = await mockBcp(page)
  await page.goto('/bcp/manage/7')
  await page.getByRole('button', { name: 'Submit for approval' }).click({ timeout: 30000 })
  await page.getByRole('dialog').getByRole('button', { name: 'Submit for approval' }).click()
  await expect(page.getByText('Submitted for approval', { exact: true })).toBeVisible()
  expect(calls.find((call) => call.path.endsWith('/submit'))?.body).toEqual({ revision: 3 })
  await expect(page.getByText('Submitted: waiting for Prepared by RTF Lead')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Save summary' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Submit for approval' })).toHaveCount(0)
})

test('workflow history lists the events', async ({ page }) => {
  await mockBcp(page)
  await page.goto('/bcp/manage/7?tab=history')
  await expect(page.getByRole('heading', { name: 'Workflow History' })).toBeVisible({ timeout: 30000 })
  await expect(page.getByRole('cell', { name: 'Saved Condition 1' })).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Created', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Save/ })).toHaveCount(0)
})

test('an invalid BCP shows its reason read-only', async ({ page }) => {
  await mockBcp(page, { plan: bcpPlan({ status: 'invalid', can_submit: false, permissions: { can_edit: false, can_view: true }, invalid_reason: 'Organization change: Operations / Central Operations renamed on 28 Nov 2026' }) })
  await page.goto('/bcp/manage/7')
  await expect(page.getByText('Organization change: Operations / Central Operations renamed on 28 Nov 2026. It stays read-only', { exact: false })).toBeVisible({ timeout: 30000 })
  await expect(page.getByRole('button', { name: 'Save summary' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Submit for approval' })).toHaveCount(0)
  // Disabled through its fieldset, so the input's own `disabled` property stays false.
  await expect(page.getByRole('textbox', { name: 'BCP name' })).toBeDisabled()
})

test('a BCP no longer required shows a warning', async ({ page }) => {
  await mockBcp(page, { plan: bcpPlan({ no_longer_required: { bia_ref_no: 'BIA-2026-0040', finalised_at: '2026-11-25T02:00:00Z' } }) })
  await page.goto('/bcp/manage/7')
  await expect(page.getByText('BIA-2026-0040 has no business critical function. This BCP stays for reference.')).toBeVisible({ timeout: 30000 })
})

test('a stale submit reloads the BCP so the retry works', async ({ page }) => {
  const { calls } = await mockBcp(page, { conflictOnSubmit: true })
  await page.goto('/bcp/manage/7')
  await page.getByRole('button', { name: 'Submit for approval' }).click({ timeout: 30000 })
  await page.getByRole('dialog').getByRole('button', { name: 'Submit for approval' }).click()
  await expect(page.getByText('This BCP changed', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Submit for approval' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Submit for approval' }).click()
  await expect(page.getByText('Submitted for approval', { exact: true })).toBeVisible()
  const submits = calls.filter((call) => call.path.endsWith('/submit')).map((call) => call.body)
  expect(submits).toEqual([{ revision: 3 }, { revision: 4 }])
})

test('sync alert opens the preview and syncs', async ({ page }) => {
  const { calls } = await mockBcp(page, { plan: bcpPlan({ sync: BEHIND }) })
  await page.goto('/bcp/manage/7')
  await expect(page.getByText('BIA-2026-0031 was finalised on')).toBeVisible({ timeout: 30000 })
  await page.getByRole('button', { name: 'Review and sync' }).click()
  const dialog = page.getByRole('dialog', { name: 'Sync from BIA-2026-0031?' })
  await expect(dialog.getByText('Rekonsiliasi')).toBeVisible()
  await expect(dialog.getByText('Laporan')).toBeVisible()
  await dialog.getByRole('button', { name: 'Sync from BIA' }).click()
  await expect(page.getByText('BCP synced from BIA-2026-0031.', { exact: true })).toBeVisible()
  await page.getByRole('tab', { name: 'Workflow History' }).click()
  await expect(page.getByText('Synced from BIA-2026-0031', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Review and sync' })).toHaveCount(0)
  expect(calls.find((call) => call.path.endsWith('/sync'))?.body).toEqual({ revision: 3, bia_id: 31 })
})

test('in approval shows the sync warning without a button', async ({ page }) => {
  await mockBcp(page, { plan: bcpPlan({ sync: BEHIND, status: 'in_approval', can_submit: false, permissions: { can_edit: false, can_view: true } }) })
  await page.goto('/bcp/manage/7')
  await expect(page.getByText('Approvers can return it to draft so the coordinator syncs it.')).toBeVisible({ timeout: 30000 })
  await expect(page.getByRole('button', { name: 'Review and sync' })).toHaveCount(0)
})

test('sync is disabled while a tab has unsaved changes', async ({ page }) => {
  await mockBcp(page, { plan: bcpPlan({ sync: BEHIND }) })
  await page.goto('/bcp/manage/7')
  await page.getByRole('textbox', { name: 'BCP name' }).fill('Trade Operations BCP', { timeout: 30000 })
  await expect(page.getByRole('button', { name: 'Review and sync' })).toBeDisabled()
})

test('move to the active configuration', async ({ page }) => {
  const plan = bcpPlan({ config: { version_id: 1, code: 'V1', latest_code: 'V2', latest_id: 2, can_move: true } })
  const { calls } = await mockBcp(page, { plan })
  await page.goto('/bcp/manage/7')
  await page.getByRole('button', { name: 'Move to V2' }).click({ timeout: 30000 })
  const dialog = page.getByRole('dialog', { name: 'Move to V2?' })
  await expect(dialog.getByText('Additional 1')).toBeVisible()
  await dialog.getByRole('button', { name: 'Move to V2' }).click()
  await expect(page.getByText('BCP moved to configuration V2.', { exact: true })).toBeVisible()
  expect(calls.find((call) => call.path.endsWith('/move-version'))?.body).toEqual({ revision: 3, version_id: 2 })
})

test('a stale preview reloads', async ({ page }) => {
  const { calls } = await mockBcp(page, { plan: bcpPlan({ sync: BEHIND }), conflictOnSync: true })
  await page.goto('/bcp/manage/7')
  await page.getByRole('button', { name: 'Review and sync' }).click({ timeout: 30000 })
  await page.getByRole('dialog').getByRole('button', { name: 'Sync from BIA' }).click()
  await expect(page.getByText('A newer BIA was finalised. Review the changes again.', { exact: true })).toBeVisible()
  await expect.poll(() => calls.filter((call) => call.path.endsWith('/sync-preview')).length).toBe(2)
})

test('removes a function that is no longer in the BIA', async ({ page }) => {
  const base = bcpPlan()
  const plan = bcpPlan({ functions: [base.functions[0]!, { ...base.functions[1]!, in_bia: false }] })
  const { calls } = await mockBcp(page, { plan })
  await page.goto('/bcp/manage/7')
  await page.getByRole('button', { name: 'Remove Laporan from this BCP' }).click({ timeout: 30000 })
  await page.getByRole('button', { name: 'Remove function' }).click()
  await expect(page.getByRole('cell', { name: 'Laporan' })).toHaveCount(0)
  expect(calls.find((call) => call.method === 'DELETE')?.path).toMatch(/\/functions\/22$/)
})

test('list shows needs sync and filters it', async ({ page }) => {
  const behind = { ...bcpSummary(), needs_sync: true, next_step: 'Review and sync' }
  const { calls } = await mockBcp(page, { drafts: [behind] })
  await page.goto('/bcp/manage')
  const row = page.getByRole('row', { name: /BCP-2026-0001/ })
  await expect(row.getByText('Needs sync')).toBeVisible({ timeout: 30000 })
  await expect(row.getByText('Review and sync')).toBeVisible()
  await page.getByRole('button', { name: 'Filter by sync' }).click()
  await page.getByRole('option', { name: 'Needs sync', exact: true }).click()
  await expect(page).toHaveURL(/sync=needed/)
  await expect.poll(() => calls.some((call) => call.method === 'GET' && call.path.endsWith('/api/bcp/plans'))).toBe(true)
})

test('a priority unit shows the reference text and saves the choice', async ({ page }) => {
  const base = bcpPlan()
  const k5 = {
    code: 'k5_cyber', title: 'Kondisi 5: Cyber attack', intro: '', columns: [], show_pandemic_levels: false,
    priority_option: { label: 'Unit kerja menjalankan salah satu dari 4 transaksi priority', text: 'Merujuk pada dokumen B.04.07.P.07.' },
    priority_unit: false,
    rows: [{ id: 103, scenario_code: 'k5_endpoint', scenario_name: 'Endpoint', procedure_code: 'soc', procedure: '- Lapor ke IT SOC', form: '', pic: 'IT SOC', functions: 'all' as const }],
  }
  const { calls } = await mockBcp(page, { plan: bcpPlan({ conditions: [...base.conditions, k5] }) })
  await page.goto('/bcp/manage/7?tab=k5_cyber')
  await page.getByRole('checkbox', { name: 'Unit kerja menjalankan salah satu dari 4 transaksi priority' }).click({ timeout: 30000 })
  await expect(page.getByText('Merujuk pada dokumen B.04.07.P.07.')).toBeVisible()
  await page.getByRole('button', { name: 'Save condition 5' }).click()
  await expect.poll(() => (calls.find((call) => call.method === 'PUT')?.body as { priority_unit?: boolean } | undefined)?.priority_unit).toBe(true)
})

test('list shows the inquiry columns, filters by sub directorate and exports', async ({ page }) => {
  const submitted = { ...bcpSummary(), status: 'in_approval' as const, submitted_by: 'Test User', submitted_at: '2026-11-28T05:00:00Z', bia_version: 2 }
  await mockBcp(page, { drafts: [submitted] })
  await page.goto('/bcp/manage')
  const row = page.getByRole('row', { name: /BCP-2026-0001/ })
  await expect(row.getByText('Test User')).toHaveCount(2, { timeout: 30000 })
  await expect(page.getByRole('columnheader', { name: 'BIA version' })).toBeVisible()
  await page.getByRole('button', { name: 'Filter by sub directorate' }).click()
  await page.getByRole('option', { name: 'Central Operations', exact: true }).click()
  await expect(page).toHaveURL(/sub_directorate=Central/)
  const exported = page.getByRole('link', { name: 'Export to Excel' })
  await expect(exported).toHaveAttribute('href', /\/api\/bcp\/plans\/export\.xlsx\?.*sub_directorate=Central/)
})

test('crisis teams pick a user and save', async ({ page }) => {
  const { calls } = await mockBcp(page)
  await page.goto('/bcp/manage/7?tab=teams')
  await expect(page.getByRole('heading', { name: 'Incident Management Team (IMT)' })).toBeVisible({ timeout: 30000 })
  await pickUser(page, 'Alternate lead of Incident Management Team (IMT)', 'Sari Signer')
  await expect(page.getByRole('textbox', { name: 'Mobile of the Alternate lead of Incident Management Team (IMT)' })).toHaveValue('0812-1111-2222')
  await typeName(page, 'Director of the unit', 'Direktur Operations')
  await page.getByRole('button', { name: 'Save crisis teams' }).click()
  await expect.poll(() => calls.find((call) => call.path.endsWith('/sections/teams'))?.body).toMatchObject({
    imt: [{ user_id: 43, name: 'Sari Signer', position: 'Trade Finance Head', crisis_role: 'alternate', phone_mobile: '0812-1111-2222', phone_office: '021-2997-2400' }],
    director: { user_id: null, name: 'Direktur Operations' },
  })
})

test('the ketua has a slot of their own and only the other members are in the table', async ({ page }) => {
  const { calls, searches } = await mockBcp(page)
  await page.goto('/bcp/manage/7?tab=teams')
  await expect(page.getByRole('heading', { name: 'Incident Management Team (IMT)' })).toBeVisible({ timeout: 30000 })
  // The Ketua signs: the slot searches only users with BCP access.
  await pickUser(page, 'Lead of Incident Management Team (IMT)', 'Rudi RTF', true)
  expect(searches.at(-1)?.permission).toBe('bcp.access')
  // A member can be anyone in Users, and the table can't make a second Ketua.
  await page.getByRole('button', { name: 'Add a user' }).first().click()
  await pickUser(page, 'Person 1 in Incident Management Team (IMT)', 'Sari Signer')
  expect(searches.at(-1)?.permission).toBeUndefined()
  await page.getByRole('combobox', { name: 'Crisis role of person 1 in Incident Management Team (IMT)' }).click()
  await expect(page.getByRole('option', { name: 'Member', exact: true })).toBeVisible()
  await expect(page.getByRole('option', { name: 'Lead', exact: true })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Save crisis teams' }).click()
  await expect.poll(() => (calls.find((call) => call.path.endsWith('/sections/teams'))?.body as { imt?: unknown[] } | undefined)?.imt).toMatchObject([
    { user_id: 41, name: 'Rudi RTF', crisis_role: 'lead' },
    { user_id: 43, name: 'Sari Signer', crisis_role: 'member' },
  ])
})

test('a missing item links to its field, which says what to fix until it is fixed', async ({ page }) => {
  const plan = bcpPlan()
  plan.people = [{ ...plan.people[0]!, phone_mobile: '' }]
  plan.missing = { ...plan.missing, teams: ['RTF Lead Rudi RTF: enter the mobile number.', 'IMT: at least 1 Lead.'] }
  plan.missing_items = { teams: [
    { text: 'RTF Lead Rudi RTF: enter the mobile number.', field: 'person.301.phone_mobile' },
    { text: 'IMT: at least 1 Lead.', field: 'teams.imt.lead' },
  ] }
  await mockBcp(page, { plan })
  await page.goto('/bcp/manage/7?tab=teams')
  await page.getByRole('link', { name: 'RTF Lead Rudi RTF: enter the mobile number.' }).click({ timeout: 30000 })
  const mobile = page.getByRole('textbox', { name: 'Mobile of the Lead of Recovery Task Force (RTF)' })
  await expect(mobile).toBeFocused()
  await expect(mobile).toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByText('Enter the mobile number.', { exact: true })).toBeVisible()
  await mobile.fill('0811-2222')
  await expect(page.getByText('Enter the mobile number.', { exact: true })).toHaveCount(0)
  // A role nobody holds yet is marked on its empty slot.
  await expect(page.getByText('Pick the Lead.', { exact: true })).toBeVisible()
})

test('the escalation director and cct head are picked from users with their details', async ({ page }) => {
  const { calls } = await mockBcp(page)
  await page.goto('/bcp/manage/7?tab=teams')
  await expect(page.getByRole('heading', { name: 'Escalation' })).toBeVisible({ timeout: 30000 })
  await pickUser(page, 'Director of the unit', 'Sari Signer')
  await expect(page.getByRole('textbox', { name: 'Director\'s position' })).toHaveValue('Trade Finance Head')
  await pickUser(page, 'CCT Head of the unit', 'Sari Signer')
  await expect(page.getByRole('textbox', { name: 'CCT Head\'s mobile' })).toHaveValue('0812-1111-2222')
  await page.getByRole('button', { name: 'Save crisis teams' }).click()
  await expect.poll(() => calls.find((call) => call.path.endsWith('/sections/teams'))?.body).toMatchObject({
    director: { user_id: 43, name: 'Sari Signer', position: 'Trade Finance Head' },
    cct_head: { user_id: 43, name: 'Sari Signer', phone: '0812-1111-2222' },
  })
})

test('an internal contact picked from users brings their numbers and email', async ({ page }) => {
  const { calls } = await mockBcp(page)
  await page.goto('/bcp/manage/7?tab=contacts')
  await expect(page.getByRole('heading', { name: 'Internal parties' })).toBeVisible({ timeout: 30000 })
  await page.getByRole('button', { name: 'Add internal contact' }).click()
  const rows = await page.getByRole('button', { name: /^Name of / }).count()
  await pickUser(page, `Name of contact`, 'Sari Signer')
  await page.getByRole('button', { name: 'Save contacts' }).click()
  await expect.poll(() => (calls.find((call) => call.path.endsWith('/sections/contacts'))?.body as { internal?: unknown[] } | undefined)?.internal?.[rows - 1]).toMatchObject({
    name: 'Sari Signer', organization: 'Trade Operations', phone_mobile: '0812-1111-2222', phone_office: '021-2997-2400', email: 'sari@example.com',
  })
})

test('an empty list that submit needs says so and its link goes to the add button', async ({ page }) => {
  const plan = bcpPlan()
  plan.contacts = []
  plan.missing = { ...plan.missing, contacts: ['Add at least one internal contact.'] }
  plan.missing_items = { contacts: [{ text: 'Add at least one internal contact.', field: 'contacts.internal' }] }
  await mockBcp(page, { plan })
  await page.goto('/bcp/manage/7?tab=contacts')
  await page.getByRole('link', { name: 'Add at least one internal contact.' }).click({ timeout: 30000 })
  await expect(page.getByRole('button', { name: 'Add internal contact' })).toBeFocused()
  // The list itself says it too, until a contact is added.
  await expect(page.locator('#bcp-field-contacts-internal').getByText('Add at least one internal contact.')).toBeVisible()
  await page.getByRole('button', { name: 'Add internal contact' }).click()
  await expect(page.locator('#bcp-field-contacts-internal').getByText('Add at least one internal contact.')).toHaveCount(0)
})

test('a recovery cell submit needs is marked, linked and cleared once filled', async ({ page }) => {
  const plan = bcpPlan()
  plan.functions = plan.functions.map((fn) => (fn.id === 21 ? { ...fn, recovery_unit: '' } : fn))
  plan.missing = { ...plan.missing, recovery: ['Set the priority, order and unit of Kliring.'] }
  plan.missing_items = { recovery: [{ text: 'Set the priority, order and unit of Kliring.', field: 'recovery.21.recovery_unit' }] }
  await mockBcp(page, { plan })
  await page.goto('/bcp/manage/7?tab=recovery')
  await page.getByRole('link', { name: 'Set the priority, order and unit of Kliring.' }).click({ timeout: 30000 })
  const unit = page.getByRole('textbox', { name: 'Unit recovering Kliring' })
  await expect(unit).toBeFocused()
  await expect(unit).toHaveAttribute('aria-invalid', 'true')
  // Only the empty column of the function is marked, not the filled priority and order.
  await expect(page.getByText('Required.', { exact: true })).toHaveCount(1)
  await unit.fill('Trade Operations')
  await expect(page.getByText('Required.', { exact: true })).toHaveCount(0)
})

test('a condition field and a signer that submit needs are marked where they are', async ({ page }) => {
  const plan = bcpPlan()
  plan.missing = { ...plan.missing, k2_system_network: ['Core System (A) of Kliring is required.'], summary: ['Reviewed by Business Continuity Management Head: Bernard Budidharma has no access to BCP, so can\'t open the approval.'] }
  plan.missing_items = {
    k2_system_network: [{ text: 'Core System (A) of Kliring is required.', field: 'condition.k2_system_network.21.core_banking' }],
    summary: [{ text: 'Reviewed by Business Continuity Management Head: Bernard Budidharma has no access to BCP, so can\'t open the approval.', field: 'signer.bcm_head' }],
  }
  await mockBcp(page, { plan })
  await page.goto('/bcp/manage/7?tab=k2_system_network')
  await page.getByRole('link', { name: 'Core System (A) of Kliring is required.' }).click({ timeout: 30000 })
  await expect(page.getByRole('textbox', { name: 'Core System (A) of Kliring' })).toBeFocused()
  await expect(page.getByText('Required.', { exact: true })).toBeVisible()
  await page.goto('/bcp/manage/7')
  // The fixed signer's row says what is wrong, without the step title the row already shows.
  await expect(page.getByText('Bernard Budidharma has no access to BCP, so can\'t open the approval.', { exact: true })).toBeVisible({ timeout: 30000 })
})

test('recovery priority saves the order', async ({ page }) => {
  const { calls } = await mockBcp(page)
  await page.goto('/bcp/manage/7?tab=recovery')
  await page.getByRole('spinbutton', { name: 'Order of Kliring' }).fill('2', { timeout: 30000 })
  await page.getByRole('button', { name: 'Save recovery priority' }).click()
  await expect.poll(() => calls.find((call) => call.path.endsWith('/sections/recovery'))?.body).toMatchObject({
    rows: [{ function_id: 21, recovery_order: 2 }],
  })
})

test('uploads a lampiran image', async ({ page }) => {
  const { calls } = await mockBcp(page)
  await page.goto('/bcp/manage/7?tab=locations')
  await page.getByLabel('Map of the alternate location file', { exact: true }).setInputFiles({
    name: 'peta.png', mimeType: 'image/png',
    buffer: Buffer.from('89504e470d0a1a0a', 'hex'),
  })
  await expect(page.getByRole('img', { name: 'Map of the alternate location', exact: true })).toBeVisible({ timeout: 30000 })
  expect(calls.some((call) => call.method === 'POST' && call.path.endsWith('/images/alt_site_map'))).toBe(true)
})

test('the building and address of an office from the BIA are read-only', async ({ page }) => {
  await mockBcp(page)
  await page.goto('/bcp/manage/7?tab=locations')
  const building = page.getByRole('textbox', { name: 'Building of the main location' })
  await expect(building).toHaveValue('Graha CIMB Niaga', { timeout: 30000 })
  await expect(building).toHaveAttribute('readonly', '')
  await expect(page.getByRole('textbox', { name: 'Address of the alternate location' })).toHaveAttribute('readonly', '')
  // The unit's own details stay editable.
  await expect(page.getByRole('textbox', { name: 'Floor and room of the main location' })).not.toHaveAttribute('readonly', '')
  await expect(page.getByText('change them in the BIA, then Review and sync').first()).toBeVisible()
})

test('a work from home alternate location needs no building, map or floor layout', async ({ page }) => {
  const plan = bcpPlan()
  plan.locations = { ...plan.locations!, alt: { ...plan.locations!.alt, location_id: null, building: '', address: '', floor_room: '', mode: 'work_from_home' } }
  const { calls } = await mockBcp(page, { plan })
  await page.goto('/bcp/manage/7?tab=locations')
  await expect(page.getByText('Work From Home in the BIA: no building or address needed.', { exact: false })).toBeVisible({ timeout: 30000 })
  await expect(page.getByText('Map of the alternate location (optional for Work From Home)')).toBeVisible()
  await expect(page.getByText('Floor layout of the alternate location (optional for Work From Home)')).toBeVisible()
  // The main location is an office: its assembly area stays required.
  await expect(page.getByText('Assembly area of the main location (optional')).toHaveCount(0)
  await page.getByRole('textbox', { name: 'Telephone of the alternate location' }).fill('0811')
  await page.getByRole('button', { name: 'Save locations' }).click()
  await expect.poll(() => calls.some((call) => call.method === 'PUT' && call.path.endsWith('/sections/locations'))).toBe(true)
  const body = calls.find((call) => call.method === 'PUT' && call.path.endsWith('/sections/locations'))?.body as { alt: Record<string, unknown> }
  // The mode is the BIA's: the form never sends it.
  expect(body.alt).not.toHaveProperty('mode')
})

test('document saves the rationale', async ({ page }) => {
  const { calls } = await mockBcp(page)
  await page.goto('/bcp/manage/7?tab=document')
  await page.getByRole('textbox', { name: 'Rational' }).fill('Penyesuaian struktur organisasi', { timeout: 30000 })
  await page.getByRole('button', { name: 'Save document' }).click()
  await expect.poll(() => calls.find((call) => call.path.endsWith('/sections/document'))?.body).toMatchObject({
    rational: 'Penyesuaian struktur organisasi',
    history: [{ version_label: '1.0', changed_sections: 'Dokumen baru' }],
  })
})

test('fill template alert fills an old BCP', async ({ page }) => {
  const { calls } = await mockBcp(page, { plan: bcpPlan({ needs_fill: true }) })
  await page.goto('/bcp/manage/7')
  await page.getByRole('button', { name: 'Fill from BIA and configuration' }).click({ timeout: 30000 })
  await expect(page.getByRole('button', { name: 'Fill from BIA and configuration' })).toHaveCount(0)
  expect(calls.find((call) => call.path.endsWith('/fill-template'))?.body).toEqual({ revision: 3 })
})

test('sign-off shows ketua from crisis teams', async ({ page }) => {
  await mockBcp(page)
  await page.goto('/bcp/manage/7')
  await expect(page.getByText('The team lead in Crisis teams', { exact: false })).toBeVisible({ timeout: 30000 })
  await page.getByRole('button', { name: 'Change in Crisis teams' }).click()
  await expect(page).toHaveURL(/tab=teams/)
})

test('a ketua slot lists only users at its minimum level or with no level recorded', async ({ page }) => {
  const { searches } = await mockBcp(page)
  await page.goto('/bcp/manage/7?tab=teams')
  await expect(page.getByRole('heading', { name: 'Incident Management Team (IMT)' })).toBeVisible({ timeout: 30000 })
  // IMT Ketua is min. D2: D-1 and D-2, and the users HR has no level for.
  await page.getByRole('button', { name: 'Lead of Incident Management Team (IMT)', exact: true }).click()
  await expect(page.getByRole('option', { name: /^Sari Signer/ })).toBeVisible()
  expect(searches.map((search) => search.levels)).toContain('D-1,D-2,none')
  await expect(page.getByRole('option', { name: /^Tono Team/ })).toHaveCount(0)
  await page.getByRole('option', { name: /^Nina Noprofile/ }).click()
  // A user with no level recorded can be picked, with a warning, not a block.
  await expect(page.getByText('No level recorded for Nina Noprofile: check they are D2 or above.')).toBeVisible()
  // RTF Ketua Alternatif is min. D3/D4: down to D-4.
  await page.getByRole('button', { name: 'Alternate lead of Recovery Task Force (RTF)' }).click()
  await expect(page.getByRole('option', { name: /^Tono Team/ })).toBeVisible()
  expect(searches.map((search) => search.levels)).toContain('D-1,D-2,D-3,D-4,none')
})

test('a saved ketua below the minimum level is warned about and the level is not sent back', async ({ page }) => {
  const plan = bcpPlan()
  plan.people = [...plan.people, { id: 302, team: 'imt', crisis_role: 'lead', user_id: 45, name: 'Tono Team', position: 'Trade Ops Officer', phone_mobile: '0813', phone_office: '', org_level: 'D-4' }]
  const { calls } = await mockBcp(page, { plan })
  await page.goto('/bcp/manage/7?tab=teams')
  const warning = page.getByText('Tono Team is D-4; Lead should be D2 or above.')
  await expect(warning).toBeVisible({ timeout: 30000 })
  // The warning describes the picker, so a screen reader hears it with the field.
  const describedBy = await page.getByRole('button', { name: 'Lead of Incident Management Team (IMT)', exact: true }).getAttribute('aria-describedby')
  await expect(page.locator(`[id="${describedBy}"]`)).toHaveText('Tono Team is D-4; Lead should be D2 or above.')
  // The RTF Ketua (D-2, min. D3) meets the minimum: no warning there.
  await expect(page.getByText(/Rudi RTF is D-2/)).toHaveCount(0)
  await page.getByRole('textbox', { name: 'Office phone of the Lead of Incident Management Team (IMT)' }).fill('021')
  await page.getByRole('button', { name: 'Save crisis teams' }).click()
  await expect.poll(() => calls.find((call) => call.path.endsWith('/sections/teams'))?.body).toBeTruthy()
  const body = calls.find((call) => call.path.endsWith('/sections/teams'))!.body as { imt: Record<string, unknown>[], rtf: Record<string, unknown>[] }
  expect([...body.imt, ...body.rtf].some((row) => 'org_level' in row || 'id' in row)).toBe(false)
})

test('a new team member is not ketua by default and takes the new user details', async ({ page }) => {
  const { calls } = await mockBcp(page)
  await page.goto('/bcp/manage/7?tab=teams')
  await expect(page.getByRole('heading', { name: 'Recovery Task Force (RTF)' })).toBeVisible({ timeout: 30000 })
  await page.getByRole('button', { name: 'Add a user' }).nth(1).click()
  // The Ketua is in their slot: the table starts with the new member.
  const field = 'Person 1 in Recovery Task Force (RTF)'
  await pickUser(page, field, 'Sari Signer')
  await pickUser(page, field, 'Nina Noprofile')
  await page.getByRole('button', { name: 'Save crisis teams' }).click()
  await expect.poll(() => (calls.find((call) => call.path.endsWith('/sections/teams'))?.body as { rtf?: unknown[] } | undefined)?.rtf?.[1]).toMatchObject({
    user_id: 44, name: 'Nina Noprofile', position: '', crisis_role: 'member',
  })
})

test('the crisis teams link asks before dropping summary edits', async ({ page }) => {
  await mockBcp(page)
  await page.goto('/bcp/manage/7')
  await page.getByRole('textbox', { name: 'BCP name' }).fill('Trade Operations BCP', { timeout: 30000 })
  await page.getByRole('button', { name: 'Change in Crisis teams' }).click()
  await expect(page.getByText('Discard unsaved changes?')).toBeVisible()
})

const RETURNED = {
  in_revision: true,
  revision_state: 'need_revision' as const,
  last_rejection: { step_code: 'head_of', title: 'Approval by: Head of terkait', by: 'Rina Head', note: 'Lengkapi Kondisi 2', at: '2026-12-01T03:00:00Z' },
}

test('a returned BCP says who returned it and why', async ({ page }) => {
  await mockBcp(page, { plan: bcpPlan(RETURNED) })
  await page.goto('/bcp/manage/7')
  await expect(page.getByText('Returned for changes by Rina Head', { exact: false })).toBeVisible({ timeout: 30000 })
  await expect(page.getByText('Reason: Lengkapi Kondisi 2')).toBeVisible()
  await expect(page.getByText('submit for approval again', { exact: false })).toBeVisible()
  await expect(page.getByText('Need revision').first()).toBeVisible()
})

test('the list marks a returned BCP as need revision with its next step', async ({ page }) => {
  await mockBcp(page, { drafts: [{ ...bcpSummary(bcpPlan(RETURNED)), revision_state: 'need_revision', next_step: 'Revise as the approver asked' }] })
  await page.goto('/bcp/manage')
  const row = page.getByRole('row', { name: /BCP-2026-0001/ })
  await expect(row.getByText('Need revision')).toBeVisible({ timeout: 30000 })
  await expect(row.getByText('Revise as the approver asked')).toBeVisible()
})

test('a final BCP is renewed from its row after a confirmation', async ({ page }) => {
  const { calls } = await mockBcp(page, { drafts: [{ ...bcpSummary(finalBcpPlan()), next_step: 'In force' }], plan: finalBcpPlan() })
  await page.goto('/bcp/manage')
  const row = page.getByRole('row', { name: /BCP-2026-0001/ })
  await expect(row.getByText('In force')).toBeVisible({ timeout: 30000 })
  await row.getByRole('button', { name: 'Actions for BCP-2026-0001 (Trade Operations)' }).click()
  await page.getByRole('menuitem', { name: 'Start renewal' }).click()
  const dialog = page.getByRole('dialog', { name: 'Start the renewal of BCP-2026-0001?' })
  await expect(dialog.getByText('version 2.0', { exact: false })).toBeVisible()
  await dialog.getByRole('button', { name: 'Start renewal' }).click()
  await expect(page).toHaveURL(/\/bcp\/manage\/8$/, { timeout: 30000 })
  expect(calls.find((call) => call.path.endsWith('/renew'))?.body).toEqual({ revision: 3 })
  await expect(page.getByText('Renewal of BCP-2026-0001: version 2.0')).toBeVisible()
})

test('a final BCP says it is in force and offers Start renewal', async ({ page }) => {
  await mockBcp(page, { plan: finalBcpPlan() })
  await page.goto('/bcp/manage/7')
  await expect(page.getByText('In force: version 1.0', { exact: false })).toBeVisible({ timeout: 30000 })
  await page.getByRole('button', { name: 'Start renewal' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Start renewal' }).click()
  await expect(page).toHaveURL(/\/bcp\/manage\/8$/, { timeout: 30000 })
})

test('a final BCP being renewed links its renewal instead of Start renewal', async ({ page }) => {
  await mockBcp(page, { plan: finalBcpPlan({ can_renew: false, renewal: { id: 8, ref_no: 'BCP-2026-0002', doc_version: 2, status: 'draft' } }) })
  await page.goto('/bcp/manage/7')
  await expect(page.getByText('It is being renewed in BCP-2026-0002', { exact: false })).toBeVisible({ timeout: 30000 })
  await expect(page.getByRole('link', { name: 'Open BCP-2026-0002' })).toHaveAttribute('href', '/bcp/manage/8')
  await expect(page.getByRole('button', { name: 'Start renewal' })).toHaveCount(0)
})

test('a final BCP someone only reads has no Start renewal', async ({ page }) => {
  await mockBcp(page, { plan: finalBcpPlan({ can_renew: false, renewal_refusal: 'Only the Group\'s BCM coordinator or alternate, or BCM Admin, can renew its BCP.' }) })
  await page.goto('/bcp/manage/7')
  await expect(page.getByText('In force: version 1.0', { exact: false })).toBeVisible({ timeout: 30000 })
  await expect(page.getByRole('button', { name: 'Start renewal' })).toHaveCount(0)
})

test('a renewal draft is discarded after a confirmation and the final one opens', async ({ page }) => {
  const { calls } = await mockBcp(page, { plan: renewalBcpPlan() })
  await page.goto('/bcp/manage/8')
  await expect(page.getByText('BCP-2026-0001 stays in force until this one is final', { exact: false })).toBeVisible({ timeout: 30000 })
  await page.getByRole('button', { name: 'Discard renewal' }).click()
  const dialog = page.getByRole('dialog', { name: 'Discard the renewal BCP-2026-0002?' })
  await dialog.getByRole('button', { name: 'Discard renewal' }).click()
  await expect(page).toHaveURL(/\/bcp\/manage\/7$/, { timeout: 30000 })
  expect(calls.find((call) => call.path.endsWith('/discard'))?.body).toEqual({ revision: 3 })
})

test('the list marks a renewal and the final BCP it renews', async ({ page }) => {
  const renewing = { id: 8, ref_no: 'BCP-2026-0002', doc_version: 2, status: 'draft' as const }
  await mockBcp(page, {
    drafts: [
      bcpSummary(renewalBcpPlan()),
      { ...bcpSummary(finalBcpPlan({ can_renew: false, renewal: renewing })), next_step: 'Being renewed in BCP-2026-0002' },
    ],
  })
  await page.goto('/bcp/manage')
  await expect(page.getByRole('row', { name: /BCP-2026-0002/ }).getByText('Renews BCP-2026-0001')).toBeVisible({ timeout: 30000 })
  const final = page.getByRole('row', { name: /Being renewed in BCP-2026-0002/ })
  await expect(final.getByText('Being renewed', { exact: true })).toBeVisible()
  await final.getByRole('button', { name: /Actions for/ }).click()
  await expect(page.getByRole('menuitem', { name: 'Open renewal BCP-2026-0002' })).toBeVisible()
  await expect(page.getByRole('menuitem', { name: 'Start renewal' })).toHaveCount(0)
})

test('a draft BCP offers a draft PDF preview but no Word yet', async ({ page }) => {
  await mockBcp(page)
  await page.goto('/bcp/manage/7')
  const preview = page.getByRole('link', { name: 'Preview PDF (draft)' })
  await expect(preview).toBeVisible({ timeout: 30000 })
  await expect(preview).toHaveAttribute('href', '/api/bcp/plans/7/document.pdf')
  await expect(page.getByRole('link', { name: 'Download Word' })).toHaveCount(0)
})

test('a final BCP downloads as Word and PDF', async ({ page }) => {
  await mockBcp(page, { plan: finalBcpPlan() })
  await page.goto('/bcp/manage/7')
  await expect(page.getByRole('link', { name: 'Download Word' })).toHaveAttribute('href', '/api/bcp/plans/7/document.docx', { timeout: 30000 })
  await expect(page.getByRole('link', { name: 'Download PDF' })).toHaveAttribute('href', '/api/bcp/plans/7/document.pdf')
})

test('the BCP document needs the download permission', async ({ page }) => {
  await mockBcp(page, { plan: finalBcpPlan(), permissions: BCP_USER_PERMISSIONS.filter((code) => code !== 'bcp.report.download') })
  await page.goto('/bcp/manage/7')
  await expect(page.getByRole('link', { name: 'Back' })).toBeVisible({ timeout: 30000 })
  await expect(page.getByRole('link', { name: /Download (Word|PDF)/ })).toHaveCount(0)
})

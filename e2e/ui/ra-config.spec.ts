import { expect, test, type Page } from '@playwright/test'
import { USER, signIn } from '../fixtures/auth'
import { BRANCH_FORMULA, DIRECTORATES, DIVISIONS, FORMULA, MITIGATION_NOTE, RA_VERSION_WINDOWS, withTexts } from '../fixtures/ra'

test.setTimeout(90_000)

type Call = { method: string, path: string, body: unknown }

const NO_ACTIONS = { edit: false, request_publish: false, withdraw_request: false, publish: false, discard: false, set_hazard_type: true }

/** Every button that changes something asks first: answer the dialog titled `title`. */
async function answer(page: Page, title: string, button: string) {
  const dialog = page.getByRole('dialog', { name: title })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: button, exact: true }).click()
  await expect(dialog).toHaveCount(0)
}

/** The live type of event per hazard: Natural disasters are disasters, the rest incidents. */
function hazardTypes(formula: { categories: { code: string, hazards: { code: string }[] }[] }, overrides: Record<string, string>) {
  return Object.fromEntries(formula.categories.flatMap((category) =>
    category.hazards.map((hazard) => [hazard.code, overrides[hazard.code] ?? (category.code === 'NAT' ? 'disaster' : 'incident')])))
}

function version(formula: { kind: string, code: string, name: string }, code: string, status: string, extra: Record<string, unknown> = {}) {
  const texts = withTexts(formula)
  return {
    ...texts,
    id: code.length,
    code,
    status,
    notes: null,
    based_on: status === 'draft' ? formula.code : null,
    created_by: status === 'draft' ? 'Rina' : null,
    created_at: '2026-10-20T02:00:00Z',
    requested_by: null,
    requested_by_id: null,
    requested_at: null,
    published_by: null,
    published_at: null,
    used_by: status === 'active' ? 3 : 0,
    stored_texts: { type_description: null, hazard_intro: null, signoff_statement_en: null, risk_summary_note_en: null, mitigation_note_en: null },
    default_texts: { hazard_intro: texts.hazard_intro, signoff_statement_en: texts.signoff_statement_en, mitigation_note_en: MITIGATION_NOTE },
    default_steps: texts.signoff_steps,
    ...structuredClone(RA_VERSION_WINDOWS),
    problems: [],
    hazard_types: hazardTypes(formula as never, {}),
    can: status === 'draft' ? { edit: true, request_publish: true, withdraw_request: false, publish: false, discard: true, set_hazard_type: true } : NO_ACTIONS,
    ...extra,
  }
}

/** Administration > RA configuration: RA 2025-r4 active with a 2025-r5 draft; RA Branch active only. */
async function mockRaConfig(page: Page) {
  await signIn(page)
  await page.route('**/api/users**', (route) => route.fulfill({ json: { items: [{ id: 9, display_name: 'Dewi Lestari', email: 'dewi@example.co.id', job_title: 'BCM Head', department: 'BCM' }] } }))
  const calls: Call[] = []
  // The live type of event, changed from the hazards table (saved at once, on every version).
  const typeOverrides: Record<string, string> = {}
  let active = version(FORMULA, FORMULA.code, 'active')
  let draft = version(FORMULA, '2025-r5', 'draft')
  const branch = version(BRANCH_FORMULA, BRANCH_FORMULA.code, 'active')
  const divisions = DIVISIONS.map((row, index) => ({ ...row, used_by: index === 0 ? 4 : 0 }))
  const signers: Record<string, { id: number, display_name: string, email: string, job_title: string, department: string } | null> = {}
  // The live *Comments on every tab* per step (none set: each follows its version's flag).
  const stepComments: Record<string, boolean> = {}
  // RA configuration > Access scope: the default rule, as migration e4b9c2a7f1d3 seeds it.
  const accessRules = [{
    id: 1, name: 'Directorate heads', levels: ['D-1', 'D-2'], directorates: [] as string[], kinds: [] as string[],
    reasons: ['annual_review', 'structural_change'], renewal_statuses: [] as string[], risk_levels: [] as string[],
    can_generate: true, contributor_levels: ['D-2'], user_ids: [] as number[], users: [] as { id: number, name: string }[], valid_from: null as string | null,
    valid_until: null as string | null, is_active: true, sort_order: 0, updated_by: null as string | null, updated_at: null as string | null,
  }]
  // RA configuration > Team diagrams: the workbook's pictures until one is uploaded.
  const diagramDefaults = {
    recovery_team: { label: 'Recovery team structure', width: 1070, height: 739, size: 102422 },
    call_tree: { label: 'Location call tree', width: 1470, height: 1042, size: 109506 },
  }
  const diagrams = new Map<string, Record<string, unknown>>()
  const diagramOf = (kind: string, diagram: keyof typeof diagramDefaults) => diagrams.get(`${kind}/${diagram}`) ?? {
    diagram, kind, custom: false, filename: null, content_type: 'image/png', version: `wb-${diagram}`,
    updated_at: null, updated_by: null, ...diagramDefaults[diagram],
  }
  await page.route(/\/api\/ra\/diagrams\//, (route) => route.fulfill({ contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') }))
  let settings = {
    reminders_enabled: true, reminder_after_days: 3, reminder_every_days: 2, escalate_after_days: 7,
    extra_escalation_emails: [], renewal_notice_days: [90, 30, 7], overdue_repeat_days: 30,
    window_start_hour: 8, window_end_hour: 17, updated_at: null, updated_by: null,
  }
  await page.route(/\/api\/admin\/ra-config/, async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    let body: unknown
    try {
      body = request.postDataJSON()
    } catch {
      body = null
    }
    calls.push({ method: request.method(), path, body })
    if (path.includes('/hazard-types/')) {
      const code = path.split('/').pop()!
      typeOverrides[code] = (body as { type: string }).type
      active = { ...active, hazard_types: hazardTypes(FORMULA as never, typeOverrides) }
      draft = { ...draft, hazard_types: hazardTypes(FORMULA as never, typeOverrides) }
      return route.fulfill({ json: { code, type: typeOverrides[code] } })
    }
    if (path.endsWith('/versions')) {
      return route.fulfill({ json: { items: [draft, active, branch], can_start_draft: { head_office: false, branch: true } } })
    }
    if (path.endsWith(`/versions/${FORMULA.code}`)) return route.fulfill({ json: active })
    if (path.endsWith(`/versions/${BRANCH_FORMULA.code}`)) return route.fulfill({ json: branch })
    if (path.endsWith('/diff')) {
      return route.fulfill({ json: { against: FORMULA.code, changes: [{ part: 'Hazards', item: 'H01', field: 'Type of hazard', from: 'Banjir/ Banjir Bandang', to: 'Banjir' }] } })
    }
    if (path.endsWith('/hazards')) {
      const sent = body as { categories: { hazards: { short_name: string }[] }[] }
      draft = { ...draft, categories: draft.categories.map((category, c) => ({ ...category, hazards: category.hazards.map((hazard, h) => ({ ...hazard, short_name: sent.categories[c]!.hazards[h]!.short_name })) })) }
      return route.fulfill({ json: draft })
    }
    if (path.endsWith('/steps')) {
      const sent = (body as { steps: typeof draft.signoff_steps }).steps
      draft = { ...draft, signoff_steps: sent.map((row) => ({ ...row, role: row.code })) }
      return route.fulfill({ json: draft })
    }
    if (path.endsWith('/step-comments') && request.method() === 'GET') {
      const items = draft.signoff_steps.map((row) => ({
        code: row.code, label: row.label, title: row.title, versions: [{ code: draft.code, status: 'draft' }],
        comments_all_tabs: stepComments[row.code] ?? (row as { comments_all_tabs?: boolean }).comments_all_tabs ?? false,
      }))
      return route.fulfill({ json: { items } })
    }
    if (path.includes('/step-comments/')) {
      const code = path.split('/').pop()!
      stepComments[code] = (body as { comments_all_tabs: boolean }).comments_all_tabs
      const row = draft.signoff_steps.find((item) => item.code === code)!
      return route.fulfill({ json: { code, label: row.label, title: row.title, versions: [{ code: draft.code, status: 'draft' }], comments_all_tabs: stepComments[code] } })
    }
    if (path.endsWith('/signers') && request.method() === 'GET') {
      const items = draft.signoff_steps
        .filter((row) => row.signer_mode === 'default' || row.signer_mode === 'fixed')
        .map((row) => ({ ...row, versions: [{ code: draft.code, status: 'draft' }], signer: signers[row.code] ?? null, problem: null, updated_by: null, updated_at: null }))
      return route.fulfill({ json: { items } })
    }
    if (path.includes('/signers/')) {
      const code = path.split('/').pop()!
      const userId = (body as { user_id: number | null }).user_id
      signers[code] = userId ? { id: userId, display_name: 'Dewi Lestari', email: 'dewi@example.co.id', job_title: 'BCM Head', department: 'BCM' } : null
      const row = draft.signoff_steps.find((item) => item.code === code)!
      return route.fulfill({ json: { ...row, versions: [{ code: draft.code, status: 'draft' }], signer: signers[code], problem: null, updated_by: 'Test User', updated_at: '2026-10-29T03:00:00Z' } })
    }
    if (path.endsWith('/texts')) {
      draft = { ...draft, stored_texts: { ...draft.stored_texts, ...(body as object) } }
      return route.fulfill({ json: draft })
    }
    if (path.endsWith('/request-publish')) {
      draft = { ...draft, requested_by: 'Test User', requested_by_id: USER.id, requested_at: '2026-10-26T03:00:00Z', can: { ...draft.can, request_publish: false, withdraw_request: true } }
      return route.fulfill({ json: draft })
    }
    if (path.endsWith(`/versions/${draft.code}`)) {
      if (request.method() === 'PATCH') draft = { ...draft, ...(body as object) }
      return route.fulfill({ json: draft })
    }
    if (path.endsWith('/divisions') && request.method() === 'POST') {
      const row = { id: 300, is_active: true, used_by: 0, ...(body as object) } as typeof divisions[number]
      divisions.push(row)
      return route.fulfill({ status: 201, json: row })
    }
    if (path.endsWith('/divisions')) return route.fulfill({ json: { items: divisions, directorates: DIRECTORATES } })
    if (path.endsWith('/settings') && request.method() === 'PUT') {
      settings = { ...settings, ...(body as object), updated_by: 'Test User', updated_at: '2026-10-26T03:00:00Z' }
      return route.fulfill({ json: settings })
    }
    if (path.endsWith('/settings')) return route.fulfill({ json: settings })
    if (path.includes('/diagrams')) {
      const kind = new URL(request.url()).searchParams.get('kind') ?? 'head_office'
      const diagram = path.split('/').pop() as keyof typeof diagramDefaults
      if (request.method() === 'PUT') {
        calls[calls.length - 1]!.body = request.headers()['content-type']
        diagrams.set(`${kind}/${diagram}`, {
          ...diagramOf(kind, diagram), custom: true, filename: 'new-chart.png', width: 1, height: 1, size: 70,
          version: 'uploaded', updated_by: 'Test User', updated_at: '2026-11-03T03:00:00Z',
        })
        return route.fulfill({ json: diagramOf(kind, diagram) })
      }
      if (request.method() === 'DELETE') {
        diagrams.delete(`${kind}/${diagram}`)
        return route.fulfill({ json: diagramOf(kind, diagram) })
      }
      return route.fulfill({ json: { items: [diagramOf(kind, 'recovery_team'), diagramOf(kind, 'call_tree')] } })
    }
    if (path.endsWith('/access-rules/check')) {
      return route.fulfill({ json: { user: { id: 9, name: 'Dewi Lestari', directorate: 'OPS', org_level: 'D-2' }, rules: [{ id: 1, name: 'Directorate heads' }], can_generate: true, reasons: ['annual_review', 'structural_change'], locations: { annual_review: 4, structural_change: 4 }, can_be_contributor: true } })
    }
    if (path.endsWith('/access-rules') && request.method() === 'POST') {
      const row = { id: 2, users: [], sort_order: 2, updated_by: 'Test User', updated_at: '2026-11-02T03:00:00Z', ...(body as object) } as typeof accessRules[number]
      accessRules.push(row)
      return route.fulfill({ status: 201, json: row })
    }
    if (path.endsWith('/access-rules')) {
      return route.fulfill({ json: {
        items: accessRules,
        options: {
          levels: ['D-1', 'D-2', 'D-3'],
          directorates: ['FIN', 'OPS'],
          kinds: [{ code: 'head_office', label: 'Head office buildings' }, { code: 'branch', label: 'Branches' }],
          reasons: [{ code: 'annual_review', label: 'Annual review' }, { code: 'structural_change', label: 'Structural change' }],
          renewal_statuses: [{ code: 'overdue', label: 'Overdue' }, { code: 'due_30', label: 'Due in 30 days' }, { code: 'due_90', label: 'Due in 31–90 days' }, { code: 'active', label: 'Active' }],
          risk_levels: [{ code: 'Low', label: 'Low' }, { code: 'Medium', label: 'Medium' }, { code: 'High', label: 'High' }],
        },
      } })
    }
    return route.fulfill({ status: 404, json: { error: 'not_found' } })
  })
  return calls
}

test('the sidebar has RA configuration under Administration', async ({ page }) => {
  await mockRaConfig(page)
  await page.goto('/admin/ra-config')
  const nav = page.getByRole('navigation', { name: 'Main' })
  await expect(nav.getByRole('link', { name: 'RA configuration' })).toHaveAttribute('aria-current', 'page', { timeout: 60_000 })
  await expect(page.getByRole('heading', { name: 'RA configuration' })).toBeVisible()
})

test('the draft opens first; editing a hazard and requesting the publish', async ({ page }) => {
  const calls = await mockRaConfig(page)
  await page.goto('/admin/ra-config?tab=hazards')
  await expect(page.getByLabel('Version', { exact: true })).toContainText('2025-r5', { timeout: 60_000 })
  const first = page.getByRole('textbox', { name: 'Hazard 1', exact: true })
  await expect(first).toHaveValue('Banjir/ Banjir Bandang')
  await first.fill('Banjir')
  await page.getByRole('button', { name: 'Save hazards' }).click()
  await answer(page, 'Save hazards?', 'Save hazards')
  await expect(page.getByText('Hazards saved').first()).toBeVisible()
  const sent = calls.find((call) => call.path.endsWith('/hazards'))!.body as { categories: { code: string, hazards: { code: string, short_name: string }[] }[] }
  expect(sent.categories[0]!.hazards[0]).toEqual(expect.objectContaining({ code: 'H01', short_name: 'Banjir' }))

  await page.getByRole('tab', { name: 'Changes' }).click()
  await expect(page.getByText('1 change against 2025-r4.')).toBeVisible()
  await page.getByRole('button', { name: 'Request publish' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Request publish' }).click()
  await expect(page.getByText(/Test User asked to publish 2025-r5/)).toBeVisible()
  // The requester can't approve their own request.
  await expect(page.getByRole('button', { name: 'Publish 2025-r5' })).toHaveCount(0)
})

test('the sign-off steps are configured like SCCA, and the statements are edited per version', async ({ page }) => {
  const calls = await mockRaConfig(page)
  // ?tab=roles, the tab's older name, opens Sign-off steps.
  await page.goto('/admin/ra-config?tab=roles')
  await expect(page.getByRole('tab', { name: 'Sign-off steps' })).toHaveAttribute('aria-selected', 'true', { timeout: 60_000 })
  const title = page.getByRole('textbox', { name: 'Title of step 1' })
  await expect(title).toHaveValue('Prepared by Location Incident Coordinator (LIC)')
  await expect(page.getByRole('textbox', { name: 'Short name of step 1' })).toHaveValue('LIC')
  await expect(page.getByLabel('Signer of step 1', { exact: true })).toContainText('The LIC')
  await expect(page.getByLabel('Report box of step 1', { exact: true })).toContainText('Box 1')
  await title.fill('Prepared by Building Disaster Coordinator (LIC)')
  // The last step is always required; a new step goes before it.
  await expect(page.getByRole('switch', { name: 'Required' }).last()).toBeDisabled()
  await page.getByRole('button', { name: 'Add step' }).click()
  await answer(page, 'Add a sign-off step?', 'Add step')
  await page.getByRole('textbox', { name: 'Code of step 4' }).fill('checked_by_risk')
  await page.getByRole('textbox', { name: 'Title of step 4' }).fill('Checked by Operational Risk')
  await page.getByRole('textbox', { name: 'Short name of step 4' }).fill('Operational Risk')
  await page.getByRole('switch', { name: 'Required' }).nth(3).click()
  await page.getByRole('button', { name: 'Move step 4 up' }).click()
  await answer(page, 'Move Operational Risk up?', 'Move up')
  // The BCM head step gets a fixed signer.
  await page.getByLabel('Signer of step 5', { exact: true }).click()
  await page.getByRole('option', { name: /^Fixed/ }).click()
  await expect(page.getByText('Save the steps, then pick the fixed signer here.')).toBeVisible()
  await page.getByRole('button', { name: 'Save steps' }).click()
  await answer(page, 'Save sign-off steps?', 'Save steps')
  await expect(page.getByText('Sign-off steps saved').first()).toBeVisible()
  const sent = (calls.find((call) => call.path.endsWith('/steps'))!.body as { steps: { code: string, label: string, title: string, mandatory: boolean, signer_mode: string }[] }).steps
  expect(sent.map((row) => row.code)).toEqual(['prepared_by', 'acknowledged_by_unit', 'checked_by_risk', 'reviewed_by', 'acknowledged_by_bcm'])
  expect(sent[0]).toMatchObject({ label: 'Prepared by Building Disaster Coordinator (LIC)', title: 'LIC' })
  expect(sent[2]).toMatchObject({ mandatory: false, signer_mode: 'chosen' })
  expect(sent[4]).toMatchObject({ mandatory: true, signer_mode: 'fixed' })
  await expect(page.getByText('Fixed signer', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Acknowledged by Business Continuity Management Head signer' }).click()
  await page.getByRole('option', { name: /^Dewi Lestari/ }).click()
  await answer(page, 'Change the signer of Acknowledged by Business Continuity Management Head?', 'Change signer')
  await expect(page.getByText('Acknowledged by Business Continuity Management Head: Dewi Lestari', { exact: true })).toBeVisible()
  expect(calls.find((call) => call.method === 'PUT' && call.path.includes('/signers/'))).toMatchObject({ path: '/api/admin/ra-config/signers/acknowledged_by_bcm', body: { user_id: 9 } })

  await page.getByRole('tab', { name: 'Statements and notes' }).click()
  const statement = page.getByRole('textbox', { name: 'Sign-off statement' })
  await expect(statement).toHaveValue(/^I declare/)
  await statement.fill('I confirm this risk assessment is accurate.')
  await page.getByRole('button', { name: 'Save statements' }).click()
  await answer(page, 'Save statements?', 'Save statements')
  await expect(page.getByText('Statements and notes saved').first()).toBeVisible()
  expect(calls.find((call) => call.path.endsWith('/texts'))!.body).toMatchObject({ signoff_statement_en: 'I confirm this risk assessment is accurate.', hazard_intro: null })
})

test('comments on every tab: the step\'s flag in the draft, and the live setting saved at once', async ({ page }) => {
  const calls = await mockRaConfig(page)
  await page.goto('/admin/ra-config?tab=roles')
  await expect(page.getByRole('tab', { name: 'Sign-off steps' })).toHaveAttribute('aria-selected', 'true', { timeout: 60_000 })
  // In the version draft, saved with the steps.
  const inVersion = page.getByRole('switch', { name: 'Comments on every tab in this version' })
  await expect(inVersion.nth(2)).not.toBeChecked()
  await inVersion.nth(2).click()
  await page.getByRole('button', { name: 'Save steps' }).click()
  await answer(page, 'Save sign-off steps?', 'Save steps')
  await expect(page.getByText('Sign-off steps saved').first()).toBeVisible()
  const sent = (calls.find((call) => call.path.endsWith('/steps'))!.body as { steps: { code: string, comments_all_tabs?: boolean }[] }).steps
  // Only the step turned on carries it (a step saved before has no flag: off).
  expect(sent.map((row) => Boolean(row.comments_all_tabs))).toEqual([false, false, true, false])
  // The live setting follows the version's flag until it is changed, as SCCA's.
  const live = page.getByRole('switch', { name: 'Comments on every tab', exact: true })
  await expect(live.nth(2)).toBeChecked()
  await expect(page.getByText('The signer at this step also comments on Details, Hazards and Risk summary. Saved at once and applies to every RA in approval, on any version.').first()).toBeVisible()
  await live.nth(0).click()
  await answer(page, 'Allow comments on every tab for Prepared by Location Incident Coordinator (LIC)?', 'Allow comments')
  await expect(page.getByText('Prepared by Location Incident Coordinator (LIC): comments on every tab').first()).toBeVisible()
  expect(calls.find((call) => call.method === 'PUT' && call.path.includes('/step-comments/'))).toMatchObject({
    path: '/api/admin/ra-config/step-comments/prepared_by', body: { comments_all_tabs: true },
  })
  await expect(live.nth(0)).toBeChecked()
})

test('a step that signs while the building waits for approval always goes first', async ({ page }) => {
  const calls = await mockRaConfig(page)
  await page.goto('/admin/ra-config?tab=steps')
  await page.getByRole('button', { name: 'Add step' }).click({ timeout: 60_000 })
  await answer(page, 'Add a sign-off step?', 'Add step')
  await page.getByRole('textbox', { name: 'Code of step 4' }).fill('building_check')
  await page.getByRole('textbox', { name: 'Title of step 4' }).fill('Building approved by Building Approver')
  await page.getByRole('textbox', { name: 'Short name of step 4' }).fill('Building Approver')
  await page.getByLabel('When step 4 signs', { exact: true }).click()
  await page.getByRole('option', { name: /^Building waiting for approval/ }).click()
  // It moves to the top, and can't be moved below the steps that always sign.
  await expect(page.getByRole('textbox', { name: 'Code of step 1' })).toHaveValue('building_check')
  await expect(page.getByRole('button', { name: 'Move step 1 down' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Move step 2 up' })).toBeDisabled()
  await page.getByRole('button', { name: 'Save steps' }).click()
  await answer(page, 'Save sign-off steps?', 'Save steps')
  await expect(page.getByText('Sign-off steps saved').first()).toBeVisible()
  const sent = (calls.find((call) => call.path.endsWith('/steps'))!.body as { steps: { code: string, condition: string }[] }).steps
  expect(sent[0]).toMatchObject({ code: 'building_check', condition: 'building_pending' })

  // The card's text is edited with the other statements.
  await page.getByRole('tab', { name: 'Statements and notes' }).click()
  await page.getByRole('textbox', { name: 'Building approver card' }).fill('Ask the building approver to sign first.')
  await page.getByRole('button', { name: 'Save statements' }).click()
  await answer(page, 'Save statements?', 'Save statements')
  await expect(page.getByText('Statements and notes saved').first()).toBeVisible()
  expect(calls.find((call) => call.path.endsWith('/texts'))!.body).toMatchObject({ building_pending_note_en: 'Ask the building approver to sign first.' })
})

test('RA Branch has its own versions; a retired or active version is read-only', async ({ page }) => {
  await mockRaConfig(page)
  await page.goto('/admin/ra-config')
  await page.getByLabel('Module').click({ timeout: 60_000 })
  await page.getByRole('option', { name: 'RA Branch' }).click()
  await expect(page).toHaveURL(/kind=branch/)
  await expect(page.getByLabel('Version', { exact: true })).toContainText('branch-2025-r4')
  await expect(page.getByText('branch-2025-r4 is active, so it is read-only.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Start draft' })).toBeVisible()
})

test('divisions are kept with their MTD and critical rating', async ({ page }) => {
  const calls = await mockRaConfig(page)
  await page.goto('/admin/ra-config?tab=divisions')
  const table = page.getByRole('table')
  await expect(table.getByRole('row', { name: /Cash & Payment Operations/ })).toContainText('0-4 hours', { timeout: 60_000 })
  await expect(table.getByRole('button', { name: 'Delete Cash & Payment Operations' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Add division' }).first().click()
  await page.getByRole('textbox', { name: 'Division name' }).fill('Treasury')
  await page.getByLabel('Critical rating', { exact: true }).click()
  await page.getByRole('option', { name: 'Very Important' }).click()
  // The directorate is required, from the user directory's list.
  await page.getByRole('button', { name: 'Add division' }).last().click()
  await expect(page.getByText('Enter the name and choose the directorate, critical rating and MTD.')).toBeVisible()
  await page.getByLabel('Directorate', { exact: true }).click()
  await page.getByRole('option', { name: 'Operations' }).click()
  await page.getByLabel('Critical rating', { exact: true }).click()
  await page.getByRole('option', { name: 'Very Important' }).click()
  await expect(page.getByLabel('MTD', { exact: true })).toContainText('4-12 hours')
  await page.getByRole('button', { name: 'Add division' }).last().click()
  await answer(page, 'Add division?', 'Add division')
  await expect(page.getByText('Division added').first()).toBeVisible()
  const post = calls.find((call) => call.method === 'POST' && call.path.endsWith('/divisions'))!
  expect(post.path).toBe('/api/admin/ra-config/versions/2025-r5/divisions')
  expect(post.body).toEqual({ name: 'Treasury', directorate: 'Operations', mtd: '4-12 hours', critical_rating: 'Very Important' })
})

test('a division shows its directorate, the search finds it, and one without needs it when edited', async ({ page }) => {
  await mockRaConfig(page)
  await page.goto('/admin/ra-config?tab=divisions')
  const table = page.getByRole('table')
  await expect(table.getByRole('columnheader').nth(1)).toHaveText('Directorate', { timeout: 60_000 })
  await expect(table.getByRole('row', { name: /Cash & Payment Operations/ })).toContainText('Operations')
  // Saved before directorates: a dash.
  await expect(table.getByRole('row', { name: /Human Resources/ }).getByRole('cell').nth(1)).toHaveText('—')
  await page.getByRole('textbox', { name: 'Search by division or directorate' }).fill('operations')
  await expect(table.getByRole('row', { name: /Cash & Payment Operations/ })).toBeVisible()
  await expect(table.getByRole('row', { name: /Human Resources/ })).toHaveCount(0)
  await page.getByRole('textbox', { name: 'Search by division or directorate' }).fill('')
  await page.getByRole('button', { name: 'Edit Human Resources' }).click()
  await page.getByRole('button', { name: 'Save division' }).click()
  await expect(page.getByText('Enter the name and choose the directorate, critical rating and MTD.')).toBeVisible()
})

test('the reminder rules are like SCCA\'s', async ({ page }) => {
  const calls = await mockRaConfig(page)
  await page.goto('/admin/ra-config?tab=reminders')
  await expect(page.getByText('Reminders on working days 3, 5, 7, 9, …; escalation on day 7.')).toBeVisible({ timeout: 60_000 })
  await page.getByRole('textbox', { name: 'Notify before the renewal date' }).fill('60, 14')
  await page.getByRole('button', { name: 'Save reminder rules' }).click()
  await answer(page, 'Save reminder rules?', 'Save rules')
  await expect(page.getByText('Reminder rules saved').first()).toBeVisible()
  expect(calls.find((call) => call.method === 'PUT' && call.path.endsWith('/settings'))!.body).toMatchObject({ renewal_notice_days: [60, 14], window_start_hour: 8 })
})

test('team diagrams start as the workbook pictures and are replaced in the draft', async ({ page }) => {
  const calls = await mockRaConfig(page)
  await page.goto('/admin/ra-config?tab=diagrams')
  const structure = page.getByRole('region', { name: 'Recovery team structure' })
  await expect(structure.getByText('Workbook picture')).toBeVisible({ timeout: 60_000 })
  await expect(structure.getByText('1070 × 739 px · PNG · 100 KB')).toBeVisible()
  await expect(structure.getByRole('img')).toHaveAttribute('src', '/api/ra/diagrams/recovery_team?kind=head_office&version=2025-r5&v=wb-recovery_team')
  await expect(structure.getByRole('button', { name: 'Use the workbook picture' })).toHaveCount(0)
  // Part of the version: the draft is the one picked.
  await expect(page.getByRole('combobox', { name: 'Version' })).toContainText('2025-r5')

  // A GIF is refused before it is sent.
  const input = structure.getByLabel('Choose an image for the recovery team structure')
  await input.setInputFiles({ name: 'chart.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a') })
  await expect(structure.getByRole('alert')).toHaveText('Use a PNG or JPEG image.')
  expect(calls.some((call) => call.method === 'PUT')).toBe(false)

  await input.setInputFiles({ name: 'new-chart.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') })
  await answer(page, 'Replace the recovery team structure?', 'Replace picture')
  await expect(page.getByText('Recovery team structure replaced').first()).toBeVisible()
  await expect(structure.getByText('Uploaded', { exact: true })).toBeVisible()
  await expect(structure.getByText(/new-chart\.png, uploaded by Test User on/)).toBeVisible()
  await expect(structure.getByRole('img')).toHaveAttribute('src', '/api/ra/diagrams/recovery_team?kind=head_office&version=2025-r5&v=uploaded')
  const put = calls.find((call) => call.method === 'PUT')!
  expect(put.path).toBe('/api/admin/ra-config/versions/2025-r5/diagrams/recovery_team')
  expect(String(put.body)).toContain('multipart/form-data')

  await structure.getByRole('button', { name: 'Use the workbook picture' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Use the workbook picture' }).click()
  await expect(structure.getByText('Workbook picture')).toBeVisible()
  expect(calls.some((call) => call.method === 'DELETE' && call.path.endsWith('/diagrams/recovery_team'))).toBe(true)

  // RA Branch has its own; it has no draft, so its charts are read-only.
  await page.getByRole('combobox', { name: 'Module' }).click()
  await page.getByRole('option', { name: 'RA Branch' }).click()
  const tree = page.getByRole('region', { name: 'Location call tree' })
  await expect(tree.getByRole('img')).toHaveAttribute('src', '/api/ra/diagrams/call_tree?kind=branch&version=branch-2025-r4&v=wb-call_tree')
  await expect(tree.getByRole('button', { name: /image$/ })).toHaveCount(0)
})

test('the draft\'s name and notes are changed on the Versions tab, its code is given, as SCCA\'s', async ({ page }) => {
  const calls = await mockRaConfig(page)
  await page.goto('/admin/ra-config?tab=versions')
  const name = page.getByRole('textbox', { name: 'Name' })
  await expect(name).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('textbox', { name: 'Version code' })).toHaveCount(0)
  await name.fill('RA HO Tools V.5 for CIMB Niaga')
  await page.getByRole('button', { name: 'Save version' }).click()
  await answer(page, 'Save version details?', 'Save version')
  await expect(page.getByText('Version saved').first()).toBeVisible()
  const patch = calls.find((call) => call.method === 'PATCH')!
  expect(patch.path).toMatch(/\/versions\/2025-r5$/)
  expect(patch.body).toEqual({ name: 'RA HO Tools V.5 for CIMB Niaga', notes: null, renewal_months: 12 })
})

test('the access scope says who works on which locations, as SCCA\'s', async ({ page }) => {
  const calls = await mockRaConfig(page)
  await page.goto('/admin/ra-config?tab=access')
  const table = page.getByRole('table')
  await expect(table.getByText('Directorate heads')).toBeVisible({ timeout: 60_000 })
  await expect(table.getByText('D-1, D-2')).toBeVisible()
  await expect(table.getByText('Own directorate')).toBeVisible()
  await expect(table.getByText('Buildings and branches')).toBeVisible()
  await expect(table.getByText('Annual review, Structural change')).toBeVisible()
  await expect(table.getByText('Yes · LICOM / NRSOH D-2')).toBeVisible()
  // The only active rule can't be deleted.
  await page.getByRole('button', { name: 'Actions for Directorate heads' }).click()
  await expect(page.getByRole('menuitem', { name: 'Delete (the only active rule)' })).toBeDisabled()
  await page.keyboard.press('Escape')

  // A new rule: D-3 of FIN, branches only, Annual review.
  await page.getByRole('button', { name: 'New rule' }).click()
  const dialog = page.getByRole('dialog', { name: 'New access rule' })
  await dialog.getByRole('textbox', { name: 'Name' }).fill('Branch D-3 of FIN')
  await dialog.getByRole('button', { name: 'Organization levels', exact: true }).click()
  await page.getByRole('option', { name: 'D-3' }).click()
  await page.keyboard.press('Escape')
  await dialog.getByRole('switch', { name: 'The user\'s own directorate' }).click()
  await dialog.getByRole('button', { name: 'Directorates', exact: true }).click()
  await page.getByRole('option', { name: 'FIN' }).click()
  await page.keyboard.press('Escape')
  await dialog.getByRole('button', { name: 'Locations', exact: true }).click()
  await page.getByRole('option', { name: 'Branches' }).click()
  await page.keyboard.press('Escape')
  // As SCCA's categories and contributor levels. The highest residual and the LICOM levels.
  await dialog.getByRole('button', { name: 'Highest residual', exact: true }).click()
  await page.getByRole('option', { name: 'High' }).click()
  await page.keyboard.press('Escape')
  await dialog.getByRole('button', { name: 'Add rule' }).click()
  await answer(page, 'Add access rule?', 'Add rule')
  await expect(page.getByText('Rule added').first()).toBeVisible()
  expect(calls.find((call) => call.method === 'POST' && call.path.endsWith('/access-rules'))!.body).toMatchObject({
    name: 'Branch D-3 of FIN', levels: ['D-3'], directorates: ['FIN'], kinds: ['branch'], reasons: ['annual_review', 'structural_change'], user_ids: [],
    risk_levels: ['High'], contributor_levels: ['D-2'],
  })

  // Check a user.
  await page.getByLabel('User to check', { exact: true }).click()
  await page.keyboard.type('Dewi')
  await page.getByRole('option', { name: /Dewi Lestari/ }).click()
  await expect(page.getByText('OPS · D-2')).toBeVisible()
  await expect(page.getByText('Annual review: 4 · Structural change: 4')).toBeVisible()
  await expect(page.getByText('Can be the incident lead of a generated annual review')).toBeVisible()
})

test('hazards are one table grouped by type of event, with the group\'s one name', async ({ page }) => {
  await mockRaConfig(page)
  await page.goto('/admin/ra-config?tab=hazards')
  const list = page.getByRole('navigation', { name: 'Hazards and guides' })
  await expect(list.getByRole('button', { name: /^Hazards\s*33$/ })).toHaveAttribute('aria-current', 'page', { timeout: 60_000 })
  const table = page.getByRole('table', { name: 'Hazards by type of event' })
  await expect(table.getByRole('rowheader', { name: /^Disaster · 9/ })).toBeVisible()
  await expect(table.getByRole('rowheader', { name: /^Incident · 24/ })).toBeVisible()
  for (const column of ['Type of event', 'Hazard group', 'Hazard', 'Description']) {
    await expect(table.getByRole('columnheader', { name: column, exact: true })).toBeVisible()
  }
  await expect(table.getByRole('columnheader', { name: 'English label' })).toHaveCount(0)
  await expect(page.getByLabel('Hazard group of hazard 1', { exact: true })).toContainText('Bencana Alam')
  // The group column is centred, and every group select is as wide, so the column lines up.
  await expect(table.getByRole('columnheader', { name: 'Hazard group', exact: true })).toHaveCSS('text-align', 'center')
  const widths = await page.getByLabel(/^Hazard group of hazard \d+$/).evaluateAll((items) => items.map((item) => Math.round(item.getBoundingClientRect().width)))
  expect(new Set(widths).size).toBe(1)
  await expect(page.getByText('Natural disasters')).toHaveCount(0)
  await expect(page.getByRole('textbox', { name: 'Description of hazard 10' })).toHaveValue('Kabut / Kualitas udara yang buruk')
})

test('the type of event saves at once after the confirmation, also on the active version', async ({ page }) => {
  const calls = await mockRaConfig(page)
  await page.goto('/admin/ra-config?tab=hazards')
  const table = page.getByRole('table', { name: 'Hazards by type of event' })
  await expect(table.getByRole('rowheader', { name: /^Disaster · 9/ })).toBeVisible({ timeout: 60_000 })

  // Cancel changes nothing.
  await page.getByLabel('Type of event of hazard 1', { exact: true }).click()
  await page.getByRole('option', { name: 'Incident' }).click()
  await answer(page, 'Change Banjir/ Banjir Bandang to Incident?', 'Cancel')
  expect(calls.some((call) => call.path.includes('/hazard-types/'))).toBe(false)
  await expect(table.getByRole('rowheader', { name: /^Disaster · 9/ })).toBeVisible()

  await page.getByLabel('Type of event of hazard 1', { exact: true }).click()
  await page.getByRole('option', { name: 'Incident' }).click()
  const dialog = page.getByRole('dialog', { name: 'Change Banjir/ Banjir Bandang to Incident?' })
  await expect(dialog).toContainText('Its data sources and the Historical card treat it as an incident from now on.')
  await answer(page, 'Change Banjir/ Banjir Bandang to Incident?', 'Change to incident')
  await expect(page.getByText('Banjir/ Banjir Bandang is now an incident').first()).toBeVisible()
  expect(calls.find((call) => call.path.includes('/hazard-types/'))).toMatchObject({ method: 'PUT', path: '/api/admin/ra-config/hazard-types/H01', body: { type: 'incident' } })
  // The row moves to its new group.
  await expect(table.getByRole('rowheader', { name: /^Disaster · 8/ })).toBeVisible()
  await expect(table.getByRole('rowheader', { name: /^Incident · 25/ })).toBeVisible()

  // The active version is read-only, but its type of event is live.
  await page.getByLabel('Version', { exact: true }).click()
  await page.getByRole('option', { name: /^2025-r4/ }).click()
  await expect(page.getByRole('textbox', { name: 'Hazard 2', exact: true })).toBeDisabled()
  await expect(page.getByLabel('Type of event of hazard 2', { exact: true })).toBeEnabled()
  await page.getByLabel('Type of event of hazard 2', { exact: true }).click()
  await page.getByRole('option', { name: 'Incident' }).click()
  await answer(page, 'Change Tanah Longsor/ Penurunan Tanah/ Likuifaksi to Incident?', 'Change to incident')
  expect(calls.filter((call) => call.path.includes('/hazard-types/')).map((call) => call.path.split('/').pop())).toEqual(['H01', 'H02'])
})

test('adding, moving and removing a hazard ask first; Cancel changes nothing', async ({ page }) => {
  const calls = await mockRaConfig(page)
  await page.goto('/admin/ra-config?tab=hazards')
  const table = page.getByRole('table', { name: 'Hazards by type of event' })
  await expect(table.getByRole('rowheader', { name: /^Disaster · 9/ })).toBeVisible({ timeout: 60_000 })
  await page.getByRole('button', { name: 'Remove hazard 1', exact: true }).click()
  await answer(page, 'Remove Banjir/ Banjir Bandang?', 'Cancel')
  await expect(table.getByRole('rowheader', { name: /^Disaster · 9/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Save hazards' })).toBeDisabled()

  await page.getByRole('button', { name: 'Move hazard 2 up' }).click()
  await answer(page, 'Move Tanah Longsor/ Penurunan Tanah/ Likuifaksi up?', 'Move up')
  await expect(page.getByRole('textbox', { name: 'Hazard 1', exact: true })).toHaveValue('Tanah Longsor/ Penurunan Tanah/ Likuifaksi')
  await page.getByRole('button', { name: 'Add disaster' }).click()
  await answer(page, 'Add a hazard?', 'Add hazard')
  await expect(table.getByRole('rowheader', { name: /^Disaster · 10/ })).toBeVisible()
  await page.getByRole('button', { name: 'Remove hazard 10', exact: true }).click()
  await answer(page, 'Remove this hazard?', 'Remove hazard')
  await expect(table.getByRole('rowheader', { name: /^Disaster · 9/ })).toBeVisible()

  // Cancel on Save sends nothing.
  await page.getByRole('button', { name: 'Save hazards' }).click()
  await answer(page, 'Save hazards?', 'Cancel')
  expect(calls.some((call) => call.path.endsWith('/hazards'))).toBe(false)
})

test('each rating guide and the mitigation examples open from the list', async ({ page }) => {
  const calls = await mockRaConfig(page)
  await page.goto('/admin/ra-config?tab=hazards')
  const list = page.getByRole('navigation', { name: 'Hazards and guides' })
  await expect(list.getByRole('heading', { name: 'Rating guides' })).toBeVisible({ timeout: 60_000 })
  for (const name of ['Historical of occurrence', 'Probability of occurrence', 'Monetary impact', 'Human impact', 'Reputation impact', 'Infrastructure impact']) {
    await expect(list.getByRole('button', { name: new RegExp(`^${name}\\s*5$`) })).toBeVisible()
  }
  await list.getByRole('button', { name: /^Human impact/ }).click()
  await expect(page).toHaveURL(/item=human/)
  await expect(page.getByRole('heading', { name: 'Human impact', level: 2 })).toBeVisible()
  await expect(page.getByRole('table', { name: 'Human impact ratings' }).getByRole('row')).toHaveCount(6)
  await page.getByRole('textbox', { name: 'Label of rating 5' }).fill('Fatal')
  await page.getByRole('button', { name: 'Save guides' }).click()
  await answer(page, 'Save rating guides?', 'Save guides')
  await expect.poll(() => calls.some((call) => call.method === 'PUT' && call.path.endsWith('/guides'))).toBe(true)

  await list.getByRole('button', { name: /^Mitigation examples/ }).click()
  await expect(page.getByRole('heading', { name: 'Mitigation examples', level: 2 })).toBeVisible()
  await page.getByRole('button', { name: 'Add example' }).click()
  await answer(page, 'Add a mitigation example?', 'Add example')
  await expect(page.getByRole('button', { name: 'Save examples' })).toBeEnabled()
})

test('the statements are one table; each box holds the text used today, and an empty one uses the default', async ({ page }) => {
  const calls = await mockRaConfig(page)
  await page.goto('/admin/ra-config?tab=texts')
  const table = page.getByRole('table', { name: 'Statements and notes' })
  await expect(table.getByRole('rowheader', { name: 'Risk summary note' })).toBeVisible({ timeout: 60_000 })
  const rows = [
    ['Master building › Type of building, under the field', 'Building type description'],
    ['Assessment › Hazards tab, at the top', 'Hazards introduction'],
    ['Assessment › Result and sign-off tab, at the top, and the report', 'Risk summary note'],
    ['Assessment › Result and sign-off tab, and the report', 'Sign-off statement'],
    ['Assessment › Result and sign-off tab, when the building waits for approval', 'Building approver card'],
    ['Assessment › Hazards tab, under Existing mitigation measures', 'Existing mitigation note'],
  ]
  for (const [where, title] of rows) {
    await expect(table.getByRole('row', { name: new RegExp(title!) })).toContainText(where!)
  }
  await expect(page.getByText('Risk Summary note', { exact: true })).toHaveCount(0)
  const intro = page.getByRole('textbox', { name: 'Hazards introduction' })
  // The text used today, written in the box (not a grey hint), with no error on open.
  await expect(intro).toHaveValue(withTexts(FORMULA).hazard_intro)
  await expect(intro).not.toHaveAttribute('placeholder', /./)
  await expect(page.getByRole('textbox', { name: 'Existing mitigation note' })).toHaveValue(MITIGATION_NOTE)
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Save statements' })).toBeDisabled()

  // Cancel saves nothing; Save sends an empty text as the default (null).
  await intro.fill('Rate every hazard.')
  await page.getByRole('button', { name: 'Save statements' }).click()
  await answer(page, 'Save statements?', 'Cancel')
  expect(calls.some((call) => call.path.endsWith('/texts'))).toBe(false)
  await intro.fill('')
  await page.getByRole('textbox', { name: 'Risk summary note' }).fill('Follow up every High residual risk with CIM.')
  await page.getByRole('button', { name: 'Save statements' }).click()
  await answer(page, 'Save statements?', 'Save statements')
  await expect(page.getByText('Statements and notes saved').first()).toBeVisible()
  expect(calls.find((call) => call.path.endsWith('/texts'))!.body).toMatchObject({ hazard_intro: null, risk_summary_note_en: 'Follow up every High residual risk with CIM.' })
})

test('withdrawing a publish request asks first', async ({ page }) => {
  const calls = await mockRaConfig(page)
  await page.goto('/admin/ra-config?tab=versions')
  await page.getByRole('button', { name: 'Request publish' }).click({ timeout: 60_000 })
  await answer(page, 'Request the publish of 2025-r5?', 'Request publish')
  await page.getByRole('button', { name: 'Withdraw request' }).click()
  await answer(page, 'Withdraw the publish request of 2025-r5?', 'Cancel')
  expect(calls.some((call) => call.path.endsWith('/withdraw-request'))).toBe(false)
})

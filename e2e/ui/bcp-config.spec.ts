import { test, expect } from '@playwright/test'
import { BCP_PERMISSIONS, bcpVersion, mockBcpConfig } from '../fixtures/bcp-config'

test.describe.configure({ timeout: 60000 })

test('opens from the sidebar and shows versions', async ({ page }) => {
  await mockBcpConfig(page)
  await page.goto('/admin/bcp-config')
  await expect(page.getByRole('heading', { name: 'BCP configuration' })).toBeVisible({ timeout: 30000 })
  await expect(page.getByRole('tab', { name: 'Level of disruption' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Start draft' })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Publish/ })).toHaveCount(0)
  await expect(page.getByText('V1 is active, so it is read-only.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Document map' })).toBeVisible()
})

test('request publish is disabled with problems', async ({ page }) => {
  const problem = 'Scope and triggers: X is not a BIA category (Business Critical).'
  await mockBcpConfig(page, { draft: bcpVersion('V2', 'draft', { problems: [problem], can: { edit: true, request_publish: false, withdraw_request: false, publish: false, discard: true } }) })
  await page.goto('/admin/bcp-config')
  await expect(page.getByText('Fix these before requesting the publish')).toBeVisible()
  await expect(page.getByText(problem)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Request publish' })).toBeDisabled()
})

test('edits a glossary term and saves the draft', async ({ page }) => {
  const { calls } = await mockBcpConfig(page, { draft: bcpVersion('V2', 'draft', { revision: 4 }) })
  await page.goto('/admin/bcp-config?tab=glossary')
  const definition = page.getByRole('textbox', { name: 'Definition of Maximum Tolerable Downtime (MTD)' })
  await definition.fill('Waktu maksimum baru.')
  await page.getByRole('button', { name: 'Save glossary' }).click()
  await expect(page.getByText('Glossary saved', { exact: true })).toBeVisible()
  const put = calls.find((call) => call.method === 'PUT' && call.path.endsWith('/parts/glossary'))
  expect(put?.body).toMatchObject({ revision: 4, value: [{ code: 'mtd', definition: 'Waktu maksimum baru.' }, { code: 'rto' }] })
})

test('adding a level adds a column to the criteria matrix', async ({ page }) => {
  await mockBcpConfig(page, { draft: bcpVersion('V2', 'draft') })
  await page.goto('/admin/bcp-config?tab=lod')
  await page.getByRole('button', { name: 'Add level' }).click()
  await page.getByRole('textbox', { name: 'Name of level 6' }).fill('Purple')
  await expect(page.getByRole('columnheader', { name: 'Purple' })).toHaveCount(2)
})

test('publish button follows permission', async ({ page }) => {
  const requested = bcpVersion('V2', 'draft', {
    requested_by: 'Test User', requested_by_id: 1, requested_at: '2026-11-28T03:00:00Z',
    can: { edit: true, request_publish: false, withdraw_request: true, publish: false, discard: false },
  })
  await mockBcpConfig(page, { draft: requested, permissions: BCP_PERMISSIONS.filter((code) => code !== 'bcp.config.publish') })
  await page.goto('/admin/bcp-config?tab=scope')
  await expect(page.getByRole('button', { name: 'Withdraw request' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Publish V2' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Save scope' })).toBeVisible()
})

test('a level saved in the draft but never published can still be removed', async ({ page }) => {
  const draft = bcpVersion('V2', 'draft')
  draft.payload.lod.levels.push({ code: 'purple', label: 'Purple', color: 'neutral' })
  for (const row of draft.payload.lod.criteria) row.descriptions.purple = ''
  for (const row of draft.payload.lod.activation) row.by_level.purple = ''
  draft.locked = { levels: ['amber', 'black', 'green', 'red', 'yellow'], conditions: ['k1_main_site'], columns: {} }
  await mockBcpConfig(page, { draft })
  await page.goto('/admin/bcp-config?tab=lod')
  await expect(page.getByRole('button', { name: 'Remove Purple' })).toBeVisible({ timeout: 30000 })
  await expect(page.getByRole('button', { name: 'Remove Black' })).toHaveCount(0)
})

test('the workaround tab lists the scenarios of each condition', async ({ page }) => {
  await mockBcpConfig(page, { draft: bcpVersion('V2', 'draft') })
  await page.goto('/admin/bcp-config?tab=workaround')
  await expect(page.getByText('Menggunakan lokasi kerja alternatif')).toBeVisible({ timeout: 30000 })
  await expect(page.getByRole('link', { name: 'Edit in Master data' })).toHaveAttribute('href', '/masterdata/bcp-scenarios?condition=k1_main_site')
})

test('administrators configure BCP email templates, toggle summary fields, preview live, and save', async ({ page }) => {
  await mockBcpConfig(page, { draft: bcpVersion('V2', 'draft') })

  const state = {
    templates: {
      approval_turn: {
        subject: 'Your approval is needed for BCP [BCP Reference No.] – [Group]',
        heading: '[BCP Reference No.] – [Group]',
        body: 'The BCP for [Group] is waiting for your [Approval Step] sign-off.\nOpen BCP Approval in BCM Tools to review and approve it.',
        fields: ['org_group', 'directorate', 'ref_no', 'bia_ref_no'],
      },
      returned: {
        subject: 'BCP [BCP Reference No.] was returned for changes',
        heading: '[BCP Reference No.] – [Group]',
        body: '[Initiator] ([Approval Step]) returned this BCP:\n[Remarks / Justification]\nUpdate it in BCP > Manage and submit it again.',
        fields: ['org_group', 'ref_no'],
      },
    },
    catalog: [
      {
        key: 'approval_turn',
        category: 'Approval & Sign-off',
        label: 'Approval Turn Request',
        description: 'Dispatched to the designated signer when the BCP reaches their sign-off stage.',
        default_subject: 'Your approval is needed for BCP [BCP Reference No.] – [Group]',
        default_heading: '[BCP Reference No.] – [Group]',
        default_body: 'The BCP for [Group] is waiting for your [Approval Step] sign-off.\nOpen BCP Approval in BCM Tools to review and approve it.',
        default_fields: ['org_group', 'directorate', 'ref_no', 'bia_ref_no'],
        has_email_actions: false,
        variables: [
          { key: 'ref_no', token: '[BCP Reference No.]', label: 'BCP Reference No.', sample: 'BCP-2026-0001' },
          { key: 'group', token: '[Group]', label: 'Group', sample: 'Enterprise Risk' },
          { key: 'directorate', token: '[Directorate]', label: 'Directorate', sample: 'Risk Management' },
        ],
      },
      {
        key: 'returned',
        category: 'Approval & Sign-off',
        label: 'Returned for Changes',
        description: 'Dispatched to BCP owners when a signer returns the plan for revisions.',
        default_subject: 'BCP [BCP Reference No.] was returned for changes',
        default_heading: '[BCP Reference No.] – [Group]',
        default_body: '[Initiator] ([Approval Step]) returned this BCP:\n[Remarks / Justification]\nUpdate it in BCP > Manage and submit it again.',
        default_fields: ['org_group', 'ref_no'],
        has_email_actions: false,
        variables: [
          { key: 'ref_no', token: '[BCP Reference No.]', label: 'BCP Reference No.', sample: 'BCP-2026-0001' },
          { key: 'group', token: '[Group]', label: 'Group', sample: 'Enterprise Risk' },
          { key: 'directorate', token: '[Directorate]', label: 'Directorate', sample: 'Risk Management' },
          { key: 'reason', token: '[Remarks / Justification]', label: 'Remarks / Justification', sample: 'Please clarify fallback contact numbers.' },
        ],
      },
    ],
    fields: [
      { key: 'org_group', label: 'Group', sample: 'Enterprise Risk' },
      { key: 'sub_directorate', label: 'Sub-Directorate', sample: 'Enterprise Risk Management' },
      { key: 'directorate', label: 'Directorate', sample: 'Risk Management' },
      { key: 'ref_no', label: 'BCP ref. no.', sample: 'BCP-2026-0001' },
      { key: 'bia_ref_no', label: 'Source BIA', sample: 'BIA-2026-0022' },
    ],
    updated_at: '2026-12-10T09:00:00Z',
    updated_by: 'Rina',
  }

  let savedBody: Record<string, unknown> | null = null
  await page.route('**/api/bcp/email-templates/preview', async (route) => {
    const req = route.request().postDataJSON() as { key: string, subject: string, heading?: string, body: string, fields: string[] }
    const renderedSubject = req.subject
      .replaceAll('[BCP Reference No.]', 'BCP-2026-0001')
      .replaceAll('[Group]', 'Enterprise Risk')
      .replaceAll('[Directorate]', 'Risk Management')
    return route.fulfill({
      json: {
        subject: renderedSubject,
        heading: req.heading ?? renderedSubject,
        has_email_actions: false,
        html: `<html><body><p>${req.body}</p><p>Fields: ${req.fields.join(', ')}</p></body></html>`,
      },
    })
  })
  await page.route('**/api/bcp/email-templates', async (route) => {
    if (route.request().method() === 'PUT') {
      savedBody = route.request().postDataJSON() as Record<string, unknown>
      state.templates = savedBody.templates as typeof state.templates
      return route.fulfill({ json: state })
    }
    return route.fulfill({ json: state })
  })

  await page.goto('/admin/bcp-config?tab=email-templates')
  await expect(page.getByRole('heading', { name: 'Approval Turn Request' })).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText('Your approval is needed for BCP BCP-2026-0001 – Enterprise Risk')).toBeVisible()
  await expect(page.getByText(/Direct Email Decision Controls/)).toHaveCount(0)

  await page.getByRole('button', { name: /Returned for Changes/ }).click()
  await expect(page.getByRole('heading', { name: 'Returned for Changes' })).toBeVisible()

  await page.getByLabel('Subject Line').fill('[Action Required] BCP Returned — [BCP Reference No.]')
  await page.getByLabel('Email Header Title').fill('[BCP Reference No.] — [Group]')
  await page.getByLabel('Notification Message').click()
  await page.getByRole('button', { name: 'Directorate', exact: true }).click()
  await page.getByRole('checkbox', { name: 'Show Directorate' }).click()

  await expect(page.getByText('[Action Required] BCP Returned — BCP-2026-0001')).toBeVisible()

  await page.getByRole('button', { name: 'Save Configuration' }).click()
  await expect(page.getByText('Email configuration saved', { exact: true })).toBeVisible()

  const sentTemplates = savedBody?.templates as Record<string, { subject: string, heading: string, body: string, fields: string[] }>
  expect(sentTemplates.returned?.subject).toBe('[Action Required] BCP Returned — [BCP Reference No.]')
  expect(sentTemplates.returned?.heading).toBe('[BCP Reference No.] — [Group]')
  expect(sentTemplates.returned?.body).toContain('[Directorate]')
  expect(sentTemplates.returned?.fields).toEqual(['org_group', 'ref_no', 'directorate'])
})

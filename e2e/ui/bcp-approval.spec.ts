import { expect, test } from '@playwright/test'
import type { BcpPlan } from '../../app/composables/useBcp'
import { ALL_PERMISSIONS, signIn } from '../fixtures/auth'
import { BEHIND, bcpPlan } from '../fixtures/bcp'

test.describe.configure({ timeout: 90000 })

function submittedBcp(extra: Partial<BcpPlan> = {}): BcpPlan {
  return bcpPlan({
    status: 'in_approval',
    revision: 4,
    permissions: { can_edit: false, can_view: true },
    can_submit: false,
    can_decide: true,
    can_board_act: true,
    pending_step: 'rtf_lead',
    submitted_at: '2026-11-30T03:00:00Z',
    signoffs: [
      {
        id: 11,
        code: 'rtf_lead',
        group: 'prepared',
        title: 'Disiapkan oleh: Ketua RTF',
        signer_mode: 'plan_role',
        bcm_role: null,
        user_id: 1,
        name: 'Test User',
        position: 'Trade Ops Head',
        required: true,
        status: 'pending',
        current: true,
        pending_since: '2026-11-30T03:00:00Z',
        decided_at: null,
        note: null,
        on_behalf_by: null,
        evidence_attachment_id: null,
        evidence_filename: null,
      },
      {
        id: 12,
        code: 'head_of',
        group: 'approval',
        title: 'Approval by: Head of terkait',
        signer_mode: 'chosen',
        bcm_role: null,
        user_id: 42,
        name: 'Hana Head',
        position: 'Operations Director',
        required: true,
        status: 'pending',
        current: false,
        pending_since: null,
        decided_at: null,
        note: null,
        on_behalf_by: null,
        evidence_attachment_id: null,
        evidence_filename: null,
      },
    ],
    events: [
      { id: 3, action: 'submitted', actor: 'Alan Coordinator', detail: {}, at: '2026-11-30T03:00:00Z' },
      { id: 2, action: 'created', actor: 'Alan Coordinator', detail: {}, at: '2026-11-28T02:00:00Z' },
    ],
    ...extra,
  })
}

test('BCP approval inbox, approve step, return for changes, history and BCM board', async ({ page }) => {
  await signIn(page, {
    permissions: [...ALL_PERMISSIONS, 'bcp.access', 'bcp.approval.manage'],
  })

  let currentPlan = submittedBcp()
  const calls: { method: string, path: string, body?: unknown }[] = []

  await page.route('**/api/bcp/**', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const path = url.pathname
    const method = req.method()
    const body = method === 'POST' && req.headers()['content-type']?.includes('application/json')
      ? req.postDataJSON()
      : undefined
    calls.push({ method, path, body })

    if (path === '/api/bcp/approvals/inbox') {
      return route.fulfill({
        json: {
          thresholds: { reminder_days: 3, escalation_days: 7 },
          items: currentPlan.status === 'in_approval' && currentPlan.can_decide
            ? [{
                id: currentPlan.id,
                ref_no: currentPlan.ref_no,
                name: currentPlan.name,
                org_group: currentPlan.group.org_group,
                sub_directorate: currentPlan.group.sub_directorate,
                directorate: currentPlan.group.directorate,
                critical: 1,
                config_code: 'V1',
                bia_id: 11,
                bia_ref_no: 'BIA-2026-0001',
                needs_sync: true,
                step_code: 'rtf_lead',
                step_title: 'Disiapkan oleh: Ketua RTF',
                submitted_by: 'Alan Coordinator',
                submitted_at: currentPlan.submitted_at,
                waiting_since: '2026-11-30',
                working_days_waiting: 0,
              }]
            : [],
          total: currentPlan.status === 'in_approval' && currentPlan.can_decide ? 1 : 0,
          page: 1,
          per_page: 20,
        },
      })
    }
    if (path === '/api/bcp/approvals/upcoming') {
      return route.fulfill({ json: { items: [], total: 0, page: 1, per_page: 10 } })
    }
    if (path === '/api/bcp/approvals/history') {
      return route.fulfill({
        json: {
          items: [{
            id: 99,
            plan_id: currentPlan.id,
            ref_no: currentPlan.ref_no,
            name: currentPlan.name,
            org_group: currentPlan.group.org_group,
            directorate: currentPlan.group.directorate,
            action: 'approved',
            step_title: 'Disiapkan oleh: Ketua RTF',
            note: 'Looks good',
            at: '2026-11-30T03:10:00Z',
            status_now: currentPlan.status,
            pending_step: currentPlan.pending_step,
          }],
          total: 1,
          page: 1,
          per_page: 20,
        },
      })
    }
    if (path === '/api/bcp/approvals/board') {
      return route.fulfill({
        json: {
          thresholds: { reminder_days: 3, escalation_days: 7 },
          directorates: ['Operations, Technology, Analytics & AI'],
          items: currentPlan.status === 'in_approval'
            ? [{
                id: currentPlan.id,
                ref_no: currentPlan.ref_no,
                name: currentPlan.name,
                org_group: currentPlan.group.org_group,
                sub_directorate: currentPlan.group.sub_directorate,
                directorate: currentPlan.group.directorate,
                critical: 1,
                config_code: 'V1',
                bia_id: 11,
                bia_ref_no: 'BIA-2026-0001',
                needs_sync: true,
                step_code: 'head_of',
                step_group: 'approval',
                step_title: 'Approval by: Head of terkait',
                approver: 'Hana Head',
                approver_id: 42,
                submitted_by: 'Alan Coordinator',
                submitted_at: currentPlan.submitted_at,
                waiting_since: '2026-11-30',
                working_days_waiting: 1,
                can_act: true,
                can_nudge: true,
                steps: currentPlan.signoffs,
              },
              {
                id: 8,
                ref_no: 'BCP-2026-0002',
                name: 'Own BCP Group',
                org_group: 'Own BCP Group',
                sub_directorate: 'Digital Banking',
                directorate: 'Operations, Technology, Analytics & AI',
                critical: 1,
                config_code: 'V1',
                bia_id: 12,
                bia_ref_no: 'BIA-2026-0002',
                needs_sync: false,
                step_code: 'head_of',
                step_group: 'approval',
                step_title: 'Approval by: Head of terkait',
                approver: 'Hana Head',
                approver_id: 42,
                submitted_by: 'Test User',
                submitted_at: currentPlan.submitted_at,
                waiting_since: '2026-11-30',
                working_days_waiting: 1,
                can_act: false,
                can_nudge: true,
                steps: currentPlan.signoffs,
              }]
            : [],
          total: currentPlan.status === 'in_approval' ? 2 : 0,
          page: 1,
          per_page: 20,
        },
      })
    }
    if (path === '/api/bcp/plans/7' && method === 'GET') {
      return route.fulfill({
        json: {
          ...currentPlan,
          sync: BEHIND,
          can_comment: true,
          comments: currentPlan.comments ?? [],
          config: {
            ...currentPlan.config,
            document: { review_period_months: 12, test_period_months: 12, template_label: 'ver.23_2026' },
          },
        },
      })
    }
    if (path === '/api/bcp/plans/7/activity') {
      const group = url.searchParams.get('group')
      const rows = [
        { id: 2, event: 'bcp.submitted', username: 'alan@example.com', actor: 'Alan Coordinator', target_type: 'bcp_plans', target_id: 7, detail: { ref_no: 'BCP-2026-0001', org_group: 'Trade Operations' }, ip: '10.0.0.2', created_at: '2026-11-30T03:00:00Z' },
        { id: 1, event: 'bcp.saved', username: 'alan@example.com', actor: 'Alan Coordinator', target_type: 'bcp_plans', target_id: 7, detail: { ref_no: 'BCP-2026-0001', org_group: 'Trade Operations', section: 'locations' }, ip: '10.0.0.2', created_at: '2026-11-29T02:00:00Z' },
      ]
      const items = group ? rows.filter((row) => (group === 'signoff' ? row.event === 'bcp.submitted' : row.event === 'bcp.saved')) : rows
      return route.fulfill({ json: { items, page: 1, per_page: 20, total: items.length, pages: 1 } })
    }
    if (path === '/api/bcp/plans/7/comments' && method === 'POST') {
      const nextList = [
        ...(currentPlan.comments ?? []),
        {
          id: 100 + (currentPlan.comments?.length ?? 0) + 1,
          tab: (body as { tab: string }).tab,
          tab_label: (body as { tab: string }).tab === 'locations' ? 'Locations' : 'Summary BIA',
          step_title: 'Disiapkan oleh: Ketua RTF',
          author_id: 1,
          author: 'Test User',
          body: (body as { body: string }).body,
          created_at: '2026-12-01T02:00:00Z',
        },
      ]
      const comment = nextList[nextList.length - 1]
      currentPlan = { ...currentPlan, comments: nextList }
      return route.fulfill({ status: 201, json: { comment, items: nextList } })
    }
    if (path === '/api/bcp/plans/7/approve' && method === 'POST') {
      currentPlan = submittedBcp({
        can_decide: false,
        pending_step: 'head_of',
        signoffs: currentPlan.signoffs.map((s) =>
          s.code === 'rtf_lead'
            ? { ...s, status: 'approved', current: false, decided_at: '2026-11-30T03:10:00Z', note: 'Looks good' }
            : { ...s, current: true },
        ),
      })
      return route.fulfill({ json: currentPlan })
    }
    return route.fulfill({ status: 404, json: { error: 'Not found' } })
  })

  await page.route('**/api/users**', (route) =>
    route.fulfill({ json: { items: [{ id: 55, username: 'budi', email: 'budi@example.com', display_name: 'Budi Backup', is_active: true }] } }),
  )

  await page.goto('/bcp/approval')
  await expect(page.getByRole('heading', { name: /Waiting for me \(1\)/ })).toBeVisible({ timeout: 30000 })
  await expect(page.getByText('Nothing is on its way to you.')).toBeVisible()
  await expect(page.getByText('Sync needed')).toBeVisible()
  await page.getByText('BCP-2026-0001 · Trade Operations').first().click()

  await expect(page).toHaveURL(/\/bcp\/approval\/7$/, { timeout: 30000 })
  await expect(page.getByText('Waiting for your sign-off as Disiapkan oleh: Ketua RTF')).toBeVisible({ timeout: 30000 })
  await expect(page.getByText('Approvers can return it to draft so the coordinator syncs it.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Summary PDF' })).toHaveAttribute('href', '/api/bcp/plans/7/approval-summary.pdf')

  await page.getByRole('textbox', { name: 'Review comment' }).fill('Check RTO of Murex')
  await page.getByRole('button', { name: 'Post comment' }).click()
  await expect(page.getByText('Check RTO of Murex').first()).toBeVisible()

  // Switch to Locations tab and add a per-tab comment directly inside the tab.
  await page.getByRole('tab', { name: /Locations/ }).click()
  await expect(page.getByText('Review comments · Locations (0)')).toBeVisible()
  await page.getByRole('textbox', { name: 'Comment on Locations' }).fill('Verify backup site floor')
  await page.getByRole('button', { name: 'Add comment' }).click()
  await expect(page.getByText('Verify backup site floor').first()).toBeVisible()

  // Workflow History tab in BCP > Approval > [id] shows scoped audit history + Excel/PDF exports.
  await page.getByRole('tab', { name: /Workflow History/ }).click()
  await expect(page.getByRole('heading', { name: /Activity & audit history · BCP-2026-0001/ })).toBeVisible()
  await expect(page.getByText('Submitted for approval').first()).toBeVisible()
  await expect(page.getByText('Saved BCP tab').first()).toBeVisible()
  await expect(page.getByRole('link', { name: 'Export Excel' })).toHaveAttribute('href', '/api/bcp/plans/7/activity.xlsx')
  await expect(page.getByRole('link', { name: 'Download PDF' })).toHaveAttribute('href', '/api/bcp/plans/7/activity.pdf')
  await page.getByRole('button', { name: 'Table' }).click()
  const historyTable = page.getByRole('table', { name: /Audit and activity history/ })
  await expect(historyTable.getByText('Locations')).toBeVisible()
  await page.getByLabel('Activity group').click()
  await page.getByRole('option', { name: 'Sign-off & approvals' }).click()
  await expect(historyTable.getByText('Saved BCP tab')).toHaveCount(0)
  await expect(historyTable.getByText('Submitted for approval')).toBeVisible()

  // Detail is read-only (no Save summary or Submit for approval).
  await expect(page.getByRole('button', { name: 'Save summary' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Submit for approval' })).toHaveCount(0)

  // Approve step advances workflow and stays on the detail page without blanking out.
  await page.getByRole('button', { name: 'Approve', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox', { name: /Note/i }).fill('Looks good')
  await dialog.getByRole('button', { name: 'Approve', exact: true }).click()
  await expect(page.getByText('Approved', { exact: true }).first()).toBeVisible()
  await expect(page).toHaveURL(/\/bcp\/approval\/7/)
  await expect(page.getByText('Waiting for your sign-off as Disiapkan oleh: Ketua RTF')).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Summary PDF' })).toBeVisible()
  expect(calls.find((c) => c.path === '/api/bcp/plans/7/approve')?.body).toEqual({ note: 'Looks good' })

  // Back button returns to the BCP Approval inbox.
  await page.getByRole('link', { name: 'Back', exact: true }).click()
  await expect(page).toHaveURL(/\/bcp\/approval$/)
  await expect(page.getByRole('heading', { name: /Waiting for me/i })).toBeVisible()

  // Check History and BCM board tabs.
  await page.goto('/bcp/approval?tab=history')
  await expect(page.getByText('BCP-2026-0001 · Trade Operations').first()).toBeVisible({ timeout: 30000 })

  await page.getByRole('tab', { name: /BCM board/ }).click()
  await expect(page).toHaveURL(/tab=board/, { timeout: 15000 })
  await expect(page.getByRole('heading', { name: /Active BCP approvals \(2\)/ })).toBeVisible({ timeout: 30000 })
  await expect(page.getByText(/Administrator view: assign or reassign any pending approval step/)).toBeVisible()
  await expect(page.getByText('Your own BCP: reminders only')).toBeVisible()
  await expect(page.getByRole('columnheader', { name: /Escalated on/ })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Export to Excel' })).toBeVisible()

  // Administrator cannot reassign or approve on behalf of their own BCP (can_act: false).
  const ownActButtons = page.getByRole('row', { name: /BCP-2026-0002/ }).getByRole('button')
  await ownActButtons.last().click()
  await expect(page.getByRole('menuitem', { name: 'Send reminder' })).toBeEnabled()
  await expect(page.getByRole('menuitem', { name: 'Assign / Reassign approver' })).toBeDisabled()
  await expect(page.getByRole('menuitem', { name: 'Approve on behalf' })).toBeDisabled()
  await page.keyboard.press('Escape')
})

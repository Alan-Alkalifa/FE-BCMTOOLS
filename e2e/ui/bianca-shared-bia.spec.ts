import { test, expect } from '@playwright/test'
import { signIn, ALL_PERMISSIONS } from '../fixtures/auth'
import type { BiancaConfigPayload, BiancaConfigVersion } from '../../app/composables/useBiancaConfigAdmin'

test.describe.configure({ timeout: 60000 })

const permissions = [
  ...ALL_PERMISSIONS,
  'bianca.access',
  'bianca.create',
  'bianca.monitor.all',
  'bianca.approval.manage',
  'bianca.config.view',
  'bianca.config.manage',
  'bianca.config.publish',
]

function configPayload(): BiancaConfigPayload {
  return {
    periods: ['4 hours', 'Day 1'],
    suggested_mtd: ['4 hours', '1 day'],
    expected_mtd: [{ value: '4 hours', category: 'Business Critical' }],
    dependency_mtd: ['4 hours', 'NA', 'SLA'],
    percentages: ['0%', '100%'],
    upstream_capacity: ['0%', '100%', 'NA', 'SLA'],
    yes_no: ['Yes', 'No'],
    downstream_capacity: ['0%', '100%', 'NA', 'SLA'],
    generic_values: ['0%', '100%', 'NA', 'SLA'],
    expected_support_capacity: ['0%', '100%', 'NA', 'SLA'],
    financial_bands: [{ code: 'very_high', label: 'Very High', description: 'IDR 4 Billion' }],
    impact_matrix: [{ score: 3, regulatory: 'Breach of laws', customer: '>20% affected' }],
    system_usage: ['Minimal Dependency', 'Full Dependency', 'Partial Dependency'],
    alt_site_strategies: ['Hyspace'],
    frequencies: ['Daily'],
    scores: [1, 2, 3],
    loss_alert_idr: 4000000000,
    score_alert: 3,
    hours_per_day: 24,
    days_per_week: 7,
    max_functions: 30,
    it_slots: 4,
    dependency_slots: 4,
    staff_grades: [
      { code: 'staff_senior', label: 'Senior Management', min_level: 1, max_level: 3, active: true, requires_note: false },
      { code: 'staff_middle', label: 'Middle Management', min_level: 4, max_level: 5, active: true, requires_note: false },
      { code: 'staff_manager', label: 'Executive–Manager', min_level: 6, max_level: 9, active: true, requires_note: false },
      { code: 'staff_non_staff', label: 'Non Staff–Staff', min_level: 10, max_level: 11, active: true, requires_note: false },
      { code: 'staff_others', label: 'Others', min_level: null, max_level: null, active: true, requires_note: true },
    ],
    signoff_steps: [
      { code: 'bcm_coordinator', title: 'Prepared by', required: true, signer_mode: 'creator', user_id: null },
      { code: 'group_head', title: 'Group Head', required: true, signer_mode: 'chosen', user_id: null },
      { code: 'bcm_head', title: 'BCM Head', required: true, signer_mode: 'chosen', user_id: null },
    ],
    shared_bia_approval: {
      require_approval: true,
      origin_steps: [],
      target_steps: ['group_head', 'bcm_head'],
    },
    guides: { attestation: 'I confirm this BIA.', suggested_mtd: 'Follow the workbook guide.' },
  }
}

function draftVersion(): BiancaConfigVersion {
  return {
    id: 2,
    code: 'V2',
    name: 'Draft Shared BIA',
    notes: null,
    status: 'draft',
    revision: 1,
    requested_by_id: null,
    requested_at: null,
    published_at: null,
    used_by: 0,
    payload: configPayload(),
    changes: [],
  }
}

test('BIA Configuration displays Origin and Target Shared BIA approval checklists including Prepared by', async ({ page }) => {
  await signIn(page, { permissions })
  let savedPayload: BiancaConfigPayload | undefined
  let current = draftVersion()

  await page.route(/\/api\/admin\/bianca-config\/versions(?:\/.*)?$/, async (route) => {
    const req = route.request()
    if (req.method() === 'PUT') {
      const body = req.postDataJSON() as { payload: BiancaConfigPayload }
      savedPayload = body.payload
      current = { ...current, revision: current.revision + 1, payload: body.payload }
      return route.fulfill({ json: current })
    }
    if (req.method() === 'GET' && req.url().includes('/versions/2')) {
      return route.fulfill({ json: current })
    }
    return route.fulfill({ json: { items: [current] } })
  })

  await page.goto('/admin/bianca-config?version=2&tab=steps')
  await expect(page.getByRole('heading', { name: 'Cancelled & Shared BIA approval' })).toBeVisible({ timeout: 45000 })
  await expect(page.getByRole('switch', { name: 'Require approval when assigning a Shared BIA' })).toBeChecked()

  // Both Prepared by and approver checkboxes appear on the Origin checklist
  const originCoord = page.getByRole('checkbox', { name: 'Origin: Prepared by' })
  await expect(originCoord).toBeVisible()
  await originCoord.check()

  await page.getByRole('button', { name: 'Save draft' }).first().click()
  await expect.poll(() => savedPayload?.shared_bia_approval?.origin_steps).toEqual(['bcm_coordinator'])
})

test('BIA Monitoring Cancelled & Shared queue assigns a Target BIA and Shared BIA approval activates it', async ({ page }) => {
  await signIn(page, { permissions })
  let linkStatus: 'pending_decision' | 'pending_approval' | 'active' = 'pending_decision'
  let linkTarget: { id: number, ref_no: string, status: string, directorate: string, sub_directorate: string, org_group: string } | null = null

  const makeLink = () => ({
    id: 11,
    status: linkStatus,
    status_label: linkStatus === 'active' ? 'Shared' : linkStatus === 'pending_approval' ? 'Shared BIA in approval' : 'Needs Shared BIA',
    source_assessment_id: 101,
    source_prior_status: 'draft',
    source_directorate: 'IT Directorate',
    source_sub_directorate: 'Infra',
    source_org_group: 'Legacy Ops',
    source: { id: 101, ref_no: 'BIA-2026-0101', status: 'cancelled', directorate: 'IT Directorate', sub_directorate: 'Infra', org_group: 'Legacy Ops' },
    target_assessment_id: linkTarget?.id ?? null,
    target: linkTarget,
    cancel_reason: 'Merged into Data Center',
    cancelled_by: 'Admin User',
    cancelled_at: '2026-12-14T02:00:00Z',
    share_note: 'Consolidated coverage',
    decision_note: null,
    submitted_by: 'Admin User',
    submitted_at: linkStatus === 'pending_decision' ? null : '2026-12-14T02:05:00Z',
    approved_at: linkStatus === 'active' ? '2026-12-14T02:10:00Z' : null,
    pending_step_seq: linkStatus === 'pending_approval' ? 1 : null,
    current_step: linkStatus === 'pending_approval'
      ? { seq: 1, side: 'target', role: 'group_head', title: 'Group Head', user_id: 2, name: 'Rina Approver' }
      : null,
    signoffs: linkStatus === 'pending_decision'
      ? []
      : [
          {
            id: 501,
            seq: 1,
            side: 'target',
            role: 'group_head',
            title: 'Group Head',
            user_id: 2,
            name: 'Rina Approver',
            designation: 'VP',
            status: linkStatus === 'active' ? 'approved' : 'pending',
            current: linkStatus === 'pending_approval',
            decided_at: linkStatus === 'active' ? '2026-12-14T02:10:00Z' : null,
            decision_note: null,
            pending_since: '2026-12-14T02:05:00Z',
          },
        ],
    can_decide: linkStatus === 'pending_approval',
    can_act_on_behalf: false,
  })

  await page.route('**/api/bianca/**', async (route) => {
    const req = route.request()
    const path = new URL(req.url()).pathname
    if (path.endsWith('/monitoring/cancelled-shared')) {
      return route.fulfill({
        json: {
          items: [makeLink()],
          counts: {
            total: 1,
            pending_decision: linkStatus === 'pending_decision' ? 1 : 0,
            pending_approval: linkStatus === 'pending_approval' ? 1 : 0,
            active: linkStatus === 'active' ? 1 : 0,
            rejected: 0,
            closed_only: 0,
            unlinked: 0,
          },
        },
      })
    }
    if (path.endsWith('/assessments/101/shared-targets')) {
      return route.fulfill({
        json: {
          source: { id: 101, ref_no: 'BIA-2026-0101', status: 'cancelled', directorate: 'IT Directorate', sub_directorate: 'Infra', org_group: 'Legacy Ops' },
          items: [
            { id: 202, ref_no: 'BIA-2026-0202', directorate: 'IT Directorate', sub_directorate: 'Infra', org_group: 'Data Center', finalised_at: '2026-11-01', function_count: 3 },
          ],
        },
      })
    }
    if (path.endsWith('/shared-links/preview')) {
      return route.fulfill({
        json: {
          require_approval: true,
          origin_steps: [],
          target_steps: ['group_head'],
          steps: [
            { key: 'target:group_head', side: 'target', role: 'group_head', title: 'Group Head', bcm_role: 'group_head', signer_mode: 'chosen', user_id: 2, source: 'signoff', needs_picker: false, name: 'Rina Approver', designation: 'VP' },
          ],
        },
      })
    }
    if (path.endsWith('/shared-links/11/assign')) {
      linkStatus = 'pending_approval'
      linkTarget = { id: 202, ref_no: 'BIA-2026-0202', status: 'final', directorate: 'IT Directorate', sub_directorate: 'Infra', org_group: 'Data Center' }
      return route.fulfill({ json: makeLink() })
    }
    if (path.endsWith('/approvals/shared/11')) {
      return route.fulfill({ json: makeLink() })
    }
    if (path.endsWith('/approvals/shared/11/approve')) {
      linkStatus = 'active'
      return route.fulfill({ json: makeLink() })
    }
    if (path.endsWith('/monitoring/org-values')) return route.fulfill({ json: { directorates: [], sub_directorates: [], groups: [] } })
    return route.fulfill({ json: { items: [], total: 0, page: 1, per_page: 20 } })
  })

  await page.goto('/bianca/monitoring?tab=cancelled')
  await expect(page.getByText('BIA-2026-0101')).toBeVisible({ timeout: 45000 })
  await expect(page.getByRole('button', { name: 'Assign Shared BIA' })).toBeVisible()

  await page.getByRole('button', { name: 'Assign Shared BIA' }).click()
  await expect(page.getByRole('heading', { name: 'Assign Target Shared BIA' })).toBeVisible()
  await page.getByLabel('Target Shared BIA selector').click()
  await page.getByRole('option', { name: /BIA-2026-0202/ }).click()
  await expect(page.getByText('Rina Approver')).toBeVisible()
  await page.getByRole('button', { name: 'Submit for Approval' }).click()

  await expect(page.getByRole('link', { name: 'Open approval' })).toBeVisible()

  await page.goto('/bianca/approval/shared/11')
  await expect(page.getByRole('heading', { name: /Shared BIA · BIA-2026-0101/ })).toBeVisible({ timeout: 45000 })
  await page.getByRole('button', { name: 'Approve & Activate Shared BIA' }).click()
  await page.getByRole('button', { name: 'Confirm approval' }).click()
  await expect(page.getByText('Shared BIA approved and active')).toBeVisible()
})

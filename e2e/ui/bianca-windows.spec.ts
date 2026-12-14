import { expect, test } from '@playwright/test'
import { ALL_PERMISSIONS, signIn } from '../fixtures/auth'
import type { BiancaConfigPayload, BiancaConfigVersion } from '../../app/composables/useBiancaConfigAdmin'

const permissions = [
  ...ALL_PERMISSIONS,
  'bianca.access',
  'bianca.create',
  'bianca.config.view',
  'bianca.config.manage',
  'bianca.config.publish',
  'bianca.window.exception',
  'bianca.control_center.view',
]

function payload(): BiancaConfigPayload {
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
    review_period_months: 12,
    window_reasons: { new_group: 'all_year', annual_review: 'all_year' },
    staff_grades: [
      { code: 'staff_senior', label: 'Senior Management', min_level: 1, max_level: 3, active: true, requires_note: false },
    ],
    signoff_steps: ['bcm_coordinator', 'group_head', 'head_of', 'bcm_head'].map((code, i) => ({
      code,
      title: code,
      required: true,
      signer_mode: i === 0 ? 'creator' : 'chosen',
      user_id: null,
    })),
    guides: { attestation: 'I confirm this BIA.', suggested_mtd: 'Follow the workbook guide.' },
  }
}

function version(): BiancaConfigVersion {
  return {
    id: 1,
    code: 'V1',
    name: 'BIA workbook baseline',
    notes: null,
    status: 'active',
    revision: 1,
    requested_by_id: null,
    requested_at: null,
    published_at: null,
    used_by: 0,
    payload: payload(),
    changes: [],
    windows: [],
  }
}

test.setTimeout(90_000)

test('administrators configure BIANCA assessment windows, manage window exceptions, and see closed state', async ({ page }) => {
  await signIn(page, { permissions })

  const draftVersion = {
    ...version(),
    id: 2,
    code: 'V2',
    status: 'draft',
    payload: {
      ...version().payload,
      window_reasons: { new_group: 'all_year', annual_review: 'all_year' },
    },
    windows: [] as unknown[],
  }
  let savedWindowsBody: Record<string, unknown> | null = null

  await page.route(/\/api\/admin\/bianca-config\/versions(?:\/\d+\/windows)?$/, async (route) => {
    const req = route.request()
    if (req.url().endsWith('/windows') && req.method() === 'PUT') {
      savedWindowsBody = req.postDataJSON() as Record<string, unknown>
      draftVersion.payload.window_reasons = (savedWindowsBody.window_reasons as typeof draftVersion.payload.window_reasons)
      draftVersion.windows = savedWindowsBody.windows as unknown[]
      return route.fulfill({ json: draftVersion })
    }
    return route.fulfill({ json: { items: [draftVersion] } })
  })

  await page.goto('/admin/bianca-config?tab=windows')
  await expect(page.getByRole('heading', { name: 'Reason availability' })).toBeVisible({ timeout: 30_000 })
  await page.getByLabel('Annual review availability').click()
  await page.getByRole('option', { name: 'Windows only' }).click()
  await page.getByRole('button', { name: 'Add window' }).click()
  await page.getByLabel('Year of window 1').click()
  await page.getByRole('option', { name: '2027' }).click()
  await page.getByLabel('Quarter of window 1').click()
  await page.getByRole('option', { name: /Q2/ }).click()
  await page.getByRole('button', { name: 'Save windows' }).click()
  await expect(page.getByText('Assessment windows saved', { exact: true })).toBeVisible()
  expect((savedWindowsBody?.windows as unknown[])?.length).toBe(1)
  expect((savedWindowsBody?.window_reasons as Record<string, string>)?.annual_review).toBe('windows')

  // Window exceptions page: grant modal & closed manage banner
  const exceptions: Record<string, unknown>[] = []
  await page.route('**/api/bianca/org-options**', async (route) => {
    const url = new URL(route.request().url())
    if (!url.searchParams.get('directorate')) {
      return route.fulfill({ json: { directorates: ['Risk Management'], sub_directorates: [], groups: [] } })
    }
    if (!url.searchParams.get('sub_directorate')) {
      return route.fulfill({ json: { directorates: [], sub_directorates: ['Enterprise Risk Management'], groups: [] } })
    }
    return route.fulfill({ json: { directorates: [], sub_directorates: [], groups: ['Enterprise Risk'] } })
  })
  await page.route('**/api/bianca/window-exceptions**', async (route) => {
    const req = route.request()
    if (req.method() === 'POST') {
      const body = req.postDataJSON() as Record<string, unknown>
      const row = {
        id: 11,
        ...body,
        granted_by: 'Rina Admin',
        granted_at: '2027-04-15T03:00:00Z',
        updated_by: null,
        updated_at: null,
        revoked_by: null,
        revoked_at: null,
        active: true,
      }
      exceptions.push(row)
      return route.fulfill({ status: 201, json: row })
    }
    return route.fulfill({
      json: {
        items: exceptions,
        reasons: [{ code: 'annual_review', label: 'Annual review', kind: 'annual', availability: 'windows' }],
      },
    })
  })

  // The old page opens the Window exceptions tab of BIA > BCM Control Center (14 Dec 2026).
  await page.goto('/bianca/window-exceptions')
  await expect(page).toHaveURL(/\/bianca\/control-center\?tab=exceptions/)
  const exceptionsPanel = page.getByRole('tabpanel', { name: 'Window exceptions' })
  await expect(exceptionsPanel.getByRole('button', { name: 'Grant exception' })).toBeVisible({ timeout: 30_000 })
  await exceptionsPanel.getByRole('button', { name: 'Grant exception' }).click()
  await expect(page.getByText('Grant a window exception')).toBeVisible()
  await page.getByRole('button', { name: 'Cancel' }).click()

  // Manage page: closed window banner + closed draft badge
  await page.route('**/api/bianca/windows/current**', (route) =>
    route.fulfill({
      json: {
        reasons: [
          { code: 'new_group', label: 'Initial assessment', kind: 'initial', availability: 'all_year', open: true, window: null, next_window: null },
          { code: 'annual_review', label: 'Annual review', kind: 'annual', availability: 'windows', open: false, window: null, next_window: null },
        ],
      },
    }),
  )
  await page.route('**/api/bianca/assessments**', (route) =>
    route.fulfill({
      json: {
        items: [
          {
            id: 501,
            ref_no: 'BIA-2027-0501',
            directorate: 'Risk Management',
            sub_directorate: 'Enterprise Risk Management',
            org_group: 'Enterprise Risk',
            status: 'draft',
            status_label: 'Draft',
            in_revision: false,
            edit_until: '2027-03-31',
            window_phase: 'closed',
            input_method: 'web',
            completion: { ready: false, missing: 2 },
            can_edit: false,
            can_delete: false,
          },
        ],
        total: 1,
        pages: 1,
      },
    }),
  )

  await page.goto('/bianca/manage')
  await expect(page.getByText('Window closed').first()).toBeVisible({ timeout: 30_000 })
})

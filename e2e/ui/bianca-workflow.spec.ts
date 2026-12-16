import { expect, test, type Page } from '@playwright/test'
import { signIn, ALL_PERMISSIONS } from '../fixtures/auth'

test.setTimeout(90_000)

const BIANCA_PERMISSIONS = [
  ...ALL_PERMISSIONS,
  'bianca.access',
  'bianca.create',
  'bianca.view_all',
  'bianca.monitor',
  'bianca.report.download',
  'bianca.approval.manage',
  'bianca.settings.manage',
  'bianca.config.view',
  'bianca.control_center.view',
]

function makeLookups() {
  return {
    periods: ['4 hours', 'Day 1', 'Day 2', 'Day 3', 'Week 1', 'Week 2', 'Week 3', 'Week 4'],
    suggested_mtd: ['4 hours', '1 day', '2 days', '5 days'],
    expected_mtd: [
      { value: '4 hours', category: 'Business Critical' },
      { value: '1 day', category: 'Important' },
      { value: '5 days', category: 'Others' },
    ],
    dependency_mtd: ['4 hours', '1 day', 'NA', 'SLA'],
    percentages: ['0%', '50%', '100%'],
    upstream_capacity: ['0%', '50%', '100%', 'NA', 'SLA'],
    yes_no: ['Yes', 'No'],
    downstream_capacity: ['0%', '50%', '100%', 'NA', 'SLA'],
    generic_values: ['0%', '50%', '100%', 'NA', 'SLA'],
    expected_support_capacity: ['0%', '50%', '100%', 'NA', 'SLA'],
    financial_bands: [{ code: 'very_high', label: 'Very High', description: 'IDR 4 Billion' }],
    impact_matrix: [{ score: 3, regulatory: 'Breach of laws', customer: '>20% affected' }],
    system_usage: ['Minimal Dependency', 'Full Dependency', 'Partial Dependency'],
    alt_site_strategies: ['Work From Home', 'Hyspace'],
    frequencies: ['Daily'],
    scores: [1, 2, 3],
    loss_alert_idr: 4_000_000_000,
    score_alert: 3,
    hours_per_day: 24,
    days_per_week: 7,
    max_functions: 30,
    it_slots: 4,
    dependency_slots: 4,
    personnel_grades: [
      { code: 'staff_senior', label: 'Senior Management', min_level: 1, max_level: 3, active: true, requires_note: false },
      { code: 'staff_middle', label: 'Middle Management', min_level: 4, max_level: 5, active: true, requires_note: false },
      { code: 'staff_manager', label: 'Executive–Manager', min_level: 6, max_level: 9, active: true, requires_note: false },
      { code: 'staff_non_staff', label: 'Non Staff–Staff', min_level: 10, max_level: 11, active: true, requires_note: false },
      { code: 'staff_others', label: 'Others', min_level: null, max_level: null, active: true, requires_note: true },
    ],
    staff_grades: {},
    list_items: {
      suggested_mtd: [{ value: '4 hours', active: true }, { value: '1 day', active: true }],
      expected_mtd: [{ value: '4 hours', category: 'Business Critical', active: true }],
      dependency_mtd: [{ value: '4 hours', active: true }, { value: 'NA', active: true }],
      upstream_capacity: [{ value: '100%', active: true }, { value: 'NA', active: true }],
      downstream_capacity: [{ value: '100%', active: true }, { value: 'NA', active: true }],
      expected_support_capacity: [{ value: '100%', active: true }, { value: 'NA', active: true }],
      system_usage: [{ value: 'Full Dependency', active: true }],
      alt_site_strategies: [{ value: 'Work From Home', active: true }, { value: 'Hyspace', active: true }],
      frequencies: [{ value: 'Daily', active: true }],
      yes_no: [{ value: 'Yes', active: true }, { value: 'No', active: true }],
    },
    signoff_steps: [
      { code: 'bcm_coordinator', title: 'BCM Coordinator / RTF', required: true, signer_mode: 'creator', user_id: 1 },
      { code: 'group_head', title: 'Group Head / IMT', required: true, signer_mode: 'chosen', user_id: 2 },
      { code: 'head_of', title: 'Head of', required: true, signer_mode: 'chosen', user_id: 3 },
      { code: 'bcm_head', title: 'BCM Head', required: true, signer_mode: 'chosen', user_id: 4 },
    ],
    guides: { attestation: 'I confirm this BIA.', suggested_mtd: 'Follow workbook guide.' },
    config_version_id: 1,
    config_version: 'V1',
    organisation: { directorate: 'Retail Banking', sub_directorate: 'Digital Banking', org_group: 'Digital Channels Group' },
  }
}

function makeAssessment(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    ref_no: 'BIA-2026-0001',
    directorate: 'Retail Banking',
    sub_directorate: 'Digital Banking',
    org_group: 'Digital Channels Group',
    status: 'draft',
    pending_role: null,
    in_revision: false,
    input_method: 'web',
    functions: [
      {
        name: 'OCTO Mobile Onboarding',
        loss: [1_500_000_000, 4_500_000_000, 6_000_000_000, 8_000_000_000, 12_000_000_000, 15_000_000_000, 18_000_000_000, 20_000_000_000],
        regulatory_scores: [3, 3, 3, 3, 3, 3, 3, 3],
        customer_scores: [2, 2, 3, 3, 3, 3, 3, 3],
        suggested_mtd: '4 hours',
        expected_mtd: '4 hours',
        planned_capacity: '100%',
        it_dependencies: [],
        dependencies: [],
        total_staff: 10,
        staff_required: 5,
        recovery_level: 'Work From Home',
        prioritization_strategy: 'Prioritize critical onboarding',
        outstanding_strategy: 'Queue offline requests',
        alt_site_strategy: 'Work From Home',
        seats_current: 10,
        seats_required: 5,
        res_pc: 5,
        res_phone: 2,
        res_fax: 0,
        res_copier: 0,
        res_others: '',
        vital_record: 'Onboarding logs',
        vital_record_location: 'Cloud Archive',
        description: 'Mobile customer registration',
        frequency: 'Daily',
        critical_timings: '08:00-17:00',
        critical_activity: 'KYC verification',
        category: 'Business Critical',
        within_suggested_mtd: true,
      },
      {
        name: 'QRIS Settlement',
        loss: [200_000_000, 600_000_000, 1_200_000_000, 2_000_000_000, 3_200_000_000, 5_000_000_000, 7_500_000_000, 10_000_000_000],
        regulatory_scores: [2, 2, 3, 3, 3, 3, 3, 3],
        customer_scores: [2, 2, 2, 3, 3, 3, 3, 3],
        suggested_mtd: '4 hours',
        expected_mtd: '4 hours',
        planned_capacity: '100%',
        it_dependencies: [],
        dependencies: [],
        total_staff: 8,
        staff_required: 4,
        recovery_level: 'Work From Home',
        prioritization_strategy: 'Batch reconcile',
        outstanding_strategy: 'Reprocess backlog',
        alt_site_strategy: 'Work From Home',
        seats_current: 8,
        seats_required: 4,
        res_pc: 4,
        res_phone: 1,
        res_fax: 0,
        res_copier: 0,
        res_others: '',
        vital_record: 'Settlement reports',
        vital_record_location: 'Cloud Archive',
        description: 'Merchant settlement',
        frequency: 'Daily',
        critical_timings: 'End of day',
        critical_activity: 'Clearing',
        category: 'Business Critical',
        within_suggested_mtd: true,
      },
    ],
    highest_category: 'Business Critical',
    shortest_mtd: '4 hours',
    created_at: '2026-11-01T09:00:00Z',
    submitted_at: null,
    finalised_at: null,
    updated_at: '2026-11-25T09:00:00Z',
    created_by: 'Test User',
    created_by_id: 1,
    renewal_of: null,
    personnel_counts: { staff_senior: 1, staff_middle: 2, staff_manager: 3, staff_non_staff: 4, staff_others: 0 },
    personnel_notes: {},
    signoff_users: { group_head: 2, head_of: 3, bcm_head: 4 },
    group_description: 'Digital banking group',
    main_location_id: 1,
    main_location_mode: null,
    main_floor: '12',
    alt_location_id: null,
    alt_location_mode: 'work_from_home',
    alt_floor: null,
    recovery_strategy: 'Work from home & alternate site',
    bcm_coordinator_id: 1,
    bcm_alternate_id: null,
    bcm_coordinator: 'Test User',
    bcm_coordinator_nik: 'NIK001',
    bcm_coordinator_phone: '081111111',
    bcm_coordinator_phone_2: null,
    bcm_coordinator_email: 'test@example.com',
    bcm_alternate: null,
    bcm_alternate_nik: null,
    bcm_alternate_phone: null,
    bcm_alternate_phone_2: null,
    bcm_alternate_email: null,
    ra_considers_bc: true,
    ra_tools: 'BCM Checklist',
    ra_controls_included: true,
    ra_justification: 'Reviewed',
    staff_senior: 1,
    staff_middle: 2,
    staff_manager: 3,
    staff_non_staff: 4,
    staff_others: 0,
    staff_others_note: null,
    ra_completed: true,
    loss_formula: 'Sum of hourly loss',
    justification_regulatory: 'BI compliance',
    justification_customer: 'High customer impact',
    justification_rto: 'Aligned with IT RTO',
    justification_dependency: 'Covered by SLA',
    config_version_id: 1,
    config_version: 'V1',
    org_structure: null,
    signoffs: [
      { role: 'bcm_coordinator', title: 'BCM Coordinator / RTF', order: 1, required: true, user_id: 1, name: 'Test User', designation: 'Coordinator', status: 'approved', decided_at: '2026-11-10T08:00:00Z', decision_note: null, current: false },
      { role: 'group_head', title: 'Group Head / IMT', order: 2, required: true, user_id: 2, name: 'Group Head User', designation: 'Group Head', status: 'pending', decided_at: null, decision_note: null, current: true },
      { role: 'head_of', title: 'Head of', order: 3, required: true, user_id: 3, name: 'Head Of User', designation: 'Head', status: 'pending', decided_at: null, decision_note: null, current: false },
      { role: 'bcm_head', title: 'BCM Head', order: 4, required: true, user_id: 4, name: 'BCM Head User', designation: 'BCM Head', status: 'pending', decided_at: null, decision_note: null, current: false },
    ],
    can_decide: false,
    main_location: { id: 1, label: 'Menara Sudirman (HO-01)', address: 'Jl. Sudirman' },
    bcm_coordinator_user: { id: 1, display_name: 'Test User', email: 'test@example.com' },
    bcm_alternate_user: null,
    alt_location: null,
    total_staff: 10,
    loss_totals: [1_700_000_000, 5_100_000_000, 7_200_000_000, 10_000_000_000, 15_200_000_000, 20_000_000_000, 25_500_000_000, 30_000_000_000],
    loss_alerts: [false, true, true, true, true, true, true, true],
    events: [],
    problems: [],
    warnings: [],
    gaps: { details: [], impact: [], dependencies: [], recovery: [] },
    approval_problems: [],
    can_edit: true,
    can_delete: true,
    my_role: 'owner',
    comments: [],
    can_comment: true,
    renewal_due: null,
    can_renew: false,
    renewal: null,
    ...overrides,
  }
}

async function setupBiancaMocks(page: Page, initial = makeAssessment()) {
  let current = initial
  const lookups = makeLookups()

  await page.route('**/api/users?*', (route) => route.fulfill({
    json: {
      items: [
        { id: 1, username: 'test@example.com', display_name: 'Test User', email: 'test@example.com', job_title: 'Coordinator' },
        { id: 2, username: 'gh@example.com', display_name: 'Group Head User', email: 'gh@example.com', job_title: 'Group Head' },
        { id: 3, username: 'ho@example.com', display_name: 'Head Of User', email: 'ho@example.com', job_title: 'Head of' },
        { id: 4, username: 'bcm@example.com', display_name: 'BCM Head User', email: 'bcm@example.com', job_title: 'BCM Head' },
      ],
    },
  }))

  await page.route('**/api/bianca/**', async (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname
    const method = route.request().method()

    if (path === '/api/bianca/lookups') return route.fulfill({ json: lookups })
    if (path === '/api/bianca/org-options') {
      return route.fulfill({
        json: {
          directorates: ['Retail Banking'],
          sub_directorates: ['Digital Banking'],
          groups: ['Digital Channels Group'],
        },
      })
    }
    if (path === '/api/bianca/locations') {
      return route.fulfill({ json: { items: [{ id: 1, label: 'Menara Sudirman (HO-01)', address: 'Jl. Sudirman' }] } })
    }
    if (path === '/api/bianca/applications') {
      return route.fulfill({ json: { items: [] } })
    }
    if (path === '/api/bianca/calculate') {
      return route.fulfill({
        json: {
          functions: current.functions,
          total_staff: 10,
          loss_totals: current.loss_totals,
          loss_alerts: current.loss_alerts,
        },
      })
    }
    if (path === '/api/bianca/assessments' && method === 'GET') {
      return route.fulfill({
        json: {
          items: [
            {
              id: current.id,
              ref_no: current.ref_no,
              directorate: current.directorate,
              sub_directorate: current.sub_directorate,
              org_group: current.org_group,
              status: current.status,
              pending_role: current.pending_role,
              in_revision: current.in_revision,
              input_method: current.input_method,
              functions: current.functions.length,
              highest_category: current.highest_category,
              shortest_mtd: current.shortest_mtd,
              created_by: current.created_by,
              my_role: 'owner',
              renewal_of: null,
              due_date: null,
              next_step: 'Submit for approval',
              updated_at: current.updated_at,
            },
          ],
          page: 1,
          per_page: 20,
          total: 1,
          pages: 1,
        },
      })
    }
    if (path === '/api/bianca/assessments/1' && method === 'GET') {
      return route.fulfill({ json: current })
    }
    if (path === '/api/bianca/assessments/1' && method === 'PUT') {
      const body = route.request().postDataJSON()
      current = { ...current, ...body, updated_at: '2026-11-25T10:00:00Z' }
      return route.fulfill({ json: current })
    }
    if (path === '/api/bianca/assessments/1/submit' && method === 'POST') {
      current = { ...current, status: 'in_approval', pending_role: 'group_head', can_edit: false, can_decide: true, submitted_at: '2026-11-25T10:05:00Z' }
      return route.fulfill({ json: { ...current, bcp_required: { categories: ['Business Critical'], functions: 1, names: ['Payment Processing'] } } })
    }
    if (path === '/api/bianca/assessments/1/reject' && method === 'POST') {
      const body = route.request().postDataJSON()
      current = {
        ...current,
        status: 'draft',
        in_revision: true,
        pending_role: null,
        can_decide: false,
        can_edit: true,
        signoffs: current.signoffs.map((s) => (s.role === 'group_head' ? { ...s, status: 'rejected', decision_note: body.note, current: false } : s)),
      }
      return route.fulfill({ json: current })
    }
    if (path === '/api/bianca/assessments/1/approve' && method === 'POST') {
      current = {
        ...current,
        status: 'final',
        pending_role: null,
        can_decide: false,
        can_edit: false,
        finalised_at: '2026-11-25T10:15:00Z',
        signoffs: current.signoffs.map((s) => ({ ...s, status: 'approved', current: false })),
      }
      return route.fulfill({ json: current })
    }
    if (path === '/api/bianca/assessments/1/export' || path === '/api/bianca/assessments/1/report.xlsx') {
      return route.fulfill({
        status: 200,
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        body: Buffer.from('PK\x03\x04mock-xlsx'),
      })
    }
    if (path === '/api/bianca/assessments/1/report.pdf') {
      return route.fulfill({
        status: 200,
        contentType: 'application/pdf',
        body: Buffer.from('%PDF-1.4\n%mock'),
      })
    }
    if (path === '/api/bianca/approvals/inbox') {
      return route.fulfill({
        json: {
          items: [
            {
              id: 1,
              ref_no: 'BIA-2026-0001',
              directorate: 'Retail Banking',
              sub_directorate: 'Digital Banking',
              org_group: 'Digital Channels Group',
              functions: 2,
              highest_category: 'Business Critical',
              step: 'group_head',
              step_title: 'Group Head / IMT',
              my_step: 'group_head',
              my_step_title: 'Group Head / IMT',
              submitted_by: 'Test User',
              submitted_at: '2026-11-25T09:00:00Z',
              pending_since: '2026-11-25T09:00:00Z',
              working_days_waiting: 2,
            },
          ],
          page: 1,
          per_page: 20,
          total: 1,
          pages: 1,
        },
      })
    }
    if (path === '/api/bianca/approvals/upcoming') {
      return route.fulfill({
        json: {
          items: [
            {
              id: 5,
              ref_no: 'BIA-2026-0005',
              directorate: 'Operations',
              sub_directorate: 'IT Security',
              org_group: 'Corporate Security Group',
              functions: 3,
              highest_category: 'Business Critical',
              step: 'group_head',
              step_title: 'Group Head / IMT',
              signer: 'Gina Group Head',
              my_step: 'head_of',
              my_step_title: 'Head of Sub-Directorate',
              steps_before_mine: 2,
              submitted_by: 'Alan Coordinator',
              submitted_at: '2026-11-24T09:00:00Z',
              pending_since: '2026-11-24T09:00:00Z',
              working_days_waiting: 3,
            },
          ],
          page: 1,
          per_page: 10,
          total: 1,
          pages: 1,
        },
      })
    }
    if (path === '/api/bianca/approvals/history') {
      return route.fulfill({
        json: {
          items: [
            {
              id: 10,
              action: 'approved',
              role: 'group_head',
              role_title: 'Group Head / IMT',
              note: 'Looks complete',
              at: '2026-11-24T09:00:00Z',
              assessment: {
                id: 1,
                ref_no: 'BIA-2026-0001',
                org_group: 'Digital Channels Group',
                directorate: 'Retail Banking',
                status: 'final',
                pending_role: null,
                in_revision: false,
              },
            },
          ],
          page: 1,
          per_page: 20,
          total: 1,
          pages: 1,
        },
      })
    }
    if (path === '/api/bianca/approvals/board') {
      return route.fulfill({
        json: {
          items: [
            {
              id: 1,
              ref_no: 'BIA-2026-0001',
              directorate: 'Retail Banking',
              sub_directorate: 'Digital Banking',
              org_group: 'Digital Channels Group',
              highest_category: 'Business Critical',
              step: 'group_head',
              step_title: 'Group Head / IMT',
              approver: 'Group Head User',
              approver_id: 2,
              level: 'escalated',
              waiting_since: '2026-11-10',
              working_days_waiting: 10,
              reminders_sent: 2,
              escalated_at: '2026-11-19',
              can_act: true,
              steps: [
                { role: 'bcm_coordinator', title: 'Dibuat Oleh', name: 'Test User', designation: 'Maker', user_id: 1, status: 'approved', current: false, decided_at: '2026-11-10T00:00:00Z', decision_note: null, pending_since: null },
                { role: 'group_head', title: 'Group Head / IMT', name: 'Group Head User', designation: 'Group Head', user_id: 2, status: 'pending', current: true, decided_at: null, decision_note: null, pending_since: '2026-11-10T00:00:00Z' },
                { role: 'head_of', title: 'Head of Sub-Directorate', name: null, designation: null, user_id: null, status: null, current: false, decided_at: null, decision_note: null, pending_since: null },
              ],
            },
            {
              id: 2,
              ref_no: 'BIA-2026-0002',
              directorate: 'Retail Banking',
              sub_directorate: 'Digital Banking',
              org_group: 'Own Participant Group',
              highest_category: 'Important',
              step: 'group_head',
              step_title: 'Group Head / IMT',
              approver: 'Group Head User',
              approver_id: 2,
              level: 'ok',
              waiting_since: '2026-11-18',
              working_days_waiting: 1,
              reminders_sent: 0,
              escalated_at: null,
              can_act: false,
              steps: [
                { role: 'bcm_coordinator', title: 'Dibuat Oleh', name: 'Test User', designation: 'Maker', user_id: 1, status: 'approved', current: false, decided_at: '2026-11-18T00:00:00Z', decision_note: null, pending_since: null },
                { role: 'group_head', title: 'Group Head / IMT', name: 'Group Head User', designation: 'Group Head', user_id: 2, status: 'pending', current: true, decided_at: null, decision_note: null, pending_since: '2026-11-18T00:00:00Z' },
              ],
            },
          ],
          page: 1,
          per_page: 20,
          total: 2,
          pages: 1,
        },
      })
    }
    if (path === '/api/bianca/assessments/1/reassign' && route.request().method() === 'POST') {
      return route.fulfill({ json: { ...current, email_sent: true } })
    }
    if (path === '/api/bianca/monitoring/org-values') {
      return route.fulfill({
        json: {
          directorates: ['Retail Banking'],
          sub_directorates: ['Digital Banking'],
          groups: ['Digital Channels Group'],
        },
      })
    }
    if (path === '/api/bianca/monitoring/overview') {
      const basis = url.searchParams.get('basis') === 'groups' ? 'groups' : 'assessments'
      return route.fulfill({
        json: {
          basis,
          cards: {
            assessments: basis === 'assessments' ? 19 : undefined,
            groups: 16,
            assessed: 7,
            not_assessed: 9,
            drafts: 6,
            waiting_submission: 6,
            need_revision: 1,
            in_revision: 1,
            returned: 2,
            in_signoff: 1,
            waiting_approval: 0,
            waiting_group_head: 0,
            waiting_head_of: 0,
            waiting_bcm_head: 0,
            full_approved: 2,
            expired: 3,
            cancelled: 0,
            overdue_renewals: 3,
            due_30: 2,
            due_60: 0,
            due_90: 0,
            due_in_90_days: 5,
            business_critical: 5,
            stuck_approvals: 1,
          },
          by_status_group: [
            { group: 'draft', label: 'Draft', count: 8 },
            { group: 'in_approval', label: 'In Approval', count: 1 },
            { group: 'final', label: 'Final', count: basis === 'assessments' ? 5 : 2 },
            { group: 'in_renewal', label: 'In Renewal', count: 5 },
          ],
          by_category: [
            { category: 'Business Critical', groups: 5 },
            { category: 'Important', groups: 3 },
            { category: 'Others', groups: 2 },
            { category: 'none', groups: 0 },
          ],
          approved_per_month: [
            { month: '2026-11', assessments: 2 },
          ],
        },
      })
    }
    if (path === '/api/bianca/monitoring/renewals') {
      return route.fulfill({
        json: {
          items: [
            {
              group: { id: 10, code: 'GRP-DCG-05', name: 'Digital Channels Group', directorate: 'Retail Banking', sub_directorate: 'Digital Banking', main_building: 'Menara Sudirman', alt_building: '—' },
              approved: { id: 1, ref_no: 'BIA-2025-0001', raw_status: 'final', status: 'approved', status_group: 'in_renewal', status_group_label: 'In Renewal', status_detail: 'overdue', status_detail_label: 'Overdue', highest_category: 'Business Critical', shortest_mtd: '4 hours', function_count: 2, approved_at: '2025-10-01', created_at: '2025-09-15' },
              open: null,
              renewal_date: '2026-10-01',
              days_left: -45,
              bucket: 'overdue',
              assessor: 'Test User',
              alt_coordinator: null,
              can_generate: true,
              group_users: [],
              directorate_users: [],
            },
          ],
          page: 1,
          per_page: 20,
          total: 1,
          pages: 1,
          counts: { overdue: 3, due_30: 2, due_60: 0, due_90: 0 },
        },
      })
    }
    if (path === '/api/bianca/monitoring/directorates') {
      return route.fulfill({
        json: {
          items: [
            {
              name: 'Retail Banking',
              sub_directorate_count: 1,
              group_count: 1,
              coverage: { valid_final: 0, total_final: 1, total: 1, pct: 0, overdue: 1, due_soon: 0, no_final: 0 },
              status_counts: { approved: 0, renewal_due: 0, due_soon: 0, overdue: 1, no_final: 0, not_started: 0 },
              open_counts: { total: 1, in_signoff: 1, draft: 0, returned: 0, longest_working_days: 10 },
              alerts: [{ key: 'overdue', count: 1, severity: 'error', groups: ['Digital Channels Group'] }],
              needs_attention: true,
              severity: 'error',
              highest_category: 'Business Critical',
              critical_count: 1,
              category_counts: { critical: 1, important: 0, others: 0 },
              shortest_mtd: '4 hours',
            },
          ],
          page: 1,
          per_page: 20,
          total: 1,
          pages: 1,
          total_directorates: 1,
          total_groups: 1,
          attention_directorates: 1,
          escalation_days: 7,
          summary: { total_groups: 1, valid_final: 0, overdue: 1, returned: 0, stuck: 1, due_soon: 0, not_started: 0, as_of: '2026-11-25' },
        },
      })
    }
    if (path === '/api/bianca/monitoring/register') {
      return route.fulfill({
        json: {
          items: [
            {
              group: { id: 10, code: 'GRP-DCG-05', name: 'Digital Channels Group', directorate: 'Retail Banking', sub_directorate: 'Digital Banking', main_building: 'Menara Sudirman', alt_building: '—' },
              group_status: 'in_signoff',
              group_status_label: 'In Approval',
              approved: { id: 1, ref_no: 'BIA-2025-0001', raw_status: 'final', status: 'approved', status_group: 'in_renewal', status_group_label: 'In Renewal', status_detail: 'overdue', status_detail_label: 'Overdue', highest_category: 'Business Critical', shortest_mtd: '4 hours', function_count: 2, approved_at: '2025-10-01', created_at: '2025-09-15' },
              open: { id: 4, ref_no: 'BIA-2026-0002', raw_status: 'in_approval', status: 'in_signoff', status_group: 'in_approval', status_group_label: 'In Approval', status_detail: 'escalated', status_detail_label: 'Escalated', is_returned: false, current_step_title: 'Group Head / IMT', highest_category: 'Business Critical', shortest_mtd: '4 hours', function_count: 2, approved_at: null, created_at: '2026-11-01' },
              assessment_count: 2,
              renewal_date: '2026-10-01',
              days_left: -45,
              bucket: 'overdue',
              assessor: 'Test User',
              alt_coordinator: null,
              can_generate: false,
              stuck_approval: true,
              history: [
                { id: 4, ref_no: 'BIA-2026-0002', raw_status: 'in_approval', status: 'in_signoff', status_group: 'in_approval', status_group_label: 'In Approval', status_detail: 'escalated', status_detail_label: 'Escalated', reason: 'annual_review', highest_category: 'Business Critical', shortest_mtd: '4 hours', function_count: 2, approved_at: null, created_at: '2026-11-01' },
                { id: 1, ref_no: 'BIA-2025-0001', raw_status: 'final', status: 'approved', status_group: 'in_renewal', status_group_label: 'In Renewal', status_detail: 'overdue', status_detail_label: 'Overdue', reason: 'new_group', highest_category: 'Business Critical', shortest_mtd: '4 hours', function_count: 2, approved_at: '2025-10-01', created_at: '2025-09-15' },
              ],
            },
          ],
          page: 1,
          per_page: 20,
          total: 1,
          pages: 1,
        },
      })
    }
    if (path === '/api/bianca/monitoring/assessments') {
      return route.fulfill({
        json: {
          items: [
            {
              id: 4,
              ref_no: 'BIA-2026-0002',
              raw_status: 'in_approval',
              status: 'in_signoff',
              status_group: 'in_approval',
              status_group_label: 'In Approval',
              status_detail: 'escalated',
              status_detail_label: 'Escalated',
              reason: 'annual_review',
              current_step_title: 'Group Head / IMT',
              highest_category: 'Business Critical',
              shortest_mtd: '4 hours',
              function_count: 2,
              approved_at: null,
              created_at: '2026-11-01',
              group: { id: 10, code: 'GRP-DCG-05', name: 'Digital Channels Group', directorate: 'Retail Banking', sub_directorate: 'Digital Banking', main_building: 'Menara Sudirman', alt_building: '—' },
              renewal_date: null,
              days_left: null,
              bucket: null,
              assessor: 'Test User',
              alt_coordinator: null,
            },
            {
              id: 1,
              ref_no: 'BIA-2025-0001',
              raw_status: 'final',
              status: 'approved',
              status_group: 'final',
              status_group_label: 'Final',
              status_detail: 'expired',
              status_detail_label: 'Expired',
              reason: 'new_group',
              current_step_title: null,
              highest_category: 'Business Critical',
              shortest_mtd: '4 hours',
              function_count: 2,
              approved_at: '2025-10-01',
              created_at: '2025-09-15',
              group: { id: 99, code: 'GRP-LEG-99', name: 'Retired Legacy Group', directorate: 'Legacy Directorate', sub_directorate: 'Legacy Sub', main_building: 'Menara Sudirman', alt_building: '—' },
              renewal_date: null,
              days_left: null,
              bucket: null,
              assessor: 'Test User',
              alt_coordinator: null,
            },
          ],
          page: 1,
          per_page: 20,
          total: 2,
          pages: 1,
        },
      })
    }
    if (path === '/api/bianca/monitoring/bottlenecks') {
      return route.fulfill({
        json: {
          items: [
            {
              id: 4,
              ref_no: 'BIA-2026-0002',
              group: { id: 10, code: 'GRP-DCG-05', name: 'Digital Channels Group', directorate: 'Retail Banking', sub_directorate: 'Digital Banking', main_building: 'Menara Sudirman', alt_building: '—' },
              step: 'group_head',
              step_title: 'Group Head / IMT',
              signer: { id: 2, name: 'Group Head User', email: 'gh@example.com' },
              level: 'escalated',
              waiting_since: '2026-11-10',
              working_days_waiting: 10,
              reminders_sent: 2,
              escalated_at: '2026-11-19',
              working_days_in_signoff: 10,
              can_remind: true,
              highest_category: 'Business Critical',
            },
          ],
          page: 1,
          per_page: 20,
          total: 1,
          pages: 1,
        },
      })
    }
    if (path === '/api/bianca/monitoring/bottlenecks/step-averages') {
      return route.fulfill({
        json: {
          items: [{ step: 'group_head', step_title: 'Group Head / IMT', approvals: 4, average_working_days: 3.5 }],
        },
      })
    }
    if (path === '/api/bianca/monitoring/assessments/4/export') {
      const section = url.searchParams.get('section') || 'all'
      return route.fulfill({
        status: 200,
        headers: {
          'Content-Disposition': `attachment; filename="BIA-2026-0002-monitoring-${section}.xlsx"`,
        },
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        body: Buffer.from('PK\x03\x04mock-section-xlsx'),
      })
    }
    if (path === '/api/bianca/monitoring/assessments/4') {
      return route.fulfill({
        json: {
          id: 4,
          ref_no: 'BIA-2026-0002',
          config_version_id: 1,
          config_version: 'V1',
          group: {
            id: 10,
            code: 'GRP-DCG-05',
            name: 'Digital Channels Group',
            directorate: 'Retail Banking',
            sub_directorate: 'Digital Banking',
            main_building: 'Menara Sudirman',
            alt_building: 'Work From Home',
            description: 'Digital channels unit',
            main_address: 'Jl. Sudirman',
            alt_address: 'Work From Home',
            recovery_strategy: 'Alternate site & WFH',
          },
          coordinator: { id: 1, name: 'Test User', nik: 'NIK001', email: 'test@example.com', phone: '081111111', phone_2: null },
          alt_coordinator: { id: null, name: '—', nik: '—', email: '—', phone: '—', phone_2: null },
          period_year: 2026,
          assessment_date: '2026-11-01',
          reason: 'annual_review',
          status: 'in_signoff',
          status_group: 'in_approval',
          status_group_label: 'In Approval',
          status_detail: 'escalated',
          status_detail_label: 'Escalated',
          raw_status: 'in_approval',
          can_edit: false,
          current_signoff_role: 'group_head',
          current_step_title: 'Group Head / IMT',
          highest_category: 'Business Critical',
          shortest_mtd: '4 hours',
          function_count: 1,
          created_by: 'Test User',
          approved_at: null,
          renewal_date: null,
          days_left: null,
          bucket: null,
          assessor: 'Test User',
          periods: ['4 hours', 'Day 1'],
          ra_questionnaire: {
            considered_bc: 'Yes',
            considered_bc_flag: true,
            tools_used: 'ORMS',
            controls_included: 'Yes',
            controls_included_flag: true,
            ra_justification_required: false,
            location_ra_completed: 'Yes',
            location_ra_completed_flag: true,
            senior_mgmt: 1,
            middle_mgmt: 2,
            executive_mgr: 3,
            staff: 4,
            others: 0,
            others_note: null,
            personnel_breakdown: [
              { code: 'staff_senior', label: 'Senior Management', count: 1, note: null },
            ],
            total_staff: 10,
          },
          impact_reference: {
            loss_alert_idr: 4_000_000_000,
            score_alert: 3,
            scores: [1, 2, 3],
            financial_bands: [],
            impact_matrix: [],
            expected_mtd: [{ value: '4 hours', category: 'Business Critical' }],
            alternate_site_by_category: { 'Business Critical': ['Work From Home'] },
          },
          guides: { attestation: 'I confirm this BIA.' },
          loss_totals: { fin_loss_4h: 1_500_000_000, fin_loss_d1: 4_500_000_000, fin_loss_w1: 12_000_000_000, fin_loss_w4: 20_000_000_000, peak_loss: 20_000_000_000, peak_period: 'Day 1' },
          notes: {},
          gaps: {
            details: ['Missing alternate phone.'],
            impact: ['Function 1 (OCTO Mobile Onboarding): Expected MTD (1 day) is longer than Suggested MTD (4 hours).'],
            dependencies: ['Function 1 (OCTO Mobile Onboarding) > Core Banking: Negative DAAT (-1 day).'],
            recovery: ['Function 1 (OCTO Mobile Onboarding): BCP seat shortage of 2 seats at alternate site (current 4, required 6).'],
          },
          functions: [
            {
              seq_no: 1,
              name: 'OCTO Mobile Onboarding',
              category: 'Business Critical',
              planned_capacity: '100%',
              suggested_mtd: '4 hours',
              expected_mtd: '1 day',
              expected_within_suggested: false,
              suggested_mtd_matches: true,
              total_staff: 10,
              required_staff: 5,
              recovery_level: '50%',
              prioritization_strategy: 'Prioritize critical onboarding',
              outstanding_strategy: 'Queue requests',
              alt_site_strategy: 'Hyspace',
              alt_site_strategy_code: 'Hyspace',
              is_wfh: false,
              bcp_seats_current: 4,
              bcp_seats_required: 6,
              equipment: { pc: 4, phone: 2, fax: 0, copier: 0, others: '' },
              vital_record: 'Onboarding logs',
              vital_record_location: 'Cloud Archive',
              losses: [1_500_000_000, 4_500_000_000],
              reg_scores: [3, 3],
              cust_scores: [2, 3],
              reg_score_max: 3,
              cust_score_max: 3,
              peak_loss: 4_500_000_000,
              it_dependencies: [
                {
                  app_code: 'CORE',
                  app_name: 'Core Banking',
                  rto: '2 days',
                  rpo: 'LST',
                  workaround: 'No',
                  backlog_time: '4 hours',
                  daat: '-1 day',
                  daat_negative: true,
                  daat_warnings: ['Negative DAAT (-1 day).'],
                  system_usage: 'Full Dependency',
                  rto_reaches_mtd: true,
                  workaround_gap_required: true,
                  critical_gap: '',
                  is_other: false,
                },
              ],
              non_it_dependencies: [],
            },
          ],
          signoffs: [],
          events: [],
          comments: [],
          group_users: [],
          directorate_users: [],
          org_structure: null,
          renewal_of: null,
        },
      })
    }
    if (path === '/api/bianca/monitoring/history') {
      return route.fulfill({
        json: {
          items: [
            { id: 4, ref_no: 'BIA-2026-0002', reason: 'annual_review', status: 'in_signoff', status_group: 'in_approval', status_group_label: 'In Approval', status_detail: 'escalated', status_detail_label: 'Escalated', assessment_date: '2026-11-01', approved_at: null, highest_category: 'Business Critical', shortest_mtd: '4 hours', assessor: 'Test User', alt_coordinator: null, mark: null },
            { id: 1, ref_no: 'BIA-2025-0001', reason: 'new_group', status: 'approved', status_group: 'final', status_group_label: 'Final', status_detail: 'full_approved', status_detail_label: 'Full Approved', assessment_date: '2025-09-15', approved_at: '2025-10-01', highest_category: 'Business Critical', shortest_mtd: '4 hours', assessor: 'Test User', alt_coordinator: null, mark: 'replaced' },
          ],
          page: 1,
          per_page: 20,
          total: 2,
          pages: 1,
        },
      })
    }
    return route.fulfill({ json: { items: [] } })
  })
}

test('Manage -> Edit/Submit -> Report PDF & Excel buttons work without regressions', async ({ page }) => {
  const pageErrors: string[] = []
  page.on('pageerror', (err) => pageErrors.push(err.message))
  await signIn(page, { permissions: BIANCA_PERMISSIONS })
  await setupBiancaMocks(page, makeAssessment({ status: 'draft' }))

  await page.goto('/bianca/manage')
  await expect(page.getByRole('link', { name: 'BIA-2026-0001' })).toBeVisible({ timeout: 60_000 })
  await page.getByRole('link', { name: 'BIA-2026-0001' }).click()
  await expect(page).toHaveURL(/\/bianca\/manage\/1/, { timeout: 30_000 })
  await expect(page.getByRole('button', { name: 'Save sign off page' })).toBeVisible({ timeout: 45_000 })

  const putPromise = page.waitForRequest((req) => req.method() === 'PUT' && req.url().endsWith('/api/bianca/assessments/1'))
  await page.getByRole('button', { name: 'Save sign off page' }).click()
  await putPromise

  // Navigate to Report on a submitted BIA to verify Download PDF & independent Excel export buttons
  await setupBiancaMocks(page, makeAssessment({ status: 'in_approval', pending_role: 'group_head', can_edit: false, can_decide: true }))
  await page.goto('/bianca/report/1')
  await expect(page.getByRole('button', { name: 'Download PDF' })).toBeVisible({ timeout: 45_000 })
  const exportAllBtn = page.getByRole('button', { name: 'Export all to Excel', exact: true })
  const exportFnBtn = page.getByRole('button', { name: 'Export this function to Excel', exact: true })
  await expect(exportAllBtn).toBeVisible()
  await expect(exportFnBtn).toBeVisible()

  // Excel: the report to calculate with; Excel legacy: the BIA workbook (MoM 9 Dec).
  const exportFnReq = page.waitForRequest((req) => req.url().includes('/api/bianca/assessments/1/report.xlsx?functions=1'))
  await exportFnBtn.click()
  await exportFnReq

  const exportAllReq = page.waitForRequest((req) => req.url().endsWith('/api/bianca/assessments/1/report.xlsx'))
  await exportAllBtn.click()
  await exportAllReq

  const legacyFnReq = page.waitForRequest((req) => req.url().includes('/api/bianca/assessments/1/export?functions=1'))
  await page.getByRole('button', { name: 'Export this function to Excel legacy' }).click()
  await legacyFnReq

  const legacyAllReq = page.waitForRequest((req) => req.url().endsWith('/api/bianca/assessments/1/export'))
  await page.getByRole('button', { name: 'Export all to Excel legacy' }).click()
  await legacyAllReq

  const pdfReq = page.waitForRequest((req) => req.url().endsWith('/api/bianca/assessments/1/report.pdf'))
  await page.getByRole('button', { name: 'Download PDF' }).click()
  await pdfReq

  expect(pageErrors).toEqual([])
})

test('submitting a BIA with a business critical function says a BCP follows once it is final', async ({ page }) => {
  await signIn(page, { permissions: BIANCA_PERMISSIONS })
  await setupBiancaMocks(page, makeAssessment({ status: 'draft' }))
  await page.goto('/bianca/manage/1?tab=approval')
  const submitButton = page.getByRole('button', { name: 'Submit for approval' })
  await expect(submitButton).toBeEnabled({ timeout: 60_000 })
  await submitButton.click()
  const submitted = page.waitForRequest((req) => req.method() === 'POST' && req.url().endsWith('/api/bianca/assessments/1/submit'))
  await page.getByRole('dialog').getByRole('button', { name: 'Submit for approval' }).click()
  await submitted

  // MoM 14 Dec: thanks, and the BCP follows the final BIA.
  const notice = page.getByRole('dialog', { name: 'Thank you for completing this period\'s BIA' })
  await expect(notice).toBeVisible()
  await expect(notice.getByText('1 business function is Business Critical')).toBeVisible()
  await expect(notice.getByText(/must fill in a BCP once this BIA is fully approved \(final\)/)).toBeVisible()
  await expect(notice.getByText('Payment Processing')).toBeVisible()
  if (process.env.SHOT) await page.screenshot({ path: 'test-results/bianca-bcp-notice.png' })
  await notice.getByRole('button', { name: 'OK, understood' }).click()
  await expect(page).toHaveURL(/\/bianca\/manage$/)
})

test('an organization change shows a cancelled BIA in Manage when unit is closed, read-only, with its reason', async ({ page }) => {
  await signIn(page, { permissions: BIANCA_PERMISSIONS })
  const reason = 'Organization change: Retail Banking / Digital Banking closed on 05 Dec 2026 (SK-12/2026)'
  const cancelled = makeAssessment({ status: 'cancelled', invalid_reason: reason, pending_role: null, can_edit: false })
  cancelled.signoffs = cancelled.signoffs.map((step) => (step.status === 'pending' ? { ...step, status: 'closed', current: false } : step))
  await setupBiancaMocks(page, cancelled)

  const listed = page.waitForRequest((req) => new URL(req.url()).pathname === '/api/bianca/assessments')
  await page.goto('/bianca/manage?state=cancelled')
  const query = new URL((await listed).url()).searchParams
  expect(query.get('status')).toBe('cancelled')
  const row = page.getByRole('row', { name: /BIA-2026-0001/ })
  await expect(row.getByText('Cancelled', { exact: true })).toBeVisible({ timeout: 60_000 })

  await page.goto('/bianca/manage/1')
  await expect(page.getByText('Cancelled after an organization change')).toBeVisible({ timeout: 45_000 })
  // The reason has no full stop of its own; the next sentence must not run into it.
  await expect(page.getByText(`${reason}. It stays read-only`, { exact: false })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Save sign off page' })).toHaveCount(0)
})

test('Business functions Table view: paste template rows, Part 1 first, duplicate and set value', async ({ page }) => {
  const pageErrors: string[] = []
  page.on('pageerror', (err) => pageErrors.push(err.message))
  await signIn(page, { permissions: BIANCA_PERMISSIONS })
  await setupBiancaMocks(page, makeAssessment({ status: 'draft' }))
  await page.goto('/bianca/manage/1?tab=functions')
  await expect(page.getByRole('button', { name: 'Save business functions' })).toBeVisible({ timeout: 45_000 })
  await page.getByRole('tab', { name: 'Table' }).click()
  const grid = page.getByRole('grid')
  await expect(grid).toBeVisible()
  const cell = (r: number, c: number) => grid.locator(`[data-cell="${r}-${c}"]`)
  const paste = (text: string) => page.evaluate((value) => {
    const data = new DataTransfer()
    data.setData('text/plain', value)
    document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true }))
  }, text)

  // Part 1: rows A and B of the template, pasted on the name cell of a new function.
  await page.getByRole('button', { name: 'Add function' }).click()
  const rowA = ['Branch cash', '1.000.000', '2.000.000', '3.000.000', '4.000.000', '5.000.000', '6.000.000', '7.000.000', '8.000.000', 'A', '1', '1', '2', '2', '3', '3', '3', '3', '4 hours']
  const rowB = ['', '', '', '', '', '', '', '', '', 'B', '1', '2', '2', '3', '3', '3', '3', '3', '']
  await cell(4, 1).click()
  await paste(`${rowA.join('\t')}\r\n${rowB.join('\t')}\r\n`)
  await expect(cell(4, 1)).toHaveText('Branch cash')
  await expect(cell(4, 2)).toHaveText('1,000,000')
  await expect(cell(5, 12)).toHaveText('2')

  // A function without a name keeps its cells locked.
  await page.getByRole('button', { name: 'Add function' }).click()
  await page.getByRole('tab', { name: 'Part 4 · Critical timings' }).click()
  await expect(cell(3, 3)).toHaveAttribute('title', /name first/)
  await expect(cell(2, 3)).not.toHaveAttribute('title', /Part 1/)

  // Duplicate, then one value on the functions ticked.
  await grid.getByRole('checkbox', { name: 'Tick QRIS Settlement' }).check()
  await page.getByRole('button', { name: 'Duplicate' }).click()
  await expect(cell(2, 1)).toHaveText('QRIS Settlement (copy)')
  await grid.getByRole('checkbox', { name: 'Tick Branch cash' }).check()
  await grid.getByRole('checkbox', { name: 'Tick QRIS Settlement', exact: true }).check()
  await page.getByRole('button', { name: 'Set value' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('combobox').first().click()
  await page.getByRole('option', { name: /G · Activity performed/ }).click()
  await dialog.locator('textarea').fill('Close the day')
  await dialog.getByRole('button', { name: 'Set value' }).click()
  await expect(cell(1, 6)).toHaveText('Close the day')

  const putPromise = page.waitForRequest((req) => req.method() === 'PUT' && req.url().endsWith('/api/bianca/assessments/1'))
  await page.getByRole('button', { name: 'Save business functions' }).click()
  const body = (await putPromise).postDataJSON() as { functions: { name: string, critical_activity?: string, loss?: number[] }[] }
  expect(body.functions.map((fn) => fn.name)).toEqual(['OCTO Mobile Onboarding', 'QRIS Settlement', 'QRIS Settlement (copy)', 'Branch cash'])
  expect(body.functions[3]?.loss?.[0]).toBe(1_000_000)
  expect(body.functions[1]?.critical_activity).toBe('Close the day')
  expect(body.functions[2]?.critical_activity).not.toBe('Close the day')
  expect(pageErrors).toEqual([])
})

test('Approval Inbox, History, BCM Board exports and Return/Approve flow', async ({ page }) => {
  const pageErrors: string[] = []
  page.on('pageerror', (err) => pageErrors.push(err.message))
  await signIn(page, { permissions: BIANCA_PERMISSIONS })
  await setupBiancaMocks(page, makeAssessment({ status: 'in_approval', pending_role: 'group_head', can_edit: false, can_decide: true }))

  await page.goto('/bianca/approval')
  await expect(page.getByRole('heading', { name: 'Waiting for my sign-off' })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('link', { name: 'Export to Excel' })).toHaveAttribute('href', '/api/bianca/approvals/inbox.xlsx')
  const comingUp = page.getByTestId('bianca-coming-up')
  await expect(page.getByRole('heading', { name: 'Coming up' })).toBeVisible()
  await expect(page.getByText('In approval, with your step later in the order.')).toBeVisible()
  await expect(comingUp.getByText('Corporate Security Group')).toBeVisible()
  await expect(comingUp.getByText('BIA-2026-0005 · now at Group Head / IMT')).toBeVisible()
  await expect(comingUp.getByText('Your step: Head of Sub-Directorate, 2 steps away')).toBeVisible()

  await page.getByRole('tab', { name: 'My history' }).click()
  await expect(page.getByRole('link', { name: 'Export to Excel' })).toHaveAttribute('href', '/api/bianca/approvals/history.xlsx')

  // BIA > Approval has no BCM board tab: it is a tab of BIA > BCM Control Center (14 Dec 2026),
  // and the old link opens it there.
  await expect(page.getByRole('tab', { name: 'BCM board' })).toHaveCount(0)
  await page.goto('/bianca/approval?tab=board')
  await expect(page).toHaveURL(/\/bianca\/control-center\?tab=board/)
  await expect(page.getByRole('heading', { name: 'BCM Control Center' })).toBeVisible({ timeout: 45_000 })
  const boardPanel = page.getByRole('tabpanel', { name: 'BCM board' })
  await expect(boardPanel.getByRole('columnheader', { name: 'Assess since' })).toBeVisible()
  await expect(boardPanel.getByRole('columnheader', { name: 'Assess days' })).toBeVisible()
  await expect(boardPanel.getByRole('columnheader', { name: 'Sign-off steps' })).toBeVisible()
  await expect(boardPanel.getByRole('link', { name: 'Export to Excel' })).toHaveAttribute('href', '/api/bianca/approvals/board.xlsx')

  // Administrator can Assign / Reassign approver & Approve on behalf when not a participant,
  // but on their own BIA (can_act: false) both actions stay disabled.
  await expect(boardPanel.getByText('Your own BIA: reminders only')).toBeVisible()
  await boardPanel.getByRole('button', { name: 'Act on BIA-2026-0002' }).click()
  await expect(page.getByRole('menuitem', { name: 'Assign / Reassign approver' })).toBeDisabled()
  await expect(page.getByRole('menuitem', { name: 'Approve on behalf' })).toBeDisabled()
  await page.keyboard.press('Escape')

  await boardPanel.getByRole('button', { name: 'Act on BIA-2026-0001' }).click()
  await expect(page.getByRole('menuitem', { name: 'Approve on behalf' })).toBeEnabled()
  await page.getByRole('menuitem', { name: 'Assign / Reassign approver' }).click()
  const assignDialog = page.getByRole('dialog', { name: 'Assign / Reassign approver' })
  await expect(assignDialog.getByText('Approval step')).toBeVisible()
  await assignDialog.getByRole('button', { name: 'Approval step' }).click()
  await expect(page.getByRole('option', { name: /Head of Sub-Directorate \(Unassigned\)/ })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')

  await page.goto('/bianca/approval/1')
  await expect(page.getByRole('button', { name: 'Return for changes' })).toBeVisible({ timeout: 45_000 })
  await page.getByRole('button', { name: 'Return for changes' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Return for changes' }).click()
  await expect(page.getByText('Say what has to change.')).toBeVisible()
  await dialog.getByRole('textbox').fill('Please attach org structure')
  const rejectReq = page.waitForRequest((req) => req.method() === 'POST' && req.url().endsWith('/api/bianca/assessments/1/reject'))
  await dialog.getByRole('button', { name: 'Return for changes' }).click()
  expect((await rejectReq).postDataJSON().note).toBe('Please attach org structure')

  expect(pageErrors).toEqual([])
})

test('Monitoring Overview, Renewals, List (By directorate / All groups / All BIA), Approval, and Gap Summary', async ({ page }) => {
  const pageErrors: string[] = []
  page.on('pageerror', (err) => pageErrors.push(err.message))
  await signIn(page, { permissions: BIANCA_PERMISSIONS })
  await setupBiancaMocks(page)

  // Overview is based on assessment only (no By group / By assessment switcher)
  await page.goto('/bianca/monitoring')
  await expect(page.getByText('BIA status by assessment')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByText('4 standardized status groups across 19 assessments.')).toBeVisible()
  await expect(page.getByRole('group', { name: 'Overview aggregation basis' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'By group', exact: true })).toHaveCount(0)
  await expect(page.getByText('All assessment dates')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Assessment date' })).toBeVisible()
  await expect(page.getByRole('link', { name: /In Approval: 1/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Escalated: 1/ })).toBeVisible()
  await expect(page.getByText('BIAs by highest category')).toBeVisible()

  // Renewals
  await page.getByRole('tab', { name: 'Renewals' }).click()
  const renewalsPanel = page.getByRole('tabpanel', { name: 'Renewals' })
  await expect(renewalsPanel.getByRole('link', { name: 'Export to Excel' })).toHaveAttribute('href', '/api/bianca/monitoring/export.xlsx?tab=renewals')

  // List defaults to All BIA -> can switch to All groups & By directorate
  await page.getByRole('tab', { name: 'List' }).click()
  const listPanel = page.getByRole('tabpanel', { name: 'List' })
  await expect(listPanel.getByRole('columnheader', { name: 'BIA ref. no.' })).toBeVisible()
  await expect(listPanel.getByRole('columnheader', { name: 'Assessor' })).toBeVisible()
  await expect(listPanel.getByRole('columnheader', { name: /BCM coordinator/i })).toHaveCount(0)
  await expect(listPanel.getByRole('columnheader', { name: 'Open BIA' })).toHaveCount(0)
  await expect(listPanel.getByText('Expired', { exact: true })).toBeVisible()
  await listPanel.getByRole('checkbox', { name: 'Select BIA-2026-0002' }).click()
  await expect(listPanel.getByRole('link', { name: 'Export selected (1)' })).toHaveAttribute('href', '/api/bianca/monitoring/export.xlsx?tab=assessments&bia_ids=4')

  // Open BIA from All BIA -> breadcrumb & back button return to All BIA (not directorate drilldown)
  await listPanel.getByRole('link', { name: 'BIA-2026-0002' }).click()
  await expect(page).toHaveURL(/\/bianca\/monitoring\/4\?from=assessments/, { timeout: 45_000 })
  await expect(page.getByRole('link', { name: 'Back to All BIA' })).toBeVisible({ timeout: 45_000 })
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'All BIA' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Retail Banking' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Back to All BIA' }).click()
  await expect(page).toHaveURL(/\/bianca\/monitoring\?tab=register&view=assessments/)
  await expect(listPanel.getByRole('columnheader', { name: 'BIA ref. no.' })).toBeVisible()

  await listPanel.getByRole('button', { name: 'All groups', exact: true }).click()
  await expect(listPanel.getByRole('columnheader', { name: 'Open BIA' })).toBeVisible()
  await expect(listPanel.getByRole('columnheader', { name: 'Assessor' })).toBeVisible()
  await expect(listPanel.getByRole('columnheader', { name: /BIA users & PIC/i })).toHaveCount(0)
  await expect(listPanel.getByText('GRP-DCG-05')).toBeVisible()
  await expect(listPanel.getByText('BIA-2026-0002').first()).toBeVisible()

  // History dialog
  await listPanel.getByRole('button', { name: /BIA history of Digital Channels Group|2/i }).first().click()
  const historyDialog = page.getByRole('dialog', { name: 'BIAs of Digital Channels Group' })
  await expect(historyDialog).toBeVisible()
  await expect(historyDialog.getByRole('columnheader', { name: 'Assessor' })).toBeVisible()
  await expect(historyDialog.getByRole('columnheader', { name: /BCM Coordinator/i })).toHaveCount(0)
  await expect(historyDialog.getByText('Full Approved', { exact: true })).toBeVisible()
  await page.keyboard.press('Escape')

  await listPanel.getByRole('button', { name: 'By directorate', exact: true }).click()
  await expect(listPanel.getByRole('columnheader', { name: 'Final coverage' })).toBeVisible()
  await expect(listPanel.getByRole('link', { name: 'Export to Excel' })).toBeVisible()

  // Approval bottlenecks tab
  await page.getByRole('tab', { name: 'Approval' }).click()
  const approvalPanel = page.getByRole('tabpanel', { name: 'Approval' })
  await expect(approvalPanel.getByRole('columnheader', { name: 'Assess since' })).toBeVisible()
  await expect(approvalPanel.getByRole('columnheader', { name: 'Assess days' })).toBeVisible()
  await approvalPanel.getByRole('button', { name: 'Assess since' }).click()
  await expect(approvalPanel.getByRole('columnheader', { name: 'Assess since' })).toHaveAttribute('aria-sort', 'descending')
  await expect(approvalPanel.getByRole('link', { name: 'Export to Excel' })).toHaveAttribute('href', '/api/bianca/monitoring/export.xlsx?tab=bottlenecks')

  // Detail page loads streamlined header, conditional Gap check banner (collapsed by default), and follows Add-new-BIA tab mapping
  await page.goto('/bianca/monitoring/4')
  await expect(page.getByRole('link', { name: 'View report' })).toBeVisible({ timeout: 45_000 })
  await expect(page.getByText('IT DAAT gaps')).toHaveCount(0)
  await expect(page.getByText('BCP seat shortage')).toHaveCount(0)
  await expect(page.getByText('Gap check: 4 gaps')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Check', exact: true })).toHaveCount(0)

  await page.getByRole('button', { name: 'View gaps' }).click()
  await expect(page.getByRole('button', { name: 'Check', exact: true })).toHaveCount(4)
  await page.getByRole('button', { name: 'Recovery (1)' }).click()
  await expect(page.getByRole('button', { name: 'Check', exact: true })).toHaveCount(1)
  await page.getByRole('button', { name: 'Hide gaps' }).click()
  await expect(page.getByRole('button', { name: 'Check', exact: true })).toHaveCount(0)

  const mainTabList = page.locator('#main-content').getByRole('tablist').first()
  await expect(mainTabList.getByRole('tab')).toHaveText([
    /Sign off page/,
    /RA questionnaire/,
    /Business functions/,
    /Organization/,
    /Appendix/,
    /Approval template/,
  ])

  await page.getByRole('tab', { name: /Business functions/ }).click()
  const functionsPanel = page.getByRole('tabpanel', { name: /Business functions/ })
  const fnTabList = page.getByRole('tablist', { name: 'Business function parts' })
  await expect(fnTabList.getByRole('tab', { name: /Part 1 · Impact assessment/ })).toBeVisible()
  await expect(functionsPanel.getByText('OCTO Mobile Onboarding').first()).toBeVisible()

  await fnTabList.getByRole('tab', { name: /Part 2 · IT & non-IT dependencies/ }).click()
  await expect(functionsPanel.getByText('Core Banking').first()).toBeVisible()

  await fnTabList.getByRole('tab', { name: /Part 3 · Recovery strategies/ }).click()
  await expect(functionsPanel.getByText('Hyspace').first()).toBeVisible()

  expect(pageErrors).toEqual([])
})

test('Monitoring detail Appendix exports to Excel and Excel legacy, all or the selected', async ({ page }) => {
  const pageErrors: string[] = []
  page.on('pageerror', (err) => pageErrors.push(err.message))
  await signIn(page, { permissions: BIANCA_PERMISSIONS })
  await setupBiancaMocks(page)

  await page.goto('/bianca/monitoring/4?tab=appendix')
  const appendixPanel = page.getByRole('tabpanel', { name: 'Appendix' })
  // Excel: the report to calculate with; Excel legacy: the BIA workbook (MoM 9 Dec).
  const excelAll = appendixPanel.getByRole('button', { name: 'Excel (all)' })
  await expect(excelAll).toBeVisible({ timeout: 45_000 })
  await expect(appendixPanel.getByRole('button', { name: 'Excel legacy (all)' })).toBeVisible()

  const allReq = page.waitForRequest((req) => req.url().endsWith('/api/bianca/assessments/4/report.xlsx'))
  await excelAll.click()
  await allReq
  const legacyAllReq = page.waitForRequest((req) => req.url().endsWith('/api/bianca/assessments/4/export'))
  await appendixPanel.getByRole('button', { name: 'Excel legacy (all)' }).click()
  await legacyAllReq

  await appendixPanel.getByRole('checkbox', { name: 'Select OCTO Mobile Onboarding' }).click()
  const selectedReq = page.waitForRequest((req) => req.url().includes('/api/bianca/assessments/4/report.xlsx?functions=1'))
  await appendixPanel.getByRole('button', { name: 'Excel (1 selected)' }).click()
  await selectedReq
  const legacySelectedReq = page.waitForRequest((req) => req.url().includes('/api/bianca/assessments/4/export?functions=1'))
  await appendixPanel.getByRole('button', { name: 'Excel legacy (1 selected)' }).click()
  await legacySelectedReq

  expect(pageErrors).toEqual([])
})

test('Monitoring detail supports Excel export for each section and all sections', async ({ page }) => {
  const pageErrors: string[] = []
  page.on('pageerror', (err) => pageErrors.push(err.message))
  await signIn(page, { permissions: BIANCA_PERMISSIONS })
  await setupBiancaMocks(page)

  await page.goto('/bianca/monitoring/4')
  const exportAllSectionsBtn = page.getByRole('button', { name: 'Export all sections' })
  await expect(exportAllSectionsBtn).toBeVisible({ timeout: 45_000 })

  const allSectionsReq = page.waitForRequest((req) => req.url().includes('/api/bianca/monitoring/assessments/4/export?section=all'))
  await exportAllSectionsBtn.click()
  await allSectionsReq

  const topTabSections = [
    { tab: /Sign off page/, panel: 'Sign off page', section: 'details' },
    { tab: /RA questionnaire/, panel: 'RA questionnaire', section: 'details' },
    { tab: /Approval template/, panel: 'Approval template', section: 'signoff' },
  ] as const

  for (const item of topTabSections) {
    await page.getByRole('tab', { name: item.tab }).click()
    const panel = page.getByRole('tabpanel', { name: item.panel })
    const btn = panel.getByRole('button', { name: 'Export to Excel' })
    await expect(btn).toBeVisible()
    const reqPromise = page.waitForRequest((req) =>
      req.url().includes(`/api/bianca/monitoring/assessments/4/export?section=${item.section}`),
    )
    await btn.click()
    await reqPromise
  }

  // Business functions sub-parts (Part 1 - Part 4)
  await page.getByRole('tab', { name: /Business functions/ }).click()
  const functionsPanel = page.getByRole('tabpanel', { name: /Business functions/ })
  const fnTabList = page.getByRole('tablist', { name: 'Business function parts' })
  const partSections = [
    { label: /Part 1 · Impact assessment/, section: 'impact' },
    { label: /Part 2 · IT & non-IT dependencies/, section: 'dependencies' },
    { label: /Part 3 · Recovery strategies/, section: 'recovery' },
    { label: /Part 4 · Critical timings/, section: 'timings' },
  ] as const

  for (const part of partSections) {
    await fnTabList.getByRole('tab', { name: part.label }).click()
    const btn = functionsPanel.getByRole('button', { name: 'Export to Excel' })
    await expect(btn).toBeVisible()
    const reqPromise = page.waitForRequest((req) =>
      req.url().includes(`/api/bianca/monitoring/assessments/4/export?section=${part.section}`),
    )
    await btn.click()
    await reqPromise
  }

  // Dependencies with issues filter appends issues_only=1
  await fnTabList.getByRole('tab', { name: /Part 2 · IT & non-IT dependencies/ }).click()
  await functionsPanel.getByRole('button', { name: /With gaps \/ alerts/ }).click()
  const issuesReq = page.waitForRequest((req) =>
    req.url().includes('/api/bianca/monitoring/assessments/4/export?section=dependencies&issues_only=1'),
  )
  await functionsPanel.getByRole('button', { name: 'Export to Excel' }).click()
  await issuesReq

  // Appendix section summary export
  await page.getByRole('tab', { name: /Appendix/ }).click()
  const appendixPanel = page.getByRole('tabpanel', { name: 'Appendix' })
  const appendixSummaryReq = page.waitForRequest((req) =>
    req.url().includes('/api/bianca/monitoring/assessments/4/export?section=appendix'),
  )
  await appendixPanel.getByRole('button', { name: 'Export section summary' }).click()
  await appendixSummaryReq

  expect(pageErrors).toEqual([])
})

test('Email approval confirmation page works without login and submits decision', async ({ page }) => {
  const pageErrors: string[] = []
  page.on('pageerror', (err) => pageErrors.push(err.message))

  await page.route('/api/bianca/approvals/email-action*', async (route) => {
    const req = route.request()
    if (req.method() === 'GET') {
      return route.fulfill({
        json: {
          intent: 'approve',
          signer: {
            id: 2,
            name: 'Gina Group Head',
            email: 'gh@cimbniaga.co.id',
            role: 'group_head',
            role_title: 'Group Head',
          },
          is_last_step: false,
          assessment: {
            id: 1,
            ref_no: 'BIA-2026-0001',
            directorate: 'Consumer Banking',
            sub_directorate: 'Digital Banking',
            org_group: 'Digital Channels Group',
            group_description: 'Mobile banking and onboarding operations.',
            highest_category: 'Business Critical',
            shortest_mtd: '4 hours',
            function_count: 1,
            functions: [
              {
                name: 'OCTO Mobile Onboarding',
                category: 'Business Critical',
                expected_mtd: '4 hours',
                suggested_mtd: '2 hours',
              },
            ],
            submitted_by: 'Test User',
            submitted_at: '2026-11-26T08:00:00Z',
            pending_since: '2026-11-26T08:00:00Z',
            portal_url: '/bianca/approval/1',
          },
        },
      })
    }
    if (req.method() === 'POST') {
      const body = req.postDataJSON() as { token: string, action: string, note: string | null }
      expect(body.token).toBe('signed-email-token')
      expect(body.action).toBe('approve')
      expect(body.note).toBe('Approved via email E2E')
      return route.fulfill({
        json: {
          action: 'approve',
          assessment_id: 1,
          ref_no: 'BIA-2026-0001',
          org_group: 'Digital Channels Group',
          status: 'in_approval',
          pending_role: 'head_of',
          next_step_title: 'Head Of',
          next_signer_name: 'Hadi Head Of',
          portal_url: '/bianca/approval/1',
        },
      })
    }
    return route.fulfill({ status: 404, json: {} })
  })

  // Visit directly without calling signIn(page); token is stripped from address bar immediately.
  await page.goto('/bianca/email-action?token=signed-email-token')
  await expect(page).toHaveURL(/\/bianca\/email-action$/)
  await expect(page.getByText('Acting as Gina Group Head (Group Head)')).toBeVisible({ timeout: 45_000 })
  await expect(page.getByText('Digital Channels Group')).toBeVisible()
  await expect(page.getByText('OCTO Mobile Onboarding')).toBeVisible()

  // Switching to Return for changes enforces reason client-side before sending POST
  await expect(page.getByRole('button', { name: 'Approve', exact: true })).toHaveCount(0)
  await page.getByRole('radio', { name: /Return for changes/i }).click()
  await page.getByRole('button', { name: 'Confirm Return for Changes' }).click()
  await expect(page.getByText('Say what has to change before returning the BIA.')).toBeVisible()
  await expect(page.getByRole('textbox')).toBeFocused()

  // Switch back to Approve and confirm
  await page.getByRole('radio', { name: /^Approve/i }).click()
  await page.getByRole('textbox').fill('Approved via email E2E')
  await page.getByRole('button', { name: 'Confirm Approve' }).click()

  await expect(page.getByText('Approved: BIA-2026-0001')).toBeVisible()
  await expect(page.getByText(/Forwarded to Hadi Head Of \(Head Of\)/)).toBeVisible()
  expect(pageErrors).toEqual([])
})

test('Monitoring detail hides Audit log button and BIANCA audit route scopes Excel/PDF export URLs to assessment ID', async ({ page }) => {
  const pageErrors: string[] = []
  page.on('pageerror', (err) => pageErrors.push(err.message))
  await signIn(page, { permissions: [...BIANCA_PERMISSIONS, 'admin.audit.view'] })
  await setupBiancaMocks(page)

  await page.route('/api/admin/audit/events*', async (route) => {
    const url = new URL(route.request().url())
    const kind = url.searchParams.get('kind')
    const assessmentId = url.searchParams.get('assessment_id')
    if (kind === 'bianca' && assessmentId === '4') {
      return route.fulfill({
        json: {
          items: [
            {
              id: 901,
              event: 'bianca.email_approved',
              username: 'gh@cimbniaga.co.id',
              actor: 'Gina Group Head',
              target_type: 'bianca_assessments',
              target_id: 4,
              detail: {
                ref_no: 'BIA-2026-0002',
                org_group: 'Digital Channels Group',
                role: 'group_head',
                note: 'Verified from email',
              },
              ip: '127.0.0.1',
              created_at: '2026-11-27T04:00:00Z',
            },
            {
              id: 898,
              event: 'bianca.email_failed',
              username: 'gh@cimbniaga.co.id',
              actor: null,
              target_type: 'bianca_assessments',
              target_id: 4,
              detail: {
                ref_no: 'BIA-2026-0002',
                org_group: 'Digital Channels Group',
                role: 'group_head',
                outcome: 'failed',
                error: 'SMTP server rejected connection',
              },
              ip: null,
              created_at: '2026-11-27T03:00:00Z',
            },
          ],
          page: 1,
          per_page: 20,
          total: 2,
          pages: 1,
        },
      })
    }
    return route.fulfill({ json: { items: [], page: 1, per_page: 20, total: 0, pages: 0 } })
  })
  await page.route('/api/admin/audit/emails*', async (route) =>
    route.fulfill({ json: { items: [], page: 1, per_page: 20, total: 0, pages: 0 } }),
  )

  await page.route('/api/bianca/monitoring/assessments/4/activity*', async (route) => {
    const url = new URL(route.request().url())
    const statusParam = url.searchParams.get('status')
    const allItems = [
      {
        id: 901,
        event: 'bianca.email_approved',
        username: 'gh@cimbniaga.co.id',
        actor: 'Gina Group Head',
        target_type: 'bianca_assessments',
        target_id: 4,
        detail: {
          ref_no: 'BIA-2026-0002',
          org_group: 'Digital Channels Group',
          status: 'in_approval',
          role: 'group_head',
          note: 'Verified from email',
        },
        ip: '127.0.0.1',
        created_at: '2026-11-27T04:00:00Z',
      },
      {
        id: 900,
        event: 'bianca.submitted',
        username: 'alan@cimbniaga.co.id',
        actor: 'Alan Coordinator',
        target_type: 'bianca_assessments',
        target_id: 4,
        detail: {
          ref_no: 'BIA-2026-0002',
          org_group: 'Digital Channels Group',
          status: 'in_approval',
          status_from: 'draft',
          status_to: 'in_approval',
          role: 'group_head',
        },
        ip: '127.0.0.1',
        created_at: '2026-11-27T02:00:00Z',
      },
      {
        id: 899,
        event: 'bianca.attached',
        username: 'alan@cimbniaga.co.id',
        actor: 'Alan Coordinator',
        target_type: 'bianca_assessments',
        target_id: 4,
        detail: {
          ref_no: 'BIA-2026-0002',
          org_group: 'Digital Channels Group',
          status: 'draft',
          filename: 'org-chart.png',
          outcome: 'failed',
          error: 'Use a file of 10 MB or less.',
        },
        ip: '127.0.0.1',
        created_at: '2026-11-27T01:00:00Z',
      },
    ]
    const items = statusParam === 'changed'
      ? allItems.filter((row) => 'status_to' in row.detail)
      : statusParam === 'failed'
        ? allItems.filter((row) => row.detail.outcome === 'failed')
        : allItems
    return route.fulfill({
      json: {
        items,
        page: 1,
        per_page: 20,
        total: items.length,
        pages: 1,
      },
    })
  })

  await page.goto('/bianca/monitoring/4')
  await expect(page.getByRole('button', { name: 'Export all sections' })).toBeVisible({ timeout: 45_000 })
  await expect(page.locator('#main-content').getByRole('link', { name: 'Audit log' })).toHaveCount(0)

  await page.getByRole('tab', { name: /Activity history/ }).click()
  const historyTable = page.getByRole('table')
  await expect(historyTable.getByText('Approved sign-off step via email')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('button', { name: 'Steps', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Table', exact: true })).toHaveCount(0)
  await expect(historyTable.getByText('Approval Sign-off — Group Head').first()).toBeVisible()
  await expect(historyTable.getByText('Step: Group Head · “Verified from email”')).toBeVisible()
  await expect(historyTable.getByText('Status Draft → In approval · Next signer: Group Head')).toBeVisible()
  await expect(historyTable.getByText('Reason: Use a file of 10 MB or less.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Export Excel' })).toHaveAttribute(
    'href',
    '/api/bianca/monitoring/assessments/4/activity.xlsx',
  )
  await expect(page.getByRole('link', { name: 'Download PDF' })).toHaveAttribute(
    'href',
    '/api/bianca/monitoring/assessments/4/activity.pdf',
  )
  for (const col of ['Created at', 'Task', 'Activity', 'Status', 'Name']) {
    await expect(historyTable.getByRole('columnheader', { name: col, exact: true })).toBeVisible()
  }
  await expect(historyTable.getByRole('columnheader', { name: 'When', exact: true })).toHaveCount(0)
  await expect(historyTable.getByRole('columnheader', { name: 'By', exact: true })).toHaveCount(0)
  await expect(historyTable.getByText('Approved sign-off step via email')).toBeVisible()
  await expect(historyTable.getByText('Success').first()).toBeVisible()
  await expect(historyTable.getByText('Failed').first()).toBeVisible()

  await page.getByLabel('Activity status').click()
  await page.getByRole('option', { name: 'Failed', exact: true }).click()
  await expect(historyTable.getByText('Attached organization structure')).toBeVisible()
  await expect(historyTable.getByText('Approved sign-off step via email')).toHaveCount(0)

  await page.getByLabel('Activity status').click()
  await page.getByRole('option', { name: 'Status changes' }).click()
  await expect(historyTable.getByText('Submitted BIA for approval')).toBeVisible()
  await expect(historyTable.getByText('Sign-off Workflow Submission')).toBeVisible()
  await expect(historyTable.getByText('Approved sign-off step via email')).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Download PDF' })).toHaveAttribute(
    'href',
    '/api/bianca/monitoring/assessments/4/activity.pdf?status=changed',
  )

  await page.goto('/admin/audit?tab=bianca&assessment=4')
  const biancaPanel = page.getByRole('tabpanel', { name: 'BIA activity' })
  await expect(biancaPanel.getByText('BIA-2026-0002 · Digital Channels Group')).toBeVisible({ timeout: 30_000 })
  for (const col of ['Created at', 'BIA / Record', 'Task', 'Activity', 'Status', 'Name']) {
    await expect(biancaPanel.getByRole('columnheader', { name: col, exact: true })).toBeVisible()
  }
  await expect(biancaPanel.getByText('Approved sign-off step via email')).toBeVisible()
  await expect(biancaPanel.getByText('Approval Sign-off — Group Head').first()).toBeVisible()
  await expect(biancaPanel.getByText('Email Notification Delivery — Group Head').first()).toBeVisible()
  await expect(biancaPanel.getByText('Success').first()).toBeVisible()
  await expect(biancaPanel.getByText('Failed').first()).toBeVisible()
  await expect(biancaPanel.getByText('Reason: SMTP server rejected connection')).toBeVisible()
  await expect(biancaPanel.getByLabel('BIA activity status')).toBeVisible()
  await expect(biancaPanel.getByRole('link', { name: 'Export Excel' })).toHaveAttribute(
    'href',
    '/api/admin/audit/events.xlsx?kind=bianca&assessment_id=4',
  )
  await expect(biancaPanel.getByRole('link', { name: 'Download PDF' })).toHaveAttribute(
    'href',
    '/api/admin/audit/events.pdf?kind=bianca&assessment_id=4',
  )

  expect(pageErrors).toEqual([])
})

test('Monitoring detail scales cleanly to 35 business functions with pagination, shared search, Master-Detail dependencies, and jumpToGap', async ({ page }) => {
  const pageErrors: string[] = []
  page.on('pageerror', (err) => pageErrors.push(err.message))
  await signIn(page, { permissions: BIANCA_PERMISSIONS })
  await setupBiancaMocks(page)

  const manyFunctions = Array.from({ length: 35 }, (_, idx) => {
    const seqNo = idx + 1
    const isImportant = seqNo % 2 === 0
    const isTarget = seqNo === 28
    return {
      seq_no: seqNo,
      name: `Business Function ${String(seqNo).padStart(2, '0')}`,
      category: isImportant ? 'Important' : 'Business Critical',
      planned_capacity: '100%',
      suggested_mtd: '4 hours',
      expected_mtd: isTarget ? '1 day' : '4 hours',
      expected_within_suggested: !isTarget,
      suggested_mtd_matches: true,
      total_staff: 10,
      required_staff: 5,
      recovery_level: '50%',
      prioritization_strategy: isTarget
        ? 'Line 1 strategy detail\nLine 2 extended procedure\nLine 3 escalation path\nLine 4 manual fallback steps'
        : 'Standard recovery order',
      outstanding_strategy: 'Clear backlog in 2 hours',
      alt_site_strategy: 'Hyspace',
      alt_site_strategy_code: 'Hyspace',
      is_wfh: false,
      bcp_seats_current: isTarget ? 2 : 6,
      bcp_seats_required: 6,
      equipment: { pc: 4, phone: 2, fax: 0, copier: 0, others: '' },
      vital_record: 'Core ledger',
      vital_record_location: 'Vault',
      losses: [100_000_000, 500_000_000],
      regulatory_scores: [2, isTarget ? 3 : 2],
      customer_scores: [1, 2],
      reg_score_max: isTarget ? 3 : 2,
      cust_score_max: 2,
      peak_loss: 500_000_000,
      description: `Description for function ${seqNo}`,
      frequency: 'Daily',
      critical_timing: 'End of day',
      critical_activity: `Close batch ${seqNo}`,
      it_dependencies: isTarget
        ? [
            {
              app_code: 'SYS28',
              app_name: 'Settlement Core 28',
              rto: '2 days',
              rpo: 'LST',
              workaround: 'No',
              backlog_time: '4 hours',
              daat: '-1 day',
              daat_negative: true,
              daat_warnings: ['Negative DAAT (-1 day).'],
              system_usage: 'Full Dependency',
              rto_reaches_mtd: true,
              workaround_gap_required: true,
              critical_gap: '',
              is_other: false,
            },
          ]
        : [],
      non_it_dependencies: [],
    }
  })

  await page.route('/api/bianca/monitoring/assessments/4', async (route) => {
    return route.fulfill({
      json: {
        id: 4,
        ref_no: 'BIA-2026-0002',
        config_version_id: 1,
        config_version: 'V1',
        group: {
          id: 10,
          code: 'GRP-DCG-05',
          name: 'Digital Channels Group',
          directorate: 'Retail Banking',
          sub_directorate: 'Digital Banking',
          main_building: 'Menara Sudirman',
          alt_building: 'Work From Home',
          description: 'Digital channels unit',
          main_address: 'Jl. Sudirman',
          alt_address: 'Work From Home',
          recovery_strategy: 'Alternate site & WFH',
        },
        coordinator: { id: 1, name: 'Test User', nik: 'NIK001', email: 'test@example.com', phone: '081111111', phone_2: null },
        alt_coordinator: { id: null, name: '—', nik: '—', email: '—', phone: '—', phone_2: null },
        period_year: 2026,
        assessment_date: '2026-11-01',
        reason: 'annual_review',
        status: 'in_signoff',
        status_group: 'in_approval',
        status_group_label: 'In Approval',
        status_detail: 'escalated',
        status_detail_label: 'Escalated',
        raw_status: 'in_approval',
        can_edit: false,
        current_signoff_role: 'group_head',
        current_step_title: 'Group Head / IMT',
        highest_category: 'Business Critical',
        shortest_mtd: '4 hours',
        function_count: 35,
        created_by: 'Test User',
        approved_at: null,
        renewal_date: null,
        days_left: null,
        bucket: null,
        assessor: 'Test User',
        periods: ['4 hours', 'Day 1'],
        ra_questionnaire: {
          considered_bc: 'Yes',
          considered_bc_flag: true,
          tools_used: 'ORMS',
          controls_included: 'Yes',
          controls_included_flag: true,
          ra_justification_required: false,
          location_ra_completed: 'Yes',
          location_ra_completed_flag: true,
          senior_mgmt: 1,
          middle_mgmt: 2,
          executive_mgr: 3,
          staff: 4,
          others: 0,
          others_note: null,
          personnel_breakdown: [],
          total_staff: 10,
        },
        impact_reference: {
          loss_alert_idr: 4_000_000_000,
          score_alert: 3,
          scores: [1, 2, 3],
          financial_bands: [],
          impact_matrix: [],
          expected_mtd: [{ value: '4 hours', category: 'Business Critical' }],
          alternate_site_by_category: { 'Business Critical': ['Hyspace'] },
        },
        guides: { attestation: 'I confirm this BIA.' },
        loss_totals: { fin_loss_4h: 3_500_000_000, fin_loss_d1: 17_500_000_000, peak_loss: 17_500_000_000, peak_period: 'Day 1' },
        notes: {},
        gaps: {
          details: [],
          impact: [],
          dependencies: ['Function 28 (Business Function 28) > Settlement Core 28: Negative DAAT (-1 day).'],
          recovery: ['Function 28 (Business Function 28): BCP seat shortage of 4 seats at alternate site (current 2, required 6).'],
        },
        functions: manyFunctions,
        signoffs: [],
        events: [],
        comments: [],
        group_users: [],
        directorate_users: [],
        org_structure: null,
        renewal_of: null,
      },
    })
  })

  await page.goto('/bianca/monitoring/4')
  await expect(page.getByRole('navigation', { name: 'Business function criticality pages' }).getByText('Showing 1–10 of 35')).toBeVisible({ timeout: 45_000 })

  // Business functions tab: shared search + Part 1 pagination + segmented views.
  await page.getByRole('tab', { name: /Business functions/ }).click()
  const functionsPanel = page.getByRole('tabpanel', { name: /Business functions/ })
  await expect(functionsPanel.getByLabel('Impact functions pages').getByText('Showing 1–10 of 35')).toBeVisible()
  await expect(functionsPanel.getByRole('cell', { name: 'Business Function 01' })).toBeVisible()
  await expect(functionsPanel.getByRole('cell', { name: 'Business Function 28' })).toHaveCount(0)

  // Switch Part 1 sub-view to Financial loss matrix & Impact scores.
  await functionsPanel.getByRole('tab', { name: 'Financial loss (matrix)' }).click()
  await expect(functionsPanel.getByRole('region', { name: 'Potential cumulative financial loss (IDR)' })).toBeVisible()
  await functionsPanel.getByRole('tab', { name: 'Impact scores (A & B)' }).click()
  await expect(functionsPanel.getByRole('region', { name: 'Potential regulatory and customer service impact scores' })).toBeVisible()

  // Search filters across parts.
  await functionsPanel.getByLabel('Search business functions').fill('28')
  await expect(functionsPanel.getByText('Showing 1 of 35 functions')).toBeVisible()
  await expect(functionsPanel.getByText('Business Function 28').first()).toBeVisible()

  // Part 2 Master-Detail defaults to IT dependencies (Part 2a) and switches cleanly to Non-IT dependencies (Part 2b) & All.
  const fnTabList = page.getByRole('tablist', { name: 'Business function parts' })
  await fnTabList.getByRole('tab', { name: /Part 2 · IT & non-IT dependencies/ }).click()
  const depTypeTabList = page.getByRole('tablist', { name: 'Dependency type' })
  await expect(depTypeTabList.getByRole('tab', { name: /IT dependencies \(Part 2a\)/ })).toHaveAttribute('aria-selected', 'true')
  await expect(functionsPanel.getByText('Settlement Core 28')).toBeVisible()
  await expect(functionsPanel.getByRole('heading', { name: 'Upstream dependencies (Part 2b)' })).toHaveCount(0)

  await depTypeTabList.getByRole('tab', { name: /Non-IT dependencies \(Part 2b\)/ }).click()
  await expect(functionsPanel.getByRole('heading', { name: 'Upstream dependencies (Part 2b)' })).toBeVisible()
  await expect(functionsPanel.getByText('Settlement Core 28')).toHaveCount(0)

  await depTypeTabList.getByRole('tab', { name: 'All', exact: true }).click()
  await expect(functionsPanel.getByText('Settlement Core 28')).toBeVisible()
  await expect(functionsPanel.getByRole('heading', { name: 'Upstream dependencies (Part 2b)' })).toBeVisible()
  await depTypeTabList.getByRole('tab', { name: /IT dependencies \(Part 2a\)/ }).click()

  // Clear filter -> preserves selected function 28 (28 / 35), and picking 1 switches the single detail card.
  await functionsPanel.getByRole('button', { name: 'Clear filters' }).click()
  await expect(functionsPanel.getByText('28 / 35')).toBeVisible()
  await expect(functionsPanel.getByRole('heading', { name: '28. Business Function 28' })).toBeVisible()
  await functionsPanel.getByRole('button', { name: /1\. Business Function 01/ }).click()
  await expect(functionsPanel.getByText('1 / 35')).toBeVisible()
  await expect(functionsPanel.getByRole('heading', { name: '1. Business Function 01' })).toBeVisible()
  await expect(functionsPanel.getByRole('heading', { name: '28. Business Function 28' })).toHaveCount(0)

  // Part 3 Recovery: pagination, With recovery gaps filter, and Show more toggle for long strategy text.
  await fnTabList.getByRole('tab', { name: /Part 3 · Recovery strategies/ }).click()
  await expect(functionsPanel.getByLabel('Recovery functions pages').getByText('Showing 1–10 of 35')).toBeVisible()
  await functionsPanel.getByRole('button', { name: /With recovery gaps/ }).click()
  await expect(functionsPanel.getByLabel('Recovery functions pages').getByText('Showing 1–1 of 1')).toBeVisible()
  await expect(functionsPanel.getByRole('cell', { name: 'Business Function 28' })).toBeVisible()
  await functionsPanel.getByRole('button', { name: 'Show more' }).first().click()
  await expect(functionsPanel.getByText('Line 4 manual fallback steps')).toBeVisible()

  // Part 4 Timings: pagination works across filtered functions.
  await fnTabList.getByRole('tab', { name: /Part 4 · Critical timings/ }).click()
  await expect(functionsPanel.getByLabel('Critical timing functions pages').getByText('Showing 1–10 of 35')).toBeVisible()

  // Expanding Gap check and clicking Check on a Recovery gap jumps directly to Part 3 page containing Function 28.
  await page.getByRole('button', { name: 'View gaps' }).click()
  await page.getByRole('button', { name: 'Recovery (1)' }).click()
  await page.getByRole('button', { name: 'Check', exact: true }).click()
  await expect(functionsPanel.getByLabel('Recovery functions pages').getByText('Showing 21–30 of 35')).toBeVisible()
  await expect(functionsPanel.getByRole('cell', { name: 'Business Function 28' })).toBeVisible()
  await page.getByRole('button', { name: 'Hide gaps' }).click()

  // Appendix preserves selections across pagination.
  await page.getByRole('tab', { name: /Appendix/ }).click()
  const appendixPanel = page.getByRole('tabpanel', { name: 'Appendix' })
  await expect(appendixPanel.getByLabel('Appendix functions pages').getByText('Showing 1–10 of 35')).toBeVisible()
  await appendixPanel.getByRole('checkbox', { name: 'Select Business Function 01' }).click()
  await appendixPanel.getByRole('button', { name: 'Next' }).click()
  await expect(appendixPanel.getByLabel('Appendix functions pages').getByText('Showing 11–20 of 35')).toBeVisible()
  await expect(appendixPanel.getByRole('button', { name: 'Excel (1 selected)' })).toBeEnabled()
  await expect(appendixPanel.getByRole('button', { name: 'Excel legacy (1 selected)' })).toBeEnabled()

  expect(pageErrors).toEqual([])
})

test('Monitoring detail Organization tab displays unit status, change timeline, and attachment history', async ({ page }) => {
  const pageErrors: string[] = []
  page.on('pageerror', (err) => pageErrors.push(err.message))
  await signIn(page, { permissions: ['bianca.access', 'bianca.monitor'] })
  await setupBiancaMocks(page)

  await page.route('/api/bianca/monitoring/assessments/4', async (route) => {
    return route.fulfill({
      json: {
        id: 4,
        ref_no: 'BIA-2026-0002',
        config_version_id: 1,
        config_version: 'V1',
        period_year: 2026,
        assessment_date: '2026-11-01',
        reason: 'annual_review',
        status: 'cancelled',
        invalid_reason: 'Unit closed in Master Data before approval completed (SK-ORG-12).',
        is_returned: false,
        revision_state: null,
        status_group: 'final',
        status_group_label: 'Final',
        status_detail: 'cancelled',
        status_detail_label: 'Cancelled',
        raw_status: 'cancelled',
        can_edit: false,
        current_step_title: null,
        current_signoff_role: null,
        created_by: 'Test User',
        approved_at: null,
        renewal_date: null,
        days_left: null,
        bucket: null,
        assessor: 'Test User',
        periods: ['4 hours', 'Day 1'],
        group: {
          id: 10,
          name: 'Enterprise Risk',
          code: 'ERM',
          directorate: 'Risk Management',
          sub_directorate: 'Enterprise Risk Management',
          main_building: 'Menara Sudirman',
          alt_building: 'Work From Home',
          description: 'Risk governance unit',
          main_address: 'Jl. Sudirman',
          alt_address: 'Work From Home',
          recovery_strategy: 'Alternate site',
        },
        coordinator: { id: 1, name: 'Test User', nik: 'NIK001', email: 'test@example.com', phone: '081111111', phone_2: null },
        alt_coordinator: { id: null, name: '—', nik: '—', email: '—', phone: '—', phone_2: null },
        ra_questionnaire: {
          considered_bc: 'Yes',
          considered_bc_flag: true,
          tools_used: 'ORMS',
          controls_included: 'Yes',
          controls_included_flag: true,
          ra_justification_required: false,
          location_ra_completed: 'Yes',
          location_ra_completed_flag: true,
          senior_mgmt: 1,
          middle_mgmt: 2,
          executive_mgr: 3,
          staff: 4,
          others: 0,
          others_note: null,
          personnel_breakdown: [],
          total_staff: 10,
        },
        impact_reference: {
          loss_alert_idr: 4_000_000_000,
          score_alert: 3,
          scores: [1, 2, 3],
          financial_bands: [],
          impact_matrix: [],
          expected_mtd: [{ value: '4 hours', category: 'Business Critical' }],
          alternate_site_by_category: { 'Business Critical': ['Work From Home'] },
        },
        guides: { attestation: 'I confirm this BIA.' },
        loss_totals: { fin_loss_4h: 0, fin_loss_d1: 0, peak_loss: 0, peak_period: 'Day 1' },
        notes: {},
        highest_category: 'Business Critical',
        shortest_mtd: '4 hours',
        function_count: 0,
        gaps: { details: [], impact: [], dependencies: [], recovery: [] },
        functions: [],
        signoffs: [],
        events: [],
        comments: [],
        group_users: [],
        directorate_users: [],
        org_structure: {
          filename: 'erm-org-chart.pdf',
          size: 2048,
          mime_type: 'application/pdf',
          uploaded_by: 'Test User',
          uploaded_at: '2026-10-01T08:00:00Z',
          url: '/api/bianca/assessments/4/org-structure',
        },
        org_structure_versions: [
          {
            id: 1,
            version: 1,
            filename: 'erm-org-chart.pdf',
            size: 2048,
            mime_type: 'application/pdf',
            uploaded_by: 'Test User',
            uploaded_at: '2026-10-01T08:00:00Z',
            url: '/api/bianca/assessments/4/org-structure?version=1',
            is_current: true,
          },
        ],
        organization_unit: {
          directorate: 'Risk Management',
          sub_directorate: 'Enterprise Risk & Resilience',
          org_group: 'Enterprise Risk',
          code: 'ERM',
          origin: 'hr',
          description: null,
          is_active: true,
          exists: true,
          path_changed: true,
        },
        org_changes: [
          {
            id: 12,
            kind: 'rename',
            level: 'sub_directorate',
            previous: {
              directorate: 'Risk Management',
              sub_directorate: 'Enterprise Risk Management',
              org_group: '',
            },
            current: {
              directorate: 'Risk Management',
              sub_directorate: 'Enterprise Risk & Resilience',
              org_group: '',
            },
            effective_date: '2026-11-10',
            reference: 'SK-ORG-12',
            note: 'Renamed Sub Directorate for resilience alignment',
            source: 'hr_import',
            recorded_by: { id: 1, name: 'HR Sync' },
            recorded_at: '2026-11-10T09:30:00Z',
          },
        ],
        renewal_of: null,
      },
    })
  })

  await page.goto('/bianca/monitoring/4?tab=organization')
  const orgPanel = page.getByRole('tabpanel', { name: /Organization/ })
  await expect(orgPanel).toBeVisible({ timeout: 45_000 })

  await expect(orgPanel.getByText('Assessment cancelled due to organization unit closure')).toBeVisible()
  await expect(orgPanel.getByText('Unit closed in Master Data before approval completed (SK-ORG-12).').first()).toBeVisible()
  await expect(orgPanel.getByText('Moved / Renamed')).toBeVisible()
  await expect(orgPanel.getByText('Risk Management › Enterprise Risk & Resilience › Enterprise Risk')).toBeVisible()

  await expect(orgPanel.getByText('Organization change log')).toBeVisible()
  await expect(orgPanel.getByRole('cell', { name: 'Renamed', exact: true })).toBeVisible()
  await expect(orgPanel.getByRole('cell', { name: 'Sub directorate', exact: true })).toBeVisible()
  await expect(orgPanel.getByText('SK-ORG-12', { exact: true })).toBeVisible()
  await expect(orgPanel.getByText('Renamed Sub Directorate for resilience alignment')).toBeVisible()
  await expect(orgPanel.getByRole('cell', { name: 'HR import', exact: true })).toBeVisible()

  await expect(orgPanel.getByText('Group Organisation Structure (RA Questionnaire Attachment)')).toBeVisible()
  await expect(orgPanel.getByText('erm-org-chart.pdf').first()).toBeVisible()
  await expect(orgPanel.getByRole('link', { name: 'Download' })).toHaveAttribute('href', '/api/bianca/assessments/4/org-structure')
  await expect(orgPanel.getByRole('link', { name: 'Open Organization' })).toHaveCount(0)

  expect(pageErrors).toEqual([])
})

test('Monitoring detail Need Update banner allows starting an update draft (-R1) from a Final BIA', async ({ page }) => {
  const pageErrors: string[] = []
  page.on('pageerror', (err) => pageErrors.push(err.message))
  await signIn(page, { permissions: BIANCA_PERMISSIONS })
  await setupBiancaMocks(page)

  let startUpdateCalled = false
  await page.route('/api/bianca/assessments/4/start-update', async (route) => {
    startUpdateCalled = true
    return route.fulfill({
      status: 201,
      json: { id: 99, ref_no: 'BIA-2026-0002-R1', status: 'draft' },
    })
  })

  await page.route('/api/bianca/monitoring/assessments/4', async (route) => {
    return route.fulfill({
      json: {
        id: 4,
        ref_no: 'BIA-2026-0002',
        config_version_id: 1,
        config_version: 'V1',
        period_year: 2026,
        assessment_date: '2026-11-01',
        reason: 'annual_review',
        status: 'approved',
        invalid_reason: null,
        needs_update: true,
        needs_update_reason: 'Organization change: Digital Banking renamed on 10 Dec 2026 (SK-ORG-55)',
        needs_update_at: '2026-12-10T09:00:00Z',
        update_draft: null,
        can_start_update: true,
        can_manage_need_update: true,
        is_returned: false,
        revision_state: null,
        status_group: 'final',
        status_group_label: 'Final',
        status_detail: 'need_update',
        status_detail_label: 'Need Update',
        raw_status: 'final',
        can_edit: false,
        current_step_title: null,
        current_signoff_role: null,
        created_by: 'Test User',
        approved_at: '2026-11-15',
        renewal_date: '2027-11-15',
        days_left: 340,
        bucket: 'later',
        assessor: 'Test User',
        periods: ['4 hours', 'Day 1'],
        group: {
          id: 10,
          name: 'Digital Channels Group',
          code: 'DCG-01',
          directorate: 'Retail Banking',
          sub_directorate: 'Digital Banking',
          main_building: 'Menara Sudirman',
          alt_building: 'Work From Home',
          description: 'Digital channels',
          main_address: 'Jl. Sudirman',
          alt_address: 'Work From Home',
          recovery_strategy: 'Alternate site',
        },
        coordinator: { id: 1, name: 'Test User', nik: 'NIK001', email: 'test@example.com', phone: '081111111', phone_2: null },
        alt_coordinator: { id: null, name: '—', nik: '—', email: '—', phone: '—', phone_2: null },
        ra_questionnaire: {
          considered_bc: 'Yes',
          considered_bc_flag: true,
          tools_used: 'ORMS',
          controls_included: 'Yes',
          controls_included_flag: true,
          ra_justification_required: false,
          location_ra_completed: 'Yes',
          location_ra_completed_flag: true,
          senior_mgmt: 1,
          middle_mgmt: 2,
          executive_mgr: 3,
          staff: 4,
          others: 0,
          others_note: null,
          personnel_breakdown: [],
          total_staff: 10,
        },
        impact_reference: {
          loss_alert_idr: 4_000_000_000,
          score_alert: 3,
          scores: [1, 2, 3],
          financial_bands: [],
          impact_matrix: [],
          expected_mtd: [{ value: '4 hours', category: 'Business Critical' }],
          alternate_site_by_category: { 'Business Critical': ['Work From Home'] },
        },
        guides: { attestation: 'I confirm this BIA.' },
        loss_totals: { fin_loss_4h: 0, fin_loss_d1: 0, peak_loss: 0, peak_period: 'Day 1' },
        notes: {},
        highest_category: 'Business Critical',
        shortest_mtd: '4 hours',
        function_count: 0,
        gaps: { details: [], impact: [], dependencies: [], recovery: [] },
        functions: [],
        signoffs: [],
        events: [],
        comments: [],
        group_users: [],
        directorate_users: [],
        org_structure: null,
        org_structure_versions: [],
        organization_unit: {
          directorate: 'Retail Banking',
          sub_directorate: 'Digital Channels & Banking',
          org_group: 'Digital Channels Group',
          code: 'DCG-01',
          origin: 'hr',
          description: null,
          is_active: true,
          exists: true,
          path_changed: true,
        },
        org_changes: [],
        renewal_of: null,
      },
    })
  })

  await page.goto('/bianca/monitoring/4')
  await expect(page.getByText('Need Update', { exact: true }).first()).toBeVisible({ timeout: 45_000 })
  await expect(page.getByText('This Final BIA requires an update (Need Update)')).toBeVisible()
  await expect(page.getByText('Organization change: Digital Banking renamed on 10 Dec 2026 (SK-ORG-55)').first()).toBeVisible()

  await page.getByRole('button', { name: 'Update BIA' }).first().click()
  const confirmDialog = page.getByRole('dialog')
  await expect(confirmDialog).toBeVisible()
  await confirmDialog.getByRole('button', { name: 'Update BIA' }).click()
  await expect.poll(() => startUpdateCalled).toBe(true)

  expect(pageErrors).toEqual([])
})

test('Approval detail tracks organization changes in decision panel and Organization tab', async ({ page }) => {
  await signIn(page, { permissions: BIANCA_PERMISSIONS })
  const pageErrors: string[] = []
  page.on('pageerror', (err) => pageErrors.push(err.message))

  const approvalAssessment = makeAssessment({
    id: 1,
    ref_no: 'BIA-2026-0001',
    status: 'in_approval',
    pending_role: 'group_head',
    can_edit: false,
    can_delete: false,
    can_decide: true,
    submitted_at: '2026-12-09T09:00:00Z',
    organization_unit: {
      directorate: 'Retail Banking',
      sub_directorate: 'Digital Channels & Banking',
      org_group: 'Digital Channels Group',
      code: 'DCG-01',
      origin: 'hr',
      description: null,
      is_active: true,
      exists: true,
      path_changed: true,
    },
    org_changes: [
      {
        id: 77,
        kind: 'rename',
        level: 'sub_directorate',
        previous: { directorate: 'Retail Banking', sub_directorate: 'Digital Banking', org_group: '' },
        current: { directorate: 'Retail Banking', sub_directorate: 'Digital Channels & Banking', org_group: '' },
        effective_date: '2026-12-10',
        reference: 'SK-ORG-55',
        note: 'Unit aligned during approval review',
        source: 'manual',
        recorded_by: { id: 1, name: 'Test User' },
        recorded_at: '2026-12-10T08:00:00Z',
      },
    ],
  })

  await setupBiancaMocks(page, approvalAssessment)
  await page.goto('/bianca/approval/1')

  await expect(page.getByText('Organization structure changed after this BIA was recorded')).toBeVisible({ timeout: 45_000 })
  await expect(page.getByText(/Master Data now shows Retail Banking › Digital Channels & Banking › Digital Channels Group/)).toBeVisible()

  const orgTab = page.getByRole('tab', { name: /Organization/i })
  await expect(orgTab).toBeVisible()
  await orgTab.click()

  await expect(page.getByText('Organization path updated after this BIA was recorded')).toBeVisible()
  await expect(page.getByText('Organization hierarchy & Master Data status')).toBeVisible()
  await expect(page.getByText('Moved / Renamed')).toBeVisible()
  await expect(page.getByText('SK-ORG-55')).toBeVisible()
  await expect(page.getByText('Unit aligned during approval review')).toBeVisible()

  expect(pageErrors).toEqual([])
})

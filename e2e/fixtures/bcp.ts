import type { Page } from '@playwright/test'
import type { BcpEligible, BcpMovePreview, BcpPlan, BcpPlanSummary, BcpSyncPreview } from '../../app/composables/useBcp'
import { signIn, ALL_PERMISSIONS } from './auth'
import { mockUserSearch } from './users'

export const BCP_USER_PERMISSIONS = [...ALL_PERMISSIONS, 'bcp.access', 'bcp.create', 'bcp.report.download']

export function bcpPlan(extra: Partial<BcpPlan> = {}): BcpPlan {
  return {
    id: 7,
    ref_no: 'BCP-2026-0001',
    name: 'Trade Operations',
    status: 'draft',
    doc_version: 1,
    revision: 3,
    group: { directorate: 'Operations, Technology, Analytics & AI', sub_directorate: 'Central Operations', org_group: 'Trade Operations', description: 'Ekspor dan impor' },
    bia: { id: 11, ref_no: 'BIA-2026-0001', finalised_at: '2026-11-20T02:00:00Z', version: 0 },
    config: { version_id: 1, code: 'V1', latest_code: 'V1', latest_id: 1, can_move: false },
    sync: null,
    coordinator: { id: 1, name: 'Test User', nik: '3001661', phone: '0819', email: 'test@example.com' },
    alternate: null,
    functions: [
      { id: 21, seq: 1, name: 'Kliring', category: 'Business Critical', expected_mtd: '4 hours', apps: [{ application_id: 3, name: 'Murex', rto: '2-6', rto_hours: 6, is_other: false }], rto_over_mtd: true, critical: true, in_bia: true, fields: {}, staff_required: 3, recovery_priority: 1, recovery_order: 1, recovery_unit: 'Trade Operations', min_staff: 3, skills: '', staff_note: '' },
      { id: 22, seq: 2, name: 'Laporan', category: 'Important', expected_mtd: '1 day', apps: [], rto_over_mtd: null, critical: false, in_bia: true, fields: {}, staff_required: 3, recovery_priority: 1, recovery_order: 1, recovery_unit: 'Trade Operations', min_staff: 3, skills: '', staff_note: '' },
    ],
    conditions: [
      {
        code: 'k1_main_site', title: 'Kondisi 1: Ruang kerja utama tidak dapat diakses', ui_title: 'Condition 1: Main workplace cannot be accessed', intro: '- Gedung tidak bisa dimasuki', columns: [], show_pandemic_levels: false, priority_option: null, priority_unit: false,
        rows: [{ id: 101, scenario_code: 'k1_alternate_site', scenario_name: 'Menggunakan lokasi kerja alternatif', procedure_code: 'relocate', procedure: '- Pindah ke ruang kerja alternatif', form: '', pic: 'Ketua RTF', functions: 'all' }],
      },
      {
        code: 'k2_system_network', title: 'Kondisi 2: Gangguan Sistem dan Jaringan', ui_title: 'Condition 2: System and network disruption at the unit', intro: '', show_pandemic_levels: false, priority_option: null, priority_unit: false,
        columns: [{ code: 'core_banking', label: 'Core System (A)', example: 'SIBS-ETP', active: true, required_for: 'critical' }, { code: 'other_system', label: 'Other System (B)', example: 'RTGS', active: true, required_for: 'critical' }],
        rows: [{ id: 102, scenario_code: 'k2_local', scenario_name: 'Skenario lainnya', procedure_code: 'local', procedure: '- Workaround per sistem', form: '', pic: 'Ketua RTF', functions: 'all' }],
      },
    ],
    pandemic_levels: [],
    permissions: { can_edit: true, can_view: true },
    steps: [
      { code: 'rtf_lead', group: 'prepared', title: 'Disiapkan oleh: Ketua RTF', ui_title: 'Prepared by RTF Lead', signer_mode: 'plan_role', required: true, name: null, position: null, pickable: false, from_teams: true, bcm_role: null, min_level: null, user: { id: 41, display_name: 'Rudi RTF', email: 'rudi@example.com', job_title: 'Trade Ops Head' } },
      { code: 'bcm_head', group: 'reviewed', title: 'Kaji ulang: Business Continuity Management Head', ui_title: 'Reviewed by Business Continuity Management Head', signer_mode: 'fixed', required: true, name: 'Bernard Budidharma', position: 'Business Continuity Management Head', pickable: false, from_teams: false, bcm_role: null, min_level: null, user: null },
      { code: 'head_of', group: 'approval', title: 'Approval by: Head of terkait', ui_title: 'Approved by the related Head', signer_mode: 'chosen', required: true, name: null, position: null, pickable: true, from_teams: false, bcm_role: null, min_level: null, user: { id: 42, display_name: 'Hana Head', email: 'hana@example.com', job_title: 'Operations Director' } },
    ],
    missing: { summary: [], k1_main_site: [], k2_system_network: [], locations: [], recovery: [], teams: [], staff: [], contacts: [], readiness: [], document: [] },
    locations: {
      main: { location_id: 5, building: 'Graha CIMB Niaga', floor_room: 'Lt. 10', address: 'Jl. Jend. Sudirman Kav. 58', phone: '', ext: '', fax: '', mode: 'office' },
      alt: { location_id: 6, building: 'Griya Niaga 2', floor_room: 'Lt. 3', address: 'Jl. Wahid Hasyim', phone: '', ext: '', fax: '', mode: 'office' },
      assembly_note_main: '', assembly_note_alt: '', layout_note: '',
    },
    escalation: { director: {}, cct_head: {} },
    proposal: { rational: '', changes: [] },
    people: [{ id: 301, team: 'rtf', crisis_role: 'lead', user_id: 41, name: 'Rudi RTF', position: 'Trade Ops Head', phone_mobile: '0811', phone_office: '', org_level: 'D-2' }],
    contacts: [{ id: 401, kind: 'internal', name: 'Bernard Budidharma', organization: 'Business Continuity Management', service: '', phone_mobile: '0817', phone_office: '021', fax: '', email: '', source: 'config' }],
    readiness: [{ id: 501, kind: 'need', category: 'applications', item: 'Aplikasi', note: 'Murex', quantity: '', source: 'config' }],
    history: [{ id: 601, version_label: '1.0', date: '2026-11-28', changed_sections: 'Dokumen baru', revised_by: 'Test User' }],
    needs_fill: false,
    crisis_roles: {
      imt: [{ code: 'lead', label: 'Ketua', ui_label: 'Lead', min_level: 'D2', required: true, min_count: 1 }, { code: 'alternate', label: 'Ketua Alternatif', ui_label: 'Alternate lead', min_level: 'D2/D3', required: true, min_count: 1 }, { code: 'member', label: 'Anggota', ui_label: 'Member', min_level: null, required: false, min_count: 0 }],
      rtf: [{ code: 'lead', label: 'Ketua', ui_label: 'Lead', min_level: 'D3', required: true, min_count: 1 }, { code: 'alternate', label: 'Ketua Alternatif', ui_label: 'Alternate lead', min_level: 'D3/D4', required: true, min_count: 1 }, { code: 'member', label: 'Anggota', ui_label: 'Member', min_level: null, required: false, min_count: 0 }],
    },
    cmt: { members: [{ code: 'vice_otaa', title: 'Vice Chairman (OTAA)', name: 'Rico Usthavia Frans' }], secretary: { code: 'cmt_secretary', title: 'Head of OTAA Risk Control Unit', name: 'Daniel Liunando' } },
    images: {},
    can_submit: true,
    can_decide: false,
    can_board_act: false,
    in_revision: false,
    last_rejection: null,
    signoffs: [],
    pending_step: null,
    submitted_at: null,
    finalised_at: null,
    invalid_reason: null,
    no_longer_required: null,
    attachment: null,
    events: [
      { id: 2, action: 'saved', actor: 'Test User', detail: { section: 'k1_main_site' }, at: '2026-11-28T03:00:00Z' },
      { id: 1, action: 'created', actor: 'Test User', detail: {}, at: '2026-11-28T02:00:00Z' },
    ],
    created_at: '2026-11-28T02:00:00Z',
    updated_at: '2026-11-28T03:00:00Z',
    ...extra,
  }
}

export function bcpSummary(plan = bcpPlan()): BcpPlanSummary {
  return {
    id: plan.id, ref_no: plan.ref_no, name: plan.name, status: plan.status, org_group: plan.group.org_group,
    directorate: plan.group.directorate, sub_directorate: plan.group.sub_directorate, bia_ref_no: plan.bia.ref_no,
    critical: 1, coordinator: 'Test User', config_code: 'V1', next_step: 'Fill in the BCP', no_longer_required: false, needs_sync: false, updated_at: plan.updated_at,
    bia_version: 1, doc_version: plan.doc_version, revision: plan.revision, submitted_by: null, submitted_at: null,
    renewal_of: plan.renewal_of ?? null, renewal: plan.renewal ?? null, can_renew: plan.can_renew ?? false, can_discard: plan.can_discard ?? false,
  }
}

export const SYNC_PREVIEW: BcpSyncPreview = {
  reasons: ['newer_bia'],
  from_bia: { ref_no: 'BIA-2026-0001', finalised_at: '2026-11-20T02:00:00Z' },
  to_bia: { id: 31, ref_no: 'BIA-2026-0031', finalised_at: '2026-11-27T02:00:00Z' },
  functions: {
    added: [{ name: 'Rekonsiliasi', category: 'Business Critical', expected_mtd: '4 hours' }],
    removed: [{ name: 'Laporan', category: 'Important' }],
    changed: [{ name: 'Kliring', field: 'expected_mtd', before: '4 hours', after: '2 hours' }],
  },
  coordinator: null,
  alternate: null,
  rows_affected: [],
  kept: ['The procedures of every condition', 'The signers picked on the Summary BIA tab'],
  you_keep_editing: true,
  you_keep_access: true,
  signers_blocked: [],
}

export const MOVE_PREVIEW: BcpMovePreview = {
  from: 'V1', to: 'V2', to_id: 2,
  conditions_added: ['Additional 1'], conditions_hidden: [], conditions_returning: [], columns_added: [],
  new_standard_procedures: [{ condition: 'Condition 1: Main workplace cannot be accessed', count: 1 }],
  signers_dropped: [], signers_blocked: [], rows_affected: [],
}

/** A draft behind its BIA (a newer final BIA). */
export const BEHIND = { reasons: ['newer_bia' as const], bia: { id: 31, ref_no: 'BIA-2026-0031', finalised_at: '2026-11-27T02:00:00Z' }, apps: 0 }

export const BCP_USERS = [
  { id: 41, display_name: 'Rudi RTF', email: 'rudi@example.com', job_title: 'Trade Ops Head', department: 'Trade Operations', org_level: 'D-2' },
  { id: 43, display_name: 'Sari Signer', email: 'sari@example.com', job_title: 'Trade Finance Head', department: 'Trade Operations', mobile_phone: '0812-1111-2222', business_phones: ['021-2997-2400'], org_level: 'D-2' },
  { id: 44, display_name: 'Nina Noprofile', email: 'nina@example.com', job_title: null, department: null },
  { id: 45, display_name: 'Tono Team', email: 'tono@example.com', job_title: 'Trade Ops Officer', department: 'Trade Operations', org_level: 'D-4' },
]

export const ELIGIBLE: BcpEligible = {
  bia_id: 11, bia_ref_no: 'BIA-2026-0001', finalised_at: '2026-11-20T02:00:00Z', directorate: 'Operations, Technology, Analytics & AI',
  sub_directorate: 'Central Operations', org_group: 'Trade Operations', functions: 2, critical: 1,
}

type Call = { method: string, path: string, body: unknown }

/** BCP > Manage with the given drafts, Groups waiting to start and one plan to open. */
/** A final BCP (version 1.0) its coordinator may renew. */
export function finalBcpPlan(extra: Partial<BcpPlan> = {}): BcpPlan {
  return bcpPlan({
    status: 'final', can_submit: false, permissions: { can_edit: false, can_view: true }, finalised_at: '2026-11-30T03:00:00Z',
    can_renew: true, renewal_refusal: null, renewal: null, renewal_of: null, can_discard: false,
    ...extra,
  })
}

/** The renewal draft of finalBcpPlan(): BCP-2026-0002, version 2.0. */
export function renewalBcpPlan(extra: Partial<BcpPlan> = {}): BcpPlan {
  return bcpPlan({
    id: 8, ref_no: 'BCP-2026-0002', doc_version: 2,
    renewal_of: { id: 7, ref_no: 'BCP-2026-0001', doc_version: 1, status: 'final' }, can_discard: true, can_renew: false,
    ...extra,
  })
}

export async function mockBcp(page: Page, options: { drafts?: BcpPlanSummary[], eligible?: BcpEligible[], plan?: BcpPlan, renewal?: BcpPlan, permissions?: string[], conflictOnSubmit?: boolean, conflictOnSync?: boolean } = {}) {
  await signIn(page, { permissions: options.permissions ?? BCP_USER_PERMISSIONS })
  const calls: Call[] = []
  let plan = options.plan ?? bcpPlan()
  let conflict = options.conflictOnSubmit ?? false
  let syncConflict = options.conflictOnSync ?? false
  await page.route('**/api/bcp/**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    let body: unknown
    try {
      body = request.postDataJSON()
    } catch {
      body = null
    }
    calls.push({ method: request.method(), path, body })
    if (path.endsWith('/api/bcp/eligible')) return route.fulfill({ json: { items: options.eligible ?? [] } })
    if (path.endsWith('/api/bcp/plans') && request.method() === 'GET') {
      const drafts = options.drafts ?? []
      return route.fulfill({ json: { items: drafts, total: drafts.length, page: 1, per_page: 20 } })
    }
    if (path.endsWith('/api/bcp/plans') && request.method() === 'POST') return route.fulfill({ status: 201, json: plan })
    if (path.endsWith('/renew') && request.method() === 'POST') {
      plan = options.renewal ?? renewalBcpPlan()
      return route.fulfill({ status: 201, json: plan })
    }
    if (path.endsWith('/discard') && request.method() === 'POST') {
      plan = { ...plan, status: 'cancelled', revision: plan.revision + 1, can_discard: false, permissions: { can_edit: false, can_view: true } }
      return route.fulfill({ json: plan })
    }
    if (path.endsWith('/attachment') && request.method() === 'POST') {
      plan = {
        ...plan,
        attachment: { filename: 'Lampiran BCP.docx', content_type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', size: 20480, uploaded_by: 'Test User', uploaded_at: '2026-11-28T04:00:00Z' },
        events: [{ id: 9, action: 'attachment_added', actor: 'Test User', detail: { filename: 'Lampiran BCP.docx' }, at: '2026-11-28T04:00:00Z' }, ...plan.events],
      }
      return route.fulfill({ json: plan })
    }
    if (path.endsWith('/attachment') && request.method() === 'DELETE') {
      plan = { ...plan, attachment: null }
      return route.fulfill({ json: plan })
    }
    if (path.endsWith('/fill-template')) {
      plan = { ...plan, revision: plan.revision + 1, needs_fill: false, events: [{ id: 13, action: 'template_filled', actor: 'Test User', detail: {}, at: '2026-11-29T04:00:00Z' }, ...plan.events] }
      return route.fulfill({ json: plan })
    }
    if (path.includes('/images/') && request.method() === 'GET') {
      return route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082', 'hex') })
    }
    if (path.includes('/images/') && request.method() === 'POST') {
      const purpose = path.split('/').pop() as keyof BcpPlan['images']
      plan = { ...plan, images: { ...plan.images, [purpose]: { filename: 'peta.png', size: 70, uploaded_at: '2026-11-29T04:00:00Z' } } }
      return route.fulfill({ json: plan })
    }
    if (path.endsWith('/sync-preview')) return route.fulfill({ json: SYNC_PREVIEW })
    if (path.endsWith('/sync') && syncConflict) {
      // Another final BIA came in after the preview opened.
      syncConflict = false
      return route.fulfill({ status: 409, json: { error: 'conflict', message: 'A newer BIA was finalised. Review the changes again.' } })
    }
    if (path.endsWith('/sync')) {
      plan = {
        ...plan,
        sync: null,
        revision: plan.revision + 1,
        bia: { ...plan.bia, id: 31, ref_no: 'BIA-2026-0031' },
        events: [{ id: 11, action: 'synced', actor: 'Test User', detail: { from_bia: 'BIA-2026-0001', to_bia: 'BIA-2026-0031', reasons: ['newer_bia'] } as unknown as Record<string, string>, at: '2026-11-29T02:00:00Z' }, ...plan.events],
      }
      return route.fulfill({ json: plan })
    }
    if (path.endsWith('/move-version-preview')) return route.fulfill({ json: MOVE_PREVIEW })
    if (path.endsWith('/move-version')) {
      plan = {
        ...plan,
        revision: plan.revision + 1,
        config: { version_id: 2, code: 'V2', latest_code: 'V2', latest_id: 2, can_move: false },
        events: [{ id: 12, action: 'moved_version', actor: 'Test User', detail: { from: 'V1', to: 'V2' }, at: '2026-11-29T03:00:00Z' }, ...plan.events],
      }
      return route.fulfill({ json: plan })
    }
    if (path.includes('/functions/') && request.method() === 'DELETE') {
      const id = Number(path.split('/').pop())
      plan = { ...plan, revision: plan.revision + 1, functions: plan.functions.filter((fn) => fn.id !== id) }
      return route.fulfill({ json: plan })
    }
    if (path.endsWith('/submit') && conflict) {
      // The alternate saved meanwhile: the next read returns the newer revision.
      conflict = false
      plan = { ...plan, revision: plan.revision + 1 }
      return route.fulfill({ status: 409, json: { error: 'conflict', message: 'This BCP changed. Reload it before continuing.' } })
    }
    if (path.endsWith('/submit')) {
      plan = {
        ...plan,
        status: 'in_approval',
        revision: plan.revision + 1,
        can_submit: false,
        permissions: { can_edit: false, can_view: true },
        pending_step: 'rtf_lead',
        submitted_at: '2026-11-28T05:00:00Z',
        signoffs: plan.steps.map((step) => ({
          code: step.code, title: step.title, signer_mode: step.signer_mode, user_id: step.user?.id ?? null,
          name: step.user?.display_name ?? step.name, position: step.user?.job_title ?? step.position, required: step.required,
          status: 'pending', pending_since: step.code === 'rtf_lead' ? '2026-11-28T05:00:00Z' : null, decided_at: null,
        })),
        events: [{ id: 10, action: 'submitted', actor: 'Test User', detail: {}, at: '2026-11-28T05:00:00Z' }, ...plan.events],
      }
      return route.fulfill({ json: plan })
    }
    if (request.method() === 'PUT') {
      plan = { ...plan, revision: plan.revision + 1 }
      return route.fulfill({ json: plan })
    }
    if (/\/api\/bcp\/plans\/\d+$/.test(path)) return route.fulfill({ json: plan })
    return route.fulfill({ status: 404, json: { error: 'not_found' } })
  })
  const users = await mockUserSearch(page, BCP_USERS)
  // `searches`: the query of every user search, to check what a picker asks for.
  return { calls, searches: users.log.searches }
}

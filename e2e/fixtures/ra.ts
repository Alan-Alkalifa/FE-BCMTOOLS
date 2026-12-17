import { expect, type Page } from '@playwright/test'
import { signIn } from './scca'
// Recorded from the backend with the Griya CIMB Niaga 2 sample of the 2025 workbook, edited so that
// one hazard (H28) has a high residual risk without an action plan and one (H09) is still incomplete.
// The location (Griya CIMB Niaga 2) carries the workbook's contacts, occupants, recovery team and call tree.
import ASSESSMENT from './ra/assessment.json' with { type: 'json' }
import FORMULA from './ra/formula.json' with { type: 'json' }
import LOCATION from './ra/location.json' with { type: 'json' }
// RA Branch, recorded the same way: KCP Bogor Pajajaran with 26 of 33 hazards rated on the branch
// formula (one residual risk per hazard). The mock serves it as branch 11, assessment 12.
import BRANCH_RAW from './ra/branch-assessment.json' with { type: 'json' }
import BRANCH_FORMULA from './ra/branch-formula.json' with { type: 'json' }
import BRANCH_LOCATION_RAW from './ra/branch-location.json' with { type: 'json' }
import { mockRaLookups } from './lookups'
import { mockUserSearch } from './users'

export const BRANCH_ID = 11
export const BRANCH_ASSESSMENT_ID = 12

const BRANCH_ASSESSMENT = {
  ...BRANCH_RAW,
  id: BRANCH_ASSESSMENT_ID,
  location: { ...BRANCH_RAW.location, id: BRANCH_ID },
}
const BRANCH_SUMMARY = {
  ...BRANCH_LOCATION_RAW.assessments[0]!,
  id: BRANCH_ASSESSMENT_ID,
  location: { ...BRANCH_LOCATION_RAW.assessments[0]!.location, id: BRANCH_ID },
}
const BRANCH_LOCATION = { ...BRANCH_LOCATION_RAW, id: BRANCH_ID, latest_assessment: BRANCH_SUMMARY, assessments: [BRANCH_SUMMARY] }

/** Pinned branches for the nearby-branches overlay: two within 5 km of Griya CIMB Niaga 2, one far away. */
export const PINNED_BRANCHES = [
  { name: 'KCP Bintaro Sektor 9', latitude: -6.2853, longitude: 106.7272, province: 'Banten' },
  { name: 'KCP Pondok Indah', latitude: -6.2655, longitude: 106.7834, province: 'DKI Jakarta' },
  { name: 'KC Bandung Asia Afrika', latitude: -6.9215, longitude: 107.6106, province: 'Jawa Barat' },
].map((branch, index) => ({
  ...BRANCH_LOCATION,
  ...branch,
  id: 31 + index,
  address: null,
  assessment_count: 0,
  latest_assessment: null,
  assessments: [],
}))

export { ASSESSMENT, BRANCH_ASSESSMENT, BRANCH_FORMULA, BRANCH_LOCATION, FORMULA, LOCATION }

/** The texts RA configuration adds to a version (the backend's defaults). */
/** The default "How RA works" text of the Details tab's side card, one step per line. */
export const HOW_RA_WORKS = (branch: boolean) => [
  `Details: pick the reason first, then the ${branch ? 'branch' : 'head office'}, the assessment date and the ${branch ? 'NRSOH' : 'LICOM'}.`,
  `Building location: check the pin and the emergency contacts near the ${branch ? 'branch' : 'head office'}.`,
  `Occupants: add the divisions that work in the ${branch ? 'branch' : 'head office'} and how each continues work.`,
  'Recovery: the recovery team and the call tree.',
  'Hazards: rate every hazard. Those with a historical of occurrence must be rated.',
  'Result and sign-off: check the risk summary, pick the signers and submit.',
  'The assessor reviews the RA every year.',
].join('\n')
export const HAZARD_INTRO = 'Identify all threats relevant to the location. Threats that are not relevant to the workplace do not need to be filled in and may be marked as Not Applicable (NA). Threats classified as "Historical of Occurrence" must be assessed.'
export const STATEMENT_EN = 'I declare that the Risk Assessment carried out on the business functions is ACCURATE and CORRECT.'
export const CIM_NOTE_EN = 'All threats with a Residual Risk above "Medium" must be followed up through Control Issue Management (CIM) by the unit concerned.'
/** Statements and notes > Existing mitigation note, the default. */
export const MITIGATION_NOTE = 'Every gross risk with a probability or impact of 1 doesn\'t need existing mitigation measures.'
type Mode = 'chosen' | 'default' | 'fixed' | 'lic' | 'licom'
function steps(rows: [string, string, string, Mode][]) {
  return rows.map(([code, label, title, mode], index) => ({
    code, role: code, label, title, mandatory: true, signer_mode: mode, signer_roles: [] as string[], report_box: index + 1 as number | null,
  }))
}
/** The workbooks' sign-off steps (the backend's texts.default_steps). */
export const SIGNOFF_STEPS = {
  head_office: steps([
    ['prepared_by', 'Prepared by Location Incident Coordinator (LIC)', 'LIC', 'lic'],
    ['acknowledged_by_unit', 'Acknowledged by Unit Critical Business Function', 'Unit Critical Business Function', 'chosen'],
    ['reviewed_by', 'Reviewed by Alternate Location Incident Commander (LICOM)', 'LICOM', 'licom'],
    ['acknowledged_by_bcm', 'Acknowledged by Business Continuity Management Head', 'BCM Head', 'chosen'],
  ]),
  branch: steps([
    ['prepared_by', 'Prepared by BOSM', 'BOSM', 'lic'],
    ['approved_by', 'Approved by Branch Manager (BM)', 'Branch Manager', 'chosen'],
    ['reviewed_by', 'Reviewed by NRSOH', 'NRSOH', 'licom'],
  ]),
}

/** The building approver: signs only an RA whose building is new and waiting for approval. */
export const BUILDING_APPROVER_STEP = {
  code: 'building_approval',
  role: 'building_approval',
  label: 'Building approved by Building Approver',
  title: 'Building Approver',
  mandatory: true,
  signer_mode: 'default' as Mode,
  signer_roles: [] as string[],
  report_box: null as number | null,
  condition: 'building_pending',
}

export function withTexts<T extends { kind: string }>(formula: T) {
  return {
    ...formula,
    renewal_months: 12,
    status: 'active',
    hazard_intro: HAZARD_INTRO,
    signoff_statement_en: STATEMENT_EN,
    risk_summary_note_en: CIM_NOTE_EN,
    mitigation_note_en: MITIGATION_NOTE,
    how_ra_works_en: HOW_RA_WORKS(formula.kind === 'branch'),
    building_pending_note_en: `This ${formula.kind === 'branch' ? 'branch' : 'building'} is waiting for approval, so this assessment must be signed by the Building approver first, before the other signers. Their signature also approves the ${formula.kind === 'branch' ? 'branch' : 'building'}, which then becomes active.`,
    type_description: formula.kind === 'branch' ? 'The branch that is assessed each RA cycle.' : 'The building or work location that is assessed each RA cycle.',
    signoff_steps: SIGNOFF_STEPS[formula.kind as keyof typeof SIGNOFF_STEPS],
  }
}

export const BUILDING_TYPES = [
  { kind: 'head_office', label: 'Head office building', description: 'The building or work location that is assessed each RA cycle.' },
  { kind: 'branch', label: 'Branch', description: 'The branch that is assessed each RA cycle.' },
]

/** Divisions of the active version. Human Resources was saved before divisions had a directorate. */
export const DIVISIONS = [
  { id: 101, name: 'Cash & Payment Operations', directorate: 'Operations' as string | null, mtd: '0-4 hours', critical_rating: 'Critical', is_active: true },
  { id: 102, name: 'Human Resources', directorate: null as string | null, mtd: '24-48 hours', critical_rating: 'Necessary', is_active: true },
]
/** The user directory's directorates (what a division picks from). */
export const DIRECTORATES = ['Human Capital', 'Operations', 'Retail Banking']

export const LOCATIONS = [
  {
    id: 1,
    code: 'HO-0001',
    kind: 'head_office',
    name: 'Griya CIMB Niaga 2',
    region: null,
    province: 'Banten' as string | null,
    latitude: -6.271633,
    longitude: 106.719358,
    address: 'Jl. Wahid Hasyim Blok B4 No.3 Bintaro Jaya Sektor 7 Tangerang 15224',
    is_active: true,
    assessment_count: 1,
    latest_assessment: null,
    updated_at: '2026-03-01T00:00:00Z',
  },
  {
    id: 2,
    code: 'HO-0002',
    kind: 'head_office',
    name: 'Graha CIMB Niaga',
    region: null,
    province: 'DKI Jakarta' as string | null,
    latitude: null,
    longitude: null,
    address: 'Jl. Jend. Sudirman Kav. 58, Jakarta',
    is_active: true,
    assessment_count: 0,
    latest_assessment: null,
    updated_at: '2026-03-01T00:00:00Z',
  },
]

/** A newly added location (id 3) with no profile yet. */
export const EMPTY_LOCATION = {
  ...LOCATIONS[1],
  id: 3,
  can_delete: true,
  assessments: [],
  contacts: [],
  occupants: [],
  occupant_summary: { units: 0, employees: 0, with_bcp: 0, with_alternate_site: 0 },
  recovery_team: [],
  call_tree: [],
  onsite_capacity: 0,
  evacuee_allowance: 0,
  created_by: 'Test User',
  updated_by: 'Test User',
}

export const SUMMARY = {
  id: 1,
  ref_no: 'RA-2025-0001',
  period_year: 2025,
  assessment_date: '2025-03-10',
  due_date: '2026-03-10',
  reason: 'new_building',
  location: { id: 1, code: 'HO-0001', kind: 'head_office', name: 'Griya CIMB Niaga 2', region: null },
  rated_count: 32,
  hazard_count: 33,
  highest_gross_level: 'High',
  highest_residual_level: 'High',
  is_complete: false,
  status: 'draft',
  current_signoff_role: null,
  is_returned: false,
  created_by: 'Test User',
  updated_at: '2026-03-01T00:00:00Z',
}

/** BCM Tools users offered as signers. */
export const USERS = [
  { id: 1, display_name: 'Legiran', email: 'legiran@example.com', job_title: 'LIC', department: 'SPAPM', mobile_phone: '081312262739' },
  { id: 2, display_name: 'Rina Kartika', email: 'rina@example.com', job_title: 'Head of Retail Operations', department: 'Retail', mobile_phone: null },
  { id: 3, display_name: 'Budi Hartono', email: 'budi@example.com', job_title: 'Alternate LICOM', department: 'GA', mobile_phone: '0812-3333-4444' },
  { id: 4, display_name: 'Dewi Lestari', email: 'dewi@example.com', job_title: 'Head of BCM', department: 'BCM', mobile_phone: '0811-5555-6666' },
]
/** The location incident team of the mocked RAs: Legiran (LIC) and Budi Hartono (LICOM). */
const LIC_ID = 1
const LICOM_ID = 3
const TEAM_ROLES: Record<string, 'lic' | 'licom'> = { prepared_by: 'lic', reviewed_by: 'licom' }
const HO_ROLES = ['prepared_by', 'acknowledged_by_unit', 'reviewed_by', 'acknowledged_by_bcm']
const BRANCH_ROLES = ['prepared_by', 'approved_by', 'reviewed_by']

function userRef(id: number | null | undefined) {
  const user = USERS.find((item) => item.id === id)
  return user ? { id: user.id, name: user.display_name, email: user.email, job_title: user.job_title } : null
}

type MockSignoff = {
  role: string
  signer: ReturnType<typeof userRef>
  name: string | null
  designation: string | null
  signed_on: string | null
  approved_at: string | null
  approved_by: string | null
  comment: string | null
  evidence?: { id: number, filename: string, size: number, url: string } | null
}
type MockEvent = {
  action: string
  role: string | null
  user: string | null
  comment: string | null
  at: string
  on_behalf?: boolean
  for_user?: string | null
  to_user?: string | null
  attachment?: MockSignoff['evidence']
}
type MockAssessment = {
  kind: string
  lic_user: ReturnType<typeof userRef>
  lic_name: string | null
  licom_user: ReturnType<typeof userRef>
  licom_name: string | null
  status: string
  is_complete: boolean
  current_signoff_role: string | null
  awaiting_signer: ReturnType<typeof userRef>
  /** The waiting step when it is the LIC or LICOM step, and its number in the sign-off list. */
  awaiting_step_team: { kind: 'lic' | 'licom', number: number } | null
  can_edit: boolean
  can_submit: boolean
  can_approve: boolean
  can_return: boolean
  can_act_for_signer?: boolean
  signoffs: MockSignoff[]
  returned_comment: string | null
  returned_by: string | null
  returned_at: string | null
  approved_at: string | null
  location_approved?: boolean
  location_problem?: string | null
  building_pending?: boolean
  signoff_step_codes?: string[]
  signoff_history: MockEvent[]
}

const NOW = '2026-10-20T03:00:00Z'
export const BLANK_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

/** Every role signed by users 1–4 in turn; a complete assessment ready to submit. */
function readyToSubmit(assessment: MockAssessment) {
  const roles = assessment.kind === 'branch' ? BRANCH_ROLES : HO_ROLES
  assessment.is_complete = true
  assessment.signoffs = roles.map((role, index) => signoffRow(role, index + 1))
}

/** The team picked on the assessment, and the two signers who follow it (as the backend does). */
function setTeam(assessment: MockAssessment, member: 'lic' | 'licom', userId: number) {
  const user = userRef(userId)
  assessment[`${member}_user`] = user
  assessment[`${member}_name`] = user?.name ?? null
  for (const [role, follows] of Object.entries(TEAM_ROLES)) {
    if (follows !== member) continue
    const index = assessment.signoffs.findIndex((row) => row.role === role)
    if (index >= 0) assessment.signoffs[index] = signoffRow(role, userId)
    else assessment.signoffs.push(signoffRow(role, userId))
  }
}

function signoffRow(role: string, signerId: number | null): MockSignoff {
  const signer = userRef(signerId)
  return {
    role,
    signer,
    name: signer?.name ?? null,
    designation: signer?.job_title ?? null,
    signed_on: null,
    approved_at: null,
    approved_by: null,
    comment: null,
  }
}

function setStatus(assessment: MockAssessment, status: string, role: string | null = null) {
  assessment.status = status
  assessment.current_signoff_role = role
  assessment.awaiting_signer = role ? assessment.signoffs.find((row) => row.role === role)?.signer ?? null : null
  const team = role ? TEAM_ROLES[role] : undefined
  assessment.awaiting_step_team = role && team ? { kind: team, number: (assessment.kind === 'branch' ? BRANCH_ROLES : HO_ROLES).indexOf(role) + 1 } : null
  assessment.can_edit = assessment.can_submit = status === 'draft'
  assessment.can_approve = status === 'in_signoff'
  assessment.can_return = status !== 'draft'
}

const column = (key: string, label: string, type = 'text') => ({ key, label, type })
// Every source has Year then Month (the API's `year` and `month` column types).
const YEAR_MONTH = [column('year', 'Year', 'year'), column('month', 'Month', 'month')]
const source = (key: string, name: string, columns: ReturnType<typeof column>[], rows: Record<string, unknown>[], total: number, extra: Record<string, unknown> = {}) => ({
  key, name, read_at: '2026-11-23T03:00:00Z', error: null, total, columns, rows, ...extra,
})

/** The sections of the Historical card the API sends for a hazard (`/past-disasters/records`):
 *  floods (H01), earthquakes (H03, nothing recorded), fire (H09), weather (H06), outbreaks (H11),
 *  air (H10) and the incident hazards H16 (read) and H17 (not read yet). */
function pastSources(code: string, options: { noDibi?: boolean, sites?: Record<string, unknown> }) {
  const found: ReturnType<typeof source>[] = []
  if (['H01', 'H03'].includes(code)) {
    const dibi = [column('event_type', 'Type of event'), column('hazard_type', 'Type of hazard'), column('hazard', 'Name of hazard'), column('area', 'Area'), ...YEAR_MONTH, column('times', 'Times', 'number')]
    const area = 'Kota Adm. Jakarta Selatan, DKI Jakarta'
    found.push(options.noDibi
      ? source('dibi', 'BNPB DIBI', dibi, [], 0, { error: 'No DIBI regency matches this building\'s city (Atlantis).' })
      : code === 'H01'
        ? source('dibi', 'BNPB DIBI', dibi, [
            { event_type: 'Disaster', hazard_type: 'Banjir', hazard: 'Banjir', area, year: 2026, month: 2, times: 9 },
            { event_type: 'Disaster', hazard_type: 'Banjir', hazard: 'Banjir bandang', area, year: 2024, month: 11, times: 3 },
          ], 12)
        : source('dibi', 'BNPB DIBI', dibi, [], 0))
  }
  const sites = options.sites as { enabled?: boolean, read_at?: string | null, error?: string | null, hazards?: Record<string, { items: Record<string, unknown>[] }> } | undefined
  if (sites && sites.enabled !== false && ['H01', 'H03', 'H17'].includes(code)) {
    const items = sites.hazards?.[code]?.items ?? []
    found.push(source('sites', 'BCM Sites',
      [...YEAR_MONTH, column('ref_no', 'Reference', 'link'), column('started_at', 'Started', 'datetime'), column('status', 'Status'), column('radius_km', 'Radius', 'number'), column('distance_km', 'Distance', 'number'), column('description', 'Description')],
      // Year and Month of the start; newest year, month and start first, as the API sends them.
      items.map((item) => ({ ...item, year: Number(String(item.started_at).slice(0, 4)), month: Number(String(item.started_at).slice(5, 7)), ref_no_url: item.url ?? null, status: item.status === 'closed' ? 'Closed' : 'Open' }))
        .sort((a, b) => String(b.started_at).localeCompare(String(a.started_at))), items.length,
      { read_at: sites.read_at === undefined ? '2026-12-04T02:30:00Z' : sites.read_at, error: sites.error ?? null }))
  }
  if (code === 'H01') {
    found.push(source('gdacs', 'GDACS', [...YEAR_MONTH, column('alerts', 'Alerts', 'number'), column('highest', 'Highest alert level'), column('nearest_km', 'Nearest distance', 'number')], [
      { year: 2026, month: 2, alerts: 2, highest: 'Orange', nearest_km: 42.3 },
    ], 2))
    found.push(source('gdelt', 'GDELT', [...YEAR_MONTH, column('articles', 'Articles', 'number'), column('headline', 'Latest headline', 'link')], [
      { year: 2026, month: 11, articles: 46, headline: 'Banjir rendam Kemang', headline_url: 'https://news.example.id/banjir-kemang' },
      { year: 2025, month: 12, articles: 3, headline: '', headline_url: null },
    ], 49))
  }
  if (code === 'H09') {
    found.push(source('firms', 'NASA FIRMS', [...YEAR_MONTH, column('days', 'Days with hotspots', 'number'), column('hotspots', 'Hotspots', 'number')], [
      { year: 2026, month: 9, days: 2, hotspots: 6 }, { year: 2026, month: 8, days: 1, hotspots: 1 },
    ], 7))
  }
  if (code === 'H06') {
    found.push(source('weather', 'BMKG weather warnings', [...YEAR_MONTH, column('warnings', 'Warnings', 'number'), column('types', 'Warning types')], [
      { year: 2026, month: 11, warnings: 3, types: 'Hujan Lebat dan Petir' },
    ], 3))
  }
  if (code === 'H11') {
    found.push(source('who', 'WHO outbreak news', [...YEAR_MONTH, column('items', 'News items', 'number')], [{ year: 2024, month: 1, items: 3 }], 3, { read_at: '2026-11-17T03:00:00Z' }))
  }
  if (code === 'H10') {
    found.push(source('openaq', 'OpenAQ', [...YEAR_MONTH, column('days_above', 'Days above the threshold', 'number'), column('highest', 'Highest daily PM2.5', 'number')], [
      { year: 2026, month: 11, days_above: 12, highest: 140.3 },
    ], 12, { read_at: '2026-11-17T03:00:00Z' }))
  }
  if (code === 'H16') {
    found.push(source('mediacloud', 'Media Cloud', [...YEAR_MONTH, column('stories', 'Stories', 'number'), column('headline', 'Latest headline', 'link')], [
      { year: 2026, month: 10, stories: 23, headline: 'Perampokan toko emas di Jakarta Selatan', headline_url: 'https://news.example.id/perampokan-kemang' },
    ], 23))
  }
  if (code === 'H17') {
    found.push(source('mediacloud', 'Media Cloud', [...YEAR_MONTH, column('stories', 'Stories', 'number'), column('headline', 'Latest headline', 'link')], [], 0, { read_at: null, error: 'Media Cloud refused the key (HTTP 401).' }))
  }
  return found
}

export interface RaMockLog {
  /** `mockRa`'s `renewals` option, for the Monitoring mock. */
  renewals?: { window: Record<string, unknown>, problem: string | null }
  ratings: unknown[][]
  /** Bodies of POST /api/ra/assessments and /api/ra/locations. */
  created: Record<string, unknown>[]
  /** Sign-off calls: [action, body]; action is "signers", "submit", "approve" or "return". */
  signoff: [string, unknown][]
  /** Bodies of PUT /api/ra/locations/{id}/contacts, /occupants, /recovery-team and /call-tree. */
  lists: Record<string, Record<string, unknown[]>[]>
  deletedLocations: number[]
  /** Query strings of GET /api/ra/locations/{id}/past-disasters/records/export. */
  exports: string[]
  /** Paths and queries of GET /api/ra/monitoring/* and /api/ra/approvals/*. */
  workflow: string[]
  /** Bodies of POST /api/ra/monitoring/renewals/generate. */
  generated: unknown[]
  /** Query strings of GET /api/ra/locations (the register and the pickers). */
  locationQueries: string[]
  /** Approval calls on a building: [action, body]; approve, reject, withdraw or resubmit. */
  approvals: [string, unknown][]
  /** Bodies of POST /api/ra/assessments/{id}/comments. */
  comments?: unknown[]
  /** Query strings of GET /api/ra/assessments (Manage, Monitoring). */
  assessmentQueries: string[]
}

/** A review comment as the API returns it (`comments` on the RA). */
export function raComment(id: number, tab: string, body: string, author = 'Rina Kartika', authorRole: string | null = 'acknowledged_by_unit') {
  return { id, tab, body, author, author_role: authorRole, created_at: NOW }
}

/** The address fields Building Data Entry requires. */
export const ADDRESS = { address: 'Jl. Jend. Sudirman Kav. 25', province: 'DKI Jakarta', city: 'Jakarta Selatan', district: 'Setiabudi', zip_code: '12920' }

/** Fills in the address of Building Data Entry. */
export async function fillAddress(page: Page) {
  await page.getByRole('textbox', { name: /^Address/ }).fill(ADDRESS.address)
  await page.getByRole('textbox', { name: /^Province/ }).fill(ADDRESS.province)
  await page.getByRole('textbox', { name: /^City/ }).fill(ADDRESS.city)
  await page.getByRole('textbox', { name: /^District/ }).fill(ADDRESS.district)
  await page.getByRole('textbox', { name: /^Zip code/ }).fill(ADDRESS.zip_code)
  // The messages clear as the fields are filled in (before the submit button moves up).
  await expect(page.getByText(/^Enter the (address|province|city|district|zip code)\.$/)).toHaveCount(0)
}

/** A building added by Rina that waits for approval; the signed-in user may approve it. */
export const PENDING_APPROVAL = {
  status: 'pending', action: 'register', requested_by: 'Rina', requested_at: '2026-10-26T02:00:00Z',
  decided_by: null, decided_at: null, note: null,
}
const APPROVED = { status: 'approved', action: null, requested_by: null, requested_at: null, decided_by: null, decided_at: null, note: null }
const NO_APPROVAL_ACTIONS = { approve: false, reject: false, withdraw: false, resubmit: false }

/**
 * Mocks /api/ra/* for RA and RA Branch (`?kind=branch`, branch 11, assessment 12). Saving ratings
 * echoes the assessment back; the log records what was sent.
 */
/** Two regions of the DataRegion sheet, as GET /api/ra/regions returns them. */
export const REGION_DIRECTORY = [
  {
    region: 'Network - Jabar & Jateng Region',
    directorate: 'Network & Digital Banking',
    level: 'D-1',
    head: 'Region Head Jabar',
    office: 'KC - Bandung - Asia Afrika - BAA',
    city: 'BANDUNG',
    areas: [
      { area: 'Network - Jabar & Jateng Region - Jabar Area I', level: 'D-2', head: 'Area Head Jabar I', office: 'KC - Bandung - Asia Afrika - BAA', city: 'BANDUNG' },
      { area: 'Network - Jabar & Jateng Region - Jabar Area II', level: 'D-2', head: 'Area Head Jabar II', office: 'KC - Bandung - Dago - DGO', city: 'BANDUNG' },
    ],
  },
  {
    region: 'Network - Jakarta Region',
    directorate: 'Network & Digital Banking',
    level: 'D-1',
    head: 'Region Head Jakarta',
    office: 'KC - Tangerang - Alam Sutera Icon - CAS',
    city: 'TANGERANG SELATAN',
    areas: [
      { area: 'Jakarta Region Area I', level: 'D-2', head: 'Area Head Jakarta I', office: 'KC - Jakarta - Graha CIMB Niaga - NAA', city: 'JAKARTA SELATAN' },
      { area: null, level: 'D-2', head: 'Group Head Jakarta', office: 'KC - Jakarta - Graha CIMB Niaga - NAA', city: 'JAKARTA SELATAN' },
    ],
  },
]

const RA_REASON_NAMES = { new_building: 'New building', annual_review: 'Annual review', structural_change: 'Structural change' }

/** GET /api/ra/windows/current: every reason open all year (the default), changed per reason
 *  by `overrides`. */
export function raWindowsCurrent(overrides: Partial<Record<keyof typeof RA_REASON_NAMES, Record<string, unknown>>> = {}, kind = 'head_office') {
  return {
    today: '2026-12-03',
    kind,
    reasons: (Object.keys(RA_REASON_NAMES) as (keyof typeof RA_REASON_NAMES)[]).map((code) => ({
      code, label: RA_REASON_NAMES[code], availability: 'all_year', open: true, window: null, next_window: null, ...overrides[code],
    })),
  }
}

/** The reasons, availability and windows of an RA configuration version, as the API sends them. */
export const RA_VERSION_WINDOWS = {
  reasons: Object.entries(RA_REASON_NAMES).map(([code, label]) => ({ code, label })),
  availability: { new_building: 'all_year', annual_review: 'all_year', structural_change: 'all_year' } as Record<string, string>,
  windows: [] as Record<string, unknown>[],
}

export async function mockRa(
  page: Page,
  options: {
    /** The assessment windows today (default: every reason open all year). */
    windows?: ReturnType<typeof raWindowsCurrent>
    /** Fields put on the RA records, e.g. its window state. */
    record?: Record<string, unknown>
    /** Renewals while Annual review is Windows only: the window bar, and why the building that
     *  can otherwise be generated can't (null: it can). */
    renewals?: { window: Record<string, unknown>, problem: string | null }
    /** The assessments already have a sign-off history (submitted, returned, approved). */
    history?: boolean
    locationInUse?: boolean
    ready?: boolean
    status?: 'in_signoff' | 'approved'
    pendingLocation?: boolean
    /** Signed in as BCM, not the waiting step's signer: change the signer or approve on behalf. */
    actForSigner?: boolean
    /** The step waiting in `status: 'in_signoff'` (default: Prepared by, the LIC step). */
    waiting?: string
    /** Signed in with only these permissions (default: an Administrator). */
    permissions?: string[]
    /** The region directory has regions (the DataRegion sheet, LDAP in production). */
    regions?: boolean
    /** The RA version's sign-off steps, as RA configuration sets them (default: the workbook's). */
    steps?: (typeof SIGNOFF_STEPS)['head_office']
    /** Outside BCM: the access scope opens only these location ids for an Annual review. */
    scopeIds?: number[]
    /** Why a building can't be picked, by reason then building id (the API's `problems`). */
    scopeProblems?: Partial<Record<'annual_review' | 'structural_change', Record<string, string>>>
    /** The active formula's renewal period, in months. */
    renewalMonths?: number
    /** Leave one historical rating blank so BNPB's suggestion can be tested. */
    emptyHistorical?: string
    /** The past-disasters answer's `sites` part (the Sites app's disasters and incidents). */
    sites?: Record<string, unknown>
    /** DIBI says nothing for the building (no regency). */
    noDibi?: boolean
    /** The draft is on 2025-r4 while 2025-r5 is active: it can move (as SCCA's). */
    oldVersion?: boolean
    /** With `pendingLocation`: the version has no building approver step, so the RA waits for
     *  the building's approval (default: it has one, and the RA can be submitted). */
    noPendingStep?: boolean
    /** The review comments already on the RA (raComment). */
    comments?: ReturnType<typeof raComment>[]
    /** The tabs the signed-in user may comment on now (the API's permissions.comment_tabs). */
    commentTabs?: string[]
    /** The signed-in user is the RA's assessor or LICOM (they only read the comments). */
    myRole?: 'assessor' | 'licom'
    /** Fields put on Manage's row (e.g. a rejected draft's revision state and next step). */
    manageRow?: Record<string, unknown>
  } = {},
) {
  const log: RaMockLog = { ratings: [], created: [], signoff: [], lists: {}, deletedLocations: [], exports: [], workflow: [], generated: [], locationQueries: [], approvals: [], assessmentQueries: [] }
  // The signed-in user's profile: their mobile number fills the LIC's on New assessment.
  await page.route('**/api/me/profile', (route) => route.fulfill({ json: { id: 1, display_name: 'Test User', email: 'test@example.com', mobile_phone: '081312262739' } }))
  const current = structuredClone(ASSESSMENT) as typeof ASSESSMENT & MockAssessment
  const branchCurrent = structuredClone(BRANCH_ASSESSMENT) as typeof BRANCH_ASSESSMENT & MockAssessment
  for (const assessment of [current, branchCurrent]) {
    setTeam(assessment, 'lic', LIC_ID)
    setTeam(assessment, 'licom', LICOM_ID)
  }
  if (options.ready || options.status) readyToSubmit(current)
  if (options.oldVersion) Object.assign(current, { latest_version: '2025-r5', can_move_version: true })
  if (options.emptyHistorical) {
    Object.assign(current, {
      ratings: current.ratings.map((row) => row.code === options.emptyHistorical ? { ...row, historical: null } : row),
    })
  }
  if (options.status === 'in_signoff') setStatus(current, 'in_signoff', options.waiting ?? 'prepared_by')
  if (options.status === 'approved') {
    setStatus(current, 'approved')
    Object.assign(current, { approved_at: NOW })
  }
  if (options.history) {
    for (const assessment of [current, branchCurrent]) {
      assessment.signoff_history.push(
        { action: 'submitted', role: null, user: 'Test User', comment: null, at: NOW },
        { action: 'returned', role: 'reviewed_by', user: 'Rina', comment: 'Floor wardens are out of date.', at: NOW },
      )
    }
  }
  const actForSigner = (assessment: MockAssessment) => {
    if (!options.actForSigner) return
    assessment.can_act_for_signer = assessment.status === 'in_signoff'
    assessment.can_approve = false
  }
  actForSigner(current)
  Object.assign(current, {
    comments: structuredClone(options.comments ?? []),
    permissions: { comment_tabs: options.commentTabs ?? [] },
    my_role: options.myRole ?? null,
  })
  if (options.record) {
    Object.assign(current, options.record)
    Object.assign(branchCurrent, options.record)
  }
  log.renewals = options.renewals
  await signIn(page, options.permissions ? { permissions: options.permissions } : {})
  await page.route(/\/api\/ra\/windows\/current/, (route) => route.fulfill({
    json: { ...(options.windows ?? raWindowsCurrent()), kind: new URL(route.request().url()).searchParams.get('kind') ?? 'head_office' },
  }))
  await page.route('**/api/tasks/summary', (route) => route.fulfill({ json: { modules: [] } }))
  await page.route('**/api/ra/regions', (route) => route.fulfill({ json: { items: options.regions ? REGION_DIRECTORY : [] } }))
  // The building form's organization lists (the user master's values).
  await page.route('**/api/ra/org-values', (route) => route.fulfill({ json: ORG_VALUES }))
  await mockUserSearch(page, USERS)
  // Map tiles: a blank 1x1 PNG from a local path, so tests never reach a real tile server.
  await page.route('**/api/ra/map-settings', (route) =>
    route.fulfill({ json: { tile_url: '/e2e-tiles/{z}/{x}/{y}.png', attribution: 'Test tiles', max_zoom: 19, waqi_enabled: false } }),
  )
  await page.route('**/e2e-tiles/**', (route) => route.fulfill({ contentType: 'image/png', body: BLANK_PNG }))
  // RA configuration > Team diagrams: the chart images (a blank PNG here).
  await page.route(/\/api\/ra\/diagrams\//, (route) => route.fulfill({ contentType: 'image/png', body: BLANK_PNG }))
  await page.route(/\/api\/ra\/formula/, (route) => {
    const params = new URL(route.request().url()).searchParams
    const branch = params.get('kind') === 'branch' || (params.get('version') ?? '').startsWith('branch')
    const formula = withTexts(branch ? BRANCH_FORMULA : FORMULA)
    if (options.renewalMonths) Object.assign(formula, { renewal_months: options.renewalMonths })
    if (!branch && options.steps) Object.assign(formula, { signoff_steps: options.steps, signoff_roles: options.steps.map((row) => row.code) })
    // The default steps start with the building approver (texts.pending_step): it signs first.
    if (!branch && !options.steps && !options.noPendingStep) {
      const withApprover = [BUILDING_APPROVER_STEP, ...formula.signoff_steps]
      Object.assign(formula, { signoff_steps: withApprover, signoff_roles: withApprover.map((row) => row.code) })
    }
    return route.fulfill({ json: formula })
  })
  await page.route('**/api/ra/building-types', (route) => route.fulfill({ json: { items: BUILDING_TYPES } }))
  const divisions = structuredClone(DIVISIONS)
  await page.route(/\/api\/ra\/divisions/, async (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON() as Record<string, string>
      log.created.push({ division: body })
      const division = { id: 200 + divisions.length, is_active: true, ...body }
      divisions.push(division)
      await route.fulfill({ status: 201, json: division })
      return
    }
    await route.fulfill({ json: { items: divisions } })
  })
  const location = structuredClone(LOCATION) as typeof LOCATION & Record<string, unknown>
  const branchLocation = structuredClone(BRANCH_LOCATION) as typeof BRANCH_LOCATION & Record<string, unknown>
  for (const row of [location, branchLocation]) {
    Object.assign(row, { approval: { ...APPROVED }, approval_can: { ...NO_APPROVAL_ACTIONS } })
    // Building Data Entry requires the full address.
    Object.assign(row, { ...ADDRESS, ...Object.fromEntries(Object.entries(ADDRESS).map(([key, value]) => [key, (row as Record<string, unknown>)[key] || value])) })
    // The workbook leaves some of these blank; the app requires the role, name and mobile
    // (caller, contact and mobile), as any text. The division and home phone may stay blank.
    for (const member of (row.recovery_team ?? []) as Record<string, unknown>[]) {
      for (const field of ['role', 'name', 'mobile']) member[field] ||= '-'
    }
    for (const entry of (row.call_tree ?? []) as Record<string, unknown>[]) {
      for (const field of ['caller', 'contact_name', 'mobile']) entry[field] ||= '-'
    }
  }
  if (options.pendingLocation) {
    location.approval = { ...PENDING_APPROVAL }
    location.approval_can = { ...NO_APPROVAL_ACTIONS, approve: true, reject: true }
    // Its RA can be submitted, and the building approver signs it first; without that step in
    // the version it waits for the building's approval.
    current.building_pending = true
    current.location_approved = !options.noPendingStep
    current.signoff_step_codes = [
      ...(options.noPendingStep ? [] : [BUILDING_APPROVER_STEP.code]),
      ...SIGNOFF_STEPS.head_office.map((row) => row.code),
    ]
    if (options.noPendingStep) current.location_problem = 'The building is waiting for approval. Submit this RA once someone approves it.'
  } else if (!options.steps) {
    // The building approver signs only an RA whose building waits for approval.
    current.signoff_step_codes = SIGNOFF_STEPS.head_office.map((row) => row.code)
  }
  /** Any other id: the location added last (EMPTY_LOCATION until one is added). */
  let added: Record<string, unknown> = EMPTY_LOCATION
  await page.route(/\/api\/ra\/locations/, async (route) => {
    const url = new URL(route.request().url())
    const method = route.request().method()
    if (url.pathname.endsWith('/locations/scope')) {
      const reason = url.searchParams.get('reason') ?? ''
      const ruled = reason === 'annual_review' || reason === 'structural_change'
      const problems = (ruled && options.scopeProblems?.[reason]) || {}
      const scoped = options.scopeIds && ruled
      await route.fulfill({ json: scoped ? { all: false, ids: options.scopeIds, problems } : { all: true, ids: [], problems } })
      return
    }
    if (url.pathname.endsWith('/past-disasters/records/export')) {
      log.exports.push(url.search)
      await route.fulfill({
        body: 'PK',
        headers: {
          'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'content-disposition': `attachment; filename="HO-001 ${url.searchParams.get('code')} past occurrences 2017-2026.xlsx"`,
        },
      })
      return
    }
    if (url.pathname.endsWith('/past-disasters/records')) {
      const from = Number(url.searchParams.get('from')) || 2017
      const to = Number(url.searchParams.get('to')) || 2026
      await route.fulfill({ json: { from_year: from, to_year: to, sources: pastSources(url.searchParams.get('code') ?? '', options) } })
      return
    }
    if (url.pathname.endsWith('/past-disasters')) {
      // BNPB's DIBI, read: floods in the building's regency, 12 over the last 10 years and 3 in
      // narrower review years. The rating of each source is all the form reads of this answer
      // (the sections come from /records).
      const from = Number(url.searchParams.get('from')) || 2017
      const to = Number(url.searchParams.get('to')) || 2026
      const narrow = from > 2017 || to < 2026
      const range = { from_year: from, to_year: to, from: `${from}-01-01`, to: to === 2026 ? '2026-11-17' : `${to}-12-31`, years: to - from + 1 }
      await route.fulfill({ json: {
        enabled: true, synced_at: '2026-11-16T03:00:00Z', city: 'Jakarta Selatan', ...range, held_from: 2012,
        regency: options.noDibi ? null : 'Kota Adm. Jakarta Selatan', province: 'DKI Jakarta',
        hazards: options.noDibi ? {} : { H01: { events: narrow ? 3 : 12, rating: narrow ? 2 : 4, last: '2026-02-03T05:00:00Z', kinds: ['Banjir'] } },
        ...(options.sites ? { sites: { from_year: from, to_year: to, ...options.sites } } : {}),
      } })
      return
    }
    const list = url.pathname.match(/\/(contacts|occupants|recovery-team|call-tree)$/)?.[1]
    if (list) {
      log.lists[list] = [...(log.lists[list] ?? []), route.request().postDataJSON()]
      await route.fulfill({ json: url.pathname.includes(`/${BRANCH_ID}/`) ? branchLocation : location })
      return
    }
    const decision = url.pathname.match(/\/(\d+)\/(approve|reject|withdraw|resubmit)$/)
    if (decision) {
      const body = route.request().postDataJSON?.() ?? null
      log.approvals.push([decision[2]!, body])
      const target = Number(decision[1]) === BRANCH_ID ? branchLocation : location
      const note = (body as { note?: string | null } | null)?.note ?? null
      target.approval = decision[2] === 'reject'
        ? { ...PENDING_APPROVAL, status: 'rejected', decided_by: 'Test User', decided_at: '2026-10-26T03:00:00Z', note }
        : decision[2] === 'resubmit'
          ? { ...PENDING_APPROVAL, requested_by: 'Test User' }
          : { ...APPROVED, decided_by: 'Test User', decided_at: '2026-10-26T03:00:00Z', note }
      target.approval_can = { ...NO_APPROVAL_ACTIONS }
      current.location_approved = decision[2] === 'approve'
      await route.fulfill({ json: target })
      return
    }
    const id = Number(url.pathname.split('/').pop())
    const target = id === BRANCH_ID ? branchLocation : location
    if (method === 'DELETE') {
      if (options.locationInUse) {
        await route.fulfill({ status: 409, json: { error: 'conflict' } })
      } else {
        log.deletedLocations.push(id)
        await route.fulfill({ status: 204, body: '' })
      }
      return
    }
    if (method === 'POST') {
      const body = route.request().postDataJSON() as Record<string, unknown>
      log.created.push(body)
      added = { ...EMPTY_LOCATION, ...body, approval: { ...PENDING_APPROVAL, requested_by: 'Test User' }, approval_can: { ...NO_APPROVAL_ACTIONS } }
      await route.fulfill({ status: 201, json: added })
      return
    }
    if (method === 'PUT') {
      Object.assign(target, route.request().postDataJSON())
      await route.fulfill({ json: target })
      return
    }
    if (Number.isInteger(id) && id > 0) {
      await route.fulfill({ json: id === 1 || id === BRANCH_ID ? target : added })
      return
    }
    log.locationQueries.push(url.search)
    const params = url.searchParams
    const kind = params.get('kind') ?? 'head_office'
    const branches = [branchLocation, ...PINNED_BRANCHES]
    const q = (params.get('q') ?? '').toLowerCase()
    const ofKind = (kind === 'all' ? [...LOCATIONS, ...branches] : kind === 'branch' ? branches : LOCATIONS) as (typeof LOCATIONS[number] & { province?: string | null })[]
    if (url.pathname.endsWith('/provinces')) {
      await route.fulfill({ json: { items: [...new Set(ofKind.map((row) => row.province).filter(Boolean))].sort() } })
      return
    }
    const items = ofKind
      .filter((row) => !q || [row.name, row.region, row.address].some((text) => text?.toLowerCase().includes(q)))
      .filter((row) => !params.get('region') || row.region === params.get('region'))
      .filter((row) => !params.get('province') || row.province === params.get('province'))
      .filter((row) => !params.get('active') || String(row.is_active) === params.get('active'))
      // New assessment's picker: active and not rejected.
      .filter((row) => !params.get('assessable') || String(row.is_active && (row as { approval?: { status?: string } }).approval?.status !== 'rejected') === params.get('assessable'))
      // The register's Active / Inactive filter: these buildings are approved, so in service when active.
      .filter((row) => !params.get('in_service') || String(row.is_active) === params.get('in_service'))
      .sort((a, b) => a.name.localeCompare(b.name))
      // Building 1 carries its approval (pending with `pendingLocation`).
      .map((row) => (row.id === 1 ? { ...row, approval: location.approval, approval_can: location.approval_can } : row))
    if (!params.get('page')) {
      await route.fulfill({ json: { items } })
      return
    }
    // The register pages on the server, like the API: {items, page, per_page, total, pages}.
    const page = Number(params.get('page'))
    const perPage = Number(params.get('per_page') ?? 25)
    await route.fulfill({
      json: {
        items: items.slice((page - 1) * perPage, page * perPage),
        page,
        per_page: perPage,
        total: items.length,
        pages: Math.max(1, Math.ceil(items.length / perPage)),
      },
    })
  })
  await page.route(/\/api\/ra\/assessments/, async (route) => {
    const url = new URL(route.request().url())
    const method = route.request().method()
    const collection = /\/ra\/assessments\/?$/.test(url.pathname)
    if (collection && method === 'GET') {
      const level = url.searchParams.get('level')
      const summary = url.searchParams.get('kind') === 'branch' ? BRANCH_SUMMARY : SUMMARY
      // Manage (mine=1) rows also carry the user's role and the next step, as SCCA's.
      log.assessmentQueries.push(url.search)
      const row = url.searchParams.get('mine') === '1'
        ? { ...summary, my_role: 'assessor', next_step: 'Rate all 33 hazards', renewal_of: null, ...options.manageRow }
        : summary
      const items = level && level !== summary.highest_residual_level ? [] : [row]
      await route.fulfill({ json: { items, page: 1, per_page: 25, total: items.length, pages: 1 } })
      return
    }
    if (method === 'POST' && url.pathname.endsWith('/assessments/new-building')) {
      const body = route.request().postDataJSON() as Record<string, unknown>
      log.created.push(body)
      await route.fulfill({ status: 201, json: current })
      return
    }
    if (collection && method === 'POST') {
      const body = route.request().postDataJSON() as Record<string, unknown>
      log.created.push(body)
      await route.fulfill({ status: 201, json: body.location_id === BRANCH_ID ? branchCurrent : current })
      return
    }
    const assessment: MockAssessment = url.pathname.includes(`/assessments/${BRANCH_ASSESSMENT_ID}`) ? branchCurrent : current
    const roles = assessment.kind === 'branch' ? BRANCH_ROLES : HO_ROLES
    if (method === 'POST' && url.pathname.endsWith('/move-version')) {
      log.workflow.push('move-version')
      Object.assign(assessment, { formula_version: '2025-r5', can_move_version: false })
      await route.fulfill({ json: { ...assessment, cleared: ['Ratings of H33 (Kebakaran Besar)'] } })
      return
    }
    if (method === 'POST' && url.pathname.endsWith('/nudge')) {
      log.signoff.push(['nudge', null])
      await route.fulfill({ json: { sent: true, assessment } })
      return
    }
    // The BCM board's rows are fixtures: the RA they act on is put in sign-off first.
    if (method === 'POST' && /\/(change-signer|approve-on-behalf)$/.test(url.pathname) && !assessment.current_signoff_role) {
      readyToSubmit(assessment)
      setStatus(assessment, 'in_signoff', roles[0]!)
    }
    if (method === 'POST' && url.pathname.endsWith('/change-signer')) {
      const body = route.request().postDataJSON() as { user_id: number, reason: string }
      log.signoff.push(['change-signer', body])
      const role = assessment.current_signoff_role!
      const index = assessment.signoffs.findIndex((row) => row.role === role)
      const previous = assessment.signoffs[index]?.name ?? null
      assessment.signoffs[index] = signoffRow(role, body.user_id)
      // The LICOM step signs as the LICOM of Details: they change together (the backend does).
      if (TEAM_ROLES[role] === 'licom') {
        const licom = userRef(body.user_id)
        Object.assign(assessment, { licom_user: licom, licom_name: licom?.name ?? null, licom_phone: USERS.find((user) => user.id === body.user_id)?.mobile_phone ?? null })
      }
      assessment.awaiting_signer = assessment.signoffs[index]!.signer
      assessment.signoff_history.push({
        action: 'reassigned', role, user: 'Test User', comment: body.reason, at: NOW,
        for_user: previous, to_user: assessment.signoffs[index]!.name,
      })
      await route.fulfill({ json: { sent: true, assessment } })
      return
    }
    if (method === 'POST' && url.pathname.endsWith('/approve-on-behalf')) {
      const body = route.request().postData() ?? ''
      log.signoff.push(['approve-on-behalf', body])
      const role = assessment.current_signoff_role!
      const row = assessment.signoffs.find((item) => item.role === role)!
      const evidence = { id: 1, filename: 'approval.pdf', size: 13, url: '/api/ra/assessments/1/attachments/1' }
      const reason = /name="reason"\r\n\r\n([^\r]*)/.exec(body)?.[1] ?? null
      Object.assign(row, { approved_at: NOW, signed_on: '2026-10-20', approved_by: 'Test User', comment: reason, evidence })
      assessment.signoff_history.push({
        action: 'approved', role, user: 'Test User', comment: reason, at: NOW,
        on_behalf: true, for_user: row.name, attachment: evidence,
      })
      const next = roles[roles.indexOf(role) + 1]
      setStatus(assessment, next ? 'in_signoff' : 'approved', next ?? null)
      actForSigner(assessment)
      await route.fulfill({ json: { sent: true, assessment } })
      return
    }
    if (method === 'POST' && url.pathname.endsWith('/comments')) {
      const body = route.request().postDataJSON() as { tab: string, body: string }
      ;(log.comments ??= []).push(body)
      const list = (assessment as MockAssessment & { comments: ReturnType<typeof raComment>[] }).comments
      list.push(raComment(list.length + 100, body.tab, body.body, 'Test User', assessment.current_signoff_role ?? 'admin'))
      await route.fulfill({ status: 201, json: assessment })
      return
    }
    const action = url.pathname.match(/\/(submit|approve|return)$/)?.[1]
    if (method === 'POST' && action) {
      const body = route.request().postDataJSON() as { comment?: string } | null
      log.signoff.push([action, body])
      if (action === 'submit') {
        setStatus(assessment, 'in_signoff', roles[0]!)
        assessment.returned_comment = null
        assessment.signoff_history.push({ action: 'submitted', role: null, user: 'Test User', comment: null, at: NOW })
      } else if (action === 'approve') {
        const role = assessment.current_signoff_role!
        Object.assign(assessment.signoffs.find((row) => row.role === role)!, {
          approved_at: NOW, signed_on: '2026-10-20', approved_by: 'Test User', comment: body?.comment ?? null,
        })
        assessment.signoff_history.push({ action: 'approved', role, user: 'Test User', comment: body?.comment ?? null, at: NOW })
        const next = roles[roles.indexOf(role) + 1]
        setStatus(assessment, next ? 'in_signoff' : 'approved', next ?? null)
      } else {
        assessment.signoff_history.push({ action: 'returned', role: assessment.current_signoff_role, user: 'Test User', comment: body?.comment ?? null, at: NOW })
        for (const row of assessment.signoffs) Object.assign(row, { approved_at: null, signed_on: null, approved_by: null, comment: null })
        setStatus(assessment, 'draft')
        // Out of approval: nobody comments; the comments stay.
        Object.assign(assessment, { permissions: { comment_tabs: [] } })
        // Need revision until a change is saved, as SCCA's: the assessor can edit it at once.
        Object.assign(assessment, {
          returned_comment: body?.comment ?? null, returned_by: 'Test User', returned_at: NOW,
          revision_state: 'need_revision', can_accept_revision: true, can_edit: true, can_submit: true,
        })
      }
      await route.fulfill({ json: assessment })
      return
    }
    if (method === 'POST' && url.pathname.endsWith('/accept-revision')) {
      log.signoff.push(['accept-revision', null])
      assessment.signoff_history.push({ action: 'accepted', role: null, user: 'Test User', comment: null, at: NOW })
      Object.assign(assessment, {
        revision_state: 'in_revision', can_accept_revision: false, can_edit: true, can_submit: true,
        revision_accepted_by: 'Test User', revision_accepted_at: NOW,
      })
      await route.fulfill({ json: assessment })
      return
    }
    if (method === 'PUT' && !url.pathname.endsWith('/ratings')) {
      const body = route.request().postDataJSON() as {
        signoffs?: { role: string, signer_id: number | null }[]
        lic_user_id?: number
        licom_user_id?: number
      }
      // A saved change to the content (not the signers alone) starts the revision, as SCCA's.
      if (assessment.revision_state === 'need_revision' && Object.keys(body).some((key) => key !== 'signoffs')) {
        Object.assign(assessment, { revision_state: 'in_revision', can_accept_revision: false, revision_accepted_by: 'Test User', revision_accepted_at: NOW })
      }
      if (body.lic_user_id) setTeam(assessment, 'lic', body.lic_user_id)
      if (body.licom_user_id) setTeam(assessment, 'licom', body.licom_user_id)
      if (body.signoffs) {
        log.signoff.push(['signers', body])
        for (const item of body.signoffs) {
          const row = signoffRow(item.role, item.signer_id)
          const index = assessment.signoffs.findIndex((existing) => existing.role === item.role)
          if (index >= 0) assessment.signoffs[index] = row
          else assessment.signoffs.push(row)
        }
      }
    }
    if (method === 'DELETE') {
      await route.fulfill({ status: 204, body: '' })
      return
    }
    if (method === 'PUT' && url.pathname.endsWith('/ratings')) {
      log.ratings.push((route.request().postDataJSON() as { ratings: unknown[] }).ratings)
      if (assessment.revision_state === 'need_revision') {
        Object.assign(assessment, { revision_state: 'in_revision', can_accept_revision: false, revision_accepted_by: 'Test User', revision_accepted_at: NOW })
      }
    }
    await route.fulfill({ json: assessment })
  })
  await mockRaWorkflow(page, log)
  // The building forms' lookups: typed address, Organization picked by hand and no nearby
  // places, unless a test mocks them (mockRaLookups) after this.
  await mockRaLookups(page, { wilayahDown: true, noStructure: true, nearby: 'off' })
  return log
}

/** A head office (or branch) RA as Monitoring and Approval list it. */
function workflowRef(branch: boolean, status: string, role: string | null = null) {
  return {
    id: branch ? BRANCH_ASSESSMENT_ID : 1,
    ref_no: branch ? 'RAB-2025-0001' : 'RA-2025-0001',
    period_year: 2025,
    assessment_date: '2025-03-10',
    status,
    current_signoff_role: role,
    highest_residual_level: 'Medium',
    approved_at: status === 'approved' ? '2025-03-20T03:00:00Z' : null,
    is_returned: false,
  }
}

function workflowLocations(branch: boolean) {
  const first = branch
    ? { id: BRANCH_ID, code: 'BR-0001', kind: 'branch', name: BRANCH_LOCATION.name, region: BRANCH_LOCATION.region ?? 'Jabodetabek' }
    : { id: 1, code: 'HO-0001', kind: 'head_office', name: 'Griya CIMB Niaga 2', region: null }
  const second = branch
    ? { id: 31, code: 'BR-0002', kind: 'branch', name: 'KCP Pondok Indah', region: 'Jabodetabek' }
    : { id: 2, code: 'HO-0002', kind: 'head_office', name: 'Graha CIMB Niaga', region: null }
  const approved = workflowRef(branch, 'approved')
  // The 2026 cycle, returned for changes and accepted by its assessor: In revision.
  const open = { ...workflowRef(branch, 'draft'), id: 99, ref_no: branch ? 'RAB-2026-0002' : 'RA-2026-0002', period_year: 2026, assessment_date: '2026-03-02', is_returned: true, revision_state: 'in_revision' }
  return [
    { location: { ...first, directorate: 'OPS', sub_directorate: 'Ops Support', org_group: 'Building Management', department: 'Facilities' }, approved, open, assessment_count: 2, renewal_date: '2026-03-10', days_left: -225, bucket: 'overdue', assessor: 'Rina Kartika', licom: 'Budi Hartono', history: [open, approved] },
    { location: second, approved: null, open: null, assessment_count: 0, renewal_date: null, days_left: null, bucket: null, assessor: null, licom: null, history: [] },
  ]
}

/** A renewal due in 20 days with nothing started yet: it can be generated. */
function renewable(branch: boolean) {
  const approved = { ...workflowRef(branch, 'approved'), id: 3, ref_no: branch ? 'RAB-2025-0003' : 'RA-2025-0003', approved_at: '2025-11-20T03:00:00Z' }
  return {
    location: { id: 3, code: branch ? 'BR-0003' : 'HO-0003', kind: branch ? 'branch' : 'head_office', name: 'Menara Sentraya', region: null, directorate: 'FIN' },
    approved,
    open: null,
    assessment_count: 1,
    renewal_date: '2026-11-22',
    days_left: 20,
    bucket: 'due_30',
    assessor: 'Test User',
    licom: 'Sari Dewi',
    licom_user_id: 7,
    history: [approved],
  }
}

export const ORG_VALUES = {
  directorates: ['FIN', 'OPS'],
  sub_directorates: ['Ops Support'],
  groups: ['Building Management'],
  levels: ['D-1', 'D-2'],
  divisions: ['General Affairs'],
  departments: ['Facilities'],
}

/** A step's title, as the backend's `role_title` gives it (like SCCA's). */
function stepTitle(branch: boolean, role: string) {
  return SIGNOFF_STEPS[branch ? 'branch' : 'head_office'].find((row) => row.code === role)?.label ?? role
}

function waitingRow(branch: boolean, step: string, signerId: number, days: number) {
  return {
    ...workflowRef(branch, 'in_signoff', step),
    location: workflowLocations(branch)[0]!.location,
    step,
    step_title: stepTitle(branch, step),
    signer: userRef(signerId),
    waiting_since: '2026-10-12T03:00:00Z',
    working_days_waiting: days,
    working_days_in_signoff: days + 2,
    submitted_at: '2026-10-08T03:00:00Z',
    submitted_by: 'Rina Kartika',
    assessor: 'Rina Kartika',
    can_act: true,
    reminders_sent: 0,
    escalated_at: null,
    level: days >= 7 ? 'escalated' : days >= 3 ? 'reminder' : 'ok',
  }
}

function paged<T>(items: T[], extra: Record<string, unknown> = {}) {
  return { items, page: 1, per_page: 25, total: items.length, pages: 1, ...extra }
}

/** GET /api/ra/control-center/overview (RA HO or RA Branch > BCM Control Center > Overview). */
export function raControlOverview(branch: boolean) {
  const roles = branch ? BRANCH_ROLES : HO_ROLES
  const longest = { ...waitingRow(branch, roles[2]!, 8, 8), signer: userRef(3) }
  const prefix = branch ? 'RAB' : 'RA'
  return {
    kind: branch ? 'branch' : 'head_office',
    generated_at: '2026-12-11T07:05:00Z',
    today: '2026-12-11',
    kpis: {
      drafts: 9, waiting_submission: 4, need_revision: 3, in_revision: 2, in_approval: 5, escalated: 1,
      overdue: 3, overdue_no_draft: 2, due_30: 4, due_90: 6, final: 40, active_exceptions: 2, expiring_exceptions: 1,
    },
    windows: {
      off: false,
      reasons: [
        { code: 'annual_review', label: 'Annual review', open: null, next: null },
        { code: 'new_building', label: 'New building', open: null, next: null },
      ],
      campaign: {
        reason: 'annual_review',
        label: 'Annual review',
        window: { id: 1, key: 'k1', name: 'Dec 2026', reasons: ['annual_review'], starts_on: '2026-12-01', ends_on: '2026-12-31', grace_days: 5, grace_ends_on: '2027-01-05', reminder_days: [14], due_by: null },
        phase: 'open',
        days_left: 20,
        cut_off: '2026-12-31',
        in_scope: 20, not_started: 5, draft: 6, in_approval: 4, final: 5, started_percent: 75,
        notices: [{ kind: 'open', days_before: 0, planned_on: '2026-12-01', state: 'sent', emails: 12, first_sent_at: '2026-12-01T01:00:00Z' }],
        open_drafts: 6,
      },
    },
    board: {
      total: 5,
      escalated: 1,
      steps: [{ step: roles[2]!, step_title: stepTitle(branch, roles[2]!), waiting: 5, oldest_working_days: 8, escalated: 1 }],
      longest: [longest, { ...longest, id: 9, ref_no: `${prefix}-2026-0009`, can_act: false }],
    },
    exceptions: {
      active: 2,
      expiring: 1,
      unused: 0,
      granted_this_month: 1,
      expiring_items: [{
        id: 7, kind: branch ? 'branch' : 'head_office', reason: 'annual_review', reason_label: 'Annual review', location_id: 1,
        location_code: branch ? 'BR-0001' : 'HO-0001', location_name: 'Griya CIMB Niaga 2', ends_on: '2026-12-14', note: 'Audit finding',
        granted_by: 'Rina', granted_at: '2026-12-02T03:00:00Z', updated_by: null, updated_at: null, revoked_by: null, revoked_at: null,
        active: true, state: 'expiring', days_left: 3, assessments: [],
      }],
    },
    renewals: {
      buckets: [
        { bucket: 'overdue', label: 'Overdue', total: 3, with_draft: 1, no_draft: 2 },
        { bucket: 'due_30', label: 'Due in 30 days', total: 4, with_draft: 2, no_draft: 2 },
        { bucket: 'due_90', label: 'Due in 31–90 days', total: 6, with_draft: 1, no_draft: 5 },
      ],
    },
    config: {
      active: { code: 'V2', name: 'V2', published_at: '2026-10-21T03:00:00Z', published_by: 'Budi Santoso', requested_by: 'Dewi Lestari' },
      waiting: [{ id: 5, code: 'V3', name: 'V3', requested_by: 'Dewi Lestari', requested_at: '2026-12-04T03:00:00Z', working_days_waiting: 5 }],
      drafts_on_older_versions: 2,
    },
    health: {
      state: 'running',
      last_run: { started_at: '2026-12-11T07:00:00Z', finished_at: '2026-12-11T07:00:03Z', skipped: null, error: null, result: { reminded: 3, escalated: 1 } },
      last_completed_at: '2026-12-11T07:00:00Z',
      sending_hours: { start: 8, end: 17 },
      emails: { days: 7, sent: 41, retrying: 0, failed: 1 },
      outbox_link: true,
    },
    attention: {
      total: 4,
      items: [
        { kind: 'escalated', rank: 1, title: `${longest.ref_no}  ·  Griya CIMB Niaga 2`, detail: 'Waiting for Rina', age_days: 8, age_unit: 'working_days', assessment_id: longest.id },
        { kind: 'exception_ending', rank: 2, title: `${branch ? 'BR-0001' : 'HO-0001'}  ·  exception`, detail: 'Ends 2026-12-14, no RA started', age_days: 3, age_unit: 'days_left', exception_id: 7, ends_on: '2026-12-14' },
        { kind: 'overdue_renewal', rank: 4, title: 'Menara CIMB Niaga', detail: 'Overdue renewal, no draft', age_days: 21, age_unit: 'days_overdue', location_id: 2 },
        { kind: 'location_waiting', rank: 5, title: 'Gedung Baru', detail: 'New building waiting for approval', age_days: 6, age_unit: 'working_days', location_id: 3 },
      ],
    },
  }
}

/** Mocks the RA Monitoring (overview, renewals, register, bottlenecks) and Approval lists. */
async function mockRaWorkflow(page: Page, log: RaMockLog) {
  await page.route(/\/api\/ra\/control-center\/overview/, async (route) => {
    const url = new URL(route.request().url())
    log.workflow.push(`${url.pathname}${url.search}`)
    await route.fulfill({ json: raControlOverview(url.searchParams.get('kind') === 'branch') })
  })
  await page.route(/\/api\/ra\/(monitoring|approvals)\//, async (route) => {
    const url = new URL(route.request().url())
    log.workflow.push(`${url.pathname}${url.search}`)
    const branch = url.searchParams.get('kind') === 'branch'
    const roles = branch ? BRANCH_ROLES : HO_ROLES
    const name = url.pathname.split('/').slice(-2).join('/')
    const locations = workflowLocations(branch)
    const waiting = [waitingRow(branch, roles[2]!, 3, 6)]
    const step = url.searchParams.get('step')
    if (name === 'approvals/nudge') {
      // BCM board > Send reminder (n).
      const body = route.request().postDataJSON() as { assessment_ids: number[] }
      log.signoff.push(['nudge-many', body])
      await route.fulfill({ json: { sent: body.assessment_ids.map((id) => ({ id, ref_no: 'RA-2025-0001' })), skipped: [], failed: [] } })
      return
    }
    if (name === 'monitoring/overview') {
      await route.fulfill({
        json: {
          // The same buildings as the Renewals mock below: Griya overdue, Menara Sentraya due in 20
          // days, both with a final RA (the API counts both tabs from one list).
          cards: { locations: 3, assessed: 2, not_assessed: 1, drafts: 0, need_revision: 0, in_revision: 1, returned: 1, in_signoff: 1, overdue_renewals: 1, due_in_90_days: 1, high_residual: 0, stuck_approvals: 0, waiting_submission: 0, escalated: 0, overdue: 1, due_30: 1, due_90: 0, due_31_60: 0, due_61_90: 0 },
          by_level: [{ level: 'Low', locations: 0 }, { level: 'Medium', locations: 1 }, { level: 'High', locations: 0 }, { level: 'none', locations: 1 }],
          approved_per_month: Array.from({ length: 12 }, (_, index) => ({
            month: `${index < 2 ? 2025 : 2026}-${String(((index + 10) % 12) + 1).padStart(2, '0')}`,
            assessments: index === 4 ? 1 : 0,
          })),
        },
      })
    } else if (name === 'monitoring/renewals') {
      // Griya's renewal is a draft already; Menara's can be generated.
      const problem = log.renewals?.problem ?? null
      const all = [
        { ...locations[0], renewal_status: 'draft', can_generate: false },
        { ...renewable(branch), renewal_status: 'not_started', can_generate: !problem, window_problem: problem },
      ]
      // A card picked: only its window's rows; the counts stay those of every window.
      const window = url.searchParams.get('bucket')
      const rows = window ? all.filter((row) => row.bucket === window) : all
      await route.fulfill({ json: paged(rows, { counts: { overdue: 1, due_30: 1, due_90: 0, due_31_60: 0, due_61_90: 0, later: 0 }, contributor_levels: ['D-2'], window: log.renewals?.window ?? null }) })
    } else if (name === 'renewals/contributors') {
      await route.fulfill({ json: { levels: ['D-2'], items: [{ id: 7, display_name: 'Sari Dewi', email: 'sari.dewi@example.co.id', job_title: null, division: null, directorate: 'FIN', org_level: 'D-2' }, { id: 8, display_name: 'Dede Kurnia', email: 'dede@example.co.id', job_title: null, division: null, directorate: 'OPS', org_level: 'D-2' }] } })
    } else if (name === 'renewals/generate') {
      const body = route.request().postDataJSON() as { assessment_ids: number[], licom_user_id: number }
      log.generated.push(body)
      await route.fulfill({ json: { created: [{ id: 120, ref_no: 'RA-2026-0120', renews: 'RA-2025-0003', location: 'Menara Sentraya' }], skipped: [], refused: [] } })
    } else if (name === 'monitoring/org-values') {
      await route.fulfill({ json: ORG_VALUES })
    } else if (name === 'monitoring/location-ras') {
      const [first] = locations
      await route.fulfill({ json: paged([
        { ...first!.open, assessor: 'Test User', licom: 'Budi Hartono', mark: null },
        { ...first!.approved, assessor: 'Rina Kartika', licom: 'Budi Hartono', mark: 'current' },
      ]) })
    } else if (name === 'monitoring/register') {
      const state = url.searchParams.get('state')
      // Griya's open RA was returned for changes and accepted: In revision.
      const rows = state === 'none' ? [locations[1]] : ['approved', 'draft', 'returned', 'in_revision'].includes(state ?? '') ? [locations[0]] : state ? [] : locations
      await route.fulfill({ json: paged(rows) })
    } else if (name === 'monitoring/regions') {
      await route.fulfill({ json: { items: branch ? ['Jabodetabek', 'Region Jabar'] : [] } })
    } else if (name === 'bottlenecks/step-averages') {
      // Average working days per sign-off step over the approvals in the period.
      await route.fulfill({
        json: { items: roles.map((role, index) => ({ step: role, step_title: stepTitle(branch, role), step_short: SIGNOFF_STEPS[branch ? 'branch' : 'head_office'].find((row) => row.code === role)?.title ?? null, approvals: index < 2 ? 2 : 0, average_working_days: index < 2 ? 1.5 + index * 3 : null })) },
      })
    } else if (name === 'monitoring/bottlenecks' || name === 'approvals/board') {
      // `q=own`: an RA the signed-in BCM user made, which they may only remind (as SCCA's).
      const own = name === 'approvals/board' && url.searchParams.get('q') === 'own'
      const rows = own ? waiting.map((row) => ({ ...row, assessor: 'Test User', can_act: false })) : waiting
      const reason = url.searchParams.get('reason')
      await route.fulfill({ json: paged((step && step !== roles[2]) || (reason && reason !== 'new_building') ? [] : rows) })
    } else if (name === 'approvals/inbox') {
      await route.fulfill({ json: paged([waitingRow(branch, roles[1]!, 1, 2)]) })
    } else if (name === 'approvals/upcoming') {
      // As SCCA's Coming up: my later step and how many steps sign before it.
      // Waiting at the second step; mine is the third, the next one.
      const steps = SIGNOFF_STEPS[branch ? 'branch' : 'head_office']
      const short = (code: string) => steps.find((row) => row.code === code)
      const row = waitingRow(branch, roles[1]!, 2, 6)
      await route.fulfill({ json: paged([{ ...row, step_short: short(roles[1]!)?.title ?? null, my_step: roles[2], my_step_title: short(roles[2]!)?.label ?? null, my_step_short: short(roles[2]!)?.title ?? null, steps_before_mine: 1 }]) })
    } else if (name === 'approvals/history') {
      const ref = (status: string, role: string | null) => ({ ...workflowRef(branch, status, role), reason: 'new_building', location: locations[0]!.location })
      const rows = [
        { action: 'approved', kind: 'approved', decision: 'Approved', by: null, note: 'Checked with the floor wardens.', role: roles[0], comment: 'Checked with the floor wardens.', at: '2026-10-14T03:00:00Z', assessment: ref('in_signoff', roles[1]!) },
        { action: 'submitted', kind: 'submitted', decision: 'Submitted', by: null, note: null, role: null, comment: null, at: '2026-10-08T03:00:00Z', assessment: ref('in_signoff', roles[1]!) },
        // A review comment I wrote on the Sign-off tab (My comments).
        { action: 'comment', kind: 'comment', decision: 'Comment', by: null, note: 'Floor wardens are out of date.', role: roles[1], comment: 'Floor wardens are out of date.', tab: 'signoff', at: '2026-10-12T03:00:00Z', assessment: ref('in_signoff', roles[1]!) },
        // BCM approved a step for me (on my behalf).
        { action: 'approved', kind: 'approved_on_behalf', decision: 'Approved on my behalf', by: 'Dewi Lestari', note: 'Approved by email on 12 Oct.', on_behalf: true, for_user: 'Test User', user: 'Dewi Lestari', role: roles[0], comment: 'Approved by email on 12 Oct.', at: '2026-10-06T03:00:00Z', assessment: ref('approved', null) },
      ]
      const decision = url.searchParams.get('decision')
      const historyStep = url.searchParams.get('step')
      const level = url.searchParams.get('level')
      const reason = url.searchParams.get('reason')
      const filtered = rows.filter((row) => (!decision || row.kind === decision)
        && (!historyStep || row.role === historyStep)
        && (!level || row.assessment.highest_residual_level === level)
        && (!reason || row.assessment.reason === reason))
      await route.fulfill({ json: paged(filtered) })
    } else {
      await route.fulfill({ status: 404, json: { error: 'not_found' } })
    }
  })
}

const PLACE = (id: number, kind: 'head_office' | 'branch', name: string, latitude: number, longitude: number, level: string | null = null) => ({
  id,
  kind,
  name,
  region: kind === 'branch' ? 'Jabodetabek' : null,
  address: null,
  latitude,
  longitude,
  latest: level ? { id: id * 10, ref_no: `RA-2025-00${id}`, period_year: 2025, status: 'approved', highest_residual_level: level } : null,
  approval: { status: 'approved', action: null } as { status: string, action: string | null },
})

/** BMKG earthquakes for the map: a felt M5.6 near Bintaro, and a felt M3.4 in Sulawesi. */
export const BMKG_QUAKES = [
  {
    id: 3,
    occurred_at: '2026-11-06T06:42:10Z',
    magnitude: 5.6,
    depth_km: 10,
    latitude: -6.28,
    longitude: 106.73,
    region: 'Pusat gempa berada di darat 3 km Barat Laut Tangerang Selatan',
    tsunami: 'Tidak berpotensi tsunami',
    felt: 'IV Tangerang Selatan, III Jakarta',
    is_felt: true,
    shakemap_url: 'https://static.bmkg.go.id/20261106134210.mmi.jpg',
    feeds: ['autogempa', 'gempadirasakan', 'gempaterkini'],
    alerted_at: '2026-11-06T06:44:00Z',
    alert_radius_km: 224.7,
    nearby: [] as { location: unknown, distance_m: number }[],
    incidents: [] as { id: number, ref_no: string, status: string }[],
  },
  {
    id: 2,
    occurred_at: '2026-11-04T07:56:34Z',
    magnitude: 3.4,
    depth_km: 10,
    latitude: -1.14,
    longitude: 120.15,
    region: 'Pusat gempa berada di darat 40 km TimurLaut Sigi',
    tsunami: 'Tidak berpotensi tsunami',
    felt: 'III Sigi, II Palu',
    is_felt: true,
    shakemap_url: null,
    feeds: ['gempadirasakan'],
    alerted_at: null,
    alert_radius_km: 25.4,
    nearby: [] as { location: unknown, distance_m: number }[],
    incidents: [{ id: 7, ref_no: 'DS-2026-0001', status: 'open' }],
  },
]

/** `unapproved`: a new building waiting for approval, a branch whose deactivation waits (still
 *  in service), a rejected new building and an inactive branch, also on the map. */
export const UNAPPROVED_PLACES = [
  { ...PLACE(3, 'head_office', 'Menara Baru', -6.2088, 106.8456), approval: { status: 'pending', action: 'register' }, is_active: true, in_service: false },
  { ...PLACE(14, 'branch', 'KCP Depok Margonda', -6.3693, 106.8326, 'Low'), approval: { status: 'pending', action: 'deactivate' }, is_active: true, in_service: true },
  { ...PLACE(4, 'head_office', 'Wisma Ditolak', -6.1951, 106.8231), approval: { status: 'rejected', action: 'register' }, is_active: true, in_service: false },
  { ...PLACE(15, 'branch', 'KCP Kemang Lama', -6.2607, 106.8136, 'Medium'), is_active: false, in_service: false },
]

/** The location map: two buildings and three branches; Griya to KC Pondok Indah is 7,1 km. */
export const MAP_PLACES = [
  PLACE(1, 'head_office', 'Griya CIMB Niaga 2', -6.271633, 106.719358, 'Medium'),
  PLACE(2, 'head_office', 'Graha CIMB Niaga', -6.226012, 106.808215, 'High'),
  PLACE(11, 'branch', 'KCP Bintaro Sektor 9', -6.2716, 106.7375),
  PLACE(12, 'branch', 'KC Pondok Indah', -6.2652, 106.7837),
  PLACE(13, 'branch', 'KC Bandung Asia Afrika', -6.9214, 107.607),
]

const HAZARD = { code: 'H01', no: 1, short_name: 'Banjir/ Banjir Bandang', name: 'Banjir/ Banjir Bandang', category: { code: 'NAT', label: 'Natural disasters' } }
const STEPS = {
  immediate: ['Move people, documents and equipment to upper floors.', 'Call the emergency services (112) if anyone is hurt.'],
  stabilise: ['LIC: start the call tree.'],
  recover: ['Decide with the BCM team whether units move to their alternate site.'],
}

export const CRISIS = {
  id: 7,
  type: 'disaster' as 'disaster' | 'incident',
  ref_no: 'DS-2026-0001',
  hazard_code: 'H01',
  hazard: HAZARD,
  location: { id: 1, kind: 'head_office', name: 'Griya CIMB Niaga 2' },
  latitude: -6.271633,
  longitude: 106.719358,
  radius_m: 5000,
  description: 'Kali Pesanggrahan overflowing.',
  started_at: '2026-10-21T04:52:00Z',
  status: 'open',
  closed_at: null,
  affected_count: 2,
  declared_by: 'Test User',
  closing_note: null,
  closed_by: null,
  updated_at: '2026-10-21T04:52:00Z',
  can_manage: true,
  can_delete: true,
  playbook: { reviewed: false, steps: STEPS, updated_at: null, updated_by: null },
  affected: [
    {
      location: { ...MAP_PLACES[0], latest: undefined },
      distance_m: 0,
      assessment: {
        id: 1,
        kind: 'head_office',
        ref_no: 'RA-2025-0001',
        period_year: 2025,
        status: 'approved',
        rating: {
          gross_level: 'Medium',
          residual_probability: 1,
          residual_impact: 2,
          residual_level: 'Low',
          mitigation: 'Pompa Buang (8 sampit) dan genset di GF',
          action_plan: null,
        },
      },
      contacts: [{ kind: 'fire_brigade', seq: 1, name: 'Damkar Tangerang Selatan', phone: '113', group_name: null, floor: null, address: null }],
      call_tree: [{ seq: 1, level: 1, caller: 'LICOM', contact_name: 'Budi Santoso', division: 'LIC', mobile: '0812-1111-2222', home_phone: null }],
      recovery_team: [],
      alternates: [{ location: { ...MAP_PLACES[3], latest: undefined }, distance_m: 7100 }],
    },
    {
      location: { ...MAP_PLACES[2], latest: undefined },
      distance_m: 2000,
      assessment: null,
      contacts: [],
      call_tree: [],
      recovery_team: [],
      alternates: [],
    },
  ],
  history: [{ action: 'declared', note: null, user: 'Test User', at: '2026-10-21T04:52:00Z' }],
}

const PLAYBOOK = ['H01', 'H02', 'H03'].map((code, index) => ({
  ...HAZARD,
  code,
  no: index + 1,
  short_name: ['Banjir/ Banjir Bandang', 'Tanah Longsor', 'Gempa Bumi'][index]!,
  name: ['Banjir/ Banjir Bandang', 'Tanah Longsor', 'Gempa Bumi'][index]!,
  type: 'disaster',
  reviewed: false,
  steps: STEPS,
  updated_at: null,
  updated_by: null,
})).concat([{
  code: 'H14',
  no: 14,
  short_name: 'Kebakaran',
  name: 'Kebakaran',
  category: { code: 'TEC', label: 'Technological' },
  type: 'incident',
  reviewed: false,
  steps: STEPS,
  updated_at: null,
  updated_by: null,
}])

export interface RaMapLog {
  declared: Record<string, unknown>[]
  closed: unknown[]
  notes: unknown[]
  /** Bodies of PUT /api/ra/crises/{id} (the update dialog). */
  updates: Record<string, unknown>[]
  playbook: [string, unknown][]
  /** Approve / reject calls on the incident: [action, body]. */
  decisions: [string, unknown][]
  /** Bodies of PUT /api/admin/ra-config/hazard-types. */
  hazardTypes: Record<string, unknown>[]
}

/** Each hazard's type as the backend starts it: Natural disasters are disasters, the rest
 *  incidents. */
export function hazardTypes(overrides: Record<string, 'disaster' | 'incident'> = {}) {
  return FORMULA.categories.flatMap((category) => category.hazards.map((hazard) => {
    const fallback = category.code === 'NAT' ? 'disaster' : 'incident'
    return {
      code: hazard.code,
      no: hazard.no,
      short_name: hazard.short_name,
      name: hazard.name,
      category: { code: category.code, label: category.label },
      type: overrides[hazard.code] ?? fallback,
      default_type: fallback,
    }
  }))
}

/**
 * Mocks the location map, disasters and the playbook. `crisis: false` starts with no open disaster;
 * `declare: false` signs in without the declare and update permissions and ra.manage;
 * `declareTypes` the types the user may declare (both by default).
 */
export async function mockRaMap(page: Page, options: { crisis?: boolean, declare?: boolean, declareTypes?: ('disaster' | 'incident')[], pending?: boolean, own?: boolean, unapproved?: boolean, quakes?: boolean | 'stale' | 'off', incident?: boolean } = {}) {
  const log: RaMapLog = { declared: [], closed: [], notes: [], updates: [], playbook: [], decisions: [], hazardTypes: [] }
  const canDeclare = options.declare !== false
  await signIn(page, canDeclare ? {} : { permissions: ['ra.access'] })
  await page.route('**/api/ra/map-settings', (route) =>
    route.fulfill({ json: { tile_url: '/e2e-tiles/{z}/{x}/{y}.png', attribution: 'Test tiles', max_zoom: 19, waqi_enabled: false } }),
  )
  await page.route('**/e2e-tiles/**', (route) => route.fulfill({ contentType: 'image/png', body: BLANK_PNG }))
  // RA configuration > Team diagrams: the chart images (a blank PNG here).
  await page.route(/\/api\/ra\/diagrams\//, (route) => route.fulfill({ contentType: 'image/png', body: BLANK_PNG }))
  await page.route(/\/api\/ra\/formula/, (route) => route.fulfill({ json: withTexts(FORMULA) }))
  const crisis = structuredClone({
    ...CRISIS,
    can_manage: canDeclare,
    can_delete: canDeclare,
    approval_can: { approve: false, reject: false },
    decided_by: null as string | null,
    decided_at: null as string | null,
    decision_note: null as string | null,
  })
  if (options.incident) {
    // A fire (H14, Security threats): an incident.
    Object.assign(crisis, {
      type: 'incident',
      hazard_code: 'H14',
      hazard: { code: 'H14', no: 14, short_name: 'Kebakaran', name: 'Kebakaran', category: { code: 'SEC', label: 'Security threats' } },
    })
  }
  if (options.pending) {
    // Declared by Rina; the signed-in user approves it.
    Object.assign(crisis, options.own
      ? { status: 'pending', declared_by: 'Test User', approval_can: { approve: false, reject: false, own: true } }
      : { status: 'pending', declared_by: 'Rina', approval_can: { approve: true, reject: true } })
  }
  const open = () => (options.crisis === false || !['open', 'pending'].includes(crisis.status) ? [] : [crisis])
  // BMKG earthquakes (`quakes`): a felt M5.6 near Griya and the Bintaro branch, with a shakemap,
  // and a felt M3.4 far away. 'stale': BMKG not read for hours; 'off': switched off.
  const quakeItems = options.quakes
    ? [
        {
          ...BMKG_QUAKES[0]!,
          nearby: [
            { location: MAP_PLACES[2], distance_m: 1500 },
            { location: MAP_PLACES[0], distance_m: 2100 },
          ],
        },
        BMKG_QUAKES[1]!,
      ]
    : []
  await page.route(/\/api\/ra\/earthquakes/, (route) => route.fulfill({
    json: {
      items: options.quakes === 'off' ? [] : quakeItems,
      days: 7,
      source: 'BMKG (Badan Meteorologi, Klimatologi, dan Geofisika)',
      source_url: 'https://data.bmkg.go.id/gempabumi/',
      enabled: options.quakes !== 'off',
      min_magnitude: 5,
      polled_at: options.quakes === 'stale' ? '2026-11-06T01:00:00Z' : '2026-11-06T06:44:00Z',
      poll_error: options.quakes === 'stale' ? 'gempaterkini: timed out' : null,
      stale: options.quakes === 'stale',
      hazard_code: 'H03',
      can_declare: canDeclare,
    },
  }))
  // WHO's outbreak news and OpenAQ's air quality, for the tabs under the map.
  const WHO_ITEMS = [
    { id: '2024-DON500', don_id: '2024-DON500', title: 'Poliomyelitis - Indonesia', on: '2024-01-11', url: 'https://www.who.int/emergencies/disease-outbreak-news/item/2024-DON500' },
    { id: '2023-DON462', don_id: '2023-DON462', title: 'Measles - Indonesia', on: '2023-04-28', url: 'https://www.who.int/emergencies/disease-outbreak-news/item/2023-DON462' },
  ]
  await page.route(/\/api\/ra\/outbreaks/, (route) => {
    const url = new URL(route.request().url())
    const from = Number(url.searchParams.get('from')) || null
    const to = Number(url.searchParams.get('to')) || null
    const items = WHO_ITEMS.filter((item) => (!from || Number(item.on.slice(0, 4)) >= from) && (!to || Number(item.on.slice(0, 4)) <= to))
    return route.fulfill({ json: {
      enabled: true, synced_at: '2026-11-17T03:00:00Z', error: null, country: 'Indonesia', hazard_code: 'H11', total: 154,
      matching: items.length, from_year: from, to_year: to, first_year: 1996, last_year: 2024, items,
      source: 'WHO Disease Outbreak News', source_url: 'https://www.who.int/emergencies/disease-outbreak-news',
    } })
  })
  // BMKG's weather warnings: one active over the Bintaro branch, one elsewhere, and one in the
  // history (2025).
  const WEATHER_STATUS = {
    enabled: true, hazard_code: 'H06', polled_at: '2026-11-18T03:50:00Z', poll_error: null, stale: false,
    rows: 3, over_places: 2, active: 2, source: 'BMKG (Badan Meteorologi, Klimatologi, dan Geofisika)', source_url: 'https://www.bmkg.go.id/peringatan-dini',
  }
  const warning = (code: string, headline: string, effective: string, expires: string, active: boolean, places: { id: number, code: string, kind: string, name: string }[], polygon: [number, number][]) => ({
    id: `2.49.0.1.360.0.${code}`, code, event: 'Hujan Lebat dan Petir', headline, description: `${headline}. Kondisi ini berpotensi menimbulkan dampak berupa banjir lokal.`,
    province: headline.split(' di ').pop(), severity: 'Moderate', urgency: 'Immediate', certainty: 'Observed', sent_at: effective, effective_at: effective, expires_at: expires,
    active, polygons: [polygon], infographic_url: `https://nowcasting.bmkg.go.id/infografis/${code.slice(0, 3)}/infografis.jpg`, places,
  })
  const bintaro = { id: MAP_PLACES[2]!.id, code: MAP_PLACES[2]!.code, kind: MAP_PLACES[2]!.kind, name: MAP_PLACES[2]!.name }
  const square = (lat: number, lng: number): [number, number][] => [[lat - 0.05, lng - 0.05], [lat - 0.05, lng + 0.05], [lat + 0.05, lng + 0.05], [lat + 0.05, lng - 0.05]]
  await page.route(/\/api\/ra\/weather-warnings/, (route) => {
    const url = new URL(route.request().url())
    if (url.searchParams.get('status') === 'history') {
      const from = Number(url.searchParams.get('from')) || 2017
      const items = from <= 2025
        ? [warning('CBT20250301001', 'Hujan Lebat disertai Petir di Banten', '2025-03-01T07:00:00Z', '2025-03-01T09:00:00Z', false, [bintaro], square(-6.2853, 106.7272))]
        : []
      return route.fulfill({ json: { ...WEATHER_STATUS, status: 'history', items, matching: items.length, from_year: from, to_year: Number(url.searchParams.get('to')) || 2026, first_year: 2025 } })
    }
    return route.fulfill({ json: {
      ...WEATHER_STATUS, status: 'active', matching: 2, from_year: null, to_year: null, first_year: 2025,
      items: [
        warning('CBT20261118001', 'Hujan Lebat disertai Petir di Banten', '2026-11-18T03:45:00Z', '2026-11-18T06:00:00Z', true, [bintaro], square(-6.2853, 106.7272)),
        warning('CYG20261118001', 'Hujan Lebat disertai Petir di DI Yogyakarta', '2026-11-18T03:45:00Z', '2026-11-18T06:00:00Z', true, [], square(-7.93, 110.29)),
      ],
    } })
  })
  // GDELT's incident news: a robbery 1.2 km from the Bintaro branch, and a fire in Bandung with
  // no place near (H14 asked: only Bandung).
  const newsPlace = (key: string, name: string, lat: number, lon: number, hazard: string, count: number, places: { id: number, code: string, kind: string, name: string, distance_km: number }[], kind = 'incident') => ({
    key, kind, radius_km: 2, name, lat, lon, hazards: [hazard], articles_count: count, last: '2026-11-23T02:15:00Z', places,
    articles: [{ url: `https://news.example.id/${key}`, title: null, domain: 'news.example.id', language: 'ind', hazard_code: hazard, tone: -4.2, published_at: '2026-11-23T02:15:00Z' }],
  })
  const robbery = {
    ...newsPlace('-6.2800,106.7300', 'Bintaro, Banten, Indonesia', -6.28, 106.73, 'H16', 12, [{ ...bintaro, distance_km: 1.2 }]),
    articles: [{ url: 'https://news.example.id/perampokan-minimarket-bintaro', title: 'Perampokan minimarket di Bintaro', domain: 'news.example.id', language: 'ind', hazard_code: 'H16', tone: -6.1, published_at: '2026-11-23T01:40:00Z' }],
  }
  const fire = newsPlace('-6.9000,107.6000', 'Bandung, Jawa Barat, Indonesia', -6.9, 107.6, 'H14', 3, [])
  await page.route(/\/api\/ra\/gdelt/, (route) => {
    const hazard = new URL(route.request().url()).searchParams.get('hazard')
    const items = hazard === 'H14' ? [fire] : [robbery, fire]
    return route.fulfill({ json: {
      enabled: true, polled_at: '2026-11-23T03:00:00Z', poll_error: null, stale: false, source: 'The GDELT Project', source_url: 'https://www.gdeltproject.org/',
      hazard, days: 7, radius_km: 2, hazards: ['H14', 'H16'], matching: items.length, affected: hazard === 'H14' ? 0 : 1, items,
    } })
  })
  // NASA FIRMS: a hotspot 2.4 km from the Bintaro branch and two in Riau with no place near.
  const hotspot = (id: number, lat: number, lon: number, near: boolean, frp: number) => ({
    id, lat, lon, acquired_at: '2026-11-22T06:12:00Z', confidence: 'high', frp, source: 'VIIRS_SNPP_NRT', satellite: 'N', daynight: 'D', near,
  })
  await page.route(/\/api\/ra\/firms/, (route) => route.fulfill({ json: {
    enabled: true, configured: true, polled_at: '2026-11-23T03:00:00Z', poll_error: null, stale: false,
    source: 'NASA FIRMS (Fire Information for Resource Management System)', source_url: 'https://firms.modaps.eosdis.nasa.gov/',
    days: 7, radius_km: 5, matching: 3, affected: 1,
    items: [hotspot(31, -6.27, 106.75, true, 12.5), hotspot(32, 0.52, 101.46, false, 40.2), hotspot(33, 0.6, 101.5, false, 8)],
    buildings: [{ ...bintaro, count: 1, nearest_km: 2.4, last: '2026-11-22T06:12:00Z', max_frp: 12.5 }],
  } }))
  // GDACS: a Red cyclone far south of Java, and a Green flood 20 km from the Bintaro branch.
  const gdacsAlert = (id: number, type: string, label: string, level: string, lat: number, lon: number, places: object[]) => ({
    id, event_type: type, type_label: label, hazard_code: type === 'FL' ? 'H01' : 'H05', event_id: 1000000 + id, name: `${label} in Indonesia`, description: null,
    alert_level: level, severity: type === 'TC' ? 'Tropical Storm (maximum wind speed of 83 km/h)' : 'Heavy rain', country: 'Indonesia', lat, lon,
    from_at: '2026-11-20T00:00:00Z', to_at: '2026-11-22T00:00:00Z', is_current: true, report_url: `https://www.gdacs.org/report.aspx?eventid=${1000000 + id}&eventtype=${type}`, places,
  })
  await page.route(/\/api\/ra\/gdacs/, (route) => route.fulfill({ json: {
    enabled: true, polled_at: '2026-11-23T03:00:00Z', poll_error: null, stale: false,
    source: 'GDACS (Global Disaster Alert and Coordination System)', source_url: 'https://www.gdacs.org/',
    days: 7, radius_km: 100, event_types: { EQ: 'Earthquake', TC: 'Tropical cyclone', FL: 'Flood' }, matching: 2, affected: 1,
    items: [gdacsAlert(41, 'TC', 'Tropical cyclone', 'Red', -11, 110, []), gdacsAlert(42, 'FL', 'Flood', 'Green', -6.3, 106.9, [{ ...bintaro, distance_km: 20.4 }])],
  } }))
  // A place's daily PM2.5 for the trend chart: three days.
  await page.route(/\/api\/ra\/air-quality\/\d+\/days/, (route) => route.fulfill({ json: {
    location_id: MAP_PLACES[2]!.id, station: 'US Embassy Jakarta South', distance_km: 2.5, threshold: 55.4, from_year: 2017, to_year: 2026,
    items: [{ day: '2026-11-14', value: 40.1 }, { day: '2026-11-15', value: 98.6 }, { day: '2026-11-16', value: 160.2 }],
  } }))
  await page.route('**/api/ra/air-quality', (route) => route.fulfill({ json: {
    enabled: true, configured: true, threshold: 55.4, hazard_code: 'H10', places: MAP_PLACES.length, tried_at: '2026-11-17T03:00:00Z', error: null,
    items: [
      {
        location_id: MAP_PLACES[2]!.id, station: 'US Embassy Jakarta South', distance_km: 2.5, latest: { value: 160.2, on: '2026-11-16', band: 'sangat_tidak_sehat' },
        worst: { value: 210.4, on: '2025-08-02' }, threshold: 55.4, days: 1001, unhealthy_days: 501, rating: 5, from: '2024-01-01', read_at: '2026-11-17T03:00:00Z', error: null,
      },
      {
        location_id: MAP_PLACES[0]!.id, station: 'Kuningan', distance_km: 1.2, latest: { value: 12.4, on: '2026-11-16', band: 'baik' },
        worst: { value: 90, on: '2025-07-01' }, threshold: 55.4, days: 300, unhealthy_days: 40, rating: 5, from: '2025-12-01', read_at: '2026-11-17T03:00:00Z', error: null,
      },
    ],
    source: 'OpenAQ', source_url: 'https://explore.openaq.org',
  } }))
  await page.route('**/api/ra/map', (route) => route.fulfill({
    json: { places: options.unapproved ? [...MAP_PLACES, ...UNAPPROVED_PLACES] : MAP_PLACES, unpinned: { head_office: 1, branch: 0 }, crises: open(), can_declare: canDeclare, declare_types: canDeclare ? (options.declareTypes ?? ['disaster', 'incident']) : [] },
  }))
  let types = hazardTypes()
  await page.route(/\/api\/ra\/hazard-types/, (route) => route.fulfill({
    json: { items: types, updated_at: null, updated_by: null, can_edit: canDeclare },
  }))
  await page.route(/\/api\/admin\/ra-config\/hazard-types/, async (route) => {
    const body = route.request().postDataJSON() as { types: Record<string, 'disaster' | 'incident'> }
    log.hazardTypes.push(body)
    types = types.map((item) => ({ ...item, type: body.types[item.code] ?? item.type }))
    await route.fulfill({ json: { types: Object.fromEntries(types.map((item) => [item.code, item.type])) } })
  })
  await page.route(/\/api\/ra\/crises/, async (route) => {
    const url = new URL(route.request().url())
    const method = route.request().method()
    const body = route.request().postDataJSON?.() as Record<string, unknown> | null
    if (/\/crises\/monitoring$/.test(url.pathname)) {
      const type = url.searchParams.get('type') ?? 'disaster'
      const mine = crisis.type === type && crisis.status !== 'rejected' ? [crisis] : []
      const ofType = types.filter((item) => item.type === type)
      await route.fulfill({
        json: {
          type,
          year: 2026,
          years: [2026, 2025],
          counts: {
            total: mine.length,
            pending: mine.filter((row) => row.status === 'pending').length,
            open: mine.filter((row) => row.status === 'open').length,
            closed: mine.filter((row) => row.status === 'closed').length,
            rejected: 0,
            open_now: mine.filter((row) => row.status === 'open').length,
            pending_now: mine.filter((row) => row.status === 'pending').length,
          },
          affected_now: mine.some((row) => row.status === 'open') ? crisis.affected_count : 0,
          by_month: Array.from({ length: 12 }, (_, index) => (index === 9 ? mine.length : 0)),
          by_hazard: ofType.map((item) => {
            const total = mine.filter((row) => row.hazard_code === item.code).length
            return { code: item.code, hazard: item, total, pending: 0, open: total, closed: 0, rejected: 0 }
          }),
          active: mine.filter((row) => ['open', 'pending'].includes(row.status)),
          can_declare: canDeclare,
        },
      })
      return
    }
    if (/\/crises\/?$/.test(url.pathname) && method === 'POST') {
      log.declared.push(body!)
      await route.fulfill({ status: 201, json: crisis })
      return
    }
    if (/\/crises\/?$/.test(url.pathname)) {
      const type = url.searchParams.get('type')
      const status = url.searchParams.get('status')
      const shown = (!type || crisis.type === type)
        && (!status || crisis.status === status)
        && (!url.searchParams.get('decided') || crisis.decided_at !== null)
      await route.fulfill({ json: { items: shown ? [crisis] : [], page: 1, per_page: 25, total: shown ? 1 : 0, pages: 1 } })
      return
    }
    const decision = url.pathname.match(/\/(approve|reject)$/)?.[1]
    if (decision) {
      log.decisions.push([decision, body])
      const note = (body as { note?: string | null } | null)?.note ?? null
      Object.assign(crisis, {
        status: decision === 'approve' ? 'open' : 'rejected',
        decided_by: 'Test User',
        decided_at: '2026-10-21T05:30:00Z',
        decision_note: note,
        approval_can: { approve: false, reject: false },
      })
      crisis.history.push({ action: decision === 'approve' ? 'approved' : 'rejected', note, user: 'Test User', at: '2026-10-21T05:30:00Z' })
    }
    if (url.pathname.endsWith('/close')) {
      log.closed.push(body)
      Object.assign(crisis, { status: 'closed', closed_at: '2026-10-21T08:00:00Z', closed_by: 'Test User', closing_note: (body as { note?: string })?.note ?? null })
      crisis.history.push({ action: 'closed', note: crisis.closing_note, user: 'Test User', at: '2026-10-21T08:00:00Z' })
    }
    if (method === 'PUT' && /\/crises\/\d+$/.test(url.pathname)) {
      log.updates.push(body!)
      const radius = body!.radius_m as number
      const changed = radius !== crisis.radius_m ? `Radius: ${crisis.radius_m / 1000} km → ${radius / 1000} km. ` : ''
      Object.assign(crisis, { radius_m: radius })
      crisis.history.push({ action: 'updated', note: `${changed}${body!.note as string}`, user: 'Test User', at: '2026-10-21T06:30:00Z' })
    }
    if (url.pathname.endsWith('/notes')) {
      log.notes.push(body)
      crisis.history.push({ action: 'note', note: (body as { note: string }).note, user: 'Test User', at: '2026-10-21T06:00:00Z' })
    }
    await route.fulfill({ json: crisis })
  })
  const playbook = structuredClone(PLAYBOOK)
  await page.route(/\/api\/ra\/playbook/, async (route) => {
    const url = new URL(route.request().url())
    if (route.request().method() === 'PUT') {
      const code = url.pathname.split('/').pop()!
      const body = route.request().postDataJSON() as { steps: { phase: 'immediate' | 'stabilise' | 'recover', text: string }[] }
      log.playbook.push([code, body])
      const entry = playbook.find((item) => item.code === code)!
      entry.reviewed = true
      entry.updated_by = 'Test User'
      entry.updated_at = '2026-10-21T05:00:00Z' as never
      entry.steps = { immediate: [], stabilise: [], recover: [] } as never
      for (const step of body.steps) (entry.steps[step.phase] as string[]).push(step.text)
      await route.fulfill({ json: entry })
      return
    }
    await route.fulfill({ json: { items: playbook, can_edit: canDeclare } })
  })
  return log
}

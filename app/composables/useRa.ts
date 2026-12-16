import type { InjectionKey } from 'vue'

export interface RaHazard {
  code: string
  no: number
  short_name: string
  name: string
}

export interface RaCategory {
  code: string
  name: string
  label: string
  hazards: RaHazard[]
}

export interface RaGuide {
  rating: number
  label: string | null
  guidance: string
}

/** A sign-off step as RA configuration sets it, in approval order, with a title (`label`,
 *  "Prepared by Location Incident Coordinator (LIC)") and a short name (`title`, "LIC") like
 *  SCCA's. `role` repeats `code`. */
export interface RaSignoffStep {
  code: RaSignoffRole
  role?: RaSignoffRole
  label: string
  title: string
  mandatory: boolean
  signer_mode: RaSignerMode
  signer_roles: string[]
  /** Its box on the Excel report (1–4, RA Branch 1–3), or null when it is not on the form. */
  report_box: number | null
  /** always, or building_pending: signs only an RA whose building is new and waiting. */
  condition?: RaStepCondition
  /** The signer of this step comments on every tab, not only Sign-off (as SCCA's); the live
   *  setting of RA configuration > Sign-off steps overrides it. */
  comments_all_tabs?: boolean
}

export interface RaFormula {
  code: string
  kind: RaKind
  name: string
  renewal_months: number
  status?: 'draft' | 'active' | 'retired'
  /** The rating inputs of this kind, in questionnaire order. */
  inputs: RaRatingField[]
  signoff_roles: RaSignoffRole[]
  signoff_steps?: RaSignoffStep[]
  levels: RaLevel[]
  signoff_statement_en?: string | null
  risk_summary_note_en?: string | null
  /** The building approver card on an RA whose building waits for approval. */
  building_pending_note_en?: string | null
  /** The help line under Existing mitigation measures (Statements and notes). */
  mitigation_note_en?: string | null
  /** The Details tab's side card "How RA works": one step per line, shown as a numbered list. */
  how_ra_works_en?: string | null
  hazard_intro?: string | null
  type_description?: string | null
  categories: RaCategory[]
  guides: Record<RaGuideScale, RaGuide[]>
  matrix: { probability: number, impact: number, level: RaLevel }[]
  mitigation_examples: { area: string, example: string }[]
}

export type RaRatingInputs = Record<RaRatingField, RaRatingValue>

export interface RaRatingTexts {
  mitigation: string | null
  action_plan: string | null
}

/** The years a hazard's past occurrences were reviewed over, both included. Empty: the last 10. */
export interface RaReviewYears {
  review_from_year: number | null
  review_to_year: number | null
}

export interface RaRating extends RaRatingInputs, RaRatingTexts, RaReviewYears {
  code: string
  result: RaHazardResult
  issues: RaIssue[]
  warnings: RaIssue[]
}

export interface RaHeatMapCell {
  probability: number
  impact: number
  level: RaLevel
  hazards: string[]
}

export type RaLevelCounts = Record<RaLevel | 'not_applicable' | 'unrated', number>

/** `gross` is missing for RA Branch, which rates one (residual) risk. */
export interface RaSummary {
  total: number
  rated: number
  complete: boolean
  counts: { gross?: RaLevelCounts, residual: RaLevelCounts }
  highest_gross_level: RaLevel | null
  highest_residual_level: RaLevel | null
  heat_maps: { gross?: RaHeatMapCell[], residual: RaHeatMapCell[] }
}

export interface RaContact {
  kind: RaContactKind
  seq?: number
  name: string
  phone: string | null
  group_name: string | null
  floor: string | null
  address: string | null
  /** The OpenStreetMap element it came from ("node/123"), for a nearby place used. */
  osm_ref?: string | null
}

export interface RaUserRef {
  id: number
  name: string | null
  email: string | null
  job_title: string | null
  /** From the user directory search only. */
  mobile_phone?: string | null
}

/** Assigning a signer (draft only). Approvals go through raApi.approve. */
export interface RaSignoffInput {
  role: RaSignoffRole
  signer_id?: number | null
}

export interface RaSignoff {
  role: RaSignoffRole
  signer: RaUserRef | null
  /** The signer's name as assigned (older sign-offs may have a name without a signer). */
  name: string | null
  designation: string | null
  /** The signer's sub-directorate, copied from their profile when they were picked. */
  sub_directorate?: string | null
  signed_on: string | null
  approved_at: string | null
  approved_by: string | null
  comment: string | null
  /** Approved on the signer's behalf: the evidence (their email or memo). */
  evidence?: RaAttachmentRef | null
}

/** A file kept with an RA: the evidence of an approval on the signer's behalf. */
export interface RaAttachmentRef {
  id: number
  filename: string
  size: number
  url: string
}

/** The RA's tabs a review comment can be on (as SCCA's comment tabs). */
export type RaCommentTab = 'details' | 'hazards' | 'summary' | 'signoff'

/** A review comment on one tab, written while the RA was in approval; kept after a rejection. */
export interface RaComment {
  id: number
  tab: RaCommentTab
  body: string
  author: string | null
  /** The step the author signs (the current step for a tab only it comments on), or `admin`. */
  author_role: string | null
  created_at: string
}

export interface RaSignoffEvent {
  /** `reassigned`: BCM changed the signer of the waiting step. `accepted`: the assessor accepted
   *  a return for revision. `returned` with a role is a rejection; without one, BCM's reopen of
   *  a final RA (raIsReopen). */
  action: 'submitted' | 'approved' | 'returned' | 'accepted' | 'reassigned'
  role: RaSignoffRole | null
  /** Who acted (BCM, for an approval on behalf or a signer change). */
  user: string | null
  comment: string | null
  at: string
  /** An approval BCM gave for `for_user`, with the evidence in `attachment`. */
  on_behalf?: boolean
  /** The signer approved for, or the signer the step was taken from. */
  for_user?: string | null
  /** The new signer of a `reassigned` step. */
  to_user?: string | null
  attachment?: RaAttachmentRef | null
}

export interface RaWorkflow {
  status: RaStatus
  current_signoff_role: RaSignoffRole | null
  awaiting_signer: RaUserRef | null
  /** The waiting step when it is the LIC or LICOM step, and its number in the sign-off list. */
  awaiting_step_team?: { kind: 'lic' | 'licom', number: number } | null
  can_edit: boolean
  can_submit: boolean
  /** The assessment window or exception it was started under, or null. */
  window?: RaWindowState | null
  /** False while the building stops it being submitted (inactive, rejected, or new and waiting
   *  for approval without a building approver step in its version); why in location_problem. */
  location_approved?: boolean
  location_problem?: string | null
  /** The steps that sign this RA, in order (the building approver only while its building is
   *  new and waiting for approval). */
  signoff_step_codes?: string[]
  /** Its building is new and waiting for approval: the building approver signs too. */
  building_pending?: boolean
  can_approve: boolean
  can_return: boolean
  /** BCM (ra.manage): change the signer of the waiting step or approve it on their behalf. */
  can_act_for_signer?: boolean
  submitted_at: string | null
  submitted_by: string | null
  approved_at: string | null
  returned_at: string | null
  returned_by: string | null
  returned_comment: string | null
  /** A returned draft: need_revision until its assessor accepts the return (locked), then
   *  in_revision. */
  revision_state?: RaRevisionState | null
  revision_accepted_at?: string | null
  revision_accepted_by?: string | null
  /** The signed-in user is the assessor of a Need revision RA. */
  can_accept_revision?: boolean
  signoff_history: RaSignoffEvent[]
  /** The tabs the signed-in user may comment on now (none outside approval and none for the
   *  assessor and the LICOM). Optional until the backend that sends it is everywhere. */
  permissions?: { comment_tabs: RaCommentTab[] }
  comments?: RaComment[]
  /** assessor or licom: they read the review comments but don't add them. */
  my_role?: RaMyRole | null
}

export interface RaOccupant {
  seq?: number
  /** Picked from the division list: the name and MTD follow the division. */
  division_id?: number | null
  /** The division's critical rating (read only). */
  critical_rating?: string | null
  floor: string | null
  directorate: string | null
  unit_name: string
  company: string | null
  employee_count: number | null
  shift_work: boolean | null
  shift_times: string | null
  mtd: string | null
  has_bcp: boolean | null
  alternate_site: boolean | null
  remarks: string | null
}

export interface RaOccupantSummary {
  units: number
  employees: number
  with_bcp: number
  with_alternate_site: number
}

export interface RaRecoveryTeamMember {
  seq?: number
  team: RaRecoveryTeam
  role: string | null
  name: string
  mobile: string | null
  home_phone: string | null
  /** The BCM Tools user picked as the name; the name text is kept either way. */
  user_id?: number | null
}

export interface RaCallTreeEntry {
  seq?: number
  level: RaCallTreeLevel
  caller: string | null
  contact_name: string
  division: string | null
  mobile: string | null
  home_phone: string | null
  /** The BCM Tools user picked as the contact; the contact text is kept either way. */
  user_id?: number | null
}

export interface RaLocationRef {
  id: number
  /** The building's permanent ID: HO-0001 (head office) or BR-0001 (branch). */
  code?: string | null
  kind: RaKind
  name: string
  region: string | null
  /** A branch's area (the Group of its region) in the Network organisation. */
  area?: string | null
  /** A branch's own description of its region (free text, below its name on the form). */
  region_description?: string | null
  /** The organization it belongs to (the user master's HR fields), as SCCA's application
   *  owner. A branch's Directorate and Sub Directorate follow its region. */
  directorate?: string | null
  sub_directorate?: string | null
  /** Its Group (the user master's `org_group`); a branch's is its area. */
  org_group?: string | null
  /** Its Organization level (the user master's `org_level`). */
  org_level?: string | null
  division?: string | null
  department?: string | null
}

/** Directorates, sub directorates, groups, divisions and departments (building form, Monitoring);
 *  the building form also gets the organization levels. */
export interface RaOrgValues {
  directorates: string[]
  sub_directorates: string[]
  groups: string[]
  levels?: string[]
  divisions: string[]
  departments: string[]
}

/** A map pin (WGS 84). */
export interface RaPin {
  lat: number
  lng: number
}

export interface RaMapMarker extends RaPin {
  id: number
  label: string
  /** Pin colour: the latest highest residual level, "na", or "none" without an assessment. */
  level?: RaLevel | 'na' | 'none' | null
  /** A head office building (pin), a branch (square), a disaster point (siren), or a BMKG
   *  earthquake (rings). */
  variant?: 'location' | 'branch' | 'crisis' | 'quake'
  /** A disaster waiting for approval: its point is orange. */
  pending?: boolean
  /** A building or branch waiting for approval (new, or to deactivate), rejected, or
   *  inactive: a badge on its marker. */
  approval?: RaPinApproval | null
  /** Not in service (inactive, new and waiting for approval, or rejected): the marker is
   *  faded. */
  outOfService?: boolean
  /** An earthquake of magnitude 6.0 or more: its marker is red (orange below). */
  strong?: boolean
}

export interface RaMapCircle extends RaPin {
  id: number
  radiusM: number
  active?: boolean
  /** A disaster's affected area (error colour) rather than a distance ring. */
  crisis?: boolean
  /** A disaster waiting for approval: its area is orange and dashed. */
  pending?: boolean
  /** A BMKG earthquake's alert radius: orange and dotted. */
  quake?: boolean
}

/** An emergency contact linked to a nearby place: its own icon per kind, and a popup with its
 *  name, phone and distance from the building. */
export interface RaContactPin extends RaPin {
  id: string
  kind: 'police' | 'hospital' | 'fire_station'
  label: string
  phone: string
  distanceKm: number | null
}

/** A WAQI air quality station: a dot with its AQI in its band's colour, and its area. */
export interface RaMapStation extends RaPin {
  id: number
  label: string
  aqi: number | null
  band: RaWaqiBand | null
  radiusM: number
  active?: boolean
}

/** A place GDELT's disaster news mentions: a dot with its number of articles and, when
 *  selected, the radius within which buildings are listed. */
export interface RaMapNews extends RaPin {
  id: string
  label: string
  count: number
  radiusM: number
  /** News of an incident hazard: an amber square. */
  incident?: boolean
  active?: boolean
}

/** A fire hotspot NASA FIRMS detected: a small dot, red when a building is within the radius. */
export interface RaMapHotspot extends RaPin {
  id: number
  label: string
  near: boolean
  active?: boolean
}

/** A GDACS disaster alert: its event type's letters in its alert level's colour and, when
 *  selected, the radius within which buildings are listed. */
export interface RaMapAlert extends RaPin {
  id: number
  label: string
  type: string
  level: RaGdacsLevel
  radiusM: number
  active?: boolean
}

/** An area the map's view fits: outlines as [[lat, lon], ...] rings, or just points. */
export interface RaMapFocus {
  polygons: [number, number][][]
  points?: [number, number][]
}

/** A polygon area on the map: a BMKG weather warning. Each polygon as [[lat, lon], ...]. */
export interface RaMapArea {
  id: string
  label: string
  polygons: [number, number][][]
  active?: boolean
}

/** A pinned building or branch on the location map. */
export interface RaPlace {
  id: number
  kind: RaKind
  name: string
  region: string | null
  address: string | null
  latitude: number
  longitude: number
}

export interface RaMapPlace extends RaPlace {
  /** The building's own switch. */
  is_active?: boolean
  /** Active and approved (a deactivation waiting still counts): see raInService. */
  in_service?: boolean
  latest: { id: number, ref_no: string | null, period_year: number, status: RaStatus, highest_residual_level: RaLevel | null, can_open?: boolean } | null
  /** Where its four-eyes approval stands: a new building waiting (pending, register), a
   *  deactivation waiting (pending, deactivate), rejected or approved. */
  approval?: { status: 'pending' | 'approved' | 'rejected', action: 'register' | 'deactivate' | null } | null
}

export interface RaHazardRef {
  code: string
  no: number | null
  short_name: string
  name: string
  category: { code: string, label: string } | null
}

/** pending: declared, waiting for someone else's approval; rejected: not confirmed. */
export type RaCrisisStatus = 'pending' | 'open' | 'closed' | 'rejected'

/** Every hazard is a disaster or an incident (Administration › RA configuration › Disaster or
 *  incident); each has its own menu: Monitoring, Manage, Approval. */
export type RaCrisisType = 'disaster' | 'incident'

/** GET /api/ra/hazard-types: each hazard's type and its default. */
export interface RaHazardTypes {
  items: (RaHazardRef & { type: RaCrisisType, default_type: RaCrisisType })[]
  updated_at: string | null
  updated_by: string | null
  can_edit: boolean
}

/** Disaster (or Incident) › Monitoring, for one year. */
export interface RaCrisisMonitoring {
  type: RaCrisisType
  year: number
  years: number[]
  counts: { total: number, pending: number, open: number, closed: number, rejected: number, open_now: number, pending_now: number }
  affected_now: number
  by_month: number[]
  by_hazard: { code: string, hazard: RaHazardRef, total: number, pending: number, open: number, closed: number, rejected: number }[]
  active: RaCrisisSummary[]
  can_declare: boolean
}

/** What the current user can do with a pending approval (building or disaster). */
export interface RaApprovalCan {
  approve: boolean
  reject: boolean
  withdraw?: boolean
  resubmit?: boolean
  /** The current user asked for it, so someone else decides. */
  own?: boolean
}
export type RaPlaybookPhase = 'immediate' | 'stabilise' | 'recover'

export interface RaPlaybookSteps {
  reviewed: boolean
  steps: Record<RaPlaybookPhase, string[]>
  updated_at: string | null
  updated_by: string | null
}

/** A hazard's guidebook steps, with its type (each type has its own guidebook). */
export type RaPlaybookEntry = RaHazardRef & RaPlaybookSteps & { type: RaCrisisType }

export interface RaCrisisSummary {
  id: number
  type: RaCrisisType
  ref_no: string
  hazard_code: string
  hazard: RaHazardRef
  location: { id: number, kind: RaKind, name: string } | null
  latitude: number
  longitude: number
  radius_m: number
  description: string | null
  started_at: string
  status: RaCrisisStatus
  closed_at: string | null
  affected_count: number
  declared_by: string | null
  approval_can?: RaApprovalCan
  decided_by?: string | null
  decided_at?: string | null
  decision_note?: string | null
  /** The BMKG earthquake it was declared from. */
  earthquake?: { id: number, magnitude: number, occurred_at: string, region: string | null, source: string } | null
}

/** An earthquake from BMKG's open data, kept when it is of magnitude 5.0 or more or felt. */
export interface RaEarthquake {
  id: number
  occurred_at: string
  magnitude: number
  depth_km: number | null
  latitude: number
  longitude: number
  /** BMKG's Wilayah: where the epicentre is. */
  region: string | null
  /** BMKG's Potensi: shown as Tsunami, or as Potential for the latest earthquake (autogempa,
   *  the one with a shakemap), whose Potensi may be e.g. felt and to be passed on to the public. */
  tsunami: string | null
  /** BMKG's Dirasakan: where it was felt, e.g. "IV Bogor, III Jakarta". */
  felt: string | null
  is_felt: boolean
  shakemap_url: string | null
  feeds: string[]
  alerted_at: string | null
  /** How far it may be felt, from its magnitude: e^(M / 1.01 - 0.13) km. */
  alert_radius_km: number
  /** Active buildings and branches with a pin within the alert radius, nearest first. */
  nearby: { location: RaPlace, distance_m: number }[]
  incidents: { id: number, ref_no: string, status: RaCrisisStatus }[]
}

/** The BMKG feed's status (Sites configuration > Earthquakes). */
export interface RaBmkgStatus {
  enabled: boolean
  min_magnitude: number
  polled_at: string | null
  poll_error: string | null
  /** No good poll in the last 30 minutes. */
  stale: boolean
}

export interface RaEarthquakeList extends RaBmkgStatus {
  items: RaEarthquake[]
  days: number
  /** Must be shown with the data (BMKG's terms). */
  source: string
  source_url: string
  /** The RA hazard for an earthquake (Gempa Bumi). */
  hazard_code: string
  can_declare: boolean
}

export interface RaCrisisPlace {
  location: RaPlace
  distance_m: number
  assessment: {
    id: number
    kind: RaKind
    ref_no: string | null
    period_year: number
    status: RaStatus
    /** The user may open it: a link, else plain text. */
    can_open?: boolean
    rating: {
      gross_level: RaLevel | null
      residual_probability: number | null
      residual_impact: number | null
      residual_level: RaLevel | null
      mitigation: string | null
      action_plan: string | null
    } | null
  } | null
  contacts: RaContact[]
  call_tree: RaCallTreeEntry[]
  recovery_team: RaRecoveryTeamMember[]
  alternates: { location: RaPlace, distance_m: number }[]
}

export interface RaCrisis extends RaCrisisSummary {
  closing_note: string | null
  closed_by: string | null
  updated_at: string
  can_manage: boolean
  can_delete: boolean
  playbook: RaPlaybookSteps
  affected: RaCrisisPlace[]
  history: { action: 'declared' | 'approved' | 'rejected' | 'updated' | 'note' | 'closed' | 'reopened', note: string | null, user: string | null, at: string }[]
}

export interface RaMapData {
  places: RaMapPlace[]
  unpinned: Record<RaKind, number>
  crises: RaCrisisSummary[]
  can_declare: boolean
  /** The types the user may declare (`sites.disaster.declare`, `sites.incident.declare`). */
  declare_types?: RaCrisisType[]
}

export interface RaCrisisInput {
  /** Declaring from the Disaster or Incident menu: the hazard must be of it. */
  type?: RaCrisisType
  hazard_code?: string
  location_id?: number | null
  latitude?: number | null
  longitude?: number | null
  radius_m?: number
  started_at?: string
  description?: string | null
  note?: string | null
  /** Declaring only: the BMKG earthquake it is declared from. */
  earthquake_id?: number | null
}

export interface RaMapSettings {
  tile_url: string
  attribution: string
  max_zoom: number
  /** WAQI's air quality stations can be shown (the backend has a WAQI token). */
  waqi_enabled: boolean
}

export type RaWaqiBand = 'good' | 'moderate' | 'sensitive' | 'unhealthy' | 'very_unhealthy' | 'hazardous'

/** A WAQI station over the buildings (`GET /api/ra/waqi`), read live, never stored. */
export interface RaWaqiStation {
  id: number
  name: string | null
  latitude: number
  longitude: number
  /** Null when the station shows no reading. */
  aqi: number | null
  band: { code: RaWaqiBand, label: string } | null
  measured_at: string | null
  /** A building in its area is affected (its AQI is the limit or more). */
  affected: boolean
  /** The buildings in its area that go with it (their nearest station), the nearest first. */
  places: { id: number, distance_km: number }[]
}

export interface RaWaqiReport {
  enabled: boolean
  radius_km: number
  threshold: number
  read_at: string
  source: string
  source_url: string
  message: string | null
  /** The area read (Jakarta by default), its box south, west, north, east. */
  area: { code: string, label: string, bounds: [number, number, number, number] }
  /** The areas to pick from. */
  areas: { code: string, label: string }[]
  /** The worst first, those without a reading last. */
  stations: RaWaqiStation[]
  /** Each building in a station's area, the worst first. */
  places: { location_id: number, station_id: number, distance_km: number, aqi: number, affected: boolean }[]
}

/** One WAQI station as it is now (`GET /api/ra/waqi/stations/{uid}`), never stored. */
export interface RaWaqiStationDetail {
  enabled: boolean
  message: string | null
  station: {
    id: number
    name: string | null
    url: string | null
    widget_city: string | null
    latitude: number | null
    longitude: number | null
  } | null
  aqi?: number | null
  band?: { code: RaWaqiBand, label: string } | null
  dominant?: string | null
  pollutants?: { code: string, label: string, value: number }[]
  read_at?: string | null
  attributions?: { name: string, url: string | null }[]
}

export interface RaLocation extends RaLocationRef {
  address: string | null
  province?: string | null
  city?: string | null
  district?: string | null
  zip_code?: string | null
  /** The codes of the places picked from the region list; null for typed names. */
  province_code?: string | null
  regency_code?: string | null
  district_code?: string | null
  /** How many people the building can hold on site. */
  onsite_capacity?: number | null
  /** How many evacuees from other buildings it can receive; null is not set (receives nobody). */
  evacuee_allowance?: number | null
  /** The building has a Hyspace, then on which floor and for how many people. */
  hyspace_available?: boolean
  hyspace_floor?: string | null
  hyspace_capacity?: number | null
  /** The occupants' employees (null without occupants). */
  onsite_employees?: number | null
  latitude: number | null
  longitude: number | null
  /** The building's own switch (a new building waiting for approval is active here). */
  is_active: boolean
  /** Active and approved (a deactivation waiting still counts): see raInService. */
  in_service?: boolean
  /** A new RA can be made for it: active and not rejected (a new building waiting for
   *  approval can, and signs with the building approver). */
  assessable?: boolean
  /** Four-eyes approval: a new building and its deactivation wait for someone else. */
  approval?: RaLocationApproval
  approval_can?: RaApprovalCan
  assessment_count: number
  latest_assessment: RaAssessmentSummary | null
  /** Its last final RA: Annual review renews it. */
  final_assessment?: RaAssessmentSummary | null
  updated_at: string
}

export type RaLocationApprovalStatus = 'pending' | 'approved' | 'rejected'

export interface RaLocationApproval {
  status: RaLocationApprovalStatus
  /** What waits: a new building (register) or making it inactive (deactivate). */
  action: 'register' | 'deactivate' | null
  requested_by: string | null
  requested_at: string | null
  decided_by: string | null
  decided_at: string | null
  note: string | null
}

/** A location with its building profile, shared by all of its RA cycles. */
export interface RaLocationDetail extends RaLocation {
  can_delete: boolean
  assessments: RaAssessmentSummary[]
  contacts: RaContact[]
  occupants: RaOccupant[]
  occupant_summary: RaOccupantSummary
  recovery_team: RaRecoveryTeamMember[]
  call_tree: RaCallTreeEntry[]
  created_by: string | null
  updated_by: string | null
}

export interface RaAssessmentFields {
  period_year: number
  assessment_date: string
  due_date: string | null
  /** Why the RA is made (left out on a new RA: Annual review or New building, whichever fits). */
  reason?: RaReason | null
  lic_phone: string | null
  licom_phone: string | null
}

/** The location incident team as sent: a user from the directory each (names come from it). */
export interface RaTeamInput {
  lic_user_id?: number
  licom_user_id?: number
}

export interface RaAssessmentSummary {
  id: number
  ref_no: string | null
  period_year: number
  assessment_date: string | null
  due_date: string | null
  reason?: RaReason | null
  location: RaLocationRef
  rated_count: number
  hazard_count: number
  highest_gross_level: RaLevel | null
  highest_residual_level: RaLevel | null
  is_complete: boolean
  status: RaStatus
  current_signoff_role: RaSignoffRole | null
  /** Who signs the current step, e.g. "Location Incident Coordinator (LIC)". */
  current_step_title?: string | null
  /** Its short name ("LIC"), as the tables show the step. */
  current_step_short?: string | null
  is_returned: boolean
  revision_state?: RaRevisionState | null
  approved_at?: string | null
  /** An approved RA's renewal date (its due date, or a year after it was assessed). */
  renewal_date?: string | null
  created_by: string | null
  updated_at: string
  /** The user may open it (its assessor, LICOM, signers, BCM, or a directorate view). */
  can_open?: boolean
  /** The final RA an Annual review renews. */
  renewal_of?: RaRenewalRef | null
  /** Brought in by Administration › RA migration. */
  migrated?: boolean
  /** Manage only. The user's part in it, as SCCA's My role. */
  my_role?: RaMyRole | null
  /** Manage only. What to do next, in a few words. */
  next_step?: string | null
}

/** assessor (its creator, the LIC), licom, or directorate (a generated annual review the
 *  access scope shows read-only). */
export type RaMyRole = 'assessor' | 'licom' | 'directorate'

export interface RaRenewalRef {
  id: number
  ref_no: string | null
  status: RaStatus
  can_open: boolean
}

export interface RaAssessment extends RaAssessmentFields, RaWorkflow {
  id: number
  ref_no: string | null
  kind: RaKind
  formula_version: string
  /** The active configuration version of its kind; a draft on an older one can move to it. */
  latest_version?: string | null
  can_move_version?: boolean
  can_delete: boolean
  /** The LIC and LICOM: picked users (null on assessments from before), names as stored. */
  lic_user: RaUserRef | null
  lic_name: string | null
  licom_user: RaUserRef | null
  licom_name: string | null
  /** The viewer made the RA: only they pick the LICOM (an older backend leaves it out). */
  is_assessor?: boolean
  /** Why the LICOM can't stay: they are the assessor (a draft from before the rule). */
  licom_problem?: string | null
  /** A draft's date outside 1 January of this year to today: shown on the field, stops Submit. */
  assessment_date_problem?: string | null
  location: RaLocationRef & {
    address: string | null
    latitude: number | null
    longitude: number | null
    is_active: boolean
  }
  ratings: RaRating[]
  summary: RaSummary
  signoffs: RaSignoff[]
  /** Brought in by Administration › RA migration, else null. */
  migrated?: { at: string, approved_outside_on: string | null, workbook: RaAttachmentRef | null } | null
  is_complete: boolean
  calculated_at: string | null
  created_by: string | null
  updated_by: string | null
  created_at: string
  updated_at: string
}

export interface RaListQuery {
  kind: RaKind
  q?: string
  location_id?: number
  year?: number
  level?: RaLevel
  reason?: RaReason
  status?: RaStatus
  /** Manage's Status filter: a draft never rejected, Need revision or In revision. */
  state?: 'draft' | RaRevisionState
  awaiting?: 'me'
  /** Manage. The RAs the user is the assessor or LICOM of, and the generated annual reviews
   *  their access scope opens. */
  mine?: '1'
  page: number
  per_page: number
  /** Manage: the column to sort by (any column, as SCCA's), and its direction. */
  sort?: string
  dir?: 'asc' | 'desc'
}

export interface RaPage<T> {
  items: T[]
  page: number
  per_page: number
  total: number
  pages: number
}

export type RaRatingUpdate = { code: string } & Partial<RaRatingInputs & RaRatingTexts & RaReviewYears>
export type RaAssessmentUpdate = Partial<RaAssessmentFields> & RaTeamInput & { signoffs?: RaSignoffInput[] }
export type RaAssessmentCreate = Partial<RaAssessmentFields> & RaTeamInput & {
  location_id: number
  period_year: number
  assessment_date: string
  copy_from_id?: number | null
}
/** RA › New with the reason New building: the building and its profile, saved with the RA. */
export type RaNewBuildingAssessmentCreate = Omit<RaAssessmentCreate, 'location_id' | 'copy_from_id' | 'reason'> & {
  location: RaLocationInput
  contacts: RaContact[]
  occupants: Omit<RaOccupant, 'seq' | 'critical_rating'>[]
  recovery_team: Record<string, string | number | null>[]
  call_tree: Record<string, string | number | null>[]
}
export interface RaLocationInput {
  /** On create only. */
  kind?: RaKind
  name?: string
  address?: string | null
  province?: string | null
  city?: string | null
  district?: string | null
  zip_code?: string | null
  province_code?: string | null
  regency_code?: string | null
  district_code?: string | null
  onsite_capacity?: number | null
  evacuee_allowance?: number | null
  /** With true, the Hyspace floor and capacity are required; with false they are cleared. */
  hyspace_available?: boolean
  hyspace_floor?: string | null
  hyspace_capacity?: number | null
  region?: string | null
  area?: string | null
  region_description?: string | null
  directorate?: string | null
  sub_directorate?: string | null
  org_group?: string | null
  org_level?: string | null
  division?: string | null
  department?: string | null
  latitude?: number | null
  longitude?: number | null
  is_active?: boolean
}

const BASE = '/api/ra/assessments'
const LOCATIONS = '/api/ra/locations'

export const raDirtyKey: InjectionKey<Ref<boolean>> = Symbol('ra-dirty')
/** True while the open tab's form saves; the record page's Save button (top bar) shows it. */
export const raSavingKey: InjectionKey<Ref<boolean>> = Symbol('ra-saving')

export function useRaDirty() {
  return inject(raDirtyKey, undefined)
}

export function useRaSaving() {
  return inject(raSavingKey, undefined)
}

/** The kind a page works on when the route doesn't say it: a location's own kind on its
 *  profile (/locations/12), or the type chosen when adding a location. */
export const raKindKey: InjectionKey<Ref<RaKind | null>> = Symbol('ra-kind')

/** RA or RA Branch: the kind provided by an enclosing page (`raKindKey`), otherwise the route
 *  (`/ra/…` or `/ra-branch/…`). */
export function useRaModule() {
  const route = useRoute()
  const provided = inject(raKindKey, null)
  return computed(() => {
    const kind = provided?.value
    if (kind) return RA_MODULES[kind]
    return route.path === '/ra-branch' || route.path.startsWith('/ra-branch/')
      ? RA_MODULES.branch
      : RA_MODULES.head_office
  })
}

/** The kinds (head office, branch) the user holds `level` on: RA (ra.*) and RA Branch
 *  (ra_branch.*) are granted separately. */
export function useRaKinds(level: 'access' | 'edit' | 'manage' = 'access') {
  const { can } = useAuth()
  return computed(() => (Object.keys(RA_MODULES) as RaKind[]).filter((kind) => can(RA_MODULES[kind].perm[level])))
}

/** The kinds the Location module shows the user: every kind with its own permission
 *  (`sites.access`), otherwise the RA sides they hold (`useRaKinds`). */
export function useLocationKinds() {
  const { can } = useAuth()
  const raKinds = useRaKinds()
  return computed(() => can('sites.access') ? (Object.keys(RA_MODULES) as RaKind[]) : raKinds.value)
}

/** Whether the user may open the RAs of a kind: the Location module shows RA references to
 *  people without RA access, as plain text. */
/** Whether the user may open an RA. Its side's access, and the API's `can_open` when the
 *  record carries it (its assessor, LICOM, signers and BCM, as SCCA's). */
export function useCanOpenRa() {
  const { can } = useAuth()
  return (kind: RaKind | string, record?: { can_open?: boolean } | null) =>
    can(RA_MODULES[kind as RaKind]?.perm.access ?? 'ra.access') && record?.can_open !== false
}

/** Tile server for the maps, set per environment on the backend. */
export function useRaMapSettings() {
  return useFetch<RaMapSettings>('/api/ra/map-settings', {
    key: 'ra-map-settings',
    getCachedData: (key, nuxtApp) => nuxtApp.payload.data[key],
  })
}

/** The location's pin, or null without coordinates. */
export function raPin(location: { latitude?: number | null, longitude?: number | null } | null | undefined): RaPin | null {
  if (typeof location?.latitude !== 'number' || typeof location.longitude !== 'number') return null
  return { lat: Number(location.latitude), lng: Number(location.longitude) }
}

/** The active configuration of a kind or, with `version`, the version an assessment was
 *  created on (assessments keep their version). */
export function useRaFormula(kind: MaybeRefOrGetter<RaKind>, version?: MaybeRefOrGetter<string | null | undefined>) {
  return useFetch<RaFormula>('/api/ra/formula', {
    key: computed(() => `ra-formula-${toValue(kind)}-${toValue(version) ?? 'active'}`),
    // Version codes are numbered per kind (RA and RA Branch can both have V.4).
    query: computed(() => (toValue(version) ? { version: toValue(version), kind: toValue(kind) } : { kind: toValue(kind) })),
    getCachedData: (key, nuxtApp) => nuxtApp.payload.data[key],
  })
}

/** Head office building and branch, with the description RA configuration gives each. */
export interface RaBuildingType {
  kind: RaKind
  label: string
  description: string | null
}

export function useRaBuildingTypes() {
  return useFetch<{ items: RaBuildingType[] }>('/api/ra/building-types', { key: 'ra-building-types' })
}

/** A division (unit) working in buildings, with its MTD band and critical rating. */
export interface RaDivision {
  id: number
  name: string
  /** Its directorate (BCM, Dec 2026); null on a division from before, until it is edited. */
  directorate?: string | null
  mtd: string
  critical_rating: string
  is_active: boolean
  used_by?: number
}

export type RaDivisionInput = Pick<RaDivision, 'name' | 'mtd' | 'critical_rating'> & { directorate: string }

/** The divisions a module's buildings pick from: its active RA configuration's. */
/**
 * The divisions a building's units are picked from (the active ones of the module's active RA
 * configuration). RaOccupantsTab reads it again (`refreshNuxtData`) each time it opens the
 * Add / Edit division dialog: kept from the first read, a list that was empty or failed then
 * stayed empty for the rest of the session.
 */
export function useRaDivisions(kind: MaybeRefOrGetter<RaKind>) {
  return useFetch<{ items: RaDivision[] }>('/api/ra/divisions', {
    key: computed(() => `ra-divisions-${toValue(kind)}`),
    query: computed(() => ({ kind: toValue(kind) })),
    default: () => ({ items: [] }),
  })
}

/** Lookups derived from the formula: hazards by code, the risk matrix, guides per scale. */
export function useRaFormulaIndex(formula: MaybeRefOrGetter<RaFormula | null | undefined>) {
  const hazards = computed(() => {
    const map = new Map<string, RaHazard & { category: RaCategory }>()
    for (const category of toValue(formula)?.categories ?? []) {
      for (const hazard of category.hazards) map.set(hazard.code, { ...hazard, category })
    }
    return map
  })
  const matrix = computed(() => {
    const map = new Map<string, RaLevel>()
    for (const cell of toValue(formula)?.matrix ?? []) map.set(`${cell.probability}-${cell.impact}`, cell.level)
    return map
  })
  return { hazards, matrix }
}

export interface RaLocationRegisterQuery {
  kind: RaKind | 'all'
  q?: string
  region?: string
  province?: string
  /** Active and approved (true), or inactive, new and waiting, or rejected (false). */
  in_service?: boolean
  approval?: RaLocationApprovalStatus
  /** Column to sort by; the newest change first (updated_at desc) by default. */
  sort?: 'name' | 'kind' | 'province' | 'city' | 'district' | 'assessments' | 'updated_at'
  dir?: 'asc' | 'desc'
  page: number
  per_page: number
}

/** The Locations register: buildings and branches together (or one kind), one page at a time. */
export function useRaLocationRegister(query: MaybeRefOrGetter<RaLocationRegisterQuery>) {
  return useFetch<RaPage<RaLocation>>('/api/ra/locations', {
    key: computed(() => `ra-location-register-${JSON.stringify(toValue(query))}`),
    query: computed(() => toValue(query)),
  })
}

export function useRaLocations(query: MaybeRefOrGetter<{ kind: RaKind, q?: string, active?: boolean, assessable?: boolean }>) {
  return useFetch<{ items: RaLocation[] }>('/api/ra/locations', {
    key: computed(() => `ra-locations-${JSON.stringify(toValue(query))}`),
    query: computed(() => toValue(query)),
  })
}

export function useRaAssessments(query: MaybeRefOrGetter<RaListQuery>) {
  return useFetch<RaPage<RaAssessmentSummary>>('/api/ra/assessments', {
    query: computed(() => toValue(query)),
  })
}

export function useRaLocation(id: MaybeRefOrGetter<number>) {
  return useFetch<RaLocationDetail>(() => `${LOCATIONS}/${toValue(id)}`, {
    key: computed(() => `ra-location-${toValue(id)}`),
  })
}

export function useRaAssessment(id: MaybeRefOrGetter<number>) {
  return useFetch<RaAssessment>(() => `/api/ra/assessments/${toValue(id)}`, {
    key: computed(() => `ra-assessment-${toValue(id)}`),
  })
}

export type RaReportFormat = 'pdf' | 'xlsx'

/** The PDF report or the filled official workbook of an assessment. */
export function raReportUrl(id: number, format: RaReportFormat) {
  return `${BASE}/${id}/report.${format}`
}

/** Download a file named by the server (else `fallback`); throws when the server refuses. */
export async function downloadNamed(path: string, fallback: string) {
  const response = await $fetch.raw<Blob>(path, { responseType: 'blob' })
  const disposition = response.headers.get('content-disposition') ?? ''
  const name = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition)?.[1]
  const url = URL.createObjectURL(response._data!)
  const link = document.createElement('a')
  link.href = url
  link.download = name ? decodeURIComponent(name) : fallback
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Download a report as a file named by the server; throws when the server refuses. */
export function downloadRaReport(id: number, format: RaReportFormat) {
  return downloadNamed(raReportUrl(id, format), `RA-${id}.${format}`)
}

export function raImportTemplateUrl(kind: RaKind) {
  return `/api/ra/imports/template?kind=${kind}`
}

/** The empty official workbook of `kind` to fill in and import (Import from Excel). */
export function downloadRaImportTemplate(kind: RaKind) {
  return downloadNamed(raImportTemplateUrl(kind), kind === 'branch' ? 'RAB_Import-template_Cabang.xlsx' : 'RA_Import-template_HO.xlsx')
}

const CRISES = '/api/ra/crises'

export function useRaMap() {
  return useFetch<RaMapData>('/api/ra/map', { key: 'ra-map' })
}

/** BMKG's recent earthquakes (the last `days`), refreshed every 2 minutes while shown. */
export function useRaEarthquakes(days: MaybeRefOrGetter<number> = 7) {
  return useFetch<RaEarthquakeList>('/api/ra/earthquakes', {
    key: computed(() => `ra-earthquakes-${toValue(days)}`),
    query: computed(() => ({ days: toValue(days) })),
  })
}

/** GET /api/ra/outbreaks: WHO's latest Disease Outbreak News about the country (building map). */
export interface RaOutbreakReport {
  enabled: boolean
  synced_at: string | null
  error: string | null
  country: string
  hazard_code: string
  total: number
  /** Items of the years asked for, all of them (the list stops at 200). */
  matching: number
  from_year: number | null
  to_year: number | null
  /** The years the items kept span. */
  first_year: number | null
  last_year: number | null
  items: { id: string, don_id: string | null, title: string, on: string, url: string }[]
  source: string
  source_url: string
}

/** Indonesia's ISPU band of a day's PM2.5 average. */
export type RaIspuBand = 'baik' | 'sedang' | 'tidak_sehat' | 'sangat_tidak_sehat' | 'berbahaya'

/** GET /api/ra/air-quality: the latest PM2.5 near each pinned place, the worst first. */
export interface RaAirQualityReport {
  enabled: boolean
  configured: boolean
  threshold: number
  hazard_code: string
  places: number
  tried_at: string | null
  error: string | null
  items: {
    location_id: number
    station: string | null
    distance_km: number | null
    latest: { value: number, on: string, band: RaIspuBand } | null
    worst: { value: number, on: string } | null
    threshold: number
    days: number
    unhealthy_days: number
    rating: RaRatingValue
    from: string | null
    read_at: string | null
    error: string | null
  }[]
  source: string
  source_url: string
}

/** GET /api/ra/weather-warnings: BMKG's weather early warnings, active or the history. */
export interface RaWeatherWarning {
  id: string
  code: string | null
  event: string | null
  headline: string | null
  description: string | null
  province: string | null
  severity: string | null
  urgency: string | null
  certainty: string | null
  sent_at: string | null
  effective_at: string
  expires_at: string
  active: boolean
  polygons: [number, number][][]
  infographic_url: string | null
  places: { id: number, code: string, kind: RaKind, name: string }[]
}

export interface RaWeatherReport {
  status: 'active' | 'history'
  items: RaWeatherWarning[]
  matching: number
  from_year: number | null
  to_year: number | null
  first_year: number | null
  enabled: boolean
  hazard_code: string
  polled_at: string | null
  poll_error: string | null
  stale: boolean
  rows: number
  over_places: number
  active: number
  source: string
  source_url: string
}

/** GET /api/ra/air-quality/{id}/days: the daily PM2.5 at the place's nearest station. */
export interface RaAirTrend {
  location_id: number
  station: string | null
  distance_km: number | null
  threshold: number
  from_year: number
  to_year: number
  items: { day: string, value: number }[]
}

export function useRaCrises(query: MaybeRefOrGetter<{ type?: RaCrisisType, status?: RaCrisisStatus, decided?: 1, q?: string, page: number, per_page?: number }>) {
  return useFetch<RaPage<RaCrisisSummary>>(CRISES, {
    key: computed(() => `ra-crises-${JSON.stringify(toValue(query))}`),
    query: computed(() => toValue(query)),
  })
}

export function useRaCrisisMonitoring(type: MaybeRefOrGetter<RaCrisisType>, year: MaybeRefOrGetter<number | undefined>) {
  return useFetch<RaCrisisMonitoring>(`${CRISES}/monitoring`, {
    key: computed(() => `ra-crisis-monitoring-${toValue(type)}-${toValue(year) ?? ''}`),
    query: computed(() => ({ type: toValue(type), year: toValue(year) })),
  })
}

/** GET /api/ra/locations/{id}/past-disasters: BNPB's DIBI records in the building's regency
 *  over the window, per hazard, with the suggested Historical of occurrence rating, and the
 *  same from WHO's outbreak news and OpenAQ's air quality. */
export interface RaPastDisasters {
  enabled: boolean
  synced_at: string | null
  city: string | null
  years: number
  from: string
  to: string
  from_year: number
  to_year: number
  /** The first year DIBI records are kept for. */
  held_from: number | null
  regency: string | null
  province: string | null
  hazards: Record<string, { events: number, rating: RaRatingValue, last: string | null, kinds: string[] }>
  /** WHO's Disease Outbreak News about the country in the window, for its hazard (H11). */
  outbreaks?: RaOutbreakSuggestion
  /** PM2.5 at the nearest OpenAQ station, for its hazard (H10). */
  air?: RaAirSuggestion
  /** BMKG's weather warnings over the building, for its hazard (H06). */
  weather?: RaWeatherHistory
  /** GDELT's Indonesian news naming the building's city, per hazard with keywords. */
  gdelt?: RaGdeltHistory
  /** NASA FIRMS's fire hotspots within the radius of the building, for its hazard (H09). */
  firms?: RaFirmsHistory
  /** GDACS's alerts within the radius of the building, per hazard an event type counts for. */
  gdacs?: RaGdacsHistory
  /** Media Cloud's stories naming an incident hazard and the city in their headline, since 2016. */
  mediacloud?: RaMediacloudHistory
  /** The disasters and incidents declared in the Sites app (and BCM Tools' own) that affected the building. */
  sites?: RaSitesHistory
}

export interface RaSitesEventItem {
  ref_no: string
  /** Read from the Sites app, or declared in BCM Tools' own Sites menu. */
  source: 'sites' | 'bcm_tools'
  type: 'disaster' | 'incident'
  status: 'open' | 'closed'
  started_at: string
  closed_at: string | null
  distance_km: number
  /** The radius of the affected area, to 0.1 km. */
  radius_km: number
  /** As stored, at most 500 characters. */
  description: string | null
  magnitude: number | null
  /** Its page in the Sites app. */
  url: string | null
  /** A BCM Tools event: its id. */
  event_id: number | null
}

export interface RaSitesHistory {
  enabled: boolean
  configured: boolean
  read_at: string | null
  tried_at: string | null
  /** The last read failed (the reason is in RA configuration). */
  failed: boolean
  from_year: number
  to_year: number
  /** The radius of the context count (25 km). */
  context_km: number
  source: string
  hazards: Record<string, {
    events: number
    disasters: number
    incidents: number
    rating: RaRatingValue
    last: string | null
    items: RaSitesEventItem[]
    /** Declared within context_km of the building in the same years. */
    nearby: { disasters: number, incidents: number }
  }>
}

export interface RaMediacloudHistory {
  enabled: boolean
  city: string | null
  from_year: number
  to_year: number
  source: string
  source_url: string
  hazards: Record<string, {
    keywords: string[]
    read_at: string | null
    /** The first day the counts cover (1 Jan 2016). */
    held_from: string | null
    /** The last day read: the hazard's history across Indonesia comes in over several runs. */
    read_until?: string | null
    stories: number
    /** Days with a story. */
    days: number
    last: string | null
    items: { url: string, title: string | null, media_name: string | null, published_on: string }[]
  }>
}

export interface RaFirmsHistory {
  enabled: boolean
  hazard_code: string
  radius_km: number
  has_coordinates: boolean
  from_year: number
  to_year: number
  read_at: string | null
  /** The first day the counts cover. */
  held_from: string | null
  read_until: string | null
  hotspots: number
  /** Days (UTC) with a hotspot. */
  days: number
  last: string | null
  /** The strongest fire's radiative power (MW). */
  max_frp: number | null
  items: { day: string, count: number, max_frp: number | null }[]
  source: string
  source_url: string
}

export type RaGdacsLevel = 'Green' | 'Orange' | 'Red'

export interface RaGdacsEvent {
  id: number
  event_type: string
  type_label: string
  hazard_code: string | null
  event_id: number
  name: string | null
  description: string | null
  alert_level: RaGdacsLevel
  severity: string | null
  country: string | null
  lat: number
  lon: number
  from_at: string
  to_at: string
  is_current: boolean
  report_url: string | null
}

export interface RaGdacsHistory {
  enabled: boolean
  radius_km: number
  has_coordinates: boolean
  from_year: number
  to_year: number
  polled_at: string | null
  held_from: string | null
  source: string
  source_url: string
  hazards: Record<string, {
    event_types: string[]
    events: number
    highest: RaGdacsLevel | null
    last: string | null
    items: RaGdacsEvent[]
  }>
}

/** GET /api/ra/firms: NASA FIRMS's fire hotspots on the building map (the last 7 days). */
export interface RaFirmsHotspot {
  id: number
  lat: number
  lon: number
  acquired_at: string
  confidence: 'low' | 'nominal' | 'high'
  /** Fire radiative power (MW). */
  frp: number | null
  source: string
  satellite: string | null
  daynight: 'D' | 'N' | null
  /** Within the radius of a building. */
  near: boolean
}

export interface RaFirmsBuilding {
  id: number
  code: string
  kind: RaKind
  name: string
  count: number
  nearest_km: number
  last: string
  max_frp: number | null
}

export interface RaFirmsReport {
  enabled: boolean
  /** The server has a MAP_KEY. */
  configured: boolean
  polled_at: string | null
  poll_error: string | null
  stale: boolean
  source: string
  source_url: string
  days: number
  radius_km: number
  matching: number
  /** Buildings and branches with a hotspot within the radius. */
  affected: number
  items: RaFirmsHotspot[]
  buildings: RaFirmsBuilding[]
}

/** GET /api/ra/gdacs: GDACS's alerts over Indonesia on the building map (the last 7 days). */
export interface RaGdacsAlert extends RaGdacsEvent {
  places: { id: number, code: string, kind: RaKind, name: string, distance_km: number }[]
}

export interface RaGdacsReport {
  enabled: boolean
  polled_at: string | null
  poll_error: string | null
  stale: boolean
  source: string
  source_url: string
  days: number
  radius_km: number
  event_types: Record<string, string>
  matching: number
  affected: number
  items: RaGdacsAlert[]
}

export interface RaGdeltHistory {
  enabled: boolean
  city: string | null
  from_year: number
  to_year: number
  source: string
  source_url: string
  hazards: Record<string, {
    keywords: string[]
    read_at: string | null
    /** The first day the kept counts cover. */
    held_from: string | null
    articles: number
    /** Days (UTC) with an article. */
    days: number
    last: string | null
    items: { url: string, title: string | null, domain: string | null, seen_at: string }[]
  }>
}

/** GET /api/ra/gdelt: GDELT's incident news places on the building map (the last 7 days). */
export interface RaGdeltPlace {
  /** lat,lon. */
  key: string
  /** Always incident: the map has incident news only. */
  kind: RaCrisisType
  /** Buildings within it are listed: smaller for an incident. */
  radius_km: number
  name: string | null
  lat: number
  lon: number
  hazards: string[]
  articles_count: number
  last: string
  /** `title` is null when the article's address alone named the hazard. */
  articles: { url: string, title: string | null, domain: string | null, language: string | null, hazard_code: string, tone: number | null, published_at: string }[]
  places: { id: number, code: string, kind: RaKind, name: string, distance_km: number }[]
}

export interface RaGdeltReport {
  enabled: boolean
  polled_at: string | null
  poll_error: string | null
  stale: boolean
  source: string
  source_url: string
  hazard: string | null
  days: number
  /** The incident radius. */
  radius_km: number
  /** The incident hazards with GDELT themes. */
  hazards: string[]
  matching: number
  /** Buildings and branches within the radius of a place. */
  affected: number
  items: RaGdeltPlace[]
}

export interface RaWeatherHistory {
  hazard_code: string
  enabled: boolean
  polled_at: string | null
  has_coordinates: boolean
  from_year: number
  to_year: number
  /** The first warning kept. */
  held_from: string | null
  events: number
  /** Days (WIB) with a warning over the building. */
  days: number
  last: string | null
  items: { event: string | null, headline: string | null, effective_at: string, expires_at: string }[]
}

export interface RaOutbreakSuggestion {
  hazard_code: string
  enabled: boolean
  synced_at: string | null
  country: string
  years: number
  from_year: number
  to_year: number
  from: string
  to: string
  events: number
  rating: RaRatingValue
  items: { title: string, on: string, url: string }[]
}

export interface RaAirSuggestion {
  hazard_code: string
  enabled: boolean
  configured: boolean
  has_coordinates: boolean
  read_at: string | null
  station: string | null
  distance_km: number | null
  threshold: number
  from_year: number
  to_year: number
  days: number
  unhealthy_days: number
  rating: RaRatingValue
  from: string | null
  to: string | null
  /** The first day the station's averages are kept for. */
  held_from: string | null
  worst: { value: number, on: string } | null
  latest: { value: number, on: string } | null
  error: string | null
}

/** Over the review years (`from`, `to`), or the last 10 years without them. */
export function useRaPastDisasters(locationId: MaybeRefOrGetter<number>, years: MaybeRefOrGetter<{ from: number | null, to: number | null }> = { from: null, to: null }) {
  return useFetch<RaPastDisasters>(() => `/api/ra/locations/${toValue(locationId)}/past-disasters`, {
    key: computed(() => `ra-past-disasters-${toValue(locationId)}-${toValue(years).from ?? ''}-${toValue(years).to ?? ''}`),
    // The hint and the Sites events card ask at once: one request answers both.
    dedupe: 'defer',
    query: computed(() => ({ from: toValue(years).from ?? undefined, to: toValue(years).to ?? undefined })),
  })
}

/** One column of a source's table in the Historical card. A link column's address is the row's
 *  `<key>_url`; a month is `2021-03`. */
export interface RaPastColumn {
  key: string
  label: string
  /** year: a number shown as it is; month: 1–12, shown by name. */
  type: 'text' | 'year' | 'month' | 'datetime' | 'number' | 'link'
}

export type RaPastRow = Record<string, string | number | null>

/** What one source recorded for the hazard around the building, one row per month (BCM Sites:
 *  one per event). A source switched off or not linked to the hazard has no entry. */
export interface RaPastSource {
  key: 'dibi' | 'sites' | 'gdacs' | 'firms' | 'weather' | 'who' | 'openaq' | 'mediacloud' | 'gdelt'
  name: string
  read_at: string | null
  error: string | null
  total: number
  columns: RaPastColumn[]
  rows: RaPastRow[]
}

export interface RaPastRecords {
  from_year: number
  to_year: number
  sources: RaPastSource[]
}

function pastRecordsQuery(years: { from: number | null, to: number | null }, code: string) {
  return { code, from: years.from ?? undefined, to: years.to ?? undefined }
}

/** The Historical card's sections: one per source, over the review years. */
export function useRaPastRecords(locationId: MaybeRefOrGetter<number>, code: MaybeRefOrGetter<string>, years: MaybeRefOrGetter<{ from: number | null, to: number | null }>) {
  return useFetch<RaPastRecords>(() => `/api/ra/locations/${toValue(locationId)}/past-disasters/records`, {
    key: computed(() => `ra-past-records-${toValue(locationId)}-${toValue(code)}-${toValue(years).from ?? ''}-${toValue(years).to ?? ''}`),
    query: computed(() => pastRecordsQuery(toValue(years), toValue(code))),
  })
}

/** The same records as one Excel file, a sheet per source; throws when the server refuses. */
export function downloadRaPastRecords(locationId: number, code: string, years: { from: number | null, to: number | null }) {
  const query = new URLSearchParams(Object.entries(pastRecordsQuery(years, code)).filter(([, value]) => value !== undefined).map(([key, value]) => [key, String(value)]))
  return downloadNamed(`/api/ra/locations/${locationId}/past-disasters/records/export?${query}`, `${code} past occurrences.xlsx`)
}

export function useRaHazardTypes() {
  return useFetch<RaHazardTypes>('/api/ra/hazard-types', { key: 'ra-hazard-types' })
}

export function useRaCrisis(id: MaybeRefOrGetter<number>) {
  return useFetch<RaCrisis>(() => `${CRISES}/${toValue(id)}`, {
    key: computed(() => `ra-crisis-${toValue(id)}`),
  })
}

export function useRaPlaybook() {
  return useFetch<{ items: RaPlaybookEntry[], can_edit: boolean }>('/api/ra/playbook', { key: 'ra-playbook' })
}

export const raCrisisApi = {
  declare: (body: RaCrisisInput) => $fetch<RaCrisis>(CRISES, { method: 'POST', body }),
  update: (id: number, body: RaCrisisInput) => $fetch<RaCrisis>(`${CRISES}/${id}`, { method: 'PUT', body }),
  addNote: (id: number, note: string) => $fetch<RaCrisis>(`${CRISES}/${id}/notes`, { method: 'POST', body: { note } }),
  close: (id: number, note: string | null) => $fetch<RaCrisis>(`${CRISES}/${id}/close`, { method: 'POST', body: { note } }),
  reopen: (id: number, note: string | null) => $fetch<RaCrisis>(`${CRISES}/${id}/reopen`, { method: 'POST', body: { note } }),
  remove: (id: number) => $fetch(`${CRISES}/${id}`, { method: 'DELETE' }),
  approve: (id: number, note: string | null) => $fetch<RaCrisis>(`${CRISES}/${id}/approve`, { method: 'POST', body: { note } }),
  reject: (id: number, note: string) => $fetch<RaCrisis>(`${CRISES}/${id}/reject`, { method: 'POST', body: { note } }),
  savePlaybook: (code: string, steps: { phase: RaPlaybookPhase, text: string }[]) =>
    $fetch<RaPlaybookEntry>(`/api/ra/playbook/${code}`, { method: 'PUT', body: { steps } }),
}

/** Import from Excel: what an HO or Cabang workbook holds, lacks and leaves out. */
export interface RaImportUser {
  id: number
  display_name: string | null
  email: string | null
  mobile_phone: string | null
}
export interface RaImportPerson {
  text: string | null
  name: string | null
  phone: string | null
  user: RaImportUser | null
  candidates: RaImportUser[]
  is_me?: boolean
}
export interface RaImportWarning {
  sheet: string
  cell: string | null
  message: string
  /** `error`: a required input missing or unreadable, so the workbook can't be imported (as
   *  SCCA's). `warning`: imported, or left for the form. */
  level: 'error' | 'warning'
}
export interface RaImportPreview {
  filename: string | null
  kind: RaKind
  kind_label: string
  template: string
  location: {
    name: string | null
    address: string | null
    region: string | null
    /** The postal code at the end of the address, to fill in. */
    zip_code: string | null
    /** The directory region the branch's region text names. */
    region_match: string | null
  }
  existing: {
    id: number
    code: string
    name: string
    /** Its registered details, shown read-only. */
    address?: string | null
    province?: string | null
    city?: string | null
    district?: string | null
    zip_code?: string | null
    region?: string | null
    area?: string | null
    region_description?: string | null
    is_active: boolean
    approval_status: string
    contacts: number
    occupants: number
    recovery_team: number
    call_tree: number
    has_period: boolean
    has_final: boolean
    /** Its RA still in progress (draft or in approval): no new RA until that one is final. */
    open_assessment?: {
      id: number
      kind: RaKind
      ref_no: string | null
      period_year: number
      status: RaStatus
      revision_state: RaRevisionState | null
    } | null
  } | null
  lic: RaImportPerson | null
  licom: RaImportPerson | null
  signers: { box: number, heading: string | null, name: string | null, designation: string | null, signed_on: string | null }[]
  assessment_date: string | null
  period_year: number
  contacts: { kind: RaContactKind, name: string }[]
  occupants: { unit_name: string | null, employee_count: number | null }[]
  recovery_team: { team: RaRecoveryTeam, role: string, name: string }[]
  call_tree: { level: RaCallTreeLevel, caller: string, contact_name: string }[]
  ratings: {
    total: number
    found: number
    rated: number
    counts: Record<'gross' | 'residual', Partial<Record<RaLevel, number>>>
    items: { no: number, code: string, short_name: string, complete: boolean, gross_level: RaLevel | null, residual_level: RaLevel | null }[]
  }
  risk_summary: string | null
  missing: { field: string, label: string, why: string }[]
  warnings: RaImportWarning[]
  /** How many notes are errors. */
  errors: number
  /** No error: the workbook can be imported. */
  can_import: boolean
  /** Read for replacing this draft (Upload Excel on a draft). */
  draft?: { id: number, ref_no: string | null } | null
}
export interface RaImportOptions {
  location_id?: number
  location?: Partial<Pick<RaLocationInput, 'name' | 'address' | 'region' | 'area' | 'region_description' | 'directorate' | 'sub_directorate' | 'org_group'>> & Pick<RaLocationInput, 'province' | 'city' | 'district' | 'zip_code'>
  replace_profile?: boolean
  assessment?: {
    period_year: number
    assessment_date: string
    reason?: RaReason
    licom_user_id: number
    lic_phone?: string
    licom_phone?: string
    /** A Structural change's renewal date (at most a year after the assessment date). */
    due_date?: string
  }
}
export interface RaImportResult {
  location: { id: number, code: string, name: string, kind: RaKind, created: boolean }
  assessment: { id: number, ref_no: string, kind: RaKind, can_open?: boolean } | null
  saved: Partial<Record<'contacts' | 'occupants' | 'recovery_team' | 'call_tree', number>>
  ratings: number
  warnings: RaImportWarning[]
}

export const raApi = {
  importPreview: (file: File) => {
    const body = new FormData()
    body.append('file', file)
    return $fetch<RaImportPreview>('/api/ra/imports/preview', { method: 'POST', body })
  },
  /** Upload Excel on a draft: what the workbook holds, for replacing that draft. */
  importDraftPreview: (id: number, file: File) => {
    const body = new FormData()
    body.append('file', file)
    return $fetch<RaImportPreview>(`/api/ra/assessments/${id}/import/preview`, { method: 'POST', body })
  },
  /** Replace the draft's ratings (and the building's profile with `replaceProfile`). */
  replaceDraft: (id: number, file: File, replaceProfile: boolean) => {
    const body = new FormData()
    body.append('file', file)
    body.append('replace_profile', replaceProfile ? 'true' : 'false')
    return $fetch<RaAssessment>(`/api/ra/assessments/${id}/import`, { method: 'POST', body })
  },
  importWorkbook: (file: File, options: RaImportOptions) => {
    const body = new FormData()
    body.append('file', file)
    body.append('options', JSON.stringify(options))
    return $fetch<RaImportResult>('/api/ra/imports', { method: 'POST', body })
  },
  createLocation: (body: RaLocationInput) => $fetch<RaLocationDetail>(LOCATIONS, { method: 'POST', body }),
  /** Renewals > Generate annual review for the last final RAs. */
  generateRenewals: (assessmentIds: number[], licomUserId: number) =>
    $fetch<RaGenerateResult>('/api/ra/monitoring/renewals/generate', { method: 'POST', body: { assessment_ids: assessmentIds, licom_user_id: licomUserId } }),
  /** New assessment: the locations the access scope opens for a reason (`all` for BCM). */
  /** The buildings the access scope opens for an Annual review or a Structural change, and why
   *  a building can't be picked for it (`problems` by id, as SCCA's application lookup).
   *  `assessmentId`: the RA whose reason changes (its own draft doesn't count as open). */
  locationScope: (kind: RaKind, reason: string, assessmentId?: number) =>
    $fetch<{ all: boolean, ids: number[], problems: Record<string, string> }>(`${LOCATIONS}/scope`, {
      query: { kind, reason, assessment_id: assessmentId },
    }),
  /** A new building's map pin: where an address is, up to five places, best first. */
  addressSearch: (q: string) =>
    $fetch<{ items: { label: string, lat: number, lng: number }[] }>('/api/ra/address-search', { query: { q } }),
  updateLocation: (id: number, body: RaLocationInput) =>
    $fetch<RaLocationDetail>(`${LOCATIONS}/${id}`, { method: 'PUT', body }),
  getLocation: (id: number) => $fetch<RaLocationDetail>(`${LOCATIONS}/${id}`),
  removeLocation: (id: number) => $fetch(`${LOCATIONS}/${id}`, { method: 'DELETE' }),
  approveLocation: (id: number, note: string | null) =>
    $fetch<RaLocationDetail>(`${LOCATIONS}/${id}/approve`, { method: 'POST', body: { note } }),
  rejectLocation: (id: number, note: string) =>
    $fetch<RaLocationDetail>(`${LOCATIONS}/${id}/reject`, { method: 'POST', body: { note } }),
  withdrawLocationRequest: (id: number) => $fetch<RaLocationDetail>(`${LOCATIONS}/${id}/withdraw`, { method: 'POST' }),
  resubmitLocation: (id: number) => $fetch<RaLocationDetail>(`${LOCATIONS}/${id}/resubmit`, { method: 'POST' }),
  setContacts: (id: number, contacts: RaContact[]) =>
    $fetch<RaLocationDetail>(`${LOCATIONS}/${id}/contacts`, { method: 'PUT', body: { contacts } }),
  setOccupants: (id: number, occupants: RaOccupant[]) =>
    $fetch<RaLocationDetail>(`${LOCATIONS}/${id}/occupants`, { method: 'PUT', body: { occupants } }),
  setRecoveryTeam: (id: number, members: RaRecoveryTeamMember[]) =>
    $fetch<RaLocationDetail>(`${LOCATIONS}/${id}/recovery-team`, { method: 'PUT', body: { members } }),
  setCallTree: (id: number, entries: RaCallTreeEntry[]) =>
    $fetch<RaLocationDetail>(`${LOCATIONS}/${id}/call-tree`, { method: 'PUT', body: { entries } }),
  get: (id: number) => $fetch<RaAssessment>(`${BASE}/${id}`),
  create: (body: RaAssessmentCreate) => $fetch<RaAssessment>(BASE, { method: 'POST', body }),
  createWithBuilding: (body: RaNewBuildingAssessmentCreate) =>
    $fetch<RaAssessment>(`${BASE}/new-building`, { method: 'POST', body }),
  /** A draft on an older configuration version moves to the active one, as SCCA's. */
  moveVersion: (id: number) => $fetch<RaAssessment & { cleared: string[] }>(`/api/ra/assessments/${id}/move-version`, { method: 'POST' }),
  update: (id: number, body: RaAssessmentUpdate) =>
    $fetch<RaAssessment>(`${BASE}/${id}`, { method: 'PUT', body }),
  setRatings: (id: number, ratings: RaRatingUpdate[]) =>
    $fetch<RaAssessment>(`${BASE}/${id}/ratings`, { method: 'PUT', body: { ratings } }),
  remove: (id: number) => $fetch(`${BASE}/${id}`, { method: 'DELETE' }),
  submit: (id: number) => $fetch<RaAssessment>(`${BASE}/${id}/submit`, { method: 'POST' }),
  approve: (id: number, comment: string | null) =>
    $fetch<RaAssessment>(`${BASE}/${id}/approve`, { method: 'POST', body: { comment } }),
  returnToDraft: (id: number, comment: string) =>
    $fetch<RaAssessment>(`${BASE}/${id}/return`, { method: 'POST', body: { comment } }),
  /** A review comment on one tab while the RA is in approval. */
  comment: (id: number, tab: RaCommentTab, body: string) =>
    $fetch<RaAssessment>(`${BASE}/${id}/comments`, { method: 'POST', body: { tab, body } }),
  /** BCM: give the waiting step to another signer; `sent` is whether they were emailed. */
  changeSigner: (id: number, userId: number, reason: string) =>
    $fetch<RaActionResult>(`${BASE}/${id}/change-signer`, { method: 'POST', body: { user_id: userId, reason } }),
  /** BCM: approve the waiting step for its signer, with the evidence (their email or memo). */
  approveOnBehalf: (id: number, reason: string, file: File) => {
    const form = new FormData()
    form.append('reason', reason)
    form.append('file', file)
    return $fetch<RaActionResult>(`${BASE}/${id}/approve-on-behalf`, { method: 'POST', body: form })
  },
}

export interface RaActionResult {
  sent: boolean
  assessment: RaAssessment
}

/** The workflow message of a 422 (e.g. "This assessment is in sign-off…"), if any. */
export function raStatusMessage(error: unknown) {
  const details = (error as { data?: { details?: Record<string, string> } } | null)?.data?.details
  return details?.status
}

/** 409 from deleting a location that still has assessments. */
export function raIsConflict(error: unknown) {
  return (error as { statusCode?: number } | null)?.statusCode === 409
}

// --- Monitoring and Approval ------------------------------------------------------------------

/** An assessment as the Monitoring and Approval lists show it. */
export interface RaAssessmentRef {
  id: number
  ref_no: string | null
  period_year: number
  assessment_date: string | null
  reason?: RaReason | null
  status: RaStatus
  current_signoff_role: string | null
  /** Who signs the current step, e.g. "Location Incident Coordinator (LIC)". */
  current_step_title?: string | null
  /** Its short name ("LIC"), as the tables show the step. */
  current_step_short?: string | null
  highest_residual_level: RaLevel | null
  approved_at: string | null
  is_returned: boolean
  revision_state?: RaRevisionState | null
  /** The user may open it: a link, else plain text. */
  can_open?: boolean
}

export type RaRenewalBucket = 'overdue' | 'due_30' | 'due_90' | 'later'
/** The renewal cards' split, as BIA's: 0–30, 31–60 and 61–90 days (`due_90` is 31–90). */
export type RaRenewalBand = 'overdue' | 'due_30' | 'due_31_60' | 'due_61_90' | 'later'

/** A location with its current RA (`approved`) and the RA being worked on (`open`). */
export interface RaMonitorLocation {
  location: RaLocationRef
  approved: RaAssessmentRef | null
  open: RaAssessmentRef | null
  assessment_count: number
  renewal_date: string | null
  days_left: number | null
  bucket: RaRenewalBucket | null
  /** BIA's split of the renewal buckets; missing from an older API. */
  renewal_band?: RaRenewalBand | null
  /** Who made the RA shown (the current one, else the open one), as SCCA's Assessor. */
  assessor: string | null
  /** That RA's LICOM. */
  licom?: string | null
  /** The last final's LICOM, suggested by Generate annual review. */
  licom_user_id?: number | null
  history: RaAssessmentRef[]
  /** Renewals only: the open RA's status, or `not_started`. */
  renewal_status?: RaStatus | 'not_started'
  /** Renewals only: this user may generate its annual review (as SCCA's). */
  can_generate?: boolean
  /** Renewals only: why the assessment windows keep it from being generated now. */
  window_problem?: string | null
}

/** List > RA(s): one RA of a location, `current` (the latest final) or `replaced`. */
export interface RaLocationHistoryRow extends RaAssessmentRef {
  assessor: string | null
  licom: string | null
  mark: 'current' | 'replaced' | null
}

/** Renewals > Generate annual review: what was created, skipped (an RA is open) and refused. */
export interface RaGenerateResult {
  created: { id: number, ref_no: string | null, renews: string | null, location: string }[]
  skipped: { id: number, ref_no: string | null, location: string, open_id: number, open_ref_no: string | null, reason: string }[]
  refused: { id: number, ref_no?: string | null, location?: string, reason: string }[]
}

/** An RA in sign-off and whose step it is. */
export interface RaSignoffWaiting extends RaAssessmentRef {
  location: RaLocationRef
  step: string
  /** Who signs the step, e.g. "Location Incident Coordinator (LIC)" (like SCCA). */
  step_title?: string
  /** Its short name ("LIC"), as the tables show the step. */
  step_short?: string | null
  /** The LIC or LICOM step and its number in the sign-off list (see RaWaitingStep). */
  step_team?: { kind: 'lic' | 'licom', number: number } | null
  assessor_id?: number | null
  licom_id?: number | null
  signer: RaUserRef | null
  waiting_since: string | null
  working_days_waiting: number
  working_days_in_signoff: number
  submitted_at: string | null
  submitted_by: string | null
  /** Who made the RA (its creator), as SCCA's Assessor. */
  assessor?: string | null
  /** BCM board: false on an RA the caller made (reminders only, as SCCA's). */
  can_act?: boolean
  reminders_sent: number
  escalated_at: string | null
  level: 'ok' | 'reminder' | 'escalated'
  /** Coming up only, as SCCA's: my first later step and how many steps sign before it (the
   *  waiting one included; 1 when mine is next). */
  my_step?: string
  my_step_title?: string | null
  my_step_short?: string | null
  steps_before_mine?: number
}

/** My history's Decision, in SCCA's words: the user's view of each event. */
export type RaHistoryKind = 'approved' | 'rejected' | 'reopened' | 'approved_on_behalf' | 'reassigned' | 'submitted' | 'signer_changed' | 'accepted' | 'comment'

export interface RaHistoryRow extends Omit<RaSignoffEvent, 'role' | 'action'> {
  /** A sign-off action, or `comment` for a review comment the user wrote (My comments). */
  action: RaSignoffEvent['action'] | 'comment'
  role: string | null
  /** Who signs the role, e.g. "Location Incident Coordinator (LIC)". */
  role_title?: string | null
  /** Its short name ("LIC"), as the tables show the step. */
  role_short?: string | null
  /** The user's view of the event, and in words ("Approved on my behalf"). */
  kind?: RaHistoryKind
  decision?: string
  /** Who acted, when it wasn't the user (BCM). */
  by?: string | null
  note?: string | null
  /** A review comment (My comments): the tab it is on. */
  tab?: RaCommentTab | null
  assessment: RaAssessmentRef & { location: RaLocationRef }
}

/** My history filter; `on_behalf` is an approval BCM gave for me. */
export type RaHistoryAction = RaSignoffEvent['action'] | 'on_behalf'

export interface RaMonitoringFilters {
  kind: RaKind
  q?: string
  region?: string
  level?: RaLevel | 'none'
  state?: 'approved' | 'draft' | 'waiting_submission' | 'need_revision' | 'in_revision' | 'returned' | 'in_signoff' | 'escalated' | 'none'
  /** The reason of the building's current RA or the one being worked on. */
  reason?: RaReason
  // Date range filters (assessment date)
  from?: string
  to?: string
  /** The location's organization, as SCCA's org filters. */
  directorate?: string
  sub_directorate?: string
  org_group?: string
  division?: string
  department?: string
}

export interface RaOverview {
  cards: {
    locations: number
    assessed: number
    not_assessed: number
    drafts: number
    /** Drafts an approver rejected that their assessor hasn't accepted yet. */
    need_revision: number
    /** Returned drafts their assessor accepted, being changed. */
    in_revision: number
    /** Both. */
    returned: number
    in_signoff: number
    overdue_renewals: number
    due_in_90_days: number
    high_residual: number
    stuck_approvals: number
    /** SCCA's grouped cards: drafts never returned, stuck approvals, and the renewal buckets.
     *  Missing from an older API. */
    waiting_submission?: number
    escalated?: number
    overdue?: number
    due_30?: number
    due_90?: number
    due_31_60?: number
    due_61_90?: number
  }
  by_level: { level: RaLevel | 'none', locations: number }[]
  approved_per_month: { month: string, assessments: number }[]
}

export interface RaStepAverage {
  step: RaSignoffRole
  step_title: string
  /** Its short name ("LIC"), as the chart names the step. */
  step_short?: string | null
  approvals: number
  average_working_days: number | null
}

/** A page of a list, sorted by a column (as SCCA's tables) when `sort` is set. */
type Paged<T> = MaybeRefOrGetter<T & { page: number, per_page: number, sort?: string, dir?: 'asc' | 'desc' }>

function useRaList<T>(path: string, query: MaybeRefOrGetter<object>) {
  return useFetch<RaPage<T> & { counts?: Record<string, number> }>(path, {
    key: computed(() => `${path}-${JSON.stringify(toValue(query))}`),
    query: computed(() => toValue(query) as Record<string, unknown>),
  })
}

export function useRaOverview(filters: MaybeRefOrGetter<RaMonitoringFilters>) {
  return useFetch<RaOverview>('/api/ra/monitoring/overview', {
    key: computed(() => `ra-overview-${JSON.stringify(toValue(filters))}`),
    query: computed(() => toValue(filters)),
  })
}

export function useRaRenewals(query: Paged<RaMonitoringFilters>) {
  return useFetch<RaPage<RaMonitorLocation> & { counts?: Record<string, number>, contributor_levels?: string[], window?: ReasonWindow | null }>('/api/ra/monitoring/renewals', {
    key: computed(() => `/api/ra/monitoring/renewals-${JSON.stringify(toValue(query))}`),
    query: computed(() => toValue(query) as unknown as Record<string, unknown>),
  })
}

export function useRaRegister(query: Paged<RaMonitoringFilters>) {
  return useRaList<RaMonitorLocation>('/api/ra/monitoring/register', query)
}

/** List > RA(s): every RA of one location, newest first. */
export function useRaLocationHistory(query: MaybeRefOrGetter<Paged<{ kind: RaKind, location_id: number }>>) {
  return useRaList<RaLocationHistoryRow>('/api/ra/monitoring/location-ras', query)
}

/** The org filter values of the locations in the user's scope. */
export function useRaMonitoringOrgValues(filters: MaybeRefOrGetter<RaMonitoringFilters>) {
  return useFetch<RaOrgValues>('/api/ra/monitoring/org-values', {
    key: computed(() => `ra-monitoring-org-values-${toValue(filters).kind}`),
    query: computed(() => ({ kind: toValue(filters).kind })),
    default: () => ({ directorates: [], sub_directorates: [], groups: [], divisions: [], departments: [] }),
  })
}

export function useRaBottlenecks(query: Paged<RaMonitoringFilters & { step?: string }>) {
  return useRaList<RaSignoffWaiting>('/api/ra/monitoring/bottlenecks', query)
}

/** Average working days per sign-off step over approvals in the period. */
export function useRaBottlenecksStepAverages(filters: MaybeRefOrGetter<RaMonitoringFilters>) {
  return useFetch<{ items: RaStepAverage[] }>('/api/ra/monitoring/bottlenecks/step-averages', {
    key: computed(() => `ra-bottlenecks-step-averages-${JSON.stringify(toValue(filters))}`),
    query: computed(() => toValue(filters)),
  })
}

/** The provinces of the buildings (of a kind, or all), for the Buildings filter. */
export function useRaProvinces(kind: MaybeRefOrGetter<RaKind | 'all'>) {
  return useFetch<{ items: string[] }>('/api/ra/locations/provinces', {
    key: computed(() => `ra-provinces-${toValue(kind)}`),
    query: computed(() => ({ kind: toValue(kind) })),
  })
}

/** One unit of the region directory: a region (Sub Directorate) or an area (Group), with its
 *  head (D-1 / D-2), the office they work from and its city. */
export interface RaNetworkHead {
  level: string | null
  head: string | null
  office: string | null
  city: string | null
}
export interface RaNetworkArea extends RaNetworkHead {
  area?: string | null
}
export interface RaNetworkRegion extends RaNetworkHead {
  region: string
  directorate: string
  areas: RaNetworkArea[]
}

export const RA_GROUP_HEAD_AREA = 'Group Head'
export function raNetworkAreaName(area: RaNetworkArea) {
  return area.area?.trim() || (area.head?.trim() ? RA_GROUP_HEAD_AREA : '')
}
export function raNetworkAreaDescription(area: RaNetworkArea) {
  return area.city?.toLowerCase().replace(/\b\p{L}/gu, (letter) => letter.toUpperCase()) ?? ''
}

/** The region directory for a branch's Region and Area (the DataRegion sheet; LDAP in
 *  production). Empty until it is imported: the region is then free text. */
/** The building form's organization lists: the user master's values and the locations'. */
export function useRaOrgValues() {
  return useFetch<RaOrgValues>('/api/ra/org-values', {
    key: 'ra-org-values',
    default: () => ({ directorates: [], sub_directorates: [], groups: [], divisions: [], departments: [] }),
  })
}

export function useRaRegionDirectory() {
  return useFetch<{ items: RaNetworkRegion[] }>('/api/ra/regions', {
    key: 'ra-region-directory',
    default: () => ({ items: [] }),
  })
}

export function useRaRegions(kind: MaybeRefOrGetter<RaKind>) {
  return useFetch<{ items: string[] }>('/api/ra/monitoring/regions', {
    key: computed(() => `ra-regions-${toValue(kind)}`),
    query: computed(() => ({ kind: toValue(kind) })),
  })
}

export function useRaInbox(query: Paged<{ kind: RaKind }>) {
  return useRaList<RaSignoffWaiting>('/api/ra/approvals/inbox', query)
}

export function useRaUpcoming(query: Paged<{ kind: RaKind }>) {
  return useRaList<RaSignoffWaiting>('/api/ra/approvals/upcoming', query)
}

export interface RaHistoryQuery {
  kind: RaKind
  /** The older filter. */
  action?: RaHistoryAction
  decision?: Exclude<RaHistoryKind, 'signer_changed' | 'accepted'>
  step?: string
  /** The RA's highest residual; `none` when not rated. */
  level?: string
  reason?: string
  q?: string
  from?: string
  to?: string
}

export function useRaHistory(query: Paged<RaHistoryQuery>) {
  return useRaList<RaHistoryRow>('/api/ra/approvals/history', query)
}

export interface RaBoardQuery {
  kind: RaKind
  step?: string
  /** The RA's reason for assessment. */
  reason?: string
  /** Waiting time: ok, reminder or escalated. */
  wait?: string
  /** The RA's highest residual. */
  level?: string
  approver_id?: number
  date_from?: string
  date_to?: string
  q?: string
}

export function useRaBoard(query: Paged<RaBoardQuery>, enabled: MaybeRefOrGetter<boolean>) {
  return useFetch<RaPage<RaSignoffWaiting>>('/api/ra/approvals/board', {
    key: computed(() => `ra-board-${JSON.stringify(toValue(query))}`),
    query: computed(() => toValue(query)),
    immediate: toValue(enabled),
    watch: [() => toValue(enabled)],
  })
}

/** A Monitoring view as Excel, with the same filters; `ids`: only these buildings (the List
 *  tab's ticked rows), every RA of each. */
/** A Monitoring export for the filters shown; `bucket` narrows Renewals to the picked window. */
export function raExportUrl(view: 'register' | 'renewals' | 'bottlenecks' | 'location-ras', filters: RaMonitoringFilters & { location_id?: number, bucket?: string }, ids: number[] = []) {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== '' && key !== 'page' && key !== 'per_page') {
      query.set(key, String(value))
    }
  }
  if (ids.length) query.set('ids', ids.join(','))
  const text = query.toString()
  return `/api/ra/monitoring/${view}.xlsx${text ? `?${text}` : ''}`
}

function exportQuery(filters: Record<string, string | number | undefined>) {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== '' && key !== 'page' && key !== 'per_page') {
      query.set(key, String(value))
    }
  }
  const text = query.toString()
  return text ? `?${text}` : ''
}

/** An Approval tab as Excel (the board with its filters), as SCCA's Export to Excel. */
export function raApprovalExportUrl(view: 'inbox' | 'history' | 'board', filters: Record<string, string | number | undefined> = {}) {
  return `/api/ra/approvals/${view}.xlsx${exportQuery(filters)}`
}

/** Manage as Excel, with the same filters (every row). */
export function raManageExportUrl(filters: object) {
  return `/api/ra/assessments/export.xlsx${exportQuery(filters as Record<string, string | number | undefined>)}`
}

export interface RaBulkNudgeResult {
  sent: { id: number, ref_no: string | null }[]
  skipped: { id: number, ref_no?: string | null, reason: string }[]
  failed: { id: number, ref_no: string | null }[]
}

/** BCM board > Send reminder (n). */
export function raNudgeMany(assessmentIds: number[]) {
  return $fetch<RaBulkNudgeResult>('/api/ra/approvals/nudge', { method: 'POST', body: { assessment_ids: assessmentIds } })
}

/** The Sign-off history as Excel (the card's Download (Excel)). */
export function raSignoffHistoryUrl(assessmentId: number) {
  return `/api/ra/assessments/${assessmentId}/signoff-history.xlsx`
}

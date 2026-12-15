import type { RaCrisisType, RaDivision, RaDivisionInput, RaFormula, RaSignoffStep } from '~/composables/useRa'

/**
 * Administration > RA configuration, like the SCCA one: versions per kind (RA and RA Branch)
 * with the hazards and guides, sign-off steps, statements and notes, divisions, team diagrams
 * and assessment windows; the live default and fixed signers, the reminder rules, the access
 * scope and the past disasters and emergency places (not versioned).
 */
export interface RaConfigVersionMeta {
  id: number
  code: string
  kind: RaKind
  name: string
  status: 'draft' | 'active' | 'retired'
  notes: string | null
  based_on: string | null
  created_by: string | null
  created_at: string | null
  requested_by: string | null
  requested_by_id: number | null
  requested_at: string | null
  published_by: string | null
  published_at: string | null
  used_by: number
}

export type RaConfigTextField
  = | 'type_description'
    | 'hazard_intro'
    | 'signoff_statement_en'
    | 'risk_summary_note_en'
    | 'building_pending_note_en'

export interface RaConfigVersion extends Omit<RaFormula, 'status'>, RaConfigVersionMeta {
  stored_texts: Record<RaConfigTextField, string | null>
  default_texts: Partial<Record<RaConfigTextField, string>>
  default_steps: RaSignoffStep[]
  /** The reasons for assessment, when each can be started, and the assessment windows. */
  reasons: { code: string, label: string }[]
  availability: Record<string, WindowAvailability>
  windows: ConfigWindow[]
  problems: string[]
  /** Disaster or incident per hazard code: live, not part of the version (an older backend
   *  leaves it out). */
  hazard_types?: Record<string, RaCrisisType>
  can: {
    edit: boolean
    request_publish: boolean
    withdraw_request: boolean
    publish: boolean
    discard: boolean
    /** May change a hazard's type of event (live, on any version). */
    set_hazard_type?: boolean
  }
}

/** A default or fixed step of the active and draft versions, with its live signer (not
 *  versioned: saved at once for every version of the kind). */
/** A sign-off step's live *Comments on every tab* (the live setting, else the version's flag). */
export interface RaStepComments {
  code: string
  label: string
  title: string
  versions: { code: string, status: string }[]
  comments_all_tabs: boolean
}

export interface RaSignerStep {
  code: string
  label: string
  title: string
  signer_mode: 'default' | 'fixed'
  signer_roles: string[]
  versions: { code: string, status: string }[]
  signer: { id: number, display_name: string | null, email: string | null, job_title: string | null, department: string | null } | null
  problem: string | null
  updated_by: string | null
  updated_at: string | null
}

export interface RaConfigChange {
  part: string
  item: string
  field: string
  from: string | null
  to: string | null
}

export interface RaHazardsInput {
  categories: {
    code: string | null
    /** The group's one name (the former English label is no longer edited or sent). */
    name: string
    hazards: { code: string | null, short_name: string, name: string }[]
  }[]
}

export interface RaSettings {
  reminders_enabled: boolean
  reminder_after_days: number
  reminder_every_days: number
  escalate_after_days: number
  extra_escalation_emails: string[]
  renewal_notice_days: number[]
  overdue_repeat_days: number
  window_start_hour: number
  window_end_hour: number
  /** A declared disaster waiting for approval: remind every N hours, escalate after M. */
  incident_reminder_hours: number
  incident_escalate_hours: number
  updated_at?: string | null
  updated_by?: string | null
}

/** RA configuration > Team diagrams: a chart of a kind, uploaded or the workbook's. */
export interface RaDiagramInfo {
  diagram: RaDiagram
  label: string
  kind: RaKind
  custom: boolean
  filename: string | null
  content_type: 'image/png' | 'image/jpeg'
  width: number
  height: number
  size: number
  /** The configuration version that holds it. */
  version_code: string | null
  /** Changes with the image. */
  version: string
  updated_at: string | null
  updated_by: string | null
}

const BASE = '/api/admin/ra-config'
const VERSIONS = `${BASE}/versions`

/** A version is named by its code within its kind: RA and RA Branch can both have V.4. */
export interface RaVersionRef {
  code: string
  kind: RaKind
}

function at(version: RaVersionRef, path = '') {
  return `${VERSIONS}/${encodeURIComponent(version.code)}${path}?kind=${version.kind}`
}

export const raConfigApi = {
  versions: () => $fetch<{ items: RaConfigVersionMeta[], can_start_draft: Record<RaKind, boolean> }>(VERSIONS),
  get: (version: RaVersionRef) => $fetch<RaConfigVersion>(at(version)),
  startDraft: (kind: RaKind) => $fetch<RaConfigVersion>(VERSIONS, { method: 'POST', body: { kind } }),
  update: (version: RaVersionRef, body: { name: string, notes: string | null, renewal_months: number }) =>
    $fetch<RaConfigVersion>(at(version), { method: 'PATCH', body }),
  discard: (version: RaVersionRef) => $fetch(at(version), { method: 'DELETE' }),
  setHazards: (version: RaVersionRef, body: RaHazardsInput) =>
    $fetch<RaConfigVersion>(at(version, '/hazards'), { method: 'PUT', body }),
  /** Disaster or incident for one hazard: live, saved at once on every version. */
  setHazardType: (code: string, type: RaCrisisType) =>
    $fetch<{ code: string, type: RaCrisisType }>(`${BASE}/hazard-types/${encodeURIComponent(code)}`, { method: 'PUT', body: { type } }),
  setGuides: (version: RaVersionRef, guides: RaFormula['guides']) =>
    $fetch<RaConfigVersion>(at(version, '/guides'), { method: 'PUT', body: { guides } }),
  setMitigationExamples: (version: RaVersionRef, examples: { area: string, example: string }[]) =>
    $fetch<RaConfigVersion>(at(version, '/mitigation-examples'), { method: 'PUT', body: { examples } }),
  setSteps: (version: RaVersionRef, steps: RaSignoffStep[]) =>
    $fetch<RaConfigVersion>(at(version, '/steps'), { method: 'PUT', body: { steps } }),
  signers: (kind: RaKind) => $fetch<{ items: RaSignerStep[] }>(`${BASE}/signers?kind=${kind}`),
  setSigner: (kind: RaKind, step: string, userId: number | null) =>
    $fetch<RaSignerStep>(`${BASE}/signers/${encodeURIComponent(step)}?kind=${kind}`, { method: 'PUT', body: { user_id: userId } }),
  stepComments: (kind: RaKind) => $fetch<{ items: RaStepComments[] }>(`${BASE}/step-comments?kind=${kind}`),
  setStepComments: (kind: RaKind, step: string, value: boolean) =>
    $fetch<RaStepComments>(`${BASE}/step-comments/${encodeURIComponent(step)}?kind=${kind}`, { method: 'PUT', body: { comments_all_tabs: value } }),
  setTexts: (version: RaVersionRef, texts: Partial<Record<RaConfigTextField, string | null>>) =>
    $fetch<RaConfigVersion>(at(version, '/texts'), { method: 'PUT', body: texts }),
  diff: (version: RaVersionRef) => $fetch<{ against: string | null, changes: RaConfigChange[] }>(at(version, '/diff')),
  requestPublish: (version: RaVersionRef) => $fetch<RaConfigVersion>(at(version, '/request-publish'), { method: 'POST' }),
  withdrawRequest: (version: RaVersionRef) => $fetch<RaConfigVersion>(at(version, '/withdraw-request'), { method: 'POST' }),
  publish: (version: RaVersionRef) => $fetch<RaConfigVersion>(at(version, '/publish'), { method: 'POST' }),
  setWindows: (version: RaVersionRef, body: { windows: ConfigWindow[], availability: Record<string, WindowAvailability> }) =>
    $fetch<RaConfigVersion>(at(version, '/windows'), { method: 'PUT', body }),
  divisions: (version: RaVersionRef) => $fetch<{ items: RaDivision[] }>(at(version, '/divisions')),
  createDivision: (version: RaVersionRef, body: RaDivisionInput) =>
    $fetch<RaDivision>(at(version, '/divisions'), { method: 'POST', body }),
  updateDivision: (version: RaVersionRef, id: number, body: Partial<RaDivisionInput> & { is_active?: boolean }) =>
    $fetch<RaDivision>(at(version, `/divisions/${id}`), { method: 'PATCH', body }),
  deleteDivision: (version: RaVersionRef, id: number) => $fetch(at(version, `/divisions/${id}`), { method: 'DELETE' }),
  settings: () => $fetch<RaSettings>(`${BASE}/settings`),
  saveSettings: (body: RaSettings) => $fetch<RaSettings>(`${BASE}/settings`, { method: 'PUT', body }),
  diagrams: (version: RaVersionRef) => $fetch<{ items: RaDiagramInfo[] }>(at(version, '/diagrams')),
  uploadDiagram: (version: RaVersionRef, diagram: RaDiagram, file: File) => {
    const body = new FormData()
    body.append('file', file)
    return $fetch<RaDiagramInfo>(at(version, `/diagrams/${diagram}`), { method: 'PUT', body })
  },
  resetDiagram: (version: RaVersionRef, diagram: RaDiagram) =>
    $fetch<RaDiagramInfo>(at(version, `/diagrams/${diagram}`), { method: 'DELETE' }),
}

function copy<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

/** Shared by the editor tabs: the editable copy of a part of the version, and its save. */
export function useRaConfigPart<T>(
  version: Ref<RaConfigVersion>,
  pick: (version: RaConfigVersion) => T,
  save: (version: RaVersionRef, value: T) => Promise<RaConfigVersion>,
  onSaved: (version: RaConfigVersion) => void,
  message: string,
) {
  const toast = useToast()
  const draft = ref(copy(pick(version.value))) as Ref<T>
  const error = ref<string | null>(null)
  const busy = ref(false)
  const dirty = computed(() => JSON.stringify(draft.value) !== JSON.stringify(pick(version.value)))
  watch(version, (value) => {
    draft.value = copy(pick(value))
  })
  async function submit() {
    error.value = null
    busy.value = true
    try {
      const saved = await save(version.value, draft.value)
      onSaved(saved)
      toast.add({ title: message, color: 'success', icon: 'i-lucide-circle-check' })
    } catch (failure) {
      error.value = configErrorText(failure)
    } finally {
      busy.value = false
    }
  }
  function reset() {
    draft.value = copy(pick(version.value))
    error.value = null
  }
  return { draft, error, busy, dirty, submit, reset }
}

// --- RA configuration > Access scope (live rules, not part of a version), as SCCA's ---------

export type RaRenewalStatus = 'overdue' | 'due_30' | 'due_90' | 'active'
export type RaScopedReason = 'annual_review' | 'structural_change'

export interface RaAccessRuleInput {
  name: string
  /** Organization levels the rule covers (or name `user_ids`). */
  levels: string[]
  /** Empty: the user's own directorate. */
  directorates: string[]
  /** head_office, branch; empty: both. */
  kinds: RaKind[]
  reasons: RaScopedReason[]
  /** Annual review only; empty: every status. */
  renewal_statuses: RaRenewalStatus[]
  /** The highest residual of the location's last final RA. Empty for every level. */
  risk_levels: RaLevel[]
  can_generate: boolean
  /** Levels a generated annual review's LICOM may have. */
  contributor_levels: string[]
  user_ids: number[]
  valid_from: string | null
  valid_until: string | null
  is_active: boolean
}

export interface RaAccessRule extends RaAccessRuleInput {
  id: number
  users: { id: number, name: string }[]
  sort_order: number
  updated_by: string | null
  updated_at: string | null
}

export interface RaAccessOptions {
  levels: string[]
  directorates: string[]
  kinds: { code: RaKind, label: string }[]
  reasons: { code: RaScopedReason, label: string }[]
  renewal_statuses: { code: RaRenewalStatus, label: string }[]
  risk_levels: { code: RaLevel, label: string }[]
}

export interface RaAccessCheck {
  user: { id: number, name: string, directorate: string | null, org_level: string | null }
  rules: { id: number, name: string }[]
  can_generate: boolean
  reasons: RaScopedReason[]
  locations: Partial<Record<RaScopedReason, number>>
  /** Of the rules' LICOM levels, so may be picked as a generated annual review's LICOM. */
  can_be_contributor?: boolean
}

const ACCESS = `${BASE}/access-rules`

export const raAccessApi = {
  list: () => $fetch<{ items: RaAccessRule[], options: RaAccessOptions }>(ACCESS),
  create: (body: RaAccessRuleInput) => $fetch<RaAccessRule>(ACCESS, { method: 'POST', body }),
  update: (id: number, body: RaAccessRuleInput) => $fetch<RaAccessRule>(`${ACCESS}/${id}`, { method: 'PUT', body }),
  remove: (id: number) => $fetch(`${ACCESS}/${id}`, { method: 'DELETE' }),
  check: (userId: number) => $fetch<RaAccessCheck>(`${ACCESS}/check`, { query: { user_id: userId } }),
}

// --- RA configuration > Past disasters and Emergency places (live settings), moved here from
// Sites configuration --------------------------------------------------------------------------

/** RA configuration > Past disasters: BNPB's DIBI, read on schedule by the backend. */
export interface RaDibiStatus {
  enabled: boolean
  every_days: number
  years: number
  /** The last read that worked. */
  synced_at: string | null
  tried_at: string | null
  /** The years the last read couldn't read, and why. */
  error: string | null
  rows: number
  first: string | null
  last: string | null
  source: string
  /** Every DIBI category read (and those mapped but not read yet), with its RA hazard. */
  categories: { category: string, rows: number, hazard_code: string | null }[]
}

export interface RaDibiInput {
  enabled: boolean
  every_days: number
  years: number
  hazards: Record<string, string | null>
}

/** An area of the stored DIBI records: a regency and province as stored from BNPB. */
export interface RaDibiArea {
  /** The area in `dibi/records/area`. */
  area_key: string
  area: string
  /** Its records that match the search and filters. */
  times: number
  /** The buildings and branches in service there. */
  affected_buildings: number
}

export type RaDibiSort = 'area' | 'times' | 'affected_buildings'

/** The area table's search, filters (stored values) and order. */
export interface RaDibiRecordFilters {
  q?: string
  event_type?: RaCrisisType
  hazard_type?: string
  hazard?: string
  /** "2025", or "2020-2025". */
  year?: string
  /** Only areas with, or without, affected buildings. */
  affected?: 'with' | 'without'
  sort?: RaDibiSort
  order?: 'asc' | 'desc'
}

export interface RaDibiAreaPage {
  items: RaDibiArea[]
  total_areas: number
  /** The sum of `times` over every matching area. */
  total_events: number
  page: number
  page_size: number
  pages: number
}

/** One area opened: what happened there, grouped, and its buildings. */
export interface RaDibiAreaDetail {
  area_key: string
  area: string
  times: number
  records: {
    /** The Disaster or incident setting of the hazard the category is mapped to, '' when mapped to none. */
    event_type: RaCrisisType | ''
    /** DIBI's "Jenis Bencana". */
    hazard_type: string
    /** DIBI's "Nama Kejadian". */
    hazard: string
    year: number
    /** The month of when it happened, 1 (January) to 12. */
    month: number
    times: number
  }[]
  /** `city` is the building's city as stored (an older backend leaves it out). */
  buildings: { id: number, code: string | null, name: string, kind: RaKind, city?: string | null }[]
}

/** What the table's filters offer. */
export interface RaDibiRecordOptions {
  event_types: RaCrisisType[]
  hazard_types: string[]
  hazards: string[]
  years: number[]
}

/** The message of a refused download, whose answer arrives as a file's bytes. */
export async function downloadErrorText(error: unknown) {
  const body = (error as { data?: unknown } | undefined)?.data
  if (body instanceof Blob) {
    try {
      const { details, message } = JSON.parse(await body.text()) as { details?: Record<string, string>, message?: string }
      const found = Object.values(details ?? {}).join(' ') || message
      if (found) return found
    } catch {
      // Not the API's answer (a gateway's page): say the general message.
    }
  }
  return adminErrorText(error)
}

/** RA configuration > Past disasters: WHO's Disease Outbreak News, read daily by the backend. */
export interface RaOutbreakStatus {
  enabled: boolean
  hazard_code: string
  country: string
  synced_at: string | null
  tried_at: string | null
  error: string | null
  rows: number
  first: string | null
  last: string | null
  source: string
}

export interface RaOutbreakInput {
  enabled: boolean
  hazard_code: string
}

/** RA configuration > Past disasters: OpenAQ's PM2.5 near each building. */
export interface RaAirQualityStatus {
  enabled: boolean
  /** An OpenAQ API key is set on the server. */
  configured: boolean
  hazard_code: string
  threshold: number
  every_days: number
  tried_at: string | null
  error: string | null
  /** Active buildings with coordinates. */
  locations: number
  /** Read within the interval with the current threshold. */
  read: number
  with_station: number
  last_read_at: string | null
  per_run: number
  source: string
}

export interface RaAirQualityInput {
  enabled: boolean
  hazard_code: string
  threshold: number
  every_days: number
}

/** RA configuration > Past disasters: BMKG's weather early warnings, read with the earthquakes. */
export interface RaWeatherStatus {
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

export interface RaWeatherInput {
  enabled: boolean
  hazard_code: string
}

/** RA configuration > Past disasters: GDELT's disaster news, the map's places every hour and
 *  each city's history (Indonesian news) every few days. */
export interface RaGdeltStatus {
  enabled: boolean
  polled_at: string | null
  poll_error: string | null
  stale: boolean
  /** The radius around an incident news place (the map has incident news only). */
  incident_radius_km: number
  /** Each hazard's type (Sites configuration › Disaster or incident). */
  hazard_types: Record<string, RaCrisisType>
  every_days: number
  /** GDELT GKG themes per hazard, for the map. */
  themes: Record<string, string[]>
  /** Keywords per hazard, for the history. */
  keywords: Record<string, string[]>
  default_themes: Record<string, string[]>
  default_keywords: Record<string, string[]>
  themes_url: string
  /** Map places shown: their article's headline names the hazard and the place. */
  points: number
  /** Articles by their title check: kept, left out (the keyword only in the body), waiting. */
  titles: { kept: number, dropped: number, waiting: number }
  history: {
    cities: number
    pairs: number
    read: number
    due: number
    failing: number
    held_from: string | null
    ran_at: string | null
    error: string | null
  }
  source: string
  source_url: string
}

export interface RaGdeltInput {
  enabled: boolean
  incident_radius_km: number
  every_days: number
  themes: Record<string, string[]>
  keywords: Record<string, string[]>
}

/** RA configuration > Past disasters: Media Cloud's news archive, the history of each
 *  incident hazard since 2016 (the hazard and the city in the headline, Indonesian). */
export interface RaMediacloudStatus {
  /** Switched on and the server has a key. */
  enabled: boolean
  switched_on: boolean
  configured: boolean
  key_url: string
  every_days: number
  /** The collections searched: at least one, or nothing is read. */
  collections: RaMediacloudCollection[]
  /** "Pick at least one collection." while none is picked. */
  note?: string | null
  history_start: string
  /** The incident hazards with keywords: the ones searched. */
  hazards: string[]
  example_query: string | null
  history: {
    /** Regencies and cities a headline can name: Indonesia's 514 and the buildings' cities. */
    cities: number
    hazards: number
    /** Hazards read up to yesterday or today. */
    complete: number
    /** The earliest last day read among the hazards. */
    read_until: string | null
    due: number
    failing: number
    stories: number
    /** Stories whose headline named a regency or city. */
    tagged: number
    held_from: string | null
    ran_at: string | null
    error: string | null
  }
  source: string
  source_url: string
}

export interface RaMediacloudCollection {
  id: number
  name: string | null
}

/** A collection in Media Cloud's directory, found by name. */
export interface RaMediacloudFound extends RaMediacloudCollection {
  sources: number | null
  description: string | null
}

export interface RaMediacloudInput {
  enabled: boolean
  every_days: number
  collections: RaMediacloudCollection[]
}

/** RA configuration > Past disasters: NASA FIRMS's fire hotspots, the map every hour (the last
 *  7 days) and each building's history (the past year, then every few days). */
export interface RaFirmsStatus {
  /** Switched on and the server has a MAP_KEY. */
  enabled: boolean
  switched_on: boolean
  configured: boolean
  key_url: string
  polled_at: string | null
  poll_error: string | null
  stale: boolean
  radius_km: number
  hazard_code: string
  sources: string[]
  default_sources: string[]
  all_sources: string[]
  confidence: 'low' | 'nominal' | 'high'
  every_days: number
  hotspots: number
  history: {
    buildings: number
    read: number
    due: number
    failing: number
    held_from: string | null
    ran_at: string | null
    error: string | null
  }
  source: string
  source_url: string
}

export interface RaFirmsInput {
  enabled: boolean
  radius_km: number
  hazard_code: string
  sources: string[]
  confidence: 'low' | 'nominal' | 'high'
  every_days: number
}

/** RA configuration > Past disasters: GDACS's disaster alerts, the last week every hour, kept
 *  for good (the past year read once). */
export interface RaGdacsStatus {
  enabled: boolean
  polled_at: string | null
  poll_error: string | null
  stale: boolean
  radius_km: number
  /** The RA hazard each GDACS event type counts for. */
  hazards: Record<string, string>
  default_hazards: Record<string, string>
  /** The event types shown on the map and the hazard page (every type is still read). */
  types: string[]
  event_types: Record<string, string>
  events: number
  first: string | null
  history: { held_from: string | null, done: boolean, ran_at: string | null, error: string | null }
  source: string
  source_url: string
}

export interface RaGdacsInput {
  enabled: boolean
  radius_km: number
  types: string[]
  hazards: Record<string, string | null>
}

/** RA configuration > Past disasters: the disasters and incidents read from the Sites app. */
export interface RaSitesEventsStatus {
  enabled: boolean
  every_minutes: number
  /** The server has SITES_URL and the shared key. */
  configured: boolean
  read_at: string | null
  full_at: string | null
  tried_at: string | null
  error: string | null
  /** Building ids the last read named that BCM Tools doesn't have. */
  skipped_buildings: number
  events: number
  source: string
}

export interface RaSitesEventsInput {
  enabled: boolean
  every_minutes: number
}

/** RA configuration > Past disasters: WAQI's air quality stations, read live. */
export interface RaWaqiSettings {
  /** The server has a WAQI token. */
  configured: boolean
  radius_km: number
  threshold: number
  source: string
  source_url: string
}

export interface RaWaqiSettingsInput {
  radius_km: number
  threshold: number
}

/** RA configuration > Emergency places: the nearby hospitals, police and fire stations, who
 *  gives them, and today's calls against the server's daily limit. */
export interface RaNearbyEmergencySettings {
  enabled: boolean
  radius_km: number
  per_kind: number
  daily_limit: number
  calls_today: number
  /** "Geoapify" or the Overpass fallback (optional: an older backend). */
  source?: string
  /** Whether the server has a Geoapify key (never the key). */
  key_set?: boolean
  /** The night read of every city's places (optional: an older backend). */
  emergency?: RaEmergencyPlacesStatus
  /** The Sites admin's corrections of the places, pulled back from the Sites app. */
  sites_places?: { configured: boolean, read_at: string | null, tried_at: string | null, error: string | null }
}

/** The night read of every city's emergency places: its settings and where it is. */
export interface RaEmergencyPlacesStatus {
  night_enabled: boolean
  night_credits: number
  urgent_credits: number
  refresh_days: number
  daily_credits: number
  credits_today: number
  areas: number
  areas_read: number
  places: number
  read_at: string | null
  tried_at: string | null
  waiting_until: string | null
  error: string | null
}

export type RaNearbyEmergencySettingsInput = Pick<RaNearbyEmergencySettings, 'enabled' | 'radius_km' | 'per_kind'> & {
  night_enabled?: boolean
  night_credits?: number
  urgent_credits?: number
  refresh_days?: number
}

export const raLiveSourcesApi = {
  nearbyEmergency: () => $fetch<RaNearbyEmergencySettings>(`${BASE}/nearby-emergency`),
  saveNearbyEmergency: (body: RaNearbyEmergencySettingsInput) =>
    $fetch<RaNearbyEmergencySettings>(`${BASE}/nearby-emergency`, { method: 'PUT', body }),
  /** Mark every city due: the night read goes through them in order. */
  readEmergencyPlaces: () =>
    $fetch<RaNearbyEmergencySettings>(`${BASE}/nearby-emergency/read-now`, { method: 'POST' }),
  dibi: () => $fetch<RaDibiStatus>(`${BASE}/dibi`),
  saveDibi: (body: RaDibiInput) => $fetch<RaDibiStatus>(`${BASE}/dibi`, { method: 'PUT', body }),
  readDibi: () => $fetch<RaDibiStatus>(`${BASE}/dibi/read`, { method: 'POST' }),
  dibiRecords: (query: RaDibiRecordFilters & { page: number, page_size: number }) =>
    $fetch<RaDibiAreaPage>(`${BASE}/dibi/records`, { query }),
  dibiArea: (areaKey: string, filters: RaDibiRecordFilters) =>
    $fetch<RaDibiAreaDetail>(`${BASE}/dibi/records/area`, { query: { area_key: areaKey, ...filters } }),
  dibiRecordFilters: () => $fetch<RaDibiRecordOptions>(`${BASE}/dibi/records/filters`),
  /** Every area the search and filters match, and its records, as Excel; throws when the
   *  server refuses. */
  downloadDibiRecords: (filters: RaDibiRecordFilters) => {
    const query = new URLSearchParams(Object.entries(filters).filter((entry): entry is [string, string] => !!entry[1]))
    return downloadNamed(`${BASE}/dibi/records/export?${query}`, 'dibi-records.xlsx')
  },
  /** A DIBI download (Excel or CSV), kept by record id. */
  importDibi: (file: File) => {
    const body = new FormData()
    body.append('file', file)
    return $fetch<{ read: number, kept: number, skipped: number, years: number[], status: RaDibiStatus }>(`${BASE}/dibi/import`, { method: 'POST', body })
  },
  outbreaks: () => $fetch<RaOutbreakStatus>(`${BASE}/outbreaks`),
  saveOutbreaks: (body: RaOutbreakInput) => $fetch<RaOutbreakStatus>(`${BASE}/outbreaks`, { method: 'PUT', body }),
  readOutbreaks: () => $fetch<RaOutbreakStatus>(`${BASE}/outbreaks/read`, { method: 'POST' }),
  airQuality: () => $fetch<RaAirQualityStatus>(`${BASE}/air-quality`),
  saveAirQuality: (body: RaAirQualityInput) => $fetch<RaAirQualityStatus>(`${BASE}/air-quality`, { method: 'PUT', body }),
  readAirQuality: () => $fetch<RaAirQualityStatus>(`${BASE}/air-quality/read`, { method: 'POST' }),
  weather: () => $fetch<RaWeatherStatus>(`${BASE}/weather`),
  saveWeather: (body: RaWeatherInput) => $fetch<RaWeatherStatus>(`${BASE}/weather`, { method: 'PUT', body }),
  readWeather: () => $fetch<RaWeatherStatus>(`${BASE}/weather/read`, { method: 'POST' }),
  gdelt: () => $fetch<RaGdeltStatus>(`${BASE}/gdelt`),
  saveGdelt: (body: RaGdeltInput) => $fetch<RaGdeltStatus>(`${BASE}/gdelt`, { method: 'PUT', body }),
  readGdelt: () => $fetch<RaGdeltStatus>(`${BASE}/gdelt/read`, { method: 'POST' }),
  mediacloud: () => $fetch<RaMediacloudStatus>(`${BASE}/mediacloud`),
  saveMediacloud: (body: RaMediacloudInput) => $fetch<RaMediacloudStatus>(`${BASE}/mediacloud`, { method: 'PUT', body }),
  readMediacloud: () => $fetch<RaMediacloudStatus>(`${BASE}/mediacloud/read`, { method: 'POST' }),
  findMediacloudCollections: (q: string) => $fetch<{ items: RaMediacloudFound[] }>(`${BASE}/mediacloud/collections`, { query: { q } }),
  firms: () => $fetch<RaFirmsStatus>(`${BASE}/firms`),
  saveFirms: (body: RaFirmsInput) => $fetch<RaFirmsStatus>(`${BASE}/firms`, { method: 'PUT', body }),
  readFirms: () => $fetch<RaFirmsStatus>(`${BASE}/firms/read`, { method: 'POST' }),
  gdacs: () => $fetch<RaGdacsStatus>(`${BASE}/gdacs`),
  saveGdacs: (body: RaGdacsInput) => $fetch<RaGdacsStatus>(`${BASE}/gdacs`, { method: 'PUT', body }),
  readGdacs: () => $fetch<RaGdacsStatus>(`${BASE}/gdacs/read`, { method: 'POST' }),
  sitesEvents: () => $fetch<RaSitesEventsStatus>(`${BASE}/sites-events`),
  saveSitesEvents: (body: RaSitesEventsInput) => $fetch<RaSitesEventsStatus>(`${BASE}/sites-events`, { method: 'PUT', body }),
  readSitesEvents: () => $fetch<RaSitesEventsStatus>(`${BASE}/sites-events/read`, { method: 'POST' }),
  waqi: () => $fetch<RaWaqiSettings>(`${BASE}/waqi`),
  saveWaqi: (body: RaWaqiSettingsInput) => $fetch<RaWaqiSettings>(`${BASE}/waqi`, { method: 'PUT', body }),
}

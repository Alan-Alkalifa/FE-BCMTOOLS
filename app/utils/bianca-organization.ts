export const organizationEndpoint = '/api/masterdata/organization'
/** Administration › Organization structure (Master data until 2026-12-02; the old address redirects). */
export const ORGANIZATION_PATH = '/admin/organization'

export const organizationLevels = [
  { label: 'Directorate', value: 'directorate' },
  { label: 'Sub Directorate', value: 'sub_directorate' },
  { label: 'Group', value: 'org_group' },
] as const

export type UnitLevel = typeof organizationLevels[number]['value']
export type OrganizationPath = Record<UnitLevel, string>
export interface OrganizationOwner {
  id: number
  name: string
  email: string | null
}
export interface OrganizationRow extends OrganizationPath {
  id: number | null
  /** The unit one level up (10 Dec 2026); optional while an older backend may answer. */
  parent_id?: number | null
  level: UnitLevel
  code: string | null
  description: string | null
  owner: OrganizationOwner | null
  source: 'hr' | 'bia'
  /** Who last set the unit (2026-12-02): an LDAP or HR import, a person, or the BIA. Optional
   * while an older backend may answer. */
  origin?: OrganizationOrigin
  is_active: boolean
  available: boolean
  /** Active HR employees at or under this unit. */
  employees?: number
  /** Details moved here by a recorded change that HR does not show yet. */
  waiting_hr?: boolean
  /** HR's people left this unit; its details wait for the change that carries them along. */
  left_hr?: boolean
}

export type OrganizationChangeKind = 'rename' | 'move' | 'new' | 'closed'
export type OrganizationChangeSource = 'manual' | 'hr_import' | 'ldap_import'

interface OrganizationChangePaths {
  id: number
  kind: OrganizationChangeKind
  level: UnitLevel
  previous: OrganizationPath
  current: OrganizationPath
}

export interface OrganizationChange extends OrganizationChangePaths {
  effective_date: string
  reference: string | null
  note: string | null
  source: OrganizationChangeSource
  recorded_by: { id: number, name: string } | null
  recorded_at: string | null
}

export interface OrganizationDetected extends OrganizationChangePaths {
  people_moved: number
  people_total: number
  /** Running BIAs (Draft, In approval) a confirmation would reach; null for a new unit. */
  bia_impact: number | null
  import_file: string | null
  detected_at: string | null
  status: 'pending' | 'confirmed' | 'dismissed'
  /** The directory upload that proposed it (10 Dec 2026); null for the Users import's. Optional
   * while an older backend may answer. */
  upload_id?: number | null
}

export const organizationChangeKinds = defineStatusScale<OrganizationChangeKind>({
  rename: { label: 'Renamed', color: 'info', icon: 'i-lucide-pencil-line' },
  move: { label: 'Moved', color: 'warning', icon: 'i-lucide-move-right' },
  new: { label: 'New', color: 'success', icon: 'i-lucide-plus' },
  closed: { label: 'Closed', color: 'neutral', icon: 'i-lucide-circle-minus' },
})

export const organizationChangeSources: Record<OrganizationChangeSource, string> = {
  manual: 'Manual',
  hr_import: 'HR import',
  // The LDAP data is called "directory" on screen (D96, D97, 10 Dec 2026).
  ldap_import: 'Directory import',
}

/** A change's previous and current path as six columns, level by level: Previous directorate,
 * Current directorate, Previous sub directorate, … The same in Change history, Changes to review
 * and View history; each cell is an <OrganizationPathCell>. */
export const organizationPathColumns = organizationLevels.flatMap((level) =>
  (['previous', 'current'] as const).map((side) => ({
    id: `${side}_${level.value}`,
    header: `${side === 'previous' ? 'Previous' : 'Current'} ${level.label.toLowerCase()}`,
    field: level.value,
    side,
    meta: { class: { th: 'min-w-40', td: 'min-w-40' } },
  })),
)

/** "Bank › Ops › Net", or an em dash for no unit. */
export function organizationPathLabel(path: Partial<OrganizationPath> | null | undefined) {
  const parts = [path?.directorate, path?.sub_directorate, path?.org_group].filter(Boolean)
  return parts.length ? parts.join(' › ') : '—'
}

/** The change's type, as the server derives it, for the form's preview. */
export function organizationChangeKind(previous: OrganizationPath, current: OrganizationPath): OrganizationChangeKind | null {
  const depth = (path: OrganizationPath) => (!path.directorate.trim() ? 0 : path.org_group.trim() ? 3 : path.sub_directorate.trim() ? 2 : 1)
  const a = depth(previous)
  const b = depth(current)
  if (!a && !b) return null
  if (!a) return 'new'
  if (!b) return 'closed'
  if (a !== b) return null
  const key = (path: OrganizationPath, size: number) => [path.directorate, path.sub_directorate, path.org_group].slice(0, size).map((part) => part.trim().toLowerCase()).join('\u0000')
  if (key(previous, a) === key(current, a)) return null
  return key(previous, a - 1) === key(current, a - 1) ? 'rename' : 'move'
}

export function emptyOrganizationPath(): OrganizationPath {
  return { directorate: '', sub_directorate: '', org_group: '' }
}

/** GET /masterdata/organization/impact: the BIAs a rename, move or closing reaches. */
export interface OrganizationImpact {
  total: number
  items: (OrganizationPath & { id: number, ref_no: string | null, status: 'draft' | 'in_approval', created_by: string | null })[]
  final_total?: number
  final_items?: (OrganizationPath & { id: number, ref_no: string | null, status: 'final', created_by: string | null })[]
}

// --- Import from HR (and later LDAP): a unit list, previewed, then confirmed ------------------

export const organizationOrigins = { ldap: 'Directory', hr: 'HR', manual: 'Manual', bia: 'BIA' } as const
export type OrganizationOrigin = keyof typeof organizationOrigins

export type OrganizationImportStatus = 'preview' | 'confirmed' | 'discarded'
export const organizationImportStatuses = defineStatusScale<OrganizationImportStatus>({
  preview: { label: 'Preview', color: 'info', icon: 'i-lucide-eye' },
  confirmed: { label: 'Confirmed', color: 'success', icon: 'i-lucide-circle-check' },
  discarded: { label: 'Discarded', color: 'neutral', icon: 'i-lucide-circle-x' },
})

export const organizationImportSources = { hr: 'HR', ldap: 'Directory' } as const

export interface OrganizationImport {
  id: number
  source: keyof typeof organizationImportSources
  file_name: string
  effective_date: string
  reference: string | null
  status: OrganizationImportStatus
  /** Rows per kind and `unchanged`; after confirm also `applied` and `skipped`. */
  counts: Record<string, number> | null
  uploaded_by: { id: number, name: string } | null
  uploaded_at: string | null
  confirmed_by?: { id: number, name: string } | null
  confirmed_at?: string | null
}

export type OrganizationPreviewKind = OrganizationChangeKind | 'code' | 'stale'
export interface OrganizationPreviewRow {
  /** Sent back in `skip` and `pairs` at confirm. */
  key: string
  kind: OrganizationPreviewKind
  level: UnitLevel
  previous: OrganizationPath
  current: OrganizationPath
  code: string | null
  previous_code: string | null
  /** The recorded change that ended this name: the file is older than the structure. */
  stale: { kind: string, effective_date: string, reference: string | null, system: OrganizationPath | null } | null
  /** The new row this closed one may be (one closed and one new unit under the same parent). */
  suggested_pair: string | null
  /** The closed and new rows a person joined into this rename or move. */
  pair?: { closed: string, new: string } | null
  /** Running BIAs a rename, move or closing reaches; null for the others. */
  bia_impact: number | null
}
export interface OrganizationImportPreview extends OrganizationImport {
  rows: OrganizationPreviewRow[]
}

export const organizationPreviewKinds = defineStatusScale<OrganizationPreviewKind>({
  ...organizationChangeKinds,
  code: { label: 'Code', color: 'info', icon: 'i-lucide-hash' },
  stale: { label: 'Stale', color: 'warning', icon: 'i-lucide-history' },
})

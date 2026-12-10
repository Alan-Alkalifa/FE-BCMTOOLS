/**
 * Administration › Organization structure: the directory and HR data (D94, D97, 10 Dec 2026).
 *
 * The directory (LDAP) is the primary source of where each person works; the HR data is only
 * compared with it. Both arrive as an export file until the LDAP connection exists. A directory
 * upload proposes unit changes, read and decided as "Changes to review" (the `detected` routes).
 * The Unit check lists the people the two sources place in different units, and a BCM Admin can
 * place one of them in the HR unit, with a reason. The screens never say "LDAP": the words are
 * "directory" and "HR data".
 */
import type { OrganizationPath, UnitLevel } from '~/utils/bianca-organization'
import { organizationEndpoint } from '~/utils/bianca-organization'

export type OrganizationSource = 'directory' | 'hr'

export const organizationSourceLabels: Record<OrganizationSource, string> = {
  directory: 'Directory',
  hr: 'HR data',
}

/** Which source the app uses for a person: never colour alone (StatusBadge has an icon). */
export const organizationUsedSources = defineStatusScale<OrganizationSource>({
  directory: { label: 'Directory', color: 'neutral', icon: 'i-lucide-database' },
  hr: { label: 'HR data', color: 'info', icon: 'i-lucide-arrow-left-right' },
})

export interface OrganizationSourceUpload {
  id: number
  source: OrganizationSource
  file_name: string
  people: number
  /** Why no unit changes were proposed (more than 10% of units would close). */
  warning: string | null
  uploaded_by: { id: number, name: string } | null
  uploaded_at: string | null
}

export interface OrganizationSources {
  directory: OrganizationSourceUpload | null
  hr: OrganizationSourceUpload | null
  proposals_pending: number
  /** People placed in their HR unit. */
  hr_choices: number
}

export interface OrganizationUnitDifference {
  nip: string
  name: string | null
  /** The highest level the two sources disagree on. */
  level: UnitLevel
  directory: OrganizationPath
  hr: OrganizationPath
  used: OrganizationSource
  used_unit: OrganizationPath
  override: {
    unit: OrganizationPath
    reason: string
    set_by: { id: number, name: string } | null
    set_at: string | null
  } | null
}

export interface OrganizationUnitSummary extends OrganizationPath {
  people: number
  using_hr: number
}

export interface OrganizationUnitCheck<T> {
  items: T[]
  total: number
  directory: OrganizationSourceUpload | null
  hr: OrganizationSourceUpload | null
}

export const organizationSourcesEndpoint = `${organizationEndpoint}/sources`
export const organizationUnitCheckEndpoint = `${organizationEndpoint}/unit-check`

/** Upload an export file; a 422 carries the line that is wrong in `details.file`. */
export function uploadOrganizationSource(source: OrganizationSource, file: File) {
  const body = new FormData()
  body.append('file', file)
  return $fetch<OrganizationSourceUpload & OrganizationSources>(`${organizationSourcesEndpoint}/${source}`, { method: 'POST', body })
}

export function chooseOrganizationHrUnit(nip: string, reason: string) {
  return $fetch<OrganizationUnitDifference>(`${organizationUnitCheckEndpoint}/${encodeURIComponent(nip)}/use-hr`, { method: 'POST', body: { reason } })
}

export function stopOrganizationHrUnit(nip: string) {
  return $fetch<OrganizationUnitDifference>(`${organizationUnitCheckEndpoint}/${encodeURIComponent(nip)}/stop-hr`, { method: 'POST' })
}

/** The field errors of a 422, or none. */
export function organizationFieldErrors(error: unknown): Record<string, string> {
  return (error as { data?: { details?: Record<string, string> } }).data?.details ?? {}
}

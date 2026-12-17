import type { RaCrisisType } from '~/composables/useRa'

/** Hazards and guides > Data sources: which records of each outside source count as which RA
 *  hazard. Live, not part of a version. */
export const HAZARD_LINK_SOURCES = ['bnpb', 'gdacs', 'bmkg', 'firms', 'who', 'openaq'] as const
export type HazardLinkSource = (typeof HAZARD_LINK_SOURCES)[number]

export interface HazardLinkValue {
  value: string
  label: string
  /** The hazard it counts as, or none. */
  hazard_code: string | null
  records: number
  last: string | null
}

export interface HazardLinks {
  hazards: { code: string, name: string, type: RaCrisisType }[]
  sources: Record<HazardLinkSource, HazardLinkValue[]>
}

export type HazardLinksInput = Record<HazardLinkSource, { value: string, hazard_code: string }[]>

const BASE = '/api/admin/ra-config/hazard-links'

export const hazardLinksApi = {
  get: () => $fetch<HazardLinks>(BASE),
  save: (body: HazardLinksInput) => $fetch<HazardLinks>(BASE, { method: 'PUT', body }),
}

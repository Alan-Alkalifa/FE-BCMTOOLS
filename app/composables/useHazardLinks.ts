import type { RaCrisisType } from '~/composables/useRa'

/** Master data > Master hazard: which records of each outside source count as each RA hazard. */
export const HAZARD_LINK_SOURCES = ['bnpb', 'gdacs', 'bmkg', 'firms', 'who', 'openaq'] as const
export type HazardLinkSource = (typeof HAZARD_LINK_SOURCES)[number]

export type HazardLinkValues = Record<HazardLinkSource, string[]>

export type HazardLinkRow = HazardLinkValues & {
  code: string
  name: string
  group: string
  type: RaCrisisType
}

export interface HazardLinks {
  hazards: HazardLinkRow[]
  options: Record<HazardLinkSource, { value: string, label: string }[]>
}

const BASE = '/api/admin/ra-config/hazard-links'

export const hazardLinksApi = {
  get: () => $fetch<HazardLinks>(BASE),
  save: (code: string, body: HazardLinkValues) =>
    $fetch<HazardLinks>(`${BASE}/${encodeURIComponent(code)}`, { method: 'PUT', body }),
}

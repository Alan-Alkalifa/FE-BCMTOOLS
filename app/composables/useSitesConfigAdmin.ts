import type { RaBmkgStatus, RaCrisisType } from '~/composables/useRa'

/**
 * Administration > Sites configuration: the live settings of the Sites menu, not versioned.
 * Whether each hazard is a disaster or an incident and BMKG's earthquakes. Sites configuration
 * is closed: it keeps only these two, and gets no new tabs or settings (the past disasters and
 * the emergency places moved to RA configuration, useRaConfigAdmin.ts).
 * Read with sites.config.view, changed with sites.config.manage.
 */
const BASE = '/api/admin/sites-config'

export const sitesConfigApi = {
  bmkg: () => $fetch<RaBmkgStatus>(`${BASE}/bmkg`),
  saveBmkg: (body: { enabled: boolean, min_magnitude: number }) =>
    $fetch<RaBmkgStatus>(`${BASE}/bmkg`, { method: 'PUT', body }),
  saveHazardTypes: (types: Record<string, RaCrisisType>) =>
    $fetch<{ types: Record<string, RaCrisisType> }>(`${BASE}/hazard-types`, { method: 'PUT', body: { types } }),
}

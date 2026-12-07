import type { RaHeadOfficeOrg } from '~/composables/useRaLookups'

/** The organization fields a head office building's region fills. */
export interface RaOfficeOrgState {
  directorate: string
  sub_directorate: string
  org_group: string
}

/** A saved value stays listed (first) even if its source no longer has it. */
export function raWithCurrent(list: string[], current: string) {
  return current && !list.includes(current) ? [current, ...list] : [...list]
}

/**
 * A head office building's Region and Group (the building form and Import from Excel): the Sub
 * Directorates and Groups of the organization structure. While the structure is empty (none yet,
 * or a backend without it) `fromStructure` is false and both are picked from the user master.
 * `headOffice`: whether the building in `state` is a head office one.
 */
export function useRaOfficeRegion(state: RaOfficeOrgState, headOffice: () => boolean) {
  const { data: structure, status: structureStatus } = useFetch<RaHeadOfficeOrg>('/api/ra/org-options', {
    key: 'ra-head-office-org',
    default: () => ({ sub_directorates: [], directorates: [], groups: [] }),
  })
  const fromStructure = computed(() => headOffice() && (structure.value?.sub_directorates.length ?? 0) > 0)

  /** Each region's directorates and groups, read once. */
  const regions = reactive<Record<string, RaHeadOfficeOrg>>({})
  const reading = reactive<Record<string, boolean>>({})
  async function readOfficeRegion(region: string) {
    if (region && !regions[region]) {
      reading[region] = true
      try {
        regions[region] = await raLookupApi.headOfficeOrg(region)
      } catch {
        // The saved values stay; picking the region again asks again.
      } finally {
        reading[region] = false
      }
    }
    return regions[region]
  }
  const officeRegion = computed(() => (fromStructure.value ? regions[state.sub_directorate] : undefined))
  const ambiguous = computed(() => (officeRegion.value?.directorates.length ?? 0) > 1)
  watch([() => state.sub_directorate, fromStructure], ([region, used]) => {
    if (used) readOfficeRegion(region)
  }, { immediate: true })

  /** Every region needs its Group, except one the structure gives none. */
  const groupRequired = computed(() => !officeRegion.value || officeRegion.value.groups.length > 0)
  const officeRegionItems = computed(() => raWithCurrent(structure.value?.sub_directorates ?? [], state.sub_directorate))
  const officeGroupItems = computed(() => raWithCurrent(officeRegion.value?.groups ?? [], state.org_group))
  const officeGroupWaiting = computed(() =>
    reading[state.sub_directorate] ? `Loading groups of ${state.sub_directorate}…` : null)
  const officeGroupSlow = useDelayedLoading(() => officeGroupWaiting.value !== null)
  const officeGroupHelp = computed(() => {
    if (!state.sub_directorate) return 'Choose the region first.'
    return officeRegion.value && !officeRegion.value.groups.length ? 'This region has no groups.' : undefined
  })

  /** A new region: its group is picked again, and its directorate follows (kept when the region
   *  is also in it, chosen by the user when it is in several). */
  async function pickOfficeRegion(value: string | null | undefined) {
    const region = value ?? ''
    if (region === state.sub_directorate) return
    const before = state.directorate
    Object.assign(state, { sub_directorate: region, org_group: '', directorate: '' })
    const found = await readOfficeRegion(region)
    if (!found || state.sub_directorate !== region) return
    if (found.directorates.includes(before)) state.directorate = before
    else if (found.directorates.length === 1) state.directorate = found.directorates[0]!
  }

  return {
    structure,
    structureStatus,
    fromStructure,
    readOfficeRegion,
    officeRegion,
    ambiguous,
    groupRequired,
    officeRegionItems,
    officeGroupItems,
    officeGroupWaiting,
    officeGroupSlow,
    officeGroupHelp,
    pickOfficeRegion,
  }
}

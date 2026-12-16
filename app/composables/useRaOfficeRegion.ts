import type { RaHeadOfficeOrg } from '~/composables/useRaLookups'

/** The organization fields of a head office building. */
export interface RaOfficeOrgState {
  directorate: string
  sub_directorate: string
  org_group: string
}

/** A saved value stays listed (first) even if its source no longer has it. */
export function raWithCurrent(list: string[], current: string) {
  return current && !list.includes(current) ? [current, ...list] : [...list]
}

const EMPTY: RaHeadOfficeOrg = { sub_directorates: [], directorates: [], groups: [] }

/**
 * A head office building's organization (the building form, the RA's Building details and
 * Import from Excel), from Master data > Organization structure, picked in order, each narrowing
 * the next: Directorate, then Sub Directorate (its region) under it, then Group (its area) under
 * that. A field stays disabled until the one before is chosen; changing one clears those after
 * it. A Sub Directorate the structure gives no Group needs none.
 *
 * While the structure is empty (none yet, or a backend without it) `fromStructure` is false and
 * the three are picked from the user master. A saved value no longer in the structure is shown
 * as it is; `stale` names the field that is, so the form asks for another when it is saved.
 * `headOffice`: whether the building in `state` is a head office one.
 */
export function useRaOfficeRegion(state: RaOfficeOrgState, headOffice: () => boolean) {
  const { data: structure, status: structureStatus } = useFetch<RaHeadOfficeOrg>('/api/ra/org-options', {
    key: 'ra-head-office-org',
    default: () => ({ ...EMPTY }),
  })
  const fromStructure = computed(() => headOffice() && (structure.value?.directorates.length ?? 0) > 0)

  // Each Directorate's Sub Directorates, and each Sub Directorate's Groups, read once.
  const lists = reactive<Record<string, RaHeadOfficeOrg>>({})
  const reading = reactive<Record<string, boolean>>({})
  const keyOf = (directorate: string, subDirectorate = '') => JSON.stringify([directorate, subDirectorate])
  async function read(directorate: string, subDirectorate = '') {
    const key = keyOf(directorate, subDirectorate)
    if (directorate && !lists[key] && !reading[key]) {
      reading[key] = true
      try {
        lists[key] = await raLookupApi.headOfficeOrg({ directorate, sub_directorate: subDirectorate || undefined })
      } catch {
        // The saved values stay; picking the field again asks again.
      } finally {
        reading[key] = false
      }
    }
    return lists[key]
  }
  watch([() => state.directorate, () => state.sub_directorate, fromStructure], ([directorate, subDirectorate, used]) => {
    if (!used || !directorate) return
    void read(directorate)
    if (subDirectorate) void read(directorate, subDirectorate)
  }, { immediate: true })

  const underDirectorate = computed(() => (state.directorate ? lists[keyOf(state.directorate)] : undefined))
  const underSubDirectorate = computed(() =>
    state.directorate && state.sub_directorate ? lists[keyOf(state.directorate, state.sub_directorate)] : undefined)

  const directorateItems = computed(() => raWithCurrent(structure.value?.directorates ?? [], state.directorate))
  const subDirectorateItems = computed(() => raWithCurrent(underDirectorate.value?.sub_directorates ?? [], state.sub_directorate))
  const groupItems = computed(() => raWithCurrent(underSubDirectorate.value?.groups ?? [], state.org_group))
  const subDirectorateLoading = computed(() => Boolean(state.directorate && reading[keyOf(state.directorate)]))
  const groupLoading = computed(() =>
    Boolean(state.sub_directorate && reading[keyOf(state.directorate, state.sub_directorate)]))

  /** Every Sub Directorate needs its Group, except one the structure gives none. */
  const groupRequired = computed(() => !underSubDirectorate.value || underSubDirectorate.value.groups.length > 0)
  const groupHelp = computed(() =>
    underSubDirectorate.value && !underSubDirectorate.value.groups.length ? 'This sub directorate has no groups.' : undefined)

  /** The field whose saved value the structure no longer has (once its list is read). */
  const stale = computed(() => {
    const out: Partial<Record<keyof RaOfficeOrgState, string>> = {}
    if (!fromStructure.value) return out
    if (state.directorate && !(structure.value?.directorates ?? []).includes(state.directorate)) {
      out.directorate = 'This directorate is no longer in the organization structure. Choose another.'
    } else if (state.sub_directorate && underDirectorate.value && !underDirectorate.value.sub_directorates.includes(state.sub_directorate)) {
      out.sub_directorate = 'This sub directorate is no longer under the directorate. Choose another.'
    } else if (state.org_group && underSubDirectorate.value && !underSubDirectorate.value.groups.includes(state.org_group)) {
      out.org_group = 'This group is no longer under the sub directorate. Choose another.'
    }
    return out
  })

  /** A new Directorate: its Sub Directorate and Group are picked again. */
  function pickDirectorate(value: string | null | undefined) {
    const directorate = value ?? ''
    if (directorate === state.directorate) return
    Object.assign(state, { directorate, sub_directorate: '', org_group: '' })
  }
  /** A new Sub Directorate: its Group is picked again. */
  function pickSubDirectorate(value: string | null | undefined) {
    const subDirectorate = value ?? ''
    if (subDirectorate === state.sub_directorate) return
    Object.assign(state, { sub_directorate: subDirectorate, org_group: '' })
  }
  function pickGroup(value: string | null | undefined) {
    state.org_group = value ?? ''
  }
  /** Without the structure: a field picked (or typed) from the user master. */
  function setField(key: keyof RaOfficeOrgState, value: string | null | undefined) {
    state[key] = value ?? ''
  }

  /** Fills an empty organization with `own` (the signed-in user's), as far as the structure
   *  has it: each field only when the one before was filled. */
  async function prefill(own: Partial<RaOfficeOrgState>) {
    if (!fromStructure.value || state.directorate || state.sub_directorate || state.org_group) return
    const directorate = own.directorate ?? ''
    if (!structure.value?.directorates.includes(directorate)) return
    const subs = await read(directorate)
    const subDirectorate = own.sub_directorate ?? ''
    const next: RaOfficeOrgState = { directorate, sub_directorate: '', org_group: '' }
    if (subs?.sub_directorates.includes(subDirectorate)) {
      next.sub_directorate = subDirectorate
      const groups = await read(directorate, subDirectorate)
      if (groups?.groups.includes(own.org_group ?? '')) next.org_group = own.org_group!
    }
    if (!state.directorate && !state.sub_directorate && !state.org_group) Object.assign(state, next)
  }

  return {
    structure,
    structureStatus,
    fromStructure,
    directorateItems,
    subDirectorateItems,
    groupItems,
    subDirectorateLoading,
    groupLoading,
    groupRequired,
    groupHelp,
    stale,
    pickDirectorate,
    pickSubDirectorate,
    pickGroup,
    setField,
    prefill,
  }
}

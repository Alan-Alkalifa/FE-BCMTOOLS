/**
 * What the places behind a building's contacts show now (RaContactsForm): a contact picked from a
 * place keeps its `osm_ref`, and the place's shown values may have changed since (a BCM
 * Administrator corrected it, or the Sites admin did). The contact itself never changes by
 * itself: the form offers "Update from place".
 */
import type { RaEmergencyPlace, RaNearbySource } from '~/composables/useRaLookups'

/** An OpenStreetMap element was saved as "node/123" before it was "osm:node/123". */
export function placeRef(ref: string): string {
  return /^(?:node|way|relation)\//.test(ref) ? `osm:${ref}` : ref
}

// The API reads this many references at a time.
const MAX_REFS = 50

export function useRaContactPlaces(refs: () => string[]) {
  const places = shallowRef(new Map<string, RaEmergencyPlace>())
  const source = ref<RaNearbySource>()
  let latest = 0

  async function load() {
    const mine = ++latest
    const wanted = [...new Set(refs().filter(Boolean).map(placeRef))]
    if (!wanted.length) {
      places.value = new Map()
      return
    }
    try {
      const found = new Map<string, RaEmergencyPlace>()
      for (let start = 0; start < wanted.length; start += MAX_REFS) {
        const answer = await raLookupApi.placesByRef(wanted.slice(start, start + MAX_REFS))
        for (const place of answer.places) found.set(place.osm_ref, place)
        source.value = answer.source ?? source.value
      }
      if (mine === latest) places.value = found
    } catch {
      // The contacts stand as they are; the places are an addition.
      if (mine === latest) places.value = new Map()
    }
  }

  watch(() => [...new Set(refs().filter(Boolean).map(placeRef))].sort().join(','), load, { immediate: true })

  /** A place corrected here: show it at once. */
  function replace(place: RaEmergencyPlace) {
    places.value = new Map(places.value).set(place.osm_ref, place)
  }

  return { places, source, reload: load, replace }
}

/**
 * Lookups behind a building's data: the Region and Group of a head office building (from the
 * organization structure), Indonesia's regions for its address (province to postal code, and
 * boundaries; the backend reads emsifa's API Wilayah Indonesia) and the nearest hospitals,
 * police and fire stations (OpenStreetMap data, from Geoapify or the public Overpass server).
 */
import type { RaPin } from '~/composables/useRa'

/** A head office building's options: every Sub Directorate and, for one asked for, the
 *  Directorates it belongs to and its Groups. */
export interface RaHeadOfficeOrg {
  sub_directorates: string[]
  directorates: string[]
  groups: string[]
}

/** A province, city (regency) or district by its Kemendagri code ("31.74"). */
export interface RaRegion {
  id: string
  name: string
}

export interface RaVillage extends RaRegion {
  postal_code: string | null
  lat: number | null
  lng: number | null
}

/** A village of a postal code, with where it is. */
export interface RaPostalVillage extends RaRegion {
  postal_code: string | null
  province: RaRegion
  regency: RaRegion
  district: RaRegion
}

export interface RaRegionBoundary {
  id: string
  /** Rings of [latitude, longitude] points. */
  polygons: [number, number][][]
}

export type RaNearbyKind = 'hospital' | 'police' | 'fire_brigade'

export interface RaNearbyPlace {
  name: string
  /** Empty when OpenStreetMap has none. */
  phone: string
  address: string
  latitude: number
  longitude: number
  distance_km: number
  /** What a contact keeps: "osm:node/123", "geoapify:<id>", or "node/123" (an older backend). */
  osm_ref: string
  /** Other records of the same place merged into it: a contact saved with one is this place. */
  also_refs?: string[]
  /** The place on openstreetmap.org; null when its OpenStreetMap element isn't known. */
  url: string | null
}

/** Who answered a lookup, which the credit follows. */
export type RaNearbySource = 'geoapify' | 'overpass'

export interface RaNearbyEmergency {
  /** False: switched off in Sites configuration. */
  enabled: boolean
  /** Optional: a backend before Geoapify answers from Overpass. */
  source?: RaNearbySource
  radius_km: number
  kinds: Record<RaNearbyKind, RaNearbyPlace[]>
}

export const RA_OSM_COPYRIGHT = 'https://www.openstreetmap.org/copyright'
export const RA_GEOAPIFY_URL = 'https://www.geoapify.com/'

// The region list hardly changes: each list is asked for once per visit. A failed one is
// forgotten, so "Try again" asks again.
const regions = new Map<string, Promise<unknown>>()

function region<T>(path: string): Promise<T> {
  let found = regions.get(path) as Promise<T> | undefined
  if (!found) {
    found = $fetch<T>(`/api/wilayah/${path}`).catch((error: unknown) => {
      regions.delete(path)
      throw error
    })
    regions.set(path, found)
  }
  return found
}

const items = <T>(path: string) => region<{ items: T[] }>(path).then((answer) => answer.items)
const code = (value: string) => encodeURIComponent(value)

export const raLookupApi = {
  headOfficeOrg: (subDirectorate?: string) =>
    $fetch<RaHeadOfficeOrg>('/api/ra/org-options', {
      query: subDirectorate ? { sub_directorate: subDirectorate } : {},
    }),
  provinces: () => items<RaRegion>('provinces'),
  regencies: (province: string) => items<RaRegion>(`regencies/${code(province)}`),
  districts: (regency: string) => items<RaRegion>(`districts/${code(regency)}`),
  villages: (district: string) => items<RaVillage>(`villages/${code(district)}`),
  postalCode: (zip: string) => items<RaPostalVillage>(`postal-codes/${code(zip)}`),
  boundary: (id: string) => region<RaRegionBoundary>(`paths/${code(id)}`),
  /** Around a saved building's pin, or (a building not saved yet) around a position. */
  nearby: (locationId: number | null, pin: RaPin) => locationId
    ? $fetch<RaNearbyEmergency>(`/api/ra/locations/${locationId}/nearby-emergency`)
    : $fetch<RaNearbyEmergency>('/api/ra/nearby-emergency', { query: { lat: pin.lat, lng: pin.lng } }),
}

/** A zip code's area on the map: the outlines of the villages that use it, and (when none has
 *  an outline) their positions. */
export interface RaZipArea {
  zip: string
  polygons: [number, number][][]
  points: [number, number][]
}

// A postal code is a handful of villages; more would be a source gone wrong.
const MAX_VILLAGES = 30

async function zipArea(zip: string): Promise<RaZipArea | null> {
  const villages = (await raLookupApi.postalCode(zip)).slice(0, MAX_VILLAGES)
  if (!villages.length) return null
  const outlines = await Promise.all(villages.map((village) =>
    raLookupApi.boundary(village.id).then((found) => found.polygons).catch(() => [])))
  const polygons = outlines.flat()
  if (polygons.length) return { zip, polygons, points: [] }
  // Without boundaries, the villages' coordinates (listed per district).
  const wanted = new Set(villages.map((village) => village.id))
  const districts = [...new Set(villages.map((village) => village.district.id))]
  const listed = (await Promise.all(districts.map((district) => raLookupApi.villages(district)))).flat()
  const points = listed.flatMap((village): [number, number][] =>
    wanted.has(village.id) && village.lat != null && village.lng != null ? [[village.lat, village.lng]] : [])
  return points.length ? { zip, polygons, points } : null
}

/** The area of a zip code, as it changes. `state`: whether it is being read, is shown, has no
 *  area or couldn't be read. Only five-digit codes are looked up. */
export function useRaZipArea(zip: MaybeRefOrGetter<string | null | undefined>) {
  const area = shallowRef<RaZipArea | null>(null)
  const state = ref<'none' | 'loading' | 'shown' | 'empty' | 'failed'>('none')
  let latest = 0
  watch(() => toValue(zip)?.trim() ?? '', async (value) => {
    const mine = ++latest
    area.value = null
    if (!/^\d{5}$/.test(value)) {
      state.value = 'none'
      return
    }
    state.value = 'loading'
    try {
      const found = await zipArea(value)
      if (mine !== latest) return
      area.value = found
      state.value = found ? 'shown' : 'empty'
    } catch {
      if (mine === latest) state.value = 'failed'
    }
  }, { immediate: true })
  return { area, state }
}

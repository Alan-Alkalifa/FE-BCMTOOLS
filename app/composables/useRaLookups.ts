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
  /** The place in the emergency places table: what "Edit place" changes. Optional: an older backend. */
  id?: number
  /** The shown name, phone and address: the administrator's if set, else Geoapify's. */
  name: string
  /** Empty when neither has one. */
  phone: string
  address: string
  /** Name, phone and address are all present: those come first. Optional: an older backend. */
  complete?: boolean
  latitude: number
  longitude: number
  /** Null in a city's list (no pin to measure from). */
  distance_km: number | null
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
  /** False: switched off in RA configuration. */
  enabled: boolean
  /** Optional: a backend before Geoapify answers from Overpass. */
  source?: RaNearbySource
  radius_km: number
  kinds: Record<RaNearbyKind, RaNearbyPlace[]>
  /** Without a pin: the city the places are of, and whether its places have been read yet. */
  area?: { province: string | null, city: string, read: boolean } | null
}

/** What a lookup is for: around a pin, or (without one) the places of a city. */
export interface RaNearbyQuery {
  pin?: RaPin | null
  province?: string | null
  city?: string | null
  /** The city's Kemendagri code ("32.73") when it was picked from the region list. */
  regencyCode?: string | null
}

/** A hospital, police station or fire station of the emergency places table. */
export interface RaEmergencyPlace {
  id: number
  osm_ref: string
  category: RaNearbyKind
  province: string | null
  city: string | null
  /** The shown values: the administrator's if set, else Geoapify's. */
  name: string
  address: string
  phone: string
  complete: boolean
  /** Where the place is (WGS 84): what the building's map pins. */
  latitude?: number | null
  longitude?: number | null
  notes: string | null
  /** Hidden or closed places are left out of the pickers. */
  status: 'hidden' | 'closed' | null
  verified_by_name: string | null
  verified_at: string | null
  /** Geoapify's own values. */
  source: { name: string | null, address: string | null, phone: string | null, website: string | null }
  url: string | null
}

export interface RaEmergencyPlaceEdit {
  name?: string | null
  address?: string | null
  phone?: string | null
  notes?: string | null
  status?: 'hidden' | 'closed' | null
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
  /** The organization structure narrowed by the fields picked before (blank ones are left out). */
  headOfficeOrg: (picked: { directorate?: string, sub_directorate?: string } = {}) =>
    $fetch<RaHeadOfficeOrg>('/api/ra/org-options', {
      query: Object.fromEntries(Object.entries(picked).filter(([, value]) => value)),
    }),
  provinces: () => items<RaRegion>('provinces'),
  regencies: (province: string) => items<RaRegion>(`regencies/${code(province)}`),
  districts: (regency: string) => items<RaRegion>(`districts/${code(regency)}`),
  villages: (district: string) => items<RaVillage>(`villages/${code(district)}`),
  postalCode: (zip: string) => items<RaPostalVillage>(`postal-codes/${code(zip)}`),
  boundary: (id: string) => region<RaRegionBoundary>(`paths/${code(id)}`),
  /** Around the building's pin, or without one the places of its city: taken from the form, so
   *  it works before the building or assessment is saved. */
  nearby: ({ pin, province, city, regencyCode }: RaNearbyQuery) =>
    $fetch<RaNearbyEmergency>('/api/ra/nearby-emergency', {
      query: {
        ...(pin ? { lat: pin.lat, lng: pin.lng } : {}),
        ...(province ? { province } : {}),
        ...(city ? { city } : {}),
        ...(regencyCode ? { regency_code: regencyCode } : {}),
      },
    }),
  /** What the places of some contacts show now, and who they are credited to. */
  placesByRef: (refs: string[]) =>
    $fetch<{ places: RaEmergencyPlace[], source?: RaNearbySource }>('/api/ra/emergency-places', {
      query: { osm_ref: refs },
    }),
  emergencyPlace: (id: number) => $fetch<RaEmergencyPlace>(`/api/ra/emergency-places/${id}`),
  /** A BCM Administrator's correction of a place (ra.manage or ra_branch.manage). */
  editPlace: (id: number, body: RaEmergencyPlaceEdit) =>
    $fetch<RaEmergencyPlace>(`/api/ra/emergency-places/${id}`, { method: 'PATCH', body }),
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

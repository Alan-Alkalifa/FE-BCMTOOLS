/**
 * The mocked lookups of a building's data, answering as the backend does: the head office
 * Region and Group (GET /api/ra/org-options), the region list (GET /api/wilayah/*) and the
 * nearby emergency places (Geoapify, or the Overpass fallback).
 */
import type { Page, Route } from '@playwright/test'

// --- a head office building's Region and Group ---------------------------------------------------

/** Sub Directorate → the Directorates it is in, and its Groups. */
export const STRUCTURE: Record<string, { directorates: string[], groups: string[] }> = {
  'General Services': { directorates: ['OPS'], groups: ['Building Management', 'Facilities'] },
  'Shared Services': { directorates: ['OPS', 'Technology'], groups: ['Clearing'] },
  'Digital': { directorates: ['Technology'], groups: [] },
}

// --- the region list ---------------------------------------------------------------------------

const region = (id: string, name: string) => ({ id, name })
const DKI = region('31', 'DKI Jakarta')
const JABAR = region('32', 'Jawa Barat')
const SOUTH = region('31.74', 'Kota Jakarta Selatan')
const CENTRE = region('31.71', 'Kota Jakarta Pusat')
const BANDUNG = region('32.73', 'Kota Bandung')
const KEBAYORAN = region('31.74.07', 'Kebayoran Baru')
const SETIABUDI = region('31.74.02', 'Setiabudi')
const MENTENG = region('31.71.01', 'Menteng')
const WETAN = region('32.73.09', 'Bandung Wetan')

const PROVINCES = [DKI, JABAR]
const REGENCIES: Record<string, unknown[]> = { [DKI.id]: [CENTRE, SOUTH], [JABAR.id]: [BANDUNG] }
const DISTRICTS: Record<string, unknown[]> = { [SOUTH.id]: [KEBAYORAN, SETIABUDI], [CENTRE.id]: [MENTENG], [BANDUNG.id]: [WETAN] }

function village(id: string, name: string, zip: string, province: object, regency: object, district: { id: string }, lat: number, lng: number) {
  return { id, name, postal_code: zip, lat, lng, province, regency, district }
}
export const VILLAGES = [
  village('31.74.07.1001', 'Melawai', '12160', DKI, SOUTH, KEBAYORAN, -6.2456, 106.8022),
  village('31.74.07.1007', 'Pulo', '12160', DKI, SOUTH, KEBAYORAN, -6.2459, 106.809),
  village('31.74.07.1002', 'Gunung', '12120', DKI, SOUTH, KEBAYORAN, -6.2359, 106.7928),
  village('31.74.02.1001', 'Karet', '12920', DKI, SOUTH, SETIABUDI, -6.2196, 106.829),
  // A code shared by two districts.
  village('31.71.01.1001', 'Cikini', '10330', DKI, CENTRE, MENTENG, -6.1915, 106.8406),
  village('32.73.09.1003', 'Citarum', '10330', JABAR, BANDUNG, WETAN, -6.9025, 107.6187),
]

/** A small square around a village's position, as its boundary. */
function outline(lat: number, lng: number) {
  const d = 0.004
  return [[[lat - d, lng - d], [lat - d, lng + d], [lat + d, lng + d], [lat + d, lng - d], [lat - d, lng - d]]]
}

// --- nearby emergency places -------------------------------------------------------------------

const place = (element: string, name: string, distance: number, extra: Partial<{ phone: string, address: string, osm_ref: string, url: string | null }> = {}) => {
  const shown = { name, phone: '', address: '', ...extra }
  return {
    id: Number(element.split('/')[1]),
    name,
    phone: '',
    address: '',
    latitude: -6.27,
    longitude: 106.72,
    distance_km: distance as number | null,
    osm_ref: `osm:${element}`,
    url: `https://www.openstreetmap.org/${element}` as string | null,
    ...extra,
    complete: Boolean(shown.name && shown.phone && shown.address),
  }
}
export const NEARBY = {
  enabled: true,
  source: 'geoapify' as 'geoapify' | 'overpass',
  radius_km: 5,
  kinds: {
    hospital: [
      place('node/1', 'RS Pondok Indah', 1.2, { phone: '(021) 765 7525', address: 'Jl. Metro Duta Kav. UE, Jakarta Selatan' }),
      // Without its OpenStreetMap element: known by Geoapify's id, with no page to open.
      place('node/2', 'RS Premier Bintaro', 2.4, { phone: '(021) 762 5500', address: 'Jl. MH Thamrin, Tangerang Selatan', osm_ref: 'geoapify:51abc', url: null }),
    ],
    police: [place('way/3', 'Polsek Pondok Aren', 0.8, { address: 'Jl. Graha Raya' })],
    fire_brigade: [place('node/4', 'Pos Damkar Bintaro', 3.1, { phone: '113', address: 'Jl. Boulevard Bintaro' })],
  },
}

/** A place of the emergency places table as the review and the building form read it. */
export function emergencyPlace(found: ReturnType<typeof place>, category: string, extra: Record<string, unknown> = {}) {
  return {
    id: found.id,
    osm_ref: found.osm_ref,
    category,
    province: 'DKI Jakarta',
    city: 'Jakarta Selatan',
    name: found.name,
    address: found.address,
    phone: found.phone,
    complete: found.complete,
    notes: null,
    status: null,
    verified_by_name: null,
    verified_at: null,
    source: { name: found.name, address: found.address, phone: found.phone, website: null },
    url: found.url,
    ...extra,
  }
}

export interface LookupOptions {
  /** The region list can't be reached (503). */
  wilayahDown?: boolean
  /** No organization structure: a head office building picks in Organization. */
  noStructure?: boolean
  /** The nearby places: found (the default), switched off, unreachable or used up. */
  nearby?: 'found' | 'off' | 'down' | 'limit'
  /** Who answers them (Geoapify by default). */
  source?: 'geoapify' | 'overpass'
  /** What the table shows now for a place (by `osm_ref`), when it isn't what the lookup found. */
  shown?: Record<string, Record<string, unknown>>
  /** Without a pin: the city's places haven't been read yet (none, and `area.read` false). */
  cityNotRead?: boolean
}

export async function mockRaLookups(page: Page, options: LookupOptions = {}) {
  /** The paths asked for, in order. */
  const log = { wilayah: [] as string[], nearby: [] as string[], places: [] as string[][], edits: [] as { id: number, body: Record<string, unknown> }[] }

  // As the API: every Directorate; the Sub Directorates (under the Directorate when given);
  // with a Sub Directorate, its Groups (and, without a Directorate, the ones it is in).
  await page.route(/\/api\/ra\/org-options/, (route) => {
    const query = new URL(route.request().url()).searchParams
    const directorate = query.get('directorate')
    const picked = query.get('sub_directorate')
    const found = picked ? STRUCTURE[picked] : undefined
    const all = [...new Set(Object.values(STRUCTURE).flatMap((row) => row.directorates))]
    const subs = Object.keys(STRUCTURE).filter((name) => !directorate || STRUCTURE[name]!.directorates.includes(directorate))
    return route.fulfill({ json: options.noStructure
      ? { directorates: [], sub_directorates: [], groups: [] }
      : { directorates: picked && !directorate ? found?.directorates ?? [] : all, sub_directorates: subs, groups: found?.groups ?? [] } })
  })

  await page.route(/\/api\/wilayah\//, (route: Route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/wilayah/', '')
    log.wilayah.push(path)
    if (options.wilayahDown) {
      return route.fulfill({ status: 503, json: { error: 'service_unavailable', message: 'The region list can\'t be reached right now.' } })
    }
    const [list, id = ''] = path.split('/')
    if (list === 'provinces') return route.fulfill({ json: { items: PROVINCES } })
    if (list === 'regencies') return route.fulfill({ json: { items: REGENCIES[id] ?? [] } })
    if (list === 'districts') return route.fulfill({ json: { items: DISTRICTS[id] ?? [] } })
    if (list === 'villages') return route.fulfill({ json: { items: VILLAGES.filter((item) => item.district.id === id) } })
    if (list === 'postal-codes') return route.fulfill({ json: { items: VILLAGES.filter((item) => item.postal_code === id) } })
    const found = VILLAGES.find((item) => item.id === id)
    return found
      ? route.fulfill({ json: { id, polygons: outline(found.lat, found.lng) } })
      : route.fulfill({ status: 404, json: { error: 'not_found' } })
  })

  await page.route(/\/api\/ra\/(locations\/\d+\/)?nearby-emergency/, (route) => {
    const url = new URL(route.request().url())
    log.nearby.push(url.pathname + url.search)
    if (options.nearby === 'down') {
      return route.fulfill({ status: 503, json: { error: 'service_unavailable', message: 'Nearby places can\'t be looked up right now.' } })
    }
    if (options.nearby === 'limit') {
      return route.fulfill({ status: 429, json: { error: 'too_many_requests', message: 'Nearby places can\'t be looked up again today.' } })
    }
    if (options.nearby === 'off') {
      return route.fulfill({ json: { ...NEARBY, enabled: false, kinds: { hospital: [], police: [], fire_brigade: [] } } })
    }
    if (!url.searchParams.has('lat')) {
      // Without a pin: the city's places by name, with no distances.
      const named = (items: ReturnType<typeof place>[]) => items
        .map((item) => ({ ...item, distance_km: null }))
        .sort((a, b) => Number(b.complete) - Number(a.complete) || a.name.localeCompare(b.name))
      const none = options.cityNotRead
      return route.fulfill({ json: {
        ...NEARBY,
        source: options.source ?? NEARBY.source,
        kinds: {
          hospital: none ? [] : named(NEARBY.kinds.hospital),
          police: none ? [] : named(NEARBY.kinds.police),
          fire_brigade: none ? [] : named(NEARBY.kinds.fire_brigade),
        },
        area: { province: url.searchParams.get('province'), city: url.searchParams.get('city'), read: !none },
      } })
    }
    return route.fulfill({ json: { ...NEARBY, source: options.source ?? NEARBY.source, area: null } })
  })

  const table = [
    ...NEARBY.kinds.hospital.map((item) => emergencyPlace(item, 'hospital')),
    ...NEARBY.kinds.police.map((item) => emergencyPlace(item, 'police')),
    ...NEARBY.kinds.fire_brigade.map((item) => emergencyPlace(item, 'fire_brigade')),
  ].map((item) => ({ ...item, ...options.shown?.[item.osm_ref] }))

  await page.route(/\/api\/ra\/emergency-places(\?.*)?$/, (route) => {
    const refs = new URL(route.request().url()).searchParams.getAll('osm_ref')
    log.places.push(refs)
    return route.fulfill({ json: { places: table.filter((item) => refs.includes(item.osm_ref)), source: options.source ?? NEARBY.source } })
  })

  await page.route(/\/api\/ra\/emergency-places\/\d+$/, (route) => {
    const id = Number(new URL(route.request().url()).pathname.split('/').at(-1))
    const found = table.find((item) => item.id === id)
    if (!found) return route.fulfill({ status: 404, json: { error: 'not_found' } })
    if (route.request().method() === 'GET') return route.fulfill({ json: found })
    const body = route.request().postDataJSON() as Record<string, unknown>
    log.edits.push({ id, body })
    Object.assign(found, body)
    return route.fulfill({ json: found })
  })

  return log
}

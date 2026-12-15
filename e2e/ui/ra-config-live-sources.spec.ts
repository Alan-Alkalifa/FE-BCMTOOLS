import { expect, test, type Page } from '@playwright/test'
import { signIn } from '../fixtures/auth'

test.setTimeout(90_000)

type Call = { method: string, path: string, body: unknown }

const VERSION = {
  id: 1, code: '2025-r4', kind: 'head_office', name: 'RA 2025 r4', status: 'active', notes: null, based_on: null,
  created_by: null, created_at: '2026-10-20T02:00:00Z', requested_by: null, requested_by_id: null, requested_at: null,
  published_by: null, published_at: null, used_by: 3, problems: [],
  can: { edit: false, request_publish: false, withdraw_request: false, publish: false, discard: false },
}

/** Administration > RA configuration > Past disasters and Emergency places: GET, PUT and POST
 *  /api/admin/ra-config/* answered from state, every call kept. */
async function mockLiveSources(page: Page, permissions?: string[]) {
  await signIn(page, permissions ? { permissions } : undefined)
  const calls: Call[] = []
  // RA configuration > Past disasters (BNPB's DIBI).
  let dibi = {
    enabled: true, every_days: 7, years: 10, synced_at: '2026-11-16T03:00:00Z' as string | null, tried_at: '2026-11-16T03:00:00Z' as string | null,
    error: '2016: HTTP 504 on /api/v1/chart/data.' as string | null, rows: 41250, first: '2016-01-01T02:00:00Z', last: '2026-11-11T04:00:00Z', source: 'https://dibi.bnpb.go.id',
    categories: [
      { category: 'Banjir', rows: 18000, hazard_code: 'H01' as string | null },
      { category: 'Kebakaran hutan dan lahan', rows: 5200, hazard_code: null as string | null },
    ],
  }
  // RA configuration > Past disasters, the stored DIBI records by area.
  const areas = [
    { area_key: 'cianjur', area: 'Cianjur, Jawa Barat', times: 731, affected_buildings: 0 },
    { area_key: 'jaksel', area: 'Kota Adm. Jakarta Selatan, DKI Jakarta', times: 169, affected_buildings: 2 },
  ]
  const happened = {
    cianjur: {
      records: [
        { event_type: '', hazard_type: 'Kekeringan', hazard: 'Kekeringan', year: 2026, month: 8, times: 4 },
      ],
      buildings: [],
    },
    jaksel: {
      records: [
        // As the server sends them: the newest year, then the newest month, first.
        { event_type: 'disaster', hazard_type: 'Banjir', hazard: 'Banjir', year: 2026, month: 4, times: 7 },
        { event_type: 'disaster', hazard_type: 'Banjir', hazard: 'Banjir', year: 2026, month: 3, times: 5 },
        { event_type: '', hazard_type: 'Kebakaran permukiman', hazard: 'Kebakaran Gedung dan Permukiman', year: 2025, month: 1, times: 3 },
      ],
      buildings: [
        { id: 7, code: 'HO-0007', name: 'Griya CIMB Niaga 2', kind: 'head_office', city: 'Jakarta Selatan' },
        { id: 9, code: 'BR-0009', name: 'KC Fatmawati', kind: 'branch', city: null },
      ],
    },
  }
  // RA configuration > Past disasters, WHO's outbreak news and OpenAQ's air quality.
  let outbreaks = {
    enabled: true, hazard_code: 'H11', country: 'Indonesia', synced_at: '2026-11-17T03:00:00Z' as string | null, tried_at: '2026-11-17T03:00:00Z',
    error: null as string | null, rows: 154, first: '1996-06-14', last: '2024-01-11', source: 'https://www.who.int/api/news/diseaseoutbreaknews',
  }
  let air = {
    enabled: true, configured: false, hazard_code: 'H10', threshold: 55.4, every_days: 7, tried_at: null, error: null as string | null,
    locations: 40, read: 12, with_station: 9, last_read_at: '2026-11-17T03:00:00Z' as string | null, per_run: 10, source: 'https://api.openaq.org',
  }
  let weatherStatus = {
    enabled: true, hazard_code: 'H06', polled_at: '2026-11-18T03:50:00Z' as string | null, poll_error: null as string | null, stale: false,
    rows: 840, over_places: 12, active: 31, source: 'BMKG (Badan Meteorologi, Klimatologi, dan Geofisika)', source_url: 'https://www.bmkg.go.id/peringatan-dini',
  }
  let waqi = { configured: false, radius_km: 5, threshold: 101, source: 'World Air Quality Index Project', source_url: 'https://waqi.info' }
  const GDELT_THEMES = { H01: ['NATURAL_DISASTER_FLOODS'] }
  const GDELT_KEYWORDS = { H01: ['banjir', 'flood'], H09: ['kebakaran hutan'] }
  let gdelt = {
    enabled: true, polled_at: '2026-11-23T03:00:00Z' as string | null, poll_error: null as string | null, stale: false, incident_radius_km: 2, every_days: 1,
    hazard_types: { H01: 'disaster', H06: 'disaster', H09: 'disaster', H10: 'incident', H11: 'incident', H12: 'incident' } as Record<string, string>,
    themes: GDELT_THEMES as Record<string, string[]>, keywords: GDELT_KEYWORDS as Record<string, string[]>, default_themes: GDELT_THEMES, default_keywords: GDELT_KEYWORDS,
    themes_url: 'http://data.gdeltproject.org/api/v2/guides/LOOKUP-GKGTHEMES.TXT', points: 420, titles: { kept: 380, dropped: 95, waiting: 12 },
    history: { cities: 14, pairs: 28, read: 20, due: 8, failing: 0, held_from: '2025-11-23', ran_at: '2026-11-23T03:30:00Z', error: 'Medan, H01: GDELT: Please limit requests to one every 5 seconds.' as string | null },
    source: 'The GDELT Project', source_url: 'https://www.gdeltproject.org/',
  }
  let firms = {
    enabled: false, switched_on: true, configured: false, key_url: 'https://firms.modaps.eosdis.nasa.gov/api/map_key/',
    polled_at: null as string | null, poll_error: null as string | null, stale: false, radius_km: 5, hazard_code: 'H09',
    sources: ['VIIRS_SNPP_NRT', 'VIIRS_NOAA20_NRT', 'VIIRS_NOAA21_NRT'], default_sources: ['VIIRS_SNPP_NRT', 'VIIRS_NOAA20_NRT', 'VIIRS_NOAA21_NRT'],
    all_sources: ['VIIRS_SNPP_NRT', 'VIIRS_NOAA20_NRT', 'VIIRS_NOAA21_NRT', 'MODIS_NRT'], confidence: 'nominal', every_days: 1, hotspots: 0,
    history: { buildings: 40, read: 0, due: 40, failing: 0, held_from: null, ran_at: null, error: null },
    source: 'NASA FIRMS (Fire Information for Resource Management System)', source_url: 'https://firms.modaps.eosdis.nasa.gov/',
  }
  let mediacloudStatus = {
    enabled: true, switched_on: true, configured: true, key_url: 'https://search.mediacloud.org/', every_days: 1, collections: [] as { id: number, name: string | null }[],
    history_start: '2016-01-01', hazards: ['H16', 'H19'], example_query: 'article_title:(perampokan OR rampok) AND language:id',
    history: { cities: 514, hazards: 2, complete: 1, read_until: '2019-03-31', due: 1, failing: 0, stories: 48210, tagged: 31877, held_from: '2016-01-01', ran_at: '2026-11-24T03:30:00Z', error: null as string | null },
    source: 'Media Cloud', source_url: 'https://www.mediacloud.org/',
  }
  const GDACS_HAZARDS = { EQ: 'H03', TC: 'H05', FL: 'H01', VO: 'H08', WF: 'H09' }
  let gdacs = {
    enabled: true, polled_at: '2026-11-24T03:00:00Z' as string | null, poll_error: null as string | null, stale: false, radius_km: 100,
    hazards: GDACS_HAZARDS as Record<string, string>, default_hazards: GDACS_HAZARDS, types: ['EQ', 'TC', 'FL', 'VO', 'DR', 'WF'],
    event_types: { EQ: 'Earthquake', TC: 'Tropical cyclone', FL: 'Flood', VO: 'Volcano', DR: 'Drought', WF: 'Forest fire' },
    events: 312, first: '2025-11-24T02:00:00Z', history: { held_from: '2026-03-01', done: false, ran_at: '2026-11-24T03:30:00Z', error: null },
    source: 'GDACS (Global Disaster Alert and Coordination System)', source_url: 'https://www.gdacs.org/',
  }
  // RA configuration > Emergency places (Geoapify, or the Overpass fallback).
  let nearbyPlaces = { enabled: true, radius_km: 5, per_kind: 3, daily_limit: 1000, calls_today: 4, source: 'Geoapify', key_set: true }
  await page.route(/\/api\/ra\/hazard-types/, (route) => route.fulfill({ json: { items: [
    { code: 'H01', no: 1, short_name: 'Banjir/ Banjir Bandang', name: 'Banjir/ Banjir Bandang', category: null, type: 'disaster', default_type: 'disaster' },
    { code: 'H06', no: 6, short_name: 'Cuaca ekstrem', name: 'Cuaca ekstrem', category: null, type: 'disaster', default_type: 'disaster' },
    { code: 'H09', no: 9, short_name: 'Kebakaran dalam skala besar', name: 'Kebakaran dalam skala besar', category: null, type: 'disaster', default_type: 'disaster' },
    { code: 'H10', no: 10, short_name: 'Kabut/Kualitas udara yang buruk', name: 'Kabut / Kualitas udara yang buruk', category: null, type: 'incident', default_type: 'incident' },
    { code: 'H11', no: 11, short_name: 'Wabah Penyakit Epidemi /Pandemi', name: 'Wabah Penyakit Epidemi /Pandemi', category: null, type: 'incident', default_type: 'incident' },
    { code: 'H12', no: 12, short_name: 'Kontaminasi Air', name: 'Kontaminasi Air', category: null, type: 'incident', default_type: 'incident' },
  ], updated_at: null, updated_by: null, can_edit: true } }))
  await page.route(/\/api\/admin\/ra-config/, async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    let body: unknown
    try {
      body = request.postDataJSON()
    } catch {
      body = null
    }
    calls.push({ method: request.method(), path, body })
    if (path.endsWith('/nearby-emergency')) {
      if (request.method() === 'PUT') nearbyPlaces = { ...nearbyPlaces, ...(body as object) }
      return route.fulfill({ json: nearbyPlaces })
    }
    // The page's own data: one active version (these tabs are live, not part of a version).
    if (path.endsWith('/versions')) return route.fulfill({ json: { items: [VERSION], can_start_draft: { head_office: true, branch: true } } })
    if (path.endsWith(`/versions/${VERSION.code}`)) return route.fulfill({ json: VERSION })
    if (path.endsWith('/weather/read')) {
      weatherStatus = { ...weatherStatus, polled_at: null }
      return route.fulfill({ json: weatherStatus })
    }
    if (path.endsWith('/weather') && request.method() === 'PUT') {
      weatherStatus = { ...weatherStatus, ...(body as object) }
      return route.fulfill({ json: weatherStatus })
    }
    if (path.endsWith('/weather')) return route.fulfill({ json: weatherStatus })
    if (path.endsWith('/gdelt/read')) {
      gdelt = { ...gdelt, polled_at: null, history: { ...gdelt.history, read: 0, due: 28 } }
      return route.fulfill({ json: gdelt })
    }
    if (path.endsWith('/gdelt') && request.method() === 'PUT') {
      const sent = body as { themes: Record<string, string[]> }
      if (sent.themes.H09?.includes('wildfire')) {
        return route.fulfill({ status: 422, json: { error: 'validation_failed', details: { 'themes.H09': 'Use GDELT theme names: capital letters, digits and _ (e.g. NATURAL_DISASTER_FLOODS).' } } })
      }
      gdelt = { ...gdelt, ...(body as object) }
      return route.fulfill({ json: gdelt })
    }
    if (path.endsWith('/gdelt')) return route.fulfill({ json: gdelt })
    if (path.endsWith('/mediacloud/collections')) {
      const q = new URL(request.url()).searchParams.get('q') ?? ''
      const all = [
        { id: 34412118, name: 'Indonesia - National', sources: 120, description: null },
        { id: 38376341, name: 'Indonesia - State & Local', sources: 310, description: null },
        { id: 38379954, name: 'Indonesia Election Study', sources: 45, description: null },
      ]
      return route.fulfill({ json: { items: all.filter((item) => item.name.toLowerCase().includes(q.toLowerCase())) } })
    }
    if (path.endsWith('/mediacloud/read')) {
      mediacloudStatus = { ...mediacloudStatus, history: { ...mediacloudStatus.history, due: 2 } }
      return route.fulfill({ json: mediacloudStatus })
    }
    if (path.endsWith('/mediacloud') && request.method() === 'PUT') {
      const sent = body as { enabled: boolean, collections: unknown[] }
      if (sent.enabled && !sent.collections.length) {
        return route.fulfill({ status: 422, json: { error: 'validation_failed', details: { collections: 'Pick at least one collection.' } } })
      }
      mediacloudStatus = { ...mediacloudStatus, ...(body as object) }
      return route.fulfill({ json: mediacloudStatus })
    }
    if (path.endsWith('/mediacloud')) return route.fulfill({ json: mediacloudStatus })
    if (path.endsWith('/firms/read')) return route.fulfill({ json: firms })
    if (path.endsWith('/firms') && request.method() === 'PUT') {
      firms = { ...firms, ...(body as object), switched_on: (body as { enabled: boolean }).enabled }
      return route.fulfill({ json: firms })
    }
    if (path.endsWith('/firms')) return route.fulfill({ json: firms })
    if (path.endsWith('/gdacs/read')) {
      gdacs = { ...gdacs, polled_at: null }
      return route.fulfill({ json: gdacs })
    }
    if (path.endsWith('/gdacs') && request.method() === 'PUT') {
      const sent = body as { hazards: Record<string, string | null> }
      gdacs = { ...gdacs, ...(body as object), hazards: Object.fromEntries(Object.entries(sent.hazards).filter(([, code]) => code)) as Record<string, string> }
      return route.fulfill({ json: gdacs })
    }
    if (path.endsWith('/gdacs')) return route.fulfill({ json: gdacs })
    if (path.endsWith('/waqi') && request.method() === 'PUT') {
      waqi = { ...waqi, ...(body as object) }
      return route.fulfill({ json: waqi })
    }
    if (path.endsWith('/waqi')) return route.fulfill({ json: waqi })
    if (path.endsWith('/outbreaks/read')) {
      outbreaks = { ...outbreaks, error: 'HTTP 503 from WHO.' }
      return route.fulfill({ json: outbreaks })
    }
    if (path.endsWith('/outbreaks') && request.method() === 'PUT') {
      outbreaks = { ...outbreaks, ...(body as object) }
      return route.fulfill({ json: outbreaks })
    }
    if (path.endsWith('/outbreaks')) return route.fulfill({ json: outbreaks })
    if (path.endsWith('/air-quality/read')) {
      air = { ...air, read: 0 }
      return route.fulfill({ json: air })
    }
    if (path.endsWith('/air-quality') && request.method() === 'PUT') {
      air = { ...air, ...(body as object), read: 0 }
      return route.fulfill({ json: air })
    }
    if (path.endsWith('/air-quality')) return route.fulfill({ json: air })
    if (path.endsWith('/dibi/records/filters')) {
      return route.fulfill({ json: { event_types: ['disaster', 'incident'], hazard_types: ['Banjir', 'Kebakaran permukiman', 'Kekeringan'], hazards: ['Banjir', 'Kekeringan'], years: [2026, 2025, 2024] } })
    }
    if (path.endsWith('/dibi/records/export')) {
      calls.push({ method: 'GET', path: `${path}${new URL(request.url()).search}`, body: null })
      return route.fulfill({ body: 'xlsx', headers: { 'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'content-disposition': 'attachment; filename=dibi-records-2026-11-30.xlsx' } })
    }
    if (path.endsWith('/dibi/records/area')) {
      const query = new URL(request.url()).searchParams
      calls.push({ method: 'GET', path: `${path}?${query}`, body: null })
      const found = areas.find((row) => row.area_key === query.get('area_key'))!
      const detail = happened[found.area_key as keyof typeof happened]
      return route.fulfill({ json: { area_key: found.area_key, area: found.area, times: found.times, ...detail } })
    }
    if (path.endsWith('/dibi/records')) {
      const query = new URL(request.url()).searchParams
      calls.push({ method: 'GET', path: `${path}?${query}`, body: null })
      const found = areas.filter((row) => (!query.get('q') || row.area.toLowerCase().includes(query.get('q')!.toLowerCase()))
        && (!query.get('affected') || (query.get('affected') === 'with') === (row.affected_buildings > 0)))
      const all = found.length === areas.length
      return route.fulfill({ json: { items: found, total_areas: all ? 511 : found.length, total_events: all ? 47878 : found.reduce((sum, row) => sum + row.times, 0), page: Number(query.get('page')), page_size: Number(query.get('page_size')), pages: all ? 26 : Math.min(1, found.length) } })
    }
    if (path.endsWith('/dibi/import')) {
      dibi = { ...dibi, rows: 50000 }
      return route.fulfill({ json: { read: 50000, kept: 49998, skipped: 2, years: [2012, 2026], status: dibi } })
    }
    if (path.endsWith('/dibi/read')) {
      dibi = { ...dibi, synced_at: null, tried_at: null }
      return route.fulfill({ json: dibi })
    }
    if (path.endsWith('/dibi') && request.method() === 'PUT') {
      const sent = body as { enabled: boolean, every_days: number, years: number, hazards: Record<string, string | null> }
      dibi = { ...dibi, ...sent, categories: dibi.categories.map((item) => ({ ...item, hazard_code: sent.hazards[item.category] ?? null })) }
      return route.fulfill({ json: dibi })
    }
    if (path.endsWith('/dibi')) return route.fulfill({ json: dibi })
    return route.fulfill({ status: 404, json: { error: 'not_found' } })
  })
  return calls
}

/** Every button that changes something asks first: confirm the open dialog. */
async function confirmAs(page: Page, action: string) {
  const dialog = page.getByRole('dialog').filter({ has: page.getByRole('button', { name: action, exact: true }) })
  await dialog.getByRole('button', { name: action, exact: true }).click()
  await expect(dialog).toHaveCount(0)
}

test('the nearby emergency places are switched on, with their radius and places per kind', async ({ page }) => {
  const calls = await mockLiveSources(page)
  await page.goto('/admin/ra-config?tab=emergency-places')
  const card = page.getByTestId('nearby-emergency-source')
  await expect(card.getByRole('heading', { name: 'Nearby emergency places' })).toBeVisible({ timeout: 60_000 })
  await expect(card.getByRole('definition').filter({ hasText: /^Geoapify$/ })).toBeVisible()
  await expect(card.getByText('API key set', { exact: true })).toBeVisible()
  await expect(card.getByText('4 of 1.000 calls today')).toBeVisible()
  await expect(card.getByRole('link', { name: 'Geoapify', exact: true })).toHaveAttribute('href', 'https://www.geoapify.com/')
  await expect(card.getByRole('link', { name: '© OpenStreetMap contributors' })).toBeVisible()
  await card.getByRole('spinbutton', { name: 'Radius' }).fill('10')
  await card.getByRole('spinbutton', { name: 'Places per kind' }).fill('2')
  await card.getByRole('switch', { name: 'Suggest nearby places' }).click()
  await card.getByRole('button', { name: 'Save nearby places' }).click()
  await confirmAs(page, 'Save settings')
  await expect(page.getByText('Nearby emergency places saved').first()).toBeVisible()
  expect(calls.filter((call) => call.method === 'PUT').at(-1)).toEqual({
    method: 'PUT', path: '/api/admin/ra-config/nearby-emergency', body: { enabled: false, radius_km: 10, per_kind: 2 },
  })
})

test('the night read of every city\'s places has its settings, status and Read now', async ({ page }) => {
  await mockLiveSources(page)
  const puts: unknown[] = []
  let reads = 0
  const status = {
    enabled: true, radius_km: 5, per_kind: 3, daily_limit: 1000, calls_today: 4, source: 'Geoapify', key_set: true,
    emergency: {
      night_enabled: true, night_credits: 1000, urgent_credits: 300, refresh_days: 30, daily_credits: 2700, credits_today: 120,
      areas: 514, areas_read: 12, places: 340, read_at: '2026-12-09T20:30:00Z', tried_at: null, waiting_until: null, error: 'Geoapify refused the key (401).',
    },
    sites_places: { configured: true, read_at: null, tried_at: null, error: null },
  }
  await page.route(/\/api\/admin\/ra-config\/nearby-emergency/, (route) => {
    const request = route.request()
    if (request.url().endsWith('/read-now')) {
      reads += 1
      return route.fulfill({ json: status })
    }
    if (request.method() === 'PUT') puts.push(request.postDataJSON())
    return route.fulfill({ json: status })
  })
  await page.goto('/admin/ra-config?tab=emergency-places')
  const card = page.getByTestId('nearby-emergency-source')
  await expect(card.getByTestId('emergency-places-status')).toContainText('12 of 514 cities read, 340 places kept. 120 of 2.700 Geoapify credits used today.', { timeout: 60_000 })
  await expect(card.getByTestId('emergency-places-status')).toContainText('Sites corrections not read yet.')
  await expect(card.getByTestId('emergency-places-error')).toContainText('Geoapify refused the key (401).')
  await card.getByRole('spinbutton', { name: 'Night credits' }).fill('800')
  await card.getByRole('switch', { name: 'Read every city\'s places at night' }).click()
  await card.getByRole('button', { name: 'Save nearby places' }).click()
  await confirmAs(page, 'Save settings')
  await expect(page.getByText('Nearby emergency places saved').first()).toBeVisible()
  expect(puts.at(-1)).toEqual({ enabled: true, radius_km: 5, per_kind: 3, night_enabled: false, night_credits: 800, urgent_credits: 300, refresh_days: 30 })
  await card.getByRole('button', { name: 'Read now' }).click()
  await confirmAs(page, 'Read now')
  await expect(page.getByText('Every city is due for a new read').first()).toBeVisible()
  expect(reads).toBe(1)
})

test('without a Geoapify key the nearby places say they use the public server', async ({ page }) => {
  await mockLiveSources(page)
  await page.route(/\/api\/admin\/ra-config\/nearby-emergency/, (route) => route.fulfill({ json: {
    enabled: true, radius_km: 5, per_kind: 3, daily_limit: 1000, calls_today: 0, source: 'OpenStreetMap Overpass (no Geoapify key)', key_set: false,
  } }))
  await page.goto('/admin/ra-config?tab=emergency-places')
  const card = page.getByTestId('nearby-emergency-source')
  await expect(card.getByText('OpenStreetMap Overpass (no Geoapify key)')).toBeVisible({ timeout: 60_000 })
  await expect(card.getByText('No API key (using the public OpenStreetMap server)')).toBeVisible()
  await expect(card.getByText('0 of 1.000 calls today')).toBeVisible()
  await expect(card.getByRole('link', { name: 'Geoapify', exact: true })).toHaveCount(0)
})

test('without ra.config.manage the nearby places are read-only', async ({ page }) => {
  await mockLiveSources(page, ['ra.config.view'])
  await page.goto('/admin/ra-config?tab=emergency-places')
  const card = page.getByTestId('nearby-emergency-source')
  await expect(card.getByRole('switch', { name: 'Suggest nearby places' })).toBeDisabled({ timeout: 60_000 })
  await expect(card.getByRole('button', { name: 'Save nearby places' })).toHaveCount(0)
})

test('past disasters: one row per area, opened to what happened there and to its buildings', async ({ page }) => {
  const calls = await mockLiveSources(page)
  await page.goto('/admin/ra-config?tab=past-disasters')
  const card = page.getByTestId('dibi-records')
  await expect(page.getByTestId('dibi-records-total')).toHaveText('511 areas, 47.878 events', { timeout: 60_000 })
  const table = card.getByRole('table').first()
  await expect(table.locator('thead th')).toHaveText(['', 'Area', 'Times happened', 'Affected buildings'])
  const rows = table.locator('tbody tr')
  await expect(rows.nth(0).locator('td')).toHaveText(['', 'Cianjur, Jawa Barat', '731', ''])
  await expect(rows.nth(1).locator('td')).toHaveText(['', 'Kota Adm. Jakarta Selatan, DKI Jakarta', '169', '2'])
  expect(calls.find((call) => call.path.includes('/dibi/records?'))!.path).toContain('sort=times&order=desc&page=1&page_size=20')
  // Nothing is read for an area until it is opened.
  expect(calls.filter((call) => call.path.includes('/dibi/records/area?'))).toHaveLength(0)

  const open = card.getByRole('button', { name: 'What happened in Kota Adm. Jakarta Selatan, DKI Jakarta' })
  await expect(open).toHaveAttribute('aria-expanded', 'false')
  await open.click()
  await expect(open).toHaveAttribute('aria-expanded', 'true')
  const records = card.getByRole('table', { name: 'What happened in Kota Adm. Jakarta Selatan, DKI Jakarta' })
  await expect(records.locator('thead th')).toHaveText(['Type of event', 'Type of hazard', 'Name of hazard', 'Year', 'Month', 'Times'])
  // Two months of one year are two rows, the month by name, the year without a separator.
  const cells = (index: number) => records.locator('tbody tr').nth(index).locator('td')
  await expect(cells(0)).toHaveText(['Disaster', 'Banjir', 'Banjir', '2026', 'April', '7'])
  await expect(cells(1)).toHaveText(['Disaster', 'Banjir', 'Banjir', '2026', 'March', '5'])
  await expect(cells(2)).toHaveText(['', 'Kebakaran permukiman', 'Kebakaran Gedung dan Permukiman', '2025', 'January', '3'])
  const header = (name: string) => records.locator('thead th').filter({ has: page.getByRole('button', { name, exact: true }) })
  await expect(header('Year')).toHaveAttribute('aria-sort', 'descending')

  // Year or Month sorts by year, then month.
  await header('Year').getByRole('button').click()
  await expect(header('Year')).toHaveAttribute('aria-sort', 'ascending')
  await expect(records.locator('tbody tr td:nth-child(5)')).toHaveText(['January', 'March', 'April'])
  await header('Month').getByRole('button').click()
  await expect(header('Month')).toHaveAttribute('aria-sort', 'descending')
  await expect(header('Year')).not.toHaveAttribute('aria-sort')
  await expect(records.locator('tbody tr td:nth-child(5)')).toHaveText(['April', 'March', 'January'])
  // Another column sorts by itself, then the newest year and month.
  await header('Type of hazard').getByRole('button').click()
  await expect(header('Type of hazard')).toHaveAttribute('aria-sort', 'ascending')
  await expect(records.locator('tbody tr td:nth-child(5)')).toHaveText(['April', 'March', 'January'])
  await header('Type of hazard').getByRole('button').click()
  await expect(records.locator('tbody tr td:nth-child(5)')).toHaveText(['January', 'April', 'March'])
  await header('Times').getByRole('button').click()
  await expect(records.locator('tbody tr td:nth-child(6)')).toHaveText(['7', '5', '3'])
  await expect(page).toHaveURL(/open=jaksel/)
  expect(calls.filter((call) => call.path.includes('/dibi/records/area?'))).toHaveLength(1)

  // The number opens the buildings in a dialog, as a table, each linking to Master building.
  await card.getByRole('button', { name: '2 affected buildings in Kota Adm. Jakarta Selatan, DKI Jakarta' }).click()
  const dialog = page.getByRole('dialog', { name: 'Affected buildings in Kota Adm. Jakarta Selatan, DKI Jakarta' })
  await expect(dialog.getByText('2 buildings', { exact: true })).toBeVisible()
  const list = dialog.getByRole('table')
  await expect(list.locator('thead th')).toHaveText(['Code', 'Name', 'Type', 'City'])
  await expect(list.locator('tbody tr').nth(0).locator('td')).toHaveText(['HO-0007', 'Griya CIMB Niaga 2', 'Head office building', 'Jakarta Selatan'])
  await expect(list.locator('tbody tr').nth(1).locator('td')).toHaveText(['BR-0009', 'KC Fatmawati', 'Branch', '—'])
  await expect(dialog.getByRole('link', { name: 'Griya CIMB Niaga 2' })).toHaveAttribute('href', '/masterdata/masterbuilding/7')
  await expect(dialog.getByRole('link', { name: 'KC Fatmawati' })).toHaveAttribute('href', '/masterdata/masterbuilding/9')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)

  // A reload keeps the area open; the chevron closes it.
  await page.reload()
  await expect(records).toBeVisible({ timeout: 60_000 })
  await open.click()
  await expect(records).toHaveCount(0)
  await expect(page).not.toHaveURL(/open=/)
})

test('past disasters: without sites.master the affected buildings are a plain number', async ({ page }) => {
  await mockLiveSources(page, ['ra.access', 'ra.config.view'])
  await page.goto('/admin/ra-config?tab=past-disasters')
  const card = page.getByTestId('dibi-records')
  const row = card.getByRole('table').first().locator('tbody tr').nth(1)
  await expect(row.locator('td').nth(3)).toHaveText('2', { timeout: 60_000 })
  await expect(row.locator('td').nth(3).getByRole('button')).toHaveCount(0)
  // Reading the records needs only ra.config.view.
  await expect(card.getByRole('button', { name: 'Download' })).toBeEnabled()
})

test('past disasters: searched, filtered, sorted and downloaded, kept in the URL', async ({ page }) => {
  const calls = await mockLiveSources(page)
  await page.goto('/admin/ra-config?tab=past-disasters')
  const card = page.getByTestId('dibi-records')
  const total = page.getByTestId('dibi-records-total')
  await expect(total).toHaveText('511 areas, 47.878 events', { timeout: 60_000 })
  await expect(card.getByRole('button', { name: 'Area', exact: true })).toHaveCount(0)

  await card.getByRole('textbox', { name: 'Search by area, name of hazard or type of hazard' }).fill('jakarta')
  await expect(page).toHaveURL(/q=jakarta/)
  await expect(total).toHaveText('1 area, 169 events')
  await card.getByRole('button', { name: 'Type of Hazard', exact: true }).click()
  await page.getByRole('option', { name: 'Banjir', exact: true }).click()
  await expect(page).toHaveURL(/hazard_type=Banjir/)
  await card.getByRole('button', { name: 'Affected buildings', exact: true }).click()
  await page.getByRole('option', { name: 'With affected buildings' }).click()
  await expect(page).toHaveURL(/affected=with/)
  await card.getByRole('button', { name: 'Year', exact: true }).click()
  await page.getByRole('option', { name: '2024', exact: true }).click()
  await card.getByRole('button', { name: 'Up to year' }).click()
  await page.getByRole('option', { name: 'To 2026' }).click()
  await expect(page).toHaveURL(/year=2024-2026/)
  await card.getByRole('button', { name: 'Sort by Affected buildings' }).click()
  await expect(page).toHaveURL(/sort=affected_buildings/)

  // An opened area is read under the same search and filters.
  await card.getByRole('button', { name: /^What happened in Kota/ }).click()
  await expect.poll(() => calls.filter((call) => call.path.includes('/dibi/records/area?')).length).toBe(1)
  const opened = new URL(calls.find((call) => call.path.includes('/dibi/records/area?'))!.path, 'http://x').searchParams
  expect(Object.fromEntries(opened)).toEqual({ area_key: 'jaksel', q: 'jakarta', hazard_type: 'Banjir', year: '2024-2026', affected: 'with' })

  const download = page.waitForEvent('download')
  await card.getByRole('button', { name: 'Download' }).click()
  expect((await download).suggestedFilename()).toBe('dibi-records-2026-11-30.xlsx')
  const asked = new URL(calls.find((call) => call.path.includes('/dibi/records/export?'))!.path, 'http://x').searchParams
  expect(Object.fromEntries(asked)).toEqual({ q: 'jakarta', hazard_type: 'Banjir', year: '2024-2026', affected: 'with', sort: 'affected_buildings', order: 'desc' })

  // A reload keeps everything; each chip removes its filter.
  await page.reload()
  const chips = card.getByRole('list', { name: 'Active filters' }).getByRole('button')
  await expect(chips).toHaveText(['Search: jakarta', 'Type of Hazard: Banjir', 'Year: 2024–2026', 'Affected buildings: With affected buildings'], { timeout: 60_000 })
  await card.getByRole('button', { name: 'Remove the filter Search: jakarta' }).click()
  await expect(page).not.toHaveURL(/q=jakarta/)
  await expect(chips).toHaveCount(3)
  await card.getByRole('button', { name: 'Clear filters' }).click()
  await expect(chips).toHaveCount(0)
  await expect(page).toHaveURL(/sort=affected_buildings/)

  await card.getByRole('textbox', { name: /Search by area/ }).fill('nothing at all')
  await expect(card.getByText('No areas match this search and these filters.')).toBeVisible()
  await expect(total).toHaveText('0 areas, 0 events')
})

test('a download that is too large says why', async ({ page }) => {
  await mockLiveSources(page)
  await page.route(/\/api\/admin\/ra-config\/dibi\/records\/export/, (route) => route.fulfill({ status: 422, json: { error: 'validation_failed', details: { export: '120,000 records match, and one download holds at most 100,000.' } } }))
  await page.goto('/admin/ra-config?tab=past-disasters')
  await page.getByTestId('dibi-records').getByRole('button', { name: 'Download' }).click()
  await expect(page.getByText('120,000 records match').first()).toBeVisible({ timeout: 60_000 })
})

test('past disasters from BNPB\'s DIBI say when they were read, and map each category to a hazard', async ({ page }) => {
  const calls = await mockLiveSources(page)
  await page.goto('/admin/ra-config?tab=past-disasters')
  await expect(page.getByRole('heading', { name: 'Past disasters from BNPB (DIBI)' })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('dibi-status')).toContainText('41.250 records from 1 Jan 2016 to 11 Nov 2026.')
  await expect(page.getByText('2016: HTTP 504 on /api/v1/chart/data.')).toBeVisible()
  // Forest and land fires count for no hazard until BCM picks one.
  await page.getByRole('button', { name: 'RA hazard for Kebakaran hutan dan lahan' }).click()
  await page.getByRole('option', { name: 'H09 · Kebakaran dalam skala besar' }).click()
  await page.getByRole('button', { name: 'Save past disaster settings' }).click()
  await confirmAs(page, 'Save settings')
  await expect(page.getByText('Past disaster settings saved').first()).toBeVisible()
  expect(calls.find((call) => call.method === 'PUT' && call.path.endsWith('/dibi'))!.body).toEqual({
    enabled: true, every_days: 7, years: 10, hazards: { 'Banjir': 'H01', 'Kebakaran hutan dan lahan': 'H09' },
  })
  await page.getByRole('button', { name: 'Read at the next run' }).click()
  await confirmAs(page, 'Read now')
  await expect(page.getByTestId('dibi-status')).toContainText('Not read yet.')

  // A download from DIBI's Tabular tab, for when the server can't reach DIBI.
  await page.getByLabel('DIBI download').setInputFiles({ name: 'DIBI 20261116_090424.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from('xlsx') })
  await confirmAs(page, 'Import file')
  await expect(page.getByText('Kept 49.998 records from 2012 to 2026').first()).toBeVisible()
  await expect(page.getByTestId('dibi-status')).toContainText('50.000 records')
  expect(calls.some((call) => call.method === 'POST' && call.path.endsWith('/dibi/import'))).toBe(true)
})

test('WHO\'s outbreak news and OpenAQ\'s air quality are set beside past disasters', async ({ page }) => {
  const calls = await mockLiveSources(page)
  await page.goto('/admin/ra-config?tab=past-disasters')
  const who = page.getByTestId('who-source')
  await expect(who.getByRole('heading', { name: 'Disease outbreaks from WHO' })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('who-status')).toContainText('154 news items from 14 Jun 1996 to 11 Jan 2024.')
  await who.getByRole('button', { name: 'Hazard WHO\'s news counts for' }).click()
  await page.getByRole('option', { name: 'H12 · Kontaminasi Air' }).click()
  await who.getByRole('button', { name: 'Save WHO settings' }).click()
  await confirmAs(page, 'Save settings')
  await expect(page.getByText('WHO outbreak news settings saved').first()).toBeVisible()
  expect(calls.find((call) => call.method === 'PUT' && call.path.endsWith('/outbreaks'))!.body).toEqual({ enabled: true, hazard_code: 'H12' })
  await who.getByRole('button', { name: 'Read WHO now' }).click()
  await confirmAs(page, 'Read now')
  await expect(who.getByText('HTTP 503 from WHO.')).toBeVisible()

  const openaq = page.getByTestId('openaq-source')
  await expect(openaq.getByText('No OpenAQ API key on the server')).toBeVisible()
  await expect(page.getByTestId('openaq-status')).toContainText('12 of 40 buildings with coordinates read, 9 with a station within 25 km.')
  await openaq.getByRole('spinbutton', { name: 'Daily PM2.5 above' }).fill('35.5')
  await openaq.getByRole('button', { name: 'Save OpenAQ settings' }).click()
  await confirmAs(page, 'Save settings')
  await expect(page.getByText('OpenAQ settings saved').first()).toBeVisible()
  expect(calls.find((call) => call.method === 'PUT' && call.path.endsWith('/air-quality'))!.body).toEqual({
    enabled: true, hazard_code: 'H10', threshold: 35.5, every_days: 7,
  })
  await openaq.getByRole('button', { name: 'Read every building again' }).click()
  await confirmAs(page, 'Read now')
  await expect(page.getByText('Every building will be read again').first()).toBeVisible()
})

test('BMKG\'s weather warnings are set beside past disasters', async ({ page }) => {
  const calls = await mockLiveSources(page)
  await page.goto('/admin/ra-config?tab=past-disasters')
  const card = page.getByTestId('weather-source')
  await expect(card.getByRole('heading', { name: 'Weather warnings from BMKG' })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('weather-status')).toContainText('31 active, 840 kept, 12 over a building or branch.')
  await card.getByRole('button', { name: 'Hazard BMKG\'s weather warnings count for' }).click()
  await page.getByRole('option', { name: 'H01 · Banjir/ Banjir Bandang' }).click()
  await card.getByRole('button', { name: 'Save weather settings' }).click()
  await confirmAs(page, 'Save settings')
  await expect(page.getByText('BMKG weather warning settings saved').first()).toBeVisible()
  expect(calls.find((call) => call.method === 'PUT' && call.path.endsWith('/weather'))!.body).toEqual({ enabled: true, hazard_code: 'H01' })
  await card.getByRole('button', { name: 'Read at the next poll' }).click()
  await confirmAs(page, 'Read now')
  await expect(page.getByTestId('weather-status')).toContainText('Not read yet.')
})

test('WAQI\'s station area and the AQI from which a building is affected are set beside past disasters', async ({ page }) => {
  const calls = await mockLiveSources(page)
  await page.goto('/admin/ra-config?tab=past-disasters')
  const card = page.getByTestId('waqi-source')
  await expect(card.getByRole('heading', { name: 'Air quality stations from WAQI' })).toBeVisible({ timeout: 60_000 })
  await expect(card.getByText('No WAQI token on the server')).toBeVisible()
  await expect(card.getByText('Unhealthy for sensitive groups')).toBeVisible()
  await card.getByRole('spinbutton', { name: 'Station\'s area' }).fill('2.5')
  await card.getByRole('spinbutton', { name: 'Affected from AQI' }).fill('151')
  await card.getByRole('spinbutton', { name: 'Affected from AQI' }).blur()
  await expect(card.getByText('Unhealthy', { exact: true })).toBeVisible()
  await card.getByRole('button', { name: 'Save WAQI settings' }).click()
  await confirmAs(page, 'Save settings')
  await expect(page.getByText('WAQI settings saved').first()).toBeVisible()
  expect(calls.find((call) => call.method === 'PUT' && call.path.endsWith('/waqi'))!.body).toEqual({ radius_km: 2.5, threshold: 151 })
})

test('GDELT\'s incident news: radius, interval, and themes and keywords per hazard', async ({ page }) => {
  const calls = await mockLiveSources(page)
  await page.goto('/admin/ra-config?tab=past-disasters')
  const card = page.getByTestId('gdelt-source')
  await expect(card.getByRole('heading', { name: 'Incident news from GDELT' })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('gdelt-status')).toContainText('420 news places shown. Titles: 380 articles kept, 95 left out (the hazard or the place only in the body), 12 waiting to be checked.')
  await expect(card).toContainText('The map shows incident news only.')
  await expect(card.locator('tr').filter({ hasText: 'H01' })).toContainText('Not on the map while it is a disaster.')
  await expect(page.getByTestId('gdelt-status')).toContainText('History of 14 cities: 20 of 28 city and hazard pairs read, 8 due, counted from 23 Nov 2025.')
  await expect(card).toContainText('Medan, H01: GDELT: Please limit requests')
  await expect(card.getByRole('textbox', { name: 'GDELT themes for H01' })).toHaveValue('NATURAL_DISASTER_FLOODS')
  await expect(card.getByRole('textbox', { name: 'Keywords for H01' })).toHaveValue('banjir, flood')

  // A theme that isn't GDELT's: the API's message lands on its field.
  await card.getByRole('textbox', { name: 'GDELT themes for H09' }).fill('wildfire')
  await card.getByRole('button', { name: 'Save GDELT settings' }).click()
  await confirmAs(page, 'Save settings')
  await expect(card.getByText('Use GDELT theme names')).toBeVisible()

  await card.getByRole('textbox', { name: 'GDELT themes for H09' }).fill('NATURAL_DISASTER_WILDFIRE')
  await card.getByRole('textbox', { name: 'Keywords for H01' }).fill('banjir,  banjir rob , ')
  await card.getByRole('spinbutton', { name: 'Radius around incident news (km)' }).fill('3')
  await card.getByRole('spinbutton', { name: 'Radius around incident news (km)' }).blur()
  await expect(card.locator('tr').filter({ hasText: 'H12' })).toContainText('Incident')
  await card.getByRole('button', { name: 'Save GDELT settings' }).click()
  await confirmAs(page, 'Save settings')
  await expect(page.getByText('GDELT settings saved').first()).toBeVisible()
  const saved = calls.filter((call) => call.method === 'PUT' && call.path.endsWith('/gdelt')).at(-1)!.body
  expect(saved).toEqual({
    enabled: true, incident_radius_km: 3, every_days: 1,
    themes: { H01: ['NATURAL_DISASTER_FLOODS'], H09: ['NATURAL_DISASTER_WILDFIRE'] },
    keywords: { H01: ['banjir', 'banjir rob'], H09: ['kebakaran hutan'] },
  })
  await card.getByRole('button', { name: 'Use the defaults' }).click()
  await confirmAs(page, 'Use defaults')
  await expect(card.getByRole('textbox', { name: 'GDELT themes for H09' })).toHaveValue('')
  await card.getByRole('button', { name: 'Read again' }).click()
  await confirmAs(page, 'Read now')
  await expect(page.getByTestId('gdelt-status')).toContainText('Map not read yet.')
})

test('NASA FIRMS says it needs a MAP_KEY, and its radius, hazard, satellites and confidence are saved', async ({ page }) => {
  const calls = await mockLiveSources(page)
  await page.goto('/admin/ra-config?tab=past-disasters')
  const card = page.getByTestId('firms-source')
  await expect(card.getByRole('heading', { name: 'Fire hotspots from NASA FIRMS' })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('firms-no-key')).toContainText('FIRMS stays off until the administrator sets FIRMS_MAP_KEY.')
  await expect(page.getByTestId('firms-no-key').getByRole('link', { name: 'NASA FIRMS' })).toHaveAttribute('href', 'https://firms.modaps.eosdis.nasa.gov/api/map_key/')
  await expect(page.getByTestId('firms-status')).toContainText('Map not read yet. History: 0 of 40 buildings read, 40 due.')
  await expect(card.getByRole('button', { name: 'Read again' })).toBeDisabled()

  await card.getByRole('spinbutton', { name: 'Radius around a building (km)' }).fill('10')
  await card.getByRole('spinbutton', { name: 'Radius around a building (km)' }).blur()
  await card.getByRole('button', { name: 'Satellites read for the map' }).click()
  await page.getByRole('option', { name: 'MODIS on Terra and Aqua' }).click()
  await page.keyboard.press('Escape')
  await card.getByRole('button', { name: 'Lowest confidence kept' }).click()
  await page.getByRole('option', { name: 'High only' }).click()
  await card.getByRole('button', { name: 'Save NASA FIRMS settings' }).click()
  await confirmAs(page, 'Save settings')
  await expect(page.getByText('NASA FIRMS settings saved').first()).toBeVisible()
  expect(calls.filter((call) => call.method === 'PUT' && call.path.endsWith('/firms')).at(-1)!.body).toEqual({
    enabled: true, radius_km: 10, hazard_code: 'H09', sources: ['VIIRS_SNPP_NRT', 'VIIRS_NOAA20_NRT', 'VIIRS_NOAA21_NRT', 'MODIS_NRT'], confidence: 'high', every_days: 1,
  })
})

test('GDACS: radius and the hazard each alert type counts for', async ({ page }) => {
  const calls = await mockLiveSources(page)
  await page.goto('/admin/ra-config?tab=past-disasters')
  const card = page.getByTestId('gdacs-source')
  await expect(card.getByRole('heading', { name: 'Disaster alerts from GDACS' })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('gdacs-status')).toContainText('312 alerts kept. The past year is being read, back to 1 Mar 2026 so far.')
  await expect(card.getByRole('button', { name: 'Hazard GDACS\'s flood alerts count for' })).toContainText('H01')
  await expect(card.getByRole('button', { name: 'Hazard GDACS\'s drought alerts count for' })).toContainText('None (not on the hazard page)')

  // Droughts and forest fires are not shown.
  await expect(card.getByRole('checkbox', { name: 'Drought (DR)' })).toBeChecked()
  await card.getByRole('checkbox', { name: 'Drought (DR)' }).uncheck()
  await card.getByRole('checkbox', { name: 'Forest fire (WF)' }).uncheck()
  await card.getByRole('button', { name: 'Hazard GDACS\'s drought alerts count for' }).click()
  await page.getByRole('option', { name: /^H12/ }).click()
  await card.getByRole('button', { name: 'Hazard GDACS\'s forest fire alerts count for' }).click()
  await page.getByRole('listbox', { name: /forest fire/ }).getByRole('option', { name: 'None (not on the hazard page)' }).click()
  await card.getByRole('button', { name: 'Save GDACS settings' }).click()
  await confirmAs(page, 'Save settings')
  await expect(page.getByText('GDACS settings saved').first()).toBeVisible()
  expect(calls.filter((call) => call.method === 'PUT' && call.path.endsWith('/gdacs')).at(-1)!.body).toEqual({
    enabled: true, radius_km: 100, types: ['EQ', 'TC', 'FL', 'VO'], hazards: { EQ: 'H03', TC: 'H05', FL: 'H01', VO: 'H08', DR: 'H12', WF: null },
  })
  await card.getByRole('button', { name: 'Read again' }).click()
  await confirmAs(page, 'Read now')
  await expect(page.getByTestId('gdacs-status')).toContainText('Not read yet.')
})

test('Media Cloud: the strict query, the interval and the collections picked by name', async ({ page }) => {
  const calls = await mockLiveSources(page)
  await page.goto('/admin/ra-config?tab=past-disasters')
  const card = page.getByTestId('mediacloud-source')
  await expect(card.getByRole('heading', { name: 'Incident news history from Media Cloud' })).toBeVisible({ timeout: 60_000 })
  await expect(card).toContainText('from 1 Jan 2016')
  await expect(page.getByTestId('mediacloud-query')).toHaveText('article_title:(perampokan OR rampok) AND language:id')
  await expect(card).toContainText('A story then counts for each of Indonesia\'s 514 regencies and cities its headline names')
  await expect(page.getByTestId('mediacloud-status')).toContainText('2 incident hazards across Indonesia: 1 read up to date, 1 due (history read up to 31 Mar 2019). 48.210 stories read, 31.877 naming a regency or city, counted from 1 Jan 2016.')
  await expect(page.getByTestId('mediacloud-no-key')).toHaveCount(0)
  await expect(card.getByText('Pick at least one collection.', { exact: true })).toBeVisible()

  // Select collections…: Media Cloud's directory searched by name.
  for (const name of ['Indonesia - National', 'Indonesia - State & Local', 'Indonesia Election Study']) {
    await card.getByRole('button', { name: 'Select Media Cloud collections' }).click()
    await page.getByRole('combobox').last().fill('Indonesia')
    await page.getByRole('option', { name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) }).click()
  }
  const picked = page.getByTestId('mediacloud-collections')
  await expect(picked.getByRole('link')).toHaveText(['Indonesia - National', 'Indonesia - State & Local', 'Indonesia Election Study'])
  await expect(picked.getByRole('link', { name: 'Indonesia - National' })).toHaveAttribute('href', 'https://search.mediacloud.org/collections/34412118')
  await picked.getByRole('button', { name: 'Remove Indonesia Election Study' }).click()
  await confirmAs(page, 'Remove collection')

  // Saved with no collection: the backend refuses and the reason shows by the collections.
  await picked.getByRole('button', { name: 'Remove Indonesia - National' }).click()
  await confirmAs(page, 'Remove collection')
  await picked.getByRole('button', { name: 'Remove Indonesia - State & Local' }).click()
  await confirmAs(page, 'Remove collection')
  await card.getByRole('button', { name: 'Save Media Cloud settings' }).click()
  await confirmAs(page, 'Save settings')
  await expect(card.getByText('Pick at least one collection.', { exact: true })).toHaveCount(2)
  await expect(page.getByText('Media Cloud settings saved')).toHaveCount(0)
  for (const name of ['Indonesia - National', 'Indonesia - State & Local']) {
    await card.getByRole('button', { name: 'Select Media Cloud collections' }).click()
    await page.getByRole('combobox').last().fill('Indonesia')
    await page.getByRole('option', { name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) }).click()
  }
  await card.getByRole('spinbutton', { name: 'Read each hazard again every (days)' }).fill('7')
  await card.getByRole('spinbutton', { name: 'Read each hazard again every (days)' }).blur()
  await card.getByRole('button', { name: 'Save Media Cloud settings' }).click()
  await confirmAs(page, 'Save settings')
  await expect(page.getByText('Media Cloud settings saved').first()).toBeVisible()
  expect(calls.filter((call) => call.method === 'PUT' && call.path.endsWith('/mediacloud')).at(-1)!.body).toEqual({
    enabled: true, every_days: 7, collections: [{ id: 34412118, name: 'Indonesia - National' }, { id: 38376341, name: 'Indonesia - State & Local' }],
  })
  await card.getByRole('button', { name: 'Read again' }).click()
  await confirmAs(page, 'Read now')
  await expect(page.getByTestId('mediacloud-status')).toContainText('2 due')
})

test('Past disasters and Emergency places are live tabs of RA configuration, after Access scope', async ({ page }) => {
  await mockLiveSources(page)
  await page.goto('/admin/ra-config?tab=past-disasters')
  await expect(page.getByRole('heading', { name: 'Past disasters from BNPB (DIBI)' })).toBeVisible({ timeout: 60_000 })
  // The page's own tabs (the open-pages bar above has tabs too).
  await expect(page.getByRole('main').getByRole('tab')).toHaveText([
    'Versions', 'Hazards and guides', 'Sign-off steps', 'Statements and notes', 'Divisions', 'Reminders and escalation',
    'Assessment windows', 'Team diagrams', 'Access scope', 'Past disasters', 'Emergency places', 'Changes',
  ])
  await expect(page.getByRole('tab', { name: 'Past disasters' })).toHaveAttribute('aria-selected', 'true')
  // Live: the module picker and version bar are shown as on every tab, with the live note.
  for (const tab of ['past-disasters', 'emergency-places']) {
    await page.goto(`/admin/ra-config?tab=${tab}`)
    await expect(page.getByTestId('live-note')).toContainText('These settings are live: they apply at once and are not part of a version.', { timeout: 60_000 })
    await expect(page.getByRole('combobox', { name: 'Version' })).toBeVisible()
    await expect(page.getByRole('combobox', { name: 'Module' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Start draft' })).toBeVisible()
  }
})

test('old Sites configuration links to the moved tabs open them in RA configuration, keeping the query', async ({ page }) => {
  await mockLiveSources(page)
  await page.goto('/admin/sites-config?tab=past-disasters&note=1')
  await expect(page).toHaveURL(/\/admin\/ra-config\?tab=past-disasters&note=1$/, { timeout: 60_000 })
  await expect(page.getByRole('tab', { name: 'Past disasters' })).toHaveAttribute('aria-selected', 'true')
  await page.goto('/admin/sites-config?tab=emergency-places')
  await expect(page).toHaveURL(/\/admin\/ra-config\?tab=emergency-places$/, { timeout: 60_000 })
  await expect(page.getByTestId('nearby-emergency-source')).toBeVisible()
})

test('an old link opens the tab for someone who holds only the RA configuration permission', async ({ page }) => {
  await mockLiveSources(page, ['ra.config.view'])
  await page.goto('/admin/sites-config?tab=emergency-places')
  await expect(page).toHaveURL(/\/admin\/ra-config\?tab=emergency-places$/, { timeout: 60_000 })
  await expect(page.getByTestId('nearby-emergency-source')).toBeVisible()
  await expect(page).not.toHaveURL(/forbidden/)
})

test('a link cannot choose where the redirect goes', async ({ page }) => {
  await mockLiveSources(page)
  await page.goto('/admin/sites-config?tab=past-disasters&redirect=https://example.org/&to=//example.org')
  await expect(page).toHaveURL(/^http:\/\/localhost:\d+\/admin\/ra-config\?tab=past-disasters&/, { timeout: 60_000 })
  await expect(page.getByRole('heading', { name: 'Past disasters from BNPB (DIBI)' })).toBeVisible()
})

test('Media Cloud: the reason of the last HTTP error is shown as Media Cloud gave it', async ({ page }) => {
  await mockLiveSources(page)
  const reason = 'H16: HTTP 422 from Media Cloud: Must have at least one of \'ss\' or \'cs\' parameters'
  await page.route(/\/api\/admin\/ra-config\/mediacloud$/, (route) => route.fulfill({ json: {
    enabled: true, switched_on: true, configured: true, key_url: 'https://search.mediacloud.org/', every_days: 1,
    collections: [{ id: 34412118, name: 'Indonesia - National' }], history_start: '2016-01-01', hazards: ['H16'], example_query: null,
    history: { cities: 514, hazards: 1, complete: 0, read_until: null, due: 1, failing: 1, stories: 0, tagged: 0, held_from: null, ran_at: '2026-11-24T03:30:00Z', error: reason },
    source: 'Media Cloud', source_url: 'https://www.mediacloud.org/',
  } }))
  await page.goto('/admin/ra-config?tab=past-disasters')
  const card = page.getByTestId('mediacloud-source')
  await expect(card.getByText('The last read had a problem')).toBeVisible({ timeout: 60_000 })
  await expect(card).toContainText(reason)
})

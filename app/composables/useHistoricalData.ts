/**
 * Master data › Historical data: every disaster record BCM Tools keeps, one source per tab
 * (/api/ra/historical-data). The API sends each tab's columns with its rows, so one table shows
 * every tab and the download follows the same columns.
 */

export const HISTORICAL_TABS = ['bnpb', 'earthquakes', 'weather', 'gdacs', 'fires', 'sites'] as const
export type HistoricalTab = (typeof HISTORICAL_TABS)[number]

export const HISTORICAL_TAB_LABELS: Record<HistoricalTab, string> = {
  bnpb: 'BNPB disaster records',
  earthquakes: 'BMKG earthquakes',
  weather: 'BMKG weather warnings',
  gdacs: 'GDACS disaster alerts',
  fires: 'NASA FIRMS fires',
  sites: 'BCM Sites events',
}

/** What a tab's records are called in sentences: "No GDACS alerts in Jawa Barat …". */
export const HISTORICAL_TAB_NOUNS: Record<HistoricalTab, string> = {
  bnpb: 'BNPB disaster records',
  earthquakes: 'BMKG earthquakes',
  weather: 'BMKG weather warnings',
  gdacs: 'GDACS alerts',
  fires: 'NASA FIRMS fire days',
  sites: 'BCM Sites events',
}

/** What a record is called in "Buildings near this …". */
export const HISTORICAL_RECORD_NOUNS: Record<HistoricalTab, string> = {
  bnpb: 'disaster record',
  earthquakes: 'earthquake',
  weather: 'weather warning',
  gdacs: 'alert',
  fires: 'fire',
  sites: 'event',
}

/** The words of a record's link to the source's own page. */
export const HISTORICAL_SOURCE_LINKS: Partial<Record<HistoricalTab, string>> = {
  weather: 'View on BMKG',
  gdacs: 'View on GDACS',
  sites: 'Open in BCM Sites',
}

export type HistoricalColumnKind
  = | 'text' | 'number' | 'decimal' | 'datetime' | 'date' | 'long' | 'yesno' | 'level' | 'alert' | 'strength'

export interface HistoricalColumn {
  key: string
  label: string
  kind: HistoricalColumnKind
  group: string | null
  sortable: boolean
}

export interface HistoricalItem {
  id: string | number
  year: number | null
  month: number | null
  month_name: string | null
  values: Record<string, unknown>
  /** Buildings nearby; null where the row is one building (fires). */
  nearby: number | null
  source_url: string | null
}

export interface HistoricalPage {
  tab: HistoricalTab
  name: string
  columns: HistoricalColumn[]
  items: HistoricalItem[]
  total: number
  page: number
  page_size: number
  pages: number
}

export interface HistoricalOptions {
  tabs: { value: HistoricalTab, label: string }[]
  provinces: string[]
  cities: string[]
  buildings: { value: number, label: string, city: string | null }[]
  years: number[]
  hazards: Record<HistoricalTab, { value: string, label: string }[]>
  hazard_types: string[]
}

export interface HistoricalBuilding {
  id: number
  code: string | null
  name: string
  city: string | null
  distance_km: number | null
}

/** The module asking: its buildings are the ones shown. */
export type HistoricalModule = 'ho' | 'branch'

/** The filters every tab shares, then BNPB's own, the order and the page. */
export interface HistoricalQuery {
  q?: string
  hazard?: string
  province?: string
  city?: string
  building?: string
  year_from?: string
  year_to?: string
  event_type?: string
  hazard_type?: string
  nearby?: string
  sort?: string
  order?: string
  page?: number
  page_size?: number
}

export const HISTORICAL_SHARED_FILTERS = ['q', 'hazard', 'province', 'city', 'building', 'year_from', 'year_to'] as const
export const HISTORICAL_BNPB_FILTERS = ['event_type', 'hazard_type', 'nearby'] as const
export const HISTORICAL_PAGE_SIZE = 25

const BASE = '/api/ra/historical-data'

function search(query: HistoricalQuery, module: HistoricalModule) {
  return new URLSearchParams(
    Object.entries({ ...query, kind: module })
      .filter(([, value]) => value !== undefined && value !== null && value !== '')
      .map(([key, value]) => [key, String(value)]),
  )
}

export const historicalApi = {
  filters: (module: HistoricalModule) => $fetch<HistoricalOptions>(`${BASE}/filters?kind=${module}`),
  page: (tab: HistoricalTab, query: HistoricalQuery, module: HistoricalModule) =>
    $fetch<HistoricalPage>(`${BASE}/${tab}?${search(query, module)}`),
  buildings: (tab: HistoricalTab, id: string | number, module: HistoricalModule) =>
    $fetch<{ items: HistoricalBuilding[] }>(`${BASE}/${tab}/${encodeURIComponent(String(id))}/buildings?kind=${module}`),
  download: (tab: HistoricalTab, query: HistoricalQuery, module: HistoricalModule) =>
    downloadNamed(`${BASE}/${tab}/export?${search(query, module)}`, `${HISTORICAL_TAB_LABELS[tab]}.xlsx`),
}

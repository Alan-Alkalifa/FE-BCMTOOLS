/**
 * The six filters of the user search (Directorate, Sub-directorate, Group, Province, City,
 * District): their state, the values each can take (GET /api/users/filter-options) and the
 * query parameters they become. `<UserFilters>` draws them; use this composable alone to draw
 * your own. See docs/design-system.md, "User search with filters".
 */
import type { MaybeRefOrGetter, Ref } from 'vue'

export type UserFilterKey = 'directorate' | 'sub_directorate' | 'org_group' | 'province' | 'city' | 'district'

/** The picked filters, by query parameter. A filter that isn't picked is left out. */
export type UserFilterValues = Partial<Record<UserFilterKey, string>>

/** The answer of GET /api/users/filter-options. */
export interface UserFilterOptions {
  directorates: string[]
  sub_directorates: string[]
  groups: string[]
  provinces: string[]
  cities: string[]
  districts: string[]
}

export interface UserFilterDefinition {
  key: UserFilterKey
  label: string
  /** Its list in `UserFilterOptions`. */
  list: keyof UserFilterOptions
  all: string
  /** Shown under a filter that has nothing to pick from. */
  empty: string
}

/** In the order they are shown. */
export const USER_FILTERS: readonly UserFilterDefinition[] = [
  { key: 'directorate', label: 'Directorate', list: 'directorates', all: 'All directorates', empty: 'No directorates yet' },
  { key: 'sub_directorate', label: 'Sub-directorate', list: 'sub_directorates', all: 'All sub-directorates', empty: 'No sub-directorates yet' },
  { key: 'org_group', label: 'Group', list: 'groups', all: 'All groups', empty: 'No groups yet' },
  { key: 'province', label: 'Province', list: 'provinces', all: 'All provinces', empty: 'No provinces yet' },
  { key: 'city', label: 'City', list: 'cities', all: 'All cities', empty: 'No cities yet' },
  { key: 'district', label: 'District', list: 'districts', all: 'All districts', empty: 'No districts yet' },
]

/** Each filter narrows the ones after it in its chain. */
const CHAINS: readonly (readonly UserFilterKey[])[] = [
  ['directorate', 'sub_directorate', 'org_group'],
  ['province', 'city', 'district'],
]

/** The picked filters as query parameters, for GET /api/users or your own endpoint. */
export function userFilterQuery(values: UserFilterValues | null | undefined): Record<string, string> {
  return Object.fromEntries(
    USER_FILTERS.flatMap(({ key }) => (values?.[key] ? [[key, values[key]]] : [])),
  )
}

/** The line under a list of search results that is cut short; nothing when all of them show. */
export function userSearchHint(shown: number, total: number | null | undefined): string | null {
  return total != null && total > shown
    ? `Showing ${formatNumber(shown)} of ${formatNumber(total)}. Narrow with the filters.`
    : null
}

export interface UseUserFiltersOptions {
  /** Where the picks live (e.g. a v-model); the composable keeps its own when left out. */
  values?: Ref<UserFilterValues | undefined>
  /** Only count users holding this permission, as the search it goes with does. */
  permission?: MaybeRefOrGetter<string | undefined>
  /** Only count users at these organization levels, as the search it goes with does. */
  levels?: MaybeRefOrGetter<string[] | undefined>
  /** How long to wait after a change before reading the lists again, in milliseconds. */
  debounce?: number
}

export function useUserFilters(options: UseUserFiltersOptions = {}) {
  const source = options.values ?? ref<UserFilterValues>({})
  const values = computed<UserFilterValues>({
    get: () => source.value ?? {},
    set: (next) => { source.value = next },
  })
  const query = computed(() => userFilterQuery(values.value))
  const request = computed(() => {
    const permission = toValue(options.permission)
    const levels = toValue(options.levels)
    return {
      ...query.value,
      ...(permission ? { permission } : {}),
      ...(levels?.length ? { levels: levels.join(',') } : {}),
    }
  })

  /** The lists of the last combination read; null until the first answer. */
  const lists = shallowRef<UserFilterOptions | null>(null)
  const pending = ref(true)
  const failed = ref(false)
  const activeCount = computed(() => Object.keys(query.value).length)

  const cache = new Map<string, UserFilterOptions>()
  /** Later picks to check against their list, because an earlier one of their chain changed. */
  const unchecked = new Set<UserFilterKey>()
  let previous = query.value
  let controller: AbortController | undefined
  let timer: ReturnType<typeof setTimeout> | undefined

  /** Picks one filter, or with no value clears it. The object is replaced, never changed. */
  function set(key: UserFilterKey, value: string | undefined) {
    values.value = userFilterQuery({ ...values.value, [key]: value })
  }

  function clear() {
    values.value = {}
  }

  function markLaterPicks() {
    const now = query.value
    for (const chain of CHAINS) {
      chain.forEach((key, index) => {
        if (previous[key] === now[key]) return
        unchecked.delete(key)
        for (const later of chain.slice(index + 1)) unchecked.add(later)
      })
    }
    previous = now
  }

  /** Clears one marked pick that its list no longer holds; the next read checks the rest. */
  function dropUnavailable(result: UserFilterOptions) {
    for (const { key, list } of USER_FILTERS) {
      if (!unchecked.delete(key)) continue
      const value = values.value[key]
      if (value && !(result[list] ?? []).includes(value)) {
        set(key, undefined)
        return
      }
    }
  }

  function show(result: UserFilterOptions) {
    lists.value = result
    pending.value = false
    failed.value = false
    dropUnavailable(result)
  }

  async function load() {
    clearTimeout(timer)
    controller?.abort()
    const params = request.value
    const combination = JSON.stringify(params)
    const cached = cache.get(combination)
    if (cached) {
      show(cached)
      return
    }
    pending.value = true
    const mine = controller = new AbortController()
    try {
      const result = await $fetch<UserFilterOptions>('/api/users/filter-options', { query: params, signal: mine.signal })
      if (mine.signal.aborted) return
      cache.set(combination, result)
      show(result)
    } catch {
      if (mine.signal.aborted) return
      pending.value = false
      failed.value = true
    }
  }

  watch(() => JSON.stringify(request.value), (combination) => {
    markLaterPicks()
    clearTimeout(timer)
    controller?.abort()
    if (cache.has(combination)) {
      load()
      return
    }
    pending.value = true
    timer = setTimeout(load, options.debounce ?? 250)
  })
  load()
  onScopeDispose(() => {
    clearTimeout(timer)
    controller?.abort()
  })

  /** Forget the lists read so far and read the current ones again. */
  function reload() {
    cache.clear()
    return load()
  }

  return { values, query, lists, pending, failed, activeCount, set, clear, reload }
}

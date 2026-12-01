import { h } from 'vue'
import SortHeader from '~/components/SortHeader.vue'

/**
 * Server-side column sorting kept in the URL (`?sort=<column>&dir=asc|desc`), for the SCCA
 * tables. `header(label, key)` is a table column header that sorts by `key`; a click on the
 * sorted column turns the direction around, a click on another column sorts it ascending
 * (or descending for the keys in `firstDesc`: dates and counts, where the biggest is the
 * interesting end). Sorting goes back to page 1.
 *
 * A second table on the same page keeps its own sorting with `prefix` (its URL keys become
 * `<prefix>sort` / `<prefix>dir`) and `page`, the URL key of its own page number.
 *
 * With `ariaSort` (the SCCA tables), the sort state is on the header cell, as the
 * modern-web-guidance `sortable-table` guide asks: pass `sorting` and `SERVER_SORTING` to
 * `UTable` and `enableSorting: isSorted(key)` on each sortable column, and Nuxt UI sets
 * `aria-sort` on the sorted column's `<th>` only. The button keeps the column name as its name,
 * with the description "Sortable".
 */
export function useTableSort(firstDesc: string[] = [], options: { prefix?: string, page?: string, ariaSort?: boolean } = {}) {
  const route = useRoute()
  const router = useRouter()
  const sortKey = `${options.prefix ?? ''}sort`
  const dirKey = `${options.prefix ?? ''}dir`
  const pageKey = options.page ?? 'page'

  const sort = computed(() => {
    const value = route.query[sortKey]
    return typeof value === 'string' && value ? value : undefined
  })
  const dir = computed<'asc' | 'desc'>(() => (route.query[dirKey] === 'desc' ? 'desc' : 'asc'))

  function sortedBy(key: string): 'asc' | 'desc' | null {
    return sort.value === key ? dir.value : null
  }

  function sortBy(key: string) {
    const next = sort.value === key ? (dir.value === 'asc' ? 'desc' : 'asc') : (firstDesc.includes(key) ? 'desc' : 'asc')
    router.replace({ query: { ...route.query, [sortKey]: key, [dirKey]: next, [pageKey]: undefined } })
  }

  /**
   * A sortable column header (a render function for a TableColumn's `header`). The same function
   * comes back for the same column: the table renders it as a component, so a new function would
   * replace the header button and lose its focus each time a computed column list re-runs.
   */
  const headers = new Map<string, () => ReturnType<typeof h>>()
  function header(label: string, key: string, end = false) {
    const id = `${key}\u0000${label}\u0000${end}`
    let render = headers.get(id)
    if (!render) {
      render = () => h(SortHeader, { label, direction: sortedBy(key), end, stateOnHeader: options.ariaSort, onSort: () => sortBy(key) })
      headers.set(id, render)
    }
    return render
  }

  /** Whether the list is sorted by `key` (a column's `enableSorting`, so only that `<th>` gets `aria-sort`). */
  function isSorted(key: string) {
    return sortedBy(key) !== null
  }

  /** The sort for `UTable`'s `sorting` prop (the rows come sorted from the server). */
  const sorting = computed(() => (sort.value ? [{ id: sort.value, desc: dir.value === 'desc' }] : []))

  /** The query to send with the list request. */
  const query = computed(() => ({ sort: sort.value, dir: sort.value ? dir.value : undefined }))

  return { sort, dir, query, sortedBy, sortBy, header, isSorted, sorting }
}

/** `UTable`'s `sorting-options` for a list the server sorts: the table never re-sorts the rows. */
export const SERVER_SORTING = { manualSorting: true } as const

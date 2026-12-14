/**
 * The mocked user search, answering as the backend does: GET /api/users (`q`, the six filters,
 * `levels`, at most 20 items and the `total`) and GET /api/users/filter-options (each list from
 * the users who match every other pick).
 */
import { expect, type Page, type Route } from '@playwright/test'

/** Query parameter of each filter and its list in the options answer. */
const FILTERS = {
  directorate: 'directorates',
  sub_directorate: 'sub_directorates',
  org_group: 'groups',
  province: 'provinces',
  city: 'cities',
  district: 'districts',
} as const
type FilterKey = keyof typeof FILTERS

export type MockUser = Partial<Record<FilterKey, string | null>> & {
  id: number
  display_name: string | null
  email?: string | null
  org_level?: string | null
} & Record<string, unknown>

/** In a name field that is a user lookup (the recovery team, the call tree): keeps typed
 *  text that is no user. */
export async function typeName(page: Page, label: string, text: string) {
  await page.getByRole('button', { name: label, exact: true }).click()
  await page.getByPlaceholder('Search…').fill(text)
  await page.getByRole('option', { name: `Use “${text}” as typed`, exact: true }).click()
  await expect(page.getByRole('listbox')).toHaveCount(0)
}

export async function mockUserSearch(page: Page, users: readonly MockUser[]) {
  /** The query of every request, in order. */
  const log = { searches: [] as Record<string, string>[], options: [] as Record<string, string>[] }
  let held: Promise<void> | null = null
  let release = () => {}

  function matching(params: URLSearchParams, except?: FilterKey) {
    const levels = params.get('levels')?.split(',')
    return users.filter((user) =>
      // `none` keeps the users with no level recorded, as the backend does.
      (!levels || levels.includes(user.org_level ?? '') || (levels.includes('none') && !user.org_level))
      && (Object.keys(FILTERS) as FilterKey[]).every((key) =>
        key === except || !params.get(key) || user[key] === params.get(key)))
  }

  await page.route(/\/api\/users(\/filter-options)?(\?|$)/, async (route: Route) => {
    const url = new URL(route.request().url())
    const params = url.searchParams
    if (url.pathname.endsWith('/filter-options')) {
      log.options.push(Object.fromEntries(params))
      if (held) await held
      const lists = Object.fromEntries((Object.entries(FILTERS) as [FilterKey, string][]).map(([key, list]) => [
        list,
        [...new Set(matching(params, key).map((user) => user[key]).filter((value) => !!value))].sort(),
      ]))
      // A request the page has since cancelled can no longer be answered.
      return route.fulfill({ json: lists }).catch(() => {})
    }
    log.searches.push(Object.fromEntries(params))
    const term = (params.get('q') ?? '').toLowerCase()
    const found = matching(params).filter((user) => `${user.display_name} ${user.email}`.toLowerCase().includes(term))
    return route.fulfill({ json: { items: found.slice(0, 20), total: found.length } })
  })

  return {
    log,
    /** Keeps the filter lists unanswered until `release`, as a slow network would. */
    holdOptions() {
      held = new Promise((resolve) => {
        release = resolve
      })
    },
    releaseOptions() {
      release()
      held = null
    },
  }
}

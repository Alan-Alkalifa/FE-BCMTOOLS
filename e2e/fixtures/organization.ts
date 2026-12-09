import type { Page } from '@playwright/test'
import { ALL_PERMISSIONS } from './auth'

/** Administration › Organization structure: sample data and API routes for its tests. */
export const ORGANIZATION_PATH = '/admin/organization'
export const ORGANIZATION_READ = [...ALL_PERMISSIONS, 'masterdata.access']
export const ORGANIZATION_MANAGE = [...ORGANIZATION_READ, 'masterdata.organization.manage']

export function unit(level: string, directorate: string, sub = '', group = '', extra = {}) {
  return {
    id: null, level, directorate, sub_directorate: sub, org_group: group, code: null, description: null,
    owner: null, source: 'hr', origin: 'hr', is_active: true, available: true, employees: 3, ...extra,
  }
}

const path = (directorate = '', sub = '', group = '') => ({ directorate, sub_directorate: sub, org_group: group })
const EMPTY = path()

/** One row of an import preview (GET /masterdata/organization/imports/<id>), as the backend builds it. */
export function previewRow(kind: string, level: string, previous: ReturnType<typeof path>, current: ReturnType<typeof path>, extra = {}) {
  const parts = (value: ReturnType<typeof path>) => [value.directorate, value.sub_directorate, value.org_group].filter(Boolean).map((part) => part.toLowerCase()).join('/')
  return {
    key: `${kind}|${parts(previous)}|${parts(current)}`,
    kind, level, previous, current, code: null, previous_code: null, stale: null, suggested_pair: null, pair: null,
    bia_impact: ['rename', 'move', 'closed'].includes(kind) ? 0 : null,
    ...extra,
  }
}

export const PAYROLL = previewRow('new', 'org_group', EMPTY, path('Bank', 'Ops', 'Payroll'))
export const PAY = previewRow('closed', 'org_group', path('Bank', 'Ops', 'Pay'), EMPTY, { suggested_pair: PAYROLL.key, bia_impact: 2 })
export const TAX = previewRow('closed', 'org_group', path('Bank', 'Ops', 'Tax'), EMPTY)
export const STALE = previewRow('stale', 'sub_directorate', EMPTY, path('Bank', 'Operations'), {
  stale: { kind: 'rename', effective_date: '2026-11-01', reference: 'SK-1', system: path('Bank', 'Ops') },
})

export function organizationImport(extra = {}) {
  return {
    id: 9, source: 'hr', file_name: 'units.csv', effective_date: '2026-12-01', reference: 'SK-DIR/2026/040',
    status: 'preview', counts: { rename: 0, move: 0, code: 0, stale: 0, closed: 2, new: 1, unchanged: 4 },
    uploaded_by: { id: 1, name: 'Test User' }, uploaded_at: '2026-12-02T02:00:00Z', confirmed_by: null, confirmed_at: null,
    rows: [PAY, TAX, PAYROLL],
    ...extra,
  }
}

/** The structure page's own calls: units, history, detected changes and the imports list. */
export async function routeOrganization(page: Page, imports: object[] = []) {
  await page.route(/\/api\/masterdata\/organization(?:\?.*)?$/, (route) => route.fulfill({ json: { items: [
    unit('directorate', 'Bank'),
    unit('sub_directorate', 'Bank', 'Ops'),
    unit('org_group', 'Bank', 'Ops', 'Pay'),
  ] } }))
  await page.route('**/api/masterdata/organization/changes?*', (route) => route.fulfill({ json: { items: [], total: 0 } }))
  await page.route('**/api/masterdata/organization/detected?*', (route) => route.fulfill({ json: { items: [] } }))
  await page.route('**/api/masterdata/organization/impact?*', (route) => route.fulfill({ json: { total: 0, items: [] } }))
  await page.route(/\/api\/masterdata\/organization\/imports\?.*$/, (route) => {
    const status = new URL(route.request().url()).searchParams.get('status')
    const items = imports.filter((item) => !status || (item as { status?: string }).status === status)
    return route.fulfill({ json: { items, total: items.length, page: 1, per_page: 20, pages: 1 } })
  })
}

/**
 * RA and RA Branch assessment windows, as SCCA's: what is open today per reason for assessment
 * and the window exceptions BCM Admin grants (RA / RA Branch > Window exceptions). The windows
 * themselves are set in RA configuration > Assessment windows.
 */

/** A building or branch opened for one reason outside the windows, until `ends_on`. A new
 *  building not registered yet is named by `location_name`. */
export interface RaWindowException {
  id: number
  kind: RaKind
  reason: string
  reason_label: string
  location_id: number | null
  location_code: string | null
  location_name: string | null
  ends_on: string
  note: string
  granted_by: string | null
  granted_at: string
  updated_by: string | null
  updated_at: string | null
  revoked_by: string | null
  revoked_at: string | null
  active: boolean
  /** The BCM Control Center's states: active, expiring (ends within 7 days), used (an RA was
   *  started under it), unused (ended, none started) or revoked. */
  state?: 'active' | 'expiring' | 'used' | 'unused' | 'revoked'
  days_left?: number
  /** The RAs started under it. */
  assessments?: { id: number, ref_no: string | null, status: string }[]
}

/** What a draft started under when its reason is Windows only, or under an exception. */
export interface RaWindowState {
  /** The last day to change and submit it. */
  edit_until: string | null
  /** open, grace (after the window's end, before edit_until), closed (read-only), or null
   *  when nothing limits it. */
  phase: 'open' | 'grace' | 'closed' | null
  /** Why it is read-only, when closed. */
  message: string | null
  window: WindowView | null
  exception: RaWindowException | null
}

export interface RaWindowsToday {
  today: string
  kind: RaKind
  reasons: ReasonWindow[]
}

/** A module's window exceptions: the Window exceptions tab of its BCM Control Center. */
export function raWindowExceptionsPath(kind: RaKind) {
  return `${raControlCenterPath(kind)}?tab=exceptions`
}

/** The assessment windows of a module today. Asked again on every visit: it changes with the
 *  date. */
export function useRaWindows(kind: MaybeRefOrGetter<RaKind>) {
  return useFetch<RaWindowsToday>('/api/ra/windows/current', {
    key: computed(() => `ra-windows-current-${toValue(kind)}`),
    query: computed(() => ({ kind: toValue(kind) })),
  })
}

/** The words of a module's window banner (utils/assessment-windows.ts). */
export function raWindowWords(kind: RaKind): WindowBannerWords {
  const { lower, lowerPlural } = RA_MODULES[kind].location
  return {
    plural: lowerPlural,
    exceptionLine: `For an urgent case, BCM Admin can open one ${lower} with a window exception.`,
    annual: 'annual_review',
  }
}

const EXCEPTIONS = '/api/ra/window-exceptions'

export interface RaExceptionInput {
  reason: string
  location_id: number | null
  location_name: string | null
  ends_on: string
  note: string
}

export interface RaExceptionReason {
  code: string
  label: string
  availability: WindowAvailability
}

export const raWindowExceptionApi = {
  /** status: active, ended, revoked, all, and (the BCM Control Center) expiring, used, unused. */
  list: (kind: RaKind, query: { status?: string, reason?: string, q?: string }) =>
    $fetch<{ items: RaWindowException[], reasons: RaExceptionReason[] }>(EXCEPTIONS, { query: { kind, ...query } }),
  grant: (kind: RaKind, body: RaExceptionInput) =>
    $fetch<RaWindowException>(EXCEPTIONS, { method: 'POST', query: { kind }, body }),
  update: (kind: RaKind, id: number, body: { ends_on?: string, note?: string }) =>
    $fetch<RaWindowException>(`${EXCEPTIONS}/${id}`, { method: 'PUT', query: { kind }, body }),
  revoke: (kind: RaKind, id: number) =>
    $fetch<RaWindowException>(`${EXCEPTIONS}/${id}`, { method: 'DELETE', query: { kind } }),
}

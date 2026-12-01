/**
 * Keeps one-time secrets out of analytics. A set-password link (`/reset-password?token=…`,
 * emailed by the backend) works for up to 72 hours, so its token must never leave the browser in
 * an event's `$current_url`, `$referrer` or any other property sent to PostHog.
 */
import type { BeforeSendFn, CaptureResult, CapturedNetworkRequest } from 'posthog-js'

/** Query or fragment parameters whose values are secrets. */
const SECRET_PARAMS = ['token']
const SECRET_PATTERN = new RegExp(`([?&#](?:${SECRET_PARAMS.join('|')})=)[^&#\\s"']*`, 'gi')

/** `value` with every secret parameter's value replaced. */
export function redactSecrets(value: string): string {
  return value.replace(SECRET_PATTERN, '$1[redacted]')
}

/** Every string in `value`, at any depth, redacted. Shared or circular objects are copied once. */
function redactDeep(value: unknown, seen = new WeakMap<object, unknown>()): unknown {
  if (typeof value === 'string') return redactSecrets(value)
  if (value === null || typeof value !== 'object') return value
  if (seen.has(value)) return seen.get(value)
  if (Array.isArray(value)) {
    const list: unknown[] = []
    seen.set(value, list)
    for (const item of value) list.push(redactDeep(item, seen))
    return list
  }
  const copy: Record<string, unknown> = {}
  seen.set(value, copy)
  for (const [key, item] of Object.entries(value)) copy[key] = redactDeep(item, seen)
  return copy
}

/**
 * Session recording's network entries: the URL with secrets redacted, and never the headers or
 * bodies, even when payload capture is switched on in PostHog's settings (a second guard behind
 * `recordHeaders: false` and `recordBody: false` in the plugin).
 */
export function redactNetworkRequest(request: CapturedNetworkRequest): CapturedNetworkRequest {
  const { requestHeaders: _rh, requestBody: _rb, responseHeaders: _sh, responseBody: _sb, ...rest } = request
  return { ...rest, name: redactSecrets(request.name) }
}

/** PostHog `before_send`: redacts secrets in every string the event carries. */
export const redactEvent: BeforeSendFn = (event: CaptureResult | null) => {
  if (!event) return event
  return redactDeep(event) as CaptureResult
}

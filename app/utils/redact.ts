/**
 * Keeps one-time secrets out of analytics. A set-password link (`/reset-password?token=…`,
 * emailed by the backend) works for up to 72 hours, so its token must never leave the browser in
 * an event's `$current_url`, `$referrer` or any other property sent to PostHog.
 */
import type { BeforeSendFn, CaptureResult } from 'posthog-js'

/** Query or fragment parameters whose values are secrets. */
const SECRET_PARAMS = ['token']
const SECRET_PATTERN = new RegExp(`([?&#](?:${SECRET_PARAMS.join('|')})=)[^&#\\s"']*`, 'gi')

/** `value` with every secret parameter's value replaced. */
export function redactSecrets(value: string): string {
  return value.replace(SECRET_PATTERN, '$1[redacted]')
}

function redactDeep(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') return redactSecrets(value)
  if (depth > 6 || value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map((item) => redactDeep(item, depth + 1))
  const copy: Record<string, unknown> = {}
  for (const [key, item] of Object.entries(value)) copy[key] = redactDeep(item, depth + 1)
  return copy
}

/** PostHog `before_send`: redacts secrets in every string the event carries. */
export const redactEvent: BeforeSendFn = (event: CaptureResult | null) => {
  if (!event) return event
  return redactDeep(event) as CaptureResult
}

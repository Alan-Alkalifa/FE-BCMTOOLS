/**
 * BCP › Manage: what a tab still misses before Submit, tied to the input it is about. The backend
 * sends each item with a `field` key (`person.<id>.<column>`, `teams.<team>.<role>`,
 * `escalation.<who>`, `staff.<team>`); the input carries the same key, so the tab marks it and the
 * list at the top of the tab links to it.
 */
import type { BcpMissingItem, BcpPlan } from '~/composables/useBcp'

/** The tab's items; an older backend sends only the texts, which then link nowhere. */
export function bcpMissingItems(plan: BcpPlan, tab: string): BcpMissingItem[] {
  return plan.missing_items?.[tab] ?? (plan.missing[tab] ?? []).map((text) => ({ text, field: null }))
}

/** An input with nothing in it yet (spaces count as nothing, as on the server). */
export function bcpBlank(value: unknown) {
  return value === null || value === undefined || String(value).trim() === ''
}

/** Draft rows have no ids (the save body has none), so each draft row is matched to the saved row
 * in the same place when the draft is made: `pairs` is each draft list with its saved rows. */
export function bcpSavedIds(pairs: [object[], { id?: number }[]][]) {
  const ids = new WeakMap<object, number>()
  for (const [draft, saved] of pairs) {
    draft.forEach((row, index) => {
      const id = saved[index]?.id
      if (id) ids.set(toRaw(row), id)
    })
  }
  return ids
}

/** The id of the element that holds the input for `field`, for links and `aria` references. */
export function bcpFieldId(field: string) {
  return `bcp-field-${field.replace(/[^a-z0-9_-]/gi, '-')}`
}

/** The part of a backend text after its "IMT, Ketua:" prefix, to show next to the input itself. */
export function bcpInlineText(text: string) {
  const rest = text.includes(': ') ? text.slice(text.indexOf(': ') + 2) : text
  return rest.charAt(0).toUpperCase() + rest.slice(1)
}

let scrollRequest = 0

/** Scroll the input for `field` into view and focus it, so the coordinator can fix it there. */
export async function focusBcpField(field: string) {
  await focusBcpElement(bcpFieldId(field))
}

/** The id of a tab's list of what it still misses (`BcpTabMissing`). */
export const bcpMissingListId = (tab: string) => `bcp-missing-${tab.replace(/[^a-z0-9_-]/gi, '-')}`

/** Scroll to an element and move focus into it. A tab that was just opened renders on a later
 * frame, so the element is looked for over a few frames before giving up. */
export async function focusBcpElement(id: string) {
  let target = document.getElementById(id)
  for (let frame = 0; !target && frame < 30; frame += 1) {
    await new Promise((resolve) => requestAnimationFrame(resolve))
    target = document.getElementById(id)
  }
  if (!target) return
  const request = ++scrollRequest
  const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  // Browsers with scroll promises wait for the scroll to end; the others move focus at once.
  await target.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'center' })
  if (request !== scrollRequest) return
  // The first control a person can reach: a hidden file input or a disabled one can't take focus.
  const control = [...target.querySelectorAll<HTMLElement>('input, button, select, textarea, [tabindex]:not([tabindex="-1"])')]
    .find((el) => el.getClientRects().length > 0 && !el.matches(':disabled'))
  ;(control ?? target).focus({ preventScroll: true })
}

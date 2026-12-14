import type { BcpPlan } from '~/composables/useBcp'

/**
 * What one tab of a BCP still misses before Submit, by the key of the input it is about
 * (`utils/bcp-missing.ts`). A form marks an input while the server still flags it *and* the input
 * is still empty, so a mark goes away as soon as the coordinator fills it in, before saving.
 */
export function useBcpMissing(plan: () => BcpPlan, tab: MaybeRefOrGetter<string>) {
  const fields = computed(() => new Map(
    bcpMissingItems(plan(), toValue(tab)).flatMap((item) => (item.field ? [[item.field, item.text] as const] : [])),
  ))
  /** The server's text for this input, if it flags it. */
  const text = (field: string) => fields.value.get(field)
  /** Does the server flag this input, or any input of this row (`prefix.<column>`)? */
  const flagged = (key: string) => fields.value.has(key) || [...fields.value.keys()].some((field) => field.startsWith(`${key}.`))
  /** `message` while the server flags `key` and `value` is still empty. */
  const whileEmpty = (key: string, value: unknown, message: string) => (flagged(key) && bcpBlank(value) ? message : undefined)
  return { fields, text, flagged, whileEmpty }
}

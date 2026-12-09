/**
 * The hospitals, police and fire stations for a building's emergency contacts (RaContactsForm):
 * around its pin, nearest first, or without a pin the places of its city, by name. Taken from the
 * form's own values, so it works before the building or assessment is saved. Read only while
 * `wanted` (the user is on the contacts and may edit them), so the provider is asked as little as
 * possible.
 */
import type { RaPin } from '~/composables/useRa'
import type { RaNearbyEmergency, RaNearbyKind, RaNearbyQuery } from '~/composables/useRaLookups'

export const RA_NEARBY_KINDS: RaNearbyKind[] = ['hospital', 'police', 'fire_brigade']

export function useRaNearbyContacts(options: {
  pin: () => RaPin | null
  /** The building's city, for the list without a pin and for keeping what a lookup finds. */
  city: () => Pick<RaNearbyQuery, 'province' | 'city' | 'regencyCode'>
  wanted: () => boolean
}) {
  const places = shallowRef<RaNearbyEmergency | null>(null)
  /** idle: not asked (not wanted, or neither a pin nor a city). */
  const state = ref<'idle' | 'loading' | 'ready' | 'off' | 'failed'>('idle')
  const message = ref<string>()
  let latest = 0

  async function load() {
    const mine = ++latest
    const pin = options.pin()
    const where = options.city()
    places.value = null
    message.value = undefined
    if (!options.wanted() || (!pin && !where.city?.trim())) {
      state.value = 'idle'
      return
    }
    state.value = 'loading'
    try {
      const found = await raLookupApi.nearby({ pin, ...where })
      if (mine !== latest) return
      places.value = found
      state.value = found.enabled ? 'ready' : 'off'
    } catch (error) {
      if (mine !== latest) return
      // An unreachable provider, and a used-up day, come with a sentence for people.
      const { statusCode, data } = error as { statusCode?: number, data?: { message?: string } }
      message.value = (statusCode === 429 || statusCode === 503 ? data?.message : undefined)
        ?? 'Nearby places can\'t be looked up right now.'
      state.value = 'failed'
    }
  }

  watch(() => {
    const pin = options.pin()
    const where = options.city()
    return [options.wanted(), pin?.lat, pin?.lng, where.city, where.province, where.regencyCode]
  }, (now, before) => {
    if (!before || now.some((value, index) => value !== before[index])) load()
  }, { immediate: true })

  return { places, state, message, reload: load }
}

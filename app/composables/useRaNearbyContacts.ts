/**
 * The nearby hospitals, police and fire stations of a building's pin, for its emergency contacts
 * (RaContactsForm). Read only while `wanted` (the user is on the contacts and may edit them), so
 * OpenStreetMap is asked as little as possible.
 */
import type { RaPin } from '~/composables/useRa'
import type { RaNearbyEmergency, RaNearbyKind } from '~/composables/useRaLookups'

export const RA_NEARBY_KINDS: RaNearbyKind[] = ['hospital', 'police', 'fire_brigade']

export function useRaNearbyContacts(options: {
  /** A saved building's id; null for one not saved yet. */
  locationId: () => number | null
  pin: () => RaPin | null
  wanted: () => boolean
}) {
  const places = shallowRef<RaNearbyEmergency | null>(null)
  /** idle: not asked (not wanted, or no pin). */
  const state = ref<'idle' | 'loading' | 'ready' | 'off' | 'failed'>('idle')
  const message = ref<string>()
  let latest = 0

  async function load() {
    const mine = ++latest
    const pin = options.pin()
    places.value = null
    message.value = undefined
    if (!options.wanted() || !pin) {
      state.value = 'idle'
      return
    }
    state.value = 'loading'
    try {
      const found = await raLookupApi.nearby(options.locationId(), pin)
      if (mine !== latest) return
      places.value = found
      state.value = found.enabled ? 'ready' : 'off'
    } catch (error) {
      if (mine !== latest) return
      // A busy or unreachable OpenStreetMap, and a used-up day, come with a sentence for people.
      const { statusCode, data } = error as { statusCode?: number, data?: { message?: string } }
      message.value = (statusCode === 429 || statusCode === 503 ? data?.message : undefined)
        ?? 'Nearby places couldn\'t be looked up.'
      state.value = 'failed'
    }
  }

  watch(() => {
    const pin = options.pin()
    return [options.wanted(), options.locationId(), pin?.lat, pin?.lng]
  }, (now, before) => {
    if (!before || now.some((value, index) => value !== before[index])) load()
  }, { immediate: true })

  return { places, state, message, reload: load }
}

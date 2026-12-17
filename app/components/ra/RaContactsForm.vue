<script setup lang="ts">
import type { RaContact, RaLocationDetail, RaContactPin, RaPin } from '~/composables/useRa'
import type { RaEmergencyPlace, RaNearbyKind, RaNearbyPlace } from '~/composables/useRaLookups'

/**
 * A building's emergency contacts: floor wardens, hospital, police and fire brigade.
 *
 * With a map pin, a Hospital, Police or Fire brigade without a contact starts with the nearest
 * place found near it (OpenStreetMap data), as a draft to check: nothing is saved until the
 * contacts are, and the draft isn't an unsaved change until it is edited. "Nearby places" lists
 * the others, around the pin or (without one) of the building's city. A contact picked from a
 * place shows what that place shows now: "Update from place" copies it (the contact never
 * changes by itself) and, for a BCM Administrator, "Edit place" corrects the place itself.
 *
 * A contact stays linked to its place only while its name and address are the place's own
 * (compared trimmed, ignoring case and repeated spaces; the API checks the same). Changed by the
 * user, it is their own contact: the place is offered again in Nearby places and the link is
 * dropped on save. A phone number added keeps the link; changing the text back doesn't relink.
 */

/** `draft`: not saved here; the page collects the contacts (`collect`) and saves them with the rest. */
const props = withDefaults(defineProps<{
  location: RaLocationDetail
  draft?: boolean
  /** Saved by the parent's own button, which also owns the unsaved-changes state. */
  embedded?: boolean
  /** The pin to look around, when it isn't the saved one (a building not saved yet). */
  pin?: RaPin | null
  /** Look up nearby places: the contacts are on screen and the user may edit them. */
  suggest?: boolean
  /** The building's city, when it isn't the saved one (a building not saved yet). */
  city?: { province?: string | null, city?: string | null, regencyCode?: string | null }
  /** Shown, not changed (an RA under review). */
  readonly?: boolean
}>(), {
  draft: false,
  embedded: false,
  pin: undefined,
  suggest: false,
  city: undefined,
  readonly: false,
})
const emit = defineEmits<{ saved: [location: RaLocationDetail], places: [places: RaContactPin[]] }>()

const toast = useToast()
const sharedDirty = useRaDirty()
const dirty = props.embedded ? undefined : sharedDirty
const formError = ref<string | null>(null)
const fieldErrors = ref<Record<string, string>>({})
const snapshot = ref('')

interface Row {
  key: number
  kind: RaContactKind
  name: string
  phone: string
  group_name: string
  floor: string
  address: string
  osm_ref: string
  /** From the nearby places and not saved yet. `untouched`: as it was put in, while nothing has
   *  changed it (null for a place the user picked). */
  suggestion?: { distance: number | null, untouched: string | null }
  /** The place's own name and address, while the contact is linked to it. */
  place?: { name: string, address: string }
  /** Its name or address was changed: no longer the place's (never linked again). */
  unlinked?: boolean
}

let nextKey = 0
function toRow(contact: Partial<RaContact> & { kind: RaContactKind }): Row {
  nextKey += 1
  return {
    key: nextKey,
    kind: contact.kind,
    name: contact.name ?? '',
    phone: contact.phone ?? '',
    group_name: contact.group_name ?? '',
    floor: contact.floor ?? '',
    address: contact.address ?? '',
    osm_ref: contact.osm_ref ?? '',
    // Saved with its place: the API kept the link only while the text was the place's own.
    place: contact.osm_ref ? { name: contact.name ?? '', address: contact.address ?? '' } : undefined,
  }
}

const rows = ref<Row[]>([])

function values({ key: _key, suggestion: _suggestion, place: _place, unlinked: _unlinked, ...row }: Row) {
  return row
}

const sameText = (a: string, b: string) => a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase()
/** Linked to its nearby place: picked from it, and its name and address are still the place's. */
function linked(row: Row) {
  return Boolean(row.osm_ref && row.place && !row.unlinked
    && sameText(row.name, row.place.name) && sameText(row.address, row.place.address))
}
/** A draft put in by the app that the user hasn't changed. */
function untouched(row: Row) {
  return row.suggestion?.untouched === JSON.stringify(values(row))
}
/** The user's own content: the untouched drafts don't count. */
function content() {
  return JSON.stringify(rows.value.filter((row) => !untouched(row)).map(values))
}

/** Kinds that get no (more) draft: the user removed one, or saved. */
const settled = new Set<RaContactKind>()

function reset(location: RaLocationDetail) {
  rows.value = location.contacts.map(toRow)
  snapshot.value = content()
  fieldErrors.value = {}
  if (dirty) dirty.value = false
}

// --- nearby places -----------------------------------------------------------------------------

const pin = computed(() => (props.pin === undefined ? raPin(props.location) : props.pin))
const where = computed(() => props.city ?? {
  province: props.location.province,
  city: props.location.city,
  regencyCode: props.location.regency_code,
})
const nearby = useRaNearbyContacts({
  pin: () => pin.value,
  city: () => where.value,
  wanted: () => props.suggest,
})

function fill(row: Row, place: RaNearbyPlace) {
  Object.assign(row, {
    name: place.name,
    phone: place.phone,
    address: place.address,
    osm_ref: place.osm_ref,
    place: { name: place.name, address: place.address },
    unlinked: false,
  })
}

/** The nearest first of a pin's places; a city's list has no nearest. */
const pinned = computed(() => nearby.places.value?.area == null)

/** The nearest place of each kind that has no contact, as its first row. */
function suggestPlaces() {
  for (const kind of RA_NEARBY_KINDS) {
    const place = pinned.value ? nearby.places.value?.kinds[kind]?.[0] : undefined
    if (!place || settled.has(kind) || rows.value.some((row) => row.kind === kind)) continue
    const row = toRow({ kind })
    fill(row, place)
    row.suggestion = { distance: place.distance_km, untouched: JSON.stringify(values(row)) }
    rows.value.push(row)
  }
}

watch(() => props.location, (location) => {
  reset(location)
  suggestPlaces()
}, { immediate: true })
watch(nearby.places, () => {
  // Drafts of an earlier pin go; the user's own rows stay.
  if (rows.value.some(untouched)) rows.value = rows.value.filter((row) => !untouched(row))
  suggestPlaces()
}, { immediate: true })
watch(rows, () => {
  // A name or address changed by the user: their own contact from now on.
  for (const row of rows.value) {
    if (row.osm_ref && row.place && !row.unlinked && !linked(row)) {
      row.unlinked = true
      row.suggestion = undefined
    }
  }
  if (dirty) dirty.value = content() !== snapshot.value
}, { deep: true })

function nearbyKind(kind: RaContactKind) {
  return RA_NEARBY_KINDS.find((value) => value === kind)
}

/** Something to look around: the pin, or at least the city. */
const locatable = computed(() => Boolean(pin.value || where.value.city?.trim()))

const nearbySlow = useDelayedLoading(() => nearby.state.value === 'loading')

const listed = ref<RaNearbyKind>('hospital')
const listOpen = ref(false)
function showNearby(kind: RaNearbyKind) {
  listed.value = kind
  listOpen.value = true
}
const listTitle = computed(() => `Nearby: ${RA_CONTACT_KINDS.find((kind) => kind.value === listed.value)?.label ?? ''}`)

/** An OpenStreetMap element was saved as "node/123" before it was "osm:node/123". */
const element = (ref: string) => ref.replace(/^osm:/, '')
/** A place a contact is linked to: "Already added". A contact the user changed doesn't count. */
function isAdded(place: RaNearbyPlace) {
  const refs = [place.osm_ref, ...place.also_refs ?? []].map(element)
  return rows.value.some((row) => row.kind === listed.value && linked(row) && refs.includes(element(row.osm_ref)))
}

/** "Use": the kind's empty row, or a new one. */
function usePlace(place: RaNearbyPlace) {
  const kind = listed.value
  let row = rows.value.find((item) => item.kind === kind && !filled(item))
  if (!row) {
    rows.value.push(toRow({ kind }))
    row = rows.value.at(-1)!
  }
  fill(row, place)
  row.suggestion = { distance: place.distance_km, untouched: null }
  listOpen.value = false
}

// What the places behind the contacts show now.
const contactPlaces = useRaContactPlaces(() => rows.value.map((row) => row.osm_ref))
const placeOf = (row: Row) => (linked(row) ? contactPlaces.places.value.get(placeRef(row.osm_ref)) : undefined)
const PLACE_FIELDS = ['name', 'phone', 'address'] as const
/** What the place shows that the contact doesn't: a field the place has no value for stays as it is. */
function newerFromPlace(row: Row, place: RaEmergencyPlace) {
  return PLACE_FIELDS.filter((field) => place[field].trim() && place[field].trim() !== row[field].trim())
}
function updateFromPlace(row: Row, place: RaEmergencyPlace) {
  // The place's own text: still linked to it.
  row.place = { name: place.name.trim() || row.name, address: place.address.trim() || row.address }
  for (const field of newerFromPlace(row, place)) row[field] = place[field].trim()
}

// The map's pins: the contacts still linked to a nearby place (a typed-in contact has none), as
// they are added, removed or unlinked on this form.
const PIN_KIND: Partial<Record<RaContactKind, RaContactPin['kind']>> = { police: 'police', hospital: 'hospital', fire_brigade: 'fire_station' }
const mapPlaces = computed<RaContactPin[]>(() => rows.value.flatMap((row) => {
  const kind = PIN_KIND[row.kind]
  const place = kind && linked(row) ? contactPlaces.places.value.get(placeRef(row.osm_ref)) : undefined
  if (!kind || !place || place.latitude == null || place.longitude == null) return []
  const at = { lat: place.latitude, lng: place.longitude }
  return [{
    id: `${row.key}`,
    kind,
    label: row.name.trim() || place.name,
    phone: row.phone.trim() || place.phone,
    distanceKm: pin.value ? raDistanceKm(pin.value, at) : null,
    ...at,
  }]
}))
watch(mapPlaces, (places) => emit('places', places), { immediate: true, deep: true })

// Places shown or kept are credited to whoever gave them.
const credited = computed(() => nearby.state.value === 'ready' || rows.value.some((row) => row.suggestion || linked(row)))
const creditSource = computed(() => nearby.places.value?.source
  ?? contactPlaces.source.value
  ?? (rows.value.some((row) => row.osm_ref.startsWith('geoapify:')) ? 'geoapify' : 'overpass'))

// --- the contacts ------------------------------------------------------------------------------

const groups = computed(() =>
  RA_CONTACT_KINDS.map((kind) => ({ ...kind, rows: rows.value.filter((row) => row.kind === kind.value) })),
)

function add(kind: RaContactKind) {
  rows.value.push(toRow({ kind }))
}

function remove(row: Row) {
  settled.add(row.kind)
  rows.value = rows.value.filter((item) => item.key !== row.key)
}

/** The fields a contact needs: all of them (the API checks the same). */
function needed(kind: RaContactKind): ('name' | 'phone' | 'group_name' | 'floor' | 'address')[] {
  return kind === 'floor_warden' ? ['name', 'phone', 'group_name', 'floor'] : ['name', 'phone', 'address']
}

/** Rows with nothing filled in are dropped; a row with anything in it needs every field. */
function validate(left: Row[] = []) {
  const errors: Record<string, string> = {}
  for (const row of rows.value) {
    if (left.includes(row)) continue
    const fields = needed(row.kind)
    if (!fields.some((field) => row[field].trim())) continue
    for (const field of fields) {
      if (!row[field].trim()) errors[`${row.key}.${field}`] = 'Required.'
    }
  }
  fieldErrors.value = errors
  return Object.keys(errors).length === 0
}

function filled(row: Row) {
  return needed(row.kind).some((field) => row[field].trim())
}

/** Kinds whose incomplete draft the last `collect` left out: it is offered again. */
let skipped = new Set<RaContactKind>()

/**
 * The contacts to save, or null when a row is incomplete (the messages show). `skipDrafts`:
 * leave out a suggested contact the user hasn't touched and that lacks a detail, so it doesn't
 * stop the pin from being saved with it.
 */
function collect({ skipDrafts = false } = {}): RaContact[] | null {
  formError.value = null
  const left = skipDrafts
    ? rows.value.filter((row) => untouched(row) && needed(row.kind).some((field) => !row[field].trim()))
    : []
  skipped = new Set(left.map((row) => row.kind))
  if (!validate(left)) {
    formError.value = 'Every contact needs all of its details. Fill in the fields marked below, or remove the row.'
    return null
  }
  return rows.value
    .filter((row) => filled(row) && !left.includes(row))
    // Only a contact still linked to its nearby place sends its reference.
    .map((row) => {
      const { osm_ref: ref, ...contact } = values(row)
      return blankToNull(ref && linked(row) ? { ...contact, osm_ref: ref } : contact) as RaContact
    })
}
/** Saved by the parent: no new draft for a kind that was saved. */
function markSaved() {
  for (const kind of RA_NEARBY_KINDS) {
    if (!skipped.has(kind)) settled.add(kind)
  }
}
const changed = computed(() => content() !== snapshot.value)
defineExpose({ collect, markSaved, changed })

async function save() {
  const contacts = collect()
  if (!contacts) return
  try {
    const saved = await raApi.setContacts(props.location.id, contacts)
    for (const kind of RA_NEARBY_KINDS) settled.add(kind)
    reset(saved)
    toast.add({ title: 'Contacts saved', color: 'success', icon: 'i-lucide-circle-check' })
    emit('saved', saved)
  } catch (error) {
    formError.value = apiErrorMessage(error)
  }
}
</script>

<template>
  <div class="space-y-6">
    <UAlert
      v-if="formError"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Couldn't save the contacts"
      :description="formError"
    />

    <LoadingStatus
      v-if="props.suggest && nearbySlow"
      class="text-sm text-muted"
    >
      Looking for nearby hospitals, police and fire stations…
    </LoadingStatus>

    <!-- Why there are no suggestions, when there are none. -->
    <div
      v-if="props.suggest && (!locatable || nearby.state.value === 'off' || nearby.state.value === 'failed')"
      class="flex flex-wrap items-center gap-x-3 gap-y-1"
    >
      <p
        role="status"
        class="flex items-center gap-1.5 text-sm text-muted"
      >
        <UIcon
          name="i-lucide-map-pin"
          class="size-4 shrink-0"
        />
        <template v-if="!locatable">
          Pin the building on the map to see nearby hospitals, police and fire stations.
        </template>
        <template v-else-if="nearby.state.value === 'off'">
          Nearby places are switched off in RA configuration.
        </template>
        <template v-else>
          {{ nearby.message.value }} Add the contacts by hand.
        </template>
      </p>
      <UButton
        v-if="locatable && nearby.state.value === 'failed'"
        color="neutral"
        variant="link"
        size="sm"
        label="Try again"
        class="px-0"
        @click="nearby.reload()"
      />
    </div>

    <UCard
      v-for="group in groups"
      :key="group.value"
    >
      <template #header>
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="text-lg font-semibold">
            {{ group.label }}
          </h2>
          <div class="flex flex-wrap items-center gap-2">
            <UButton
              v-if="nearbyKind(group.value) && (nearby.state.value === 'ready' || nearby.state.value === 'loading')"
              color="neutral"
              variant="outline"
              icon="i-lucide-locate-fixed"
              label="Nearby places"
              :aria-label="`Nearby places: ${group.label}`"
              :loading="nearby.state.value === 'loading'"
              :disabled="readonly || nearby.state.value === 'loading'"
              @click="showNearby(nearbyKind(group.value)!)"
            />
            <UButton
              color="neutral"
              variant="ghost"
              icon="i-lucide-plus"
              :label="`Add ${group.single.toLowerCase()}`"
              :disabled="readonly"
              @click="add(group.value)"
            />
          </div>
        </div>
      </template>

      <p
        v-if="!group.rows.length"
        class="text-sm text-muted"
      >
        None yet.
      </p>

      <div
        v-else
        class="divide-y divide-default"
      >
        <div
          v-for="(row, index) in group.rows"
          :key="row.key"
          class="grid gap-3 py-3 first:pt-0 last:pb-0 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"
        >
          <p
            v-if="group.value !== 'floor_warden' && filled(row) && !linked(row)"
            class="text-xs text-muted sm:col-span-3"
            :data-testid="`own-contact-${row.key}`"
          >
            Typed in by you. Not linked to a nearby place.
          </p>
          <div
            v-else-if="row.suggestion"
            class="flex flex-wrap items-center gap-2 sm:col-span-3"
          >
            <UBadge
              color="warning"
              variant="subtle"
              icon="i-lucide-map"
              label="From the nearby places, check before saving"
            />
            <span
              v-if="row.suggestion.distance != null"
              class="text-sm text-muted"
            >{{ formatNumber(row.suggestion.distance, 1) }} km away</span>
          </div>
          <UFormField
            :label="`${group.single} ${index + 1}`"
            required
            :error="fieldErrors[`${row.key}.name`]"
          >
            <UInput
              v-model="row.name"
              placeholder="Name"
              :disabled="readonly"
              class="w-full"
            />
          </UFormField>
          <UFormField
            label="Phone"
            required
            :error="fieldErrors[`${row.key}.phone`]"
          >
            <UInput
              v-model="row.phone"
              type="tel"
              :disabled="readonly"
              class="w-full"
            />
          </UFormField>
          <div class="flex items-end">
            <UTooltip text="Remove">
              <UButton
                color="neutral"
                variant="ghost"
                icon="i-lucide-trash-2"
                :aria-label="`Remove ${group.single.toLowerCase()} ${index + 1}`"
                :disabled="readonly"
                @click="remove(row)"
              />
            </UTooltip>
          </div>
          <template v-if="group.value === 'floor_warden'">
            <UFormField
              label="Group"
              required
              :error="fieldErrors[`${row.key}.group_name`]"
            >
              <UInput
                v-model="row.group_name"
                :disabled="readonly"
                class="w-full"
              />
            </UFormField>
            <UFormField
              label="Floor"
              required
              :error="fieldErrors[`${row.key}.floor`]"
            >
              <UInput
                v-model="row.floor"
                :disabled="readonly"
                class="w-full"
              />
            </UFormField>
          </template>
          <UFormField
            v-else
            label="Address"
            required
            :error="fieldErrors[`${row.key}.address`]"
            class="sm:col-span-2"
          >
            <UInput
              v-model="row.address"
              :disabled="readonly"
              class="w-full"
            />
          </UFormField>
          <div
            v-if="placeOf(row) && (placeOf(row)!.status || (!readonly && newerFromPlace(row, placeOf(row)!).length))"
            class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm sm:col-span-3"
            :data-testid="`place-${row.key}`"
          >
            <span
              v-if="newerFromPlace(row, placeOf(row)!).length"
              class="min-w-0 break-words"
            >
              <span class="font-medium text-highlighted">{{ placeOf(row)!.name }}</span>
              <span class="text-muted"> · {{ placeOf(row)!.phone || 'No phone yet' }} · {{ placeOf(row)!.address || 'No address yet' }}</span>
            </span>
            <UBadge
              v-if="placeOf(row)!.status"
              color="warning"
              variant="subtle"
              :label="placeOf(row)!.status === 'closed' ? 'Closed' : 'Hidden'"
            />
            <UButton
              v-if="!readonly && newerFromPlace(row, placeOf(row)!).length"
              color="neutral"
              variant="outline"
              size="xs"
              icon="i-lucide-refresh-cw"
              label="Update from place"
              :aria-label="`Update ${group.single.toLowerCase()} ${index + 1} from place`"
              @click="updateFromPlace(row, placeOf(row)!)"
            />
          </div>
        </div>
      </div>
    </UCard>

    <RaPlacesCredit
      v-if="credited"
      :source="creditSource"
    />

    <RaNearbyPlaces
      v-if="nearby.places.value"
      v-model:open="listOpen"
      :title="listTitle"
      :places="nearby.places.value.kinds[listed] ?? []"
      :radius-km="nearby.places.value.radius_km"
      :area="nearby.places.value.area"
      :source="creditSource"
      :added="isAdded"
      @use="usePlace"
    />

    <div
      v-if="!draft && !embedded"
      class="flex justify-end"
    >
      <UButton
        label="Save contacts"
        :disabled="readonly"
        loading-auto
        @click="save"
      />
    </div>
  </div>
</template>

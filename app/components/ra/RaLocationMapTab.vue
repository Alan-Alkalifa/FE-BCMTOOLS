<script setup lang="ts">
import type { RaLocationDetail, RaContactPin, RaPin } from '~/composables/useRa'

/**
 * The location's map pin: placed by clicking the map, dragging the pin, or pasting the
 * coordinates Google Maps copies ("-6.271633, 106.719358"). It belongs to the location, so
 * every RA cycle of the building or branch shows the same pin.
 *
 * The map shows the area of the building's zip code (its villages' boundaries, from the region
 * list), so the pin is easy to place; a new zip code moves the view.
 */
/** `draft`: not saved here; the page collects the pin (`collect`) and saves it with the rest.
 *  `embedded`: saved by the parent's own button, which also owns the unsaved-changes state. */
const props = defineProps<{ location: RaLocationDetail, draft?: boolean, embedded?: boolean, places?: RaContactPin[] }>()
const emit = defineEmits<{ saved: [location: RaLocationDetail] }>()

const ra = useRaModule()
const { can } = useAuth()
const toast = useToast()
const sharedDirty = useRaDirty()
const dirty = props.embedded ? undefined : sharedDirty
const formError = ref<string | null>(null)

const pin = ref<RaPin | null>(raPin(props.location))
const { area, state: areaState } = useRaZipArea(() => props.location.zip_code)
const areaSlow = useDelayedLoading(() => areaState.value === 'loading')
const areaNote = computed(() => {
  const zip = props.location.zip_code
  if (areaState.value === 'shown') return `Showing the area of zip code ${zip}.`
  if (areaState.value === 'empty') return `No area is known for zip code ${zip}.`
  if (areaState.value === 'failed') return `The area of zip code ${zip} couldn't be loaded.`
  return null
})
const coordinates = ref(raFormatCoordinates(pin.value))
const coordinatesError = ref<string | null>(null)

function reset(location: RaLocationDetail) {
  pin.value = raPin(location)
  coordinates.value = raFormatCoordinates(pin.value)
  coordinatesError.value = null
}

watch(() => props.location, (location) => {
  if (!props.draft) reset(location)
})

const saved = computed(() => raPin(props.location))
const changed = computed(() => raFormatCoordinates(pin.value) !== raFormatCoordinates(saved.value))
watch(changed, (value) => {
  if (dirty) dirty.value = value
}, { immediate: true })

// A click or drag on the map updates the text; typing a valid pair moves the pin.
watch(pin, (value) => {
  if (raParseCoordinates(coordinates.value)?.lat !== value?.lat || raParseCoordinates(coordinates.value)?.lng !== value?.lng) {
    coordinates.value = raFormatCoordinates(value)
  }
  coordinatesError.value = null
})

function applyCoordinates() {
  const text = coordinates.value.trim()
  if (!text) {
    coordinatesError.value = null
    return
  }
  const parsed = raParseCoordinates(text)
  if (!parsed) {
    coordinatesError.value = 'Enter latitude and longitude, e.g. -6.271633, 106.719358.'
    return
  }
  coordinatesError.value = null
  pin.value = parsed
}

/** The pin to save (null coordinates: no pin), or null when the coordinates typed are wrong. */
function collect(): { latitude: number | null, longitude: number | null } | null {
  applyCoordinates()
  if (coordinatesError.value) return null
  return { latitude: pin.value?.lat ?? null, longitude: pin.value?.lng ?? null }
}
// `pin`: the new building page suggests emergency places around it before it is saved.
defineExpose({ collect, pin, changed })

async function save(next: RaPin | null) {
  formError.value = null
  try {
    const updated = await raApi.updateLocation(props.location.id, {
      latitude: next?.lat ?? null,
      longitude: next?.lng ?? null,
    })
    reset(updated)
    if (dirty) dirty.value = false
    toast.add({ title: next ? 'Map pin saved' : 'Map pin removed', color: 'success', icon: 'i-lucide-circle-check' })
    emit('saved', updated)
  } catch (error) {
    formError.value = apiErrorMessage(error)
  }
}

/** What the pins on the map are: the building and the three kinds of emergency place. */
const LEGEND = [
  { label: 'This building', icon: 'i-lucide-map-pin', class: 'text-primary' },
  { label: 'Police', icon: 'i-lucide-shield', class: 'text-[#1d4ed8]' },
  { label: 'Hospital', icon: 'i-lucide-hospital', class: 'text-[#dc2626]' },
  { label: 'Fire station', icon: 'i-lucide-flame', class: 'text-[#ea580c]' },
]

/** New building: where the typed address is. One place moves the pin; several are listed to pick. */
const searching = ref(false)
const found = ref<{ label: string, lat: number, lng: number }[]>([])
const searchNote = ref<string | null>(null)
async function useAddress() {
  const text = props.location.address?.trim()
  found.value = []
  if (!text) {
    searchNote.value = 'Enter the address on the Details tab first.'
    return
  }
  searching.value = true
  searchNote.value = null
  try {
    const { items } = await raApi.addressSearch(text)
    if (!items.length) searchNote.value = 'No place found for this address. Place the pin on the map instead.'
    else if (items.length === 1) pin.value = { lat: items[0]!.lat, lng: items[0]!.lng }
    else found.value = items
  } catch (error) {
    searchNote.value = apiErrorMessage(error)
  } finally {
    searching.value = false
  }
}
function pickFound(item: { lat: number, lng: number }) {
  pin.value = { lat: item.lat, lng: item.lng }
  found.value = []
}

function googleMapsUrl(point: RaPin) {
  return `https://www.google.com/maps?q=${point.lat},${point.lng}`
}
</script>

<template>
  <UCard>
    <template #header>
      <h2 class="text-lg font-semibold">
        Pin and address
      </h2>
    </template>

    <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div class="space-y-4">
        <UAlert
          v-if="formError"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          title="Couldn't save the pin"
          :description="formError"
        />

        <UAlert
          v-if="draft ? !pin : !saved"
          color="warning"
          variant="subtle"
          icon="i-lucide-map-pin-off"
          title="Pin required"
          :description="`Place a pin and save it so this ${ra.location.lower} shows on the map.`"
        />

        <RaMap
          v-model:pin="pin"
          :editable="can(ra.perm.edit)"
          :focus="area"
          :places="places"
          :label="`Map of ${location.name}. Click to place the pin.`"
          height-class="h-[28rem]"
        />

        <!-- What the pins on the map are. -->
        <ul
          class="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted"
          aria-label="Map legend"
          data-testid="map-legend"
        >
          <li
            v-for="item in LEGEND"
            :key="item.label"
            class="flex items-center gap-1.5"
          >
            <UIcon
              :name="item.icon"
              class="size-4"
              :class="item.class"
            />
            {{ item.label }}
          </li>
        </ul>

        <LoadingStatus
          v-if="areaSlow"
          class="text-sm text-muted"
          data-testid="zip-area"
        >
          Loading the area of zip code {{ location.zip_code }}…
        </LoadingStatus>
        <p
          v-else-if="areaNote"
          role="status"
          class="text-sm text-muted"
          data-testid="zip-area"
        >
          {{ areaNote }}
        </p>

        <div
          v-if="draft"
          class="space-y-2"
        >
          <UButton
            color="neutral"
            variant="outline"
            icon="i-lucide-search"
            label="Use the address"
            :loading="searching"
            @click="useAddress"
          />
          <p
            v-if="searchNote"
            role="status"
            class="text-sm text-muted"
          >
            {{ searchNote }}
          </p>
          <ul
            v-if="found.length"
            class="divide-y divide-default rounded-md border border-default text-sm"
            aria-label="Places found"
          >
            <li
              v-for="item in found"
              :key="`${item.lat},${item.lng}`"
            >
              <button
                type="button"
                class="w-full px-3 py-2 text-left hover:bg-elevated"
                @click="pickFound(item)"
              >
                {{ item.label }}
              </button>
            </li>
          </ul>
        </div>

        <UFormField
          label="Coordinates"
          required
          :error="coordinatesError ?? undefined"
        >
          <div class="flex gap-2">
            <UInput
              v-model="coordinates"
              placeholder="-6.271633, 106.719358"
              inputmode="decimal"
              class="min-w-0 flex-1"
              @blur="applyCoordinates"
              @keydown.enter.prevent="applyCoordinates"
            />
            <UButton
              color="neutral"
              variant="outline"
              label="Show on map"
              @click="applyCoordinates"
            />
          </div>
        </UFormField>
      </div>

      <!-- From Master building: read-only here. -->
      <dl
        v-if="!draft"
        class="space-y-3 text-sm"
      >
        <div>
          <dt class="text-muted">
            Address
          </dt>
          <dd>{{ location.address || '—' }}</dd>
        </div>
        <div>
          <dt class="text-muted">
            Regency or city
          </dt>
          <dd>{{ location.city || '—' }}</dd>
        </div>
        <div>
          <dt class="text-muted">
            Province
          </dt>
          <dd>{{ location.province || '—' }}</dd>
        </div>
        <div>
          <dt class="text-muted">
            Pin
          </dt>
          <dd class="tabular-nums">
            {{ saved ? raFormatCoordinates(saved) : 'Not set' }}
          </dd>
        </div>
        <UButton
          v-if="saved"
          :to="googleMapsUrl(saved)"
          target="_blank"
          rel="noopener noreferrer"
          color="neutral"
          variant="outline"
          icon="i-lucide-map"
          trailing-icon="i-lucide-external-link"
          label="Open in Google Maps"
        />
      </dl>
    </div>

    <template
      v-if="!draft && !embedded"
      #footer
    >
      <div class="flex flex-wrap items-center justify-end gap-2">
        <p
          v-if="!saved && !pin"
          class="mr-auto text-sm text-muted"
        >
          No pin yet.
        </p>
        <p
          v-else-if="changed"
          class="mr-auto text-sm text-muted"
        >
          Unsaved changes
        </p>
        <UButton
          label="Save pin"
          :disabled="!pin || !changed"
          loading-auto
          @click="save(pin)"
        />
      </div>
    </template>
  </UCard>
</template>

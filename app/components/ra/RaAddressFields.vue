<script setup lang="ts">
import type { RaPostalVillage, RaRegion, RaVillage } from '~/composables/useRaLookups'

/**
 * A building's Province, City, District and Zip code, picked from Indonesia's region list: each
 * list follows the one before it, and changing one clears the ones after it. A zip code can be
 * typed first: it fills the other three when it is in one district, and asks which when it spans
 * several. A saved text that isn't in the list stays as it is until one is picked. While a list is
 * read, the field and its dropdown say which. When the list can't be reached, the four are plain
 * text boxes, so a building can still be saved.
 *
 * The root is four form fields (and their notes) for the parent's two-column grid.
 */
export interface RaAddress {
  province: string
  city: string
  district: string
  zip_code: string
  province_code: string | null
  regency_code: string | null
  district_code: string | null
}

const model = defineModel<RaAddress>({ required: true })
/** The places were filled from a zip code, not picked one by one. */
const emit = defineEmits<{ filled: [] }>()

/** The select's value for a saved text that isn't in the list. */
const AS_TYPED = '__typed__'
/** Marks the "Use zip code" item of a code typed into the search. */
const TYPED_ZIP = 'type:'

const provinces = ref<RaRegion[]>([])
const regencies = ref<RaRegion[]>([])
const districts = ref<RaRegion[]>([])
const villages = ref<RaVillage[]>([])
const failed = ref(false)
/** The lists being read. */
const busy = reactive({ province: true, city: false, district: false, zip: false })
/** The typed zip code being looked up. */
const looking = ref<string | null>(null)

const same = (a: string, b: string) => a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase()
/** The code picked, or the code of the list's entry with exactly the saved name. */
function codeOf(list: RaRegion[], name: string, code: string | null) {
  return code ?? (name ? list.find((item) => same(item.name, name))?.id ?? null : null)
}

const provinceCode = computed(() => codeOf(provinces.value, model.value.province, model.value.province_code))
const regencyCode = computed(() => (provinceCode.value ? codeOf(regencies.value, model.value.city, model.value.regency_code) : null))
const districtCode = computed(() => (regencyCode.value ? codeOf(districts.value, model.value.district, model.value.district_code) : null))

/** Reads a list for the picked parent; an answer for an earlier parent is dropped. */
function follow<T>(list: keyof typeof busy, parent: () => string | null, target: Ref<T[]>, read: (code: string) => Promise<T[]>) {
  let latest = 0
  async function load() {
    const mine = ++latest
    const code = parent()
    target.value = []
    busy[list] = Boolean(code)
    if (!code) return
    try {
      const found = await read(code)
      if (mine === latest) target.value = found
    } catch {
      if (mine === latest) failed.value = true
    } finally {
      if (mine === latest) busy[list] = false
    }
  }
  watch(parent, load, { immediate: true })
  return load
}

async function loadProvinces() {
  busy.province = true
  try {
    provinces.value = await raLookupApi.provinces()
  } catch {
    failed.value = true
  } finally {
    busy.province = false
  }
}
onMounted(loadProvinces)
const loadRegencies = follow('city', () => provinceCode.value, regencies, raLookupApi.regencies)
const loadDistricts = follow('district', () => regencyCode.value, districts, raLookupApi.districts)
const loadVillages = follow('zip', () => districtCode.value, villages, raLookupApi.villages)

async function retry() {
  failed.value = false
  await loadProvinces()
  await Promise.all([loadRegencies(), loadDistricts(), loadVillages()])
}

// --- what is being loaded ------------------------------------------------------------------------

/** What each field waits for, in words; null when it doesn't. A saved place also waits for the
 *  lists above it, which tell its parent's code. */
const waiting = computed(() => {
  const { province, city, district } = model.value
  const cities = busy.city || Boolean(!provinceCode.value && city && busy.province)
  const areas = busy.district || Boolean(!regencyCode.value && district && (busy.province || busy.city))
  let zip: string | null = busy.zip ? `Loading zip codes of ${district}…` : null
  if (looking.value) zip = `Looking up zip code ${looking.value}…`
  return {
    province: busy.province ? 'Loading provinces…' : null,
    city: cities ? `Loading cities of ${province}…` : null,
    district: areas ? `Loading districts of ${city}…` : null,
    zip_code: zip,
  }
})
// Brief waits show no spinner (docs/design-system.md, "Loading states").
const slow = reactive({
  province: useDelayedLoading(() => waiting.value.province !== null),
  city: useDelayedLoading(() => waiting.value.city !== null),
  district: useDelayedLoading(() => waiting.value.district !== null),
  zip_code: useDelayedLoading(() => waiting.value.zip_code !== null),
})

// --- the three places --------------------------------------------------------------------------

function select(list: RaRegion[], name: string, code: string | null) {
  const items = list.map((item) => ({ label: item.name, value: item.id }))
  if (code && !items.some((item) => item.value === code)) items.unshift({ label: name, value: code })
  if (!code && name) items.unshift({ label: name, value: AS_TYPED })
  return { items, value: code ?? (name ? AS_TYPED : undefined) }
}

const fields = computed(() => {
  const { province, city, district } = model.value
  const unmatched = (list: RaRegion[], name: string, code: string | null) =>
    list.length && name && !code ? 'Pick it from the list.' : undefined
  return [
    {
      name: 'province' as const,
      label: 'Province',
      ...select(provinces.value, province, provinceCode.value),
      disabled: !provinces.value.length,
      placeholder: waiting.value.province ?? 'Choose the province',
      help: unmatched(provinces.value, province, provinceCode.value),
      empty: 'No provinces found.',
      search: { 'placeholder': 'Search…', 'aria-label': 'Search province' },
    },
    {
      name: 'city' as const,
      label: 'City',
      ...select(regencies.value, city, regencyCode.value),
      disabled: !provinceCode.value,
      placeholder: waiting.value.city ?? 'Choose the city',
      help: provinceCode.value ? unmatched(regencies.value, city, regencyCode.value) : 'Choose the province first.',
      empty: 'No cities found.',
      search: { 'placeholder': 'Search…', 'aria-label': 'Search city' },
    },
    {
      name: 'district' as const,
      label: 'District',
      ...select(districts.value, district, districtCode.value),
      disabled: !regencyCode.value,
      placeholder: waiting.value.district ?? 'Choose the district',
      help: regencyCode.value ? unmatched(districts.value, district, districtCode.value) : 'Choose the city first.',
      empty: 'No districts found.',
      search: { 'placeholder': 'Search…', 'aria-label': 'Search district' },
    },
  ]
})

/** A pick sets its name and code and clears the places after it. */
function pick(field: string, value: string | undefined) {
  if (!value || value === AS_TYPED) return
  const next = { ...model.value, province_code: provinceCode.value, regency_code: regencyCode.value, district_code: districtCode.value }
  const cleared = { district: '', district_code: null, zip_code: '' }
  const name = (list: RaRegion[]) => list.find((item) => item.id === value)?.name
  if (field === 'province' && value !== provinceCode.value) {
    Object.assign(next, cleared, { province: name(provinces.value), province_code: value, city: '', regency_code: null })
  } else if (field === 'city' && value !== regencyCode.value) {
    Object.assign(next, cleared, { city: name(regencies.value), regency_code: value })
  } else if (field === 'district' && value !== districtCode.value) {
    Object.assign(next, { district: name(districts.value), district_code: value, zip_code: '' })
  } else {
    return
  }
  choices.value = []
  zipNote.value = undefined
  model.value = next
}

// --- zip code ----------------------------------------------------------------------------------

const search = ref('')
const ZIP_SEARCH = { 'placeholder': 'Search or type five digits…', 'inputmode': 'numeric' as const, 'aria-label': 'Search zip code' }
/** The districts of a typed zip code that spans several, to pick from. */
const choices = ref<RaPostalVillage[]>([])
const zipNote = ref<string>()

const zipItems = computed(() => {
  const codes = new Map<string, string[]>()
  for (const village of villages.value) {
    if (!village.postal_code) continue
    codes.set(village.postal_code, [...codes.get(village.postal_code) ?? [], village.name])
  }
  const items: { label: string, value: string, description?: string }[] = [...codes]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([zip, names]) => ({ label: zip, value: zip, description: names.join(', ') }))
  const current = model.value.zip_code
  if (current && !codes.has(current)) items.unshift({ label: current, value: current })
  const typed = search.value.trim()
  if (/^\d{5}$/.test(typed) && !items.some((item) => item.value === typed)) {
    items.push({ label: `Use zip code ${typed}`, value: `${TYPED_ZIP}${typed}` })
  }
  return items
})

const zipHelp = computed(() => {
  if (zipNote.value) return zipNote.value
  if (!districtCode.value) return 'Type a zip code, or choose the district first.'
  const current = model.value.zip_code
  return current && villages.value.length && !villages.value.some((village) => village.postal_code === current)
    ? 'Pick it from the list.'
    : undefined
})

function place(village: RaPostalVillage, zip: string) {
  choices.value = []
  model.value = {
    province: village.province.name,
    province_code: village.province.id,
    city: village.regency.name,
    regency_code: village.regency.id,
    district: village.district.name,
    district_code: village.district.id,
    zip_code: zip,
  }
  emit('filled')
}

let asked = 0
async function lookUpZip(zip: string) {
  const mine = ++asked
  model.value = { ...model.value, zip_code: zip }
  looking.value = zip
  let found: RaPostalVillage[]
  try {
    found = await raLookupApi.postalCode(zip)
  } catch {
    if (mine === asked) failed.value = true
    return
  } finally {
    if (mine === asked) looking.value = null
  }
  if (mine !== asked || model.value.zip_code !== zip) return
  const perDistrict = [...new Map(found.map((village) => [village.district.id, village])).values()]
  if (!perDistrict.length) {
    zipNote.value = 'No area in the region list uses this zip code.'
  } else if (perDistrict.length === 1) {
    place(perDistrict[0]!, zip)
  } else if (!perDistrict.some((village) => village.district.id === districtCode.value)) {
    // Which district is it? Nothing is guessed.
    choices.value = perDistrict
    model.value = {
      province: '', province_code: null, city: '', regency_code: null, district: '', district_code: null, zip_code: zip,
    }
  }
}

function pickZip(value: string | undefined) {
  if (!value) return
  choices.value = []
  zipNote.value = undefined
  search.value = ''
  if (value.startsWith(TYPED_ZIP)) lookUpZip(value.slice(TYPED_ZIP.length))
  else model.value = { ...model.value, province_code: provinceCode.value, regency_code: regencyCode.value, district_code: districtCode.value, zip_code: value }
}

// --- typed, while the list can't be reached ------------------------------------------------------

const TEXT_FIELDS = [
  { name: 'province', label: 'Province', code: 'province_code', placeholder: 'e.g. DKI Jakarta' },
  { name: 'city', label: 'City', code: 'regency_code', placeholder: 'e.g. Jakarta Selatan' },
  { name: 'district', label: 'District', code: 'district_code', placeholder: 'e.g. Setiabudi' },
  { name: 'zip_code', label: 'Zip code', code: null, placeholder: 'e.g. 12920' },
] as const

/** A typed name is no longer the place its code names. */
function type(field: (typeof TEXT_FIELDS)[number], value: string | number) {
  model.value = { ...model.value, [field.name]: String(value), ...(field.code ? { [field.code]: null } : {}) }
}
</script>

<template>
  <template v-if="failed">
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1 sm:col-span-2">
      <p
        role="status"
        class="flex items-center gap-1.5 text-sm text-muted"
      >
        <UIcon
          name="i-lucide-cloud-off"
          class="size-4 shrink-0"
        />
        The region list can't be reached right now. Type the address instead.
      </p>
      <UButton
        color="neutral"
        variant="link"
        size="sm"
        label="Try again"
        class="px-0"
        @click="retry"
      />
    </div>
    <UFormField
      v-for="field in TEXT_FIELDS"
      :key="field.name"
      :label="field.label"
      :name="field.name"
      required
      eager-validation
    >
      <UInput
        :model-value="model[field.name]"
        :placeholder="field.placeholder"
        :inputmode="field.name === 'zip_code' ? 'numeric' : undefined"
        class="w-full"
        @update:model-value="(value: string | number) => type(field, value)"
      />
    </UFormField>
  </template>
  <template v-else>
    <UFormField
      v-for="field in fields"
      :key="field.name"
      :label="field.label"
      :name="field.name"
      :help="slow[field.name] ? waiting[field.name] ?? undefined : field.help"
      required
    >
      <USelectMenu
        :model-value="field.value"
        :items="field.items"
        value-key="value"
        :disabled="field.disabled"
        :loading="slow[field.name]"
        :placeholder="field.placeholder"
        :search-input="field.search"
        :aria-label="field.label"
        class="w-full"
        @update:model-value="(value: string | undefined) => pick(field.name, value)"
      >
        <template #empty="{ searchTerm }">
          <LoadingStatus
            v-if="waiting[field.name]"
            class="justify-center"
          >
            {{ waiting[field.name] }}
          </LoadingStatus>
          <template v-else>
            {{ searchTerm ? `No match for “${searchTerm}”.` : field.empty }}
          </template>
        </template>
        <!-- A saved place is listed while its list is still on the way. -->
        <template
          v-if="waiting[field.name] && field.items.length"
          #content-bottom
        >
          <LoadingStatus class="border-t border-default px-2.5 py-1.5 text-xs text-muted">
            {{ waiting[field.name] }}
          </LoadingStatus>
        </template>
      </USelectMenu>
      <template
        v-if="slow[field.name]"
        #help
      >
        <LoadingStatus>{{ waiting[field.name] }}</LoadingStatus>
      </template>
    </UFormField>
    <UFormField
      label="Zip code"
      name="zip_code"
      :help="slow.zip_code ? waiting.zip_code ?? undefined : zipHelp"
      required
    >
      <USelectMenu
        v-model:search-term="search"
        :model-value="model.zip_code || undefined"
        :items="zipItems"
        value-key="value"
        :filter-fields="['label', 'description']"
        :loading="slow.zip_code"
        :placeholder="districtCode ? 'Choose the zip code' : 'Type a zip code'"
        :search-input="ZIP_SEARCH"
        aria-label="Zip code"
        class="w-full"
        @update:model-value="pickZip"
      >
        <template #empty="{ searchTerm }">
          <LoadingStatus
            v-if="waiting.zip_code"
            class="justify-center"
          >
            {{ waiting.zip_code }}
          </LoadingStatus>
          <template v-else-if="!districtCode">
            Type all five digits to look up a zip code.
          </template>
          <template v-else>
            {{ searchTerm ? `No match for “${searchTerm}”.` : 'No zip codes found.' }}
          </template>
        </template>
        <template
          v-if="waiting.zip_code && zipItems.length"
          #content-bottom
        >
          <LoadingStatus class="border-t border-default px-2.5 py-1.5 text-xs text-muted">
            {{ waiting.zip_code }}
          </LoadingStatus>
        </template>
      </USelectMenu>
      <template
        v-if="slow.zip_code"
        #help
      >
        <LoadingStatus>{{ waiting.zip_code }}</LoadingStatus>
      </template>
    </UFormField>
    <div
      v-if="choices.length"
      class="space-y-2 sm:col-span-2"
    >
      <p
        role="status"
        class="text-sm text-default"
      >
        Zip code {{ model.zip_code }} covers several districts. Pick one.
      </p>
      <div class="flex flex-wrap gap-2">
        <UButton
          v-for="choice in choices"
          :key="choice.district.id"
          color="neutral"
          variant="outline"
          size="sm"
          :label="`${choice.district.name}, ${choice.regency.name}, ${choice.province.name}`"
          @click="place(choice, model.zip_code)"
        />
      </div>
    </div>
  </template>
</template>

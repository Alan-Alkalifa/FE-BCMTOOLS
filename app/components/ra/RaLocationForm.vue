<script setup lang="ts">
import type { FormError } from '@nuxt/ui'
import { z } from 'zod'
import type { RaLocationDetail, RaOrgValues } from '~/composables/useRa'
import type { RaHeadOfficeOrg } from '~/composables/useRaLookups'
import type { RaAddress } from '~/components/ra/RaAddressFields.vue'

/**
 * Building Data Entry: a head office building or a branch. The type is picked in the form
 * (`v-model:kind`, fixed when the link gives it, read-only once saved), with the description
 * RA configuration gives each type.
 *
 * Both have a Region Description (the building's own words) and a Region (a Sub Directorate):
 * - a branch's Region and Area (Group) come from the region directory (the DataRegion sheet;
 *   LDAP in production), with their heads shown;
 * - a head office building's Region and Group come from the organization structure (Master
 *   data > Organization structure).
 * While that source is empty there is no Region field: the Sub Directorate and Group are picked
 * in Organization (a branch's region and area then follow them).
 *
 * Its organization (the card on the right), as SCCA's application owner: Directorate, Sub
 * Directorate, Group and Organization level. With a Region source, the first three follow the
 * region and are read-only (a head office region that is in more than one Directorate asks
 * which). A new head office building starts with the signed-in user's own. Monitoring filters
 * by them and the access scope opens a location to the users of its directorate. Division and
 * Department are no longer asked; a saved value is kept.
 *
 * Province, City, District and Zip code are picked from the region list (RaAddressFields).
 *
 * "Hyspace Available?" (Yes or No): with Yes, the Hyspace floor and Hyspace Capacity are asked
 * and required; with No they are cleared.
 */
const props = withDefaults(defineProps<{
  location?: RaLocationDetail
  cancelTo?: string
  /** The type can't be changed (given by the link, or a saved building). */
  kindLocked?: boolean
  /** Not saved here: the page collects the fields (`collect`) and saves them with the rest. */
  draft?: boolean
}>(), {
  location: undefined,
  cancelTo: undefined,
  kindLocked: false,
  draft: false,
})
const emit = defineEmits<{ saved: [location: RaLocationDetail] }>()
const kind = defineModel<RaKind | undefined>('kind')

const ra = useRaModule()
const toast = useToast()
const form = useTemplateRef('form')
const dirty = useRaDirty()
const formError = ref<string | null>(null)
const snapshot = ref('')

const { data: buildingTypes } = useRaBuildingTypes()
const typeItems = computed(() => (buildingTypes.value?.items ?? [
  { kind: 'head_office' as const, label: 'Head office building', description: null },
  { kind: 'branch' as const, label: 'Branch', description: null },
]).map((item) => ({ label: item.label, value: item.kind })))
const typeHint = computed(() =>
  buildingTypes.value?.items.find((item) => item.kind === ra.value.kind)?.description
  ?? (ra.value.kind === 'branch'
    ? 'The branch that is assessed each RA cycle.'
    : 'The building or work location that is assessed each RA cycle.'))
const typeModel = computed<RaKind>({
  get: () => kind.value ?? ra.value.kind,
  set: (value) => {
    kind.value = value
  },
})

const { data: directory } = useRaRegionDirectory()
const isBranch = computed(() => ra.value.kind === 'branch')
const regionList = computed(() => directory.value?.items ?? [])
/** Pick the region from the directory once it has regions; while it has none, a branch's Sub
 *  Directorate and Group are picked in Organization. */
const fromDirectory = computed(() => regionList.value.length > 0)

// A head office building's Region and Group: the Sub Directorates and Groups of the organization
// structure. Empty (none yet, or a backend without it): picked in Organization, as before.
const { data: structure, status: structureStatus } = useFetch<RaHeadOfficeOrg>('/api/ra/org-options', {
  key: 'ra-head-office-org',
  default: () => ({ sub_directorates: [], directorates: [], groups: [] }),
})
const fromStructure = computed(() => !isBranch.value && (structure.value?.sub_directorates.length ?? 0) > 0)

const schema = computed(() => z.object({
  name: z.string().trim().min(1, ra.value.kind === 'branch' ? 'Enter the branch name.' : 'Enter the building name.'),
  address: z.string().trim().min(1, 'Enter the address.'),
  province: z.string().trim().min(1, 'Enter the province.'),
  city: z.string().trim().min(1, 'Enter the city.'),
  district: z.string().trim().min(1, 'Enter the district.'),
  zip_code: z.string().trim().min(1, 'Enter the zip code.').max(10, 'At most 10 characters.').regex(/^[0-9A-Za-z -]*$/, 'Use digits and letters only.'),
  onsite_capacity: z.number().int('Enter a whole number.').min(0, 'Enter 0 or more.').max(100000, 'At most 100,000.').nullish(),
  hyspace_available: z.boolean(),
  // The floor after the fixed "Lantai" (its length is checked below, with the stored text).
  hyspace_floor: z.string().trim(),
  hyspace_capacity: z.number().int('Enter a whole number.').max(100000, 'At most 100,000.').nullish(),
  is_active: z.boolean(),
  region: z.string(),
  area: z.string(),
  region_description: z.string().trim().max(255, 'At most 255 characters.'),
  directorate: z.string(),
  sub_directorate: z.string(),
  org_group: z.string(),
  org_level: z.string(),
  province_code: z.string().nullable(),
  regency_code: z.string().nullable(),
  district_code: z.string().nullable(),
}).superRefine((value, context) => {
  if (value.hyspace_available) {
    const floor = raHyspaceFloorStored(value.hyspace_floor)
    if (!floor) context.addIssue({ code: 'custom', path: ['hyspace_floor'], message: 'Enter the Hyspace floor.' })
    // The stored text, "Lantai " included, is at most 32 characters.
    else if (floor.length > RA_HYSPACE_FLOOR_LIMIT) context.addIssue({ code: 'custom', path: ['hyspace_floor'], message: `At most ${RA_HYSPACE_FLOOR_LIMIT} characters with "${RA_HYSPACE_FLOOR_WORD} " in front.` })
    if (!value.hyspace_capacity || value.hyspace_capacity < 1) context.addIssue({ code: 'custom', path: ['hyspace_capacity'], message: 'Enter the Hyspace capacity, 1 or more.' })
  }
  if (ambiguous.value && !value.directorate) {
    context.addIssue({ code: 'custom', path: ['directorate'], message: 'Choose the directorate.' })
  }
  if (!isBranch.value || !fromDirectory.value) return
  const region = regionList.value.find((item) => item.region === value.region)
  if (!region) {
    context.addIssue({ code: 'custom', path: ['region'], message: 'Choose the region.' })
  } else if (region.areas.length && !region.areas.some((item) => raNetworkAreaName(item) === value.area)) {
    context.addIssue({ code: 'custom', path: ['area'], message: 'Choose the area.' })
  }
}))
type State = z.infer<typeof schema.value>

function fromLocation(location?: RaLocationDetail): State {
  return {
    name: location?.name ?? '',
    address: location?.address ?? '',
    province: location?.province ?? '',
    city: location?.city ?? '',
    district: location?.district ?? '',
    zip_code: location?.zip_code ?? '',
    province_code: location?.province_code ?? null,
    regency_code: location?.regency_code ?? null,
    district_code: location?.district_code ?? null,
    // 0 until someone says: a new building starts at 0.
    onsite_capacity: location?.onsite_capacity ?? 0,
    hyspace_available: location?.hyspace_available ?? false,
    // Shown after the fixed "Lantai": "Lantai 12" is 12.
    hyspace_floor: raHyspaceFloorShown(location?.hyspace_floor),
    hyspace_capacity: location?.hyspace_capacity ?? null,
    region: location?.region ?? '',
    area: location?.area ?? '',
    region_description: location?.region_description ?? '',
    directorate: location?.directorate ?? '',
    sub_directorate: location?.sub_directorate ?? '',
    org_group: location?.org_group ?? '',
    org_level: location?.org_level ?? '',
    // Cleared while its deactivation waits for approval; ticking it again withdraws that. A new
    // building waiting for approval isn't active yet: approving it ticks it.
    is_active: (location?.is_active ?? true) && location?.approval?.action !== 'deactivate' && !isNewAndWaiting(location),
  }
}

/** A new building waiting for approval: Active stays unticked (and locked) until the building
 *  approver signs its RA or someone approves it on the building page. */
function isNewAndWaiting(location?: RaLocationDetail | null) {
  return location?.approval?.status === 'pending' && location.approval.action !== 'deactivate'
}
const waitingApproval = computed(() => isNewAndWaiting(props.location))

const state = reactive<State>(fromLocation(props.location))
/** "Hyspace Available?" as Yes or No. */
const hyspaceModel = computed<'yes' | 'no'>({
  get: () => (state.hyspace_available ? 'yes' : 'no'),
  set: (value) => {
    state.hyspace_available = value === 'yes'
  },
})

// --- Organization ------------------------------------------------------------------------------

type OrgField = 'directorate' | 'sub_directorate' | 'org_group' | 'org_level'
const ORG_FIELDS: { key: OrgField, label: string, list: keyof RaOrgValues }[] = [
  { key: 'directorate', label: 'Directorate', list: 'directorates' },
  { key: 'sub_directorate', label: 'Sub Directorate', list: 'sub_directorates' },
  { key: 'org_group', label: 'Group', list: 'groups' },
  { key: 'org_level', label: 'Organization level', list: 'levels' },
]
const { data: orgValues } = useRaOrgValues()
const { data: profile } = useProfile()
/** A saved value stays listed (first) even if its source no longer has it. */
function withCurrent(list: string[], current: string) {
  return current && !list.includes(current) ? [current, ...list] : [...list]
}
/** The values to pick from: the user master's, or a head office region's directorates. */
function orgItems(field: (typeof ORG_FIELDS)[number]) {
  const list = field.key === 'directorate' && ambiguous.value
    ? officeRegion.value!.directorates
    : orgValues.value?.[field.list] ?? []
  return withCurrent(list, state[field.key])
}
/** With a Region source, the Directorate, Sub Directorate (the region) and Group follow the
 *  region; without one they are picked here. */
function orgLocked(key: OrgField) {
  if (key === 'org_level') return false
  if (isBranch.value) return fromDirectory.value
  return fromStructure.value && !(key === 'directorate' && ambiguous.value)
}
function orgHelp(key: OrgField) {
  if (!isBranch.value) {
    if (!fromStructure.value || key === 'org_level') return undefined
    return orgLocked(key) ? 'From the region.' : 'This region is in more than one directorate. Pick one.'
  }
  if (key === 'sub_directorate') return 'The branch\'s region.'
  if (key === 'org_group') return 'The branch\'s area.'
  if (key === 'directorate' && orgLocked(key)) return 'From the region directory.'
  return undefined
}
function orgValue(key: OrgField) {
  if (isBranch.value && key === 'sub_directorate') return state.region
  if (isBranch.value && key === 'org_group') return state.area
  if (isBranch.value && key === 'directorate' && fromDirectory.value) return pickedRegion.value?.directorate ?? state.directorate
  return state[key]
}
// --- A head office building's region ---------------------------------------------------------

/** Each region's directorates and groups, read once. */
const officeRegions = reactive<Record<string, RaHeadOfficeOrg>>({})
const officeReading = reactive<Record<string, boolean>>({})
async function readOfficeRegion(region: string) {
  if (region && !officeRegions[region]) {
    officeReading[region] = true
    try {
      officeRegions[region] = await raLookupApi.headOfficeOrg(region)
    } catch {
      // The saved values stay; picking the region again asks again.
    } finally {
      officeReading[region] = false
    }
  }
  return officeRegions[region]
}
const officeRegion = computed(() => (fromStructure.value ? officeRegions[state.sub_directorate] : undefined))
const ambiguous = computed(() => (officeRegion.value?.directorates.length ?? 0) > 1)
watch([() => state.sub_directorate, fromStructure], ([region, used]) => {
  if (used) readOfficeRegion(region)
}, { immediate: true })

const officeRegionItems = computed(() => withCurrent(structure.value?.sub_directorates ?? [], state.sub_directorate))
const officeGroupItems = computed(() => withCurrent(officeRegion.value?.groups ?? [], state.org_group))
const officeGroupWaiting = computed(() =>
  officeReading[state.sub_directorate] ? `Loading groups of ${state.sub_directorate}…` : null)
const officeGroupSlow = useDelayedLoading(() => officeGroupWaiting.value !== null)
const officeGroupHelp = computed(() => {
  if (!state.sub_directorate) return 'Choose the region first.'
  return officeRegion.value && !officeRegion.value.groups.length ? 'This region has no groups.' : undefined
})

/** A new region: its group is picked again, and its directorate follows (kept when the region
 *  is also in it, chosen by the user when it is in several). */
async function pickOfficeRegion(value: string | null | undefined) {
  const region = value ?? ''
  if (region === state.sub_directorate) return
  const before = state.directorate
  Object.assign(state, { sub_directorate: region, org_group: '', directorate: '' })
  const found = await readOfficeRegion(region)
  if (!found || state.sub_directorate !== region) return
  if (found.directorates.includes(before)) state.directorate = before
  else if (found.directorates.length === 1) state.directorate = found.directorates[0]!
}

/** The address fields as one value, for the region list. */
const address = computed<RaAddress>({
  get: () => ({
    province: state.province,
    city: state.city,
    district: state.district,
    zip_code: state.zip_code,
    province_code: state.province_code,
    regency_code: state.regency_code,
    district_code: state.district_code,
  }),
  set: (value) => Object.assign(state, value),
})

const regionItems = computed(() => {
  const items = regionList.value.map((item) => ({
    label: item.region,
    value: item.region,
  }))
  // A branch saved before the directory keeps its region until it is changed.
  if (state.region && !items.some((item) => item.value === state.region)) {
    items.unshift({ label: state.region, value: state.region })
  }
  return items
})
const pickedRegion = computed(() => regionList.value.find((item) => item.region === state.region) ?? null)
const areaItems = computed(() => (pickedRegion.value?.areas ?? []).flatMap((item) => {
  const name = raNetworkAreaName(item)
  return name
    ? [{ label: name, value: name, description: raNetworkAreaDescription(item) }]
    : []
}))
/** A new region keeps the area only if it is one of its own. */
watch(() => state.region, () => {
  if (fromDirectory.value && !areaItems.value.some((item) => item.value === state.area)) state.area = ''
})

function reset(location?: RaLocationDetail) {
  Object.assign(state, fromLocation(location))
  snapshot.value = JSON.stringify(state)
  if (dirty) dirty.value = false
}

watch(() => props.location, (location) => reset(location), { immediate: true })
watch(state, () => {
  if (dirty) dirty.value = JSON.stringify(state) !== snapshot.value
}, { deep: true })

/** A new head office building starts with the signed-in user's organization: their Sub
 *  Directorate as the region and their Group, when the structure has them. */
watch([() => profile.value, structureStatus, isBranch], async ([me, status]) => {
  if (props.location || isBranch.value || !me || status === 'idle' || status === 'pending') return
  const region = me.sub_directorate ?? ''
  const found = fromStructure.value && structure.value!.sub_directorates.includes(region)
    ? await readOfficeRegion(region)
    : undefined
  if (isBranch.value) return
  // Defaults are not the user's own changes.
  const untouched = JSON.stringify(state) === snapshot.value
  if (!fromStructure.value) {
    for (const key of ['directorate', 'sub_directorate', 'org_group'] as const) {
      if (!state[key]) state[key] = me[key] ?? ''
    }
  } else if (!state.sub_directorate && !state.org_group) {
    const own = me.directorate ?? ''
    if (found) {
      const group = me.org_group ?? ''
      Object.assign(state, {
        sub_directorate: region,
        org_group: found.groups.includes(group) ? group : '',
        directorate: found.directorates.includes(own) ? own : found.directorates.length === 1 ? found.directorates[0] : '',
      })
    } else if (!state.directorate) {
      state.directorate = own
    }
  }
  if (untouched) {
    snapshot.value = JSON.stringify(state)
    if (dirty) dirty.value = false
  }
}, { immediate: true })

/** Places filled from a zip code drop their "Enter the …" messages. */
function clearAddressErrors() {
  for (const name of ['province', 'city', 'district', 'zip_code'] as const) form.value?.clear(name)
}

function payload() {
  const { region, area, directorate, sub_directorate: subDirectorate, org_group: orgGroup, region_description: regionDescription, is_active: isActive, province_code: provinceCode, regency_code: regencyCode, district_code: districtCode, ...fields } = state
  const branchRegion = isBranch.value && fromDirectory.value
  return blankToNull({
    ...fields,
    // Locked while a new building waits for approval: approving it makes it active.
    ...(waitingApproval.value ? {} : { is_active: isActive }),
    name: state.name.trim(),
    // Never empty: cleared, the capacity is 0.
    onsite_capacity: state.onsite_capacity ?? 0,
    // Without a Hyspace its floor and capacity are cleared; the floor is saved as "Lantai 12".
    hyspace_floor: state.hyspace_available ? raHyspaceFloorStored(state.hyspace_floor) : null,
    hyspace_capacity: state.hyspace_available ? state.hyspace_capacity ?? null : null,
    // With the region directory, a branch sends its region and area: its Sub Directorate and
    // Group follow them and its Directorate comes from there (the backend sets them). Without
    // it, the Sub Directorate and Group are sent and the region and area follow them.
    ...(branchRegion ? { region: region.trim(), area: area.trim() } : { sub_directorate: subDirectorate, org_group: orgGroup, directorate }),
    // The building's own words for its region.
    region_description: regionDescription.trim(),
    // Only the codes picked: without one, the backend drops the code of a renamed place.
    ...(provinceCode ? { province_code: provinceCode } : {}),
    ...(regencyCode ? { regency_code: regencyCode } : {}),
    ...(districtCode ? { district_code: districtCode } : {}),
  })
}

/** The new building's fields, or null when some need attention (the messages show). */
async function collect() {
  formError.value = null
  if (!(await form.value?.validate({ silent: true }))) return null
  return { ...payload(), kind: ra.value.kind }
}
defineExpose({ collect, state, setErrors: (errors: FormError[]) => form.value?.setErrors(errors) })

async function onSubmit() {
  formError.value = null
  try {
    const body = payload()
    const saved = props.location
      ? await raApi.updateLocation(props.location.id, body)
      : await raApi.createLocation({ ...body, kind: ra.value.kind })
    reset(saved)
    const noun = ra.value.location.single
    // A new building, and making one inactive, wait for someone else's approval.
    const asked = saved.approval?.status === 'pending' && saved.approval.action === 'deactivate' && props.location?.approval?.action !== 'deactivate'
    toast.add({
      title: props.location ? (asked ? `${noun} saved. Making it inactive waits for approval` : `${noun} saved`) : `${noun} added. It waits for approval`,
      color: 'success',
      icon: 'i-lucide-circle-check',
    })
    emit('saved', saved)
  } catch (error) {
    form.value?.setErrors(apiFieldErrors(error))
    formError.value = apiErrorMessage(error)
  }
}
</script>

<template>
  <UForm
    ref="form"
    :schema="schema"
    :state="state"
    class="space-y-6"
    @submit="onSubmit"
  >
    <UAlert
      v-if="formError"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="`Couldn't save the ${ra.location.lower}`"
      :description="formError"
    />

    <!-- The location on the left, its organization on the right; stacked when the form is
         narrow (a phone, or beside the Assessments card on a location's Details tab). -->
    <div class="@container">
      <div class="grid items-start gap-6 @3xl:grid-cols-3">
        <UCard class="@3xl:col-span-2">
          <template #header>
            <h2 class="text-lg font-semibold">
              Building Data
            </h2>
          </template>
          <div class="space-y-4">
            <UFormField
              label="Type of building"
              required
            >
              <USelect
                v-model="typeModel"
                :items="typeItems"
                :disabled="kindLocked || Boolean(location)"
                aria-label="Type of building"
                class="w-full sm:w-72"
              />
              <template #help>
                <span
                  class="whitespace-pre-line"
                  data-testid="building-type-hint"
                >{{ typeHint }}</span>
              </template>
            </UFormField>
            <UFormField
              :label="ra.kind === 'branch' ? 'Branch name' : 'Building name'"
              name="name"
              required
              eager-validation
            >
              <UInput
                v-model="state.name"
                :placeholder="ra.kind === 'branch' ? 'e.g. KCP Bogor Pajajaran' : 'e.g. Griya CIMB Niaga 2'"
                class="w-full"
              />
            </UFormField>
            <UFormField
              label="Region Description"
              name="region_description"
              :help="isBranch ? 'In the branch\'s own words, e.g. as the Cabang workbook names its region. Optional.' : 'In the building\'s own words. Optional.'"
            >
              <UInput
                v-model="state.region_description"
                :placeholder="isBranch ? 'e.g. Region Jabar, Bandung Raya' : undefined"
                class="w-full"
              />
            </UFormField>
            <!-- A branch's place in the Network organisation (the region directory; LDAP in
                 production): Region = Sub Directorate, Area = Group. Without it, they are picked
                 in Organization. -->
            <template v-if="isBranch && fromDirectory">
              <div class="space-y-4">
                <UFormField
                  label="Region (Sub-directorate)"
                  name="region"
                  required
                  help="The Sub Directorate of Network & Digital Banking."
                >
                  <USelectMenu
                    v-model="state.region"
                    value-key="value"
                    :items="regionItems"
                    placeholder="Choose the region"
                    class="w-full"
                    aria-label="Region"
                  />
                </UFormField>
                <UFormField
                  label="Area (Group)"
                  name="area"
                  :required="areaItems.length > 0"
                  :help="state.region ? (areaItems.length ? 'The Group within the region.' : 'This region has no areas.') : 'Choose the region first.'"
                >
                  <USelectMenu
                    v-model="state.area"
                    value-key="value"
                    :items="areaItems"
                    :disabled="!areaItems.length"
                    placeholder="Choose the area"
                    class="w-full"
                    aria-label="Area"
                  />
                </UFormField>
              </div>
            </template>
            <!-- A head office building's place in the organization structure: Region = Sub
                 Directorate, then its Group. -->
            <template v-else-if="fromStructure">
              <div class="space-y-4">
                <UFormField
                  label="Region (Sub-directorate)"
                  name="sub_directorate"
                >
                  <USelectMenu
                    :model-value="state.sub_directorate || undefined"
                    :items="officeRegionItems"
                    :clear="Boolean(state.sub_directorate)"
                    placeholder="Choose the region"
                    class="w-full"
                    aria-label="Region"
                    @update:model-value="pickOfficeRegion"
                    @clear="pickOfficeRegion(undefined)"
                  />
                </UFormField>
                <UFormField
                  label="Group"
                  name="org_group"
                  :help="officeGroupSlow ? officeGroupWaiting ?? undefined : officeGroupHelp"
                >
                  <USelectMenu
                    :model-value="state.org_group || undefined"
                    :items="officeGroupItems"
                    :disabled="!state.sub_directorate || !officeGroupItems.length"
                    :loading="officeGroupSlow"
                    :placeholder="officeGroupWaiting ?? 'Choose the group'"
                    class="w-full"
                    aria-label="Group of the region"
                    @update:model-value="(value: string | null | undefined) => (state.org_group = value ?? '')"
                  />
                  <template
                    v-if="officeGroupSlow"
                    #help
                  >
                    <LoadingStatus>{{ officeGroupWaiting }}</LoadingStatus>
                  </template>
                </UFormField>
              </div>
            </template>
            <UFormField
              label="Address"
              name="address"
              required
              eager-validation
            >
              <UTextarea
                v-model="state.address"
                :rows="3"
                autoresize
                class="w-full"
              />
            </UFormField>
            <div class="grid items-start gap-4 sm:grid-cols-2">
              <RaAddressFields
                v-model="address"
                @filled="clearAddressErrors"
              />
              <UFormField
                label="On-site capacity"
                name="onsite_capacity"
                help="How many people the building can hold on site."
              >
                <UInputNumber
                  v-model="state.onsite_capacity"
                  :min="0"
                  :max="100000"
                  :step="1"
                  placeholder="0"
                  class="w-full"
                />
              </UFormField>
              <UFormField
                label="Hyspace Available?"
                name="hyspace_available"
                class="sm:col-span-2"
              >
                <USelect
                  v-model="hyspaceModel"
                  :items="[{ label: 'Yes', value: 'yes' }, { label: 'No', value: 'no' }]"
                  aria-label="Hyspace Available?"
                  class="w-full sm:w-72"
                />
              </UFormField>
              <template v-if="state.hyspace_available">
                <UFormField
                  label="Hyspace floor"
                  name="hyspace_floor"
                  required
                  help="The floor, e.g. 12 or B1."
                >
                  <!-- "Lantai" is fixed text inside the field: only the floor is typed. -->
                  <UInput
                    v-model="state.hyspace_floor"
                    placeholder="12"
                    :maxlength="32"
                    :ui="{ base: 'ps-17', leading: 'pointer-events-none' }"
                    class="w-full"
                  >
                    <template #leading>
                      <span
                        class="text-sm text-muted"
                        data-testid="hyspace-floor-prefix"
                      >{{ RA_HYSPACE_FLOOR_WORD }}</span>
                    </template>
                  </UInput>
                </UFormField>
                <UFormField
                  label="Hyspace Capacity"
                  name="hyspace_capacity"
                  required
                >
                  <UInputNumber
                    v-model="state.hyspace_capacity"
                    :min="1"
                    :max="100000"
                    :step="1"
                    placeholder="e.g. 40"
                    class="w-full"
                  />
                </UFormField>
              </template>
            </div>
            <UFormField
              v-if="location"
              name="is_active"
              :help="waitingApproval
                ? `A new ${ra.location.lower} becomes active once it is approved: when the building approver signs its RA, or someone approves it on this page.`
                : `Inactive ${ra.location.lowerPlural} can't get new assessments but keep their history. Making it inactive waits for someone else's approval.`"
            >
              <UCheckbox
                v-model="state.is_active"
                label="Active"
                :disabled="waitingApproval"
              />
            </UFormField>
          </div>
        </UCard>

        <UCard>
          <template #header>
            <h2 class="text-lg font-semibold">
              Organization
            </h2>
            <p class="text-sm text-muted">
              Who the {{ ra.location.lower }} belongs to, as the user master names it. Monitoring filters by it, and the access scope opens the {{ ra.location.lower }} to the users of its directorate.
            </p>
          </template>
          <div class="space-y-4">
            <UFormField
              v-for="field in ORG_FIELDS"
              :key="field.key"
              :label="field.label"
              :name="field.key"
              :help="orgHelp(field.key)"
            >
              <UInput
                v-if="orgLocked(field.key)"
                :model-value="orgValue(field.key)"
                disabled
                class="w-full"
                :aria-label="field.label"
              />
              <USelectMenu
                v-else
                v-model="state[field.key]"
                :items="orgItems(field)"
                :create-item="!(field.key === 'directorate' && ambiguous)"
                :placeholder="`Choose the ${field.label.toLowerCase()}`"
                class="w-full"
                :aria-label="field.label"
                @create="(item: string) => (state[field.key] = item)"
              />
            </UFormField>
          </div>
        </UCard>
      </div>
    </div>

    <div
      v-if="!draft"
      class="flex justify-end gap-2"
    >
      <UButton
        v-if="!location"
        :to="cancelTo ?? MASTER_BUILDINGS_PATH"
        color="neutral"
        variant="outline"
        label="Cancel"
      />
      <UButton
        type="submit"
        :label="location ? `Save ${ra.location.lower}` : `Add ${ra.location.lower}`"
        loading-auto
      />
    </div>
  </UForm>
</template>

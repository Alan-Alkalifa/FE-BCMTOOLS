<script setup lang="ts">
import type { FormError } from '@nuxt/ui'
import { z } from 'zod'
import type { RaLocationDetail } from '~/composables/useRa'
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
 * Its organization, as SCCA's application owner, always in this order: Directorate, Sub
 * Directorate (its region) and Group (its area) (RaOrganizationFields). A head office building
 * picks them from the organization structure, each narrowing the next; a branch's follow its
 * region and area and are read-only. A new head office building starts with the signed-in
 * user's own. Monitoring filters by them and the access scope opens a location to the users of
 * its directorate. Organization level, Division and Department are no longer asked; a saved
 * value is kept.
 *
 * `embedded`: inside the RA's Building details card (no cards, buttons or type), as two groups
 * with a small heading each, Organization and Building; the RA's Save collects and saves it.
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
  /** Inside the RA's Building details card: groups, no cards or buttons (see above). */
  embedded?: boolean
  /** Embedded: a selector to put the Building group in (the RA's Details card puts it above the
   *  previous final ratings); without it the group follows Organization. */
  buildingTarget?: string
  /** Embedded, a new building: a selector for the name field, which then sits beside the code. */
  nameTarget?: string
  /** The name shows elsewhere (the RA's Building name): not asked here. */
  hideName?: boolean
}>(), {
  location: undefined,
  cancelTo: undefined,
  kindLocked: false,
  draft: false,
  embedded: false,
  hideName: false,
})
const emit = defineEmits<{ saved: [location: RaLocationDetail] }>()
const kind = defineModel<RaKind | undefined>('kind')

const ra = useRaModule()
const toast = useToast()
const UCard = resolveComponent('UCard')
const form = useTemplateRef('form')
// Embedded, the RA's form owns the page's unsaved-changes flag: this one says its own (`changed`).
const dirty = props.embedded ? ref(false) : useRaDirty()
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

/** Embedded in the RA of a saved building: its name and address are Master building's, shown
 *  read-only on the RA and neither asked nor sent here. */
const addressHidden = computed(() => props.embedded && Boolean(props.location))
const required = (message: string) => (addressHidden.value ? z.string() : z.string().trim().min(1, message))

const schema = computed(() => z.object({
  name: required(ra.value.kind === 'branch' ? 'Enter the branch name.' : 'Enter the building name.'),
  address: required('Enter the address.'),
  province: required('Enter the province.'),
  city: required('Enter the city.'),
  district: required('Enter the district.'),
  zip_code: addressHidden.value
    ? z.string()
    : z.string().trim().min(1, 'Enter the zip code.').max(10, 'At most 10 characters.').regex(/^[0-9A-Za-z -]*$/, 'Use digits and letters only.'),
  onsite_capacity: z.number().int('Enter a whole number.').min(0, 'Enter 0 or more.').max(100000, 'At most 100,000.').nullish(),
  // Evacuees from other buildings it can receive: 0 (it receives nobody) when left empty.
  evacuee_allowance: z.number().int('Enter a whole number.').min(0, 'Enter 0 or more.').max(100000, 'At most 100,000.').nullish(),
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
  province_code: z.string().nullable(),
  regency_code: z.string().nullable(),
  district_code: z.string().nullable(),
}).superRefine((value, context) => {
  // Never more than the on-site capacity, once that is set (above 0), as the API checks.
  if (value.evacuee_allowance != null && value.onsite_capacity && value.evacuee_allowance > value.onsite_capacity) {
    context.addIssue({ code: 'custom', path: ['evacuee_allowance'], message: `Can't be more than the on-site capacity (${formatNumber(value.onsite_capacity, 0)}).` })
  }
  if (value.hyspace_available) {
    const floor = raHyspaceFloorStored(value.hyspace_floor)
    if (!floor) context.addIssue({ code: 'custom', path: ['hyspace_floor'], message: 'Enter the Hyspace floor.' })
    // The stored text, "Lantai " included, is at most 32 characters.
    else if (floor.length > RA_HYSPACE_FLOOR_LIMIT) context.addIssue({ code: 'custom', path: ['hyspace_floor'], message: `At most ${RA_HYSPACE_FLOOR_LIMIT} characters with "${RA_HYSPACE_FLOOR_WORD} " in front.` })
    if (!value.hyspace_capacity || value.hyspace_capacity < 1) context.addIssue({ code: 'custom', path: ['hyspace_capacity'], message: 'Enter the Hyspace capacity, 1 or more.' })
  }
  // A head office building says its Directorate, Sub Directorate (its region) and, when that
  // has groups, its Group; a saved value no longer in the structure is chosen again.
  if (!isBranch.value) {
    if (!value.directorate && org.fromStructure.value) {
      context.addIssue({ code: 'custom', path: ['directorate'], message: 'Choose the directorate.' })
    }
    if (!value.sub_directorate) {
      context.addIssue({ code: 'custom', path: ['sub_directorate'], message: 'Choose the Sub Directorate.' })
    }
    if (!value.org_group && org.groupRequired.value) {
      context.addIssue({ code: 'custom', path: ['org_group'], message: 'Choose the group.' })
    }
    for (const [key, message] of Object.entries(org.stale.value)) {
      context.addIssue({ code: 'custom', path: [key], message })
    }
    return
  }
  if (!fromDirectory.value) return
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
    evacuee_allowance: location?.evacuee_allowance ?? 0,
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

const { data: profile } = useProfile()
const org = useRaOfficeRegion(state, () => !isBranch.value)
const { structureStatus } = org
/** A branch with the region directory: its organization follows its region and area. */
const branchOrg = computed(() => (isBranch.value && fromDirectory.value
  ? {
      directorate: pickedRegion.value?.directorate ?? state.directorate,
      sub_directorate: state.region,
      org_group: state.area,
    }
  : null))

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

/** A new head office building starts with the signed-in user's organization, as far as the
 *  structure has it (without the structure, their own values). */
watch([() => profile.value, structureStatus, isBranch], async ([me, status]) => {
  if (props.location || isBranch.value || !me || status === 'idle' || status === 'pending') return
  // Defaults are not the user's own changes.
  const untouched = JSON.stringify(state) === snapshot.value
  if (org.fromStructure.value) {
    await org.prefill({ directorate: me.directorate ?? '', sub_directorate: me.sub_directorate ?? '', org_group: me.org_group ?? '' })
  } else {
    for (const key of ['directorate', 'sub_directorate', 'org_group'] as const) {
      if (!state[key]) state[key] = me[key] ?? ''
    }
  }
  if (untouched && !isBranch.value) {
    snapshot.value = JSON.stringify(state)
    if (dirty) dirty.value = false
  }
}, { immediate: true })

// Another Directorate or Sub Directorate: the messages of the fields after it no longer apply.
watch(() => state.directorate, () => form.value?.clear('sub_directorate'))
watch(() => state.sub_directorate, () => form.value?.clear('org_group'))

/** Places filled from a zip code drop their "Enter the …" messages. */
function clearAddressErrors() {
  for (const name of ['province', 'city', 'district', 'zip_code'] as const) form.value?.clear(name)
}

function payload() {
  const { region, area, directorate, sub_directorate: subDirectorate, org_group: orgGroup, region_description: regionDescription, is_active: isActive, province_code: provinceCode, regency_code: regencyCode, district_code: districtCode, name, address, province, city, district, zip_code: zipCode, ...fields } = state
  const place = addressHidden.value
    ? {}
    : { name: name.trim(), address, province, city, district, zip_code: zipCode }
  const branchRegion = isBranch.value && fromDirectory.value
  return blankToNull({
    ...fields,
    // Locked while a new building waits for approval: approving it makes it active.
    // (Embedded in the RA: never, it only changes the building's own details.)
    ...(waitingApproval.value || props.embedded ? {} : { is_active: isActive }),
    ...place,
    // Never empty: cleared, the capacity is 0.
    onsite_capacity: state.onsite_capacity ?? 0,
    // Cleared, it is not set (null).
    evacuee_allowance: state.evacuee_allowance ?? 0,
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
    ...(provinceCode && !addressHidden.value ? { province_code: provinceCode } : {}),
    ...(regencyCode && !addressHidden.value ? { regency_code: regencyCode } : {}),
    ...(districtCode && !addressHidden.value ? { district_code: districtCode } : {}),
  })
}

/** The new building's fields, or null when some need attention (the messages show). */
async function collect() {
  formError.value = null
  if (!(await form.value?.validate({ silent: true }))) return null
  return { ...payload(), kind: ra.value.kind }
}
/** Embedded: saves the building's changes (none: nothing asked). False when a field needs
 *  attention or the save failed (the messages show); the saved building otherwise. */
async function save(): Promise<RaLocationDetail | null | false> {
  formError.value = null
  if (!props.location || !dirty?.value) return null
  if (!(await form.value?.validate({ silent: true }))) return false
  try {
    const saved = await raApi.updateLocation(props.location.id, payload())
    reset(saved)
    emit('saved', saved)
    return saved
  } catch (error) {
    form.value?.setErrors(apiFieldErrors(error))
    formError.value = apiErrorMessage(error)
    return false
  }
}
defineExpose({ collect, save, state, errorCount: computed(() => form.value?.errors?.length ?? 0), changed: computed(() => !!dirty?.value), setErrors: (errors: FormError[]) => form.value?.setErrors(errors) })

async function onSubmit() {
  // Embedded, the RA's own Save saves it (`save`).
  if (props.embedded) return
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
         narrow (a phone, or beside the Assessments card on a location's Details tab).
         Embedded in the RA's Building details card: Organization, then Building, as groups. -->
    <div :class="embedded ? '' : '@container'">
      <div :class="embedded ? 'flex flex-col gap-6' : 'grid items-start gap-6 @3xl:grid-cols-3'">
        <!-- Embedded, Organization is inside the Building group, between its name and its
             region description. -->
        <component
          :is="embedded ? 'section' : UCard"
          v-if="!embedded"
          :class="embedded ? 'space-y-4 border-t border-default pt-4' : '@3xl:col-start-3 @3xl:row-start-1'"
          :aria-label="embedded ? 'Organization' : undefined"
        >
          <template
            v-if="!embedded"
            #header
          >
            <h2 class="text-lg font-semibold">
              Organization
            </h2>
          </template>
          <h3
            v-if="embedded"
            class="text-sm font-medium text-highlighted"
          >
            Organization
          </h3>
          <div class="@container">
            <RaOrganizationFields
              :state="state"
              :org="org"
              :branch="branchOrg"
              :is-branch="isBranch"
            />
          </div>
        </component>

        <Teleport
          :to="buildingTarget ?? 'body'"
          :disabled="!embedded || !buildingTarget"
          defer
        >
          <component
            :is="embedded ? 'section' : UCard"
            :class="embedded ? (buildingTarget ? 'space-y-4' : 'space-y-4 border-t border-default pt-4') : '@3xl:col-span-2 @3xl:col-start-1 @3xl:row-start-1'"
            :aria-label="embedded ? 'Building' : undefined"
          >
            <template
              v-if="!embedded"
              #header
            >
              <h2 class="text-lg font-semibold">
                Building Data
              </h2>
            </template>
            <div class="space-y-4">
              <UFormField
                v-if="!embedded"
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
              <Teleport
                :to="nameTarget ?? 'body'"
                :disabled="!embedded || !nameTarget"
                defer
              >
                <UFormField
                  v-if="!hideName"
                  :label="embedded ? `${capitalize(ra.location.lower)} name` : ra.kind === 'branch' ? 'Branch name' : 'Building name'"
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
              </Teleport>
              <section
                v-if="embedded"
                class="space-y-4"
                aria-label="Organization"
              >
                <div class="@container">
                  <RaOrganizationFields
                    :state="state"
                    :org="org"
                    :branch="branchOrg"
                    :is-branch="isBranch"
                  >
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
                  </RaOrganizationFields>
                </div>
              </section>
              <UFormField
                v-if="!embedded"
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
              <UFormField
                v-if="!addressHidden"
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
                  v-if="!addressHidden"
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
                  label="Evacuees it can receive"
                  name="evacuee_allowance"
                >
                  <UInputNumber
                    v-model="state.evacuee_allowance"
                    :min="0"
                    :max="100000"
                    :step="1"
                    placeholder="0"
                    class="w-full"
                    @blur="state.evacuee_allowance ??= 0"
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
                v-if="location && !embedded"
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
          </component>
        </Teleport>
      </div>
    </div>

    <div
      v-if="!draft && !embedded"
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

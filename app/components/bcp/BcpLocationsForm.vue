<script setup lang="ts">
import type { BcpLocations, BcpPlan, BcpSite } from '~/composables/useBcp'

/** Template Bab 3 Lokasi with Lampiran 8-10: the main and alternate locations (building and address from
 * the BIA, refreshed by a sync), the unit's room and numbers, and the lampiran images. */
const props = defineProps<{ plan: BcpPlan }>()
const emit = defineEmits<{ saved: [plan: BcpPlan], images: [plan: BcpPlan] }>()

const blank: BcpSite = { building: '', floor_room: '', address: '', phone: '', ext: '', fax: '', mode: null }
function from(plan: BcpPlan): BcpLocations {
  const value = plan.locations
  return {
    main: { ...blank, ...(value?.main ?? {}) },
    alt: { ...blank, ...(value?.alt ?? {}) },
    assembly_note_main: value?.assembly_note_main ?? '',
    assembly_note_alt: value?.assembly_note_alt ?? '',
    layout_note: value?.layout_note ?? '',
  }
}
const { draft, error, submit } = useBcpSection(() => props.plan, 'locations', from, { title: 'Locations saved', emit: (plan) => emit('saved', plan) })
// The building link and the mode stay on the server, as the BIA set them (not sent back).
const editable = (site: BcpSite) => Object.fromEntries(Object.entries(site).filter(([key]) => key !== 'location_id' && key !== 'mode'))
const SITES = [
  { key: 'main', title: 'Main location', part: 'Chapter 3.1' },
  { key: 'alt', title: 'Alternate location', part: 'Chapter 3.2' },
] as const
const FIELDS = [
  { key: 'building', label: 'Building', placeholder: 'e.g. Menara Contoh' },
  { key: 'floor_room', label: 'Floor and room', placeholder: 'e.g. 12th floor, room 1203' },
  { key: 'address', label: 'Address', placeholder: 'e.g. Jl. Contoh Raya No. 1, Jakarta Selatan 12190' },
  { key: 'phone', label: 'Telephone', placeholder: BCP_EXAMPLES.office },
  { key: 'ext', label: 'Ext.', placeholder: 'e.g. 1234' },
  { key: 'fax', label: 'Fax', placeholder: 'e.g. 021-2997-8889' },
] as const
// D88: the BIA's mode decides what a location needs. Work From Home has no building, so no
// address, map, floor layout or assembly area; Hyspace without a site still needs its building.
// The mode comes from the saved BCP (the BIA), never from the form.
const homeOf = (key: 'main' | 'alt') => props.plan.locations?.[key]?.mode === 'work_from_home'
const hyspaceOf = (key: 'main' | 'alt') => props.plan.locations?.[key]?.mode === 'hyspace'
// A building the BIA picked from the master stays as the BIA has it: it is changed in the BIA
// (then Review and sync), so the BCP and the BIA never name two different buildings. A site
// typed by hand (Hyspace without a site) stays editable. The server keeps the same rule.
const fromMaster = (key: 'main' | 'alt') => !!props.plan.locations?.[key]?.location_id
const LOCKED = new Set(['building', 'address'])
const locked = (key: 'main' | 'alt', field: string) => fromMaster(key) && LOCKED.has(field)
// Submit needs the building and address of each location that is not Work From Home
// (useBcpMissing): marked while empty.
const { whileEmpty } = useBcpMissing(() => props.plan, 'locations')
function siteIssue(key: 'main' | 'alt', field: string) {
  if (field !== 'building' && field !== 'address') return undefined
  return whileEmpty(`locations.${key}`, draft.value[key][field], field === 'building' ? 'Enter the building.' : 'Enter the address.')
}
const altHome = computed(() => homeOf('alt'))
const mainHome = computed(() => homeOf('main'))
</script>

<template>
  <form
    id="bcp-form-locations"
    class="space-y-6"
    novalidate
    @submit.prevent="submit((value) => ({ ...value, main: editable(value.main), alt: editable(value.alt) }))"
  >
    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Couldn't save the locations"
      :description="error"
    />
    <fieldset
      :disabled="!plan.permissions.can_edit"
      class="grid gap-6 lg:grid-cols-2"
    >
      <UCard
        v-for="site in SITES"
        :key="site.key"
      >
        <template #header>
          <h2 class="font-semibold text-highlighted">
            {{ site.title }}
          </h2>
          <BcpTemplateRef :part="site.part" />
          <p class="mt-1 text-sm text-muted">
            Building, address and floor come from the BIA{{ plan.bia.ref_no ? ` (${plan.bia.ref_no})` : '' }}; a sync refreshes them.
            <template v-if="fromMaster(site.key)">
              The building and address are the BIA's office building: change them in the BIA, then Review and sync.
            </template>
          </p>
          <p
            v-if="homeOf(site.key)"
            class="mt-2 flex items-start gap-1.5 text-sm text-default"
          >
            <UIcon
              name="i-lucide-house"
              class="mt-0.5 size-4 shrink-0 text-muted"
              aria-hidden="true"
            />
            <span>Work From Home in the BIA: no building or address needed. List what people need at home in Readiness.</span>
          </p>
          <p
            v-else-if="hyspaceOf(site.key) && !plan.locations?.[site.key]?.building"
            class="mt-2 flex items-start gap-1.5 text-sm text-default"
          >
            <UIcon
              name="i-lucide-map-pin"
              class="mt-0.5 size-4 shrink-0 text-muted"
              aria-hidden="true"
            />
            <span>Hyspace in the BIA, without a site: enter the Hyspace building and address people go to.</span>
          </p>
        </template>
        <div class="grid gap-3 sm:grid-cols-2">
          <UFormField
            v-for="field in FIELDS"
            :id="bcpFieldId(`locations.${site.key}.${field.key}`)"
            :key="field.key"
            :label="field.label"
            :required="(field.key === 'building' || field.key === 'address') && !homeOf(site.key)"
            :class="field.key === 'address' ? 'sm:col-span-2' : ''"
            :error="siteIssue(site.key, field.key)"
          >
            <UInput
              v-model="draft[site.key][field.key]"
              class="w-full"
              maxlength="255"
              :readonly="locked(site.key, field.key)"
              :variant="locked(site.key, field.key) ? 'soft' : undefined"
              :placeholder="locked(site.key, field.key) ? undefined : field.placeholder"
              :aria-label="`${field.label} of the ${site.key === 'main' ? 'main' : 'alternate'} location`"
            />
          </UFormField>
        </div>
      </UCard>
    </fieldset>
    <UCard>
      <template #header>
        <h2 class="font-semibold text-highlighted">
          Maps, floor layout and assembly areas
        </h2>
        <BcpTemplateRef part="Appendix 8, 9 and 10" />
        <p class="mt-1 text-sm text-muted">
          PNG or JPEG, 5 MB at most. Saved at once.
        </p>
      </template>
      <div class="grid gap-6 lg:grid-cols-2">
        <BcpImageField
          :plan="plan"
          purpose="alt_site_map"
          :label="altHome ? 'Map of the alternate location (optional for Work From Home)' : 'Map of the alternate location'"
          part="Appendix 8"
          :required="!altHome"
          @changed="(value) => emit('images', value)"
        />
        <BcpImageField
          :plan="plan"
          purpose="main_site_map"
          label="Map of the main location (optional)"
          part="Appendix 8"
          @changed="(value) => emit('images', value)"
        />
        <div class="space-y-2">
          <BcpImageField
            :plan="plan"
            purpose="alt_layout"
            :label="altHome ? 'Floor layout of the alternate location (optional for Work From Home)' : 'Floor layout of the alternate location'"
            part="Appendix 9"
            :required="!altHome"
            @changed="(value) => emit('images', value)"
          />
          <UFormField label="Layout note (people per role)">
            <UTextarea
              v-model="draft.layout_note"
              class="w-full"
              :rows="2"
              autoresize
              :disabled="!plan.permissions.can_edit"
              aria-label="Layout note"
            />
          </UFormField>
        </div>
        <div class="space-y-2">
          <BcpImageField
            :plan="plan"
            purpose="assembly_main"
            :label="mainHome ? 'Assembly area of the main location (optional for Work From Home)' : 'Assembly area of the main location'"
            part="Appendix 10"
            :required="!mainHome"
            @changed="(value) => emit('images', value)"
          />
          <UFormField label="Assembly area note (main)">
            <UTextarea
              v-model="draft.assembly_note_main"
              class="w-full"
              :rows="2"
              autoresize
              :disabled="!plan.permissions.can_edit"
              aria-label="Assembly area note of the main location"
            />
          </UFormField>
        </div>
        <div class="space-y-2">
          <BcpImageField
            :plan="plan"
            purpose="assembly_alt"
            label="Assembly area of the alternate location (optional)"
            part="Appendix 10"
            @changed="(value) => emit('images', value)"
          />
          <UFormField label="Assembly area note (alternate)">
            <UTextarea
              v-model="draft.assembly_note_alt"
              class="w-full"
              :rows="2"
              autoresize
              :disabled="!plan.permissions.can_edit"
              aria-label="Assembly area note of the alternate location"
            />
          </UFormField>
        </div>
      </div>
    </UCard>
  </form>
</template>

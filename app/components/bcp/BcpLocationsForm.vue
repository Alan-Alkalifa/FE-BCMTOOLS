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
// The building link stays on the server (location_id is not sent back).
const editable = (site: BcpSite) => Object.fromEntries(Object.entries(site).filter(([key]) => key !== 'location_id'))
const SITES = [
  { key: 'main', title: 'Main location', part: 'Bab 3.1' },
  { key: 'alt', title: 'Alternate location', part: 'Bab 3.2' },
] as const
const FIELDS = [
  { key: 'building', label: 'Building' },
  { key: 'floor_room', label: 'Floor and room' },
  { key: 'address', label: 'Address' },
  { key: 'phone', label: 'Telephone' },
  { key: 'ext', label: 'Ext.' },
  { key: 'fax', label: 'Fax' },
] as const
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
          </p>
        </template>
        <div class="grid gap-3 sm:grid-cols-2">
          <UFormField
            v-for="field in FIELDS"
            :key="field.key"
            :label="field.label"
            :required="field.key === 'building' || field.key === 'address'"
            :class="field.key === 'address' ? 'sm:col-span-2' : ''"
          >
            <UInput
              v-model="draft[site.key][field.key]"
              class="w-full"
              maxlength="255"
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
        <BcpTemplateRef part="Lampiran 8, 9 and 10" />
        <p class="mt-1 text-sm text-muted">
          PNG or JPEG, 5 MB at most. Saved at once.
        </p>
      </template>
      <div class="grid gap-6 lg:grid-cols-2">
        <BcpImageField
          :plan="plan"
          purpose="alt_site_map"
          label="Map of the alternate location"
          part="Lampiran 8"
          required
          @changed="(value) => emit('images', value)"
        />
        <BcpImageField
          :plan="plan"
          purpose="main_site_map"
          label="Map of the main location (optional)"
          part="Lampiran 8"
          @changed="(value) => emit('images', value)"
        />
        <div class="space-y-2">
          <BcpImageField
            :plan="plan"
            purpose="alt_layout"
            label="Floor layout of the alternate location"
            part="Lampiran 9"
            required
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
            label="Assembly area of the main location"
            part="Lampiran 10"
            required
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
            part="Lampiran 10"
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

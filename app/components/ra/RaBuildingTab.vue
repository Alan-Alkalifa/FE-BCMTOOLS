<script setup lang="ts">
import type { RaCallTreeEntry, RaLocationDetail, RaContactPin, RaOccupant, RaRecoveryTeamMember } from '~/composables/useRa'

/**
 * The tabs of the RA that belong to the building, each saved with the page's button in the top
 * bar (`saveLabel`, `canSave`, `save`):
 * Location and contacts (the pin and address card, then the emergency contacts, saved together),
 * Occupants (divisions added, edited and removed are kept until saved), and Recovery (the recovery team, then the call tree). Edited while the RA can be edited and
 * the user may edit buildings; read-only otherwise. Their unsaved changes are the page's own
 * (it asks before leaving a tab).
 */
const props = defineProps<{
  part: 'location' | 'occupants' | 'recovery'
  locationId: number
  editable: boolean
  /** The RA's configuration version: the team charts shown are its. */
  versionCode?: string | null
}>()

const ra = useRaModule()
const { can } = useAuth()
const { data: location, error, refresh } = useRaLocation(() => props.locationId)
const canEdit = computed(() => props.editable && can(ra.value.perm.edit))

function onSaved(saved: RaLocationDetail) {
  location.value = saved
}

/** The pins of the contacts linked to a nearby place: they follow the contacts form. */
const places = ref<RaContactPin[]>([])

const toast = useToast()
const dirty = useRaDirty()
const saving = useRaSaving()
const saveError = ref<string | null>(null)

function errorText(error: unknown) {
  const fields = apiFieldErrors(error)
  return fields.length ? fields.map((item) => item.message).join(' ') : apiErrorMessage(error)
}

/** The button is up in the top bar, away from the messages: say that nothing was saved. */
function notSaved() {
  toast.add({ title: 'Not saved. Check the messages on this tab.', color: 'error', icon: 'i-lucide-circle-alert' })
}

// Location and contacts: one button saves the pin and the contacts.
const mapTab = useTemplateRef('mapTab')
const contactsForm = useTemplateRef('contactsForm')
watch([() => mapTab.value?.changed, () => contactsForm.value?.changed], ([pin, contacts]) => {
  if (dirty && props.part === 'location') dirty.value = Boolean(pin || contacts)
}, { flush: 'post' })
async function saveLocation() {
  // Both are read first, so each shows what is wrong with it.
  const pin = mapTab.value?.collect()
  const contacts = contactsForm.value?.collect({ skipDrafts: true })
  if (!pin || !contacts) return notSaved()
  saveError.value = null
  try {
    if (mapTab.value?.changed) await raApi.updateLocation(props.locationId, pin)
    const saved = await raApi.setContacts(props.locationId, contacts)
    contactsForm.value?.markSaved()
    location.value = saved
    if (dirty) dirty.value = false
    toast.add({ title: 'Location and contacts saved', color: 'success', icon: 'i-lucide-circle-check' })
  } catch (error) {
    saveError.value = errorText(error)
    notSaved()
  }
}

// Occupants: the changes are kept here until "Save divisions".
const staged = ref<RaLocationDetail | null>(null)
watch(location, () => {
  staged.value = null
})
function stage(next: RaLocationDetail) {
  staged.value = next
  if (dirty) dirty.value = true
}
async function saveDivisions() {
  if (!staged.value) return
  saveError.value = null
  try {
    location.value = await raApi.setOccupants(
      props.locationId,
      staged.value.occupants.map(({ seq: _seq, critical_rating: _rating, ...occupant }) => occupant as RaOccupant),
    )
    staged.value = null
    if (dirty) dirty.value = false
    toast.add({ title: 'Divisions saved', color: 'success', icon: 'i-lucide-circle-check' })
  } catch (error) {
    saveError.value = errorText(error)
    notSaved()
  }
}
// The page dropped the tab's changes: they are gone here too.
watch(() => props.part, () => {
  staged.value = null
  saveError.value = null
})

/** Recovery: the section open on the right (the recovery team or the call tree). */
const recoverySection = ref<'team' | 'call_tree'>('team')

type RowValues = Record<string, string | number | null>
const teamRows = computed(() => (location.value?.recovery_team ?? []) as unknown as RowValues[])
const callTreeRows = computed(() => (location.value?.call_tree ?? []) as unknown as RowValues[])
function saveTeam(rows: RowValues[]) {
  return raApi.setRecoveryTeam(props.locationId, rows as unknown as RaRecoveryTeamMember[])
}
function saveCallTree(rows: RowValues[]) {
  return raApi.setCallTree(props.locationId, rows as unknown as RaCallTreeEntry[])
}
const teamForm = useTemplateRef('teamForm')
const callTreeForm = useTemplateRef('callTreeForm')
watch([() => teamForm.value?.changed, () => callTreeForm.value?.changed], ([team, callTree]) => {
  if (dirty && props.part === 'recovery') dirty.value = Boolean(team || callTree)
}, { flush: 'post' })
const openForm = () => (recoverySection.value === 'team' ? teamForm.value : callTreeForm.value)
async function saveRecovery() {
  if (!(await openForm()?.submit())) return notSaved()
  // The other section may still hold changes.
  await nextTick()
  if (dirty) dirty.value = Boolean(teamForm.value?.changed || callTreeForm.value?.changed)
}

// What the page's top bar button does for the open tab; no label, no button.
const SAVE = {
  location: {
    label: 'Save location and contacts',
    can: () => Boolean(mapTab.value?.changed || contactsForm.value?.changed),
    run: saveLocation,
  },
  occupants: { label: 'Save divisions', can: () => staged.value !== null, run: saveDivisions },
  recovery: {
    label: () => (recoverySection.value === 'team' ? 'Save recovery team' : 'Save call tree'),
    can: () => Boolean(openForm()?.changed),
    run: saveRecovery,
  },
}
const saveLabel = computed(() => {
  if (!canEdit.value || !location.value) return undefined
  const { label } = SAVE[props.part]
  return typeof label === 'function' ? label() : label
})
const canSave = computed(() => SAVE[props.part].can())
async function save() {
  if (saving) saving.value = true
  try {
    await SAVE[props.part].run()
  } finally {
    if (saving) saving.value = false
  }
}
defineExpose({ saveLabel, canSave, save })
</script>

<template>
  <section
    class="space-y-6"
    :aria-label="`${ra.location.single} data`"
  >
    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="`Couldn't load the ${ra.location.lower}`"
      :description="apiErrorMessage(error)"
    >
      <template #actions>
        <UButton
          color="neutral"
          variant="outline"
          label="Try again"
          @click="refresh()"
        />
      </template>
    </UAlert>

    <SkeletonCard
      v-else-if="!location"
      :lines="6"
    />

    <template v-else-if="part === 'location'">
      <UAlert
        v-if="saveError"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        title="Couldn't save the location and contacts"
        :description="saveError"
      />
      <fieldset
        :disabled="!canEdit"
        class="min-w-0"
      >
        <RaLocationMapTab
          ref="mapTab"
          embedded
          :location="location"
          :places="places"
          @saved="onSaved"
        />
      </fieldset>
      <RaContactsForm
        ref="contactsForm"
        embedded
        :location="location"
        :suggest="canEdit"
        :readonly="!canEdit"
        @saved="onSaved"
        @places="(next) => (places = next)"
      />
    </template>

    <!-- Not a disabled fieldset: a reviewer still searches and switches the view. -->
    <template v-else-if="part === 'occupants'">
      <UAlert
        v-if="saveError"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        title="Couldn't save the divisions"
        :description="saveError"
      />
      <RaOccupantsTab
        draft
        :location="staged ?? location"
        :readonly="!canEdit"
        @saved="stage"
      />
    </template>

    <RaSectionLayout
      v-else
      v-model="recoverySection"
      label="Recovery"
      :items="[
        { value: 'team', label: 'Location recovery team', count: teamRows.length },
        { value: 'call_tree', label: 'Call tree', count: callTreeRows.length },
      ]"
    >
      <template #header>
        <div class="flex flex-wrap items-start justify-between gap-3">
          <h2 class="font-semibold text-highlighted">
            {{ recoverySection === 'team' ? 'Location recovery team' : 'Call tree' }}
          </h2>
          <RaDiagramButton
            :kind="ra.kind"
            :diagram="recoverySection === 'team' ? 'recovery_team' : 'call_tree'"
            :version-code="versionCode"
          />
        </div>
      </template>
      <!-- Both stay mounted, so an unsaved edit survives switching sections. -->
      <fieldset
        v-show="recoverySection === 'team'"
        :disabled="!canEdit"
        class="min-w-0"
      >
        <RaGroupedRowsForm
          ref="teamForm"
          embedded
          :groups="RA_RECOVERY_TEAMS"
          group-key="team"
          :lead="RA_TEAM_LEAD"
          :fields="RA_TEAM_FIELDS"
          :initial="teamRows"
          item-label="member"
          save-label="Save recovery team"
          saved-message="Recovery team saved"
          error-title="Couldn't save the recovery team"
          :save="saveTeam"
          @saved="onSaved"
        />
      </fieldset>
      <fieldset
        v-show="recoverySection === 'call_tree'"
        :disabled="!canEdit"
        class="min-w-0"
      >
        <RaGroupedRowsForm
          ref="callTreeForm"
          embedded
          :groups="raCallTreeGroups(ra.kind)"
          group-key="level"
          :lead="raCallTreeLead(ra.kind)"
          :fields="RA_CALL_TREE_FIELDS"
          :initial="callTreeRows"
          item-label="contact"
          save-label="Save call tree"
          saved-message="Call tree saved"
          error-title="Couldn't save the call tree"
          :save="saveCallTree"
          @saved="onSaved"
        />
      </fieldset>
    </RaSectionLayout>
  </section>
</template>

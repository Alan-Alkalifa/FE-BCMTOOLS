<script setup lang="ts">
import type { RaCallTreeEntry, RaLocationDetail, RaContactPin, RaRecoveryTeamMember } from '~/composables/useRa'

/**
 * The tabs of the RA that belong to the building, each saved on its own as on the building's
 * page: Building location (the pin and address card, then the emergency contacts), Occupants,
 * and Recovery (the recovery team, then the call tree). Edited while the RA can be edited and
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
      <fieldset
        :disabled="!canEdit"
        class="min-w-0"
      >
        <RaLocationMapTab
          :location="location"
          :places="places"
          @saved="onSaved"
        />
      </fieldset>
      <RaContactsForm
        :location="location"
        :suggest="canEdit"
        :readonly="!canEdit"
        @saved="onSaved"
        @places="(next) => (places = next)"
      />
    </template>

    <!-- Not a disabled fieldset: a reviewer still searches and switches the view. -->
    <RaOccupantsTab
      v-else-if="part === 'occupants'"
      :location="location"
      :readonly="!canEdit"
      @saved="onSaved"
    />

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

<script setup lang="ts">
import type { RaOfficeOrgState } from '~/composables/useRaOfficeRegion'

/**
 * A building's organization, in the same order everywhere: Directorate, Sub Directorate (its
 * region) and Group (its area), two columns.
 * - A head office building picks them from Master data > Organization structure, each narrowing
 *   the next (`org`, from useRaOfficeRegion); without the structure, from the user master.
 * - A branch shows them read-only (`branch`): they come from the region directory.
 * `names`: the form field names to put on them (their messages show there); off where another
 * field already shows the message. Two columns when its container (`@container`) is wide enough.
 */
const props = withDefaults(defineProps<{
  state: RaOfficeOrgState
  org: ReturnType<typeof useRaOfficeRegion>
  branch?: RaOfficeOrgState | null
  disabled?: boolean
  names?: boolean
  /** A branch without the region directory: its fields say what they are, and none is required. */
  isBranch?: boolean
}>(), { branch: null, disabled: false, names: true, isBranch: false })

const { data: orgValues } = useRaOrgValues()
const FIELDS = [
  { key: 'directorate', label: 'Directorate', list: 'directorates' },
  { key: 'sub_directorate', label: 'Sub Directorate (region)', list: 'sub_directorates' },
  { key: 'org_group', label: 'Group (area)', list: 'groups' },
] as const
type Key = (typeof FIELDS)[number]['key']

const structured = computed(() => props.org.fromStructure.value)
function items(key: Key) {
  if (structured.value) {
    if (key === 'directorate') return props.org.directorateItems.value
    if (key === 'sub_directorate') return props.org.subDirectorateItems.value
    return props.org.groupItems.value
  }
  const field = FIELDS.find((item) => item.key === key)!
  return raWithCurrent(orgValues.value?.[field.list] ?? [], props.state[key])
}
function pick(key: Key, value: string | null | undefined) {
  if (!structured.value) return props.org.setField(key, value)
  if (key === 'directorate') return props.org.pickDirectorate(value)
  if (key === 'sub_directorate') return props.org.pickSubDirectorate(value)
  return props.org.pickGroup(value)
}
/** The groups being read are said when it takes a while. */
const groupsSlow = useDelayedLoading(() => props.org.groupLoading.value)
/** Picked in order: a field waits for the one before. */
function waiting(key: Key) {
  if (!structured.value) return false
  if (key === 'sub_directorate') return !props.state.directorate
  if (key === 'org_group') return !props.state.sub_directorate || (!props.org.groupLoading.value && !props.org.groupItems.value.length)
  return false
}
function required(key: Key) {
  if (props.isBranch) return false
  return key !== 'org_group' || props.org.groupRequired.value
}
function loading(key: Key) {
  if (key === 'sub_directorate') return props.org.subDirectorateLoading.value
  if (key === 'org_group') return props.org.groupLoading.value
  return false
}
function help(key: Key) {
  if (props.isBranch && key === 'sub_directorate') return 'The branch\'s region.'
  if (props.isBranch && key === 'org_group') return 'The branch\'s area.'
  if (key === 'org_group') return props.org.groupHelp.value
  return undefined
}
</script>

<template>
  <div class="grid items-start gap-4 @md:grid-cols-2">
    <template v-if="branch">
      <UFormField
        v-for="field in FIELDS"
        :key="field.key"
        :label="field.label"
        help="From the region directory."
      >
        <UInput
          :model-value="branch[field.key]"
          disabled
          class="w-full"
          :aria-label="field.label"
        />
      </UFormField>
    </template>
    <template v-else>
      <UFormField
        v-for="field in FIELDS"
        :key="field.key"
        :label="field.label"
        :name="names ? field.key : undefined"
        :required="required(field.key)"
        :help="help(field.key)"
      >
        <USelectMenu
          :model-value="state[field.key] || undefined"
          :items="items(field.key)"
          :disabled="disabled || waiting(field.key)"
          :loading="loading(field.key)"
          :create-item="!structured"
          :placeholder="`Choose the ${field.label.replace(/ \(.*\)$/, '').toLowerCase()}`"
          class="w-full"
          :aria-label="field.label"
          @update:model-value="(value: string | null | undefined) => pick(field.key, value)"
          @create="(item: string) => pick(field.key, item)"
        />
        <LoadingStatus
          v-if="field.key === 'org_group' && groupsSlow"
          class="mt-1 text-xs text-muted"
        >
          Loading groups of {{ state.sub_directorate }}…
        </LoadingStatus>
      </UFormField>
    </template>
    <!-- A fourth cell, to the right of Group (the building form puts its Region Description). -->
    <slot />
  </div>
</template>

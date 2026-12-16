<script setup lang="ts">
import type { RaConfigVersion } from '~/composables/useRaConfigAdmin'

/**
 * RA configuration > Assessment windows, as SCCA configuration's, per module and version. At the
 * top, when each reason for assessment can be started (All year or Windows only); below, the
 * windows. A Windows-only reason can be started only while one of its windows is open, or under
 * a window exception (RA / RA Branch > Window exceptions). Drafts started in a window can be
 * changed and submitted until its end plus the grace days; sign-off is never limited. An Annual
 * review window covers the buildings due by its cut-off and sends emails when it opens and on
 * its reminder days. Edited in the draft; read-only on the active and retired versions.
 */
const props = defineProps<{ version: RaConfigVersion }>()
const emit = defineEmits<{ saved: [version: RaConfigVersion] }>()

const part = useRaConfigPart(
  computed(() => props.version),
  (value) => ({
    availability: { ...value.availability },
    windows: value.windows,
  }),
  (version, value) => raConfigApi.setWindows(version, {
    availability: value.availability,
    windows: value.windows.map((window) => ({ ...window, name: window.name.trim() })),
  }),
  (saved) => emit('saved', saved),
  'Assessment windows saved',
)
const { draft, error, busy, dirty, submit, reset } = part
const confirm = useConfirm()

async function save() {
  const ok = await confirm({
    title: 'Save assessment windows?',
    description: 'The draft keeps the new windows; they apply once the draft is published.',
    confirmLabel: 'Save windows',
  })
  if (ok) await submit()
}

async function undo() {
  const ok = await confirm({
    title: 'Undo changes?',
    description: 'Your changes since the last save are lost.',
    confirmLabel: 'Undo changes',
    destructive: true,
  })
  if (ok) reset()
}

const location = computed(() => RA_MODULES[props.version.kind].location)
const AVAILABILITY = [
  { label: 'All year', value: 'all_year' },
  { label: 'Windows only', value: 'windows' },
]
const windowed = computed(() => props.version.reasons
  .filter((item) => draft.value.availability[item.code] === 'windows')
  .map((item) => item.code))

function setAvailability(code: string, value: unknown) {
  draft.value.availability = { ...draft.value.availability, [code]: value as WindowAvailability }
}
</script>

<template>
  <AssessmentWindowsEditor
    v-model:windows="draft.windows"
    :editable="version.can.edit"
    :reasons="version.reasons"
    :windowed="windowed"
    annual="annual_review"
    :plural="location.lowerPlural"
    :dirty="dirty"
    :busy="busy"
    :error="error"
    confirm-changes
    @save="save"
    @reset="undo"
  >
    <template #intro>
      A reason marked <b>Windows only</b> can be started only inside its windows, or under a window exception from BCM Admin. Other reasons stay open all year. Windows of the same reason can't overlap. They take effect when this version is published.
    </template>
    <template #notices>
      <UCard :ui="{ body: 'p-0 sm:p-0' }">
        <table class="w-full text-sm">
          <caption class="sr-only">
            When each reason for assessment can be started
          </caption>
          <thead>
            <tr class="border-b border-default text-left">
              <th
                scope="col"
                class="px-4 py-3 font-semibold text-highlighted"
              >
                Reason for assessment
              </th>
              <th
                scope="col"
                class="w-56 px-4 py-3 font-semibold text-highlighted"
              >
                Availability
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-default">
            <tr
              v-for="reason in version.reasons"
              :key="reason.code"
            >
              <th
                scope="row"
                class="px-4 py-3 text-left font-medium"
              >
                {{ reason.label }}
              </th>
              <td class="px-4 py-2">
                <USelect
                  :model-value="draft.availability[reason.code] ?? 'all_year'"
                  :items="AVAILABILITY"
                  :disabled="!version.can.edit"
                  class="w-full"
                  :aria-label="`Availability of ${reason.label}`"
                  @update:model-value="setAvailability(reason.code, $event)"
                />
              </td>
            </tr>
          </tbody>
        </table>
      </UCard>
      <UAlert
        v-if="!windowed.length"
        color="info"
        variant="subtle"
        icon="i-lucide-info"
        title="Every reason is open all year in this version"
        description="Windows only limit a reason marked Windows only. Set its availability above."
      />
    </template>
  </AssessmentWindowsEditor>
</template>

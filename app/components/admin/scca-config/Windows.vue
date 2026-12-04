<script setup lang="ts">
import type { SccaConfigVersion } from '~/composables/useSccaConfigAdmin'

/**
 * Assessment windows of a version. A reason marked Windows only (Lists > Reason for
 * assessment > Availability) can be started only inside one of its windows, or under a BCM
 * window exception. Drafts started in a window can still be changed and submitted for its
 * grace days after the end; approval is never limited. An Annual review window covers the
 * applications due by its cut-off, and sends emails when it opens and on its reminder days.
 * The window editor itself is shared with RA configuration (AssessmentWindowsEditor).
 */
const props = defineProps<{ version: SccaConfigVersion }>()
const emit = defineEmits<{ saved: [version: SccaConfigVersion] }>()

const part = useConfigPart(
  computed(() => props.version),
  (value) => value.windows ?? [],
  (code, windows) => sccaConfigApi.setWindows(code, windows.map((window) => ({ ...window, name: window.name.trim() }))),
  (saved) => emit('saved', saved),
  'Assessment windows saved',
)
const { draft, error, busy, dirty, submit, reset } = part

const reasons = computed(() => props.version.lists.assessment_reason ?? [])
const annual = computed(() => reasons.value.find((item) => item.attrs.renewal)?.code)
const windowed = computed(() => reasons.value.filter((item) => item.attrs.availability === 'windows').map((item) => item.code))
</script>

<template>
  <AssessmentWindowsEditor
    v-model:windows="draft"
    :editable="version.can.edit"
    :reasons="reasons"
    :windowed="windowed"
    :annual="annual"
    plural="applications"
    :dirty="dirty"
    :busy="busy"
    :error="error"
    @save="submit"
    @reset="reset"
  >
    <template #intro>
      A reason marked <b>Windows only</b> on the Lists tab (Reason for assessment &gt; Availability) can be started only inside its windows, or under a window exception from BCM Admin. Other reasons stay open all year. Windows of the same reason can't overlap. They take effect when this version is published.
    </template>
    <template #notices>
      <UAlert
        v-if="!windowed.length"
        color="info"
        variant="subtle"
        icon="i-lucide-info"
        title="Every reason is open all year in this version"
        description="Windows only limit a reason marked Windows only. Set Availability on the Lists tab first."
      />
    </template>
  </AssessmentWindowsEditor>
</template>

<script setup lang="ts">
import type { BiancaConfigVersion } from '~/composables/useBiancaConfigAdmin'

/**
 * BIA configuration > Assessment windows: configure reason availability (All year vs Windows only)
 * and the assessment window calendar on the draft version. Mirrors SCCA/RA AssessmentWindowsEditor.
 */
const props = defineProps<{ version: BiancaConfigVersion, editable: boolean }>()
const emit = defineEmits<{ saved: [version: BiancaConfigVersion] }>()

const toast = useToast()
const REASONS = [
  { code: 'new_group' as const, label: 'Initial assessment', hint: 'First BIA of a Group.' },
  { code: 'annual_review' as const, label: 'Annual review', hint: 'Annual renewal / subsequent BIA of a Group.' },
]
const AVAILABILITY_ITEMS = [
  { label: 'All year', value: 'all_year' as WindowAvailability },
  { label: 'Windows only', value: 'windows' as WindowAvailability },
]

interface DraftState {
  window_reasons: Record<'new_group' | 'annual_review', WindowAvailability>
  windows: ConfigWindow[]
}

function fromVersion(value: BiancaConfigVersion): DraftState {
  return {
    window_reasons: {
      new_group: value.payload.window_reasons?.new_group === 'windows' ? 'windows' : 'all_year',
      annual_review: value.payload.window_reasons?.annual_review === 'windows' ? 'windows' : 'all_year',
    },
    windows: structuredClone(toRaw(value.windows ?? [])),
  }
}

const draft = ref<DraftState>(fromVersion(props.version))
const error = ref<string | null>(null)
const busy = ref(false)
const dirty = computed(() => JSON.stringify(draft.value) !== JSON.stringify(fromVersion(props.version)))

watch(() => props.version, (value) => {
  draft.value = fromVersion(value)
  error.value = null
})

function reset() {
  draft.value = fromVersion(props.version)
  error.value = null
}

async function submit() {
  if (!props.editable || busy.value) return
  error.value = null
  busy.value = true
  try {
    const saved = await biancaConfigApi.setWindows(props.version.id, {
      window_reasons: draft.value.window_reasons,
      windows: draft.value.windows.map((window) => ({ ...window, name: window.name.trim() })),
    })
    clearNuxtData('bianca-windows-current')
    emit('saved', saved)
    toast.add({ title: 'Assessment windows saved', color: 'success', icon: 'i-lucide-circle-check' })
  } catch (failure) {
    error.value = biancaConfigError(failure)
  } finally {
    busy.value = false
  }
}

const windowed = computed(() =>
  REASONS.filter((r) => draft.value.window_reasons[r.code] === 'windows').map((r) => r.code),
)
</script>

<template>
  <div class="space-y-6">
    <UCard>
      <template #header>
        <h2 class="font-semibold text-highlighted">
          Reason availability
        </h2>
        <p class="mt-1 text-sm text-muted">
          Choose whether each BIA reason can be started any time (<b>All year</b>) or only inside an active assessment window (<b>Windows only</b>) or under a BCM window exception. Takes effect when this version is published.
        </p>
      </template>
      <div class="grid gap-4 sm:grid-cols-2">
        <UFormField
          v-for="item in REASONS"
          :key="item.code"
          :label="item.label"
          :hint="item.hint"
        >
          <USelectMenu
            v-model="draft.window_reasons[item.code]"
            :items="AVAILABILITY_ITEMS"
            value-key="value"
            :search-input="false"
            :disabled="!editable || busy"
            class="w-full"
            :aria-label="`${item.label} availability`"
          />
        </UFormField>
      </div>
    </UCard>

    <AssessmentWindowsEditor
      v-model:windows="draft.windows"
      :editable="editable"
      :reasons="REASONS.map(({ code, label }) => ({ code, label }))"
      :windowed="windowed"
      annual="annual_review"
      plural="groups"
      :dirty="dirty"
      :busy="busy"
      :error="error"
      @save="submit"
      @reset="reset"
    >
      <template #intro>
        A reason marked <b>Windows only</b> above can only be started before first submission inside its assessment windows, or under a window exception from BCM Admin. Approval and revisions after submission are never blocked. Windows of the same reason cannot overlap.
      </template>
      <template #notices>
        <UAlert
          v-if="!windowed.length"
          color="info"
          variant="subtle"
          icon="i-lucide-info"
          title="Every BIA reason is open all year in this version"
          description="Set a reason to Windows only above if you want its assessment windows to restrict when drafts can be created and submitted."
        />
      </template>
    </AssessmentWindowsEditor>
  </div>
</template>

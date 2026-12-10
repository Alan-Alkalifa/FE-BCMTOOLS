<script setup lang="ts">
import type { RaAssessment } from '~/composables/useRa'

/**
 * A rejected RA's notice, on every tab of the RA page, as SCCA's states: Need revision until a
 * change is saved (the assessor is reminded each working day), then In revision. Both show the
 * approver's comment; the RA can be changed and submitted either way.
 */
const props = defineProps<{ assessment: RaAssessment }>()

const state = computed(() => props.assessment.status === 'draft' ? props.assessment.revision_state ?? null : null)
const returnedBy = computed(() => props.assessment.returned_by ?? 'an approver')
const returnedOn = computed(() => props.assessment.returned_at ? formatDateTime(props.assessment.returned_at) : null)
const rejected = computed(() => `rejected by ${returnedBy.value}${returnedOn.value ? ` on ${returnedOn.value}` : ''}`)
</script>

<template>
  <UAlert
    v-if="state"
    :color="state === 'need_revision' ? 'error' : 'warning'"
    variant="subtle"
    :icon="state === 'need_revision' ? 'i-lucide-undo-2' : 'i-lucide-pencil-line'"
    :title="`${state === 'need_revision' ? 'Need revision' : 'In revision'}: ${rejected}`"
    :description="assessment.returned_comment ?? undefined"
    :ui="{ description: 'whitespace-pre-line' }"
    data-testid="revision-banner"
  />
</template>

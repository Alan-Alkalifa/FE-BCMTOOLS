<script setup lang="ts">
/**
 * The line above the Manage list: whether New building and Annual review RAs can be started
 * now (RA configuration > Assessment period). Nothing is shown while there is no limit. A New
 * assessment of a Structural change is always possible, so the page's New button stays.
 */
const ra = useRaModule()
const { data: period } = useRaAssessmentPeriod(() => ra.value.kind)
</script>

<template>
  <p
    v-if="period?.line"
    class="mb-4 flex items-start gap-2 text-sm text-muted"
    data-testid="assessment-period-line"
    role="status"
  >
    <UIcon
      :name="period.open ? 'i-lucide-calendar-check' : 'i-lucide-calendar-x'"
      class="mt-0.5 size-4 shrink-0"
    />
    <span>{{ period.line }}</span>
  </p>
</template>

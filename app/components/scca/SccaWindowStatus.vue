<script setup lang="ts">
/**
 * Assessment windows today, for the pages where SCCAs are started (Manage, New assessment).
 * Shows nothing while every reason is open all year. When a "Windows only" reason is closed:
 * a warning with its next window (or that none is planned), what can still be started, and
 * the BCM window exception route. When all of them are open: a short note with the end dates.
 */
const props = withDefaults(defineProps<{
  /** Only show the banner when at least one Windows-only reason is closed. */
  closedOnly?: boolean
}>(), { closedOnly: false })

const { data } = useSccaWindows()

const banner = computed(() => {
  const rows = data.value?.reasons ?? []
  return windowBanner(rows, {
    plural: 'applications',
    exceptionLine: 'For an urgent case, BCM Admin can open one application with a window exception.',
    annual: rows.find((row) => row.kind === 'annual')?.code,
  }, props.closedOnly)
})
</script>

<template>
  <AssessmentWindowBanner :banner="banner" />
</template>

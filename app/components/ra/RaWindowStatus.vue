<script setup lang="ts">
/**
 * RA and RA Branch assessment windows today, for the pages where RAs are started (Manage, New
 * assessment), as SccaWindowStatus. Shows nothing while every reason is open all year. When a
 * "Windows only" reason is closed: a warning with its next window (or that none is planned),
 * what can still be started, and the BCM window exception route. When all of them are open: a
 * short note with the end dates.
 */
const props = withDefaults(defineProps<{
  /** Only show the banner when at least one Windows-only reason is closed. */
  closedOnly?: boolean
}>(), { closedOnly: false })

const ra = useRaModule()
const { data, refresh } = useRaWindows(() => ra.value.kind)
// The tabs are kept alive: what is open changes with the date and with a publish.
onActivated(() => refresh())

const banner = computed(() => windowBanner(data.value?.reasons ?? [], raWindowWords(ra.value.kind), props.closedOnly))
</script>

<template>
  <AssessmentWindowBanner :banner="banner" />
</template>

<script setup lang="ts">
/**
 * BIANCA assessment windows today, for Manage and New BIA pages.
 * Shows nothing while every reason is open all year.
 */
const props = withDefaults(defineProps<{
  closedOnly?: boolean
}>(), { closedOnly: false })

const { data } = useBiancaWindows()

const banner = computed(() => {
  const rows = data.value?.reasons ?? []
  return windowBanner(rows, {
    plural: 'groups',
    exceptionLine: 'For an urgent case, BCM Admin can open one Group with a window exception.',
    annual: rows.find((row) => row.kind === 'annual')?.code,
  }, props.closedOnly)
})
</script>

<template>
  <AssessmentWindowBanner :banner="banner" />
</template>

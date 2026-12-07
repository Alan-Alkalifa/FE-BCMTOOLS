<script setup lang="ts">
/**
 * An assessment-window note under a field or a page title (the shared helpers in
 * utils/assessment-windows.ts build it, as SCCA's). A warning, which needs the user's attention
 * (a closed window), keeps its alert; a state that is only information is one short plain line:
 * its title, without the explaining sentence.
 */
defineProps<{ note: { color: 'warning' | 'info', icon: string, title: string, description?: string } }>()
</script>

<template>
  <UAlert
    v-if="note.color === 'warning'"
    color="warning"
    variant="subtle"
    :icon="note.icon"
    :title="note.title"
    :description="note.description"
  />
  <p
    v-else
    class="text-sm text-muted"
  >
    {{ note.title }}
  </p>
</template>

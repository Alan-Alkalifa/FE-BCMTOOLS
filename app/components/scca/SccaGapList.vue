<script setup lang="ts">
/**
 * Gap lines, one per gap, each with the warning icon: under an Interdependencies row or field,
 * under a Recovery field, and in the gap check of Manage, Approval and Monitoring, so a gap
 * reads the same everywhere. Gaps never block Submit.
 */
withDefaults(defineProps<{
  items: string[]
  /** For aria-describedby on the field the gaps concern. */
  id?: string
  size?: 'xs' | 'sm'
}>(), { id: undefined, size: 'xs' })
</script>

<template>
  <ul
    v-if="items.length"
    :id="id"
    class="space-y-1"
    :class="size === 'sm' ? 'text-sm' : 'text-xs'"
  >
    <li
      v-for="item in items"
      :key="item"
      class="flex items-start gap-1.5 text-warning"
    >
      <UIcon
        name="i-lucide-triangle-alert"
        class="mt-0.5 size-3.5 shrink-0"
        aria-hidden="true"
      />
      <span>{{ item }}</span>
    </li>
  </ul>
</template>

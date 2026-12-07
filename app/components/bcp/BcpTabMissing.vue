<script setup lang="ts">
import type { BcpPlan } from '~/composables/useBcp'

/**
 * What one tab still misses before Submit, listed at the top of the tab (Manage, draft only).
 * The tab's badge gives only the count; the coordinator needs to see what to fill in where they
 * fill it, not only in the toast that Submit shows.
 */
const props = defineProps<{ plan: BcpPlan, tab: string }>()

const items = computed(() =>
  props.plan.status === 'draft' && props.plan.permissions.can_edit ? props.plan.missing[props.tab] ?? [] : [],
)
</script>

<template>
  <UAlert
    v-if="items.length"
    color="warning"
    variant="subtle"
    icon="i-lucide-list-checks"
    :title="items.length === 1 ? 'Still to fill in before Submit' : `Still to fill in before Submit (${items.length})`"
  >
    <template #description>
      <ul class="mt-1 list-disc space-y-0.5 ps-5">
        <li
          v-for="item in items"
          :key="item"
        >
          {{ item }}
        </li>
      </ul>
    </template>
  </UAlert>
</template>

<script setup lang="ts">
import type { BcpPlan } from '~/composables/useBcp'

/**
 * What one tab still misses before Submit, listed at the top of the tab (Manage, draft only).
 * The tab's badge gives only the count; the coordinator needs to see what to fill in where they
 * fill it, not only in the toast that Submit shows. An item about one input links to it: the
 * link scrolls there and moves focus into the input, which the tab also marks.
 */
const props = defineProps<{ plan: BcpPlan, tab: string }>()

const items = computed(() =>
  props.plan.status === 'draft' && props.plan.permissions.can_edit ? bcpMissingItems(props.plan, props.tab) : [],
)
</script>

<template>
  <UAlert
    v-if="items.length"
    :id="bcpMissingListId(tab)"
    tabindex="-1"
    color="warning"
    variant="subtle"
    icon="i-lucide-list-checks"
    :title="items.length === 1 ? 'Still to fill in before Submit' : `Still to fill in before Submit (${items.length})`"
  >
    <template #description>
      <ul class="mt-1 list-disc space-y-0.5 ps-5">
        <li
          v-for="item in items"
          :key="`${item.field}-${item.text}`"
        >
          <a
            v-if="item.field"
            :href="`#${bcpFieldId(item.field)}`"
            class="rounded-sm underline underline-offset-2 hover:text-highlighted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            @click.prevent="focusBcpField(item.field)"
          >{{ item.text }}</a>
          <template v-else>
            {{ item.text }}
          </template>
        </li>
      </ul>
    </template>
  </UAlert>
</template>

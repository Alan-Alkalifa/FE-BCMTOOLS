<script setup lang="ts">
import type { UserFilterValues } from '~/composables/useUserFilters'

/**
 * A user picker with its "Filters" button: the picker (the slot) and, beside it, a popover with
 * `<UserFilters>` and the number of active filters. With `enabled` false it is the slot alone,
 * with nothing around it. The picker sends the v-model with its search (`userFilterQuery`).
 * See docs/design-system.md, "User search with filters".
 */
const model = defineModel<UserFilterValues>({ default: () => ({}) })

const props = withDefaults(defineProps<{
  enabled?: boolean
  permission?: string
  levels?: string[]
  disabled?: boolean
  /** What the picker picks (its label), to tell the Filters buttons of a form apart. */
  subject?: string
  /** The button as an icon only (its name stays "Filters"), e.g. in a table row. */
  compact?: boolean
}>(), {
  enabled: true,
  permission: undefined,
  levels: undefined,
  disabled: false,
  subject: undefined,
  compact: false,
})

const active = computed(() => Object.keys(userFilterQuery(model.value)).length)
const buttonLabel = computed(() => (active.value ? `Filters, ${active.value} active` : 'Filters'))
// A description, not part of the name: the picker keeps its label to itself.
const description = computed(() => (props.subject ? `Narrows the list for ${props.subject}` : undefined))
</script>

<template>
  <div
    v-if="props.enabled"
    class="flex w-full min-w-0 items-start gap-2"
  >
    <div class="min-w-0 flex-1">
      <slot />
    </div>
    <UPopover :content="{ align: 'end' }">
      <UButton
        color="neutral"
        variant="outline"
        icon="i-lucide-filter"
        :label="props.compact ? undefined : 'Filters'"
        :aria-label="buttonLabel"
        :aria-description="description"
        :disabled="props.disabled"
        class="shrink-0"
      >
        <template
          v-if="active"
          #trailing
        >
          <UBadge
            color="neutral"
            variant="subtle"
            size="sm"
            :label="String(active)"
          />
        </template>
      </UButton>
      <template #content>
        <div class="max-h-(--reka-popover-content-available-height) w-72 overflow-y-auto p-4">
          <UserFilters
            v-model="model"
            :permission="props.permission"
            :levels="props.levels"
            :disabled="props.disabled"
          />
        </div>
      </template>
    </UPopover>
  </div>
  <slot v-else />
</template>

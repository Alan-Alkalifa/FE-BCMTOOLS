<script setup lang="ts">
import type { UserFilterDefinition, UserFilterValues } from '~/composables/useUserFilters'

/**
 * The six filters of the user search, in order: Directorate, Sub-directorate, Group, Province,
 * City, District. The v-model is one object of the picked values, ready to send with
 * GET /api/users (`userFilterQuery`). Each list holds what still finds someone with the other
 * picks. See docs/design-system.md, "User search with filters".
 */
const model = defineModel<UserFilterValues>({ default: () => ({}) })

const props = withDefaults(defineProps<{
  /** Only count users holding this permission, as the search it goes with does. */
  permission?: string
  /** Only count users at these organization levels, as the search it goes with does. */
  levels?: string[]
  layout?: 'inline' | 'stacked'
  disabled?: boolean
}>(), {
  permission: undefined,
  levels: undefined,
  layout: 'stacked',
  disabled: false,
})

const { values, lists, pending, failed, activeCount, set, clear, reload } = useUserFilters({
  values: model,
  permission: () => props.permission,
  levels: () => props.levels,
})

/** The select's value for "not picked": an item of its own, so the keyboard can clear a filter. */
const ALL = '__all__'

const fields = computed(() => USER_FILTERS.map((filter: UserFilterDefinition) => {
  const value = values.value[filter.key]
  const options = lists.value?.[filter.list] ?? []
  // A picked value stays listed (and shown) while the lists catch up with it.
  const listed = value && !options.includes(value) ? [value, ...options] : options
  const empty = !!lists.value && !listed.length
  return {
    ...filter,
    value: !lists.value || empty ? value : value ?? ALL,
    items: [{ label: filter.all, value: ALL }, ...listed.map((option) => ({ label: option, value: option }))],
    disabled: props.disabled || !lists.value || empty,
    hint: empty ? filter.empty : undefined,
    placeholder: empty ? 'None' : pending.value ? 'Loading…' : filter.all,
    search: { 'placeholder': 'Search…', 'aria-label': `Search ${filter.label.toLowerCase()}` },
  }
}))

const count = computed(() => {
  if (!activeCount.value) return 'No filters active'
  return activeCount.value === 1 ? '1 filter active' : `${activeCount.value} filters active`
})
</script>

<template>
  <div
    role="group"
    aria-label="User filters"
    :class="props.layout === 'inline' ? 'flex flex-wrap items-start gap-3' : 'grid gap-3'"
  >
    <UFormField
      v-for="field in fields"
      :key="field.key"
      :label="field.label"
      :help="field.hint"
      :class="props.layout === 'inline' ? 'w-48' : undefined"
    >
      <USelectMenu
        :model-value="field.value"
        :items="field.items"
        value-key="value"
        :placeholder="field.placeholder"
        :disabled="field.disabled"
        :search-input="field.search"
        class="w-full"
        @update:model-value="(value: string | undefined) => set(field.key, value === ALL ? undefined : value)"
      />
    </UFormField>
    <UAlert
      v-if="failed"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Couldn't load the filter lists."
      :actions="[{ label: 'Try again', color: 'neutral', variant: 'outline', onClick: () => { reload() } }]"
      :class="props.layout === 'inline' ? 'w-full' : undefined"
    />
    <div
      class="flex items-center justify-between gap-3"
      :class="props.layout === 'inline' ? 'min-h-8 self-end' : undefined"
    >
      <p
        class="text-sm text-muted"
        aria-live="polite"
      >
        {{ count }}
      </p>
      <UButton
        color="neutral"
        variant="ghost"
        size="sm"
        icon="i-lucide-filter-x"
        label="Clear filters"
        :disabled="props.disabled || !activeCount"
        @click="clear"
      />
    </div>
  </div>
</template>

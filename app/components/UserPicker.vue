<script setup lang="ts">
import type { UserFilterValues } from '~/composables/useUserFilters'

/**
 * Search the BCM Tools users (people who have signed in at least once) and pick one by id.
 * `selected` labels the current value before the first search returns it. `filters` adds the
 * organization and place filters beside the search (docs/design-system.md, "User search with
 * filters").
 */
export interface PickedUser {
  id: number
  display_name: string | null
  email: string | null
  job_title: string | null
  department: string | null
  division?: string | null
  directorate?: string | null
  org_level?: string | null
  sub_directorate?: string | null
  org_group?: string | null
  province?: string | null
  city?: string | null
  district?: string | null
}

// The attributes (class, id …) belong to the select, with or without the filters around it.
defineOptions({ inheritAttrs: false })

const model = defineModel<number | null>()

const props = withDefaults(defineProps<{
  selected?: PickedUser | null
  placeholder?: string
  disabled?: boolean
  ariaLabel?: string
  /** Only list users holding this permission (e.g. `scca.access` for SCCA participants). */
  permission?: string
  /** Only list users at these organization levels (e.g. `['D-1', 'D-2']`). */
  levels?: string[]
  /** Another search with the same answer shape (e.g. the Generate annual review contributors). */
  endpoint?: string
  /** A "Filters" button beside the search. Only for the user search itself (`/api/users`). */
  filters?: boolean
}>(), {
  selected: null,
  placeholder: 'Search by name or email',
  disabled: false,
  ariaLabel: undefined,
  permission: undefined,
  levels: undefined,
  endpoint: '/api/users',
  filters: false,
})

const emit = defineEmits<{ pick: [user: PickedUser | null] }>()

const search = ref('')
const found = ref<PickedUser[]>([])
let timer: ReturnType<typeof setTimeout> | undefined

// Other endpoints don't take the filters.
const withFilters = computed(() => props.filters && props.endpoint === '/api/users')
const picks = ref<UserFilterValues>({})
const total = ref<number>()
/** The user picked here: still named when the filters leave them out of the results. */
const chosen = ref<PickedUser | null>(null)
const hint = computed(() => (withFilters.value ? userSearchHint(found.value.length, total.value) : null))

function label(user: PickedUser) {
  return user.display_name || user.email || `User ${user.id}`
}

const items = computed(() => {
  const users = [...found.value]
  const kept = withFilters.value && chosen.value?.id === model.value ? chosen.value : null
  for (const extra of [kept, props.selected]) {
    if (extra && !users.some((user) => user.id === extra.id)) users.unshift(extra)
  }
  return users.map((user) => ({
    label: label(user),
    value: user.id,
    // Job Name, organization level and Division (or department), as the HR file has them.
    description: [user.job_title, user.org_level, user.division || user.department, user.email].filter(Boolean).join(' · ') || undefined,
  }))
})

// An answer to an earlier search or earlier filters is dropped.
let latest = 0
async function load(term: string) {
  const mine = ++latest
  try {
    const data = await $fetch<{ items: PickedUser[], total?: number }>(props.endpoint, {
      query: {
        q: term,
        ...(props.permission ? { permission: props.permission } : {}),
        ...(props.levels?.length ? { levels: props.levels.join(',') } : {}),
        ...(withFilters.value ? userFilterQuery(picks.value) : {}),
      },
    })
    if (mine !== latest) return
    found.value = data.items
    total.value = data.total
  } catch {
    if (mine !== latest) return
    found.value = []
    total.value = undefined
  }
}

watch(search, (term) => {
  clearTimeout(timer)
  timer = setTimeout(() => load(term), 300)
})
watch(picks, () => {
  clearTimeout(timer)
  load(search.value)
})
onMounted(() => load(''))
onBeforeUnmount(() => clearTimeout(timer))

function onUpdate(value: number | null | undefined) {
  model.value = value ?? null
  const known = [...found.value, ...[chosen.value, props.selected].filter((row) => row != null)]
  const user = known.find((row) => row.id === value)
  chosen.value = user ?? null
  emit('pick', user ?? null)
}
</script>

<template>
  <UserFilterField
    v-model="picks"
    :enabled="withFilters"
    :permission="props.permission"
    :levels="props.levels"
    :disabled="props.disabled"
    :subject="props.ariaLabel"
  >
    <USelectMenu
      v-bind="$attrs"
      v-model:search-term="search"
      :model-value="model ?? undefined"
      :items="items"
      value-key="value"
      ignore-filter
      :placeholder="props.placeholder"
      :disabled="props.disabled"
      :aria-label="props.ariaLabel"
      :clear="!props.disabled && model != null"
      class="w-full"
      @update:model-value="onUpdate"
      @clear="onUpdate(null)"
    >
      <template
        v-if="hint"
        #content-bottom
      >
        <p
          role="status"
          class="border-t border-default px-2.5 py-1.5 text-xs text-muted"
        >
          {{ hint }}
        </p>
      </template>
    </USelectMenu>
  </UserFilterField>
</template>

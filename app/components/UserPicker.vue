<script setup lang="ts">
import type { UserFilterValues } from '~/composables/useUserFilters'

/**
 * Search the BCM Tools users (people who have signed in at least once) and pick one by id.
 * `selected` labels the current value before the first search returns it. `filters` adds the
 * organization and place filters beside the search (docs/design-system.md, "User search with
 * filters").
 *
 * While a search runs the list says so; "No users found" only follows an answer.
 *
 * With `text` the field holds a name that need not be a user (a note, someone outside BCM
 * Tools): it shows that text, and "Use “…” as typed" at the end of the list keeps what was typed
 * (`type`). Nothing is searched until the list is opened, so a table of such fields stays quiet.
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
  mobile_phone?: string | null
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
  /** The Filters button as an icon only, where room is short. */
  compactFilters?: boolean
  /** Free text: the name shown, which may be a user's or not. */
  text?: string
  /** Users never offered, whatever the search (e.g. the assessor, for the LICOM). */
  exclude?: readonly number[]
}>(), {
  selected: null,
  placeholder: 'Search by name or email',
  disabled: false,
  ariaLabel: undefined,
  permission: undefined,
  levels: undefined,
  endpoint: '/api/users',
  filters: false,
  compactFilters: false,
  text: undefined,
  exclude: () => [],
})

const emit = defineEmits<{ pick: [user: PickedUser | null], type: [text: string] }>()

const freeText = computed(() => props.text !== undefined)
/** The select's values that are no user: the text shown, and "use what was typed". */
const SHOWN_TEXT = 0
const AS_TYPED = -1
const selectValue = computed(() => {
  if (!freeText.value) return model.value ?? undefined
  return props.text ? model.value ?? SHOWN_TEXT : undefined
})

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
  const users = found.value.filter((user) => !props.exclude.includes(user.id))
  const kept = withFilters.value && chosen.value?.id === model.value ? chosen.value : null
  for (const extra of [kept, props.selected]) {
    if (extra && !props.exclude.includes(extra.id) && !users.some((user) => user.id === extra.id)) users.unshift(extra)
  }
  const options: { label: string, value: number, description?: string }[] = users.map((user) => ({
    label: label(user),
    value: user.id,
    // Job Name, organization level and Division (or department), as the HR file has them.
    description: [user.job_title, user.org_level, user.division || user.department, user.email].filter(Boolean).join(' · ') || undefined,
  }))
  const typed = search.value.trim()
  if (freeText.value && typed) options.push({ label: `Use “${typed}” as typed`, value: AS_TYPED })
  return options
})

// An answer to an earlier search or earlier filters is dropped.
let latest = 0
let asked = false
/** A search is on its way (or about to be sent), and whether the last one failed. */
const searching = ref(false)
const searchFailed = ref(false)
async function load(term: string) {
  asked = true
  const mine = ++latest
  searching.value = true
  searchFailed.value = false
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
    searchFailed.value = true
  } finally {
    if (mine === latest) searching.value = false
  }
}

watch(search, (term) => {
  clearTimeout(timer)
  searching.value = true
  timer = setTimeout(() => load(term), 300)
})
watch(picks, () => {
  clearTimeout(timer)
  load(search.value)
})
onMounted(() => {
  if (!freeText.value) load('')
})
onBeforeUnmount(() => clearTimeout(timer))

function onOpen(open: boolean) {
  if (open && !asked) load(search.value)
}

function onUpdate(value: number | null | undefined) {
  if (freeText.value) {
    if (value === SHOWN_TEXT) return
    if (value === AS_TYPED || value == null) {
      const typed = value === AS_TYPED ? search.value.trim() : ''
      model.value = null
      chosen.value = null
      emit('type', typed)
      return
    }
  }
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
    :compact="props.compactFilters"
  >
    <USelectMenu
      v-bind="$attrs"
      v-model:search-term="search"
      :model-value="selectValue"
      :items="items"
      value-key="value"
      ignore-filter
      :placeholder="props.placeholder"
      :disabled="props.disabled"
      :aria-label="props.ariaLabel"
      :clear="!props.disabled && (model != null || Boolean(props.text))"
      class="w-full"
      @update:model-value="onUpdate"
      @update:open="onOpen"
      @clear="onUpdate(null)"
    >
      <template
        v-if="freeText"
        #default
      >
        <span
          class="truncate"
          :class="{ 'text-dimmed': !props.text }"
          :title="props.text || undefined"
        >{{ props.text || props.placeholder }}</span>
      </template>
      <template #empty="{ searchTerm }">
        <LoadingStatus
          v-if="searching"
          class="justify-center"
        >
          Searching users…
        </LoadingStatus>
        <template v-else-if="searchFailed">
          Couldn't search users. Type again to retry.
        </template>
        <template v-else>
          {{ searchTerm ? `No match for “${searchTerm}”.` : 'No users found.' }}
        </template>
      </template>
      <template
        v-if="hint || (searching && items.length)"
        #content-bottom
      >
        <LoadingStatus
          v-if="searching && items.length"
          class="border-t border-default px-2.5 py-1.5 text-xs text-muted"
        >
          Searching users…
        </LoadingStatus>
        <p
          v-else-if="hint"
          role="status"
          class="border-t border-default px-2.5 py-1.5 text-xs text-muted"
        >
          {{ hint }}
        </p>
      </template>
    </USelectMenu>
  </UserFilterField>
</template>

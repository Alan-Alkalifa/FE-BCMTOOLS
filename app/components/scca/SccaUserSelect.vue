<script setup lang="ts">
import type { UserFilterValues } from '~/composables/useUserFilters'

/**
 * Picks a person by name from the user search; the model is the name as text (the SCCA workbook's
 * Business stakeholder). The Filters button narrows the list by organization and place.
 */
const model = defineModel<string>()

const props = withDefaults(defineProps<{ placeholder?: string }>(), {
  placeholder: 'Search by name or email',
})

interface DirectoryUser {
  display_name: string | null
  email: string | null
  job_title: string | null
  department: string | null
  division?: string | null
}

const search = ref('')
const items = ref<{ label: string, value: string, description?: string }[]>([])
let timer: ReturnType<typeof setTimeout> | undefined
const filters = ref<UserFilterValues>({})
const total = ref<number>()
const shown = ref(0)
const hint = computed(() => userSearchHint(shown.value, total.value))

function withCurrent(next: { label: string, value: string, description?: string }[]) {
  if (model.value && !next.some((item) => item.value === model.value)) {
    return [{ label: model.value, value: model.value }, ...next]
  }
  return next
}

let latest = 0
async function load(term: string) {
  const mine = ++latest
  let data: { items: DirectoryUser[], total?: number }
  try {
    data = await $fetch<{ items: DirectoryUser[], total?: number }>('/api/users', {
      query: { q: term, ...userFilterQuery(filters.value) },
    })
  } catch {
    if (mine !== latest) return
    items.value = withCurrent([])
    total.value = undefined
    return
  }
  if (mine !== latest) return
  shown.value = data.items.length
  total.value = data.total
  items.value = withCurrent(
    data.items.flatMap((user) => {
      const value = user.display_name || user.email
      if (!value) return []
      return [{
        label: value,
        value,
        description: [user.job_title, user.division || user.department, user.email].filter(Boolean).join(' · ') || undefined,
      }]
    }),
  )
}

watch(search, (term) => {
  clearTimeout(timer)
  timer = setTimeout(() => load(term), 300)
})
watch(filters, () => {
  clearTimeout(timer)
  load(search.value)
})
onMounted(() => load(''))
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <UserFilterField
    v-model="filters"
    subject="Business stakeholder"
  >
    <USelectMenu
      v-model="model"
      v-model:search-term="search"
      :items="items"
      value-key="value"
      ignore-filter
      :placeholder="props.placeholder"
      class="w-full"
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

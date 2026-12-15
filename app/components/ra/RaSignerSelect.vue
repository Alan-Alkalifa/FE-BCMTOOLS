<script setup lang="ts">
import type { RaUserRef } from '~/composables/useRa'
import type { UserFilterValues } from '~/composables/useUserFilters'

/**
 * Picks the BCM Tools user who signs a role; the model is their users.id. Only active users who
 * hold `ra.access` (and so can open the assessment to approve it) are listed. The Filters button
 * narrows the list by organization and place.
 */
// The class sizes the picker with its Filters button; the other attributes name the select.
defineOptions({ inheritAttrs: false })
const attrs = useAttrs()
const selectAttrs = computed(() => Object.fromEntries(Object.entries(attrs).filter(([name]) => name !== 'class')))
const subject = computed(() => attrs['aria-label'] as string | undefined)

const model = defineModel<number | null>({ required: true })

const props = withDefaults(defineProps<{
  /** The signer already assigned, so their name shows before any search. */
  current?: RaUserRef | null
  disabled?: boolean
  placeholder?: string
  /** Users never offered, whatever the search or filters: the assessor for the LICOM. */
  exclude?: readonly number[]
}>(), {
  current: null,
  disabled: false,
  exclude: () => [],
  placeholder: 'Search by name or email',
})
const emit = defineEmits<{ picked: [user: RaUserRef | null] }>()
/** Signers of an RA need access to its side: RA (ra.access) or RA Branch (ra_branch.access). */
const ra = useRaModule()

interface DirectoryUser {
  id: number
  display_name: string | null
  email: string | null
  job_title: string | null
  department: string | null
  mobile_phone?: string | null
}

interface Item {
  label: string
  value: number
  description?: string
  user: RaUserRef
}

const search = ref('')
const found = ref<Item[]>([])
let timer: ReturnType<typeof setTimeout> | undefined
const filters = ref<UserFilterValues>({})
const total = ref<number>()
const hint = computed(() => userSearchHint(found.value.length, total.value))

function toItem(user: RaUserRef & { department?: string | null }): Item {
  return {
    label: user.name || user.email || `User ${user.id}`,
    value: user.id,
    description: [user.job_title, user.department, user.email].filter(Boolean).join(' · ') || undefined,
    user,
  }
}

const items = computed(() => {
  const offered = found.value.filter((item) => !props.exclude.includes(item.value))
  const current = props.current && !props.exclude.includes(props.current.id) && !offered.some((item) => item.value === props.current!.id)
    ? [toItem(props.current)]
    : []
  return [...current, ...offered]
})

let latest = 0
async function load(term: string) {
  const mine = ++latest
  try {
    const data = await $fetch<{ items: DirectoryUser[], total?: number }>('/api/users', {
      query: { q: term, permission: ra.value.perm.access, ...userFilterQuery(filters.value) },
    })
    if (mine !== latest) return
    total.value = data.total
    found.value = data.items.map((user) => toItem({
      id: user.id,
      name: user.display_name,
      email: user.email,
      job_title: user.job_title,
      department: user.department,
      mobile_phone: user.mobile_phone ?? null,
    }))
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
watch(filters, () => {
  clearTimeout(timer)
  load(search.value)
})
onMounted(() => load(''))
onBeforeUnmount(() => clearTimeout(timer))

const selected = computed({
  get: () => model.value ?? undefined,
  set: (value: number | undefined) => {
    model.value = value ?? null
    emit('picked', items.value.find((item) => item.value === value)?.user ?? null)
  },
})
</script>

<template>
  <UserFilterField
    v-model="filters"
    :permission="ra.perm.access"
    :disabled="disabled"
    :subject="subject"
    :class="attrs.class"
  >
    <USelectMenu
      v-bind="selectAttrs"
      v-model="selected"
      v-model:search-term="search"
      :items="items"
      value-key="value"
      ignore-filter
      :disabled="disabled"
      :placeholder="placeholder"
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

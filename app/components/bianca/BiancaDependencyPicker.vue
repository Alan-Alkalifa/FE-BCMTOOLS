<script setup lang="ts">
/**
 * Part 2b > Add upstream / Add downstream, as SCCA's Add applications: the Groups of Master data
 * as a table, to tick several at once (across pages and searches), plus another party typed (a
 * vendor, another bank) and NA when the function has none. A function has up to `room` more
 * entries on this side (the workbook's rows).
 */
const props = defineProps<{
  /** 'Upstream' | 'Downstream', for the title. */
  sideLabel: string
  groups: string[]
  /** Already listed on this side: shown, but can't be ticked again. */
  taken: string[]
  /** How many more entries fit on this side. */
  room: number
  /** The BIA's own Group: not listed (it isn't its own upstream or downstream). */
  exclude?: string | null
}>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ add: [names: string[]] }>()

const PER_PAGE = 10
const q = ref('')
const page = ref(1)
/** What is picked, in the order it was picked: Groups ticked and parties typed. */
const picked = ref<string[]>([])
const party = ref('')
const partyError = ref<string | null>(null)

watch(open, (value) => {
  if (!value) return
  picked.value = []
  q.value = ''
  page.value = 1
  party.value = ''
  partyError.value = null
})
watch(q, () => {
  page.value = 1
})

const key = (name: string) => name.trim().toLowerCase()
const takenKeys = computed(() => new Set(props.taken.map(key)))
const pickedKeys = computed(() => new Set(picked.value.map(key)))
const listed = computed(() => props.groups.filter((name) => !props.exclude || key(name) !== key(props.exclude)))
const found = computed(() => {
  const term = key(q.value)
  return term ? listed.value.filter((name) => key(name).includes(term)) : listed.value
})
const shown = computed(() => found.value.slice((page.value - 1) * PER_PAGE, page.value * PER_PAGE))
const full = computed(() => picked.value.length >= props.room)

/** Why a Group can't be ticked, or null. */
function blocked(name: string) {
  if (takenKeys.value.has(key(name))) return 'already listed'
  if (full.value && !pickedKeys.value.has(key(name))) return 'no room left'
  return null
}
function toggle(name: string, value: boolean | 'indeterminate') {
  if (value === true) {
    if (!pickedKeys.value.has(key(name)) && !full.value) picked.value = [...picked.value, name]
  } else {
    picked.value = picked.value.filter((item) => key(item) !== key(name))
  }
}
const selectable = computed(() => shown.value.filter((name) => !takenKeys.value.has(key(name))))
const allOnPage = computed(() => selectable.value.length > 0 && selectable.value.every((name) => pickedKeys.value.has(key(name))))
function togglePage(value: boolean | 'indeterminate') {
  for (const name of selectable.value) toggle(name, value)
}

function addParty() {
  const name = party.value.trim()
  partyError.value = null
  if (!name) return
  if (key(name) === 'na') {
    partyError.value = 'Use "None (NA)" below when the function has none.'
    return
  }
  if (takenKeys.value.has(key(name)) || pickedKeys.value.has(key(name))) {
    partyError.value = `${name} is already listed.`
    return
  }
  if (full.value) {
    partyError.value = `No room left: a function has up to ${props.taken.length + props.room} on this side.`
    return
  }
  picked.value = [...picked.value, name]
  party.value = ''
}
const isGroup = (name: string) => props.groups.some((group) => key(group) === key(name))

function add() {
  emit('add', [...picked.value])
  open.value = false
}
/** None: NA, the only entry of this side. */
function none() {
  emit('add', ['NA'])
  open.value = false
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="`Add ${sideLabel.toLowerCase()}`"
    :description="`Tick the Groups to add, or type another party (a vendor, another bank). Room for ${room} more on this side.`"
    :ui="{ content: 'sm:max-w-3xl' }"
  >
    <template #body>
      <div class="space-y-4">
        <UInput
          v-model="q"
          icon="i-lucide-search"
          placeholder="Search a Group"
          class="w-full"
          aria-label="Search Groups"
          autofocus
        />
        <div class="overflow-x-auto rounded-md border border-default">
          <table class="w-full text-sm">
            <caption class="sr-only">
              Groups of Master data
            </caption>
            <thead>
              <tr class="bg-muted text-left text-xs font-semibold uppercase tracking-wide text-muted">
                <th class="w-10 px-3 py-2">
                  <UCheckbox
                    :model-value="allOnPage"
                    :disabled="!selectable.length || (full && !allOnPage)"
                    aria-label="Tick every Group on this page"
                    @update:model-value="togglePage"
                  />
                </th>
                <th class="px-3 py-2">
                  Group
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-default">
              <tr
                v-for="name in shown"
                :key="name"
                :class="blocked(name) ? 'opacity-60' : 'cursor-pointer hover:bg-elevated/50'"
                @click="!blocked(name) && toggle(name, !pickedKeys.has(key(name)))"
              >
                <td
                  class="px-3 py-2 align-top"
                  @click.stop
                >
                  <UCheckbox
                    :model-value="takenKeys.has(key(name)) || pickedKeys.has(key(name))"
                    :disabled="!!blocked(name)"
                    :aria-label="`Add ${name}`"
                    @update:model-value="toggle(name, $event)"
                  />
                </td>
                <td class="px-3 py-2 align-top">
                  <p class="font-medium">
                    {{ name }}
                  </p>
                  <p
                    v-if="blocked(name)"
                    class="text-xs text-muted"
                  >
                    {{ blocked(name) }}
                  </p>
                </td>
              </tr>
              <tr v-if="!shown.length">
                <td
                  colspan="2"
                  class="px-3 py-6 text-center text-muted"
                >
                  {{ q ? 'No Group matches: type it below as another party.' : 'No Groups in Master data yet.' }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="flex items-center justify-end">
          <UPagination
            v-if="found.length > PER_PAGE"
            v-model:page="page"
            :total="found.length"
            :items-per-page="PER_PAGE"
            size="sm"
          />
        </div>

        <UFormField
          label="Another party"
          help="Not a Group of Master data: a vendor, another bank, a regulator…"
          :error="partyError ?? undefined"
        >
          <div class="flex gap-2">
            <UInput
              v-model="party"
              class="w-full"
              :maxlength="TEXT_LIMITS.name"
              placeholder="E.g. PT Vendor Kartu"
              aria-label="Another party"
              @keydown.enter.prevent="addParty"
            />
            <UButton
              color="neutral"
              variant="outline"
              icon="i-lucide-plus"
              label="Add to the selection"
              :disabled="!party.trim()"
              @click="addParty"
            />
          </div>
        </UFormField>

        <div
          v-if="picked.length"
          class="space-y-1.5"
        >
          <p class="text-sm text-muted">
            {{ picked.length }} selected:
          </p>
          <div class="flex flex-wrap gap-1.5">
            <UBadge
              v-for="name in picked"
              :key="name"
              color="neutral"
              variant="subtle"
              :icon="isGroup(name) ? 'i-lucide-users' : 'i-lucide-building-2'"
            >
              {{ name }}
              <UButton
                size="xs"
                color="neutral"
                variant="link"
                icon="i-lucide-x"
                class="-me-1 p-0"
                :aria-label="`Untick ${name}`"
                @click="toggle(name, false)"
              />
            </UBadge>
          </div>
        </div>
      </div>
    </template>
    <template #footer>
      <div class="flex w-full flex-wrap items-center justify-between gap-2">
        <UButton
          color="neutral"
          variant="ghost"
          icon="i-lucide-ban"
          label="None (NA)"
          :disabled="taken.length > 0"
          :title="taken.length ? `NA is for a function without any ${sideLabel.toLowerCase()}: remove the ones listed first.` : `The function has no ${sideLabel.toLowerCase()}.`"
          @click="none"
        />
        <div class="flex gap-2">
          <UButton
            color="neutral"
            variant="ghost"
            label="Cancel"
            @click="open = false"
          />
          <UButton
            icon="i-lucide-plus"
            :label="picked.length ? `Add ${picked.length}` : 'Add'"
            :disabled="!picked.length"
            @click="add"
          />
        </div>
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import type { HazardLinkValue } from '~/composables/useHazardLinks'

/**
 * Data sources > Add categories / Add event types: the source's values as a table, to tick
 * several at once (across pages and searches), as SCCA's Add applications. A value already
 * listed shows, but can't be ticked again.
 */
const props = defineProps<{
  title: string
  /** 'category' | 'event type', for the search, the count and the button. */
  noun: string
  plural: string
  column: string
  recordsLabel: string
  lastLabel: string
  values: HazardLinkValue[]
  taken: string[]
}>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ add: [values: string[]] }>()

const PER_PAGE = 10
const search = ref('')
const page = ref(1)
const picked = ref(new Set<string>())
watch(open, (value) => {
  if (!value) return
  search.value = ''
  page.value = 1
  picked.value = new Set()
})
watch(search, () => {
  page.value = 1
})

const found = computed(() => {
  const text = search.value.trim().toLowerCase()
  return props.values.filter((row) => !text || row.label.toLowerCase().includes(text))
})
const rows = computed(() => found.value.slice((page.value - 1) * PER_PAGE, page.value * PER_PAGE))
const listed = computed(() => new Set(props.taken))
const selectable = computed(() => rows.value.filter((row) => !listed.value.has(row.value)))
const allOnPage = computed(() => selectable.value.length > 0 && selectable.value.every((row) => picked.value.has(row.value)))

function tick(values: string[], on: boolean | 'indeterminate') {
  const next = new Set(picked.value)
  for (const value of values) {
    if (on === true) next.add(value)
    else next.delete(value)
  }
  picked.value = next
}

function add() {
  emit('add', props.values.filter((row) => picked.value.has(row.value)).map((row) => row.value))
  open.value = false
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="title"
    :description="`Tick the ${plural} to add.`"
    :ui="{ content: 'sm:max-w-3xl' }"
  >
    <template #body>
      <div class="space-y-4">
        <UInput
          v-model="search"
          icon="i-lucide-search"
          :placeholder="`Search ${plural}`"
          :aria-label="`Search ${plural}`"
          class="w-full"
          autofocus
        />
        <div class="overflow-x-auto rounded-md border border-default">
          <table class="w-full text-sm">
            <caption class="sr-only">
              {{ title }}
            </caption>
            <thead>
              <tr class="bg-muted text-left text-xs font-semibold tracking-wide text-muted uppercase">
                <th class="w-10 px-3 py-2">
                  <UCheckbox
                    :model-value="allOnPage"
                    :disabled="!selectable.length"
                    aria-label="Tick everything on this page"
                    @update:model-value="(on) => tick(selectable.map((row) => row.value), on)"
                  />
                </th>
                <th class="px-3 py-2">
                  {{ column }}
                </th>
                <th class="px-3 py-2 text-right">
                  {{ recordsLabel }}
                </th>
                <th class="px-3 py-2">
                  {{ lastLabel }}
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-default">
              <tr
                v-for="row in rows"
                :key="row.value"
                :class="listed.has(row.value) ? 'opacity-60' : 'cursor-pointer hover:bg-elevated/50'"
                @click="!listed.has(row.value) && tick([row.value], !picked.has(row.value))"
              >
                <td
                  class="px-3 py-2"
                  @click.stop
                >
                  <UCheckbox
                    :model-value="listed.has(row.value) || picked.has(row.value)"
                    :disabled="listed.has(row.value)"
                    :aria-label="`Add ${row.label}`"
                    @update:model-value="(on) => tick([row.value], on)"
                  />
                </td>
                <td class="px-3 py-2">
                  {{ row.label }}
                  <span
                    v-if="listed.has(row.value)"
                    class="text-xs text-muted"
                  >· already listed</span>
                </td>
                <td class="px-3 py-2 text-right tabular-nums">
                  {{ formatNumber(row.records, 0) }}
                </td>
                <td class="px-3 py-2 whitespace-nowrap">
                  {{ monthYear(row.last) }}
                </td>
              </tr>
              <tr v-if="!rows.length">
                <td
                  colspan="4"
                  class="px-3 py-6 text-center text-muted"
                >
                  No {{ noun }} matches. Change the search.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="flex items-center justify-between gap-3">
          <p class="text-sm text-muted">
            {{ formatNumber(picked.size, 0) }} selected
          </p>
          <UPagination
            v-if="found.length > PER_PAGE"
            v-model:page="page"
            :total="found.length"
            :items-per-page="PER_PAGE"
            size="sm"
          />
        </div>
      </div>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          color="neutral"
          variant="outline"
          label="Cancel"
          @click="open = false"
        />
        <UButton
          icon="i-lucide-plus"
          :label="picked.size ? `Add ${picked.size} ${picked.size === 1 ? noun : plural}` : `Add ${plural}`"
          :disabled="!picked.size"
          @click="add"
        />
      </div>
    </template>
  </UModal>
</template>

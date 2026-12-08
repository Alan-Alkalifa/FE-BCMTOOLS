<script setup lang="ts">
/**
 * The editor of one cell of the Table view (BiancaFunctionTable), over the cell: a box for text
 * and numbers, a bigger box for long text, a list for the choices, and a search of the
 * application list (Part 2a, column G). Enter keeps the value and goes down, Tab goes across,
 * Esc leaves it as it was.
 */
import type { BiancaApplication } from '~/composables/useBianca'
import type { GridChoice, GridKind } from '~/utils/biancaGrid'

export type EditorMove = 'down' | 'up' | 'right' | 'left' | null

const props = defineProps<{
  kind: GridKind
  /** What the cell holds, as text (a value typed to start the edit replaces it). */
  initial: string
  /** Typed to start the edit: the box starts with it, the caret after it. */
  typed?: boolean
  choices?: GridChoice[]
  maxlength?: number
  label: string
}>()
const emit = defineEmits<{
  commit: [value: string | BiancaApplication | 'NA', move: EditorMove]
  cancel: []
}>()

const value = ref(props.initial)
const box = ref<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null>(null)
let done = false
function commit(move: EditorMove = null, picked?: BiancaApplication | 'NA') {
  if (done) return
  done = true
  emit('commit', picked ?? value.value, move)
}
function cancel() {
  if (done) return
  done = true
  emit('cancel')
}

onMounted(() => {
  nextTick(() => {
    const element = box.value
    element?.focus()
    if (props.kind === 'app') return
    if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
      if (props.typed) element.setSelectionRange(element.value.length, element.value.length)
      else element.select()
    }
  })
})

function onKey(event: KeyboardEvent) {
  // The table behind moves on these keys too: the editor's key is the editor's only (else a Tab
  // would move two cells, an Enter go down and open the next cell).
  event.stopPropagation()
  if (event.key === 'Escape') {
    event.preventDefault()
    cancel()
  } else if (event.key === 'Tab') {
    event.preventDefault()
    commit(event.shiftKey ? 'left' : 'right')
  } else if (event.key === 'Enter' && !(props.kind === 'long' && event.shiftKey)) {
    event.preventDefault()
    commit(event.shiftKey ? 'up' : 'down')
  }
}

// --- the choices: a list over the cell, Up / Down to move, Enter or a click to take ----------
const listSize = computed(() => Math.min(8, (props.choices?.length ?? 0) + 1))

// --- the application list (Part 2a, column G) ---------------------------------------------------
const found = ref<BiancaApplication[]>([])
/** The row Enter takes (0 is NA); none until one is searched or moved to. */
const highlighted = ref(-1)
const searching = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined
async function search(term: string) {
  searching.value = true
  try {
    found.value = (await biancaApi.applications(term)).items
  } catch {
    found.value = []
  } finally {
    searching.value = false
    highlighted.value = term && found.value.length ? 1 : -1
  }
}
if (props.kind === 'app') {
  // Started by typing: search what was typed; otherwise show the start of the list.
  search(props.typed ? props.initial.trim() : '')
  watch(value, (term) => {
    clearTimeout(timer)
    timer = setTimeout(() => search(term.trim()), 250)
  })
}
onBeforeUnmount(() => clearTimeout(timer))
/** NA first (no IT system), then the systems found. */
const appRows = computed(() => [{ na: true as const, label: 'NA: no IT application system' }, ...found.value.map((app) => ({ na: false as const, label: app.label, app }))])
function onAppKey(event: KeyboardEvent) {
  event.stopPropagation()
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    highlighted.value = Math.min(highlighted.value + 1, appRows.value.length - 1)
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    highlighted.value = Math.max(highlighted.value - 1, 0)
  } else if (event.key === 'Enter' || event.key === 'Tab') {
    event.preventDefault()
    const row = appRows.value[highlighted.value]
    // Nothing picked: the cell keeps what it had.
    if (!row) return cancel()
    commit(event.key === 'Tab' ? (event.shiftKey ? 'left' : 'right') : 'down', row.na ? 'NA' : row.app)
  } else if (event.key === 'Escape') {
    event.preventDefault()
    cancel()
  } else if (event.key === 'Delete' && !value.value) {
    event.preventDefault()
    commit('down')
  }
}
</script>

<template>
  <!-- Long text: a bigger box over the cell -->
  <div
    v-if="kind === 'long'"
    class="absolute left-0 top-0 z-30 w-80 rounded-md border border-info bg-default p-1 shadow-lg"
    @mousedown.stop
  >
    <textarea
      ref="box"
      v-model="value"
      class="block h-32 w-full resize-y rounded bg-default p-1.5 text-sm outline-none"
      :maxlength="maxlength"
      :aria-label="label"
      @keydown="onKey"
      @blur="commit(null)"
    />
    <p class="flex justify-between px-1 text-[11px] text-muted">
      <span>Enter to keep · Shift+Enter new line · Esc to cancel</span>
      <span v-if="maxlength">{{ value.length }}/{{ maxlength }}</span>
    </p>
  </div>

  <!-- The choices -->
  <select
    v-else-if="kind === 'select' || kind === 'score'"
    ref="box"
    v-model="value"
    :size="listSize"
    class="absolute left-0 top-0 z-30 min-w-full rounded-md border border-info bg-default p-1 text-sm shadow-lg outline-none"
    :aria-label="label"
    @keydown="onKey"
    @click="($event.target as HTMLElement).tagName === 'OPTION' && commit('down')"
    @blur="commit(null)"
    @mousedown.stop
  >
    <option value="">
      (empty)
    </option>
    <option
      v-for="choice in choices"
      :key="choice.value"
      :value="choice.value"
      :disabled="choice.disabled"
    >
      {{ choice.label }}
    </option>
  </select>

  <!-- The application list -->
  <div
    v-else-if="kind === 'app'"
    class="absolute left-0 top-0 z-30 w-80 rounded-md border border-info bg-default shadow-lg"
    @mousedown.stop
  >
    <input
      ref="box"
      v-model="value"
      class="block w-full border-b border-default bg-default px-2 py-1.5 text-sm outline-none"
      placeholder="Search by name or code"
      :aria-label="label"
      @keydown="onAppKey"
      @blur="cancel"
    >
    <ul
      class="max-h-60 overflow-y-auto py-1 text-sm"
      role="listbox"
    >
      <li
        v-for="(row, i) in appRows"
        :key="row.label"
        role="option"
        :aria-selected="i === highlighted"
        class="cursor-pointer px-2 py-1"
        :class="i === highlighted ? 'bg-primary/10 text-primary' : 'hover:bg-elevated'"
        @mousedown.prevent="commit('down', row.na ? 'NA' : row.app)"
      >
        {{ row.label }}
      </li>
      <li
        v-if="searching"
        class="px-2 py-1 text-muted"
      >
        Searching…
      </li>
      <li
        v-else-if="!found.length"
        class="px-2 py-1 text-muted"
      >
        No active application matches.
      </li>
    </ul>
  </div>

  <!-- Text and numbers -->
  <input
    v-else
    ref="box"
    v-model="value"
    class="absolute inset-0 z-30 w-full min-w-full rounded-none border-2 border-info bg-default px-2 text-sm outline-none"
    :class="kind === 'number' || kind === 'int' ? 'text-right tabular-nums' : ''"
    :inputmode="kind === 'number' || kind === 'int' ? 'decimal' : undefined"
    :maxlength="maxlength"
    :aria-label="label"
    @keydown="onKey"
    @blur="commit(null)"
    @mousedown.stop
  >
</template>

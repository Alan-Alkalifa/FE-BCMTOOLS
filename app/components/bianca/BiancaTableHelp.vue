<script setup lang="ts">
/**
 * "How to use" of the Table view of the business functions: a short recording of the toolbar
 * (tick functions, Set value, Copy from function, Use the workbook's MTD, Duplicate, Remove, Fill
 * down) with the same steps in words under it. The video is a static file in public/help.
 */
const open = ref(false)
// Bound, not a plain src: Vite would bundle it as an import.
const VIDEO = '/help/bianca-table.mp4'

const STEPS = [
  { icon: 'i-lucide-square-check', title: 'Tick functions', text: 'Tick the box on the left of each function to act on. The buttons work on the functions ticked.' },
  { icon: 'i-lucide-pencil-line', title: 'Set value', text: 'Pick a column and a value: every function ticked gets it.' },
  { icon: 'i-lucide-clipboard-copy', title: 'Copy from function', text: 'Pick a function and the Parts: the functions ticked take its values (their names stay).' },
  { icon: 'i-lucide-wand-sparkles', title: 'Use the workbook\'s MTD', text: 'Part 1 only: the Suggested MTD becomes the one the workbook\'s rule gives for the impact.' },
  { icon: 'i-lucide-copy-plus', title: 'Duplicate', text: 'Adds a copy under each function ticked, named "(copy)": rename it.' },
  { icon: 'i-lucide-trash-2', title: 'Remove', text: 'Removes the functions ticked. Undo (Ctrl+Z) brings them back until you leave the page.' },
  { icon: 'i-lucide-arrow-down-to-line', title: 'Fill down', text: 'Pick cells down a column (Shift and the arrows, or drag): the first one goes down the others. Ctrl+D does the same.' },
]
</script>

<template>
  <UButton
    color="neutral"
    variant="ghost"
    size="sm"
    icon="i-lucide-circle-play"
    label="How to use"
    @click="open = true"
  />
  <UModal
    v-model:open="open"
    title="How to use the table"
    description="Tick functions, then act on them; or pick cells and fill them down."
    :ui="{ content: 'sm:max-w-3xl' }"
  >
    <template #body>
      <video
        v-if="open"
        class="w-full rounded-md border border-default bg-black"
        :src="VIDEO"
        controls
        autoplay
        muted
        playsinline
        aria-label="Recording: how to use the table of business functions"
      />
      <ul class="mt-4 space-y-2">
        <li
          v-for="step in STEPS"
          :key="step.title"
          class="flex gap-2 text-sm"
        >
          <UIcon
            :name="step.icon"
            class="mt-0.5 size-4 shrink-0 text-muted"
          />
          <span><span class="font-medium">{{ step.title }}:</span> {{ step.text }}</span>
        </li>
      </ul>
    </template>
  </UModal>
</template>

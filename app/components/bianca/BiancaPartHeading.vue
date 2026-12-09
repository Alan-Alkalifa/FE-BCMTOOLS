<script setup lang="ts">
import { BIANCA_PARTS, biancaPartInfo, type BiancaPart } from '~/utils/biancaParts'

/**
 * The sheet's heading in the workbook, over a part in the form (BiancaFunctionEditor) and in the
 * Table view (BiancaForm): the part, its objective and instructions, and Show Guidance on the right.
 */
const props = defineProps<{
  part: BiancaPart
  /** The guidance panel is open: it closes from its own button. */
  referenceOpen?: boolean
}>()
const emit = defineEmits<{ 'toggle-reference': [], 'quiet-hint': [] }>()
/** The hint at Show Guidance ("You can see the details here"). */
const hint = defineModel<boolean>('hint', { default: false })

const info = computed(() => biancaPartInfo(props.part))
const partIndex = computed(() => BIANCA_PARTS.findIndex((item) => item.value === props.part))
/** The guidance texts, as BIA configuration › Guides sets them (or their defaults). */
const t = useBiancaText()
const objective = computed(() => t(`part_${props.part}_objective`))
const notes = computed(() => t(`part_${props.part}_notes`).split('\n').map((line) => line.trim()).filter(Boolean))
/** Part 4's sheet has no REFERENCE box. */
const hasReference = computed(() => ['p1', 'p2a', 'p2b', 'p3'].includes(props.part))
</script>

<template>
  <div class="space-y-2 rounded-md border border-default bg-elevated/40 p-3">
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <p class="text-xs font-medium text-muted">
          Part {{ partIndex + 1 }} of {{ BIANCA_PARTS.length }}
        </p>
        <h3 class="text-sm font-semibold">
          {{ info.title }}
        </h3>
      </div>
      <UPopover
        v-if="hasReference && !referenceOpen"
        v-model:open="hint"
        :content="{ side: 'bottom', align: 'end', sideOffset: 4, onOpenAutoFocus: (event: Event) => event.preventDefault() }"
        arrow
      >
        <!-- Always on the right, as long as the title is -->
        <UButton
          color="neutral"
          variant="link"
          icon="i-lucide-book-open"
          label="Show Guidance"
          class="shrink-0 px-0"
          @click="hint = false; emit('toggle-reference')"
        />
        <template #content>
          <div class="max-w-60 space-y-2 p-3 text-xs">
            <div class="flex items-start gap-2">
              <UIcon
                name="i-lucide-info"
                class="mt-px size-4 shrink-0 text-primary"
              />
              <p>You can see the details here: the workbook's guidance for this part.</p>
            </div>
            <div class="flex justify-end">
              <UButton
                size="xs"
                label="Got it!"
                @click="emit('quiet-hint')"
              />
            </div>
          </div>
        </template>
      </UPopover>
    </div>
    <p class="text-sm">
      <span class="font-medium">Objective:</span> {{ objective }}
    </p>
    <ul
      v-if="notes.length"
      class="list-disc space-y-0.5 ps-5 text-sm text-muted"
    >
      <li
        v-for="line in notes"
        :key="line"
      >
        {{ line }}
      </li>
    </ul>
  </div>
</template>

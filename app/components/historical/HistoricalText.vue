<script setup lang="ts">
/** Master data › Historical data: a long text of one record (a description, the places a
 *  warning covers, where an earthquake was felt), opened from the table's "View more". Each line
 *  of the text is a paragraph; only a list becomes bullet points: the list after a colon
 *  ("especially in: A, B, C") and a line that is only a list ("II Bogor, II Depok, II Bekasi"). */
const props = defineProps<{ title: string, text: string }>()

type Point = { text: string, items: string[] }

/** At least this many comma-separated parts make a list. */
const LIST_MIN = 3
/** A part longer than this is a clause of a sentence, not an item of a list. */
const ITEM_MAX = 60

function items(value: string) {
  const parts = value.replace(/\.\s*$/, '').split(',').map((part) => part.trim()).filter(Boolean)
  return parts.length >= LIST_MIN && parts.every((part) => part.length <= ITEM_MAX) ? parts : null
}

const points = computed<Point[]>(() => props.text
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter(Boolean)
  .map((line) => {
    const colon = line.lastIndexOf(':')
    const listed = colon >= 0 ? items(line.slice(colon + 1)) : null
    if (listed) return { text: line.slice(0, colon + 1), items: listed }
    const whole = items(line)
    return whole ? { text: '', items: whole } : { text: line, items: [] }
  }))
/** A text that is a single list shows its items as the bullets themselves. */
const onlyItems = computed(() => points.value.length === 1 && !points.value[0]!.text ? points.value[0]!.items : null)
</script>

<template>
  <UModal
    :title="title"
    :ui="{ content: 'sm:max-w-2xl' }"
  >
    <template #body>
      <ul
        v-if="onlyItems"
        class="list-disc columns-1 gap-8 ps-5 text-sm sm:columns-2"
      >
        <li
          v-for="(item, index) in onlyItems"
          :key="index"
          class="break-inside-avoid"
        >
          {{ item }}
        </li>
      </ul>
      <div
        v-else
        class="space-y-2 text-sm"
        data-testid="historical-text"
      >
        <template
          v-for="(point, index) in points"
          :key="index"
        >
          <p v-if="point.text">
            {{ point.text }}
          </p>
          <ul
            v-if="point.items.length"
            class="list-disc columns-1 gap-8 ps-5 sm:columns-3"
          >
            <li
              v-for="(item, itemIndex) in point.items"
              :key="itemIndex"
              class="break-inside-avoid"
            >
              {{ item }}
            </li>
          </ul>
        </template>
      </div>
    </template>
  </UModal>
</template>

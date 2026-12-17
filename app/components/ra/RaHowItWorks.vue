<script setup lang="ts">
/**
 * The "How RA works" card beside the Building details card: one step per line of the version's
 * text (RA configuration > Statements and notes), as a numbered list. The last line is a closing
 * line when it has no label ("Details: ...") and there are more than two lines. Nothing shows
 * when the version has no text.
 */
const props = defineProps<{ text?: string | null }>()

const steps = computed(() => (props.text ?? '').split('\n').map((line) => line.trim()).filter(Boolean))
const closing = computed(() => (steps.value.length > 2 && !steps.value.at(-1)!.includes(':') ? steps.value.at(-1) : null))
const list = computed(() => (closing.value ? steps.value.slice(0, -1) : steps.value))
defineExpose({ visible: computed(() => list.value.length > 0) })
</script>

<template>
  <UCard
    v-if="list.length"
    class="lg:sticky lg:top-6"
  >
    <template #header>
      <h2 class="text-lg font-semibold">
        How RA works
      </h2>
    </template>
    <div
      class="space-y-4 text-sm"
      data-testid="how-ra-works"
    >
      <ol class="list-decimal space-y-3 pl-5">
        <li
          v-for="step in list"
          :key="step"
        >
          {{ step }}
        </li>
      </ol>
      <p v-if="closing">
        {{ closing }}
      </p>
    </div>
  </UCard>
</template>

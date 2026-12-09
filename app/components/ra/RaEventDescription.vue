<script setup lang="ts">
/**
 * An event's description as plain text (never HTML), clamped to two lines. When it is longer, a
 * Show more / Show less button opens it. The full text always stays in the page: the clamp is
 * only how it is drawn, so find in page, copy and screen readers still reach all of it.
 */
const props = defineProps<{ text: string | null, id: string }>()

const open = ref(false)
const body = ref<HTMLElement | null>(null)
const clamped = ref(false)
let observer: ResizeObserver | undefined

/** Whether the closed text is cut: only then does the toggle make sense. */
function measure() {
  const element = body.value
  if (element && !open.value) clamped.value = element.scrollHeight > element.clientHeight + 1
}

onMounted(() => {
  measure()
  if (body.value && typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(measure)
    observer.observe(body.value)
  }
})
onBeforeUnmount(() => observer?.disconnect())
watch(() => props.text, () => nextTick(measure))
</script>

<template>
  <div
    v-if="text"
    class="min-w-64 max-w-md"
  >
    <p
      :id="id"
      ref="body"
      class="whitespace-pre-line break-words"
      :class="open ? '' : 'line-clamp-2'"
      v-text="text"
    />
    <UButton
      v-if="clamped || open"
      size="xs"
      color="neutral"
      variant="link"
      class="px-0"
      :label="open ? 'Show less' : 'Show more'"
      :aria-expanded="open"
      :aria-controls="id"
      @click="open = !open"
    />
  </div>
</template>

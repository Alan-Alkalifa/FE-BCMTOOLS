<script setup lang="ts">
/** Master data › Historical data: a long text of one record (a description, the places a
 *  warning covers), opened from the table's "Read". */
defineProps<{ title: string, text: string }>()
</script>

<template>
  <UModal
    :title="title"
    :ui="{ content: 'sm:max-w-2xl' }"
  >
    <template #body>
      <p class="text-sm whitespace-pre-line">
        {{ text }}
      </p>
    </template>
  </UModal>
</template>

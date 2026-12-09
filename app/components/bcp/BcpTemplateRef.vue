<script setup lang="ts">
/**
 * Where a block sits in Template BCP Unit Kerja ver.23 (a chapter or a lampiran), shown under its
 * title instead of in it: a tab groups the lampiran by topic, so their numbers are not in order
 * (Staff holds Lampiran 3, 4 and 14) and leading a heading with them read as a broken sequence.
 */
defineProps<{ part: string }>()
</script>

<template>
  <p class="mt-1 text-xs text-muted">
    Template ver.23: {{ part }}
  </p>
</template>

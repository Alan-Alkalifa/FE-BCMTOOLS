<script setup lang="ts">
import type { BiancaOrgStructureVersion } from '~/composables/useBianca'

/**
 * Every organisation structure the BIA had (MoM 9 Dec: kept for audit). A replaced or removed
 * file stays, with who uploaded it and who replaced or removed it, and still downloads. Shown
 * once there is more than the current file.
 */
const props = defineProps<{ versions: BiancaOrgStructureVersion[] }>()

const shown = computed(() => props.versions.length > 1 || props.versions.some((item) => !item.current))
const open = ref(false)

function size(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  return bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`
}
function state(item: BiancaOrgStructureVersion) {
  if (item.current) return { label: 'Current', color: 'success' as const }
  return item.superseded === 'removed'
    ? { label: 'Removed', color: 'error' as const }
    : { label: 'Replaced', color: 'neutral' as const }
}
</script>

<template>
  <div
    v-if="shown"
    class="rounded-lg border border-default"
  >
    <button
      type="button"
      class="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm"
      :aria-expanded="open"
      @click="open = !open"
    >
      <span class="flex items-center gap-2 font-medium">
        <UIcon
          name="i-lucide-history"
          class="size-4 text-muted"
        />
        File history
        <UBadge
          :label="String(versions.length)"
          color="neutral"
          variant="subtle"
          size="sm"
        />
      </span>
      <span class="text-xs text-muted">
        {{ open ? 'Hide' : 'Every version is kept for audit' }}
      </span>
    </button>
    <ul
      v-if="open"
      class="divide-y divide-default border-t border-default"
    >
      <li
        v-for="item in versions"
        :key="item.id"
        class="flex flex-wrap items-center justify-between gap-3 px-3 py-2 text-sm"
      >
        <div class="min-w-0">
          <p class="flex items-center gap-2">
            <span class="text-xs text-muted tabular-nums">v{{ item.version }}</span>
            <span class="truncate font-medium text-highlighted">{{ item.filename }}</span>
            <UBadge
              :label="state(item).label"
              :color="state(item).color"
              variant="subtle"
              size="sm"
            />
          </p>
          <p class="text-xs text-muted">
            {{ size(item.size) }}
            <template v-if="item.uploaded_by || item.uploaded_at">
              · Uploaded by {{ item.uploaded_by || '—' }}, {{ formatDateTime(item.uploaded_at) }}
            </template>
            <template v-if="!item.current">
              · {{ item.superseded === 'removed' ? 'Removed' : 'Replaced' }} by {{ item.superseded_by || '—' }}, {{ formatDateTime(item.superseded_at) }}
            </template>
          </p>
        </div>
        <UButton
          :to="item.url"
          external
          download
          color="neutral"
          variant="ghost"
          size="xs"
          icon="i-lucide-download"
          :aria-label="`Download ${item.filename} (version ${item.version})`"
        />
      </li>
    </ul>
  </div>
</template>

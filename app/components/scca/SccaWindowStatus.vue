<script setup lang="ts">
import type { SccaReasonWindow } from '~/composables/useScca'

/**
 * Assessment windows today, for the pages where SCCAs are started (Manage, New assessment).
 * Shows nothing while every reason is open all year. When a "Windows only" reason is closed:
 * a warning with its next window (or that none is planned), what can still be started, and
 * the BCM window exception route. When all of them are open: a short note with the end dates.
 */
const props = withDefaults(defineProps<{
  /** Only show the banner when at least one Windows-only reason is closed. */
  closedOnly?: boolean
}>(), { closedOnly: false })

const { data } = useSccaWindows()

const limited = computed(() => (data.value?.reasons ?? []).filter((row) => row.availability === 'windows'))
const closed = computed(() => limited.value.filter((row) => !row.open))
const open = computed(() => limited.value.filter((row) => row.open))
const allYear = computed(() => (data.value?.reasons ?? []).filter((row) => row.availability === 'all_year').map((row) => row.label))

function closedLine(row: SccaReasonWindow) {
  if (!row.next_window) return `${row.label}: closed, no window planned yet.`
  return `${row.label}: closed. The next window, ${row.next_window.name}, opens on ${formatDate(row.next_window.starts_on)} and closes on ${formatDate(row.next_window.ends_on)}.`
}

function openLine(row: SccaReasonWindow) {
  const window = row.window!
  const cutoff = row.kind === 'annual' && window.due_by ? ` (applications due by ${formatDate(window.due_by)})` : ''
  return `${row.label}: open until ${formatDate(window.ends_on)}${cutoff}.`
}

const banner = computed(() => {
  if (!limited.value.length) return null
  if (closed.value.length) {
    const title = closed.value.length === limited.value.length
      ? 'Assessment windows are closed'
      : `The ${closed.value.map((row) => row.label).join(' and ')} window is closed`
    const lines = [
      ...closed.value.map(closedLine),
      ...open.value.map(openLine),
      allYear.value.length ? `${allYear.value.join(' and ')} can be started at any time.` : null,
      'For an urgent case, BCM Admin can open one application with a window exception.',
    ].filter(Boolean)
    return { color: 'warning' as const, icon: 'i-lucide-calendar-x', title, lines }
  }
  if (props.closedOnly) return null
  return {
    color: 'info' as const,
    icon: 'i-lucide-calendar-check',
    title: 'Assessment windows are open',
    lines: open.value.map(openLine),
  }
})
</script>

<template>
  <UAlert
    v-if="banner"
    :color="banner.color"
    variant="subtle"
    :icon="banner.icon"
    :title="banner.title"
    role="status"
  >
    <template #description>
      <ul class="mt-1 space-y-0.5">
        <li
          v-for="line in banner.lines"
          :key="line!"
        >
          {{ line }}
        </li>
      </ul>
    </template>
  </UAlert>
</template>

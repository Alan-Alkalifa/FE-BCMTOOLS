<script setup lang="ts">
export type BiancaGapTab = 'details' | 'impact' | 'dependencies' | 'recovery'
export type BiancaGapMap = Partial<Record<BiancaGapTab, string[]>>

const props = withDefaults(defineProps<{
  gaps?: BiancaGapMap | null
  status?: string
}>(), {
  gaps: () => ({}),
  status: undefined,
})

const emit = defineEmits<{
  check: [payload: { tab: BiancaGapTab, message: string }]
}>()

const TABS: Array<{ value: BiancaGapTab, label: string, shortLabel: string }> = [
  { value: 'details', label: 'Details & personnel', shortLabel: 'Details' },
  { value: 'impact', label: 'Impact assessment', shortLabel: 'Impact' },
  { value: 'dependencies', label: 'IT & non-IT dependencies', shortLabel: 'Dependencies' },
  { value: 'recovery', label: 'Recovery', shortLabel: 'Recovery' },
]

const panelId = useId()
const expanded = ref(false)
const activeTab = ref<'all' | BiancaGapTab>('all')

const normalized = computed<Record<BiancaGapTab, string[]>>(() => ({
  details: props.gaps?.details ?? [],
  impact: props.gaps?.impact ?? [],
  dependencies: props.gaps?.dependencies ?? [],
  recovery: props.gaps?.recovery ?? [],
}))

const tabCounts = computed(() =>
  TABS
    .map((tab) => ({
      ...tab,
      count: normalized.value[tab.value].length,
    }))
    .filter((tab) => tab.count > 0),
)

const gapCount = computed(() =>
  tabCounts.value.reduce((sum, item) => sum + item.count, 0),
)

const activeTabLabel = computed(() =>
  TABS.find((tab) => tab.value === activeTab.value)?.shortLabel ?? 'All',
)

const visibleItems = computed(() => {
  const tabsToShow = activeTab.value === 'all'
    ? tabCounts.value
    : tabCounts.value.filter((tab) => tab.value === activeTab.value)

  return tabsToShow.flatMap((tab) =>
    normalized.value[tab.value].map((message) => ({
      tab: tab.value,
      tabLabel: tab.shortLabel,
      message,
    })),
  )
})

watch(() => props.gaps, () => {
  if (gapCount.value === 0) {
    expanded.value = false
    activeTab.value = 'all'
    return
  }
  if (activeTab.value !== 'all' && normalized.value[activeTab.value].length === 0) {
    activeTab.value = 'all'
  }
})

function toggleExpanded() {
  expanded.value = !expanded.value
  if (expanded.value && activeTab.value !== 'all' && normalized.value[activeTab.value].length === 0) {
    activeTab.value = 'all'
  }
}

function selectCategoryPill(tab: BiancaGapTab) {
  if (expanded.value && activeTab.value === tab) {
    expanded.value = false
    return
  }
  activeTab.value = tab
  expanded.value = true
}
</script>

<template>
  <div
    class="rounded-md border px-3 py-2"
    :class="gapCount ? 'border-warning/40 bg-warning/5' : 'border-default bg-default'"
  >
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex min-w-0 flex-wrap items-center gap-1.5">
        <p
          class="flex items-center gap-1.5 text-xs font-medium"
          :class="gapCount ? 'text-warning' : 'text-success'"
        >
          <UIcon
            :name="gapCount ? 'i-lucide-triangle-alert' : 'i-lucide-circle-check'"
            class="size-3.5 shrink-0"
          />
          <span>{{ gapCount ? `Gap check: ${gapCount} gap${gapCount === 1 ? '' : 's'}` : 'Gap check: no gaps' }}</span>
        </p>

        <template v-if="gapCount">
          <UButton
            v-for="tab in tabCounts"
            :key="tab.value"
            type="button"
            size="xs"
            :color="expanded && activeTab === tab.value ? 'warning' : 'neutral'"
            :variant="expanded && activeTab === tab.value ? 'subtle' : 'soft'"
            :label="`${tab.shortLabel} (${tab.count})`"
            @click="selectCategoryPill(tab.value)"
          />
        </template>
      </div>

      <UButton
        v-if="gapCount"
        type="button"
        size="xs"
        color="neutral"
        variant="outline"
        :trailing-icon="expanded ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
        :label="expanded ? 'Hide gaps' : 'View gaps'"
        :aria-expanded="expanded"
        :aria-controls="panelId"
        class="shrink-0"
        @click="toggleExpanded"
      />
    </div>

    <div
      v-if="expanded && gapCount"
      :id="panelId"
      class="mt-2 space-y-1.5 border-t border-warning/20 pt-2"
    >
      <div
        v-if="activeTab !== 'all' || status === 'draft'"
        class="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted"
      >
        <div
          v-if="activeTab !== 'all'"
          class="flex items-center gap-1.5"
        >
          <span>Showing <strong class="font-medium text-highlighted">{{ activeTabLabel }}</strong> ({{ visibleItems.length }})</span>
          <UButton
            type="button"
            size="xs"
            variant="link"
            color="primary"
            label="Show all"
            class="h-auto p-0 text-[11px]"
            @click="activeTab = 'all'"
          />
        </div>
        <p
          v-if="status === 'draft'"
          class="ml-auto"
        >
          Gaps don't block Submit. Explain them in the justification notes on Part 2a, Part 2b or the RA Questionnaire.
        </p>
      </div>

      <ul class="max-h-56 divide-y divide-default overflow-y-auto rounded-md border border-default bg-default">
        <li
          v-for="(row, idx) in visibleItems"
          :key="`${row.tab}-${idx}-${row.message}`"
          class="flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs"
        >
          <div class="flex min-w-0 flex-1 items-start gap-2">
            <UBadge
              size="xs"
              color="neutral"
              variant="subtle"
              :label="row.tabLabel"
              class="mt-0.5 shrink-0"
            />
            <span class="min-w-0 flex-1 leading-snug text-highlighted">{{ row.message }}</span>
          </div>
          <UButton
            type="button"
            color="warning"
            variant="soft"
            size="xs"
            icon="i-lucide-locate-fixed"
            label="Check"
            class="shrink-0"
            @click="emit('check', { tab: row.tab, message: row.message })"
          />
        </li>
      </ul>
    </div>
  </div>
</template>

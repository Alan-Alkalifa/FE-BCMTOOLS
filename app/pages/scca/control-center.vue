<script setup lang="ts">
import type { SccaControlFilters, SccaControlTab } from '~/composables/useSccaControlCenter'

/**
 * SCCA > BCM Control Center (BCM Admin and Administrator, `scca.control_center.view`): one
 * helicopter view of the SCCA module (PRD 10 Dec 2026). Three tabs, the tab in the URL:
 *
 * - Overview: KPIs, window campaign, BCM board and exceptions summaries, renewals,
 *   configuration status, reminder and email health, Needs attention, with quick actions.
 * - BCM board (`scca.approval.manage`): moved here from SCCA > Approval.
 * - Window exceptions (`scca.window.exception`): moved here from SCCA > Window exceptions.
 *
 * Each tab keeps its own filters in the URL; switching tabs clears them. Only the tab shown is
 * mounted, so a tab reads its filters from the URL alone and loads fresh when it comes back.
 */
definePageMeta({ permission: 'scca.control_center.view' })

const route = useRoute()
const router = useRouter()
const { can } = useAuth()

const boardAllowed = computed(() => can('scca.approval.manage'))
const exceptionsAllowed = computed(() => can('scca.window.exception'))

const tab = computed<SccaControlTab>({
  get: () => {
    const value = route.query.tab
    if (value === 'board' && boardAllowed.value) return 'board'
    if (value === 'exceptions' && exceptionsAllowed.value) return 'exceptions'
    return 'overview'
  },
  set: (value) => router.replace({ query: { tab: value === 'overview' ? undefined : value } }),
})

// The Overview filters live in the URL.
const filters = computed<SccaControlFilters>({
  get: () => {
    const picked: SccaControlFilters = {}
    for (const key of SCCA_CONTROL_FILTER_KEYS) {
      const value = route.query[key]
      if (typeof value === 'string' && value) picked[key] = value
    }
    return picked
  },
  set: (value) => router.replace({ query: Object.fromEntries(Object.entries(value).filter(([, v]) => v)) }),
})

const tabs = computed(() => [
  { label: 'Overview', value: 'overview', icon: 'i-lucide-layout-dashboard', slot: 'overview' as const },
  ...(boardAllowed.value ? [{ label: 'BCM board', value: 'board', icon: 'i-lucide-kanban', slot: 'board' as const }] : []),
  ...(exceptionsAllowed.value ? [{ label: 'Window exceptions', value: 'exceptions', icon: 'i-lucide-calendar-clock', slot: 'exceptions' as const }] : []),
])
</script>

<template>
  <AppPage
    title="BCM Control Center"
    icon="i-lucide-layout-dashboard"
    description="Every SCCA in flight in one view. Act from a panel, or open the full list."
    :crumbs="[{ label: 'SCCA' }, { label: 'BCM Control Center' }]"
  >
    <UTabs
      v-model="tab"
      :items="tabs"
      variant="link"
      :unmount-on-hide="false"
    >
      <template #overview>
        <SccaControlOverview
          v-if="tab === 'overview'"
          class="mt-4"
          :filters="filters"
          @update:filters="filters = $event"
        />
      </template>
      <template
        v-if="boardAllowed"
        #board
      >
        <SccaBoardPanel
          v-if="tab === 'board'"
          class="mt-4"
        />
      </template>
      <template
        v-if="exceptionsAllowed"
        #exceptions
      >
        <SccaWindowExceptionsPanel
          v-if="tab === 'exceptions'"
          class="mt-4"
        />
      </template>
    </UTabs>
  </AppPage>
</template>

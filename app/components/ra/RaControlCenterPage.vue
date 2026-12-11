<script setup lang="ts">
import type { RaControlFilters, RaControlTab } from '~/composables/useRaControlCenter'

/**
 * RA HO and RA Branch > BCM Control Center (BCM Admin and Administrator,
 * `ra.control_center.view` / `ra_branch.control_center.view`), one per module as SCCA's: one
 * view of every RA in flight. Three tabs, the tab in the URL:
 *
 * - Overview: key figures, window campaign, BCM board and exceptions summaries, renewals,
 *   configuration status, reminder and email health, Needs attention, with quick actions.
 * - BCM board (`ra.manage` / `ra_branch.manage`): moved here from RA Approval.
 * - Window exceptions (`ra.window.exception` / `ra_branch.window.exception`): moved here from
 *   the module's Window exceptions page.
 *
 * Each tab keeps its own filters in the URL; switching tabs clears them. Only the tab shown is
 * mounted, so a tab reads its filters from the URL alone and loads fresh when it comes back.
 */
const ra = useRaModule()
const route = useRoute()
const router = useRouter()
const { can } = useAuth()

const boardAllowed = computed(() => can(ra.value.perm.manage))
const exceptionsAllowed = computed(() => can(ra.value.perm.windowException))

const tab = computed<RaControlTab>({
  get: () => {
    const value = route.query.tab
    if (value === 'board' && boardAllowed.value) return 'board'
    if (value === 'exceptions' && exceptionsAllowed.value) return 'exceptions'
    return 'overview'
  },
  set: (value) => router.replace({ query: { tab: value === 'overview' ? undefined : value } }),
})

// The Overview filters live in the URL.
const filters = computed<RaControlFilters>({
  get: () => {
    const picked: RaControlFilters = {}
    for (const key of RA_CONTROL_FILTER_KEYS) {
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
    :description="`Every ${ra.title} RA in flight in one view. Act from a panel, or open the full list.`"
    :crumbs="[{ label: ra.title, to: raPath(ra.kind, 'monitoring') }, { label: 'BCM Control Center' }]"
  >
    <UTabs
      v-model="tab"
      :items="tabs"
      variant="link"
      :unmount-on-hide="false"
    >
      <template #overview>
        <RaControlOverview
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
        <RaBoardPanel
          v-if="tab === 'board'"
          class="mt-4"
        />
      </template>
      <template
        v-if="exceptionsAllowed"
        #exceptions
      >
        <RaWindowExceptionsPanel
          v-if="tab === 'exceptions'"
          class="mt-4"
        />
      </template>
    </UTabs>
  </AppPage>
</template>

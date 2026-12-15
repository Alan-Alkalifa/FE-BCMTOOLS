<script setup lang="ts">
import type { BiancaControlFilters, BiancaControlTab } from '~/composables/useBiancaControlCenter'

/**
 * BIA > BCM Control Center (BCM Admin and Administrator, `bianca.control_center.view`): one
 * helicopter view of the BIA module (MoM 14 Dec 2026), as in the other modules. Three tabs,
 * the tab in the URL:
 *
 * - Overview: KPIs, window campaign, BCM board and exceptions summaries, renewals,
 *   configuration status, reminder and email health, Needs attention, with quick actions.
 * - BCM board (`bianca.approval.manage`): moved here from BIA > Approval.
 * - Window exceptions (`bianca.window.exception`): moved here from BIA > Window exceptions.
 *
 * Each tab keeps its own filters in the URL; switching tabs clears them. Only the tab shown is
 * mounted, so a tab reads its filters from the URL alone and loads fresh when it comes back.
 */
definePageMeta({ permission: 'bianca.control_center.view' })

const route = useRoute()
const router = useRouter()
const { can } = useAuth()

const boardAllowed = computed(() => can('bianca.approval.manage'))
const exceptionsAllowed = computed(() => can('bianca.window.exception'))

const tab = computed<BiancaControlTab>({
  get: () => {
    const value = route.query.tab
    if (value === 'board' && boardAllowed.value) return 'board'
    if (value === 'exceptions' && exceptionsAllowed.value) return 'exceptions'
    return 'overview'
  },
  set: (value) => router.replace({ query: { tab: value === 'overview' ? undefined : value } }),
})

// The Overview filters live in the URL.
const filters = computed<BiancaControlFilters>({
  get: () => {
    const picked: BiancaControlFilters = {}
    for (const key of BIANCA_CONTROL_FILTER_KEYS) {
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
    description="Every BIA in flight in one view. Act from a panel, or open the full list."
    :crumbs="[{ label: 'BIA' }, { label: 'BCM Control Center' }]"
  >
    <UTabs
      v-model="tab"
      :items="tabs"
      variant="link"
      :unmount-on-hide="false"
    >
      <template #overview>
        <BiancaControlOverview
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
        <BiancaBoardPanel
          v-if="tab === 'board'"
          class="mt-4"
        />
      </template>
      <template
        v-if="exceptionsAllowed"
        #exceptions
      >
        <BiancaWindowExceptionsPanel
          v-if="tab === 'exceptions'"
          class="mt-4"
        />
      </template>
    </UTabs>
  </AppPage>
</template>

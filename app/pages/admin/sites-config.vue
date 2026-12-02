<script setup lang="ts">
/**
 * Administration > Sites configuration: the live settings of the Sites menu, not versioned.
 * Whether each hazard is a disaster or an incident, and BMKG's earthquakes on the building map.
 * Read with sites.config.view, changed with sites.config.manage.
 *
 * Sites configuration is closed: it keeps only Disaster or incident and Earthquakes. Don't add
 * tabs or settings to it. New live settings go to RA configuration as a live tab, or to the page
 * they belong to. (The past disasters and the emergency places moved to RA configuration; their
 * old links open it, middleware/01.moved-pages.global.ts.)
 */
definePageMeta({ permission: 'sites.config.view' })

const route = useRoute()
const router = useRouter()

const tab = computed<SitesConfigTab>({
  get: () => (SITES_CONFIG_TABS.includes(route.query.tab as SitesConfigTab) ? route.query.tab as SitesConfigTab : 'hazard-types'),
  set: (value) => router.replace({ query: { ...route.query, tab: value === 'hazard-types' ? undefined : value } }),
})
// Closed: exactly these two tabs (see the note at the top). A new tab fails e2e/ui/sites-config.spec.ts.
const tabItems = [
  { label: 'Disaster or incident', value: 'hazard-types', icon: 'i-lucide-split', slot: 'hazard-types' },
  { label: 'Earthquakes', value: 'earthquakes', icon: 'i-lucide-activity', slot: 'earthquakes' },
]
</script>

<template>
  <AppPage
    title="Sites configuration"
    icon="i-lucide-map-pinned"
    description="Disaster or incident per hazard, and the earthquakes on the building map."
    :crumbs="[{ label: 'Administration' }, { label: 'Sites configuration' }]"
  >
    <UTabs
      v-model="tab"
      :items="tabItems"
      variant="link"
      class="min-w-0"
      :ui="{ list: 'overflow-x-auto overflow-y-hidden [scrollbar-width:thin]', indicator: 'bottom-0', trigger: 'shrink-0' }"
    >
      <template #hazard-types>
        <AdminSitesConfigHazardTypes class="mt-4" />
      </template>
      <template #earthquakes>
        <AdminSitesConfigEarthquakes class="mt-4" />
      </template>
    </UTabs>
  </AppPage>
</template>

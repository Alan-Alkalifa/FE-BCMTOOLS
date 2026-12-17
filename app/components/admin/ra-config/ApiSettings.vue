<script setup lang="ts">
/**
 * RA configuration > API settings: every outside source BCM Tools reads, listed on the left like
 * Hazards and guides, the one picked on the right (?api=). The others stay in the page, so
 * changes not saved yet are still there on return.
 */
const APIS = [
  { value: 'bnpb', label: 'BNPB past disasters' },
  { value: 'who', label: 'WHO outbreak news' },
  { value: 'openaq', label: 'OpenAQ air quality' },
  { value: 'weather', label: 'BMKG weather warnings' },
  { value: 'waqi', label: 'WAQI stations' },
  { value: 'gdelt', label: 'GDELT incident news' },
  { value: 'mediacloud', label: 'Media Cloud history' },
  { value: 'firms', label: 'NASA FIRMS hotspots' },
  { value: 'gdacs', label: 'GDACS alerts' },
  { value: 'sites', label: 'Sites events' },
  { value: 'places', label: 'Emergency places' },
] as const
type Api = (typeof APIS)[number]['value']

const route = useRoute()
const router = useRouter()

const picked = computed<Api>({
  get: () => APIS.find((row) => row.value === route.query.api)?.value
    // An old link to the former Emergency places tab opens them.
    ?? (route.query.tab === 'emergency-places' ? 'places' : 'bnpb'),
  set: (value) => router.replace({ query: { ...route.query, api: value } }),
})
</script>

<template>
  <div class="grid items-start gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
    <UCard :ui="{ body: 'p-2 sm:p-2' }">
      <nav aria-label="API settings">
        <ul class="space-y-0.5">
          <li
            v-for="row in APIS"
            :key="row.value"
          >
            <UButton
              block
              color="neutral"
              :variant="row.value === picked ? 'soft' : 'ghost'"
              class="justify-start"
              :aria-current="row.value === picked ? 'page' : undefined"
              @click="picked = row.value"
            >
              <span class="truncate">{{ row.label }}</span>
            </UButton>
          </li>
        </ul>
      </nav>
    </UCard>

    <div class="min-w-0">
      <div v-show="picked === 'bnpb'">
        <AdminRaConfigPastDisasters />
      </div>
      <div v-show="picked === 'who'">
        <AdminRaConfigOutbreakNews />
      </div>
      <div v-show="picked === 'openaq'">
        <AdminRaConfigAirQuality />
      </div>
      <div v-show="picked === 'weather'">
        <AdminRaConfigWeather />
      </div>
      <div v-show="picked === 'waqi'">
        <AdminRaConfigWaqi />
      </div>
      <div v-show="picked === 'gdelt'">
        <AdminRaConfigGdelt />
      </div>
      <div v-show="picked === 'mediacloud'">
        <AdminRaConfigMediacloud />
      </div>
      <div v-show="picked === 'firms'">
        <AdminRaConfigFirms />
      </div>
      <div v-show="picked === 'gdacs'">
        <AdminRaConfigGdacs />
      </div>
      <div v-show="picked === 'sites'">
        <AdminRaConfigSitesEvents />
      </div>
      <div v-show="picked === 'places'">
        <AdminRaConfigNearbyEmergency />
      </div>
    </div>
  </div>
</template>

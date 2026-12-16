<script setup lang="ts">
/**
 * RA configuration > Emergency places. The nearby hospitals, police and fire stations a
 * building's emergency contacts start with (OpenStreetMap data): on or off, how far from the
 * building's pin and how many of each. Shows who gives them (Geoapify, or the public
 * OpenStreetMap server without a key) and today's calls against the server's daily limit.
 */
import type { RaNearbyEmergencySettingsInput } from '~/composables/useRaConfigAdmin'

const toast = useToast()
const { can } = useAuth()
const editable = computed(() => can('ra.config.manage'))
const { data, error, refresh } = useAsyncData('ra-config-nearby-emergency', () => raLiveSourcesApi.nearbyEmergency())

const form = reactive<RaNearbyEmergencySettingsInput>({
  enabled: true,
  radius_km: 5,
  per_kind: 3,
  night_enabled: true,
  night_credits: 1000,
  urgent_credits: 300,
  refresh_days: 30,
})
watch(data, (value) => {
  if (!value) return
  Object.assign(form, { enabled: value.enabled, radius_km: value.radius_km, per_kind: value.per_kind })
  if (value.emergency) {
    const { night_enabled: nightEnabled, night_credits: nightCredits, urgent_credits: urgentCredits, refresh_days: refreshDays } = value.emergency
    Object.assign(form, { night_enabled: nightEnabled, night_credits: nightCredits, urgent_credits: urgentCredits, refresh_days: refreshDays })
  }
}, { immediate: true })

const emergency = computed(() => data.value?.emergency)
const readStatus = computed(() => {
  const status = emergency.value
  if (!status) return ''
  const last = status.read_at ? `Last read ${formatDateTime(status.read_at)}.` : 'Not read yet.'
  return `${formatNumber(status.areas_read, 0)} of ${formatNumber(status.areas, 0)} cities read, ${formatNumber(status.places, 0)} places kept. ${formatNumber(status.credits_today, 0)} of ${formatNumber(status.daily_credits, 0)} Geoapify credits used today. ${last}`
})
const sitesStatus = computed(() => {
  const sites = data.value?.sites_places
  if (!sites?.configured) return ''
  if (sites.error) return `Sites corrections not read: ${sites.error}`
  return sites.read_at ? `Sites corrections read ${formatDateTime(sites.read_at)}.` : 'Sites corrections not read yet.'
})

const reading = ref(false)
const confirm = useConfirm()

async function readNow() {
  const ok = await confirm({
    title: 'Read nearby emergency places now?',
    description: 'At the next scheduled run the places of every city are read again, instead of waiting for their usual time.',
    confirmLabel: 'Read now',
  })
  if (!ok) return
  reading.value = true
  try {
    data.value = await raLiveSourcesApi.readEmergencyPlaces()
    toast.add({ title: 'Every city is due for a new read', color: 'success', icon: 'i-lucide-circle-check' })
  } catch (failure) {
    toast.add({ title: adminErrorText(failure), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    reading.value = false
  }
}

const busy = ref(false)
const errors = ref<Record<string, string>>({})

async function save() {
  const ok = await confirm({
    title: 'Save nearby emergency places settings?',
    description: 'The new settings apply right away, for every version.',
    confirmLabel: 'Save settings',
  })
  if (!ok) return
  errors.value = {}
  busy.value = true
  try {
    // An older backend knows no night read: only what it knows is sent.
    const { enabled, radius_km: radius, per_kind: perKind, ...night } = form
    data.value = await raLiveSourcesApi.saveNearbyEmergency({
      enabled, radius_km: radius, per_kind: perKind, ...(emergency.value ? night : {}),
    })
    toast.add({ title: 'Nearby emergency places saved', color: 'success', icon: 'i-lucide-circle-check' })
  } catch (failure) {
    const details = (failure as { data?: { details?: Record<string, string> } }).data?.details
    errors.value = details ?? { form: adminErrorText(failure) }
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <UCard data-testid="nearby-emergency-source">
    <template #header>
      <h2 class="font-semibold text-highlighted">
        Nearby emergency places
      </h2>
      <p class="text-sm text-muted">
        Hospitals, police and fire stations near a building's pin, from OpenStreetMap data, as a starting point for its emergency contacts. The user checks them before saving.
      </p>
    </template>

    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Could not load the settings"
      :description="adminErrorText(error)"
    >
      <template #actions>
        <UButton
          color="neutral"
          variant="outline"
          label="Try again"
          @click="refresh()"
        />
      </template>
    </UAlert>

    <form
      v-else-if="data"
      class="space-y-4"
      novalidate
      @submit.prevent="save"
    >
      <UAlert
        v-if="errors.form"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        :title="errors.form"
      />
      <USwitch
        v-model="form.enabled"
        label="Suggest nearby places"
        :disabled="!editable"
      />
      <div class="grid gap-4 sm:grid-cols-2">
        <UFormField
          label="Radius"
          name="radius_km"
          hint="km, 1 to 25"
          :error="errors.radius_km"
        >
          <UInputNumber
            v-model="form.radius_km"
            :min="1"
            :max="25"
            :step="1"
            locale="en-GB"
            :format-options="{ maximumFractionDigits: 1 }"
            :disabled="!editable"
            class="w-full"
          />
        </UFormField>
        <UFormField
          label="Places per kind"
          name="per_kind"
          hint="1 to 10"
          :error="errors.per_kind"
        >
          <UInputNumber
            v-model="form.per_kind"
            :min="1"
            :max="10"
            :step="1"
            locale="en-GB"
            :disabled="!editable"
            class="w-full"
          />
        </UFormField>
      </div>
      <dl class="space-y-1 text-sm">
        <div
          v-if="data.source"
          class="flex flex-wrap gap-x-2"
        >
          <dt class="text-muted">
            Source in use
          </dt>
          <dd>{{ data.source }}</dd>
        </div>
        <div
          v-if="data.key_set !== undefined"
          class="flex flex-wrap gap-x-2"
        >
          <dt class="text-muted">
            Geoapify
          </dt>
          <dd>{{ data.key_set ? 'API key set' : 'No API key (using the public OpenStreetMap server)' }}</dd>
        </div>
        <div class="flex flex-wrap gap-x-2">
          <dt class="text-muted">
            Used
          </dt>
          <dd>{{ formatNumber(data.calls_today, 0) }} of {{ formatNumber(data.daily_limit, 0) }} calls today</dd>
        </div>
      </dl>
      <p class="text-sm text-muted">
        Answers are kept 7 days. A call that fails doesn't count.
      </p>
      <template v-if="emergency">
        <USwitch
          v-model="form.night_enabled"
          label="Read every city's places at night"
          :disabled="!editable"
        />
        <div class="grid gap-4 sm:grid-cols-3">
          <UFormField
            label="Night credits"
            name="night_credits"
            hint="a day"
            :error="errors.night_credits"
          >
            <UInputNumber
              v-model="form.night_credits"
              :min="0"
              :max="3000"
              :step="100"
              locale="en-GB"
              :disabled="!editable"
              class="w-full"
            />
          </UFormField>
          <UFormField
            label="Urgent credits"
            name="urgent_credits"
            hint="a day"
            :error="errors.urgent_credits"
          >
            <UInputNumber
              v-model="form.urgent_credits"
              :min="0"
              :max="3000"
              :step="50"
              locale="en-GB"
              :disabled="!editable"
              class="w-full"
            />
          </UFormField>
          <UFormField
            label="Refresh after"
            name="refresh_days"
            hint="days, 7 to 365"
            :error="errors.refresh_days"
          >
            <UInputNumber
              v-model="form.refresh_days"
              :min="7"
              :max="365"
              :step="1"
              locale="en-GB"
              :disabled="!editable"
              class="w-full"
            />
          </UFormField>
        </div>
        <p
          class="text-sm text-muted"
          data-testid="emergency-places-status"
        >
          {{ readStatus }}
          <template v-if="sitesStatus">
            {{ sitesStatus }}
          </template>
        </p>
        <UAlert
          v-if="emergency.error"
          color="warning"
          variant="subtle"
          icon="i-lucide-triangle-alert"
          title="The last read failed"
          :description="emergency.error"
          data-testid="emergency-places-error"
        />
      </template>
      <div
        v-if="editable"
        class="flex flex-wrap justify-end gap-2"
      >
        <UButton
          v-if="emergency"
          color="neutral"
          variant="outline"
          icon="i-lucide-refresh-cw"
          label="Read now"
          :loading="reading"
          @click="readNow"
        />
        <UButton
          type="submit"
          label="Save nearby places"
          :loading="busy"
        />
      </div>
      <RaPlacesCredit :source="data.key_set ? 'geoapify' : 'overpass'" />
    </form>
  </UCard>
</template>

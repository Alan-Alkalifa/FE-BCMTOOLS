<script setup lang="ts">
/**
 * Sites configuration > Emergency places. The nearby hospitals, police and fire stations a
 * building's emergency contacts start with, from OpenStreetMap: on or off, how far from the
 * building's pin and how many of each. Shows today's lookups against the server's daily limit.
 */
import type { RaNearbyEmergencySettingsInput } from '~/composables/useSitesConfigAdmin'

const toast = useToast()
const { can } = useAuth()
const editable = computed(() => can('sites.config.manage'))
const { data, error, refresh } = useAsyncData('sites-config-nearby-emergency', () => sitesConfigApi.nearbyEmergency())

const form = reactive<RaNearbyEmergencySettingsInput>({ enabled: true, radius_km: 5, per_kind: 3 })
watch(data, (value) => {
  if (value) Object.assign(form, { enabled: value.enabled, radius_km: value.radius_km, per_kind: value.per_kind })
}, { immediate: true })

const busy = ref(false)
const errors = ref<Record<string, string>>({})

async function save() {
  errors.value = {}
  busy.value = true
  try {
    data.value = await sitesConfigApi.saveNearbyEmergency({ ...form })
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
        Hospitals, police and fire stations near a building's pin, from OpenStreetMap, as a starting point for its emergency contacts. The user checks them before saving.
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
      <p class="text-sm text-muted">
        {{ formatNumber(data.calls_today, 0) }} of {{ formatNumber(data.daily_limit, 0) }} lookups used today. Answers are kept 7 days.
      </p>
      <div
        v-if="editable"
        class="flex justify-end"
      >
        <UButton
          type="submit"
          label="Save nearby places"
          :loading="busy"
        />
      </div>
      <RaOsmCredit />
    </form>
  </UCard>
</template>

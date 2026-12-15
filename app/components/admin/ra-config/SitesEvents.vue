<script setup lang="ts">
/**
 * RA configuration > Past disasters. The disasters and incidents declared in the Sites app,
 * read by the backend's reminders run (every 30 minutes by default; everything once a day),
 * shown on the RA hazard page for each building they affected. BCM switches the read on or
 * off, sets how often and can read everything at the next run. Live: saved at once.
 */
import type { RaSitesEventsInput } from '~/composables/useRaConfigAdmin'

const toast = useToast()
const { can } = useAuth()
const editable = computed(() => can('ra.config.manage'))
const { data, error, refresh } = useAsyncData('ra-config-sites-events', () => raLiveSourcesApi.sitesEvents())
onActivated(() => refresh())

const form = reactive<RaSitesEventsInput>({ enabled: true, every_minutes: 30 })
watch(data, (value) => {
  if (value) Object.assign(form, { enabled: value.enabled, every_minutes: value.every_minutes })
}, { immediate: true })

const lastRead = computed(() => {
  if (!data.value?.read_at) return 'Not read yet.'
  const full = data.value.full_at ? ` (in full ${formatDateTime(data.value.full_at)})` : ''
  return `Last read ${formatDateTime(data.value.read_at)}${full}.`
})

const busy = ref(false)
const reading = ref(false)
const errors = ref<Record<string, string>>({})

const confirm = useConfirm()

async function save() {
  const ok = await confirm({
    title: 'Save Sites disasters and incidents settings?',
    description: 'The new settings apply right away, for every version.',
    confirmLabel: 'Save settings',
  })
  if (!ok) return
  errors.value = {}
  busy.value = true
  try {
    data.value = await raLiveSourcesApi.saveSitesEvents({ ...form })
    toast.add({ title: 'Sites settings saved', color: 'success', icon: 'i-lucide-circle-check' })
  } catch (failure) {
    const details = (failure as { data?: { details?: Record<string, string> } }).data?.details
    errors.value = details ?? { form: adminErrorText(failure) }
  } finally {
    busy.value = false
  }
}

async function readNextRun() {
  const ok = await confirm({
    title: 'Read Sites now?',
    description: 'At the next scheduled run Sites is read again, instead of waiting for its usual time.',
    confirmLabel: 'Read now',
  })
  if (!ok) return
  reading.value = true
  try {
    data.value = await raLiveSourcesApi.readSitesEvents()
    toast.add({ title: 'Sites is read in full at the next run', description: 'Within 30 minutes.', color: 'success', icon: 'i-lucide-circle-check' })
  } catch (failure) {
    toast.add({ title: adminErrorText(failure), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    reading.value = false
  }
}
</script>

<template>
  <UCard data-testid="sites-events-source">
    <template #header>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="font-semibold text-highlighted">
          Disasters and incidents from Sites
        </h2>
        <USwitch
          v-model="form.enabled"
          label="Read Sites"
          :disabled="!editable || !data"
        />
      </div>
    </template>

    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Could not load the Sites settings"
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
      <p class="text-sm text-muted">
        The disasters and incidents declared in the Sites app show on the RA hazard page, under Probability, for each building they affected.
      </p>
      <UAlert
        v-if="errors.form"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        :title="errors.form"
      />
      <UAlert
        v-if="!data.configured"
        color="neutral"
        variant="subtle"
        icon="i-lucide-info"
        title="The server has no Sites address"
        description="Set SITES_URL and the shared key on the BCM Tools server to read the Sites app."
        data-testid="sites-events-not-configured"
      />
      <UFormField
        label="Read every"
        name="every_minutes"
        hint="Minutes, 30 to 1,440"
        help="The reminders run reads what changed since the last read; everything once a day."
        :error="errors.every_minutes"
      >
        <UInputNumber
          v-model="form.every_minutes"
          :min="30"
          :max="1440"
          :step="30"
          locale="en-GB"
          :disabled="!editable"
          class="w-full sm:w-40"
        />
      </UFormField>
      <p
        class="text-sm text-muted"
        data-testid="sites-events-status"
      >
        {{ lastRead }}
        {{ formatNumber(data.events, 0) }} {{ data.events === 1 ? 'disaster or incident' : 'disasters and incidents' }} kept.
        <template v-if="data.skipped_buildings">
          {{ formatNumber(data.skipped_buildings, 0) }} {{ data.skipped_buildings === 1 ? 'building' : 'buildings' }} the last read named aren't in BCM Tools.
        </template>
      </p>
      <UAlert
        v-if="data.error"
        color="warning"
        variant="subtle"
        icon="i-lucide-triangle-alert"
        title="The last read failed"
        :description="data.tried_at ? `${data.error} (${formatDateTime(data.tried_at)})` : data.error"
        data-testid="sites-events-error"
      />
      <div
        v-if="editable"
        class="flex flex-wrap justify-end gap-2"
      >
        <UButton
          color="neutral"
          variant="outline"
          icon="i-lucide-refresh-cw"
          label="Read at the next run"
          :loading="reading"
          :disabled="!data.enabled"
          @click="readNextRun"
        />
        <UButton
          type="submit"
          label="Save Sites settings"
          :loading="busy"
        />
      </div>
      <p class="text-xs text-muted">
        Source: {{ data.source }}.
      </p>
    </form>
  </UCard>
</template>

<script setup lang="ts">
import { getLocalTimeZone, parseDate, today, type CalendarDate } from '@internationalized/date'
import type { RaExceptionReason, RaWindowException } from '~/composables/useRaWindows'

/**
 * The window exceptions of RA HO and RA Branch (their BCM Control Center): grant one (one
 * building or branch, one reason, until a date with no maximum), or change the end date and note
 * of one. A new building not registered yet is named by its name.
 */
const props = defineProps<{
  kind: RaKind
  exception: RaWindowException | null
  reasons: RaExceptionReason[]
}>()
const emit = defineEmits<{ close: [saved?: RaWindowException] }>()

const toast = useToast()
const location = RA_MODULES[props.kind].location
const form = reactive({
  reason: props.exception?.reason ?? props.reasons[0]?.code ?? '',
  location_id: (props.exception?.location_id ?? undefined) as number | undefined,
  location_name: props.exception?.location_name ?? '',
  ends_on: props.exception?.ends_on ?? '',
  note: props.exception?.note ?? '',
})
const notListed = ref(false)
const busy = ref(false)
const errors = ref<Record<string, string>>({})

const { data: locations, status: locationStatus } = useRaLocations(() => ({ kind: props.kind, assessable: true }))
const locationItems = computed(() => (locations.value?.items ?? []).map((item) => ({
  label: item.name,
  value: item.id,
  description: item.code ?? undefined,
})))

const reasonItems = computed(() => props.reasons.map((item) => ({
  label: item.label,
  value: item.code,
  description: item.code === 'structural_change' && item.availability === 'all_year'
    ? `Lets an overdue ${location.lower} take a Structural change`
    : item.code === 'annual_review' ? 'Ignores the window\'s due-by cut-off' : 'Outside the windows',
})))
/** Only a New building can be named before it is registered. */
const canName = computed(() => form.reason === 'new_building')
watch(canName, (value) => {
  if (!value) notListed.value = false
})

const minDate = today(getLocalTimeZone())
const endsOn = computed<CalendarDate | undefined>({
  get: () => (form.ends_on ? parseDate(form.ends_on) : undefined),
  set: (value) => (form.ends_on = value ? value.toString() : ''),
})

async function save() {
  errors.value = {}
  busy.value = true
  try {
    const named = canName.value && notListed.value
    const saved = props.exception
      ? await raWindowExceptionApi.update(props.kind, props.exception.id, { ends_on: form.ends_on || undefined, note: form.note.trim() })
      : await raWindowExceptionApi.grant(props.kind, {
          reason: form.reason,
          location_id: named ? null : form.location_id ?? null,
          location_name: named ? form.location_name.trim() || null : null,
          ends_on: form.ends_on,
          note: form.note.trim(),
        })
    toast.add({
      title: props.exception ? 'Exception saved' : 'Exception granted',
      description: `Open until ${formatDate(saved.ends_on)}.`,
      color: 'success',
      icon: 'i-lucide-circle-check',
    })
    emit('close', saved)
  } catch (failure) {
    const data = (failure as { data?: { details?: Record<string, string>, message?: string } }).data
    const details = data?.details
    errors.value = details && Object.keys(details).length ? details : { form: data?.message ?? apiErrorMessage(failure) }
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <UModal
    :title="exception ? `Change the exception for ${exception.location_name}` : 'Grant a window exception'"
    :description="`Opens one ${location.lower} for one reason outside the assessment windows, until the date you set.`"
    :ui="{ content: 'sm:max-w-2xl' }"
  >
    <template #body>
      <form
        id="ra-window-exception-form"
        class="space-y-5"
        novalidate
        @submit.prevent="save"
      >
        <UAlert
          v-if="errors.form"
          role="alert"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="errors.form"
        />
        <UFormField
          label="Reason"
          name="reason"
          required
          :error="errors.reason"
        >
          <USelect
            v-model="form.reason"
            :items="reasonItems"
            :disabled="!!exception"
            class="w-full"
          />
        </UFormField>

        <template v-if="!exception">
          <UFormField
            v-if="!notListed"
            :label="location.single"
            name="location_id"
            required
            :error="errors.location_id"
          >
            <USelectMenu
              v-model="form.location_id"
              value-key="value"
              :items="locationItems"
              :loading="locationStatus === 'pending'"
              :placeholder="`Choose a ${location.lower}`"
              :aria-label="location.single"
              class="w-full"
            />
          </UFormField>
          <UCheckbox
            v-if="canName"
            v-model="notListed"
            label="Not registered yet"
            :description="`A new ${location.lower}: name it as the assessor will enter it.`"
          />
          <UFormField
            v-if="canName && notListed"
            :label="`${location.single} name`"
            name="location_name"
            required
            :error="errors.location_name"
          >
            <UInput
              v-model="form.location_name"
              maxlength="255"
              class="w-full"
            />
          </UFormField>
        </template>
        <p
          v-else
          class="text-sm"
        >
          <span
            v-if="exception.location_code"
            class="font-mono"
          >{{ exception.location_code }} · </span>{{ exception.location_name }}
        </p>

        <UFormField
          label="Open until"
          name="ends_on"
          required
          help="Inclusive. Drafts started under it can be changed and submitted until then. No maximum."
          :error="errors.ends_on"
        >
          <DatePicker
            v-model="endsOn"
            :min="minDate"
          />
        </UFormField>
        <UFormField
          label="Note"
          name="note"
          required
          help="Why it is open: kept with the exception and in the audit log."
          :error="errors.note"
        >
          <UTextarea
            v-model="form.note"
            :maxlength="2000"
            :rows="3"
            class="w-full"
          />
        </UFormField>
      </form>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          color="neutral"
          variant="outline"
          label="Cancel"
          @click="emit('close')"
        />
        <UButton
          type="submit"
          form="ra-window-exception-form"
          :label="exception ? 'Save' : 'Grant exception'"
          :loading="busy"
        />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { parseDate, today, getLocalTimeZone, type CalendarDate } from '@internationalized/date'
import type { SccaWindowException } from '~/composables/useScca'

/**
 * SCCA > Window exceptions: grant one (one application, one reason, until a date with no
 * maximum), or change the end date and note of one. A New application not in the application
 * list yet is named by its code and name.
 */
const props = defineProps<{
  exception: SccaWindowException | null
  reasons: { code: string, label: string, kind: string, availability: SccaAvailability }[]
}>()
const emit = defineEmits<{ close: [saved?: SccaWindowException] }>()

const toast = useToast()
const form = reactive({
  reason: props.exception?.reason ?? props.reasons[0]?.code ?? '',
  application_id: props.exception?.application_id ?? null as number | null,
  application_code: props.exception?.application_code ?? '',
  application_name: props.exception?.application_name ?? '',
  ends_on: props.exception?.ends_on ?? '',
  note: props.exception?.note ?? '',
})
const notListed = ref(!!props.exception && !props.exception.application_id)
const busy = ref(false)
const errors = ref<Record<string, string>>({})

const reasonItems = computed(() => props.reasons.map((item) => ({
  label: item.label,
  value: item.code,
  description: item.kind === 'change' && item.availability === 'all_year'
    ? 'Lets an overdue application take a System change'
    : item.kind === 'annual' ? 'Ignores the window\'s due-by cut-off' : 'Outside the windows',
})))
const kind = computed(() => props.reasons.find((item) => item.code === form.reason)?.kind)
const canName = computed(() => kind.value === 'new')
const minDate = today(getLocalTimeZone())
const endsOn = computed<CalendarDate | undefined>({
  get: () => (form.ends_on ? parseDate(form.ends_on) : undefined),
  set: (value) => (form.ends_on = value ? value.toString() : ''),
})

watch(canName, (value) => {
  if (!value) notListed.value = false
})

async function save() {
  errors.value = {}
  busy.value = true
  try {
    let saved: SccaWindowException
    if (props.exception) {
      saved = await sccaWindowExceptionApi.update(props.exception.id, { ends_on: form.ends_on, note: form.note.trim() })
    } else {
      const named = canName.value && notListed.value
      saved = await sccaWindowExceptionApi.grant({
        reason: form.reason,
        application_id: named ? null : form.application_id,
        application_code: named ? form.application_code.trim().toUpperCase() || null : null,
        application_name: named ? form.application_name.trim() || null : null,
        ends_on: form.ends_on,
        note: form.note.trim(),
      })
    }
    toast.add({
      title: props.exception ? 'Exception saved' : 'Exception granted',
      description: `Open until ${formatDate(saved.ends_on)}.`,
      color: 'success',
      icon: 'i-lucide-circle-check',
    })
    emit('close', saved)
  } catch (failure) {
    const data = (failure as { data?: { details?: Record<string, string>, message?: string } }).data
    errors.value = data?.details ?? { form: data?.message ?? apiErrorMessage(failure) }
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <UModal
    :title="exception ? `Change the exception for ${exception.application_name ?? exception.application_code}` : 'Grant a window exception'"
    description="Opens one application for one reason outside the assessment windows, until the date you set."
    :ui="{ content: 'sm:max-w-2xl' }"
  >
    <template #body>
      <form
        id="scca-window-exception-form"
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
            label="Application"
            name="application_id"
            required
            :error="errors.application_id"
          >
            <SccaApplicationSearch
              v-model="form.application_id"
              aria-label="Application"
            />
          </UFormField>
          <UCheckbox
            v-if="canName"
            v-model="notListed"
            label="Not in the application list yet"
            description="A new application: name it by the code and name the assessor will enter."
          />
          <div
            v-if="canName && notListed"
            class="grid gap-4 sm:grid-cols-2"
          >
            <UFormField
              label="Application code"
              name="application_code"
              required
              :error="errors.application_code"
            >
              <UInput
                v-model="form.application_code"
                maxlength="32"
                class="w-full font-mono"
              />
            </UFormField>
            <UFormField
              label="Application name"
              name="application_name"
              required
              :error="errors.application_name"
            >
              <UInput
                v-model="form.application_name"
                maxlength="255"
                class="w-full"
              />
            </UFormField>
          </div>
        </template>
        <p
          v-else
          class="text-sm"
        >
          <span class="font-mono">{{ exception.application_code }}</span> · {{ exception.application_name }}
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
          form="scca-window-exception-form"
          :label="exception ? 'Save' : 'Grant exception'"
          :loading="busy"
        />
      </div>
    </template>
  </UModal>
</template>

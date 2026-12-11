<script setup lang="ts">
import { parseDate, today, getLocalTimeZone, type CalendarDate } from '@internationalized/date'
import type { BiancaWindowException } from '~/composables/useBianca'

/**
 * BIANCA > Window exceptions: grant one (one Group, one reason, until a date with no maximum),
 * or change the end date and note of one.
 */
const props = defineProps<{
  exception: BiancaWindowException | null
  reasons: { code: string, label: string, kind: string, availability: WindowAvailability }[]
}>()
const emit = defineEmits<{ close: [saved?: BiancaWindowException] }>()

const toast = useToast()
const form = reactive({
  reason: props.exception?.reason ?? props.reasons[0]?.code ?? '',
  directorate: props.exception?.directorate ?? '',
  sub_directorate: props.exception?.sub_directorate ?? '',
  org_group: props.exception?.org_group ?? '',
  ends_on: props.exception?.ends_on ?? '',
  note: props.exception?.note ?? '',
})
const busy = ref(false)
const errors = ref<Record<string, string>>({})

const reasonItems = computed(() => props.reasons.map((item) => ({
  label: item.label,
  value: item.code,
  description: item.kind === 'annual' ? 'Ignores the window\'s due-by cut-off' : 'Outside the windows',
})))

const directorates = ref<string[]>([])
const subDirectorates = ref<string[]>([])
const groups = ref<string[]>([])

async function loadDirectorates() {
  try {
    const res = await biancaApi.orgOptions()
    directorates.value = res.directorates
  } catch { directorates.value = [] }
}
async function loadSubDirectorates(dir: string) {
  subDirectorates.value = []
  groups.value = []
  if (!dir) return
  try {
    const res = await biancaApi.orgOptions(dir)
    subDirectorates.value = res.sub_directorates
  } catch { subDirectorates.value = [] }
}
async function loadGroups(dir: string, subDir: string) {
  groups.value = []
  if (!dir || !subDir) return
  try {
    const res = await biancaApi.orgOptions(dir, subDir)
    groups.value = res.groups
  } catch { groups.value = [] }
}

if (!props.exception) {
  loadDirectorates()
}

function onDirectorateChange(val: string) {
  form.directorate = val
  form.sub_directorate = ''
  form.org_group = ''
  loadSubDirectorates(val)
}
function onSubDirectorateChange(val: string) {
  form.sub_directorate = val
  form.org_group = ''
  loadGroups(form.directorate, val)
}

const minDate = today(getLocalTimeZone())
const endsOn = computed<CalendarDate | undefined>({
  get: () => (form.ends_on ? parseDate(form.ends_on) : undefined),
  set: (value) => (form.ends_on = value ? value.toString() : ''),
})

async function save() {
  errors.value = {}
  busy.value = true
  try {
    let saved: BiancaWindowException
    if (props.exception) {
      saved = await biancaWindowExceptionApi.update(props.exception.id, { ends_on: form.ends_on, note: form.note.trim() })
    } else {
      saved = await biancaWindowExceptionApi.grant({
        reason: form.reason,
        directorate: form.directorate,
        sub_directorate: form.sub_directorate,
        org_group: form.org_group,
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
    :title="exception ? `Change the exception for ${exception.org_group}` : 'Grant a window exception'"
    description="Opens one Group for one reason outside the BIA assessment windows, until the date you set."
    :ui="{ content: 'sm:max-w-2xl' }"
  >
    <template #body>
      <form
        id="bianca-window-exception-form"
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
            label="Directorate"
            name="directorate"
            required
            :error="errors.directorate"
          >
            <USelectMenu
              :model-value="form.directorate || undefined"
              :items="directorates"
              placeholder="Pick directorate"
              class="w-full"
              @update:model-value="onDirectorateChange(String($event || ''))"
            />
          </UFormField>
          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField
              label="Sub directorate"
              name="sub_directorate"
              required
              :error="errors.sub_directorate"
            >
              <USelectMenu
                :model-value="form.sub_directorate || undefined"
                :items="subDirectorates"
                :disabled="!form.directorate"
                placeholder="Pick sub directorate"
                class="w-full"
                @update:model-value="onSubDirectorateChange(String($event || ''))"
              />
            </UFormField>
            <UFormField
              label="Group"
              name="org_group"
              required
              :error="errors.org_group"
            >
              <USelectMenu
                v-model="form.org_group"
                :items="groups"
                :disabled="!form.sub_directorate"
                placeholder="Pick group"
                class="w-full"
              />
            </UFormField>
          </div>
        </template>
        <p
          v-else
          class="text-sm text-highlighted"
        >
          <span class="font-medium">{{ exception.org_group }}</span>
          <span class="text-muted"> · {{ exception.sub_directorate || '—' }} · {{ exception.directorate }}</span>
        </p>

        <UFormField
          label="Open until"
          name="ends_on"
          required
          help="Inclusive. Unsubmitted drafts started under it can be changed and submitted until then. No maximum."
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
          form="bianca-window-exception-form"
          :label="exception ? 'Save' : 'Grant exception'"
          :loading="busy"
        />
      </div>
    </template>
  </UModal>
</template>

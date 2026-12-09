<script setup lang="ts">
import { getLocalTimeZone, today, type CalendarDate } from '@internationalized/date'
import type { OrganizationImportPreview } from '~/utils/bianca-organization'
import { organizationEndpoint } from '~/utils/bianca-organization'

/**
 * Import from HR: the unit list (Directorate, Sub Directorate, Group, Code), the date the
 * structure applies from and its SK reference. Uploading only makes a preview; nothing changes
 * until someone confirms it on the preview page. A refused file says which line is wrong.
 */
const emit = defineEmits<{ close: [created?: OrganizationImportPreview] }>()

const file = ref<File | null>(null)
const effective = shallowRef<CalendarDate | undefined>(today(getLocalTimeZone()))
const reference = ref('')
const busy = ref(false)
const errors = ref<Record<string, string>>({})
const failure = ref('')

watch(file, () => {
  errors.value = { ...errors.value, file: '' }
})

async function upload() {
  if (busy.value) return
  failure.value = ''
  const missing: Record<string, string> = {}
  if (!file.value) missing.file = 'Choose the unit list (.xlsx or .csv).'
  if (!effective.value) missing.effective_date = 'Enter the date the structure applies from.'
  errors.value = missing
  if (Object.keys(missing).length) return
  const body = new FormData()
  body.append('source', 'hr')
  body.append('file', file.value!)
  body.append('effective_date', effective.value!.toString())
  body.append('reference', reference.value.trim())
  busy.value = true
  try {
    emit('close', await $fetch<OrganizationImportPreview>(`${organizationEndpoint}/imports`, { method: 'POST', body }))
  } catch (error) {
    const data = (error as { statusCode?: number, data?: { details?: Record<string, string> } }).data
    if (data?.details) errors.value = { ...data.details }
    if (!data?.details?.file && !data?.details?.effective_date) failure.value = adminErrorText(error)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <UModal
    title="Import from HR"
    description="The whole structure, one row per unit. Nothing changes until you confirm the preview."
    :ui="{ content: 'sm:max-w-xl' }"
    :dismissible="!busy"
  >
    <template #body>
      <form
        id="organization-import-form"
        class="space-y-4"
        novalidate
        @submit.prevent="upload"
      >
        <UAlert
          v-if="failure"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="failure"
          aria-live="polite"
        />
        <ul class="list-disc space-y-1 ps-5 text-sm text-muted">
          <li>Columns: Directorate, Sub Directorate, Group and Code.</li>
          <li>A unit the file leaves out is proposed closed; the BIA's own units never are.</li>
        </ul>
        <UFormField
          label="File"
          name="file"
          required
          :error="errors.file || undefined"
        >
          <UFileUpload
            v-model="file"
            accept=".xlsx,.csv"
            label="Drop the unit list here"
            description=".xlsx or .csv, 10 MB at most"
            layout="list"
            class="w-full"
          />
          <template #help>
            <ULink
              :to="`${organizationEndpoint}/imports/template.xlsx`"
              external
              download
              class="inline-flex items-center gap-1 text-sm text-primary hover:underline"
            >
              <UIcon
                name="i-lucide-file-spreadsheet"
                class="size-4"
              />
              Download template
            </ULink>
          </template>
        </UFormField>
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField
            label="Effective date"
            name="effective_date"
            required
            :error="errors.effective_date || undefined"
          >
            <DatePicker
              v-model="effective"
              aria-label="Effective date"
              class="w-full"
            />
          </UFormField>
          <UFormField
            label="Reference"
            name="reference"
            hint="SK or memo no."
            :error="errors.reference || undefined"
          >
            <UInput
              v-model="reference"
              :maxlength="255"
              aria-label="Reference"
              class="w-full"
            />
          </UFormField>
        </div>
      </form>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          color="neutral"
          variant="outline"
          label="Cancel"
          :disabled="busy"
          @click="emit('close')"
        />
        <UButton
          type="submit"
          form="organization-import-form"
          icon="i-lucide-upload"
          label="Upload and preview"
          :loading="busy"
        />
      </div>
    </template>
  </UModal>
</template>

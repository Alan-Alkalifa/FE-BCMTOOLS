<script setup lang="ts">
import type { BiancaBoardActionResult, BiancaBoardRow } from '~/composables/useBiancaApproval'

/** BCM board: approve the current step of a BIA on behalf of its approver, with reason and evidence. */
const props = defineProps<{ row: BiancaBoardRow }>()
const emit = defineEmits<{ close: [result?: BiancaBoardActionResult] }>()

const ACCEPT = '.pdf,.png,.jpg,.jpeg,.msg,.eml,application/pdf,image/png,image/jpeg'
const MAX_BYTES = 10 * 1024 * 1024

const toast = useToast()
const reason = ref('')
const file = ref<File | null>(null)
const busy = ref(false)
const errors = ref<Record<string, string>>({})

function pick(event: Event) {
  file.value = (event.target as HTMLInputElement).files?.[0] ?? null
  errors.value.file = ''
  if (file.value && file.value.size > MAX_BYTES) errors.value.file = 'Use a file of 10 MB or less.'
}

function size(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`
}

async function save() {
  errors.value = {}
  if (!reason.value.trim()) errors.value.reason = 'Say how the approver approved, e.g. by email on 12 Oct.'
  if (!file.value) errors.value.file = 'Attach the evidence: the approver\'s email or memo.'
  else if (file.value.size > MAX_BYTES) errors.value.file = 'Use a file of 10 MB or less.'
  if (Object.values(errors.value).some(Boolean)) return
  busy.value = true
  try {
    const result = await biancaBoardApi.approveOnBehalf(props.row.id, reason.value.trim(), file.value!, props.row.kind)
    toast.add({
      title: `Approved on behalf of ${props.row.approver ?? 'the approver'}`,
      description: result.status === 'active'
        ? 'That was the last step: the Shared BIA is active.'
        : result.status === 'final'
          ? 'That was the last step: the BIA is final.'
          : 'The next approver has been emailed.',
      color: 'success',
      icon: 'i-lucide-circle-check',
    })
    emit('close', result)
  } catch (failure) {
    const data = (failure as { data?: { details?: Record<string, string>, message?: string } }).data
    errors.value = data?.details ? { ...data.details } : { form: data?.message ?? apiErrorMessage(failure) }
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <UModal
    title="Approve on behalf"
    :description="`${row.ref_no ?? `#${row.id}`} · ${row.org_group ?? 'BIA'}`"
  >
    <template #body>
      <form
        id="bianca-on-behalf-form"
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
        <UAlert
          color="warning"
          variant="subtle"
          icon="i-lucide-triangle-alert"
          :title="`You approve ${row.step_title || row.step || 'this step'} for ${row.approver ?? 'its approver'}.`"
          description="Use this only when the approver approved outside BCM Tools. The step records your name and evidence attachment, and the approver is emailed."
        />
        <UFormField
          label="Reason"
          name="reason"
          required
          :error="errors.reason"
        >
          <template #hint>
            <FieldCount
              :value="reason"
              :max="TEXT_LIMITS.long"
            />
          </template>
          <UTextarea
            v-model="reason"
            :maxlength="TEXT_LIMITS.long"
            :rows="3"
            class="w-full"
            placeholder="e.g. Approved by email on 24 Nov 2026, attached."
          />
        </UFormField>
        <UFormField
          label="Evidence"
          name="file"
          required
          help="PDF, PNG, JPG, Outlook .msg or .eml, up to 10 MB."
          :error="errors.file || undefined"
        >
          <label class="flex cursor-pointer items-center gap-3 rounded-md border border-dashed border-accented p-3 text-sm hover:bg-elevated/40">
            <UIcon
              name="i-lucide-paperclip"
              class="size-5 shrink-0 text-muted"
            />
            <span
              v-if="file"
              class="min-w-0 flex-1"
            >
              <span class="block truncate font-medium text-highlighted">{{ file.name }}</span>
              <span class="text-xs text-muted">{{ size(file.size) }}</span>
            </span>
            <span
              v-else
              class="flex-1 text-muted"
            >Choose the approver's email or memo</span>
            <input
              type="file"
              class="sr-only"
              :accept="ACCEPT"
              aria-label="Evidence file"
              @change="pick"
            >
          </label>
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
          form="bianca-on-behalf-form"
          icon="i-lucide-badge-check"
          label="Approve on behalf"
          :loading="busy"
        />
      </div>
    </template>
  </UModal>
</template>

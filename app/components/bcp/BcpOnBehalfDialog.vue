<script setup lang="ts">
import type { BcpPlan } from '~/composables/useBcp'
import type { BcpBoardRow } from '~/composables/useBcpApproval'

/** BCM board: approve the current step of a BCP on behalf of its signer, with reason and evidence. */
const props = defineProps<{ row: BcpBoardRow }>()
const emit = defineEmits<{ close: [result?: BcpPlan] }>()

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
    const result = await bcpApprovalApi.approveOnBehalf(props.row.id, reason.value.trim(), file.value!)
    toast.add({
      title: `Approved on behalf of ${props.row.approver ?? 'the approver'}`,
      description: (result.status === 'final' ? 'That was the last step: the BCP is final.' : 'Moved to the next sign-off step.')
        + (result.email_sent === false ? ' Notification email could not be sent.' : ''),
      color: result.email_sent === false ? 'warning' : 'success',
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
    :description="`${row.ref_no} · ${row.org_group ?? row.name}`"
  >
    <template #body>
      <form
        id="bcp-on-behalf-form"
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
          :title="`You approve ${row.step_title || row.step_code || 'this step'} for ${row.approver ?? 'its signer'}.`"
          description="Use this only when the approver approved outside BCM Tools. The step records your name and evidence attachment."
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
            class="w-full"
            :rows="3"
            :maxlength="TEXT_LIMITS.long"
            placeholder="e.g. Approved via email on 30 Nov"
          />
        </UFormField>
        <UFormField
          label="Evidence file"
          name="file"
          required
          :error="errors.file"
          description="PDF, PNG, JPG, Outlook .msg or .eml (max 10 MB)."
        >
          <input
            type="file"
            :accept="ACCEPT"
            class="block w-full text-sm text-muted file:mr-3 file:rounded-md file:border file:border-default file:bg-elevated file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-highlighted hover:file:bg-accented"
            @change="pick"
          >
          <p
            v-if="file"
            class="mt-1 text-xs text-muted"
          >
            {{ file.name }} ({{ size(file.size) }})
          </p>
        </UFormField>
      </form>
    </template>
    <template #footer>
      <UButton
        color="neutral"
        variant="outline"
        label="Cancel"
        @click="emit('close')"
      />
      <UButton
        type="submit"
        form="bcp-on-behalf-form"
        icon="i-lucide-file-check-2"
        label="Approve on behalf"
        :loading="busy"
      />
    </template>
  </UModal>
</template>

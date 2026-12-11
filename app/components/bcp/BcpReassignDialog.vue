<script setup lang="ts">
import type { BcpPlan } from '~/composables/useBcp'
import type { BcpBoardRow } from '~/composables/useBcpApproval'

/** Board / Administrator: assign or reassign a pending BCP approval step to another active user. */
const props = defineProps<{ row: BcpBoardRow }>()
const emit = defineEmits<{ close: [result?: BcpPlan] }>()

const toast = useToast()
const { hasRole } = useAuth()
const isAdmin = computed(() => hasRole('administrator'))
const stepItems = computed(() => {
  const steps = props.row.steps ?? []
  const currentIdx = props.row.step_code ? steps.findIndex((step) => step.code === props.row.step_code) : -1
  return steps
    .filter((step, idx) => step.status !== 'approved' && (currentIdx < 0 || idx >= currentIdx))
    .map((step) => ({
      value: step.code,
      label: `${step.title} (${step.current ? 'Current' : step.name ? step.name : 'Unassigned'})`,
    }))
})
const selectedCode = ref<string>(props.row.step_code ?? stepItems.value[0]?.value ?? '')
const selectedStepInfo = computed(() =>
  (props.row.steps ?? []).find((step) => step.code === selectedCode.value) ?? null,
)
const roleConstraintText = computed(() => {
  const role = selectedStepInfo.value?.bcm_role
  if (!role) return null
  return `Restricted to active ${role.replaceAll('_', ' ').toUpperCase()} users per BCP configuration.`
})
const userId = ref<number | null>(null)
watch(selectedCode, () => {
  userId.value = null
  errors.value = {}
})
const reason = ref('')
const busy = ref(false)
const errors = ref<Record<string, string>>({})

async function save() {
  errors.value = {}
  if (!userId.value) errors.value.user_id = 'Pick the new approver.'
  if (!reason.value.trim()) errors.value.reason = 'Say why the step moves, e.g. the approver is on leave.'
  if (Object.keys(errors.value).length) return
  busy.value = true
  try {
    const stepArg = isAdmin.value && stepItems.value.length && selectedCode.value ? selectedCode.value : undefined
    const result = await bcpApprovalApi.reassign(props.row.id, userId.value!, reason.value.trim(), stepArg)
    toast.add({
      title: 'Step reassigned',
      description: result.email_sent === false
        ? 'The signer was updated, but notification email could not be sent.'
        : 'The new signer has been notified by email.',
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
    :title="isAdmin && stepItems.length ? 'Assign / Reassign approver' : 'Reassign the step'"
    :description="`${row.ref_no} · ${row.org_group ?? row.name}`"
  >
    <template #body>
      <form
        id="bcp-reassign-form"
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
        <p class="text-sm">
          <span class="font-medium">{{ selectedStepInfo?.title || row.step_title || row.step_code || 'Current step' }}</span>
          is currently with
          <span class="font-medium">{{ selectedStepInfo?.name || row.approver || 'nobody' }}</span><template v-if="row.working_days_waiting > 0">
            · waiting <span class="font-medium">{{ bcpWaiting(row.working_days_waiting) }}</span>
          </template>.
        </p>
        <p
          v-if="selectedStepInfo?.min_level"
          class="text-xs text-muted"
        >
          Recommended minimum level from Crisis teams configuration: <span class="font-medium text-default">{{ selectedStepInfo.min_level }}</span>.
        </p>
        <UFormField
          v-if="isAdmin && stepItems.length"
          label="Approval step"
          name="step_code"
          :description="row.step_code && selectedCode && selectedCode !== row.step_code
            ? 'Upcoming step: the new signer can approve once earlier steps finish.'
            : undefined"
        >
          <USelectMenu
            v-model="selectedCode"
            value-key="value"
            :items="stepItems"
            :search-input="false"
            class="w-full"
          />
        </UFormField>
        <UFormField
          label="New approver"
          name="user_id"
          required
          :description="roleConstraintText ?? undefined"
          :error="errors.user_id"
        >
          <UserPicker
            :key="selectedCode || 'current'"
            v-model="userId"
            placeholder="Pick an active user"
            :endpoint="bcpSignerEndpoint(selectedStepInfo?.bcm_role ?? null)"
            permission="bcp.access"
            filters
            class="w-full"
          />
        </UFormField>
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
            placeholder="e.g. Approver is on leave until next week"
          />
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
        form="bcp-reassign-form"
        icon="i-lucide-user-round-pen"
        label="Save reassign"
        :loading="busy"
      />
    </template>
  </UModal>
</template>

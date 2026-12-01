<script setup lang="ts">
import type { BcpPlan } from '~/composables/useBcp'
import BcpOnBehalfDialog from '~/components/bcp/BcpOnBehalfDialog.vue'
import BcpReassignDialog from '~/components/bcp/BcpReassignDialog.vue'

/**
 * Approval header above the read-only BCP tabs: shows sign-off progress, returned-for-changes
 * banner, Approve / Return for changes buttons for the current signer, and optional Board actions.
 */
const props = defineProps<{ plan: BcpPlan }>()
const emit = defineEmits<{ decided: [plan: BcpPlan] }>()

const toast = useToast()
const { can } = useAuth()
const reassignDialog = useOverlay().create(BcpReassignDialog)
const onBehalfDialog = useOverlay().create(BcpOnBehalfDialog)

const dialog = ref<'approve' | 'reject' | null>(null)
const note = ref('')
const busy = ref(false)
const nudging = ref(false)
const failure = ref<string | null>(null)

const current = computed(() => props.plan.signoffs.find((step) => step.current) ?? null)
const currentReminders = computed(() => {
  const code = current.value?.code
  if (!code) return []
  return props.plan.events.filter((e) => e.action === 'reminded' && e.detail.step === code)
})
const isLast = computed(() => {
  const steps = props.plan.signoffs
  const idx = steps.findIndex((step) => step.current)
  return idx >= 0 && !steps.slice(idx + 1).some((step) => step.status === 'pending')
})
const submitter = computed(() => {
  const submitted = props.plan.events.find((e) => e.action === 'submitted')
  return submitted?.actor ?? props.plan.coordinator?.name ?? 'the BCM Coordinator'
})

function openDecision(kind: 'approve' | 'reject') {
  note.value = ''
  failure.value = null
  dialog.value = kind
}

async function decide() {
  if (!dialog.value) return
  const kind = dialog.value
  if (kind === 'reject' && !note.value.trim()) {
    failure.value = 'Say what has to change.'
    return
  }
  busy.value = true
  failure.value = null
  try {
    const updated = kind === 'approve'
      ? await bcpApprovalApi.approve(props.plan.id, note.value.trim() || null)
      : await bcpApprovalApi.reject(props.plan.id, note.value.trim())
    dialog.value = null
    toast.add(kind === 'approve'
      ? {
          title: updated.status === 'final' ? 'Approved: the BCP is final' : 'Approved',
          description: updated.status === 'final'
            ? undefined
            : `It goes on to ${updated.signoffs.find((step) => step.current)?.name ?? 'the next signer'}.`,
          color: 'success',
          icon: 'i-lucide-badge-check',
        }
      : {
          title: 'Returned for changes',
          description: 'The BCP went back to draft so the BCM Coordinator can update it.',
          color: 'warning',
          icon: 'i-lucide-undo-2',
        })
    emit('decided', updated)
  } catch (error) {
    failure.value = apiErrorMessage(error)
  } finally {
    busy.value = false
  }
}

async function openReassign() {
  const cur = current.value
  const result = await reassignDialog.open({
    row: {
      id: props.plan.id,
      ref_no: props.plan.ref_no,
      name: props.plan.name,
      org_group: props.plan.group.org_group,
      sub_directorate: props.plan.group.sub_directorate,
      directorate: props.plan.group.directorate,
      critical: props.plan.functions.filter((f) => f.critical).length,
      config_code: props.plan.config.code,
      step_code: cur?.code ?? props.plan.pending_step,
      step_group: cur?.group ?? null,
      step_title: cur?.title ?? null,
      approver: cur?.name ?? null,
      approver_id: cur?.user_id ?? null,
      submitted_by: submitter.value,
      submitted_at: props.plan.submitted_at,
      waiting_since: (cur?.pending_since ?? props.plan.submitted_at ?? '').slice(0, 10),
      working_days_waiting: 0,
      can_act: props.plan.can_board_act,
      steps: props.plan.signoffs,
    },
  }).result
  if (result) emit('decided', result)
}

async function openOnBehalf() {
  const cur = current.value
  const result = await onBehalfDialog.open({
    row: {
      id: props.plan.id,
      ref_no: props.plan.ref_no,
      name: props.plan.name,
      org_group: props.plan.group.org_group,
      sub_directorate: props.plan.group.sub_directorate,
      directorate: props.plan.group.directorate,
      critical: props.plan.functions.filter((f) => f.critical).length,
      config_code: props.plan.config.code,
      step_code: cur?.code ?? props.plan.pending_step,
      step_group: cur?.group ?? null,
      step_title: cur?.title ?? null,
      approver: cur?.name ?? null,
      approver_id: cur?.user_id ?? null,
      submitted_by: submitter.value,
      submitted_at: props.plan.submitted_at,
      waiting_since: (cur?.pending_since ?? props.plan.submitted_at ?? '').slice(0, 10),
      working_days_waiting: 0,
      can_act: props.plan.can_board_act,
      steps: props.plan.signoffs,
    },
  }).result
  if (result) emit('decided', result)
}

async function sendReminder() {
  nudging.value = true
  try {
    const res = await bcpApprovalApi.nudge(props.plan.id)
    if (res.reminded) {
      toast.add({
        title: res.sent ? 'Reminder sent' : 'Reminder recorded (email skipped/not delivered)',
        description: `${props.plan.ref_no} · ${res.signer ?? current.value?.title ?? ''}`.trim(),
        color: res.sent ? 'success' : 'warning',
        icon: 'i-lucide-bell-ring',
      })
      emit('decided', res.plan)
    } else {
      toast.add({
        title: 'Reminder skipped',
        description: res.reason ?? 'Could not send reminder.',
        color: 'warning',
        icon: 'i-lucide-circle-alert',
      })
    }
  } catch (error) {
    toast.add({ title: 'Couldn\'t send reminder', description: apiErrorMessage(error), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    nudging.value = false
  }
}
</script>

<template>
  <div class="mb-6 space-y-4">
    <UAlert
      v-if="plan.can_decide && current"
      color="warning"
      variant="subtle"
      icon="i-lucide-hourglass"
      :title="`Waiting for your sign-off as ${current.title}`"
      :description="`Submitted by ${submitter}${plan.submitted_at ? ` on ${formatDateTime(plan.submitted_at)}` : ''}. Review the BCP on its tabs below, then approve it or return it for changes.`"
    >
      <template #actions>
        <UButton
          color="error"
          variant="outline"
          icon="i-lucide-undo-2"
          label="Return for changes"
          @click="openDecision('reject')"
        />
        <UButton
          icon="i-lucide-badge-check"
          :label="isLast ? 'Approve (final)' : 'Approve'"
          @click="openDecision('approve')"
        />
      </template>
    </UAlert>

    <UAlert
      v-else-if="plan.status === 'in_approval' && can('bcp.approval.manage') && plan.can_board_act && current"
      color="info"
      variant="subtle"
      icon="i-lucide-shield-check"
      :title="`BCM board · waiting for ${current.title}${current.name ? ` (${current.name})` : ''}`"
      description="You can reassign a pending step or approve the current step on behalf with supporting evidence."
    >
      <template #actions>
        <UButton
          color="neutral"
          variant="outline"
          icon="i-lucide-bell-ring"
          label="Send reminder"
          :loading="nudging"
          @click="sendReminder"
        />
        <UButton
          color="neutral"
          variant="outline"
          icon="i-lucide-user-round-pen"
          label="Reassign step"
          @click="openReassign"
        />
        <UButton
          color="neutral"
          variant="outline"
          icon="i-lucide-file-check-2"
          label="Approve on behalf"
          @click="openOnBehalf"
        />
      </template>
    </UAlert>

    <UAlert
      v-if="plan.in_revision && plan.last_rejection"
      color="error"
      variant="subtle"
      icon="i-lucide-undo-2"
      :title="`Returned for changes by ${plan.last_rejection.by || plan.last_rejection.title}`"
      :description="plan.last_rejection.note || 'Needs changes before re-submitting.'"
    />

    <UCard :ui="{ body: 'p-0 sm:p-0' }">
      <template #header>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="font-semibold text-highlighted">
            Sign-off steps
          </h2>
          <div class="flex flex-wrap items-center gap-3">
            <span
              v-if="currentReminders.length"
              class="text-xs text-muted"
            >
              Reminders sent on current step: {{ currentReminders.length }}
            </span>
            <span
              v-if="plan.finalised_at"
              class="text-xs text-muted"
            >
              Finalised on {{ formatDateTime(plan.finalised_at) }}
            </span>
            <UButton
              v-if="can('bcp.monitor')"
              :to="bcpPath('monitoring', plan.id)"
              color="neutral"
              variant="ghost"
              size="xs"
              icon="i-lucide-chart-column"
              label="Open in Monitoring"
            />
          </div>
        </div>
      </template>
      <div class="overflow-x-auto">
        <table class="w-full min-w-[44rem] text-sm">
          <thead class="bg-muted text-left text-xs uppercase text-muted">
            <tr>
              <th class="w-12 px-4 py-2">
                No
              </th>
              <th class="px-3 py-2">
                Step
              </th>
              <th class="px-3 py-2">
                Signer
              </th>
              <th class="w-32 px-3 py-2">
                Status
              </th>
              <th class="px-4 py-2">
                Decision / Note
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-default">
            <tr
              v-for="(step, idx) in plan.signoffs"
              :key="step.id"
              :class="step.current ? 'bg-warning/5' : ''"
            >
              <td class="px-4 py-2 align-top tabular-nums">
                {{ idx + 1 }}
              </td>
              <td class="px-3 py-2 align-top font-medium">
                {{ step.title }}
                <UBadge
                  v-if="step.current"
                  class="ms-1"
                  color="warning"
                  variant="subtle"
                  size="sm"
                  label="Current"
                />
              </td>
              <td class="px-3 py-2 align-top">
                <p>{{ step.name || '—' }}</p>
                <p
                  v-if="step.position"
                  class="text-xs text-muted"
                >
                  {{ step.position }}
                </p>
              </td>
              <td class="px-3 py-2 align-top">
                <UBadge
                  v-if="step.status"
                  :color="bcpSignoffStatus[step.status]?.color ?? 'neutral'"
                  variant="subtle"
                  size="sm"
                  :label="bcpSignoffStatus[step.status]?.label ?? step.status"
                />
                <span
                  v-else
                  class="text-xs text-muted"
                >Not needed</span>
              </td>
              <td class="px-4 py-2 align-top text-xs">
                <p
                  v-if="step.decided_at"
                  class="text-muted"
                >
                  {{ formatDateTime(step.decided_at) }}
                </p>
                <p
                  v-if="step.note"
                  class="mt-0.5 whitespace-pre-line text-highlighted"
                >
                  {{ step.note }}
                </p>
                <p
                  v-if="step.on_behalf_by"
                  class="mt-1 text-muted"
                >
                  On behalf by {{ step.on_behalf_by }}
                  <UButton
                    v-if="step.evidence_attachment_id"
                    :to="bcpEvidenceUrl(plan.id, step.id)"
                    external
                    target="_blank"
                    variant="link"
                    size="xs"
                    class="p-0 ms-1"
                    icon="i-lucide-paperclip"
                    :label="step.evidence_filename || 'Evidence'"
                  />
                </p>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </UCard>

    <UModal
      :open="dialog !== null"
      :title="dialog === 'approve'
        ? (isLast ? `Approve (final) · ${current?.title ?? ''}` : `Approve · ${current?.title ?? ''}`)
        : `Return for changes · ${current?.title ?? ''}`"
      :description="`${plan.ref_no} · ${plan.group.org_group ?? plan.name}`"
      @update:open="(open) => { if (!open) dialog = null }"
    >
      <template #body>
        <form
          id="bcp-decision-form"
          class="space-y-4"
          novalidate
          @submit.prevent="decide"
        >
          <UAlert
            v-if="failure"
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="failure"
          />
          <UFormField
            :label="dialog === 'approve' ? 'Note (optional)' : 'Reason for returning'"
            name="note"
            :required="dialog === 'reject'"
            :error="dialog === 'reject' && failure ? failure : undefined"
          >
            <template #hint>
              <FieldCount
                :value="note"
                :max="TEXT_LIMITS.long"
              />
            </template>
            <UTextarea
              v-model="note"
              class="w-full"
              :rows="3"
              :maxlength="TEXT_LIMITS.long"
              :placeholder="dialog === 'approve'
                ? 'Optional remark for this sign-off step'
                : 'Describe what the BCM Coordinator needs to fix before re-submitting'"
            />
          </UFormField>
        </form>
      </template>
      <template #footer>
        <UButton
          color="neutral"
          variant="outline"
          label="Cancel"
          @click="dialog = null"
        />
        <UButton
          type="submit"
          form="bcp-decision-form"
          :color="dialog === 'reject' ? 'error' : 'primary'"
          :icon="dialog === 'reject' ? 'i-lucide-undo-2' : 'i-lucide-badge-check'"
          :label="dialog === 'approve' ? (isLast ? 'Approve (final)' : 'Approve') : 'Return for changes'"
          :loading="busy"
        />
      </template>
    </UModal>
  </div>
</template>

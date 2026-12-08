<script setup lang="ts">
import type { BcpCommentRow, BcpPlan } from '~/composables/useBcp'
import BcpOnBehalfDialog from '~/components/bcp/BcpOnBehalfDialog.vue'
import BcpReassignDialog from '~/components/bcp/BcpReassignDialog.vue'

/**
 * Approval header above the read-only BCP tabs: shows config/sync/BIA context, sign-off progress,
 * review comments, Approve / Return for changes buttons for the current signer, and Board tools.
 */
const props = defineProps<{ plan: BcpPlan }>()
const emit = defineEmits<{ decided: [plan: BcpPlan], commented: [comments: BcpCommentRow[]] }>()

const route = useRoute()
const router = useRouter()
const toast = useToast()
const confirm = useConfirm()
const { can } = useAuth()
const reassignDialog = useOverlay().create(BcpReassignDialog)
const onBehalfDialog = useOverlay().create(BcpOnBehalfDialog)

const dialog = ref<'approve' | 'reject' | null>(null)
const note = ref('')
const busy = ref(false)
const nudging = ref(false)
const failure = ref<string | null>(null)

const BCM_ROLE_LABELS: Record<string, string> = {
  bcm_head: 'BCM Head',
  bcm_admin: 'BCM Admin',
  bcm_coordinator: 'BCM Coordinator',
}
function formatRoleLabel(role: string | null | undefined) {
  if (!role) return null
  return BCM_ROLE_LABELS[role] ?? role.replaceAll('_', ' ').toUpperCase()
}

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

function workingDaysSince(iso: string | null | undefined): number {
  if (!iso) return 0
  const start = new Date(iso)
  if (Number.isNaN(start.getTime())) return 0
  const end = new Date()
  const day = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()))
  const target = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()))
  let count = 0
  while (day < target) {
    day.setUTCDate(day.getUTCDate() + 1)
    const dow = day.getUTCDay()
    if (dow !== 0 && dow !== 6) count += 1
  }
  return count
}

const waitingDays = computed(() => workingDaysSince(current.value?.pending_since ?? props.plan.submitted_at))
const summaryPdfUrl = computed(() => bcpApprovalSummaryPdfUrl(props.plan.id))
const reviewPeriodMonths = computed(() => props.plan.config.document?.review_period_months ?? 12)
const templateLabel = computed(() => props.plan.config.document?.template_label ?? null)

const comments = ref<BcpCommentRow[]>(props.plan.comments ?? [])
watch(() => props.plan.comments, (next) => {
  comments.value = next ?? []
})
const commentTabOptions = computed(() => [
  { value: 'summary', label: 'Summary BIA' },
  { value: 'locations', label: 'Locations' },
  { value: 'recovery', label: 'Recovery priority' },
  ...props.plan.conditions.map((c) => ({
    value: c.code,
    label: c.title.split(':')[0]?.trim() || c.title,
  })),
  { value: 'teams', label: 'Crisis teams' },
  { value: 'staff', label: 'Staff' },
  { value: 'contacts', label: 'Contacts' },
  { value: 'readiness', label: 'Readiness' },
  { value: 'document', label: 'Document' },
])
const commentTab = ref('summary')
watch(
  [() => route.query.tab, commentTabOptions],
  ([activeTab, options]) => {
    const code = typeof activeTab === 'string' && activeTab ? activeTab : 'summary'
    if (options.some((opt) => opt.value === code)) commentTab.value = code
  },
  { immediate: true },
)
const commentBody = ref('')
const commenting = ref(false)
const commentError = ref<string | null>(null)

function jumpToTab(tabCode: string) {
  void router.replace({ query: { ...route.query, tab: tabCode === 'summary' ? undefined : tabCode } })
}

async function submitComment() {
  commentError.value = null
  if (!commentBody.value.trim()) {
    commentError.value = 'Write your review comment first.'
    return
  }
  commenting.value = true
  try {
    const res = await bcpApprovalApi.addComment(props.plan.id, commentTab.value, commentBody.value.trim())
    comments.value = res.items
    commentBody.value = ''
    emit('commented', res.items)
    toast.add({
      title: 'Review comment added',
      color: 'success',
      icon: 'i-lucide-message-square-plus',
    })
  } catch (error) {
    commentError.value = apiErrorMessage(error)
  } finally {
    commenting.value = false
  }
}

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
    const emailWarn = updated.email_sent === false ? ' Notification email could not be sent.' : ''
    toast.add(kind === 'approve'
      ? {
          title: updated.status === 'final' ? 'Approved: the BCP is final' : 'Approved',
          description: ((updated.status === 'final'
            ? ''
            : `It goes on to ${updated.signoffs.find((step) => step.current)?.name ?? 'the next signer'}.`) + emailWarn).trim() || undefined,
          color: updated.email_sent === false ? 'warning' : 'success',
          icon: 'i-lucide-badge-check',
        }
      : {
          title: 'Returned for changes',
          description: `The BCP went back to draft so the BCM Coordinator can update it.${emailWarn}`,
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
      working_days_waiting: waitingDays.value,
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
      working_days_waiting: waitingDays.value,
      can_act: props.plan.can_board_act,
      steps: props.plan.signoffs,
    },
  }).result
  if (result) emit('decided', result)
}

async function sendReminder() {
  const cur = current.value
  const ok = await confirm({
    title: `Send a reminder for ${props.plan.ref_no}?`,
    description: `Sends an approval reminder email to ${cur?.name || cur?.title || 'the current signer'}. This counts toward reminders sent on this step.`,
    confirmLabel: 'Send reminder',
  })
  if (!ok) return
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
      v-else-if="plan.status === 'in_approval' && can('bcp.approval.manage') && current"
      color="info"
      variant="subtle"
      icon="i-lucide-shield-check"
      :title="`BCM board · waiting for ${current.title}${current.name ? ` (${current.name})` : ''}`"
      :description="plan.can_board_act
        ? 'You can remind the signer, reassign a pending step, or approve on behalf with supporting evidence.'
        : 'Participant restrictions prevent you from reassigning or approving on behalf of your own BCP, but you can still send a reminder.'"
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
          :disabled="!plan.can_board_act"
          @click="openReassign"
        />
        <UButton
          color="neutral"
          variant="outline"
          icon="i-lucide-file-check-2"
          label="Approve on behalf"
          :disabled="!plan.can_board_act"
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
          <div class="space-y-0.5">
            <h2 class="font-semibold text-highlighted">
              Sign-off steps
            </h2>
            <p class="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
              <span>Config {{ plan.config.code }}<template v-if="templateLabel"> ({{ templateLabel }})</template></span>
              <span>· Review cycle {{ reviewPeriodMonths }} months</span>
              <template v-if="plan.bia.ref_no">
                <span>·</span>
                <span>
                  BIA:
                  <NuxtLink
                    v-if="plan.bia.id"
                    :to="biaPath('monitoring', plan.bia.id)"
                    class="font-mono text-primary hover:underline"
                  >
                    {{ plan.bia.ref_no }}
                  </NuxtLink>
                  <span
                    v-else
                    class="font-mono"
                  >{{ plan.bia.ref_no }}</span>
                </span>
              </template>
              <span v-if="plan.last_synced_at">· Last synced {{ formatDateTime(plan.last_synced_at) }}</span>
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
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
              :to="summaryPdfUrl"
              external
              download
              color="neutral"
              variant="outline"
              size="xs"
              icon="i-lucide-file-down"
              label="Summary PDF"
            />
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
                <div class="flex flex-wrap items-center gap-1.5">
                  <span>{{ step.title }}</span>
                  <UBadge
                    v-if="step.current"
                    color="warning"
                    variant="subtle"
                    size="sm"
                    label="Current"
                  />
                  <UBadge
                    v-if="step.bcm_role"
                    color="neutral"
                    variant="outline"
                    size="xs"
                    :label="formatRoleLabel(step.bcm_role)!"
                  />
                  <UBadge
                    v-if="step.min_level"
                    color="neutral"
                    variant="outline"
                    size="xs"
                    :label="`Min ${step.min_level}`"
                  />
                </div>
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
                  v-else-if="step.pending_since"
                  class="text-muted"
                >
                  Waiting since {{ formatDateTime(step.pending_since) }}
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

    <UCard v-if="comments.length || plan.can_comment">
      <template #header>
        <div class="flex items-center justify-between gap-2">
          <h2 class="text-sm font-semibold text-highlighted">
            Review comments ({{ comments.length }})
          </h2>
          <span class="text-xs text-muted">
            Per-tab notes recorded during approval
          </span>
        </div>
      </template>
      <div class="space-y-4">
        <ul
          v-if="comments.length"
          class="space-y-2.5"
        >
          <li
            v-for="item in comments"
            :key="item.id"
            class="rounded-lg border border-default/70 bg-elevated/30 px-3.5 py-2.5 text-sm"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  class="cursor-pointer"
                  :title="`Open ${item.tab_label} tab`"
                  @click="jumpToTab(item.tab)"
                >
                  <UBadge
                    color="neutral"
                    variant="subtle"
                    size="xs"
                    :label="item.tab_label"
                  />
                </button>
                <span class="font-medium text-highlighted">{{ item.author }}</span>
                <span
                  v-if="item.step_title"
                  class="text-xs text-muted"
                >· {{ item.step_title }}</span>
              </div>
              <span
                v-if="item.created_at"
                class="text-xs text-muted"
              >{{ formatDateTime(item.created_at) }}</span>
            </div>
            <p class="mt-1.5 whitespace-pre-line text-xs text-default">
              {{ item.body }}
            </p>
          </li>
        </ul>
        <p
          v-else
          class="text-xs text-muted"
        >
          No review comments added yet.
        </p>

        <form
          v-if="plan.can_comment"
          class="space-y-2.5 border-t border-default pt-3"
          @submit.prevent="submitComment"
        >
          <UAlert
            v-if="commentError"
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="commentError"
          />
          <div class="flex flex-col gap-2 sm:flex-row">
            <USelectMenu
              v-model="commentTab"
              value-key="value"
              :items="commentTabOptions"
              :search-input="false"
              aria-label="Comment tab"
              class="sm:w-52 shrink-0 self-start"
            />
            <div class="min-w-0 flex-1 space-y-1">
              <UTextarea
                v-model="commentBody"
                :rows="2"
                :maxlength="TEXT_LIMITS.long"
                placeholder="Add a review comment for this tab (visible to coordinator and reviewers)"
                aria-label="Review comment"
                class="w-full"
              />
              <div class="flex justify-end">
                <FieldCount
                  :value="commentBody"
                  :max="TEXT_LIMITS.long"
                />
              </div>
            </div>
            <UButton
              type="submit"
              size="sm"
              icon="i-lucide-send"
              label="Post comment"
              class="self-start"
              :loading="commenting"
              :disabled="commenting"
            />
          </div>
        </form>
      </div>
    </UCard>

    <UModal
      :open="dialog !== null"
      :dismissible="!busy"
      :title="dialog === 'approve'
        ? (isLast ? `Approve (final) · ${current?.title ?? ''}` : `Approve · ${current?.title ?? ''}`)
        : `Return for changes · ${current?.title ?? ''}`"
      :description="`${plan.ref_no} · ${plan.group.org_group ?? plan.name}`"
      @update:open="(open) => { if (!open && !busy) dialog = null }"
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
          :disabled="busy"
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

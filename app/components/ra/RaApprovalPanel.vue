<script setup lang="ts">
import RaReturnModal from '~/components/ra/RaReturnModal.vue'
import RaChangeSignerModal from '~/components/ra/RaChangeSignerModal.vue'
import RaOnBehalfModal from '~/components/ra/RaOnBehalfModal.vue'
import type { RaAssessment, RaFormula, RaSignoffEvent } from '~/composables/useRa'
import type { RaCheckTab } from '~/utils/ra-checks'

/**
 * The RA's Approval card, as SCCA's (SccaApprovalPanel): the status and the step it waits for,
 * what still blocks Submit, the actions (the assessor submits; the waiting step's signer approves
 * or rejects it; BCM approves on the signer's behalf, changes the signer or rejects it; BCM
 * reopens a final RA) and the history, newest first. The buttons follow the API's can_* flags.
 * `actions: false` (Monitoring) shows the status and history, and BCM's Reopen of a final RA. In Approval it sits above the
 * tabs (as SCCA's), so the signer decides from any tab; the history's Excel is on the report
 * page, as SCCA's downloads.
 */
const props = withDefaults(
  defineProps<{ assessment: RaAssessment, formula: RaFormula, actions?: boolean }>(),
  { actions: true },
)
const emit = defineEmits<{
  saved: [assessment: RaAssessment]
  /** An action failed (null: a new one starts), for the Sign-off tab's message and fields. */
  failed: [error: unknown]
}>()

const ra = useRaModule()
const toast = useToast()
const confirm = useConfirm()
const { $posthog } = useNuxtApp()
const dirty = useRaDirty()
const returnModal = useOverlay().create(RaReturnModal)
const changeSignerModal = useOverlay().create(RaChangeSignerModal)
const onBehalfModal = useOverlay().create(RaOnBehalfModal)
const note = ref('')
const noteError = ref<string | null>(null)
const noteInput = useTemplateRef('noteInput')
const busy = ref(false)

/** The steps that sign this RA. */
const roles = computed(() => raRoleOptions(props.formula, ra.value.signoffRoles, props.assessment.signoff_step_codes ?? null))
/** Every step of its version: the history can name one that no longer signs (the building
 *  approver, once the building is approved). */
const allRoles = computed(() => raRoleOptions(props.formula, ra.value.signoffRoles))

const currentRole = computed(() => roles.value.find((role) => role.value === props.assessment.current_signoff_role))

// --- what still blocks Submit (the API checks the same) ----------------------------------------

const canSubmit = computed(() => props.actions && props.assessment.can_submit)

const CHECK_TABS: { value: RaCheckTab, label: string }[] = [
  { value: 'details', label: 'Details' },
  { value: 'hazards', label: 'Hazards' },
  { value: 'signoff', label: 'Sign-off' },
]

const checks = computed(() => {
  const found = raMissing(props.assessment, roles.value)
  // The API says when every hazard is rated; until then at least one is left.
  const hazards = props.assessment.is_complete ? 0 : Math.max(found.hazards.length, 1)
  const lines: Record<RaCheckTab, string[]> = {
    details: found.details,
    hazards: hazards ? [`${formatNumber(hazards, 0)} ${hazards === 1 ? 'hazard' : 'hazards'} to rate, or with open issues`] : [],
    summary: [],
    signoff: found.signoff.map((step) => `Signer: ${step}`),
  }
  // A building waiting for approval (or rejected, or inactive) stops it too.
  const building = props.assessment.location_approved === false
    ? props.assessment.location_problem ?? `Someone else approves a new ${ra.value.location.lower} first. Submit this RA once it is approved.`
    : null
  return {
    lines,
    building,
    count: lines.details.length + hazards + lines.signoff.length + (building ? 1 : 0),
  }
})

const submitBlockers = computed(() => {
  const blockers: { text: string, testid?: string }[] = []
  if (checks.value.count) blockers.push({ text: 'Fill in what is listed above first.' })
  // Submit sends what is saved.
  if (dirty?.value) blockers.push({ text: 'Save the signers before you submit.', testid: 'ra-save-signers-first' })
  return blockers
})

const route = useRoute()
function tabLink(tab: RaCheckTab) {
  return { query: { ...route.query, tab: raTabOfCheck(tab) } }
}

// --- actions -----------------------------------------------------------------------------------

async function run(action: () => Promise<RaAssessment>, success: (saved: RaAssessment) => string, event: (saved: RaAssessment) => void) {
  emit('failed', null)
  busy.value = true
  try {
    const saved = await action()
    event(saved)
    note.value = ''
    noteError.value = null
    emit('saved', saved)
    toast.add({ title: success(saved), color: 'success', icon: 'i-lucide-circle-check' })
  } catch (error) {
    emit('failed', error)
  } finally {
    busy.value = false
  }
}

async function submit() {
  const ok = await confirm({
    title: 'Submit for approval?',
    description: 'The RA is locked while the signers approve it in order. To change it, an approver or BCM must reject it back to draft.',
    confirmLabel: 'Submit for approval',
  })
  if (!ok) return
  await run(
    () => raApi.submit(props.assessment.id),
    () => 'Submitted for approval',
    () => $posthog?.capture('ra_assessment_submitted', { kind: ra.value.kind }),
  )
}

async function approve() {
  noteError.value = null
  await run(
    () => raApi.approve(props.assessment.id, note.value.trim() || null),
    (saved) => saved.status === 'approved' ? 'Assessment approved' : 'Approval recorded',
    (saved) => $posthog?.capture('ra_assessment_approved', { kind: ra.value.kind, is_final: saved.status === 'approved' }),
  )
}

function returned(comment: string, title = 'Returned to draft') {
  return run(
    () => raApi.returnToDraft(props.assessment.id, comment),
    () => title,
    () => $posthog?.capture('ra_assessment_returned', { kind: ra.value.kind }),
  )
}

/** The waiting step's signer rejects it with the note: it goes back to draft (as SCCA's). */
async function reject() {
  if (!note.value.trim()) {
    noteError.value = 'Give a reason for the rejection.'
    noteInput.value?.textareaRef?.focus()
    return
  }
  noteError.value = null
  const ok = await confirm({
    title: 'Reject this RA?',
    description: 'It goes back to draft so it can be changed. Approvals given so far are cleared. The signers stay assigned.',
    confirmLabel: 'Reject',
    destructive: true,
  })
  if (ok) await returned(note.value.trim(), 'Rejected and returned to draft')
}

/** BCM rejects it (in approval) or reopens a final RA, as the decisions say it: the comment is
 *  asked in a dialog worded like the signer's Reject. Same action: back to draft. */
async function sendBack() {
  const reopen = props.assessment.status === 'approved'
  const comment = await returnModal.open({ reopen }).result
  if (comment) await returned(comment, reopen ? 'Reopened and returned to draft' : 'Rejected and returned to draft')
}

/** BCM: change the signer of the waiting step, or approve it on their behalf. */
async function actForSigner(dialog: 'change' | 'on_behalf') {
  emit('failed', null)
  const assessment = props.assessment
  const step = {
    id: assessment.id,
    kind: ra.value.kind,
    ref: assessment.ref_no ?? `#${assessment.id}`,
    location: assessment.location?.name ?? '',
    step: currentRole.value ? raSignoffRoleName(currentRole.value.value, roles.value) : 'The waiting step',
    signer: assessment.awaiting_signer?.name ?? null,
    team: assessment.awaiting_step_team ?? null,
    assessorId: assessment.lic_user?.id ?? null,
    licomId: assessment.licom_user?.id ?? null,
  }
  const modal = dialog === 'change' ? changeSignerModal : onBehalfModal
  const saved = await modal.open({ step }).result
  if (saved) emit('saved', saved)
}

// --- history -----------------------------------------------------------------------------------

type EventKind = RaSignoffEvent['action'] | 'approved_on_behalf' | 'finalised' | 'reopened'

/** SCCA's labels and looks, for RA's events. */
const EVENTS: Record<EventKind, { label: string, icon: string, tone: string }> = {
  submitted: { label: 'Submitted for approval', icon: 'i-lucide-send', tone: 'bg-primary/10 text-primary ring-primary/25' },
  approved: { label: 'Approved', icon: 'i-lucide-circle-check', tone: 'bg-success/10 text-success ring-success/25' },
  approved_on_behalf: { label: 'Approved on behalf', icon: 'i-lucide-user-check', tone: 'bg-success/10 text-success ring-success/25' },
  finalised: { label: 'Final: all steps approved', icon: 'i-lucide-badge-check', tone: 'bg-success/10 text-success ring-success/25' },
  returned: { label: 'Rejected', icon: 'i-lucide-circle-x', tone: 'bg-error/10 text-error ring-error/25' },
  reopened: { label: 'Reopened', icon: 'i-lucide-rotate-ccw', tone: 'bg-warning/10 text-warning ring-warning/25' },
  accepted: { label: 'Accepted the revision', icon: 'i-lucide-check', tone: 'bg-info/10 text-info ring-info/25' },
  reassigned: { label: 'Step reassigned by BCM', icon: 'i-lucide-arrow-left-right', tone: 'bg-info/10 text-info ring-info/25' },
}

interface TimelineEvent extends Omit<RaSignoffEvent, 'action'> {
  kind: EventKind
}

/** Newest first, a final RA led by "Final: all steps approved". */
const history = computed<TimelineEvent[]>(() => {
  const events: TimelineEvent[] = props.assessment.signoff_history.map((event) => ({
    ...event,
    kind: event.on_behalf ? 'approved_on_behalf' : raIsReopen(event) ? 'reopened' : event.action,
  }))
  const { status, approved_at: approvedAt } = props.assessment
  if (status === 'approved' && approvedAt && events.length) {
    events.push({ kind: 'finalised', role: null, user: null, comment: null, at: approvedAt })
  }
  return events.reverse()
})
</script>

<template>
  <UCard data-testid="ra-approval">
    <template #header>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-lg font-semibold">
          Approval
        </h2>
        <StatusBadge
          :scale="raStatus"
          :value="raStatusKey(assessment)"
        />
      </div>
    </template>

    <div class="space-y-4">
      <p
        v-if="assessment.status === 'in_signoff'"
        class="flex items-start gap-2 rounded-md bg-elevated px-3 py-2 text-sm ring-1 ring-inset ring-default"
        data-testid="ra-approval-status"
      >
        <UIcon
          name="i-lucide-hourglass"
          class="mt-0.5 size-4 shrink-0 text-warning"
        />
        <span>
          Waiting for <span class="font-medium">{{ currentRole?.label ?? 'the next signer' }}</span>:
          {{ assessment.awaiting_signer?.name ?? 'no user picked' }}.
        </span>
      </p>
      <p
        v-else-if="assessment.status === 'approved'"
        class="text-sm"
        data-testid="ra-approval-status"
      >
        All sign-off steps approved on {{ formatDateTime(assessment.approved_at) }}. The RA is final.
      </p>
      <p
        v-else
        class="text-sm text-muted"
        data-testid="ra-approval-status"
      >
        Draft. When the RA is complete, submit it: the signers approve one by one and each person is emailed when it's their turn.
      </p>

      <template v-if="canSubmit && assessment.status === 'draft'">
        <div
          v-if="checks.count"
          class="rounded-md border border-error/40 bg-error/5 p-3"
          role="alert"
          data-testid="ra-approval-checks"
        >
          <p class="flex items-center gap-2 text-sm font-medium text-error">
            <UIcon
              name="i-lucide-circle-alert"
              class="size-4"
            />
            {{ formatNumber(checks.count, 0) }} {{ checks.count === 1 ? 'thing' : 'things' }} to fill in before you submit
          </p>
          <dl class="mt-2 space-y-2 text-sm">
            <template
              v-for="item in CHECK_TABS"
              :key="item.value"
            >
              <div v-if="checks.lines[item.value].length">
                <dt>
                  <NuxtLink
                    :to="tabLink(item.value)"
                    class="font-medium text-highlighted hover:text-primary hover:underline"
                  >
                    {{ item.label }}
                  </NuxtLink>
                </dt>
                <dd>
                  <ul class="list-disc space-y-0.5 pl-5 text-muted">
                    <li
                      v-for="line in checks.lines[item.value]"
                      :key="line"
                    >
                      {{ line }}
                    </li>
                  </ul>
                </dd>
              </div>
            </template>
            <div v-if="checks.building">
              <dt class="font-medium text-highlighted">
                {{ ra.location.single }}
              </dt>
              <dd class="text-muted">
                {{ checks.building }}
              </dd>
            </div>
          </dl>
        </div>
        <p
          v-else
          class="flex items-center gap-2 rounded-md border border-default p-3 text-sm font-medium text-success"
          data-testid="ra-approval-checks"
        >
          <UIcon
            name="i-lucide-circle-check"
            class="size-4"
          />
          Checks: nothing is missing
        </p>
      </template>

      <div
        v-if="canSubmit"
        class="space-y-2"
      >
        <ul
          v-if="submitBlockers.length"
          class="list-disc space-y-1 pl-5 text-sm text-muted"
        >
          <li
            v-for="blocker in submitBlockers"
            :key="blocker.text"
            :data-testid="blocker.testid"
          >
            {{ blocker.text }}
          </li>
        </ul>
        <UButton
          icon="i-lucide-send"
          label="Submit for approval"
          :disabled="submitBlockers.length > 0"
          :loading="busy"
          @click="submit"
        />
      </div>

      <div
        v-if="actions && assessment.can_approve && currentRole"
        class="space-y-3"
      >
        <p class="text-sm text-muted">
          By approving you agree to the sign-off statement on the Result and sign-off tab for this assessment.
        </p>
        <UFormField
          label="Note"
          help="Optional when you approve; required when you reject."
          :error="noteError ?? undefined"
        >
          <template #hint>
            <FieldCount
              :value="note"
              :max="TEXT_LIMITS.long"
            />
          </template>
          <UTextarea
            ref="noteInput"
            v-model="note"
            :maxlength="TEXT_LIMITS.long"
            class="w-full"
            :rows="2"
            autoresize
            aria-label="Approval note"
            @update:model-value="noteError = null"
          />
        </UFormField>
        <div class="flex flex-wrap gap-2">
          <UButton
            icon="i-lucide-circle-check"
            :label="`Approve as ${raStepShort(currentRole.value, roles)}`"
            :loading="busy"
            @click="approve"
          />
          <UButton
            color="error"
            variant="soft"
            icon="i-lucide-circle-x"
            label="Reject"
            :loading="busy"
            @click="reject"
          />
        </div>
      </div>

      <div
        v-else-if="actions && assessment.can_act_for_signer && currentRole"
        class="space-y-3"
        data-testid="ra-act-for-signer"
      >
        <p class="text-sm text-muted">
          {{ assessment.awaiting_signer?.name ?? 'The signer' }} signs this step. As BCM you can give it to someone else, or approve it on their behalf when they approved outside BCM Tools.
        </p>
        <div class="flex flex-wrap gap-2">
          <UButton
            icon="i-lucide-user-check"
            label="Approve on behalf"
            :loading="busy"
            @click="actForSigner('on_behalf')"
          />
          <UButton
            v-if="assessment.awaiting_step_team?.kind !== 'lic'"
            color="neutral"
            variant="outline"
            icon="i-lucide-user-round-cog"
            :label="assessment.awaiting_step_team?.kind === 'licom' ? `Reassign the ${ra.licom.short}` : 'Change the signer'"
            @click="actForSigner('change')"
          />
          <UButton
            v-if="assessment.can_return"
            color="error"
            variant="soft"
            icon="i-lucide-circle-x"
            label="Reject"
            :loading="busy"
            @click="sendBack"
          />
        </div>
      </div>

      <!-- BCM reopens a final RA, also from Monitoring (where a final RA lives). -->
      <div v-if="assessment.status === 'approved' && assessment.can_return">
        <UButton
          color="neutral"
          variant="outline"
          icon="i-lucide-rotate-ccw"
          label="Reopen"
          :loading="busy"
          @click="sendBack"
        />
      </div>

      <div v-if="history.length">
        <div class="mb-3 flex items-center justify-between gap-2">
          <h3 class="text-sm font-medium">
            History
          </h3>
          <span class="text-xs text-muted">{{ history.length }} {{ history.length === 1 ? 'event' : 'events' }}, newest first</span>
        </div>
        <ol
          class="text-sm"
          aria-label="Sign-off history"
        >
          <li
            v-for="(event, index) in history"
            :key="index"
            class="relative flex gap-3 pb-5 before:absolute before:bottom-0 before:left-3.5 before:top-8 before:w-px before:bg-(--ui-border) last:pb-0 last:before:hidden"
          >
            <span
              class="relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full ring-1 ring-inset"
              :class="EVENTS[event.kind].tone"
              aria-hidden="true"
            >
              <UIcon
                :name="EVENTS[event.kind].icon"
                class="size-4"
              />
            </span>
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <p class="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span class="font-medium text-highlighted">{{ EVENTS[event.kind].label }}</span>
                  <UBadge
                    v-if="event.role"
                    :label="raStepShort(event.role, allRoles)"
                    color="neutral"
                    variant="subtle"
                    size="sm"
                  />
                </p>
                <time
                  :datetime="event.at"
                  class="shrink-0 text-xs tabular-nums text-muted"
                >{{ formatDateTime(event.at) }}</time>
              </div>
              <p
                v-if="event.user"
                class="mt-0.5 flex items-center gap-1 text-xs text-muted"
              >
                <UIcon
                  name="i-lucide-user-round"
                  class="size-3.5"
                />
                {{ event.user }}
              </p>
              <p
                v-if="event.kind === 'reassigned'"
                class="mt-1 flex flex-wrap items-center gap-1.5 text-xs"
              >
                <span class="rounded bg-elevated px-1.5 py-0.5">{{ event.for_user || 'Nobody' }}</span>
                <UIcon
                  name="i-lucide-arrow-right"
                  class="size-3.5 text-muted"
                  aria-hidden="true"
                />
                <span class="sr-only">to</span>
                <span class="rounded bg-elevated px-1.5 py-0.5 font-medium">{{ event.to_user || '—' }}</span>
              </p>
              <p
                v-else-if="event.kind === 'approved_on_behalf' && event.for_user"
                class="mt-1 text-xs"
              >
                For <span class="font-medium">{{ event.for_user }}</span>
              </p>
              <a
                v-if="event.attachment"
                :href="event.attachment.url"
                class="mt-1 inline-flex items-center gap-1 text-xs text-primary hover:underline"
                download
              >
                <UIcon
                  name="i-lucide-paperclip"
                  class="size-3.5"
                />
                {{ event.attachment.filename }}
              </a>
              <blockquote
                v-if="event.comment"
                class="mt-2 whitespace-pre-line rounded-md border-l-2 border-default bg-elevated/60 px-3 py-2 text-sm"
              >
                {{ event.comment }}
              </blockquote>
            </div>
          </li>
        </ol>
      </div>
    </div>
  </UCard>
</template>

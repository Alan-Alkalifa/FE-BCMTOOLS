<script setup lang="ts">
import RaApprovalPanel from '~/components/ra/RaApprovalPanel.vue'
import RaBuildingApproverCard from '~/components/ra/RaBuildingApproverCard.vue'
import type { RaAssessment, RaFormula, RaSignoff, RaSignoffInput, RaUserRef } from '~/composables/useRa'

/**
 * The Sign-off tab: the Approval card (RaApprovalPanel: status, checks, actions and history),
 * the sign-off statement and the signers. In a draft, each step gets a BCM Tools user; the
 * signers then approve one after another. Rules live in the API.
 *
 * In Manage the record page's Save signers (top bar) submits this form. A changed signer must be
 * saved before the RA can be submitted.
 */
/** `actions: false` (Monitoring): the Approval card shows the status and history only.
 *  `panel: false` (Approval): the Approval card is above the tabs instead. */
const props = withDefaults(
  defineProps<{ assessment: RaAssessment, formula: RaFormula, actions?: boolean, panel?: boolean }>(),
  { actions: true, panel: true },
)
const emit = defineEmits<{ saved: [assessment: RaAssessment] }>()

const ra = useRaModule()
/** The steps of the assessment's configuration version: labels, titles, who picks the signer
 *  and whether the step is required. */
const roles = computed(() => raRoleOptions(props.formula, ra.value.signoffRoles, props.assessment.signoff_step_codes ?? null))
const toast = useToast()
const dirty = useRaDirty()
const saving = useRaSaving()
const formError = ref<string | null>(null)
const fieldErrors = ref<Record<string, string>>({})
const snapshot = ref('')

interface SignerState {
  signer_id: number | null
  signer: RaUserRef | null
}

function fromAssessment(assessment: RaAssessment): Record<string, SignerState> {
  return Object.fromEntries(roles.value.map(({ value }) => {
    const saved = assessment.signoffs.find((row) => row.role === value)
    return [value, {
      signer_id: saved?.signer?.id ?? null,
      signer: saved?.signer ?? null,
    }]
  }))
}

const state = reactive<Record<string, SignerState>>(fromAssessment(props.assessment))

function key(values: Record<string, SignerState>) {
  return JSON.stringify(Object.fromEntries(Object.entries(values).map(([role, item]) => [role, item.signer_id])))
}

function reset(assessment: RaAssessment) {
  Object.assign(state, fromAssessment(assessment))
  snapshot.value = key(state)
  fieldErrors.value = {}
  if (dirty) dirty.value = false
}

watch(() => props.assessment, (assessment) => reset(assessment), { immediate: true })
const changed = computed(() => key(state) !== snapshot.value)
watch(changed, (value) => {
  if (dirty) dirty.value = value
})

const editing = computed(() => props.assessment.can_edit)
/** A building waiting for approval (or rejected) can't have its RA submitted yet. */
const locationApproved = computed(() => props.assessment.location_approved !== false)

/** The designation is the picked signer's job title in the user directory. */
function onPicked(role: string, picked: RaUserRef | null) {
  state[role]!.signer = picked
  fieldErrors.value = Object.fromEntries(
    Object.entries(fieldErrors.value).filter(([field]) => !field.startsWith(`signoffs.${role}`)),
  )
}

function clearSigner(role: string) {
  const item = state[role]!
  item.signer_id = null
  item.signer = null
}

function modeOf(role: string) {
  return roles.value.find((item) => item.value === role)?.mode ?? 'chosen'
}

/** A step signed by the LIC or LICOM picked on the Details tab. */
function teamMember(role: string) {
  const mode = modeOf(role)
  return mode === 'lic' || mode === 'licom' ? ra.value[mode].short : null
}

/** A step signed by the fixed signer BCM sets in RA configuration (put on it at Submit). */
function isFixed(role: string) {
  return modeOf(role) === 'fixed'
}

function payload(): RaSignoffInput[] {
  return roles.value
    .filter(({ value }) => !teamMember(value) && !isFixed(value))
    .map(({ value }) => ({ role: value, signer_id: state[value]!.signer_id }))
}

function fail(error: unknown, fallback: string) {
  const details = (error as { data?: { details?: Record<string, string> } } | null)?.data?.details ?? {}
  fieldErrors.value = Object.fromEntries(Object.entries(details).filter(([field]) => field.startsWith('signoffs.')))
  formError.value = raStatusMessage(error) ?? (Object.keys(fieldErrors.value).length ? 'Choose who signs every required step.' : null) ?? fallback
}

async function saveSigners() {
  formError.value = null
  if (!editing.value || !changed.value) return
  if (saving) saving.value = true
  try {
    const saved = await raApi.update(props.assessment.id, { signoffs: payload() })
    reset(saved)
    toast.add({ title: 'Signers saved', color: 'success', icon: 'i-lucide-circle-check' })
    emit('saved', saved)
  } catch (error) {
    fail(error, apiErrorMessage(error))
  } finally {
    if (saving) saving.value = false
  }
}

/** An action of the Approval card failed (null: a new one starts). */
function onFailed(error: unknown) {
  if (!error) formError.value = null
  else fail(error, apiErrorMessage(error))
}

function onSaved(saved: RaAssessment) {
  reset(saved)
  emit('saved', saved)
}

const raSignoffStep = defineStatusScale({
  approved: { label: 'Approved', color: 'success', icon: 'i-lucide-badge-check' },
  current: { label: 'Waiting for approval', color: 'info', icon: 'i-lucide-hourglass' },
  waiting: { label: 'Not yet', color: 'neutral', icon: 'i-lucide-circle-dashed' },
  unassigned: { label: 'Signer needed', color: 'warning', icon: 'i-lucide-user-x' },
  optional: { label: 'Optional', color: 'neutral', icon: 'i-lucide-circle-dashed' },
  skipped: { label: 'Not required', color: 'neutral', icon: 'i-lucide-circle-minus' },
})

function saved(role: string): RaSignoff | undefined {
  return props.assessment.signoffs.find((row) => row.role === role)
}

function isOptional(role: string) {
  return roles.value.find((item) => item.value === role)?.mandatory === false
}

function stepKey(role: string) {
  const row = saved(role)
  if (row?.approved_at) return 'approved'
  if (props.assessment.status !== 'draft') {
    if (!row?.signer) return 'skipped'
    if (props.assessment.status === 'in_signoff') return role === props.assessment.current_signoff_role ? 'current' : 'waiting'
    return null
  }
  if (state[role]?.signer_id) return null
  if (isFixed(role)) return null
  return isOptional(role) ? 'optional' : 'unassigned'
}
</script>

<template>
  <!-- A form so that the record page's Save signers (top bar) submits it. -->
  <form
    id="ra-form-signoff"
    class="space-y-6"
    novalidate
    @submit.prevent="saveSigners"
  >
    <UAlert
      v-if="formError"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Couldn't complete the sign-off step"
      :description="formError"
    />

    <!-- For a reader who can't submit it: the Approval card's checks tell the one who can. -->
    <UAlert
      v-if="assessment.status === 'draft' && !locationApproved && !(actions && assessment.can_submit)"
      color="warning"
      variant="subtle"
      icon="i-lucide-hourglass"
      :title="`This RA can't be submitted yet`"
      :description="assessment.location_problem ?? `Someone else approves a new ${ra.location.lower} first. Submit this RA once it is approved.`"
    />
    <!-- A new building waiting for approval: the building approver signs this RA first. -->
    <RaBuildingApproverCard
      v-if="assessment.status !== 'draft' || locationApproved"
      :assessment="assessment"
      :formula="formula"
    />

    <RaApprovalPanel
      v-if="panel"
      :assessment="assessment"
      :formula="formula"
      :actions="actions"
      @saved="onSaved"
      @failed="onFailed"
    />

    <UCard>
      <template #header>
        <h2 class="text-lg font-semibold">
          Risk assessment sign-off
        </h2>
        <p class="text-sm text-muted">
          The statement or conditions that each signer is required to review and formally acknowledge their agreement to before signing the document.
        </p>
      </template>
      <blockquote
        v-if="formula.signoff_statement_en"
        lang="en"
        class="border-l-2 border-accented pl-4 text-sm whitespace-pre-line text-default"
        data-testid="signoff-statement-en"
      >
        {{ formula.signoff_statement_en }}
      </blockquote>
    </UCard>

    <section
      aria-labelledby="ra-signers"
      class="space-y-3"
    >
      <div>
        <h2
          id="ra-signers"
          class="text-lg font-semibold"
        >
          Signers
        </h2>
        <p class="text-sm text-muted">
          Approval follows the specified sequence, and only BCM Tools users are authorized to sign.
        </p>
      </div>
      <ol
        class="grid gap-6 md:grid-cols-2"
        :class="{ 'xl:grid-cols-3': roles.length === 3 }"
      >
        <li
          v-for="(role, index) in roles"
          :key="role.value"
        >
          <UCard
            class="h-full"
            :class="{ 'ring-2 ring-info': assessment.status === 'in_signoff' && role.value === assessment.current_signoff_role }"
          >
            <template #header>
              <div class="flex items-start justify-between gap-3">
                <div>
                  <p class="text-xs text-muted">
                    Step {{ index + 1 }} of {{ roles.length }}
                  </p>
                  <h3 class="font-semibold">
                    {{ role.label }}
                  </h3>
                  <p class="text-sm text-muted">
                    {{ role.hint }}
                  </p>
                </div>
                <StatusBadge
                  v-if="stepKey(role.value)"
                  :scale="raSignoffStep"
                  :value="stepKey(role.value)"
                  size="sm"
                />
              </div>
            </template>

            <div
              v-if="editing"
              class="space-y-4"
            >
              <UFormField
                v-if="teamMember(role.value)"
                label="Signer"
                :name="`signoffs.${role.value}`"
                :help="`The ${teamMember(role.value)}: change them on the Details tab.`"
                :error="fieldErrors[`signoffs.${role.value}`]"
                required
              >
                <UInput
                  :model-value="state[role.value]!.signer?.name ?? ''"
                  :placeholder="`Pick the ${teamMember(role.value)} on the Details tab`"
                  :aria-label="`Signer: ${role.label}`"
                  icon="i-lucide-lock"
                  readonly
                  disabled
                  class="w-full"
                />
              </UFormField>
              <UFormField
                v-else-if="isFixed(role.value)"
                label="Signer"
                :name="`signoffs.${role.value}`"
                help="The fixed signer BCM sets in RA configuration. Put on the step at Submit."
                :error="fieldErrors[`signoffs.${role.value}`]"
                :required="role.mandatory !== false"
              >
                <UInput
                  :model-value="state[role.value]!.signer?.name ?? ''"
                  placeholder="Set by BCM in RA configuration"
                  :aria-label="`Signer: ${role.label}`"
                  icon="i-lucide-lock"
                  readonly
                  disabled
                  class="w-full"
                />
              </UFormField>
              <UFormField
                v-else
                label="Signer"
                :name="`signoffs.${role.value}`"
                :help="role.mandatory === false ? 'Optional. The step is skipped when no one signs it.' : role.mode === 'default' ? 'Filled in from RA configuration. You can change it.' : undefined"
                :error="fieldErrors[`signoffs.${role.value}`] ?? fieldErrors[`signoffs.${role.value}.signer_id`]"
                :required="role.mandatory !== false"
              >
                <div class="flex gap-2">
                  <RaSignerSelect
                    v-model="state[role.value]!.signer_id"
                    :current="state[role.value]!.signer"
                    :aria-label="`Signer: ${role.label}`"
                    class="min-w-0 flex-1"
                    @picked="(picked) => onPicked(role.value, picked)"
                  />
                  <UTooltip
                    v-if="state[role.value]!.signer_id"
                    text="Remove signer"
                  >
                    <UButton
                      color="neutral"
                      variant="ghost"
                      icon="i-lucide-x"
                      :aria-label="`Remove the signer of ${role.label}`"
                      @click="clearSigner(role.value)"
                    />
                  </UTooltip>
                </div>
              </UFormField>
              <UFormField
                label="Designation"
                help="The signer's job title in the user directory."
              >
                <UInput
                  :model-value="state[role.value]!.signer?.job_title ?? ''"
                  :placeholder="state[role.value]!.signer ? 'No job title in their profile' : 'Pick a signer first'"
                  :aria-label="`Designation: ${role.label}`"
                  readonly
                  disabled
                  class="w-full"
                />
              </UFormField>
            </div>

            <dl
              v-else
              class="space-y-3 text-sm"
            >
              <div>
                <dt class="text-muted">
                  Signer
                </dt>
                <dd class="font-medium text-highlighted">
                  {{ saved(role.value)?.name ?? '—' }}
                </dd>
                <dd
                  v-if="saved(role.value)?.signer?.email"
                  class="text-muted"
                >
                  {{ saved(role.value)?.signer?.email }}
                </dd>
              </div>
              <div>
                <dt class="text-muted">
                  Designation
                </dt>
                <dd>{{ saved(role.value)?.designation || '—' }}</dd>
              </div>
              <div v-if="saved(role.value)?.approved_at">
                <dt class="text-muted">
                  Approved
                </dt>
                <dd>
                  {{ formatDateTime(saved(role.value)?.approved_at) }}
                  <span
                    v-if="saved(role.value)?.approved_by && saved(role.value)?.approved_by !== saved(role.value)?.name"
                    class="text-muted"
                  >· by {{ saved(role.value)?.approved_by }} on their behalf</span>
                </dd>
                <dd v-if="saved(role.value)?.evidence">
                  <ULink
                    :href="saved(role.value)?.evidence?.url"
                    external
                    class="inline-flex items-center gap-1 text-primary hover:underline"
                  >
                    <UIcon
                      name="i-lucide-paperclip"
                      class="size-3.5"
                    />
                    Evidence: {{ saved(role.value)?.evidence?.filename }}
                  </ULink>
                </dd>
              </div>
              <div v-if="saved(role.value)?.comment">
                <dt class="text-muted">
                  Comment
                </dt>
                <dd class="whitespace-pre-line">
                  {{ saved(role.value)?.comment }}
                </dd>
              </div>
            </dl>
          </UCard>
        </li>
      </ol>
    </section>
  </form>
</template>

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

/** The LICOM (NRSOH) step: signed by the LICOM of the Details tab, or picked here when RA
 *  configuration says so. Never the assessor, and only the assessor picks it (as the API). */
function isLicomStep(role: string) {
  return modeOf(role) === 'licom' || role === 'reviewed_by'
}
const assessorIds = computed(() => [props.assessment.lic_user?.id].filter((id): id is number => typeof id === 'number'))
const licomNote = computed(() => `Only the assessor can pick another ${ra.value.licom.short}.`)
/** The LICOM step can't be picked by this reader (not the assessor; an older API says nothing). */
function licomLocked(role: string) {
  return isLicomStep(role) && props.assessment.is_assessor === false
}
/** Why the LICOM step's signer can't stay: they are the assessor. */
function licomError(role: string) {
  if (!isLicomStep(role)) return undefined
  if (modeOf(role) === 'licom') return props.assessment.licom_problem ?? undefined
  const id = state[role]?.signer_id
  return id && assessorIds.value.includes(id) ? `The ${ra.value.licom.short} must be someone other than the assessor.` : undefined
}

/** A step signed by the fixed signer BCM sets in RA configuration (put on it at Submit). */
function isFixed(role: string) {
  return modeOf(role) === 'fixed'
}

function payload(): RaSignoffInput[] {
  return roles.value
    .filter(({ value }) => !teamMember(value) && !isFixed(value) && !licomLocked(value))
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

    <!-- As SCCA's sign-off: the statement beside one Sign-off card with the steps in order. -->
    <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <UCard>
        <template #header>
          <h2 class="text-lg font-semibold">
            Risk assessment sign-off
          </h2>
          <p class="mt-1 text-sm text-muted">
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

      <UCard
        class="lg:sticky lg:top-6"
        aria-labelledby="ra-signers"
      >
        <template #header>
          <h2
            id="ra-signers"
            class="text-lg font-semibold"
          >
            Sign-off
          </h2>
          <p class="mt-1 text-sm text-muted">
            Approval follows the specified sequence, and only BCM Tools users are authorized to sign.
            <template v-if="roles.some((role) => role.mandatory === false)">
              An optional step without a signer is skipped.
            </template>
          </p>
        </template>
        <ol class="space-y-4">
          <li
            v-for="(role, index) in roles"
            :key="role.value"
            class="space-y-1.5"
            :class="{ 'rounded-md bg-info/5 p-2 -m-2': assessment.status === 'in_signoff' && role.value === assessment.current_signoff_role }"
          >
            <div class="flex items-start justify-between gap-2">
              <h3 class="text-sm font-medium">
                <span class="sr-only">Step {{ index + 1 }} of {{ roles.length }}: </span>
                <span aria-hidden="true">{{ index + 1 }}. </span>{{ role.label }}
              </h3>
              <StatusBadge
                v-if="stepKey(role.value)"
                :scale="raSignoffStep"
                :value="stepKey(role.value)"
                size="sm"
              />
            </div>
            <p
              v-if="role.hint"
              class="text-xs text-muted"
            >
              {{ role.hint }}
            </p>

            <template v-if="editing">
              <UFormField
                v-if="teamMember(role.value) || isFixed(role.value) || licomLocked(role.value)"
                :name="`signoffs.${role.value}`"
                :help="teamMember(role.value)
                  ? (licomLocked(role.value) ? licomNote : `The ${teamMember(role.value)}: change them on the Details tab.`)
                  : isFixed(role.value) ? 'Fixed signer, set by BCM in RA configuration. It is applied at Submit.' : licomNote"
                :error="fieldErrors[`signoffs.${role.value}`] ?? licomError(role.value)"
                :required="role.mandatory !== false"
              >
                <UInput
                  :model-value="state[role.value]!.signer?.name ?? ''"
                  :placeholder="teamMember(role.value) ? `Pick the ${teamMember(role.value)} on the Details tab` : isFixed(role.value) ? 'Set by BCM in RA configuration' : undefined"
                  :aria-label="`Signer: ${role.label}`"
                  icon="i-lucide-lock"
                  readonly
                  disabled
                  class="w-full"
                />
              </UFormField>
              <UFormField
                v-else
                :name="`signoffs.${role.value}`"
                :help="role.mandatory === false ? 'Optional. The step is skipped when no one signs it.' : role.mode === 'default' ? 'Filled in from RA configuration. You can change it.' : undefined"
                :error="fieldErrors[`signoffs.${role.value}`] ?? fieldErrors[`signoffs.${role.value}.signer_id`] ?? licomError(role.value)"
                :required="role.mandatory !== false"
              >
                <div class="flex gap-2">
                  <RaSignerSelect
                    v-model="state[role.value]!.signer_id"
                    :current="state[role.value]!.signer"
                    :exclude="isLicomStep(role.value) ? assessorIds : []"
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
              <p
                v-if="state[role.value]!.signer"
                class="text-xs text-muted"
              >
                {{ state[role.value]!.signer?.job_title || 'No designation' }}
              </p>
            </template>

            <template v-else>
              <p class="text-sm">
                <span class="font-medium text-highlighted">{{ saved(role.value)?.name ?? '—' }}</span>
                <span
                  v-if="saved(role.value)?.signer?.email"
                  class="text-muted"
                > · {{ saved(role.value)?.signer?.email }}</span>
              </p>
              <p class="text-xs text-muted">
                {{ saved(role.value)?.designation || 'No designation' }}
              </p>
            </template>

            <p
              v-if="saved(role.value)?.approved_at"
              class="text-xs text-muted"
            >
              Approved {{ formatDateTime(saved(role.value)?.approved_at) }}<span v-if="saved(role.value)?.approved_by && saved(role.value)?.approved_by !== saved(role.value)?.name"> on behalf, by {{ saved(role.value)?.approved_by }}</span><span v-if="saved(role.value)?.comment">: “{{ saved(role.value)?.comment }}”</span>
            </p>
            <a
              v-if="saved(role.value)?.evidence"
              :href="saved(role.value)?.evidence?.url"
              class="inline-flex items-center gap-1 text-xs text-primary hover:underline"
              download
            >
              <UIcon
                name="i-lucide-paperclip"
                class="size-3.5"
              />
              Evidence: {{ saved(role.value)?.evidence?.filename }}
            </a>
          </li>
        </ol>
      </UCard>
    </div>
  </form>
</template>

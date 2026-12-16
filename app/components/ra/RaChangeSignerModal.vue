<script setup lang="ts">
import type { RaAssessment } from '~/composables/useRa'

/** The waiting step an RA action is for, as the BCM board or the Sign-off tab shows it. */
export interface RaWaitingStep {
  id: number
  /** RA (head office) or RA Branch: the new signer needs access to that side. */
  kind: RaKind
  /** Ref. no. (or "#12") and the building, for the dialog's description. */
  ref: string
  location: string
  /** e.g. "Acknowledged by Unit (Head of Unit)". */
  step: string
  signer: string | null
  working_days_waiting?: number | null
  /** The LIC step (signed by the assessor, never reassigned) or the LICOM step (signs as the
   *  LICOM of Details: reassigning it changes the LICOM) and its number in the sign-off list. */
  team?: { kind: 'lic' | 'licom', number: number } | null
  /** Never offered as the new LICOM: the assessor and the current LICOM. */
  assessorId?: number | null
  licomId?: number | null
}

/** BCM: give the waiting sign-off step to another user, with a reason (as SCCA's reassign). */
const props = defineProps<{ step: RaWaitingStep }>()
const emit = defineEmits<{ close: [assessment?: RaAssessment] }>()

const side = computed(() => RA_MODULES[props.step.kind])
/** The LICOM step: the dialog reassigns the LICOM (NRSOH on RA Branch). */
const licomStep = computed(() => props.step.team?.kind === 'licom')
const licomName = computed(() => side.value.licom.short)
const excluded = computed(() => (licomStep.value ? [props.step.assessorId, props.step.licomId].filter((id): id is number => typeof id === 'number') : []))
const pickedName = ref('')
const title = computed(() => (licomStep.value ? `Reassign the ${licomName.value}?` : 'Change the signer'))
const waited = computed(() => {
  const days = props.step.working_days_waiting
  if (days == null) return ''
  return days <= 0 ? ' since today' : ` and has waited ${raWaiting(days)}`
})
const toast = useToast()
const userId = ref<number | null>(null)
const reason = ref('')
const busy = ref(false)
const errors = ref<Record<string, string>>({})

function onPick(user: { display_name?: string | null, email?: string | null } | null) {
  pickedName.value = user?.display_name || user?.email || ''
  delete errors.value.user_id
}

async function save() {
  errors.value = {}
  if (!userId.value) errors.value.user_id = licomStep.value ? `Pick the new ${licomName.value}.` : 'Pick the new signer.'
  if (!reason.value.trim()) errors.value.reason = 'Say why the step moves, e.g. the signer is on leave.'
  if (Object.keys(errors.value).length) return
  busy.value = true
  try {
    const result = await raApi.changeSigner(props.step.id, userId.value!, reason.value.trim())
    toast.add({
      title: licomStep.value ? `${licomName.value} reassigned` : 'Signer changed',
      description: result.sent ? 'The new signer has been emailed.' : 'The email could not be sent. Please let the new signer know.',
      color: 'success',
      icon: 'i-lucide-circle-check',
    })
    emit('close', result.assessment)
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
    :title="title"
    :description="`${step.ref} · ${step.location}`"
  >
    <template #body>
      <form
        id="ra-change-signer-form"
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
          <span class="font-medium">{{ step.step }}</span> is with
          <span class="font-medium">{{ step.signer || 'nobody' }}</span>{{ waited }}.
          The new signer is emailed and the reminder clock starts again.
        </p>
        <UFormField
          :label="licomStep ? `New ${licomName}` : 'New signer'"
          name="user_id"
          required
          :help="licomStep && pickedName
            ? `${pickedName} becomes the ${licomName} and signs step ${step.team?.number}. The assessor cannot be picked as ${licomName}.`
            : `An active user with ${side.title} access.`"
          :error="errors.user_id"
        >
          <UserPicker
            v-model="userId"
            :permission="side.perm.access"
            :exclude="excluded"
            :aria-label="licomStep ? `New ${licomName}` : 'New signer'"
            filters
            @pick="onPick"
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
            :maxlength="TEXT_LIMITS.long"
            :rows="3"
            class="w-full"
            placeholder="e.g. Kurniawati is on leave until 30 Oct. Her deputy signs."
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
          form="ra-change-signer-form"
          icon="i-lucide-user-round-cog"
          :label="licomStep ? `Reassign the ${licomName}` : 'Change signer'"
          :loading="busy"
        />
      </div>
    </template>
  </UModal>
</template>

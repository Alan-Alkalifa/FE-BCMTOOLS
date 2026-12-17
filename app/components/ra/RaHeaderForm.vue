<script setup lang="ts">
import { parseDate, type CalendarDate } from '@internationalized/date'
import { z } from 'zod'
import type { RaAssessment, RaAssessmentSummary, RaFormula, RaUserRef } from '~/composables/useRa'

const props = defineProps<{ assessment: RaAssessment, formula: RaFormula }>()
const emit = defineEmits<{ saved: [assessment: RaAssessment] }>()

const ra = useRaModule()
const { can } = useAuth()
/** In sign-off or approved: shown, not edited. */
const locked = computed(() => !props.assessment.can_edit)
/** The building's own fields (organization and building) need the building edit permission too. */
const buildingLocked = computed(() => locked.value || !can(ra.value.perm.edit))
/** The building on the RA: its details are edited in the card, saved with the RA's Save. */
const { data: building } = useRaLocation(() => props.assessment.location.id)
const buildingForm = useTemplateRef('buildingForm')
/** Which building it is, as the lookup shows it. */
/** Where the building form puts its Building group (above the previous final ratings). */
const buildingSlot = `ra-building-slot-${useId()}`
const buildingLabel = computed(() => props.assessment.location.name)
const dateRange = raAssessmentDateRange()
/** The assessor (who made the RA, its LIC) is never the LICOM: left out of the picker. */
const assessorIds = computed(() => [props.assessment.lic_user?.id].filter((id): id is number => typeof id === 'number'))
/** Only the assessor picks the LICOM: anyone else (the LICOM themself) sees it locked and can
 *  still edit the LICOM mobile number. An older backend says nothing: not locked. */
const licomLock = computed(() => !locked.value && props.assessment.is_assessor === false
  ? `Only the assessor can pick another ${ra.value.licom.short}.`
  : undefined)
/** A draft whose LICOM is the assessor (from before the rule), until another is picked. */
const licomProblem = computed(() => state.licom_user_id === (props.assessment.licom_user?.id ?? null)
  ? props.assessment.licom_problem ?? undefined
  : undefined)
/** A draft kept with a date outside this year up to today: why it can't be submitted, on the
 *  field until the date is changed (the API says the same, `assessment_date_problem`). */
const dateProblem = computed(() => state.assessment_date === (props.assessment.assessment_date ?? '')
  ? props.assessment.assessment_date_problem ?? undefined
  : undefined)
const toast = useToast()
const form = useTemplateRef('form')
const dirty = useRaDirty()
const howList = computed(() => (props.formula.how_ra_works_en ?? '').split('\n').map((line) => line.trim()).filter(Boolean))
/** The record page's Save (top bar) submits this form and shows it saving. */
const saving = useRaSaving()
const formError = ref<string | null>(null)
const snapshot = ref('')

// A mobile number: required, and a phone number (raPhoneProblem), as the API checks.
const phoneField = (message: string) => z.string().trim().min(1, message).superRefine((value, context) => {
  const problem = value ? raPhoneProblem(value) : null
  if (problem) context.addIssue({ code: 'custom', message: problem })
})
const schema = z.object({
  period_year: z.number('Enter the RA period.').int().min(2000).max(2100),
  assessment_date: z.string().min(1, 'Enter the assessment date.'),
  due_date: z.string().nullable(),
  reason: z.string('Choose the reason for this assessment.').nullable(),
  // The LIC is the assessor (who made the RA): shown, never picked or sent.
  lic_user_id: z.number().nullable(),
  lic_phone: phoneField(`Enter the ${ra.value.lic.short} mobile number.`),
  licom_user_id: z.number(`Choose the ${ra.value.licom.short}.`),
  licom_phone: phoneField(`Enter the ${ra.value.licom.short} mobile number.`),
}).superRefine((value, context) => {
  // From 1 January of this year to today (WIB). Only when the date changes, so a draft kept
  // with an older date still saves; the field shows why it can't be submitted (dateProblem).
  if (value.assessment_date !== (props.assessment.assessment_date ?? '')) {
    const outside = raAssessmentDateProblem(value.assessment_date)
    if (outside) context.addIssue({ code: 'custom', path: ['assessment_date'], message: outside })
  }
  const months = props.formula.renewal_months || 12
  const period = raRenewalPeriod(months)
  // Like SCCA's System change: a structural change picks its renewal date, at most one renewal period on.
  if (value.reason !== RA_CUSTOM_DUE_REASON || !value.assessment_date) return
  if (!value.due_date) {
    context.addIssue({ code: 'custom', path: ['due_date'], message: `Enter the renewal due date. It can be sooner than ${period}.` })
  } else if (value.due_date < value.assessment_date) {
    context.addIssue({ code: 'custom', path: ['due_date'], message: 'Cannot be before the assessment date.' })
  } else if (value.due_date > parseDate(value.assessment_date).add({ months }).toString()) {
    context.addIssue({ code: 'custom', path: ['due_date'], message: `Cannot be later than ${period} after the assessment date.` })
  }
})
type State = Omit<z.infer<typeof schema>, 'lic_user_id' | 'licom_user_id'> & {
  lic_user_id: number | null
  licom_user_id: number | null
}
type Member = 'lic' | 'licom'
const MEMBERS: Member[] = ['lic', 'licom']
/** The building's other RAs: as on New assessment (SCCA's conditions), New building fits only
 *  its first RA. Annual review and Structural change follow a final RA while no other RA of the
 *  building is open, and a Structural change not when its renewal is overdue (the API's reasons,
 *  `problems`). The building can't change here, so a reason it doesn't fit is offered
 *  disabled, saying why. */
const others = computed<RaAssessmentSummary[] | null>(() =>
  building.value ? building.value.assessments.filter((row) => row.id !== props.assessment.id) : null)
/** The building's last final RA before this one, for the Previous final ratings box. */
const previousFinal = computed(() => (others.value ?? [])
  .filter((row) => row.status === 'approved')
  .toSorted((a, b) => (b.approved_at ?? '').localeCompare(a.approved_at ?? '') || b.id - a.id)[0] ?? null)
const ruled = ref<Partial<Record<RaReason, string>>>({})
watch(() => props.assessment.location.id, async (id) => {
  const found: Partial<Record<RaReason, string>> = {}
  await Promise.all((['annual_review', 'structural_change'] as const).map(async (reason) => {
    try {
      const scope = await raApi.locationScope(ra.value.kind, reason, props.assessment.id)
      const problem = scope.problems?.[String(id)]
      if (problem) found[reason] = problem
    } catch {
      // The API checks again on save.
    }
  }))
  ruled.value = found
}, { immediate: true })
/** Assessment windows, as SCCA's: each reason says its window today. A closed one stays
 *  selectable (a window exception may open it; the API checks). */
const { data: windowsToday, refresh: refreshWindows } = useRaWindows(() => ra.value.kind)
onActivated(() => refreshWindows())
const reasonWindow = (code: string | null | undefined) => windowsToday.value?.reasons.find((row) => row.code === code)
const reasonItems = computed(() => RA_REASONS.map((reason) => {
  const list = others.value
  let why: string | undefined = ruled.value[reason.value]
  if (list && reason.value === 'new_building' && list.length) why = 'This building already has another RA.'
  return { label: reason.label, value: reason.value, disabled: Boolean(why) && state.reason !== reason.value, description: why ?? windowReasonText(reasonWindow(reason.value)) }
}))
/** The window of a reason the draft is being changed to. */
const reasonNote = computed(() => (state.reason === (props.assessment.reason ?? null)
  ? null
  : windowReasonNote(reasonWindow(state.reason), ra.value.location.lower)))
const reasonModel = computed<RaReason | undefined>({
  get: () => (state.reason as RaReason | null) ?? undefined,
  set: (value) => {
    state.reason = value ?? null
  },
})

function fromAssessment(assessment: RaAssessment): State {
  return {
    period_year: assessment.period_year,
    assessment_date: assessment.assessment_date ?? '',
    due_date: assessment.due_date,
    reason: assessment.reason ?? null,
    lic_user_id: assessment.lic_user?.id ?? null,
    lic_phone: assessment.lic_phone ?? '',
    licom_user_id: assessment.licom_user?.id ?? null,
    licom_phone: assessment.licom_phone ?? '',
  }
}

const state = reactive<State>(fromAssessment(props.assessment))
/** The picked users, for the pickers' labels and their mobile numbers. */
const users = reactive<Record<Member, RaUserRef | null>>({
  lic: props.assessment.lic_user,
  licom: props.assessment.licom_user,
})

const assessmentDate = computed({
  get: () => state.assessment_date ? parseDate(state.assessment_date) : undefined,
  set: (value: CalendarDate | null | undefined) => {
    state.assessment_date = value ? value.toString() : ''
  },
})

/** As SCCA: every other field waits for the reason. */
const noReason = computed(() => !state.reason)

/** Structural change picks its renewal date; every other reason follows the configured period. */
const customDue = computed(() => state.reason === RA_CUSTOM_DUE_REASON)
const standardRenewal = computed(() => state.reason === 'new_building' || state.reason === 'annual_review')
const renewalMonths = computed(() => props.formula.renewal_months || 12)
const renewalPeriod = computed(() => raRenewalPeriod(renewalMonths.value))
const standardDue = computed(() => state.assessment_date ? parseDate(state.assessment_date).add({ months: renewalMonths.value }).toString() : null)
const dueDate = computed({
  get: () => state.due_date ? parseDate(state.due_date) : undefined,
  set: (value: CalendarDate | null | undefined) => {
    state.due_date = value ? value.toString() : null
  },
})

function reset(assessment: RaAssessment) {
  Object.assign(state, fromAssessment(assessment))
  Object.assign(users, { lic: assessment.lic_user, licom: assessment.licom_user })
  snapshot.value = JSON.stringify(state)
  if (dirty) dirty.value = false
}

watch(() => props.assessment, (assessment) => reset(assessment), { immediate: true })
// Unsaved changes: the RA's own fields, or the building's (its organization and details).
watch([state, () => buildingForm.value?.changed], () => {
  if (dirty) dirty.value = JSON.stringify(state) !== snapshot.value || Boolean(buildingForm.value?.changed)
}, { deep: true })

async function onSubmit() {
  formError.value = null
  if (saving) saving.value = true
  try {
    // The building first, so nothing is half saved when one of its fields needs attention.
    if ((await buildingForm.value?.save()) === false) {
      formError.value = `Check the ${ra.value.location.lower} details marked below.`
      return
    }
    const { lic_user_id: _lic, licom_user_id, reason, due_date, period_year, ...fields } = state
    // The RA period is the year of the assessment date: it follows a changed date. An RA whose
    // date was not changed keeps its period.
    const dateChanged = state.assessment_date !== (props.assessment.assessment_date ?? '')
    // An assessment from before users were picked keeps its typed names until someone is picked.
    const saved = await raApi.update(props.assessment.id, {
      ...blankToNull({ ...fields }),
      period_year: dateChanged ? raPeriodOf(state.assessment_date) ?? period_year : period_year,
      ...(reason ? { reason: reason as RaReason } : {}),
      ...(reason === RA_CUSTOM_DUE_REASON ? { due_date } : {}),
      ...(licom_user_id ? { licom_user_id } : {}),
    })
    reset(saved)
    toast.add({ title: 'Assessment saved', color: 'success', icon: 'i-lucide-circle-check' })
    emit('saved', saved)
  } catch (error) {
    form.value?.setErrors(raHeaderErrors(apiFieldErrors(error)))
    formError.value = raErrorText(error, { lic: ra.value.lic.short, licom: ra.value.licom.short })
  } finally {
    if (saving) saving.value = false
  }
}
</script>

<template>
  <UForm
    id="ra-form-details"
    ref="form"
    :schema="schema"
    :state="state"
    class="space-y-6"
    @submit="onSubmit"
  >
    <UAlert
      v-if="formError"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Couldn't save the details"
      :description="formError"
      :ui="{ description: 'whitespace-pre-line' }"
    />

    <!-- As SCCA's Application tab: the details card and, beside it, how it works. -->
    <div
      class="grid items-start gap-6"
      :class="howList.length ? 'lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]' : ''"
    >
      <UCard>
        <template #header>
          <h2 class="text-lg font-semibold">
            Building details
          </h2>
        </template>

        <div class="grid items-start gap-4 sm:grid-cols-2">
          <UFormField
            label="Reason for assessment"
            name="reason"
            required
            :help="raReasonHelp(state.reason, renewalMonths)"
          >
            <USelect
              v-model="reasonModel"
              :items="reasonItems"
              :disabled="locked"
              placeholder="Select a reason"
              class="w-full"
              aria-label="Reason for assessment"
            />
          </UFormField>
          <UFormField
            label="RA ref. no."
            name="ref_no"
          >
            <UInput
              :model-value="assessment.ref_no ?? ''"
              disabled
              class="w-full"
            />
          </UFormField>
        </div>

        <UAlert
          v-if="reasonNote"
          class="mt-4"
          :color="reasonNote.color"
          variant="subtle"
          :icon="reasonNote.icon"
          :title="reasonNote.title"
          :description="reasonNote.description"
          data-testid="reason-window"
        />

        <fieldset
          :disabled="noReason"
          class="mt-4 grid min-w-0 items-start gap-4 sm:grid-cols-2"
          :class="noReason ? 'opacity-60' : ''"
        >
          <legend class="sr-only">
            Building
          </legend>
          <!-- The building's name is on the Building group below: the code sits beside the lookup. -->
          <div class="grid items-start gap-4 sm:col-span-2 sm:grid-cols-2">
            <UFormField
              :label="`${capitalize(ra.location.lower)} name`"
              name="location_id"
              required
            >
              <UInput
                :model-value="buildingLabel"
                disabled
                :aria-label="`${capitalize(ra.location.lower)} name`"
                class="w-full"
              />
            </UFormField>
            <UFormField :label="`${capitalize(ra.location.lower)} code`">
              <UInput
                :model-value="assessment.location.code ?? ''"
                disabled
                class="w-full"
              />
            </UFormField>
          </div>

          <!-- The Building group (name, capacity, ...) of the form below lands here, above the
               previous final ratings. -->
          <fieldset
            :disabled="buildingLocked"
            class="min-w-0 sm:col-span-2"
          >
            <div :id="buildingSlot" />
          </fieldset>

          <RaPreviousFinal
            v-if="previousFinal"
            :final="previousFinal"
          />

          <UFormField
            label="Assessment date"
            name="assessment_date"
            required
            help="Can be earlier this year, not before 1 Jan and not in the future."
            :error="dateProblem"
          >
            <DatePicker
              v-model="assessmentDate"
              :min="dateRange.min"
              :max="dateRange.max"
              :disabled="locked"
            />
          </UFormField>
          <UFormField
            v-if="customDue"
            label="Renewal due date"
            name="due_date"
            required
            :help="`Standard renewal is ${renewalPeriod} after the assessment. A structural change can be sooner.`"
          >
            <DatePicker
              v-model="dueDate"
              :min="assessmentDate"
              :max="assessmentDate?.add({ months: renewalMonths })"
              :disabled="locked"
            />
          </UFormField>
          <p
            v-else-if="standardDue && standardRenewal"
            class="self-end text-sm text-muted"
          >
            Renewal due {{ formatDate(standardDue) }}, {{ renewalPeriod }} after this assessment.
          </p>

          <!-- As SCCA's Assessor | Contributor row. -->
          <div class="space-y-4 sm:col-span-2">
            <RaTeamMember
              v-for="member in MEMBERS"
              :key="member"
              v-model:user-id="state[`${member}_user_id`]"
              v-model:user="users[member]"
              v-model:phone="state[`${member}_phone`]"
              :member="member"
              :label="ra[member].label"
              :short-label="ra[member].short"
              :hint="member === 'lic' ? undefined : ra[member].hint"
              :legacy-name="assessment[`${member}_name`]"
              :name-label="member === 'lic' ? `Assessor (${ra.lic.short})` : ra.licom.short === 'LICOM' ? 'LICOM / alternate' : ra.licom.short"
              :phone-label="`${ra[member].short} mobile number`"
              :fixed="member === 'lic'"
              :disabled="locked"
              :locked-note="member === 'licom' ? licomLock : undefined"
              :exclude="member === 'licom' ? assessorIds : []"
              :error="member === 'licom' ? licomProblem : undefined"
            />
          </div>

          <!-- The building's organization, then its other details: saved with this page's Save. -->
          <fieldset
            v-if="building"
            :disabled="buildingLocked"
            class="min-w-0 sm:col-span-2"
          >
            <RaLocationForm
              ref="buildingForm"
              :location="building"
              kind-locked
              embedded
              hide-name
              :building-target="`#${buildingSlot}`"
              @saved="(saved) => (building = saved)"
            />
          </fieldset>
        </fieldset>
      </UCard>

      <RaHowItWorks :text="formula.how_ra_works_en" />
    </div>
  </UForm>
</template>

<script setup lang="ts">
import { parseDate, type CalendarDate } from '@internationalized/date'
import type { RaAssessmentPeriodInput, RaPeriodDates, RaPeriodPreview } from '~/composables/useRaConfigAdmin'

/**
 * RA configuration > Assessment period: when New building and Annual review RAs can be started,
 * for one module (the tab's module picker). Live, not part of a version. Off by default (an RA
 * can be started at any time). Outside the period nobody can start a New building or an Annual
 * review (the API refuses with 409); a Structural change can always be started, and an RA
 * already started goes on. The open time is one or more periods of a first and a last day
 * (repeating every year, or once) or quarters; RA Branch can follow the head office's. The sentence under the settings is the
 * server's, for what is typed, and nothing is saved until Save.
 */
const props = defineProps<{ kind: RaKind }>()

const toast = useToast()
const { can } = useAuth()
const editable = computed(() => can('ra.config.manage'))
const isBranch = computed(() => props.kind === 'branch')
const moduleName = computed(() => (isBranch.value ? 'RA Branch' : 'RA (head office)'))

const { data, status, error, refresh } = useAsyncData(
  () => `ra-config-assessment-period-${props.kind}`,
  () => raAssessmentPeriodApi.get(props.kind),
  { watch: [() => props.kind] },
)

const MODES = [
  { value: 'dates', label: 'Dates', description: 'One or more periods of dates.' },
  { value: 'quarters', label: 'Quarters', description: 'Whole quarters, every year.' },
]
const QUARTERS = [
  { value: '1', label: 'Q1 (Jan to Mar)' },
  { value: '2', label: 'Q2 (Apr to Jun)' },
  { value: '3', label: 'Q3 (Jul to Sep)' },
  { value: '4', label: 'Q4 (Oct to Dec)' },
]

/** The API takes at most this many periods. */
const MAX_PERIODS = 12

/** A period being typed; `key` keeps its row when another is removed. */
type PeriodRow = RaPeriodDates & { key: number }
let rows = 0
function periodRow(period?: RaPeriodDates): PeriodRow {
  return { key: ++rows, start_date: period?.start_date ?? null, end_date: period?.end_date ?? null }
}

const form = reactive<Omit<RaAssessmentPeriodInput, 'periods'> & { periods: PeriodRow[] }>({
  limit: false,
  mode: 'dates',
  periods: [periodRow()],
  repeat_yearly: true,
  quarters: [1, 2, 3, 4],
  same_as_head_office: true,
})
const preview = ref<RaPeriodPreview | null>(null)
const busy = ref(false)
const errors = ref<Record<string, string>>({})

watch(data, (value) => {
  if (!value) return
  Object.assign(form, {
    limit: value.limit,
    mode: value.mode,
    // One empty period to fill in when none is saved.
    periods: value.periods.length ? value.periods.map(periodRow) : [periodRow()],
    repeat_yearly: value.repeat_yearly,
    quarters: [...value.quarters],
    same_as_head_office: isBranch.value ? value.same_as_head_office ?? true : null,
  })
  preview.value = value.preview
  errors.value = {}
}, { immediate: true })

/** The ticked quarters as the checkbox group has them (text), saved as numbers 1 to 4. */
const quarterModel = computed<string[]>({
  get: () => form.quarters.map(String),
  set: (value) => {
    form.quarters = value.map(Number)
  },
})

/** RA Branch follows the head office: the rest of the form isn't used. */
const sameAsHeadOffice = computed({
  get: () => form.same_as_head_office !== false,
  set: (value: boolean) => {
    form.same_as_head_office = value
  },
})
const following = computed(() => isBranch.value && sameAsHeadOffice.value)

function asDate(value: string | null): CalendarDate | undefined {
  return value ? parseDate(value) : undefined
}
function setStart(period: PeriodRow, value: CalendarDate | undefined) {
  period.start_date = value ? value.toString() : null
  // The last day can't be before the first.
  if (period.start_date && period.end_date && period.end_date < period.start_date) period.end_date = null
}
function setEnd(period: PeriodRow, value: CalendarDate | undefined) {
  period.end_date = value ? value.toString() : null
}

function addPeriod() {
  errors.value = {}
  form.periods.push(periodRow())
}
function removePeriod(index: number) {
  // The messages are by position, so they no longer fit.
  errors.value = {}
  form.periods.splice(index, 1)
}

function payload(): RaAssessmentPeriodInput {
  return {
    limit: form.limit,
    mode: form.mode,
    periods: form.mode === 'dates'
      ? form.periods.map(({ start_date, end_date }) => ({ start_date, end_date }))
      : [],
    repeat_yearly: form.repeat_yearly,
    quarters: [...form.quarters].sort((a, b) => a - b),
    ...(isBranch.value ? { same_as_head_office: form.same_as_head_office !== false } : {}),
  }
}

// The preview of what is typed: asked of the server a moment after the last change, so it
// is never worked out here.
let timer: ReturnType<typeof setTimeout> | undefined
watch(() => JSON.stringify(payload()), (body) => {
  clearTimeout(timer)
  timer = setTimeout(async () => {
    try {
      preview.value = await raAssessmentPeriodApi.preview(props.kind, JSON.parse(body))
    } catch {
      // Not complete yet (a last day before the first): the sentence stays as it was.
    }
  }, 300)
})
onBeforeUnmount(() => clearTimeout(timer))

async function save() {
  errors.value = {}
  busy.value = true
  try {
    const saved = await raAssessmentPeriodApi.save(props.kind, payload())
    data.value = saved
    clearNuxtData((key) => key.startsWith('ra-assessment-period-'))
    toast.add({
      title: 'Assessment period saved',
      description: saved.preview.text,
      color: 'success',
      icon: 'i-lucide-circle-check',
    })
  } catch (failure) {
    const details = (failure as { data?: { details?: Record<string, string> } }).data?.details
    errors.value = details ?? { form: adminErrorText(failure) }
  } finally {
    busy.value = false
  }
}

function span(item: { start: string, end: string }) {
  return `${formatDate(item.start)} to ${formatDate(item.end)}`
}
</script>

<template>
  <div>
    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Could not load the assessment period"
      :description="adminErrorText(error)"
    >
      <template #actions>
        <UButton
          color="neutral"
          variant="outline"
          label="Try again"
          @click="refresh()"
        />
      </template>
    </UAlert>

    <SkeletonCard
      v-else-if="status === 'pending' && !data"
      fields
      :lines="6"
    />

    <form
      v-else
      class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]"
      novalidate
      @submit.prevent="save"
    >
      <fieldset
        :disabled="!editable"
        class="min-w-0 space-y-6"
      >
        <UAlert
          v-if="errors.form"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="errors.form"
        />
        <UCard>
          <template #header>
            <h2 class="font-semibold text-highlighted">
              When {{ moduleName }} RAs can be started
            </h2>
          </template>
          <div class="space-y-5">
            <p class="text-sm text-muted">
              Outside the period nobody can start a New building or an Annual review RA: they wait for the next open period. A Structural change can always be started, and an RA that is already started (a draft, returned or in sign-off) goes on after the period closes.
            </p>

            <UFormField
              v-if="isBranch"
              name="same_as_head_office"
              help="RA Branch then has the same period as RA (head office). Switch it off to set its own."
            >
              <USwitch
                v-model="sameAsHeadOffice"
                label="Use the same as RA (head office)"
              />
            </UFormField>

            <UFormField
              v-if="!following"
              name="limit"
              help="Off: New building and Annual review RAs can be started at any time."
            >
              <USwitch
                v-model="form.limit"
                label="Limit when RAs can be started"
              />
            </UFormField>

            <template v-if="!following && form.limit">
              <UFormField
                label="How is the period set?"
                name="mode"
                :error="errors.mode"
              >
                <URadioGroup
                  v-model="form.mode"
                  :items="MODES"
                  orientation="horizontal"
                  variant="card"
                  aria-label="How is the period set?"
                />
              </UFormField>

              <template v-if="form.mode === 'dates'">
                <div class="space-y-3">
                  <UAlert
                    v-if="errors.periods"
                    color="error"
                    variant="subtle"
                    icon="i-lucide-circle-alert"
                    :title="errors.periods"
                  />
                  <fieldset
                    v-for="(period, index) in form.periods"
                    :key="period.key"
                    class="rounded-md border border-default p-3"
                  >
                    <legend class="px-1 text-sm font-medium text-highlighted">
                      Period {{ index + 1 }}
                    </legend>
                    <div class="grid items-start gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
                      <UFormField
                        label="First day"
                        :name="`periods.${index}.start_date`"
                        required
                        :error="errors[`periods.${index}.start_date`]"
                      >
                        <DatePicker
                          :model-value="asDate(period.start_date)"
                          placeholder="Pick the first day"
                          @update:model-value="setStart(period, $event)"
                        />
                      </UFormField>
                      <UFormField
                        label="Last day"
                        :name="`periods.${index}.end_date`"
                        required
                        help="Included. On or after the first day."
                        :error="errors[`periods.${index}.end_date`]"
                      >
                        <DatePicker
                          :model-value="asDate(period.end_date)"
                          :min="asDate(period.start_date)"
                          placeholder="Pick the last day"
                          @update:model-value="setEnd(period, $event)"
                        />
                      </UFormField>
                      <UButton
                        v-if="editable && form.periods.length > 1"
                        color="neutral"
                        variant="ghost"
                        icon="i-lucide-trash-2"
                        class="justify-self-end sm:mt-6"
                        :aria-label="`Remove period ${index + 1}`"
                        @click="removePeriod(index)"
                      />
                    </div>
                  </fieldset>
                  <div
                    v-if="editable"
                    class="flex flex-wrap items-center gap-3"
                  >
                    <UButton
                      color="neutral"
                      variant="outline"
                      icon="i-lucide-plus"
                      label="Add period"
                      :disabled="form.periods.length >= MAX_PERIODS"
                      @click="addPeriod"
                    />
                    <p class="text-xs text-muted">
                      Up to {{ MAX_PERIODS }} periods. Periods that touch or overlap are one.
                    </p>
                  </div>
                </div>
                <UFormField
                  name="repeat_yearly"
                  :help="form.repeat_yearly
                    ? 'Only the day and month count: e.g. 1 Oct to 31 Dec each year. A range across the new year, e.g. 1 Dec to 31 Jan, works.'
                    : 'The exact dates count once.'"
                >
                  <USwitch
                    v-model="form.repeat_yearly"
                    label="Repeat every year"
                  />
                </UFormField>
              </template>

              <UFormField
                v-else
                name="quarters"
                label="Quarters"
                required
                help="Open in each ticked quarter, every year. Dates are in WIB."
                :error="errors.quarters"
              >
                <UCheckboxGroup
                  v-model="quarterModel"
                  :items="QUARTERS"
                  legend="Quarters"
                  orientation="horizontal"
                />
              </UFormField>
            </template>

            <p
              v-if="preview"
              class="flex items-start gap-2 rounded-md bg-muted px-3 py-2 text-sm text-highlighted"
              data-testid="assessment-period-preview"
              role="status"
            >
              <UIcon
                :name="preview.limited && !preview.open ? 'i-lucide-calendar-x' : 'i-lucide-calendar-check'"
                class="mt-0.5 size-4 shrink-0 text-muted"
              />
              <span>{{ preview.text }}</span>
            </p>
            <div
              v-if="preview?.limited && preview.upcoming.length"
              class="text-sm"
              data-testid="assessment-period-next"
            >
              <p class="font-medium text-highlighted">
                Next open periods
              </p>
              <ul class="mt-1 list-disc space-y-0.5 ps-5 text-muted">
                <li
                  v-for="item in preview.upcoming"
                  :key="item.start"
                >
                  {{ span(item) }}
                </li>
              </ul>
            </div>
          </div>
        </UCard>

        <div class="flex flex-wrap items-center justify-between gap-3">
          <p
            v-if="data?.updated_at"
            class="text-xs text-muted"
          >
            Last changed {{ formatDateTime(data.updated_at) }}{{ data.updated_by ? ` by ${data.updated_by}` : '' }}
          </p>
          <span v-else />
          <UButton
            v-if="editable"
            type="submit"
            label="Save assessment period"
            :loading="busy"
          />
        </div>
      </fieldset>

      <UCard>
        <div class="space-y-2 text-sm">
          <p class="font-medium text-highlighted">
            Where it applies
          </p>
          <p class="text-muted">
            It is not part of a configuration version: it applies as soon as it is saved. It limits creating an RA, a new building with its RA, importing a workbook, and Monitoring's Generate annual review, in this module.
          </p>
          <p class="text-muted">
            The renewal due date doesn't change: an RA still renews after the period set on its configuration version.
          </p>
        </div>
      </UCard>
    </form>
  </div>
</template>

<script setup lang="ts">
import { CalendarDate, parseDate } from '@internationalized/date'
import type { SccaConfigVersion } from '~/composables/useSccaConfigAdmin'

/**
 * Assessment windows of a version. A reason marked Windows only (Lists > Reason for
 * assessment > Availability) can be started only inside one of its windows, or under a BCM
 * window exception. Drafts started in a window can still be changed and submitted for its
 * grace days after the end; approval is never limited. An Annual review window covers the
 * applications due by its cut-off, and sends emails when it opens and on its reminder days.
 *
 * Period: a quarter (year + Q1-Q4) or custom dates. "Repeat every year" runs the window on the
 * same days each year from its first year on (Q1 every year, say); the cut-off moves along.
 */
const props = defineProps<{ version: SccaConfigVersion }>()
const emit = defineEmits<{ saved: [version: SccaConfigVersion] }>()

const part = useConfigPart(
  computed(() => props.version),
  (value) => value.windows ?? [],
  (code, windows) => sccaConfigApi.setWindows(code, windows.map((window) => ({ ...window, name: window.name.trim() }))),
  (saved) => emit('saved', saved),
  'Assessment windows saved',
)
const { draft, error, busy, dirty, submit, reset } = part

const reasons = computed(() => props.version.lists.assessment_reason ?? [])
const reasonItems = computed(() => reasons.value.map((item) => ({ label: item.label, value: item.code })))
const annual = computed(() => reasons.value.find((item) => item.attrs.renewal)?.code)
const windowed = computed(() => reasons.value.filter((item) => item.attrs.availability === 'windows'))
const reasonLabel = (code: string) => reasons.value.find((item) => item.code === code)?.label ?? code

function date(value: string | null | undefined): CalendarDate | undefined {
  return value ? parseDate(value) : undefined
}

// --- period: a quarter of a year, or custom dates ----------------------------------------------

type Period = 'quarter' | 'custom'
const PERIODS = [
  { label: 'Quarter of a year', value: 'quarter' },
  { label: 'Custom dates', value: 'custom' },
]
const QUARTER_MONTHS = ['', 'Jan – Mar', 'Apr – Jun', 'Jul – Sep', 'Oct – Dec']
const QUARTERS = [1, 2, 3, 4].map((value) => ({ label: `Q${value} (${QUARTER_MONTHS[value]})`, value }))

/** The first and last day (inclusive) of a quarter. */
function quarterDates(year: number, quarter: number) {
  const start = new CalendarDate(year, quarter * 3 - 2, 1)
  return { starts_on: start.toString(), ends_on: start.add({ months: 3 }).subtract({ days: 1 }).toString() }
}

/** The quarter the window covers exactly, if it does. */
function quarterOf(window: SccaConfigWindow) {
  const start = parseDate(window.starts_on)
  if (start.day !== 1 || (start.month - 1) % 3) return null
  const quarter = (start.month + 2) / 3
  return quarterDates(start.year, quarter).ends_on === window.ends_on ? { year: start.year, quarter } : null
}

function quarterAround(value: string) {
  const day = parseDate(value)
  return { year: day.year, quarter: Math.floor((day.month - 1) / 3) + 1 }
}

/** The UI's choice per window (not saved: a window whose dates are exactly a quarter opens as
 *  one). */
const periods = reactive(new WeakMap<SccaConfigWindow, Period>())
function period(window: SccaConfigWindow): Period {
  return periods.get(window) ?? (quarterOf(window) ? 'quarter' : 'custom')
}
function picked(window: SccaConfigWindow) {
  return quarterOf(window) ?? quarterAround(window.starts_on)
}

/** "Annual review 2027 Q1", or for a yearly window "Annual review Q1" (each run's name ends
 *  with its year). */
function quarterName(window: SccaConfigWindow, year: number, quarter: number, yearly = window.repeat_yearly) {
  const names = window.reasons.map(reasonLabel).join(' / ') || 'Assessment window'
  return yearly ? `${names} Q${quarter}` : `${names} ${year} Q${quarter}`
}

/** Whether the name is empty or one this picker wrote (then it follows the quarter). */
function automaticName(window: SccaConfigWindow) {
  const before = quarterOf(window)
  if (!window.name.trim()) return true
  return !!before && [true, false].some((yearly) => window.name === quarterName(window, before.year, before.quarter, yearly))
}

/** Set the window to a quarter. An empty name, or one this picker wrote, follows it. */
function setQuarter(window: SccaConfigWindow, year: number, quarter: number) {
  const automatic = automaticName(window)
  Object.assign(window, quarterDates(year, quarter))
  if (automatic) window.name = quarterName(window, year, quarter)
}

function setRepeat(window: SccaConfigWindow, value: boolean) {
  const automatic = automaticName(window)
  window.repeat_yearly = value
  const quarter = quarterOf(window)
  if (automatic && quarter) window.name = quarterName(window, quarter.year, quarter.quarter)
}

function setPeriod(window: SccaConfigWindow, value: Period) {
  periods.set(window, value)
  if (value === 'quarter' && !quarterOf(window)) {
    const { year, quarter } = quarterAround(window.starts_on)
    setQuarter(window, year, quarter)
  }
}

function yearItems(window: SccaConfigWindow) {
  const now = new Date().getFullYear()
  const years = new Set([now - 1, now, now + 1, now + 2, now + 3, picked(window).year])
  return [...years].sort().map((value) => ({ label: window.repeat_yearly ? `From ${value}` : String(value), value }))
}

function add() {
  // A new window starts as next quarter.
  const now = quarterAround(new Date().toISOString().slice(0, 10))
  const next = now.quarter === 4 ? { year: now.year + 1, quarter: 1 } : { year: now.year, quarter: now.quarter + 1 }
  const window: SccaConfigWindow = {
    key: null,
    name: '',
    reasons: windowed.value.map((item) => item.code).slice(0, 1),
    starts_on: '',
    ends_on: '',
    grace_days: 0,
    reminder_days: [30, 14, 3],
    due_by: null,
    repeat_yearly: false,
  }
  Object.assign(window, quarterDates(next.year, next.quarter))
  window.name = quarterName(window, next.year, next.quarter)
  draft.value.push(window)
}

const REMINDER_ITEMS = [60, 30, 21, 14, 7, 3, 1].map((value) => ({ label: `${value} days`, value }))

function shiftYears(value: string, years: number) {
  return parseDate(value).add({ years }).toString()
}

/** The run that matters today: a one-off window itself; a yearly one's run open today, else
 *  its next run. */
function currentRun(window: SccaConfigWindow) {
  if (!window.repeat_yearly || !window.starts_on || !window.ends_on) return { starts_on: window.starts_on, ends_on: window.ends_on }
  const today = new Date().toISOString().slice(0, 10)
  const offset = Math.max(0, Number(today.slice(0, 4)) - parseDate(window.starts_on).year)
  const runs = [offset - 1, offset, offset + 1, offset + 2]
    .filter((years) => years >= 0)
    .map((years) => ({ starts_on: shiftYears(window.starts_on, years), ends_on: shiftYears(window.ends_on, years) }))
  return runs.find((run) => run.starts_on <= today && today <= run.ends_on)
    ?? runs.find((run) => run.starts_on > today)
    ?? runs.at(-1)!
}

function phase(window: SccaConfigWindow) {
  const today = new Date().toISOString().slice(0, 10)
  const run = currentRun(window)
  if (run.ends_on < today) return { label: 'Past', color: 'neutral' as const }
  if (run.starts_on <= today) return { label: window.repeat_yearly ? `Open now (until ${formatDate(run.ends_on)})` : 'Open now', color: 'success' as const }
  return { label: window.repeat_yearly ? `Next: ${formatDate(run.starts_on)}` : 'Upcoming', color: 'info' as const }
}

function summary(window: SccaConfigWindow) {
  const names = window.reasons.map(reasonLabel).join(', ') || '…'
  const annualWindow = !!annual.value && window.reasons.includes(annual.value)
  if (window.repeat_yearly) {
    const quarter = quarterOf(window)
    const when = quarter
      ? `in Q${quarter.quarter} (${QUARTER_MONTHS[quarter.quarter]})`
      : `from ${dayMonth(window.starts_on)} to ${dayMonth(window.ends_on)}`
    const grace = window.grace_days
      ? ` Drafts can be finished ${window.grace_days} days after each end.`
      : ' Drafts become read-only after each end date.'
    const cutoff = annualWindow
      ? ` Each year, Annual review covers applications due by ${dayMonth(window.due_by || window.ends_on)}.`
      : ''
    return `${names} can be started ${when} every year, from ${parseDate(window.starts_on).year} on.${grace}${cutoff}`
  }
  const grace = window.grace_days
    ? ` Drafts can be finished until ${formatDate(addDays(window.ends_on, window.grace_days))}.`
    : ' Drafts become read-only after the end date.'
  const cutoff = annualWindow
    ? ` Annual review covers applications due by ${formatDate(window.due_by || window.ends_on)}.`
    : ''
  return `${names} can be started from ${formatDate(window.starts_on)} to ${formatDate(window.ends_on)}.${grace}${cutoff}`
}

/** "1 Jan" (no year). */
function dayMonth(value: string) {
  return (formatDate(value) ?? '').replace(/\s\d{4}$/, '')
}

function addDays(value: string, days: number) {
  const day = parseDate(value).add({ days })
  return day.toString()
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <p class="max-w-3xl text-sm text-muted">
        A reason marked <b>Windows only</b> on the Lists tab (Reason for assessment &gt; Availability) can be started only inside its windows, or under a window exception from BCM Admin. Other reasons stay open all year. Windows of the same reason can't overlap. They take effect when this version is published.
      </p>
      <div
        v-if="version.can.edit"
        class="flex gap-2"
      >
        <UButton
          color="neutral"
          variant="outline"
          icon="i-lucide-plus"
          label="Add window"
          @click="add"
        />
        <UButton
          v-if="dirty"
          color="neutral"
          variant="outline"
          label="Undo changes"
          @click="reset"
        />
        <UButton
          icon="i-lucide-save"
          label="Save windows"
          :disabled="!dirty"
          :loading="busy"
          @click="submit"
        />
      </div>
    </div>
    <UAlert
      v-if="!windowed.length"
      color="info"
      variant="subtle"
      icon="i-lucide-info"
      title="Every reason is open all year in this version"
      description="Windows only limit a reason marked Windows only. Set Availability on the Lists tab first."
    />
    <UAlert
      v-if="error"
      role="alert"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Couldn't save the assessment windows"
      :ui="{ description: 'whitespace-pre-line' }"
      :description="error"
    />
    <p
      v-if="!draft.length"
      class="rounded-md border border-dashed border-default p-6 text-center text-sm text-muted"
    >
      No assessment windows. A Windows-only reason can't be started until one is published.
    </p>
    <UCard
      v-for="(window, index) in draft"
      :key="window.key ?? `new-${index}`"
    >
      <fieldset
        :disabled="!version.can.edit"
        class="space-y-4"
      >
        <legend class="sr-only">
          Window {{ index + 1 }}
        </legend>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <UBadge
            :color="phase(window).color"
            variant="subtle"
            :label="phase(window).label"
          />
          <UButton
            v-if="version.can.edit"
            color="error"
            variant="ghost"
            icon="i-lucide-trash-2"
            label="Remove"
            @click="draft.splice(index, 1)"
          />
        </div>
        <div class="grid gap-4 md:grid-cols-2">
          <UFormField
            label="Name"
            required
          >
            <UInput
              v-model="window.name"
              placeholder="Annual review 2027 Q1"
              maxlength="120"
              class="w-full"
            />
          </UFormField>
          <UFormField
            label="Reasons"
            required
          >
            <USelectMenu
              v-model="window.reasons"
              :items="reasonItems"
              value-key="value"
              multiple
              class="w-full"
            />
          </UFormField>
        </div>
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <UFormField
            label="Period"
            :help="period(window) === 'quarter' ? 'Opens on the quarter\'s first day, closes on its last.' : 'Pick any opening and closing date.'"
          >
            <USelect
              :model-value="period(window)"
              :items="PERIODS"
              class="w-full"
              :aria-label="`Period of window ${index + 1}`"
              @update:model-value="setPeriod(window, $event as Period)"
            />
          </UFormField>
          <template v-if="period(window) === 'quarter'">
            <UFormField label="Year">
              <USelect
                :model-value="picked(window).year"
                :items="yearItems(window)"
                class="w-full"
                :aria-label="`Year of window ${index + 1}`"
                @update:model-value="setQuarter(window, Number($event), picked(window).quarter)"
              />
            </UFormField>
            <UFormField label="Quarter">
              <USelect
                :model-value="picked(window).quarter"
                :items="QUARTERS"
                class="w-full"
                :aria-label="`Quarter of window ${index + 1}`"
                @update:model-value="setQuarter(window, picked(window).year, Number($event))"
              />
            </UFormField>
          </template>
          <UFormField
            label="Repeat"
            :help="window.repeat_yearly ? 'Runs on the same days every year (the cut-off moves along).' : 'Runs once, in this year.'"
          >
            <USwitch
              :model-value="window.repeat_yearly"
              label="Repeat every year"
              :aria-label="`Repeat window ${index + 1} every year`"
              @update:model-value="setRepeat(window, $event)"
            />
          </UFormField>
        </div>
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <UFormField
            :label="window.repeat_yearly ? 'First opens on' : 'Opens on'"
            required
          >
            <DatePicker
              :model-value="date(window.starts_on)"
              class="w-full"
              :disabled="!version.can.edit || period(window) === 'quarter'"
              @update:model-value="(value) => (window.starts_on = value ? value.toString() : window.starts_on)"
            />
          </UFormField>
          <UFormField
            :label="window.repeat_yearly ? 'First closes on' : 'Closes on'"
            hint="Inclusive"
            required
          >
            <DatePicker
              :model-value="date(window.ends_on)"
              :min="date(window.starts_on)"
              class="w-full"
              :disabled="!version.can.edit || period(window) === 'quarter'"
              @update:model-value="(value) => (window.ends_on = value ? value.toString() : window.ends_on)"
            />
          </UFormField>
          <UFormField
            label="Grace days"
            help="Drafts can still be changed and submitted after the end."
          >
            <UInputNumber
              v-model="window.grace_days"
              :min="0"
              :max="90"
              class="w-full"
            />
          </UFormField>
          <UFormField
            v-if="annual && window.reasons.includes(annual)"
            label="Due-by cut-off"
            help="Annual review: applications due by this date (overdue too). Default: the end date."
          >
            <DatePicker
              :model-value="date(window.due_by)"
              class="w-full"
              placeholder="The end date"
              :disabled="!version.can.edit"
              @update:model-value="(value) => (window.due_by = value ? value.toString() : null)"
            />
          </UFormField>
        </div>
        <UFormField
          v-if="annual && window.reasons.includes(annual)"
          label="Reminder emails"
          help="Days before the end. Users with applications not started and the editors of drafts started in the window get one."
        >
          <USelectMenu
            v-model="window.reminder_days"
            :items="REMINDER_ITEMS"
            value-key="value"
            multiple
            class="w-full sm:max-w-md"
          />
        </UFormField>
        <p class="text-sm text-muted">
          {{ summary(window) }}
        </p>
      </fieldset>
    </UCard>
  </div>
</template>

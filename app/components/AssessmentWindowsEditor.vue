<script setup lang="ts">
import { CalendarDate, parseDate } from '@internationalized/date'

/**
 * The assessment windows of a configuration version, shared by SCCA configuration and RA
 * configuration: name, reasons, dates (both included), grace days, repeat every year and, for
 * the Annual review, the due-by cut-off and reminder days.
 *
 * Period: a quarter (year + Q1-Q4) or custom dates. "Repeat every year" runs the window on the
 * same days each year from its first year on (Q1 every year, say); the cut-off moves along.
 */
const windows = defineModel<ConfigWindow[]>('windows', { required: true })
const props = defineProps<{
  /** Only a draft the user may change. */
  editable: boolean
  reasons: { code: string, label: string }[]
  /** The reasons marked Windows only: a new window starts with the first. */
  windowed: string[]
  /** The Annual review's reason code. */
  annual: string | null | undefined
  /** What an Annual review window covers: "applications", "buildings", "branches". */
  plural: string
  dirty: boolean
  busy: boolean
  error: string | null
  /** Ask before adding or removing a window (RA configuration). Save and reset are confirmed
   *  by the parent, which owns them. */
  confirmChanges?: boolean
}>()
const emit = defineEmits<{ save: [], reset: [] }>()
const confirm = useConfirm()

async function allowed(title: string, description: string, confirmLabel: string, destructive = false) {
  return !props.confirmChanges || await confirm({ title, description, confirmLabel, destructive })
}

const reasonItems = computed(() => props.reasons.map((item) => ({ label: item.label, value: item.code })))
const reasonLabel = (code: string) => props.reasons.find((item) => item.code === code)?.label ?? code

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
function quarterOf(window: ConfigWindow) {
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
const periods = reactive(new WeakMap<ConfigWindow, Period>())
function period(window: ConfigWindow): Period {
  return periods.get(window) ?? (quarterOf(window) ? 'quarter' : 'custom')
}
function picked(window: ConfigWindow) {
  return quarterOf(window) ?? quarterAround(window.starts_on)
}

/** "Annual review 2027 Q1", or for a yearly window "Annual review Q1" (each run's name ends
 *  with its year). */
function quarterName(window: ConfigWindow, year: number, quarter: number, yearly = window.repeat_yearly) {
  const names = window.reasons.map(reasonLabel).join(' / ') || 'Assessment window'
  return yearly ? `${names} Q${quarter}` : `${names} ${year} Q${quarter}`
}

/** Whether the name is empty or one this picker wrote (then it follows the quarter). */
function automaticName(window: ConfigWindow) {
  const before = quarterOf(window)
  if (!window.name.trim()) return true
  return !!before && [true, false].some((yearly) => window.name === quarterName(window, before.year, before.quarter, yearly))
}

/** Set the window to a quarter. An empty name, or one this picker wrote, follows it. */
function setQuarter(window: ConfigWindow, year: number, quarter: number) {
  const automatic = automaticName(window)
  Object.assign(window, quarterDates(year, quarter))
  if (automatic) window.name = quarterName(window, year, quarter)
}

function setRepeat(window: ConfigWindow, value: boolean) {
  const automatic = automaticName(window)
  window.repeat_yearly = value
  const quarter = quarterOf(window)
  if (automatic && quarter) window.name = quarterName(window, quarter.year, quarter.quarter)
}

function setPeriod(window: ConfigWindow, value: Period) {
  periods.set(window, value)
  if (value === 'quarter' && !quarterOf(window)) {
    const { year, quarter } = quarterAround(window.starts_on)
    setQuarter(window, year, quarter)
  }
}

function todayIso() {
  return new Date().toISOString().slice(0, 10)
}

function yearItems(window: ConfigWindow) {
  const now = new Date().getFullYear()
  const years = new Set([now - 1, now, now + 1, now + 2, now + 3, picked(window).year])
  return [...years].sort().map((value) => ({ label: window.repeat_yearly ? `From ${value}` : String(value), value }))
}

async function add() {
  if (!await allowed('Add an assessment window?', 'A window for next quarter is added to the draft. Adjust it, then save the windows.', 'Add window')) return
  // A new window starts as next quarter.
  const now = quarterAround(todayIso())
  const next = now.quarter === 4 ? { year: now.year + 1, quarter: 1 } : { year: now.year, quarter: now.quarter + 1 }
  const window: ConfigWindow = {
    key: null,
    name: '',
    reasons: props.windowed.slice(0, 1),
    starts_on: '',
    ends_on: '',
    grace_days: 0,
    reminder_days: [30, 14, 3],
    due_by: null,
    repeat_yearly: false,
  }
  Object.assign(window, quarterDates(next.year, next.quarter))
  window.name = quarterName(window, next.year, next.quarter)
  windows.value.push(window)
}

const REMINDER_ITEMS = [60, 30, 21, 14, 7, 3, 1].map((value) => ({ label: `${value} days`, value }))

/** The days offered, with any the window already has (one converted or sent by the API). */
function reminderItems(window: ConfigWindow) {
  const extra = window.reminder_days.filter((day) => !REMINDER_ITEMS.some((item) => item.value === day))
  return [...REMINDER_ITEMS, ...extra.map((value) => ({ label: `${value} days`, value }))].sort((a, b) => b.value - a.value)
}

function shiftYears(value: string, years: number) {
  return parseDate(value).add({ years }).toString()
}

/** The run that matters today: a one-off window itself; a yearly one's run open today, else
 *  its next run. */
function currentRun(window: ConfigWindow) {
  if (!window.repeat_yearly || !window.starts_on || !window.ends_on) return { starts_on: window.starts_on, ends_on: window.ends_on }
  const today = todayIso()
  const offset = Math.max(0, Number(today.slice(0, 4)) - parseDate(window.starts_on).year)
  const runs = [offset - 1, offset, offset + 1, offset + 2]
    .filter((years) => years >= 0)
    .map((years) => ({ starts_on: shiftYears(window.starts_on, years), ends_on: shiftYears(window.ends_on, years) }))
  return runs.find((run) => run.starts_on <= today && today <= run.ends_on)
    ?? runs.find((run) => run.starts_on > today)
    ?? runs.at(-1)!
}

function phase(window: ConfigWindow) {
  const today = todayIso()
  const run = currentRun(window)
  if (run.ends_on < today) return { label: 'Past', color: 'neutral' as const }
  if (run.starts_on <= today) return { label: window.repeat_yearly ? `Open now (until ${formatDate(run.ends_on)})` : 'Open now', color: 'success' as const }
  return { label: window.repeat_yearly ? `Next: ${formatDate(run.starts_on)}` : 'Upcoming', color: 'info' as const }
}

function summary(window: ConfigWindow) {
  const names = window.reasons.map(reasonLabel).join(', ') || '…'
  const annualWindow = !!props.annual && window.reasons.includes(props.annual)
  if (window.repeat_yearly) {
    const quarter = quarterOf(window)
    const when = quarter
      ? `in Q${quarter.quarter} (${QUARTER_MONTHS[quarter.quarter]})`
      : `from ${dayMonth(window.starts_on)} to ${dayMonth(window.ends_on)}`
    const grace = window.grace_days
      ? ` Drafts can be finished ${window.grace_days} days after each end.`
      : ' Drafts become read-only after each end date.'
    const cutoff = annualWindow
      ? ` Each year, Annual review covers ${props.plural} due by ${dayMonth(window.due_by || window.ends_on)}.`
      : ''
    return `${names} can be started ${when} every year, from ${parseDate(window.starts_on).year} on.${grace}${cutoff}`
  }
  const grace = window.grace_days
    ? ` Drafts can be finished until ${formatDate(addDays(window.ends_on, window.grace_days))}.`
    : ' Drafts become read-only after the end date.'
  const cutoff = annualWindow
    ? ` Annual review covers ${props.plural} due by ${formatDate(window.due_by || window.ends_on)}.`
    : ''
  return `${names} can be started from ${formatDate(window.starts_on)} to ${formatDate(window.ends_on)}.${grace}${cutoff}`
}

/** "1 Jan" (no year). */
function dayMonth(value: string) {
  return (formatDate(value) ?? '').replace(/\s\d{4}$/, '')
}

async function remove(index: number) {
  const name = windows.value[index]?.name || 'this window'
  if (await allowed(`Remove ${name}?`, 'It is left out of the draft when you save the windows.', 'Remove window', true)) windows.value.splice(index, 1)
}

function addDays(value: string, days: number) {
  return parseDate(value).add({ days }).toString()
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <p class="max-w-3xl text-sm text-muted">
        <slot name="intro" />
      </p>
      <div
        v-if="editable"
        class="flex flex-wrap gap-2"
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
          @click="emit('reset')"
        />
        <UButton
          icon="i-lucide-save"
          label="Save windows"
          :disabled="!dirty"
          :loading="busy"
          @click="emit('save')"
        />
      </div>
    </div>
    <slot name="notices" />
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
      v-if="!windows.length"
      class="rounded-md border border-dashed border-default p-6 text-center text-sm text-muted"
    >
      No assessment windows. A Windows-only reason can't be started until one is published.
    </p>
    <UCard
      v-for="(window, index) in windows"
      :key="window.key ?? `new-${index}`"
    >
      <fieldset
        :disabled="!editable"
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
            v-if="editable"
            color="error"
            variant="ghost"
            icon="i-lucide-trash-2"
            label="Remove"
            @click="remove(index)"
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
              :disabled="!editable"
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
              :disabled="!editable"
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
                :disabled="!editable"
                class="w-full"
                :aria-label="`Year of window ${index + 1}`"
                @update:model-value="setQuarter(window, Number($event), picked(window).quarter)"
              />
            </UFormField>
            <UFormField label="Quarter">
              <USelect
                :model-value="picked(window).quarter"
                :items="QUARTERS"
                :disabled="!editable"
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
              :disabled="!editable"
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
              :disabled="!editable || period(window) === 'quarter'"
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
              :disabled="!editable || period(window) === 'quarter'"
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
              :disabled="!editable"
              class="w-full"
            />
          </UFormField>
          <UFormField
            v-if="annual && window.reasons.includes(annual)"
            label="Due-by cut-off"
            :help="`Annual review: ${plural} due by this date (overdue too). Default: the end date.`"
          >
            <DatePicker
              :model-value="date(window.due_by)"
              class="w-full"
              placeholder="The end date"
              :disabled="!editable"
              @update:model-value="(value) => (window.due_by = value ? value.toString() : null)"
            />
          </UFormField>
        </div>
        <UFormField
          v-if="annual && window.reasons.includes(annual)"
          label="Reminder emails"
          :help="`Days before the end. Users with ${plural} not started and the editors of drafts started in the window get one.`"
        >
          <USelectMenu
            v-model="window.reminder_days"
            :items="reminderItems(window)"
            value-key="value"
            multiple
            :disabled="!editable"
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

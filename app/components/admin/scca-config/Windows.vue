<script setup lang="ts">
import { parseDate, type CalendarDate } from '@internationalized/date'
import type { SccaConfigVersion } from '~/composables/useSccaConfigAdmin'

/**
 * Assessment windows of a version. A reason marked Windows only (Lists > Reason for
 * assessment > Availability) can be started only inside one of its windows, or under a BCM
 * window exception. Drafts started in a window can still be changed and submitted for its
 * grace days after the end; approval is never limited. An Annual review window covers the
 * applications due by its cut-off, and sends emails when it opens and on its reminder days.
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

function add() {
  const today = new Date().toISOString().slice(0, 10)
  draft.value.push({
    key: null,
    name: '',
    reasons: windowed.value.map((item) => item.code).slice(0, 1),
    starts_on: today,
    ends_on: today,
    grace_days: 0,
    reminder_days: [30, 14, 3],
    due_by: null,
  })
}

const REMINDER_ITEMS = [60, 30, 21, 14, 7, 3, 1].map((value) => ({ label: `${value} days`, value }))

function phase(window: SccaConfigWindow) {
  const today = new Date().toISOString().slice(0, 10)
  if (window.ends_on < today) return { label: 'Past', color: 'neutral' as const }
  if (window.starts_on <= today) return { label: 'Open now', color: 'success' as const }
  return { label: 'Upcoming', color: 'info' as const }
}

function summary(window: SccaConfigWindow) {
  const names = window.reasons.map(reasonLabel).join(', ') || '…'
  const grace = window.grace_days ? ` Drafts can be finished until ${formatDate(addDays(window.ends_on, window.grace_days))}.` : ' Drafts become read-only after the end date.'
  const cutoff = annual.value && window.reasons.includes(annual.value)
    ? ` Annual review covers applications due by ${formatDate(window.due_by || window.ends_on)}.`
    : ''
  return `${names} can be started from ${formatDate(window.starts_on)} to ${formatDate(window.ends_on)}.${grace}${cutoff}`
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
            label="Opens on"
            required
          >
            <DatePicker
              :model-value="date(window.starts_on)"
              class="w-full"
              :disabled="!version.can.edit"
              @update:model-value="(value) => (window.starts_on = value ? value.toString() : window.starts_on)"
            />
          </UFormField>
          <UFormField
            label="Closes on"
            hint="Inclusive"
            required
          >
            <DatePicker
              :model-value="date(window.ends_on)"
              :min="date(window.starts_on)"
              class="w-full"
              :disabled="!version.can.edit"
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

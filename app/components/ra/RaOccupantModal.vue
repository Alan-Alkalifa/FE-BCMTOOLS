<script setup lang="ts">
import { z } from 'zod'
import type { RaDivision, RaOccupant } from '~/composables/useRa'

/**
 * A division working in the building (LCP Section C) and its continuity strategy (Section F).
 * The division is picked from the division list of the module's active RA configuration, so
 * its MTD and critical rating follow it (read-only here). A division that isn't listed is added
 * by BCM in a draft version (RA configuration > Divisions).
 */
const props = defineProps<{
  occupant?: RaOccupant
  directorates: string[]
  /** The building's module (the dialog opens outside the page, so it is told). */
  kind?: RaKind
}>()
const emit = defineEmits<{ close: [occupant: RaOccupant | false] }>()
const ra = useRaModule()
const moduleKind = computed(() => props.kind ?? ra.value.kind)
const place = computed(() => (moduleKind.value === 'branch' ? 'branch' : 'building'))

const { data: divisionData, status: divisionStatus } = useRaDivisions(moduleKind)
const divisions = computed<RaDivision[]>(() => divisionData.value?.items ?? [])

const source = props.occupant
/** A unit typed before the division list existed: kept as typed until a division is picked. */
const legacyName = source && !source.division_id ? source.unit_name : null

const count = z.number().int('Enter a whole number.').min(0, 'Cannot be negative.').nullable()
type Choice = 'yes' | 'no' | 'unknown'
const choice = z.enum(['yes', 'no', 'unknown'])

const schema = z.object({
  division_id: z.number().nullable(),
  floor: z.string().optional(),
  directorate: z.string().optional(),
  company: z.string().optional(),
  employee_count: count,
  disabled_count: count,
  pregnant_count: count,
  pregnant_due_dates: z.string().optional(),
  shift_work: choice,
  shift_times: z.string().optional(),
  has_bcp: choice,
  alternate_site: choice,
  remarks: z.string().optional(),
}).superRefine((value, context) => {
  if (value.division_id === null && !legacyName) {
    context.addIssue({ code: 'custom', path: ['division_id'], message: 'Pick the division.' })
  }
  for (const field of ['disabled_count', 'pregnant_count'] as const) {
    const number = value[field]
    if (number !== null && value.employee_count !== null && number > value.employee_count) {
      context.addIssue({ code: 'custom', path: [field], message: 'Cannot be more than the number of employees.' })
    }
  }
})
type State = z.infer<typeof schema>

function toChoice(value: boolean | null | undefined): Choice {
  return value === true ? 'yes' : value === false ? 'no' : 'unknown'
}

function fromChoice(value: Choice) {
  return value === 'yes' ? true : value === 'no' ? false : null
}

const state = reactive<State>({
  division_id: source?.division_id ?? null,
  floor: source?.floor ?? '',
  directorate: source?.directorate ?? '',
  company: source?.company ?? 'PT. CIMB Niaga',
  employee_count: source?.employee_count ?? null,
  disabled_count: source?.disabled_count ?? null,
  pregnant_count: source?.pregnant_count ?? null,
  pregnant_due_dates: source?.pregnant_due_dates ?? '',
  shift_work: toChoice(source?.shift_work),
  shift_times: source?.shift_times ?? '',
  has_bcp: toChoice(source?.has_bcp),
  alternate_site: toChoice(source?.alternate_site),
  remarks: source?.remarks ?? '',
})

const choices = [
  { label: 'Yes', value: 'yes' },
  { label: 'No', value: 'no' },
  { label: 'Not recorded', value: 'unknown' },
]

const directorateItems = computed(() => [...new Set(props.directorates.filter(Boolean))].sort())
const divisionItems = computed(() => divisions.value.map((item) => ({ label: item.name, value: item.id })))
const picked = computed(() => divisions.value.find((item) => item.id === state.division_id) ?? null)

const divisionModel = computed<number | undefined>({
  get: () => state.division_id ?? undefined,
  set: (value) => {
    state.division_id = value ?? null
  },
})

const mtdShown = computed(() => picked.value?.mtd ?? source?.mtd ?? null)
const ratingShown = computed(() => picked.value?.critical_rating ?? source?.critical_rating ?? null)

function onSubmit() {
  const divisionId = state.division_id
  const unitName = picked.value?.name ?? legacyName ?? ''
  const mtd = picked.value?.mtd ?? source?.mtd ?? null
  const occupant = blankToNull({
    division_id: divisionId,
    floor: state.floor,
    directorate: state.directorate,
    unit_name: unitName,
    company: state.company,
    employee_count: state.employee_count,
    disabled_count: state.disabled_count,
    pregnant_count: state.pregnant_count,
    pregnant_due_dates: state.pregnant_due_dates,
    shift_work: fromChoice(state.shift_work),
    shift_times: state.shift_work === 'yes' ? state.shift_times : null,
    mtd,
    has_bcp: fromChoice(state.has_bcp),
    alternate_site: fromChoice(state.alternate_site),
    remarks: state.remarks,
  }) as RaOccupant
  emit('close', occupant)
}
</script>

<template>
  <UModal
    :title="occupant ? 'Edit division' : 'Add division'"
    :description="`A division working in this ${place}, and how it continues work if the ${place} can't be used.`"
    :ui="{ content: 'sm:max-w-2xl' }"
    @update:open="(open) => !open && emit('close', false)"
  >
    <template #body>
      <UForm
        id="ra-occupant-form"
        :schema="schema"
        :state="state"
        class="space-y-6"
        @submit="onSubmit"
      >
        <section class="space-y-4">
          <h3 class="font-semibold">
            Division
          </h3>
          <div class="grid gap-4 sm:grid-cols-[8rem_minmax(0,1fr)]">
            <UFormField
              label="Floor"
              name="floor"
            >
              <UInput
                v-model="state.floor"
                placeholder="e.g. 5 or TBA"
                class="w-full"
              />
            </UFormField>
            <UFormField
              label="Division name"
              name="division_id"
              required
              :help="legacyName && !state.division_id
                ? `Typed as “${legacyName}” before: pick it from the division list.`
                : 'Pick it from the division list. BCM adds divisions in RA configuration.'"
            >
              <USelectMenu
                v-model="divisionModel"
                value-key="value"
                :items="divisionItems"
                :loading="divisionStatus === 'pending'"
                placeholder="Search a division"
                aria-label="Division name"
                class="w-full"
              />
            </UFormField>
          </div>
          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField
              label="Directorate"
              name="directorate"
            >
              <UInputMenu
                v-model="state.directorate"
                :items="directorateItems"
                class="w-full"
              />
            </UFormField>
            <UFormField
              label="Company"
              name="company"
            >
              <UInput
                v-model="state.company"
                class="w-full"
              />
            </UFormField>
          </div>
        </section>

        <section class="space-y-4">
          <h3 class="font-semibold">
            People
          </h3>
          <div class="grid gap-4 sm:grid-cols-3">
            <UFormField
              label="Employees"
              name="employee_count"
            >
              <UInputNumber
                v-model="state.employee_count"
                :min="0"
                class="w-full"
              />
            </UFormField>
            <UFormField
              label="Employees with a disability"
              name="disabled_count"
            >
              <UInputNumber
                v-model="state.disabled_count"
                :min="0"
                class="w-full"
              />
            </UFormField>
            <UFormField
              label="Pregnant employees"
              name="pregnant_count"
            >
              <UInputNumber
                v-model="state.pregnant_count"
                :min="0"
                class="w-full"
              />
            </UFormField>
          </div>
          <UFormField
            v-if="state.pregnant_count"
            label="Due dates"
            name="pregnant_due_dates"
          >
            <UInput
              v-model="state.pregnant_due_dates"
              class="w-full"
            />
          </UFormField>
          <div class="grid gap-4 sm:grid-cols-[12rem_minmax(0,1fr)]">
            <UFormField
              label="Works in shifts"
              name="shift_work"
            >
              <USelect
                v-model="state.shift_work"
                :items="choices"
                aria-label="Works in shifts"
                class="w-full"
              />
            </UFormField>
            <UFormField
              v-if="state.shift_work === 'yes'"
              label="Shift times"
              name="shift_times"
            >
              <UInput
                v-model="state.shift_times"
                placeholder="e.g. 07.00–15.00, 15.00–23.00"
                class="w-full"
              />
            </UFormField>
          </div>
        </section>

        <section class="space-y-4">
          <h3 class="font-semibold">
            Continuity strategy
          </h3>
          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField
              label="Critical rating"
              help="Follows the division (RA configuration)."
            >
              <UInput
                :model-value="ratingShown ?? '—'"
                disabled
                aria-label="Critical rating"
                class="w-full"
              />
            </UFormField>
            <UFormField
              label="MTD"
              help="Follows the division (RA configuration)."
            >
              <UInput
                :model-value="mtdShown ?? '—'"
                disabled
                aria-label="MTD"
                class="w-full"
              />
            </UFormField>
          </div>
          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField
              label="Has a BCP"
              name="has_bcp"
            >
              <USelect
                v-model="state.has_bcp"
                :items="choices"
                aria-label="Has a BCP"
                class="w-full"
              />
            </UFormField>
            <UFormField
              label="Alternate work location"
              name="alternate_site"
            >
              <USelect
                v-model="state.alternate_site"
                :items="choices"
                aria-label="Alternate work location"
                class="w-full"
              />
            </UFormField>
          </div>
          <UFormField
            label="Remarks"
            name="remarks"
          >
            <UTextarea
              v-model="state.remarks"
              :rows="2"
              autoresize
              class="w-full"
            />
          </UFormField>
        </section>
      </UForm>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          color="neutral"
          variant="outline"
          label="Cancel"
          @click="emit('close', false)"
        />
        <UButton
          type="submit"
          form="ra-occupant-form"
          :label="occupant ? 'Save division' : 'Add division'"
          loading-auto
        />
      </div>
    </template>
  </UModal>
</template>

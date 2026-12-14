<script setup lang="ts">
import type { BcpPersonRow, BcpPlan } from '~/composables/useBcp'

/** Template Lampiran 3-4 (staff at the alternate and, when needed, the main location) and Lampiran 14
 * (minimum staff and skills of each business critical function; the minimum starts from the
 * BIA's staff required). */
const props = defineProps<{ plan: BcpPlan }>()
const emit = defineEmits<{ saved: [plan: BcpPlan] }>()

interface Row { function_id: number, min_staff: number | null, skills: string, staff_note: string }
const strip = (row: BcpPersonRow): BcpPersonRow => ({ ...bcpPersonDraft(row), crisis_role: null })
function from(plan: BcpPlan): { alt: BcpPersonRow[], main: BcpPersonRow[], functions: Row[] } {
  return {
    alt: plan.people.filter((p) => p.team === 'staff_alt').map(strip),
    main: plan.people.filter((p) => p.team === 'staff_main').map(strip),
    functions: plan.functions.filter((fn) => fn.critical).map((fn) => ({
      function_id: fn.id,
      min_staff: fn.min_staff,
      skills: fn.skills,
      staff_note: fn.staff_note,
    })),
  }
}
const { draft, error, submit } = useBcpSection(() => props.plan, 'staff', from, { title: 'Staff saved', emit: (plan) => emit('saved', plan) })
// Submit needs one person at the alternate location: said under the empty table (utils/bcp-missing.ts).
const altIssue = computed(() => (bcpMissingItems(props.plan, 'staff').some((item) => item.field === 'staff.staff_alt') ? 'Add at least one staff member at the alternate location.' : undefined))
const { whileEmpty } = useBcpMissing(() => props.plan, 'staff')
const functionIssue = (row: Row, column: 'min_staff' | 'skills') => whileEmpty(`staff.${row.function_id}`, row[column], 'Required.')
const fn = (id: number) => props.plan.functions.find((row) => row.id === id)
const number = (value: string | number) => (value === '' || value === null ? null : Number(value))
const body = (value: ReturnType<typeof from>) => ({
  ...value,
  alt: value.alt.map(({ crisis_role: _role, ...row }) => row),
  main: value.main.map(({ crisis_role: _role, ...row }) => row),
})
</script>

<template>
  <form
    id="bcp-form-staff"
    class="space-y-6"
    novalidate
    @submit.prevent="submit(body)"
  >
    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Couldn't save the staff"
      :description="error"
    />
    <UCard>
      <template #header>
        <h2 class="font-semibold text-highlighted">
          Staff at the alternate location *
        </h2>
        <BcpTemplateRef part="Appendix 3" />
        <p class="mt-1 text-sm text-muted">
          Who works at the alternate location when the main one can't be used.
        </p>
      </template>
      <BcpPeopleTable
        v-model="draft.alt"
        label="Staff at the alternate location"
        :disabled="!plan.permissions.can_edit"
        field="staff.staff_alt"
        :empty-issue="altIssue"
      />
    </UCard>
    <UCard>
      <template #header>
        <h2 class="font-semibold text-highlighted">
          Staff at the main location
        </h2>
        <BcpTemplateRef part="Appendix 4" />
        <p class="mt-1 text-sm text-muted">
          Optional: who stays at the main location, if needed.
        </p>
      </template>
      <BcpPeopleTable
        v-model="draft.main"
        label="Staff at the main location"
        :disabled="!plan.permissions.can_edit"
      />
    </UCard>
    <UCard :ui="{ body: 'p-0 sm:p-0' }">
      <template #header>
        <h2 class="font-semibold text-highlighted">
          Minimum staff and skills
        </h2>
        <BcpTemplateRef part="Appendix 14" />
        <p class="mt-1 text-sm text-muted">
          Per business critical function. One person may run more than one function.
        </p>
      </template>
      <fieldset
        :disabled="!plan.permissions.can_edit"
        class="overflow-x-auto"
      >
        <table class="w-full min-w-[56rem] text-sm">
          <caption class="sr-only">
            Minimum staff and skills per business critical function
          </caption>
          <thead class="bg-muted text-left text-xs uppercase text-muted">
            <tr>
              <th class="px-4 py-2">
                Business critical function
              </th>
              <th class="w-32 px-3 py-2">
                Minimum *
              </th>
              <th class="px-3 py-2">
                Skills needed *
              </th>
              <th class="px-3 py-2">
                Note
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-default">
            <tr
              v-for="row in draft.functions"
              :key="row.function_id"
            >
              <td class="px-4 py-2 align-top">
                {{ fn(row.function_id)?.name }}
                <p class="text-xs text-muted">
                  BIA staff required: {{ fn(row.function_id)?.staff_required ?? '—' }}
                </p>
              </td>
              <td class="px-3 py-2 align-top">
                <UFormField
                  :id="bcpFieldId(`staff.${row.function_id}.min_staff`)"
                  :error="functionIssue(row, 'min_staff')"
                >
                  <UInput
                    :model-value="String(row.min_staff ?? '')"
                    type="number"
                    min="0"
                    class="w-24"
                    placeholder="e.g. 3"
                    :aria-label="`Minimum staff of ${fn(row.function_id)?.name}`"
                    @update:model-value="(value) => (row.min_staff = number(value))"
                  />
                </UFormField>
              </td>
              <td class="px-3 py-2 align-top">
                <UFormField
                  :id="bcpFieldId(`staff.${row.function_id}.skills`)"
                  :error="functionIssue(row, 'skills')"
                >
                  <UTextarea
                    v-model="row.skills"
                    class="w-full"
                    :rows="2"
                    autoresize
                    placeholder="e.g. Knows SIBS/ETP, BDS and SKN"
                    :aria-label="`Skills needed for ${fn(row.function_id)?.name}`"
                  />
                </UFormField>
              </td>
              <td class="px-3 py-2 align-top">
                <UTextarea
                  v-model="row.staff_note"
                  class="w-full"
                  :rows="2"
                  autoresize
                  placeholder="e.g. Two of them from Trade Finance"
                  :aria-label="`Note on the staff of ${fn(row.function_id)?.name}`"
                />
              </td>
            </tr>
          </tbody>
        </table>
      </fieldset>
    </UCard>
  </form>
</template>

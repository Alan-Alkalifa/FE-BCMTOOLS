<script setup lang="ts">
import type { BcpPlan } from '~/composables/useBcp'

/** Bab 5.1 Prioritas pemulihan: the priority, recovery order and unit of each business critical
 * function (prefilled shortest MTD first); the other functions are shown for reference. */
const props = defineProps<{ plan: BcpPlan }>()
const emit = defineEmits<{ saved: [plan: BcpPlan] }>()

interface Row { function_id: number, recovery_priority: number | null, recovery_order: number | null, recovery_unit: string }
const critical = computed(() => props.plan.functions.filter((fn) => fn.critical))
const others = computed(() => props.plan.functions.filter((fn) => !fn.critical && fn.in_bia))
function from(plan: BcpPlan): { rows: Row[] } {
  return {
    rows: plan.functions.filter((fn) => fn.critical).map((fn) => ({
      function_id: fn.id,
      recovery_priority: fn.recovery_priority,
      recovery_order: fn.recovery_order,
      recovery_unit: fn.recovery_unit,
    })),
  }
}
const { draft, error, submit } = useBcpSection(() => props.plan, 'recovery', from, { title: 'Recovery priority saved', emit: (plan) => emit('saved', plan) })
const name = (id: number) => props.plan.functions.find((fn) => fn.id === id)?.name ?? '—'
const mtd = (id: number) => props.plan.functions.find((fn) => fn.id === id)?.expected_mtd ?? '—'
const number = (value: string | number) => (value === '' || value === null ? null : Number(value))
// Submit needs the priority, order and unit of every critical function (useBcpMissing): each empty
// one of a flagged function is marked until it is filled in.
const { whileEmpty } = useBcpMissing(() => props.plan, 'recovery')
const issue = (row: Row, column: keyof Row) => whileEmpty(`recovery.${row.function_id}`, row[column], 'Required.')
const category = (value: string | null) => (value && value in biaCategory ? value : 'na') as keyof typeof biaCategory
</script>

<template>
  <form
    id="bcp-form-recovery"
    class="space-y-6"
    novalidate
    @submit.prevent="submit()"
  >
    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Couldn't save the recovery priority"
      :description="error"
    />
    <UCard :ui="{ body: 'p-0 sm:p-0' }">
      <template #header>
        <h2 class="font-semibold text-highlighted">
          Recovery priority
        </h2>
        <BcpTemplateRef part="Chapter 5.1" />
        <p class="mt-1 text-sm text-muted">
          The business critical functions in the order they are recovered at the alternate location. Prefilled shortest MTD first.
        </p>
      </template>
      <fieldset
        :disabled="!plan.permissions.can_edit"
        class="overflow-x-auto"
      >
        <table class="w-full min-w-[48rem] text-sm">
          <caption class="sr-only">
            Recovery priority of the business critical functions
          </caption>
          <thead class="bg-muted text-left text-xs uppercase text-muted">
            <tr>
              <th class="w-28 px-4 py-2">
                Priority *
              </th>
              <th class="w-28 px-3 py-2">
                Order *
              </th>
              <th class="px-3 py-2">
                Business critical function
              </th>
              <th class="w-28 px-3 py-2">
                MTD
              </th>
              <th class="w-72 px-3 py-2">
                Unit *
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-default">
            <tr
              v-for="row in draft.rows"
              :key="row.function_id"
            >
              <td class="px-4 py-2 align-top">
                <UFormField
                  :id="bcpFieldId(`recovery.${row.function_id}.recovery_priority`)"
                  :error="issue(row, 'recovery_priority')"
                >
                  <UInput
                    :model-value="String(row.recovery_priority ?? '')"
                    type="number"
                    min="1"
                    class="w-20"
                    placeholder="1"
                    :aria-label="`Priority of ${name(row.function_id)}`"
                    @update:model-value="(value) => (row.recovery_priority = number(value))"
                  />
                </UFormField>
              </td>
              <td class="px-3 py-2 align-top">
                <UFormField
                  :id="bcpFieldId(`recovery.${row.function_id}.recovery_order`)"
                  :error="issue(row, 'recovery_order')"
                >
                  <UInput
                    :model-value="String(row.recovery_order ?? '')"
                    type="number"
                    min="1"
                    class="w-20"
                    placeholder="1"
                    :aria-label="`Order of ${name(row.function_id)}`"
                    @update:model-value="(value) => (row.recovery_order = number(value))"
                  />
                </UFormField>
              </td>
              <td class="px-3 py-2 align-top">
                {{ name(row.function_id) }}
              </td>
              <td class="px-3 py-2 align-top">
                {{ mtd(row.function_id) }}
              </td>
              <td class="px-3 py-2 align-top">
                <UFormField
                  :id="bcpFieldId(`recovery.${row.function_id}.recovery_unit`)"
                  :error="issue(row, 'recovery_unit')"
                >
                  <UInput
                    v-model="row.recovery_unit"
                    class="w-full"
                    maxlength="255"
                    placeholder="e.g. Trade Operations"
                    :aria-label="`Unit recovering ${name(row.function_id)}`"
                  />
                </UFormField>
              </td>
            </tr>
          </tbody>
        </table>
      </fieldset>
      <p
        v-if="!critical.length"
        class="py-6 text-center text-sm text-muted"
      >
        No business critical function.
      </p>
    </UCard>
    <UCard
      v-if="others.length"
      :ui="{ body: 'p-0 sm:p-0' }"
    >
      <template #header>
        <h2 class="font-semibold text-highlighted">
          Other functions
        </h2>
        <p class="mt-1 text-sm text-muted">
          Recovered after the critical functions (Chapter 4.2–4.3).
        </p>
      </template>
      <ul class="divide-y divide-default text-sm">
        <li
          v-for="fn in others"
          :key="fn.id"
          class="flex items-center justify-between gap-3 px-4 py-2"
        >
          <span>{{ fn.name }} <span class="text-muted">· {{ fn.expected_mtd || '—' }}</span></span>
          <StatusBadge
            :scale="biaCategory"
            :value="category(fn.category)"
            size="sm"
          />
        </li>
      </ul>
    </UCard>
  </form>
</template>

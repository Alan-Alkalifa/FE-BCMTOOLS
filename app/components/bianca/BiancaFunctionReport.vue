<script setup lang="ts">
import type { BiancaDependency, BiancaFunction } from '~/composables/useBianca'
import type { BiancaPart } from '~/utils/biancaParts'

/**
 * One business function of the BIA report, read only: the workbook's parts 1 to 4, or only the
 * ones picked to print.
 */
const props = defineProps<{
  fn: BiancaFunction
  /** Its number in the BIA (1-based). */
  number: number
  periods: string[]
  /** The parts shown; all of them when not given. */
  parts?: BiancaPart[]
}>()

const shows = (part: BiancaPart) => !props.parts || props.parts.includes(part)
const shown = (value: unknown) => (value == null || value === '' ? '—' : String(value))
const sideOf = (row: BiancaDependency, side: 'up' | 'down') => ({
  name: row[`${side}_name`],
  capacity: row[`${side}_capacity`],
  mtd: row[`${side}_mtd`],
  sla: row[`${side}_sla`],
  outsourced: row[`${side}_outsourced`],
  material: row[`${side}_material`],
  justification: row[`${side}_justification`],
})
const sides = [
  { key: 'up', title: 'Upstream', text: 'Who triggers the activity' },
  { key: 'down', title: 'Downstream', text: 'Who receives or processes the output / instruction' },
] as const
function entries(side: 'up' | 'down') {
  return (props.fn.dependencies ?? []).map((row) => sideOf(row, side)).filter((row) => row.name)
}
function systemName(row: { application_name?: string, is_other?: boolean }) {
  return row.is_other ? `${row.application_name} (Others)` : shown(row.application_name)
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center gap-3">
      <h2 class="text-lg font-semibold">
        {{ number }}. {{ fn.name }}
      </h2>
      <StatusBadge
        v-if="fn.category"
        :scale="BIANCA_CATEGORY"
        :value="fn.category as keyof typeof BIANCA_CATEGORY"
      />
    </div>

    <!-- On paper a card is drawn with a border, not its ring: a ring (a shadow) of a card pushed
         to the next page still shows as a stray line at the foot of the page before. -->
    <!-- Part 1 -->
    <UCard
      v-if="shows('p1')"
      class="break-inside-avoid print:border print:border-default print:ring-0"
      :ui="{ body: 'p-0 sm:p-0' }"
    >
      <template #header>
        <h3 class="text-sm font-semibold">
          Part 1 · Impact assessment
        </h3>
      </template>
      <div class="overflow-x-auto print:overflow-visible">
        <table class="w-full min-w-[48rem] text-sm print:min-w-0 print:text-[10px]">
          <thead class="bg-elevated/50 text-xs text-muted print:text-[10px]">
            <tr>
              <th class="whitespace-nowrap px-4 py-2 text-left font-medium">
                &nbsp;
              </th>
              <th
                v-for="period in periods"
                :key="period"
                class="whitespace-nowrap px-3 py-2 text-right font-medium"
              >
                {{ period }}
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-default">
            <tr>
              <th class="whitespace-nowrap px-4 py-2 text-left font-medium">
                Cumulative financial loss (IDR)
              </th>
              <td
                v-for="(_, i) in periods"
                :key="i"
                class="px-3 py-2 text-right tabular-nums"
              >
                {{ formatIdr(fn.loss?.[i]) }}
              </td>
            </tr>
            <tr>
              <th class="whitespace-nowrap px-4 py-2 text-left font-medium">
                Regulatory impact (A) score (1–3)
              </th>
              <td
                v-for="(_, i) in periods"
                :key="i"
                class="px-3 py-2 text-right tabular-nums"
              >
                {{ shown(fn.regulatory_scores?.[i]) }}
              </td>
            </tr>
            <tr>
              <th class="whitespace-nowrap px-4 py-2 text-left font-medium">
                Customer service impact (B) score (1–3)
              </th>
              <td
                v-for="(_, i) in periods"
                :key="i"
                class="px-3 py-2 text-right tabular-nums"
              >
                {{ shown(fn.customer_scores?.[i]) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <template #footer>
        <p class="text-sm">
          <span class="text-muted">Suggested MTD (hours / days):</span> <span class="font-medium">{{ shown(fn.suggested_mtd) }}</span>
        </p>
      </template>
    </UCard>

    <!-- Part 2a -->
    <UCard
      v-if="shows('p2a')"
      class="break-inside-avoid print:border print:border-default print:ring-0"
      :ui="{ body: 'p-0 sm:p-0' }"
    >
      <template #header>
        <h3 class="text-sm font-semibold">
          Part 2a · IT dependency
        </h3>
        <div class="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm">
          <span><span class="text-muted">Suggested MTD:</span> {{ shown(fn.suggested_mtd) }}</span>
          <span><span class="text-muted">Expected MTD:</span> <span class="font-medium">{{ shown(fn.expected_mtd) }}</span></span>
          <span><span class="text-muted">Category:</span> {{ shown(fn.category) }}</span>
        </div>
      </template>
      <div class="overflow-x-auto print:overflow-visible">
        <table class="w-full min-w-[64rem] text-sm print:min-w-0 print:text-[10px]">
          <thead class="bg-elevated/50 text-left text-xs text-muted print:text-[10px]">
            <tr>
              <th class="whitespace-nowrap px-4 py-2 font-medium">
                IT application system
              </th>
              <th class="whitespace-nowrap px-3 py-2 font-medium">
                RTO (hours / days)
              </th>
              <th class="whitespace-nowrap px-3 py-2 font-medium">
                RPO
              </th>
              <th class="whitespace-nowrap px-3 py-2 font-medium">
                Workaround
              </th>
              <th class="whitespace-nowrap px-3 py-2 font-medium">
                Backlog (hours)
              </th>
              <th class="whitespace-nowrap px-3 py-2 font-medium">
                DAAT (hours)
              </th>
              <th class="whitespace-nowrap px-3 py-2 font-medium">
                System usage
              </th>
              <th class="whitespace-nowrap px-3 py-2 font-medium">
                Workaround critical gaps
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-default">
            <tr
              v-for="(row, i) in fn.it_dependencies"
              :key="i"
              class="align-top"
            >
              <td class="px-4 py-2 font-medium">
                {{ systemName(row) }}
              </td>
              <td class="px-3 py-2">
                {{ shown(row.rto) }}
              </td>
              <td class="px-3 py-2">
                {{ shown(row.rpo) }}
              </td>
              <td class="px-3 py-2">
                {{ shown(row.workaround) }}
              </td>
              <td class="px-3 py-2 tabular-nums">
                {{ shown(row.backlog_hours) }}
              </td>
              <td
                class="px-3 py-2 tabular-nums"
                :class="(row.daat_hours ?? 0) < 0 ? 'font-semibold text-error' : ''"
              >
                {{ shown(row.daat_hours) }}
              </td>
              <td class="px-3 py-2">
                {{ shown(row.system_usage) }}
              </td>
              <td class="px-3 py-2 whitespace-pre-line">
                {{ shown(row.gaps) }}
              </td>
            </tr>
            <tr v-if="!fn.it_dependencies.length">
              <td
                colspan="8"
                class="px-4 py-3 text-muted"
              >
                No IT system.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </UCard>

    <!-- Part 2b -->
    <UCard
      v-if="shows('p2b')"
      class="break-inside-avoid print:border print:border-default print:ring-0"
      :ui="{ body: 'p-0 sm:p-0' }"
    >
      <template #header>
        <h3 class="text-sm font-semibold">
          Part 2b · Non-IT dependency
        </h3>
        <div class="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm">
          <span><span class="text-muted">Planned capacity (%) of the function:</span> <span class="font-medium">{{ shown(fn.planned_capacity) }}</span></span>
          <span><span class="text-muted">Expected MTD:</span> {{ shown(fn.expected_mtd) }}</span>
        </div>
      </template>
      <div
        v-for="side in sides"
        :key="side.key"
        class="border-t border-default first:border-t-0"
      >
        <p class="px-4 pt-3 text-sm font-medium">
          {{ side.title }} <span class="font-normal text-muted">· {{ side.text }}</span>
        </p>
        <div class="overflow-x-auto print:overflow-visible">
          <table class="w-full min-w-[64rem] text-sm print:min-w-0 print:text-[10px]">
            <thead class="text-left text-xs text-muted print:text-[10px]">
              <tr>
                <th class="whitespace-nowrap px-4 py-2 font-medium">
                  Name
                </th>
                <th class="whitespace-nowrap px-3 py-2 font-medium">
                  Planned capacity (%)
                </th>
                <th class="whitespace-nowrap px-3 py-2 font-medium">
                  Expected MTD
                </th>
                <th class="whitespace-nowrap px-3 py-2 font-medium">
                  SLA
                </th>
                <th class="whitespace-nowrap px-3 py-2 font-medium">
                  Outsourcing provider
                </th>
                <th class="whitespace-nowrap px-3 py-2 font-medium">
                  Material services
                </th>
                <th class="whitespace-nowrap px-3 py-2 font-medium">
                  Justification
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-default">
              <tr
                v-for="(row, i) in entries(side.key)"
                :key="i"
                class="align-top"
              >
                <td class="px-4 py-2 font-medium">
                  {{ row.name }}
                </td>
                <td class="px-3 py-2">
                  {{ shown(row.capacity) }}
                </td>
                <td class="px-3 py-2">
                  {{ shown(row.mtd) }}
                </td>
                <td class="px-3 py-2">
                  {{ shown(row.sla) }}
                </td>
                <td class="px-3 py-2">
                  {{ shown(row.outsourced) }}
                </td>
                <td class="px-3 py-2">
                  {{ shown(row.material) }}
                </td>
                <td class="px-3 py-2 whitespace-pre-line">
                  {{ shown(row.justification) }}
                </td>
              </tr>
              <tr v-if="!entries(side.key).length">
                <td
                  colspan="7"
                  class="px-4 py-3 text-muted"
                >
                  None.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </UCard>

    <!-- Part 3 -->
    <UCard
      v-if="shows('p3')"
      class="break-inside-avoid print:border print:border-default print:ring-0"
    >
      <template #header>
        <h3 class="text-sm font-semibold">
          Part 3 · Recovery strategies
        </h3>
      </template>
      <dl class="grid gap-x-8 gap-y-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
        <div
          v-for="item in [
            ['Planned capacity (%) of the function', fn.planned_capacity],
            ['Business function category', fn.category],
            ['Expected MTD', fn.expected_mtd],
            ['Total staff strength (no. of staff)', fn.total_staff],
            ['Staff required for the planned capacity (no. of staff)', fn.staff_required],
            ['Expected recovery level (%)', fn.recovery_level],
            ['Recommended alternate site strategy', fn.alt_site_strategy],
            ['Current BCP seats in place (seats)', fn.seats_current],
            ['BCP seats required after the BIA (seats)', fn.seats_required],
            ['PC (units)', fn.res_pc],
            ['Phone, fixed line (units)', fn.res_phone],
            ['Fax (units)', fn.res_fax],
            ['Copier (units)', fn.res_copier],
          ]"
          :key="String(item[0])"
        >
          <dt class="text-xs text-muted">
            {{ item[0] }}
          </dt>
          <dd>{{ shown(item[1]) }}</dd>
        </div>
      </dl>
      <dl class="mt-4 grid gap-4 border-t border-default pt-4 text-sm sm:grid-cols-2">
        <div
          v-for="item in [
            ['Prioritization recovery strategy', fn.prioritization_strategy],
            ['Outstanding recovery strategy', fn.outstanding_strategy],
            ['Other resources', fn.res_others],
            ['Vital records', fn.vital_record],
            ['Vital records location', fn.vital_record_location],
          ]"
          :key="String(item[0])"
        >
          <dt class="text-xs text-muted">
            {{ item[0] }}
          </dt>
          <dd class="whitespace-pre-line">
            {{ shown(item[1]) }}
          </dd>
        </div>
      </dl>
    </UCard>

    <!-- Part 4 -->
    <UCard
      v-if="shows('p4')"
      class="break-inside-avoid print:border print:border-default print:ring-0"
    >
      <template #header>
        <h3 class="text-sm font-semibold">
          Part 4 · Critical timings
        </h3>
      </template>
      <dl class="grid gap-4 text-sm sm:grid-cols-2">
        <div
          v-for="item in [
            ['Business function category', fn.category],
            ['Frequency', fn.frequency],
            ['Brief description of the critical business function', fn.description],
            ['Critical timings', fn.critical_timings],
            ['Activity performed at the critical timings', fn.critical_activity],
          ]"
          :key="String(item[0])"
        >
          <dt class="text-xs text-muted">
            {{ item[0] }}
          </dt>
          <dd class="whitespace-pre-line">
            {{ shown(item[1]) }}
          </dd>
        </div>
      </dl>
    </UCard>
  </div>
</template>

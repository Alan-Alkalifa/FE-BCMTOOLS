<script setup lang="ts">
import type { RaAssessment, RaFormula, RaRating } from '~/composables/useRa'

/**
 * The Risk Summary tab: the Risk Summary note (the CIM follow-up), the Type of hazard counted by
 * residual risk (High, Medium, Low, NA), each level opening to its hazards with their existing
 * mitigation measures, and the Risk Assessment Matrix: one table comparing each hazard's gross
 * and residual risk (RA Branch rates one residual risk, so it has only that). A search narrows
 * both; its term is in the URL (`?hazard_q=`). Text is left-aligned, numbers right.
 */
/** `report` (the printable report): each level is its count and every hazard's name, with no
 *  Risk Assessment Matrix (the report's Hazards table already shows the ratings and mitigation).
 *  The search is there too (on screen only; a printout says how many hazards it shows). */
const props = defineProps<{ assessment: RaAssessment, formula: RaFormula, report?: boolean }>()
const emit = defineEmits<{ select: [code: string] }>()

const { hazards } = useRaFormulaIndex(() => props.formula)
const singleRisk = computed(() => props.formula.kind === 'branch')

type LevelKey = RaLevel | 'na'
const LEVELS: { key: LevelKey, label: string }[] = [
  { key: 'High', label: 'High' },
  { key: 'Medium', label: 'Medium' },
  { key: 'Low', label: 'Low' },
  { key: 'na', label: 'NA' },
]

function byNumber(a: RaRating, b: RaRating) {
  return (hazards.value.get(a.code)?.no ?? 0) - (hazards.value.get(b.code)?.no ?? 0)
}

const rated = computed(() => props.assessment.ratings.filter((row) => row.result.is_rated).sort(byNumber))
const unrated = computed(() => props.assessment.summary.total - rated.value.length)

// --- search --------------------------------------------------------------------------------------

const route = useRoute()
const router = useRouter()
const saved = route.query.hazard_q
const term = ref(typeof saved === 'string' ? saved : '')
const searching = computed(() => Boolean(term.value.trim()))
/** A search opens the levels with a match; the user's own choices apply again without it. */
const found = ref<Record<string, boolean>>({})

function search(value: string) {
  term.value = value
  found.value = {}
  router.replace({ query: { ...route.query, hazard_q: value || undefined }, hash: route.hash })
}

/** By code, Type of hazard and hazard name. */
const matching = computed(() => {
  const wanted = term.value.trim().toLowerCase()
  if (!wanted) return rated.value
  return rated.value.filter((row) => {
    const hazard = hazards.value.get(row.code)
    return [row.code, hazard?.short_name, hazard?.name].some((text) => text?.toLowerCase().includes(wanted))
  })
})
const groups = computed(() => LEVELS.map((level) => ({
  ...level,
  rows: matching.value.filter((row) => (row.result.residual_level ?? 'na') === level.key),
})))

const open = ref<Record<string, boolean>>(props.report
  ? { High: false, Medium: false, Low: false, na: false }
  : { High: true, Medium: true, Low: false, na: false })
function isOpen(key: string) {
  return searching.value ? found.value[key] ?? true : Boolean(open.value[key])
}
function toggle(key: string) {
  if (searching.value) found.value = { ...found.value, [key]: !isOpen(key) }
  else open.value = { ...open.value, [key]: !open.value[key] }
}

/** True when at least one open level has hazards. Only then are the detail columns shown. */
const anyOpen = computed(() => groups.value.some((level) => isOpen(level.key) && level.rows.length > 0))

function name(code: string) {
  return hazards.value.get(code)?.short_name ?? code
}
function group(code: string) {
  return hazards.value.get(code)?.category.label ?? ''
}
function rating(value: number | null) {
  return value === null ? '—' : value === 0 ? 'N/A' : String(value)
}

/** The Risk Assessment Matrix: every rated hazard, the highest residual level first, then the highest
 *  gross (then the workbook's order). */
const matrix = computed(() => matching.value
  .map((row) => {
    const gross = {
      probability: row.result.gross_probability,
      impact: row.result.gross_impact,
      level: raLevelKey({ level: row.result.gross_level, rated: true }),
    }
    const residual = {
      probability: row.result.residual_probability,
      impact: row.result.residual_impact,
      level: raLevelKey({ level: row.result.residual_level, rated: true }),
    }
    return { code: row.code, gross, residual, change: raRiskChange(gross.level, residual.level) }
  })
  .sort((a, b) => raRiskRank(b.residual.level) - raRiskRank(a.residual.level)
    || (singleRisk.value ? 0 : raRiskRank(b.gross.level) - raRiskRank(a.gross.level))))
/** The columns of each side of the matrix. */
const sides = computed(() => [
  ...(singleRisk.value ? [] : [{ key: 'gross' as const, label: 'Gross risk' }]),
  { key: 'residual' as const, label: 'Residual risk' },
])
const matrixOpen = ref(false)
</script>

<template>
  <div class="space-y-6">
    <UAlert
      v-if="formula.risk_summary_note_en"
      color="info"
      variant="subtle"
      icon="i-lucide-info"
      title="Risk Summary"
      :description="formula.risk_summary_note_en"
      :ui="{ description: 'whitespace-pre-line' }"
      data-testid="cim-note"
    />

    <UCard :ui="{ body: 'p-0 sm:p-0' }">
      <template #header>
        <h2 class="text-lg font-semibold">
          Risk Summary
        </h2>
        <p class="text-sm text-muted">
          The Type of hazard by residual risk. Open a level to see its hazards and their existing mitigation measures.
          <template v-if="unrated">
            {{ formatNumber(unrated, 0) }} {{ unrated === 1 ? 'hazard is' : 'hazards are' }} not rated yet.
          </template>
        </p>
      </template>
      <div
        class="flex flex-wrap items-center gap-3 border-b border-default px-4 py-3 print:border-0 print:py-1"
        :class="report && !searching ? 'print:hidden' : ''"
      >
        <UInput
          :model-value="term"
          icon="i-lucide-search"
          placeholder="Search hazards"
          aria-label="Search hazards"
          class="w-full sm:w-72 print:hidden"
          :ui="{ trailing: 'pe-1' }"
          @update:model-value="(value: string | number) => search(String(value))"
        >
          <template
            v-if="term"
            #trailing
          >
            <UButton
              color="neutral"
              variant="link"
              size="sm"
              icon="i-lucide-x"
              aria-label="Clear search"
              @click="search('')"
            />
          </template>
        </UInput>
        <p
          role="status"
          class="text-sm text-muted"
        >
          <template v-if="searching">
            {{ formatNumber(matching.length, 0) }} of {{ formatNumber(rated.length, 0) }} hazards
          </template>
        </p>
      </div>
      <div class="overflow-x-auto">
        <table class="w-full min-w-[48rem] text-left text-sm">
          <thead class="border-b border-default text-muted">
            <tr>
              <th
                scope="col"
                class="px-4 py-2 font-medium"
              >
                Residual risk
              </th>
              <th
                scope="col"
                class="px-4 py-2 text-right font-medium"
              >
                Type of hazard
              </th>
              <template v-if="anyOpen">
                <th
                  scope="col"
                  class="px-4 py-2 font-medium"
                >
                  Hazard
                </th>
                <th
                  scope="col"
                  class="px-4 py-2 font-medium"
                >
                  Hazard group
                </th>
                <th
                  v-if="!singleRisk"
                  scope="col"
                  class="px-4 py-2 font-medium"
                >
                  Gross risk
                </th>
                <th
                  scope="col"
                  class="px-4 py-2 font-medium"
                >
                  Existing mitigation measures
                </th>
              </template>
              <th
                v-else
                scope="col"
                :colspan="singleRisk ? 3 : 4"
                class="px-4 py-2"
              >
                <span class="sr-only">Hazards</span>
              </th>
            </tr>
          </thead>
          <tbody
            v-for="level in groups"
            :key="level.key"
            class="border-b border-default last:border-b-0"
          >
            <tr class="bg-elevated/50">
              <th
                scope="row"
                class="px-4 py-2 text-left font-medium"
              >
                <StatusBadge
                  :scale="raRiskLevel"
                  :value="level.key"
                  size="sm"
                />
              </th>
              <td class="px-4 py-2 text-right">
                <UButton
                  color="neutral"
                  variant="ghost"
                  size="sm"
                  :trailing-icon="isOpen(level.key) && level.rows.length ? 'i-lucide-eye-off' : 'i-lucide-eye'"
                  :label="formatNumber(level.rows.length, 0) ?? '0'"
                  :aria-expanded="isOpen(level.key) && level.rows.length ? 'true' : 'false'"
                  :aria-label="`${level.label}: ${level.rows.length} ${level.rows.length === 1 ? 'hazard' : 'hazards'}`"
                  :disabled="!level.rows.length"
                  class="tabular-nums"
                  @click="toggle(level.key)"
                />
              </td>
              <td
                :colspan="singleRisk ? 3 : 4"
                class="px-4 py-2 text-muted"
              >
                <template v-if="searching && !level.rows.length">
                  No matching hazards
                </template>
                <template v-else-if="!isOpen(level.key) && level.rows.length">
                  <template v-if="report">
                    {{ level.rows.map((row) => name(row.code)).join(', ') }}
                  </template>
                  <template v-else>
                    {{ level.rows.slice(0, 3).map((row) => name(row.code)).join(', ') }}{{ level.rows.length > 3 ? ', …' : '' }}
                  </template>
                </template>
              </td>
            </tr>
            <template v-if="isOpen(level.key)">
              <tr
                v-for="row in level.rows"
                :key="row.code"
                class="align-top"
              >
                <td class="px-4 py-2" />
                <td class="px-4 py-2 text-right text-muted tabular-nums">
                  {{ hazards.get(row.code)?.no }}
                </td>
                <td class="px-4 py-2">
                  <button
                    type="button"
                    class="text-left font-medium text-primary hover:underline"
                    @click="emit('select', row.code)"
                  >
                    {{ name(row.code) }}
                  </button>
                </td>
                <td class="px-4 py-2">
                  {{ group(row.code) }}
                </td>
                <td
                  v-if="!singleRisk"
                  class="px-4 py-2"
                >
                  <StatusBadge
                    :scale="raRiskLevel"
                    :value="raLevelKey({ level: row.result.gross_level, rated: true })"
                    size="sm"
                  />
                </td>
                <td class="max-w-md px-4 py-2 whitespace-pre-line">
                  {{ row.mitigation || '—' }}
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
    </UCard>

    <section
      v-if="!report"
      aria-labelledby="ra-heat-map-matrix"
      class="space-y-3"
    >
      <h2
        id="ra-heat-map-matrix"
        class="text-lg font-semibold"
      >
        Risk Assessment Matrix
      </h2>
      <UCard :ui="{ body: 'p-0 sm:p-0' }">
        <template #header>
          <div class="flex items-start justify-between gap-3">
            <p class="text-sm text-muted">
              {{ singleRisk
                ? 'Probability against the impact after the existing mitigation measures.'
                : 'Gross risk, before the existing mitigation measures, against residual risk, after them.' }}
            </p>
            <UButton
              color="neutral"
              variant="outline"
              size="sm"
              :icon="matrixOpen ? 'i-lucide-eye-off' : 'i-lucide-eye'"
              :label="matrixOpen ? 'Hide' : 'Show'"
              :aria-expanded="matrixOpen ? 'true' : 'false'"
              :aria-label="`${matrixOpen ? 'Hide' : 'Show'} the risk assessment matrix table`"
              class="shrink-0"
              @click="matrixOpen = !matrixOpen"
            />
          </div>
        </template>
        <div
          v-if="matrixOpen"
          class="overflow-x-auto"
        >
          <table
            class="w-full text-left text-sm"
            aria-label="Risk assessment matrix"
          >
            <thead class="border-b border-default text-muted">
              <tr>
                <th
                  scope="col"
                  rowspan="2"
                  class="px-4 py-2 align-bottom font-medium"
                >
                  Hazard
                </th>
                <th
                  v-for="side in sides"
                  :key="side.key"
                  scope="colgroup"
                  colspan="3"
                  class="border-l border-default px-4 py-2 font-medium text-default"
                >
                  {{ side.label }}
                </th>
                <th
                  v-if="!singleRisk"
                  scope="col"
                  rowspan="2"
                  class="border-l border-default px-4 py-2 align-bottom font-medium"
                >
                  Change
                </th>
              </tr>
              <tr>
                <template
                  v-for="side in sides"
                  :key="side.key"
                >
                  <th
                    scope="col"
                    class="border-l border-default px-4 py-2 text-right font-medium"
                  >
                    Probability
                  </th>
                  <th
                    scope="col"
                    class="px-4 py-2 text-right font-medium"
                  >
                    Impact
                  </th>
                  <th
                    scope="col"
                    class="px-4 py-2 font-medium"
                  >
                    Level
                  </th>
                </template>
              </tr>
            </thead>
            <tbody class="divide-y divide-default">
              <tr
                v-for="row in matrix"
                :key="row.code"
              >
                <th
                  scope="row"
                  class="px-4 py-2 text-left font-normal"
                >
                  <span class="text-muted">{{ row.code }}</span> {{ name(row.code) }}
                </th>
                <template
                  v-for="side in sides"
                  :key="side.key"
                >
                  <td class="border-l border-default px-4 py-2 text-right tabular-nums">
                    {{ rating(row[side.key].probability) }}
                  </td>
                  <td class="px-4 py-2 text-right tabular-nums">
                    {{ rating(row[side.key].impact) }}
                  </td>
                  <td class="px-4 py-2">
                    <StatusBadge
                      v-if="row[side.key].level"
                      :scale="raRiskLevel"
                      :value="row[side.key].level"
                      size="sm"
                    />
                  </td>
                </template>
                <td
                  v-if="!singleRisk"
                  class="border-l border-default px-4 py-2 whitespace-nowrap"
                >
                  <UBadge
                    v-if="row.change"
                    :color="row.change.color"
                    variant="subtle"
                    size="sm"
                    :icon="row.change.icon"
                    :label="row.change.label"
                  />
                  <span
                    v-else
                    class="text-muted"
                  >—</span>
                </td>
              </tr>
              <tr v-if="!matrix.length">
                <td
                  :colspan="singleRisk ? 4 : 8"
                  class="px-4 py-6 text-center text-muted"
                >
                  {{ searching && rated.length ? 'No matching hazards.' : 'No hazards rated yet. Rate them on the Hazards tab.' }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </UCard>
    </section>
  </div>
</template>

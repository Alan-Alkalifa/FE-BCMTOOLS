<script setup lang="ts">
import type { BcpPlan } from '~/composables/useBcp'

/**
 * The order to fill a draft BCP in, above its tabs (BCP › Manage). The tabs follow D78, which is
 * neither the template's order nor the order of work: the Sign-off on Summary BIA needs the Ketua
 * RTF and IMT from Crisis teams, and one tab holds lampiran from far apart in the template
 * (Staff: Lampiran 3, 4, 14). Each step says what to do, where it sits in Template BCP ver.23,
 * what it still misses (the tab badges' count) and opens its tab.
 */
const props = defineProps<{ plan: BcpPlan, current: string }>()
const emit = defineEmits<{ open: [tab: string] }>()

interface Step {
  key: string
  title: string
  what: string
  part: string
  /** The tab to open and its name; none for Submit, which is in the top bar. */
  tab?: string
  tabLabel?: string
  missing: number
  /** Why the step can't be finished yet, when an earlier step holds it. */
  waitsFor?: string
}

const open = ref(true)
const count = (code: string) => props.plan.missing[code]?.length ?? 0
const conditionTab = computed(() => {
  const conditions = props.plan.conditions
  return (conditions.find((item) => count(item.code) > 0) ?? conditions[0])?.code
})

const steps = computed<Step[]>(() => {
  const teams = count('teams')
  const conditions = props.plan.conditions.reduce((sum, item) => sum + count(item.code), 0)
  const all = Object.values(props.plan.missing).reduce((sum, items) => sum + items.length, 0)
  return [
    { key: 'summary', title: 'Summary', what: 'Give the BCP a name and check the business functions copied from the BIA.', part: 'Cover, Chapter 4', tab: 'summary', tabLabel: 'Summary BIA', missing: props.plan.name?.trim() ? 0 : 1 },
    { key: 'teams', title: 'Crisis teams', what: 'Add the IMT and RTF with one lead each (an active user), the director and the CCT Head. Both leads sign the BCP as preparers.', part: 'Chapter 2, Appendix 1, 2, 5', tab: 'teams', tabLabel: 'Crisis teams', missing: teams },
    { key: 'signoff', title: 'Sign-off', what: 'Back on Summary BIA, choose the signer of each step you pick (for example the RCU Head and the Head of the unit).', part: 'Proposal for Approval', tab: 'summary', tabLabel: 'Summary BIA', missing: count('summary'), waitsFor: teams ? 'Finish step 2 first: the preparers come from Crisis teams.' : undefined },
    { key: 'locations', title: 'Locations', what: 'Check the main and alternate locations, then upload the map, floor layout and assembly area.', part: 'Chapter 3, Appendix 8, 9, 10', tab: 'locations', tabLabel: 'Locations', missing: count('locations') },
    { key: 'recovery', title: 'Recovery priority', what: 'Set the priority and order of each business critical function and the unit that recovers it.', part: 'Chapter 5.1', tab: 'recovery', tabLabel: 'Recovery priority', missing: count('recovery') },
    { key: 'conditions', title: 'Workaround conditions', what: 'In each condition tab, check the procedures and fill in what each business critical function needs.', part: 'Chapter 6', tab: conditionTab.value, tabLabel: 'conditions', missing: conditions },
    { key: 'staff', title: 'Staff', what: 'List who works at the alternate location (and the main one, if needed) and the minimum staff per function.', part: 'Appendix 3, 4, 14', tab: 'staff', tabLabel: 'Staff', missing: count('staff') },
    { key: 'contacts', title: 'Contacts', what: 'Complete the internal and external parties and the emergency numbers.', part: 'Appendix 6, 7, 13', tab: 'contacts', tabLabel: 'Contacts', missing: count('contacts') },
    { key: 'readiness', title: 'Readiness', what: 'List what the alternate location needs and the readiness checklist.', part: 'Appendix 11, 12, 15', tab: 'readiness', tabLabel: 'Readiness', missing: count('readiness') },
    { key: 'document', title: 'Document', what: 'Add the document history row and the rationale of the Proposal for Approval.', part: 'Document history, Proposal for Approval', tab: 'document', tabLabel: 'Document', missing: count('document') },
    { key: 'submit', title: 'Submit for approval', what: 'When every step is done, use Submit for approval at the top. The signers then approve in order; a return brings the BCP back here as a draft.', part: 'Proposal for Approval', missing: all ? 1 : 0, waitsFor: all ? 'Finish the steps above first.' : undefined },
  ]
})
const done = computed(() => steps.value.filter((step) => !step.missing).length)
// Summary BIA holds two steps: the open one is the first still to do there.
const currentKey = computed(() => {
  const onTab = steps.value.filter((step) => step.tab === props.current)
  return (onTab.find((step) => step.missing && !step.waitsFor) ?? onTab[0])?.key
})
const isCurrent = (step: Step) => step.key === currentKey.value
</script>

<template>
  <UCard class="mb-6">
    <template #header>
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="min-w-0">
          <h2 class="font-semibold text-highlighted">
            How to complete this BCP
          </h2>
          <p class="mt-1 text-sm text-muted">
            Follow these steps in order. The tabs group the template by topic, so the lampiran numbers in a tab are not in sequence.
          </p>
        </div>
        <UButton
          color="neutral"
          variant="ghost"
          size="sm"
          :icon="open ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
          :label="open ? 'Hide steps' : 'Show steps'"
          :aria-expanded="open"
          aria-controls="bcp-work-guide-steps"
          @click="open = !open"
        />
      </div>
      <div class="mt-3 flex items-center gap-3">
        <UProgress
          :model-value="done"
          :max="steps.length"
          size="sm"
          class="flex-1"
          :aria-label="`${done} of ${steps.length} steps done`"
        />
        <span class="shrink-0 text-sm text-muted">{{ done }} of {{ steps.length }} steps done</span>
      </div>
    </template>
    <ol
      v-show="open"
      id="bcp-work-guide-steps"
      role="list"
      aria-label="Steps to complete this BCP"
      class="divide-y divide-default"
    >
      <li
        v-for="(step, index) in steps"
        :key="step.key"
        class="flex flex-wrap items-start gap-3 py-3 first:pt-0 last:pb-0"
        :aria-current="isCurrent(step) ? 'step' : undefined"
      >
        <span
          class="flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold"
          :class="step.missing ? 'bg-elevated text-highlighted' : 'bg-success/10 text-success'"
          aria-hidden="true"
        >{{ index + 1 }}</span>
        <div class="min-w-0 flex-1 basis-64">
          <p
            class="text-sm font-medium text-highlighted"
            :class="isCurrent(step) ? 'underline underline-offset-4' : ''"
          >
            {{ step.title }}<span
              v-if="isCurrent(step)"
              class="font-normal text-muted"
            > (open now)</span>
          </p>
          <p class="text-sm text-muted">
            {{ step.what }}
          </p>
          <p
            v-if="step.missing && step.waitsFor"
            class="text-sm text-muted"
          >
            {{ step.waitsFor }}
          </p>
          <BcpTemplateRef :part="step.part" />
        </div>
        <div class="flex shrink-0 items-center gap-2">
          <UBadge
            v-if="!step.missing"
            color="success"
            variant="subtle"
            icon="i-lucide-circle-check"
            label="Done"
          />
          <UBadge
            v-else-if="step.waitsFor"
            color="neutral"
            variant="subtle"
            icon="i-lucide-clock"
            label="Waiting"
          />
          <UBadge
            v-else
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :label="`${step.missing} to fill`"
          />
          <UButton
            v-if="step.tab && step.tab !== current"
            color="neutral"
            variant="outline"
            size="sm"
            :label="`Open ${step.tabLabel}`"
            @click="emit('open', step.tab)"
          />
        </div>
      </li>
    </ol>
  </UCard>
</template>

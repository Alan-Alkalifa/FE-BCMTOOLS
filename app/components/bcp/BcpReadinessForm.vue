<script setup lang="ts">
import type { BcpColumn } from '~/components/bcp/BcpRowsTable.vue'
import type { BcpPlan, BcpReadinessRow } from '~/composables/useBcp'

/** Lampiran 11 (needs at the alternate location, by category; applications from the BIA),
 * Lampiran 12 (readiness checklist items; their status is filled in at a test or an incident)
 * and Lampiran 15 (workaround workflow image). */
const props = defineProps<{ plan: BcpPlan }>()
const emit = defineEmits<{ saved: [plan: BcpPlan], images: [plan: BcpPlan] }>()

type Row = Omit<BcpReadinessRow, 'id' | 'kind'>
const strip = ({ id: _id, kind: _kind, ...row }: BcpReadinessRow): Row => row
function from(plan: BcpPlan) {
  return {
    needs: plan.readiness.filter((r) => r.kind === 'need').map(strip),
    checklist: plan.readiness.filter((r) => r.kind === 'checklist').map(strip),
  }
}
const { draft, error, submit } = useBcpSection(() => props.plan, 'readiness', from, { title: 'Readiness saved', emit: (plan) => emit('saved', plan) })
// Submit needs a need, a checklist item and the applications listed in the Applications need
// (useBcpMissing). The server names the first Applications row without a description; every
// such row is marked until it is filled in.
const { text, fields } = useBcpMissing(() => props.plan, 'readiness')
const savedIds = shallowRef(new WeakMap<object, number>())
watch(() => draft.value, (value) => {
  savedIds.value = bcpSavedIds([[value.needs, props.plan.readiness.filter((r) => r.kind === 'need')]])
}, { immediate: true })
const appsFlagged = computed(() => [...fields.value.keys()].some((field) => /^readiness\.\d+\.note$/.test(field)))
function needKey(row: Row, key: string) {
  const id = savedIds.value.get(toRaw(row))
  return id && key === 'note' && row.category === 'applications' ? `readiness.${id}.note` : undefined
}
function needIssue(row: Row, key: string) {
  if (key !== 'note' || row.category !== 'applications' || !appsFlagged.value) return undefined
  return bcpBlank(row.note) ? 'List the applications.' : undefined
}
const blank = (): Row => ({ category: null, item: '', note: '', quantity: '', source: 'manual' })
const NEEDS: BcpColumn[] = [
  { key: 'item', label: 'Item', required: true, width: 'w-56', placeholder: 'e.g. Laptop' },
  { key: 'note', label: 'Description', kind: 'textarea', placeholder: 'e.g. With Murex and SIBS installed' },
  { key: 'quantity', label: 'Quantity', width: 'w-32', placeholder: 'e.g. 5 units' },
]
const CHECKLIST: BcpColumn[] = [{ key: 'item', label: 'Item', required: true, placeholder: 'e.g. Access cards to the alternate site are ready' }]
</script>

<template>
  <form
    id="bcp-form-readiness"
    class="space-y-6"
    novalidate
    @submit.prevent="submit()"
  >
    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Couldn't save the readiness"
      :description="error"
    />
    <UCard>
      <template #header>
        <h2 class="font-semibold text-highlighted">
          Needs at the alternate location
        </h2>
        <BcpTemplateRef part="Appendix 11" />
        <p class="mt-1 text-sm text-muted">
          Categories from BCP configuration; the applications come from the BIA. Adjust them to the unit.
        </p>
      </template>
      <BcpRowsTable
        v-model="draft.needs"
        :columns="NEEDS"
        :blank="blank"
        caption="Needs at the alternate location"
        add-label="Add need"
        :disabled="!plan.permissions.can_edit"
        :row-label="(row) => String(row.item || 'need')"
        field="readiness.needs"
        :empty-issue="text('readiness.needs')"
        :issue="needIssue"
        :field-key="needKey"
      />
    </UCard>
    <UCard>
      <template #header>
        <h2 class="font-semibold text-highlighted">
          Readiness checklist
        </h2>
        <BcpTemplateRef part="Appendix 12" />
        <p class="mt-1 text-sm text-muted">
          The items to check at the main or alternate location; their status is filled in at a test or an incident.
        </p>
      </template>
      <BcpRowsTable
        v-model="draft.checklist"
        :columns="CHECKLIST"
        :blank="blank"
        caption="Readiness checklist"
        add-label="Add checklist item"
        :disabled="!plan.permissions.can_edit"
        :row-label="(row) => String(row.item || 'item')"
        field="readiness.checklist"
        :empty-issue="text('readiness.checklist')"
      />
    </UCard>
    <UCard>
      <template #header>
        <h2 class="font-semibold text-highlighted">
          Workaround workflow
        </h2>
        <BcpTemplateRef part="Appendix 15" />
        <p class="mt-1 text-sm text-muted">
          Optional: a diagram of the workaround procedure.
        </p>
      </template>
      <BcpImageField
        :plan="plan"
        purpose="workaround_flow"
        label="Workaround workflow"
        part="Appendix 15"
        @changed="(value) => emit('images', value)"
      />
    </UCard>
  </form>
</template>

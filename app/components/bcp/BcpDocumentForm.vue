<script setup lang="ts">
import type { BcpColumn } from '~/components/bcp/BcpRowsTable.vue'
import type { BcpChangeRow, BcpHistoryRow, BcpPlan } from '~/composables/useBcp'

/** The cover's Histori dokumen and the Proposal for Approval: Rational and the Summary of Changes
 * (required from BCP version 2). Objective, Reasons and Background come from the configuration. */
const props = defineProps<{ plan: BcpPlan }>()
const emit = defineEmits<{ saved: [plan: BcpPlan] }>()

function from(plan: BcpPlan) {
  return {
    history: plan.history.map(({ id: _id, ...row }) => row as BcpHistoryRow),
    rational: plan.proposal.rational,
    changes: plan.proposal.changes.map((row) => ({ ...row })),
  }
}
const { draft, error, submit } = useBcpSection(() => props.plan, 'document', from, { title: 'Document saved', emit: (plan) => emit('saved', plan) })
const { text, whileEmpty } = useBcpMissing(() => props.plan, 'document')
const today = () => new Date().toISOString().slice(0, 10)
const blankHistory = (): BcpHistoryRow => ({ version_label: `${props.plan.doc_version}.${draft.value.history.length}`, date: today(), changed_sections: '', revised_by: '' })
const blankChange = (): BcpChangeRow => ({ before: '', after: '', rationale: '' })
const HISTORY: BcpColumn[] = [
  { key: 'version_label', label: 'Version', required: true, width: 'w-28', placeholder: 'e.g. 2.0' },
  { key: 'date', label: 'Date', kind: 'date', required: true, width: 'w-44' },
  { key: 'changed_sections', label: 'Sections revised', kind: 'textarea', required: true, placeholder: 'e.g. Appendix 1 and Appendix 6' },
  { key: 'revised_by', label: 'Revised by', kind: 'person', required: true, width: 'w-64' },
]
const CHANGES: BcpColumn[] = [
  { key: 'before', label: 'Before', kind: 'textarea' },
  { key: 'after', label: 'Proposed', kind: 'textarea' },
  { key: 'rationale', label: 'Rationale / regulatory', kind: 'textarea', placeholder: 'e.g. Yearly update after the new BIA' },
]
</script>

<template>
  <form
    id="bcp-form-document"
    class="space-y-6"
    novalidate
    @submit.prevent="submit()"
  >
    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Couldn't save the document"
      :description="error"
    />
    <UCard>
      <template #header>
        <h2 class="font-semibold text-highlighted">
          Document history
        </h2>
        <BcpTemplateRef part="Document history" />
        <p class="mt-1 text-sm text-muted">
          The first row is made with the BCP; a renewal or a sync from the BIA adds one.
        </p>
      </template>
      <BcpRowsTable
        v-model="draft.history"
        :columns="HISTORY"
        :blank="blankHistory"
        caption="Document history"
        add-label="Add history row"
        :disabled="!plan.permissions.can_edit"
        :row-label="(row) => `version ${row.version_label}`"
        field="document.history"
        :empty-issue="text('document.history')"
      />
    </UCard>
    <UCard>
      <template #header>
        <h2 class="font-semibold text-highlighted">
          Proposal for Approval
        </h2>
        <BcpTemplateRef part="Proposal for Approval" />
        <p class="mt-1 text-sm text-muted">
          Objective, reasons and background come from BCP configuration.
        </p>
      </template>
      <UFormField
        :id="bcpFieldId('document.rational')"
        label="Rational"
        required
        :error="whileEmpty('document.rational', draft.rational, 'Enter the rationale.')"
        help="Why this version of the BCP is proposed. Start a line with '- ' for a bullet."
      >
        <UTextarea
          v-model="draft.rational"
          class="w-full"
          :rows="4"
          autoresize
          :disabled="!plan.permissions.can_edit"
          placeholder="e.g. Yearly update of the BCP after the 2026 BIA"
          aria-label="Rational"
        />
      </UFormField>
      <h3 class="mt-6 text-sm font-semibold text-highlighted">
        Summary of changes{{ plan.doc_version >= 2 ? ' *' : '' }}
      </h3>
      <p class="mb-2 text-sm text-muted">
        {{ plan.doc_version >= 2 ? 'Required for an update of the BCP.' : 'Optional for the first version.' }}
      </p>
      <BcpRowsTable
        v-model="draft.changes"
        :columns="CHANGES"
        :blank="blankChange"
        caption="Summary of changes"
        add-label="Add change"
        :disabled="!plan.permissions.can_edit"
        field="document.changes"
        :empty-issue="text('document.changes')"
      />
    </UCard>
  </form>
</template>

<script setup lang="ts">
import type { BcpColumn } from '~/components/bcp/BcpRowsTable.vue'
import type { BcpContactRow, BcpPlan } from '~/composables/useBcp'

/** Lampiran 6 (internal contacts, defaults from the configuration), 7 (external parties, from
 * the BIA's outsourced dependencies) and 13 (emergency numbers, defaults from the configuration). */
const props = defineProps<{ plan: BcpPlan }>()
const emit = defineEmits<{ saved: [plan: BcpPlan] }>()

type Row = Omit<BcpContactRow, 'id' | 'kind'>
const strip = ({ id: _id, kind: _kind, ...row }: BcpContactRow): Row => row
function from(plan: BcpPlan) {
  return {
    internal: plan.contacts.filter((c) => c.kind === 'internal').map(strip),
    external: plan.contacts.filter((c) => c.kind === 'external').map(strip),
    emergency: plan.contacts.filter((c) => c.kind === 'emergency').map(strip),
  }
}
const { draft, error, submit } = useBcpSection(() => props.plan, 'contacts', from, { title: 'Contacts saved', emit: (plan) => emit('saved', plan) })
const blank = (): Row => ({ name: '', organization: '', service: '', phone_mobile: '', phone_office: '', fax: '', email: '', source: 'manual' })
const INTERNAL: BcpColumn[] = [
  { key: 'name', label: 'Name', kind: 'person', required: true, width: 'w-64', fill: { organization: 'organization', phone_mobile: 'phone_mobile', phone_office: 'phone_office', email: 'email' } },
  { key: 'organization', label: 'Division / department' },
  { key: 'service', label: 'Service', placeholder: 'e.g. Incident reporting' },
  { key: 'phone_mobile', label: 'Mobile', width: 'w-40', placeholder: BCP_EXAMPLES.mobile },
  { key: 'phone_office', label: 'Office', width: 'w-40', placeholder: BCP_EXAMPLES.office },
  { key: 'email', label: 'Email', placeholder: 'e.g. name@example.co.id' },
]
const EXTERNAL: BcpColumn[] = [
  { key: 'name', label: 'Company', required: true, placeholder: 'e.g. PT Mitra Data Nusantara' },
  { key: 'service', label: 'Service provided', placeholder: 'e.g. Data centre colocation' },
  { key: 'organization', label: 'Contact person', placeholder: 'e.g. Account manager' },
  { key: 'phone_office', label: 'Office', width: 'w-36', placeholder: BCP_EXAMPLES.office },
  { key: 'phone_mobile', label: 'Mobile', width: 'w-36', placeholder: BCP_EXAMPLES.mobile },
  { key: 'fax', label: 'Fax', width: 'w-32', placeholder: 'e.g. 021-2997-8889' },
]
const EMERGENCY: BcpColumn[] = [
  { key: 'name', label: 'Public service', required: true, placeholder: 'e.g. Police' },
  { key: 'phone_office', label: 'Telephone', width: 'w-48', placeholder: 'e.g. 110' },
  { key: 'fax', label: 'Fax', width: 'w-48' },
]
// Submit needs an internal contact, an emergency number and, when the BIA depends on outsourced
// parties, those parties: said under the empty list (useBcpMissing).
const { text } = useBcpMissing(() => props.plan, 'contacts')
const LISTS = [
  { key: 'internal', title: 'Internal parties', part: 'Appendix 6', help: 'Defaults from BCP configuration: BCM, IT Servicedesk, Incident & Monitoring, IT SOC, Core Support.', columns: INTERNAL, add: 'Add internal contact' },
  { key: 'external', title: 'External parties', part: 'Appendix 7', help: 'Starts from the outsourced parties of the BIA; complete the service and numbers.', columns: EXTERNAL, add: 'Add external party' },
  { key: 'emergency', title: 'Emergency numbers', part: 'Appendix 13', help: 'Defaults from BCP configuration; adjust them to the unit\'s location.', columns: EMERGENCY, add: 'Add emergency number' },
] as const
</script>

<template>
  <form
    id="bcp-form-contacts"
    class="space-y-6"
    novalidate
    @submit.prevent="submit()"
  >
    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Couldn't save the contacts"
      :description="error"
    />
    <UCard
      v-for="list in LISTS"
      :key="list.key"
    >
      <template #header>
        <h2 class="font-semibold text-highlighted">
          {{ list.title }}
        </h2>
        <BcpTemplateRef :part="list.part" />
        <p class="mt-1 text-sm text-muted">
          {{ list.help }}
        </p>
      </template>
      <BcpRowsTable
        v-model="draft[list.key]"
        :columns="list.columns"
        :blank="blank"
        :caption="list.title"
        :add-label="list.add"
        :disabled="!plan.permissions.can_edit"
        :row-label="(row) => String(row.name || 'contact')"
        :field="`contacts.${list.key}`"
        :empty-issue="text(`contacts.${list.key}`)"
      />
    </UCard>
  </form>
</template>

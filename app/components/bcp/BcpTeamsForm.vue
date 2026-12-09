<script setup lang="ts">
import type { BcpEscalationPerson, BcpPersonRow, BcpPlan } from '~/composables/useBcp'

/** Lampiran 1-2 (IMT and RTF, with their crisis roles) and Lampiran 5 (escalation: the unit's
 * director and CCT Head; CMT and CMT Secretary come from the configuration). The Ketua of each
 * team signs the Proposal for Approval (D79). */
const props = defineProps<{ plan: BcpPlan }>()
const emit = defineEmits<{ saved: [plan: BcpPlan] }>()

interface Teams { imt: BcpPersonRow[], rtf: BcpPersonRow[], director: BcpEscalationPerson, cct_head: BcpEscalationPerson }
const strip = ({ id: _id, team: _team, ...row }: BcpPersonRow) => row as BcpPersonRow
function from(plan: BcpPlan): Teams {
  return {
    imt: plan.people.filter((p) => p.team === 'imt').map(strip),
    rtf: plan.people.filter((p) => p.team === 'rtf').map(strip),
    director: { name: '', position: '', ...(plan.escalation.director ?? {}) },
    cct_head: { name: '', phone: '', ...(plan.escalation.cct_head ?? {}) },
  }
}
const { draft, error, submit } = useBcpSection(() => props.plan, 'teams', from, { title: 'Crisis teams saved', emit: (plan) => emit('saved', plan) })
const roles = (team: 'imt' | 'rtf') => props.plan.crisis_roles[team].map((role) => ({ code: role.code, label: role.label }))
function hint(team: 'imt' | 'rtf') {
  return props.plan.crisis_roles[team]
    .filter((role) => role.required)
    .map((role) => `${role.label}${role.min_level ? ` (min. ${role.min_level})` : ''}`)
    .join(', ')
}
const TEAMS = [
  { key: 'imt', title: 'Incident Management Team (IMT)', part: 'Appendix 1' },
  { key: 'rtf', title: 'Recovery Task Force (RTF)', part: 'Appendix 2' },
] as const
</script>

<template>
  <form
    id="bcp-form-teams"
    class="space-y-6"
    novalidate
    @submit.prevent="submit()"
  >
    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Couldn't save the crisis teams"
      :description="error"
    />
    <UCard
      v-for="team in TEAMS"
      :key="team.key"
    >
      <template #header>
        <h2 class="font-semibold text-highlighted">
          {{ team.title }}
        </h2>
        <BcpTemplateRef :part="team.part" />
        <p class="mt-1 text-sm text-muted">
          Required: {{ hint(team.key) || '—' }}. The lead signs the Proposal for Approval, so pick them from Users. The list shows only users with BCP access.
        </p>
      </template>
      <BcpPeopleTable
        v-model="draft[team.key]"
        :label="team.title"
        :roles="roles(team.key)"
        :disabled="!plan.permissions.can_edit"
        permission="bcp.access"
      />
    </UCard>
    <UCard>
      <template #header>
        <h2 class="font-semibold text-highlighted">
          Escalation
        </h2>
        <BcpTemplateRef part="Appendix 5" />
        <p class="mt-1 text-sm text-muted">
          Crisis Management Team and CMT Secretary come from BCP configuration.
        </p>
      </template>
      <fieldset
        :disabled="!plan.permissions.can_edit"
        class="grid gap-4 sm:grid-cols-2"
      >
        <UFormField
          label="Director of the unit"
          required
        >
          <UInput
            v-model="draft.director.name"
            class="w-full"
            maxlength="255"
            aria-label="Director of the unit"
          />
        </UFormField>
        <UFormField label="Director's position">
          <UInput
            v-model="draft.director.position"
            class="w-full"
            maxlength="255"
            aria-label="Director's position"
          />
        </UFormField>
        <UFormField
          label="CCT Head of the unit"
          required
        >
          <UInput
            v-model="draft.cct_head.name"
            class="w-full"
            maxlength="255"
            aria-label="CCT Head of the unit"
          />
        </UFormField>
        <UFormField label="CCT Head's mobile">
          <UInput
            v-model="draft.cct_head.phone"
            class="w-full"
            maxlength="255"
            aria-label="CCT Head's mobile"
          />
        </UFormField>
      </fieldset>
      <dl class="mt-4 grid gap-1 text-sm text-muted">
        <div
          v-for="member in plan.cmt.members"
          :key="member.code"
        >
          <dt class="inline">
            {{ member.title }}:
          </dt>
          <dd class="inline">
            {{ member.name }}
          </dd>
        </div>
        <div v-if="plan.cmt.secretary">
          <dt class="inline">
            CMT Secretary:
          </dt>
          <dd class="inline">
            {{ plan.cmt.secretary.name }} – {{ plan.cmt.secretary.title }}
          </dd>
        </div>
      </dl>
    </UCard>
  </form>
</template>

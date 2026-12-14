<script setup lang="ts">
import type { PickedUser } from '~/components/UserPicker.vue'
import type { BcpEscalationPerson, BcpPersonRow, BcpPlan } from '~/composables/useBcp'
import type { BcpPersonColumn } from '~/components/bcp/BcpPeopleTable.vue'

/** Lampiran 1-2 (IMT and RTF, with their crisis roles) and Lampiran 5 (escalation: the unit's
 * director and CCT Head; CMT and CMT Secretary come from the configuration). The Ketua of each
 * team signs the Proposal for Approval (D79). */
const props = defineProps<{ plan: BcpPlan }>()
const emit = defineEmits<{ saved: [plan: BcpPlan] }>()

interface Teams { imt: BcpPersonRow[], rtf: BcpPersonRow[], director: BcpEscalationPerson, cct_head: BcpEscalationPerson }
function from(plan: BcpPlan): Teams {
  return {
    imt: plan.people.filter((p) => p.team === 'imt').map(bcpPersonDraft),
    rtf: plan.people.filter((p) => p.team === 'rtf').map(bcpPersonDraft),
    director: { name: '', position: '', ...(plan.escalation.director ?? {}) },
    cct_head: { name: '', phone: '', ...(plan.escalation.cct_head ?? {}) },
  }
}
const { draft, error, submit } = useBcpSection(() => props.plan, 'teams', from, { title: 'Crisis teams saved', emit: (plan) => emit('saved', plan) })
// The level of each saved picked person, for the level warnings of the slots (D101).
const savedLevels = computed(() => Object.fromEntries(props.plan.people.flatMap((p) => (p.user_id ? [[p.user_id, p.org_level ?? null]] : []))))

// What Submit still needs, marked on the input it is about (utils/bcp-missing.ts). The backend
// names a saved person by id; the draft has no ids, so each draft row is matched to the saved
// person in the same place when the draft is made. A mark stays until the input is fixed: an
// empty column until it is filled, a Ketua who can't sign until another user is picked.
const issues = computed(() => new Map(bcpMissingItems(props.plan, 'teams').flatMap((item) => (item.field ? [[item.field, item.text] as const] : []))))
const savedIds = shallowRef(new WeakMap<object, number>())
watch(() => draft.value, (value) => {
  const ids = new WeakMap<object, number>()
  for (const team of ['imt', 'rtf'] as const) {
    const saved = props.plan.people.filter((p) => p.team === team)
    value[team].forEach((row, index) => {
      const id = saved[index]?.id
      if (id) ids.set(toRaw(row), id)
    })
  }
  savedIds.value = ids
}, { immediate: true })
function personKey(row: BcpPersonRow, column: BcpPersonColumn) {
  const id = savedIds.value.get(toRaw(row))
  return id ? `person.${id}.${column}` : undefined
}
function personIssue(row: BcpPersonRow, column: BcpPersonColumn) {
  const id = savedIds.value.get(toRaw(row))
  if (!id) return undefined
  if (column === 'position' || column === 'phone_mobile') {
    const flagged = issues.value.has(`person.${id}.position`) || issues.value.has(`person.${id}.phone_mobile`)
    if (!flagged || row[column].trim()) return undefined
    return column === 'position' ? 'Enter the position.' : 'Enter the mobile number.'
  }
  const text = issues.value.get(`person.${id}.${column}`)
  if (!text || row.crisis_role !== 'lead') return undefined
  const saved = props.plan.people.find((p) => p.id === id)
  if (column === 'user' && row.user_id !== (saved?.user_id ?? null)) return undefined
  return bcpInlineText(text)
}
function slotIssue(team: 'imt' | 'rtf', role: string) {
  if (!issues.value.has(`teams.${team}.${role}`)) return undefined
  const found = props.plan.crisis_roles[team].find((r) => r.code === role)
  const label = found ? bcpRoleLabel(found) : role
  return `Pick the ${label}.`
}
function escalationIssue(who: 'director' | 'cct_head') {
  if (!issues.value.has(`escalation.${who}`) || draft.value[who].name?.trim()) return undefined
  return who === 'director' ? 'Enter the director of the unit.' : 'Enter the CCT Head of the unit.'
}
// Escalation (Lampiran 5): the director and CCT Head are picked from Users, which fills their
// position or mobile, or typed for someone not in BCM Tools. They don't sign, so anyone can be
// picked; the user id is kept so the BCP knows who was meant.
function pickEscalation(who: 'director' | 'cct_head', user: PickedUser | null) {
  const person = bcpPersonFromUser(user)
  const row = draft.value[who]
  row.user_id = user?.id ?? null
  row.name = person.name
  if (who === 'director') row.position = person.position
  else row.phone = person.phone_mobile || person.phone_office
}
function typeEscalation(who: 'director' | 'cct_head', text: string) {
  draft.value[who].user_id = null
  draft.value[who].name = text
}
const ESCALATION = [
  { key: 'director', label: 'Director of the unit' },
  { key: 'cct_head', label: 'CCT Head of the unit' },
] as const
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
          Fill in each role first, then add the other members. Fields marked * are needed before Submit.
        </p>
      </template>
      <BcpCrisisTeam
        v-model="draft[team.key]"
        :team="team.key"
        :label="team.title"
        :roles="plan.crisis_roles[team.key]"
        :levels="savedLevels"
        :disabled="!plan.permissions.can_edit"
        :issue="personIssue"
        :field-key="personKey"
        :slot-issue="(role: string) => slotIssue(team.key, role)"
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
          :id="bcpFieldId('escalation.director')"
          :label="ESCALATION[0].label"
          help="Pick from Users, or type a name."
          required
          :error="escalationIssue('director')"
        >
          <UserPicker
            :model-value="draft.director.user_id ?? null"
            :text="draft.director.name ?? ''"
            :disabled="!plan.permissions.can_edit"
            :aria-label="ESCALATION[0].label"
            @pick="(user: PickedUser | null) => pickEscalation('director', user)"
            @type="(text: string) => typeEscalation('director', text)"
          />
        </UFormField>
        <UFormField label="Director's position">
          <UInput
            v-model="draft.director.position"
            class="w-full"
            maxlength="255"
            placeholder="e.g. Operations Director"
            aria-label="Director's position"
          />
        </UFormField>
        <UFormField
          :id="bcpFieldId('escalation.cct_head')"
          :label="ESCALATION[1].label"
          help="Pick from Users, or type a name."
          required
          :error="escalationIssue('cct_head')"
        >
          <UserPicker
            :model-value="draft.cct_head.user_id ?? null"
            :text="draft.cct_head.name ?? ''"
            :disabled="!plan.permissions.can_edit"
            :aria-label="ESCALATION[1].label"
            @pick="(user: PickedUser | null) => pickEscalation('cct_head', user)"
            @type="(text: string) => typeEscalation('cct_head', text)"
          />
        </UFormField>
        <UFormField label="CCT Head's mobile">
          <UInput
            v-model="draft.cct_head.phone"
            class="w-full"
            maxlength="255"
            :placeholder="BCP_EXAMPLES.mobile"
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

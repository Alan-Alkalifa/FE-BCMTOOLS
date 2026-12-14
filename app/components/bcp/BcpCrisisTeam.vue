<script setup lang="ts">
import type { PickedUser } from '~/components/UserPicker.vue'
import type { BcpPersonRow, BcpPlanCrisisRole } from '~/composables/useBcp'
import type { BcpPersonColumn } from '~/components/bcp/BcpPeopleTable.vue'

/**
 * One crisis team (Lampiran 1 IMT, 2 RTF). Each required role has its own slot above the table:
 * one Ketua, who signs the Proposal for Approval (D79) and so is picked from Users with BCP
 * access, and as many Ketua Alternatif as the configuration asks (picked or typed). Everyone else
 * is in the table below, where no one can be made Ketua. The rows stay one list, saved in role
 * order, as before.
 */
const rows = defineModel<BcpPersonRow[]>({ required: true })
const props = withDefaults(defineProps<{
  team: 'imt' | 'rtf'
  label: string
  roles: BcpPlanCrisisRole[]
  disabled?: boolean
  issue?: (row: BcpPersonRow, column: BcpPersonColumn) => string | undefined
  fieldKey?: (row: BcpPersonRow, column: BcpPersonColumn) => string | undefined
  /** What Submit says about a role nobody holds yet, for its empty slot. */
  slotIssue?: (role: string) => string | undefined
  /** The organization level of each saved picked user, by user id. */
  levels?: Record<number, string | null>
}>(), { disabled: false, issue: undefined, fieldKey: undefined, slotIssue: undefined, levels: () => ({}) })

const LEAD = 'lead'
const slotRoles = computed(() => props.roles.filter((role) => role.required))
const slotCount = (role: BcpPlanCrisisRole) => (role.code === LEAD ? 1 : Math.max(role.min_count || 1, 1))
const slots = computed(() => slotRoles.value.flatMap((role) => {
  const holders = rows.value.filter((row) => row.crisis_role === role.code)
  return Array.from({ length: slotCount(role) }, (_, index) => ({ role, index, row: holders[index] ?? null }))
}))
const inSlot = computed(() => new Set(slots.value.flatMap((slot) => (slot.row ? [toRaw(slot.row)] : []))))
const isMember = (row: BcpPersonRow) => !inSlot.value.has(toRaw(row))
const memberRoles = computed(() => props.roles.filter((role) => role.code !== LEAD).map((role) => ({ code: role.code, label: bcpRoleLabel(role) })))
const memberRole = computed(() => props.roles.filter((role) => role.code !== LEAD).at(-1)?.code ?? null)

// A person put in a slot goes before the roles listed after theirs, so the appendix lists the
// Ketua first, as the template does.
function rank(code: string | null) {
  const index = props.roles.findIndex((role) => role.code === code)
  return index < 0 ? props.roles.length : index
}
function insert(row: BcpPersonRow) {
  const at = rows.value.findIndex((other) => rank(other.crisis_role) > rank(row.crisis_role))
  if (at < 0) rows.value.push(row)
  else rows.value.splice(at, 0, row)
}
function remove(row: BcpPersonRow) {
  rows.value.splice(rows.value.indexOf(row), 1)
}
// A role with a minimum level lists the users at or above it, and those whose level HR has not
// recorded yet, who get a warning rather than being hidden (D101).
const picked = reactive(new Map<number, string | null>())
function searchLevels(role: BcpPlanCrisisRole) {
  const meeting = bcpLevelsMeeting(role.min_level)
  return meeting ? [...meeting, BCP_NO_LEVEL] : undefined
}
function levelWarning(role: BcpPlanCrisisRole, row: BcpPersonRow | null) {
  if (!row) return undefined
  const level = row.user_id ? (picked.has(row.user_id) ? picked.get(row.user_id) : props.levels[row.user_id]) : null
  return bcpLevelWarning({ name: row.name, picked: !!row.user_id, level }, role)
}
function fillFrom(row: BcpPersonRow, user: PickedUser) {
  picked.set(user.id, user.org_level ?? null)
  const person = bcpPersonFromUser(user)
  Object.assign(row, { user_id: user.id, name: person.name, position: person.position, phone_mobile: person.phone_mobile, phone_office: person.phone_office })
}
function pick(role: BcpPlanCrisisRole, row: BcpPersonRow | null, user: PickedUser | null) {
  if (!user) {
    if (row) remove(row)
    return
  }
  if (row) fillFrom(row, user)
  else {
    const added: BcpPersonRow = { crisis_role: role.code, user_id: null, name: '', position: '', phone_mobile: '', phone_office: '' }
    fillFrom(added, user)
    insert(added)
  }
}
function type(role: BcpPlanCrisisRole, row: BcpPersonRow | null, text: string) {
  if (!text) {
    if (row) remove(row)
    return
  }
  if (row) Object.assign(row, { user_id: null, name: text })
  else insert({ crisis_role: role.code, user_id: null, name: text, position: '', phone_mobile: '', phone_office: '' })
}
function selected(row: BcpPersonRow | null): PickedUser | null {
  return row?.user_id ? { id: row.user_id, display_name: row.name, email: null, job_title: row.position, department: null } : null
}
const slotName = (role: BcpPlanCrisisRole, index: number) => (slotCount(role) > 1 ? `${bcpRoleLabel(role)} ${index + 1}` : bcpRoleLabel(role))
// Only the first empty slot of a role takes the role's key, so the link has one place to go.
function slotId(slot: { role: BcpPlanCrisisRole, index: number, row: BcpPersonRow | null }) {
  if (slot.row) return undefined
  const first = slots.value.find((other) => other.role.code === slot.role.code && !other.row)
  return first === slot ? bcpFieldId(`teams.${props.team}.${slot.role.code}`) : undefined
}
function cellId(row: BcpPersonRow, column: BcpPersonColumn) {
  const key = props.fieldKey?.(row, column)
  return key ? bcpFieldId(key) : undefined
}
</script>

<template>
  <div class="space-y-5">
    <div class="grid gap-3 lg:grid-cols-2">
      <section
        v-for="slot in slots"
        :id="slotId(slot)"
        :key="`${slot.role.code}-${slot.index}`"
        class="rounded-md border border-default p-3"
        :aria-label="`${slotName(slot.role, slot.index)} of ${label}`"
      >
        <h3 class="text-sm font-semibold text-highlighted">
          {{ slotName(slot.role, slot.index) }} <span aria-hidden="true">*</span>
          <span
            v-if="slot.role.min_level"
            class="ms-1 text-xs font-normal text-muted"
          >min. {{ slot.role.min_level }}</span>
        </h3>
        <p class="mb-2 text-xs text-muted">
          {{ slot.role.code === LEAD ? 'Signs the Proposal for Approval: pick a user with BCP access.' : 'Pick from Users, or type a name for someone not in BCM Tools.' }}
        </p>
        <div class="grid gap-3 sm:grid-cols-2">
          <div
            :id="slot.row ? cellId(slot.row, 'user') : undefined"
            class="sm:col-span-2"
          >
            <UFormField
              label="Name"
              :error="slot.row ? issue?.(slot.row, 'user') : slotIssue?.(slot.role.code)"
              :help="levelWarning(slot.role, slot.row)"
            >
              <!-- The prop links the text to the picker (aria-describedby); the slot styles it. -->
              <template #help="{ help }">
                <span class="flex items-start gap-1 text-warning">
                  <UIcon
                    name="i-lucide-triangle-alert"
                    class="mt-0.5 size-4 shrink-0"
                    aria-hidden="true"
                  />
                  {{ help }}
                </span>
              </template>
              <UserPicker
                v-if="slot.role.code === LEAD"
                :model-value="slot.row?.user_id ?? null"
                :selected="selected(slot.row)"
                :disabled="disabled"
                permission="bcp.access"
                :levels="searchLevels(slot.role)"
                :aria-label="`${slotName(slot.role, slot.index)} of ${label}`"
                @pick="(user) => pick(slot.role, slot.row, user)"
              />
              <UserPicker
                v-else
                :model-value="slot.row?.user_id ?? null"
                :text="slot.row?.name ?? ''"
                :disabled="disabled"
                :levels="searchLevels(slot.role)"
                :aria-label="`${slotName(slot.role, slot.index)} of ${label}`"
                @pick="(user: PickedUser | null) => pick(slot.role, slot.row, user)"
                @type="(text: string) => type(slot.role, slot.row, text)"
              />
            </UFormField>
          </div>
          <template v-if="slot.row">
            <div :id="cellId(slot.row, 'position')">
              <UFormField
                label="Structural position"
                required
                :error="issue?.(slot.row, 'position')"
              >
                <UInput
                  v-model="slot.row.position"
                  class="w-full"
                  maxlength="255"
                  :disabled="disabled"
                  :placeholder="BCP_EXAMPLES.position"
                  :aria-label="`Position of the ${slotName(slot.role, slot.index)} of ${label}`"
                />
              </UFormField>
            </div>
            <div :id="cellId(slot.row, 'phone_mobile')">
              <UFormField
                label="Mobile"
                required
                :error="issue?.(slot.row, 'phone_mobile')"
              >
                <UInput
                  v-model="slot.row.phone_mobile"
                  class="w-full"
                  maxlength="255"
                  :disabled="disabled"
                  :placeholder="BCP_EXAMPLES.mobile"
                  :aria-label="`Mobile of the ${slotName(slot.role, slot.index)} of ${label}`"
                />
              </UFormField>
            </div>
            <UFormField label="Office">
              <UInput
                v-model="slot.row.phone_office"
                class="w-full"
                maxlength="255"
                :disabled="disabled"
                :placeholder="BCP_EXAMPLES.office"
                :aria-label="`Office phone of the ${slotName(slot.role, slot.index)} of ${label}`"
              />
            </UFormField>
          </template>
        </div>
      </section>
    </div>
    <div>
      <h3 class="mb-2 text-sm font-semibold text-highlighted">
        Other members
      </h3>
      <BcpPeopleTable
        v-model="rows"
        :label="label"
        :roles="memberRoles"
        :new-role="memberRole"
        :show="isMember"
        :required="['position', 'phone_mobile']"
        :issue="issue"
        :field-key="fieldKey"
        :disabled="disabled"
      />
    </div>
  </div>
</template>

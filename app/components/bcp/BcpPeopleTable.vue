<script setup lang="ts">
import type { PickedUser } from '~/components/UserPicker.vue'
import type { BcpPersonRow } from '~/composables/useBcp'

/**
 * People of a template tab (Lampiran 1-4): picked from Users (position and mobile come from the
 * profile and stay editable, D28) or typed for someone without an account. With `roles`, each
 * person has a crisis role of the team (BCP configuration › Crisis teams). With `show`, the table
 * lists only some of the rows (Crisis teams keeps its Ketua slots above it).
 */
export type BcpPersonColumn = 'user' | 'position' | 'crisis_role' | 'phone_mobile' | 'phone_office'

const rows = defineModel<BcpPersonRow[]>({ required: true })
const props = withDefaults(defineProps<{
  label: string
  roles?: { code: string, label: string }[]
  /** The role of a new row; the last role (Anggota) when not given, never the Ketua. */
  newRole?: string | null
  disabled?: boolean
  /** Only offer users holding this permission, on every row. */
  permission?: string
  /** Rows to list; the others are kept and saved as they are. */
  show?: (row: BcpPersonRow) => boolean
  /** Columns Submit needs filled, marked with an asterisk. */
  required?: BcpPersonColumn[]
  /** What Submit still needs in a cell, shown under it (see `utils/bcp-missing.ts`). */
  issue?: (row: BcpPersonRow, column: BcpPersonColumn) => string | undefined
  /** The field key of a cell, so the list of missing items can link to it. */
  fieldKey?: (row: BcpPersonRow, column: BcpPersonColumn) => string | undefined
  /** The key and message of the table as a whole ("add at least one ..."). */
  field?: string
  emptyIssue?: string
}>(), {
  roles: undefined, newRole: undefined, disabled: false, permission: undefined, show: undefined,
  required: () => [], issue: undefined, fieldKey: undefined, field: undefined, emptyIssue: undefined,
})

const listed = computed(() => (props.show ? rows.value.filter(props.show) : rows.value))

// Rows typed by hand (no account) use a text input, the others the picker. A row's mode is
// its own (a person without a user id but with a name was typed) until the coordinator switches it.
const mode = reactive(new WeakMap<object, boolean>())
function typed(row: BcpPersonRow) {
  const raw = toRaw(row)
  return mode.has(raw) ? mode.get(raw)! : row.user_id === null && !!row.name
}

function selected(row: BcpPersonRow): PickedUser | null {
  return row.user_id ? { id: row.user_id, display_name: row.name, email: null, job_title: row.position, department: null } : null
}
// Picking (or clearing) a user replaces the details from the previous one with the profile.
function pick(row: BcpPersonRow, user: PickedUser | null) {
  const person = bcpPersonFromUser(user)
  row.user_id = user?.id ?? null
  row.name = person.name
  row.position = person.position
  row.phone_mobile = person.phone_mobile
  row.phone_office = person.phone_office
}
const defaultRole = computed(() => (props.newRole !== undefined ? props.newRole : props.roles?.at(-1)?.code ?? null))
function add(byHand: boolean) {
  const row: BcpPersonRow = { crisis_role: defaultRole.value, user_id: null, name: '', position: '', phone_mobile: '', phone_office: '' }
  rows.value.push(row)
  mode.set(toRaw(rows.value.at(-1)!), byHand)
}
function remove(row: BcpPersonRow) {
  rows.value.splice(rows.value.indexOf(row), 1)
}
function switchMode(row: BcpPersonRow) {
  mode.set(toRaw(row), !typed(row))
  row.user_id = null
}
// A row keeps a role the list no longer offers (a second Ketua): the select still shows it.
function roleItems(row: BcpPersonRow) {
  const items = (props.roles ?? []).map((role) => ({ label: role.label, value: role.code }))
  if (row.crisis_role && !items.some((item) => item.value === row.crisis_role)) {
    items.unshift({ label: row.crisis_role === 'lead' ? 'Ketua' : row.crisis_role, value: row.crisis_role })
  }
  return items
}
const issueOf = (row: BcpPersonRow, column: BcpPersonColumn) => props.issue?.(row, column)
function cellId(row: BcpPersonRow, column: BcpPersonColumn) {
  const key = props.fieldKey?.(row, column)
  return key ? bcpFieldId(key) : undefined
}
// A stable key per row, so a picker keeps its state when a row above it is removed.
const keys = new WeakMap<object, number>()
let lastKey = 0
function keyOf(row: BcpPersonRow) {
  const raw = toRaw(row)
  if (!keys.has(raw)) keys.set(raw, ++lastKey)
  return keys.get(raw)!
}
const isRequired = (column: BcpPersonColumn) => props.required.includes(column)
</script>

<template>
  <div :id="field ? bcpFieldId(field) : undefined">
    <div class="overflow-x-auto">
      <table class="w-full min-w-[56rem] text-sm">
        <caption class="sr-only">
          {{ label }}
        </caption>
        <thead class="bg-muted text-left text-xs uppercase text-muted">
          <tr>
            <th class="w-72 px-3 py-2">
              Name <span
                v-if="isRequired('user')"
                aria-hidden="true"
              >*</span>
            </th>
            <th class="px-3 py-2">
              Structural position <span
                v-if="isRequired('position')"
                aria-hidden="true"
              >*</span>
            </th>
            <th
              v-if="roles"
              class="w-48 px-3 py-2"
            >
              Crisis role
            </th>
            <th class="w-40 px-3 py-2">
              Mobile <span
                v-if="isRequired('phone_mobile')"
                aria-hidden="true"
              >*</span>
            </th>
            <th class="w-40 px-3 py-2">
              Office
            </th>
            <th
              v-if="!disabled"
              class="w-12 px-3 py-2"
            >
              <span class="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody class="divide-y divide-default">
          <tr
            v-for="(row, index) in listed"
            :key="keyOf(row)"
          >
            <td class="space-y-1 px-3 py-2 align-top">
              <div :id="cellId(row, 'user')">
                <UFormField :error="issueOf(row, 'user')">
                  <UInput
                    v-if="typed(row)"
                    v-model="row.name"
                    class="w-full"
                    maxlength="255"
                    :disabled="disabled"
                    :aria-label="`Name of person ${index + 1} in ${label}`"
                  />
                  <UserPicker
                    v-else
                    :model-value="row.user_id"
                    :selected="selected(row)"
                    :disabled="disabled"
                    :permission="permission"
                    :aria-label="`Person ${index + 1} in ${label}`"
                    @pick="(user) => pick(row, user)"
                  />
                </UFormField>
              </div>
              <UButton
                v-if="!disabled"
                color="neutral"
                variant="link"
                size="xs"
                :label="typed(row) ? 'Pick a user instead' : 'Type a name instead'"
                @click="switchMode(row)"
              />
            </td>
            <td class="px-3 py-2 align-top">
              <div :id="cellId(row, 'position')">
                <UFormField :error="issueOf(row, 'position')">
                  <UInput
                    v-model="row.position"
                    class="w-full"
                    maxlength="255"
                    :disabled="disabled"
                    :placeholder="BCP_EXAMPLES.position"
                    :aria-label="`Position of person ${index + 1} in ${label}`"
                  />
                </UFormField>
              </div>
            </td>
            <td
              v-if="roles"
              class="px-3 py-2 align-top"
            >
              <div :id="cellId(row, 'crisis_role')">
                <UFormField :error="issueOf(row, 'crisis_role')">
                  <USelect
                    :model-value="row.crisis_role ?? undefined"
                    :items="roleItems(row)"
                    class="w-full"
                    :disabled="disabled"
                    :aria-label="`Crisis role of person ${index + 1} in ${label}`"
                    @update:model-value="(value) => (row.crisis_role = String(value))"
                  />
                </UFormField>
              </div>
            </td>
            <td class="px-3 py-2 align-top">
              <div :id="cellId(row, 'phone_mobile')">
                <UFormField :error="issueOf(row, 'phone_mobile')">
                  <UInput
                    v-model="row.phone_mobile"
                    class="w-full"
                    maxlength="255"
                    :disabled="disabled"
                    :placeholder="BCP_EXAMPLES.mobile"
                    :aria-label="`Mobile of person ${index + 1} in ${label}`"
                  />
                </UFormField>
              </div>
            </td>
            <td class="px-3 py-2 align-top">
              <UInput
                v-model="row.phone_office"
                class="w-full"
                maxlength="255"
                :disabled="disabled"
                :placeholder="BCP_EXAMPLES.office"
                :aria-label="`Office phone of person ${index + 1} in ${label}`"
              />
            </td>
            <td
              v-if="!disabled"
              class="px-3 py-2 text-right align-top"
            >
              <UButton
                color="neutral"
                variant="ghost"
                icon="i-lucide-trash-2"
                :aria-label="`Remove person ${index + 1} from ${label}`"
                @click="remove(row)"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p
      v-if="!listed.length"
      class="py-4 text-center text-sm text-muted"
    >
      Nobody yet.
    </p>
    <p
      v-if="emptyIssue && !listed.length"
      class="flex items-center justify-center gap-1 pb-2 text-sm text-error"
    >
      <UIcon
        name="i-lucide-circle-alert"
        class="size-4"
        aria-hidden="true"
      />
      {{ emptyIssue }}
    </p>
    <div
      v-if="!disabled && rows.length < 100"
      class="mt-3 flex flex-wrap gap-2"
    >
      <UButton
        color="neutral"
        variant="outline"
        size="sm"
        icon="i-lucide-user-plus"
        label="Add a user"
        @click="add(false)"
      />
      <UButton
        color="neutral"
        variant="ghost"
        size="sm"
        icon="i-lucide-pencil"
        label="Type a name"
        @click="add(true)"
      />
    </div>
  </div>
</template>

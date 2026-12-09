<script setup lang="ts">
import type { PickedUser } from '~/components/UserPicker.vue'
import type { BcpPersonRow } from '~/composables/useBcp'

/**
 * People of a template tab (Lampiran 1-4): picked from Users (position and mobile come from the
 * profile and stay editable, D28) or typed for someone without an account. With `roles`, each
 * person has a crisis role of the team (BCP configuration › Crisis teams).
 */
const rows = defineModel<BcpPersonRow[]>({ required: true })
const props = withDefaults(defineProps<{
  label: string
  roles?: { code: string, label: string }[]
  disabled?: boolean
  /** Only offer users holding this permission (crisis teams: `bcp.access`, as their lead signs). */
  permission?: string
}>(), { roles: undefined, disabled: false, permission: undefined })

// Rows typed by hand (no account); the others use the picker.
const typed = ref<boolean[]>(rows.value.map((row) => row.user_id === null && !!row.name))
watch(() => rows.value.length, (length) => {
  while (typed.value.length > length) typed.value.pop()
})

function selected(row: BcpPersonRow): PickedUser | null {
  return row.user_id ? { id: row.user_id, display_name: row.name, email: null, job_title: row.position, department: null } : null
}
// Picking (or clearing) a user replaces the details from the previous one with the profile.
function pick(row: BcpPersonRow, user: PickedUser | null) {
  row.user_id = user?.id ?? null
  row.name = user ? user.display_name || user.email || '' : ''
  row.position = user?.job_title ?? ''
  row.phone_mobile = (user as (PickedUser & { mobile_phone?: string | null }) | null)?.mobile_phone ?? ''
  row.phone_office = ''
}
// A new member takes the team's last role (Anggota), never the Ketua by default.
const defaultRole = computed(() => props.roles?.at(-1)?.code ?? null)
function add(byHand: boolean) {
  rows.value.push({ crisis_role: defaultRole.value, user_id: null, name: '', position: '', phone_mobile: '', phone_office: '' })
  typed.value.push(byHand)
}
function remove(index: number) {
  rows.value.splice(index, 1)
  typed.value.splice(index, 1)
}
function switchMode(index: number) {
  const row = rows.value[index]!
  typed.value[index] = !typed.value[index]
  row.user_id = null
}
</script>

<template>
  <div>
    <div class="overflow-x-auto">
      <table class="w-full min-w-[56rem] text-sm">
        <caption class="sr-only">
          {{ label }}
        </caption>
        <thead class="bg-muted text-left text-xs uppercase text-muted">
          <tr>
            <th class="w-72 px-3 py-2">
              Name
            </th>
            <th class="px-3 py-2">
              Structural position
            </th>
            <th
              v-if="roles"
              class="w-48 px-3 py-2"
            >
              Crisis role
            </th>
            <th class="w-40 px-3 py-2">
              Mobile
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
            v-for="(row, index) in rows"
            :key="index"
          >
            <td class="space-y-1 px-3 py-2 align-top">
              <UInput
                v-if="typed[index]"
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
              <UButton
                v-if="!disabled"
                color="neutral"
                variant="link"
                size="xs"
                :label="typed[index] ? 'Pick a user instead' : 'Type a name instead'"
                @click="switchMode(index)"
              />
            </td>
            <td class="px-3 py-2 align-top">
              <UInput
                v-model="row.position"
                class="w-full"
                maxlength="255"
                :disabled="disabled"
                :aria-label="`Position of person ${index + 1} in ${label}`"
              />
            </td>
            <td
              v-if="roles"
              class="px-3 py-2 align-top"
            >
              <USelect
                :model-value="row.crisis_role ?? undefined"
                :items="roles.map((role) => ({ label: role.label, value: role.code }))"
                class="w-full"
                :disabled="disabled"
                :aria-label="`Crisis role of person ${index + 1} in ${label}`"
                @update:model-value="(value) => (row.crisis_role = String(value))"
              />
            </td>
            <td class="px-3 py-2 align-top">
              <UInput
                v-model="row.phone_mobile"
                class="w-full"
                maxlength="255"
                :disabled="disabled"
                :aria-label="`Mobile of person ${index + 1} in ${label}`"
              />
            </td>
            <td class="px-3 py-2 align-top">
              <UInput
                v-model="row.phone_office"
                class="w-full"
                maxlength="255"
                :disabled="disabled"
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
                @click="remove(index)"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p
      v-if="!rows.length"
      class="py-4 text-center text-sm text-muted"
    >
      Nobody yet.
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

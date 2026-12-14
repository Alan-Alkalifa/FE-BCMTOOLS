<script setup lang="ts" generic="T extends object">
import type { PickedUser } from '~/components/UserPicker.vue'
import type { BcpPersonDetails } from '~/utils/bcp-people'

/**
 * An editable list of a template tab (contacts, needs, checklist, history, changes): one input per
 * column, Add below the table and a remove icon per row, as SCCA's interdependency table.
 * A `person` column searches Users and still takes a typed name (D28); `fill` copies the picked
 * user's details into the row's other columns.
 */
export interface BcpColumn {
  key: string
  label: string
  kind?: 'text' | 'textarea' | 'date' | 'person'
  width?: string
  required?: boolean
  /** An example value shown while the cell is empty ("e.g. ..."). */
  placeholder?: string
  /** For a `person` column: the row's columns to fill from the picked user. */
  fill?: Partial<Record<keyof BcpPersonDetails, string>>
}

const rows = defineModel<T[]>({ required: true })
const props = withDefaults(defineProps<{
  columns: BcpColumn[]
  blank: () => T
  caption: string
  addLabel: string
  disabled?: boolean
  /** Label of a row for the remove button's aria-label. */
  rowLabel?: (row: T, index: number) => string
  /** What Submit still needs in a cell, shown under it (`utils/bcp-missing.ts`). */
  issue?: (row: T, key: string) => string | undefined
  /** The field key of a cell, so the list of missing items can link to it. */
  fieldKey?: (row: T, key: string) => string | undefined
  /** The key and message of the list as a whole ("add at least one ..."). */
  field?: string
  emptyIssue?: string
}>(), { disabled: false, rowLabel: undefined, issue: undefined, fieldKey: undefined, field: undefined, emptyIssue: undefined })

function value(row: T, key: string): string {
  const raw = (row as Record<string, unknown>)[key]
  return raw === null || raw === undefined ? '' : String(raw)
}
function set(row: T, key: string, next: string | number) {
  (row as Record<string, unknown>)[key] = String(next)
}
function pickPerson(row: T, col: BcpColumn, user: PickedUser | null) {
  const person = bcpPersonFromUser(user)
  set(row, col.key, person.name)
  for (const [from, to] of Object.entries(col.fill ?? {}) as [keyof BcpPersonDetails, string][]) {
    // Keep what the row has when the profile has nothing for that column.
    if (person[from]) set(row, to, person[from])
  }
}
function cellId(row: T, key: string) {
  const field = props.fieldKey?.(row, key)
  return field ? bcpFieldId(field) : undefined
}
function label(row: T, index: number) {
  return props.rowLabel ? props.rowLabel(row, index) : `row ${index + 1}`
}
</script>

<template>
  <div :id="field ? bcpFieldId(field) : undefined">
    <div class="overflow-x-auto">
      <table class="w-full min-w-[48rem] text-sm">
        <caption class="sr-only">
          {{ caption }}
        </caption>
        <thead class="bg-muted text-left text-xs uppercase text-muted">
          <tr>
            <th class="w-10 px-3 py-2">
              No
            </th>
            <th
              v-for="col in columns"
              :key="col.key"
              class="px-3 py-2"
              :class="col.width"
            >
              {{ col.label }}<span
                v-if="col.required"
                class="text-error"
                aria-hidden="true"
              > *</span>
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
            <td class="px-3 py-2 align-top tabular-nums">
              {{ index + 1 }}
            </td>
            <td
              v-for="col in columns"
              :key="col.key"
              class="px-3 py-2 align-top"
            >
              <div :id="cellId(row, col.key)">
                <UFormField :error="issue?.(row, col.key)">
                  <UTextarea
                    v-if="col.kind === 'textarea'"
                    :model-value="value(row, col.key)"
                    class="w-full"
                    :rows="2"
                    autoresize
                    :disabled="disabled"
                    :placeholder="col.placeholder"
                    :aria-label="`${col.label} of ${label(row, index)}`"
                    @update:model-value="(next) => set(row, col.key, next)"
                  />
                  <UserPicker
                    v-else-if="col.kind === 'person'"
                    :model-value="null"
                    :text="value(row, col.key)"
                    :disabled="disabled"
                    placeholder="Search users or type a name"
                    :aria-label="`${col.label} of ${label(row, index)}`"
                    @pick="(user: PickedUser | null) => pickPerson(row, col, user)"
                    @type="(text: string) => set(row, col.key, text)"
                  />
                  <UInput
                    v-else
                    :model-value="value(row, col.key)"
                    :type="col.kind === 'date' ? 'date' : 'text'"
                    class="w-full"
                    maxlength="255"
                    :disabled="disabled"
                    :placeholder="col.kind === 'date' ? undefined : col.placeholder"
                    :aria-label="`${col.label} of ${label(row, index)}`"
                    @update:model-value="(next) => set(row, col.key, next)"
                  />
                </UFormField>
              </div>
            </td>
            <td
              v-if="!disabled"
              class="px-3 py-2 text-right align-top"
            >
              <UButton
                color="neutral"
                variant="ghost"
                icon="i-lucide-trash-2"
                :aria-label="`Remove ${label(row, index)}`"
                @click="rows.splice(index, 1)"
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
      None yet.
    </p>
    <p
      v-if="emptyIssue && !rows.length"
      class="flex items-center justify-center gap-1 pb-2 text-sm text-error"
    >
      <UIcon
        name="i-lucide-circle-alert"
        class="size-4"
        aria-hidden="true"
      />
      {{ emptyIssue }}
    </p>
    <UButton
      v-if="!disabled && rows.length < 100"
      class="mt-3"
      color="neutral"
      variant="outline"
      size="sm"
      icon="i-lucide-plus"
      :label="addLabel"
      @click="rows.push(blank())"
    />
  </div>
</template>

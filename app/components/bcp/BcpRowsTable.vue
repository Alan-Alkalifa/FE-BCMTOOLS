<script setup lang="ts" generic="T extends object">
/**
 * An editable list of a template tab (contacts, needs, checklist, history, changes): one input per
 * column, Add below the table and a remove icon per row, as SCCA's interdependency table.
 */
export interface BcpColumn { key: string, label: string, kind?: 'text' | 'textarea' | 'date', width?: string, required?: boolean }

const rows = defineModel<T[]>({ required: true })
const props = withDefaults(defineProps<{
  columns: BcpColumn[]
  blank: () => T
  caption: string
  addLabel: string
  disabled?: boolean
  /** Label of a row for the remove button's aria-label. */
  rowLabel?: (row: T, index: number) => string
}>(), { disabled: false, rowLabel: undefined })

function value(row: T, key: string): string {
  const raw = (row as Record<string, unknown>)[key]
  return raw === null || raw === undefined ? '' : String(raw)
}
function set(row: T, key: string, next: string | number) {
  (row as Record<string, unknown>)[key] = String(next)
}
function label(row: T, index: number) {
  return props.rowLabel ? props.rowLabel(row, index) : `row ${index + 1}`
}
</script>

<template>
  <div>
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
              <UTextarea
                v-if="col.kind === 'textarea'"
                :model-value="value(row, col.key)"
                class="w-full"
                :rows="2"
                autoresize
                :disabled="disabled"
                :aria-label="`${col.label} of ${label(row, index)}`"
                @update:model-value="(next) => set(row, col.key, next)"
              />
              <UInput
                v-else
                :model-value="value(row, col.key)"
                :type="col.kind === 'date' ? 'date' : 'text'"
                class="w-full"
                maxlength="255"
                :disabled="disabled"
                :aria-label="`${col.label} of ${label(row, index)}`"
                @update:model-value="(next) => set(row, col.key, next)"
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

<script setup lang="ts">
import type { RaConfigTextField, RaConfigVersion } from '~/composables/useRaConfigAdmin'

/**
 * The texts of this version, all in English, as one table: where each appears, its title and
 * its text. Each box holds the text used today (the saved one, or the default when none is
 * saved), to edit as it is. A box cleared, or left as the default, uses the default. One Save.
 */
const props = defineProps<{ version: RaConfigVersion }>()
const emit = defineEmits<{ saved: [version: RaConfigVersion] }>()
const confirm = useConfirm()

type TextRow = { key: RaConfigTextField, where: string, title: string, rows: number }
const FIELDS: TextRow[] = [
  { key: 'type_description', where: 'Master building › Type of building, under the field', title: 'Building type description', rows: 2 },
  { key: 'how_ra_works_en', where: 'Assessment and New assessment › Details tab, side card', title: 'How RA works', rows: 8 },
  { key: 'hazard_intro', where: 'Assessment › Hazards tab, at the top', title: 'Hazards introduction', rows: 3 },
  { key: 'risk_summary_note_en', where: 'Assessment › Result and sign-off tab, at the top, and the report', title: 'Risk summary note', rows: 5 },
  { key: 'signoff_statement_en', where: 'Assessment › Result and sign-off tab, and the report', title: 'Sign-off statement', rows: 5 },
  { key: 'building_pending_note_en', where: 'Assessment › Result and sign-off tab, when the building waits for approval', title: 'Building approver card', rows: 3 },
  { key: 'mitigation_note_en', where: 'Assessment › Hazards tab, under Existing mitigation measures', title: 'Existing mitigation note', rows: 2 },
]

/** Every text of the version: the known ones in order, then any other the version stores. */
function keysOf(version: RaConfigVersion): RaConfigTextField[] {
  const known = FIELDS.map((field) => field.key)
  return [...known, ...(Object.keys(version.stored_texts) as RaConfigTextField[]).filter((key) => !known.includes(key))]
}

/** A title from a text's name, for a text added after this screen was written. */
function titleOf(key: string) {
  const words = key.replace(/_en$/, '').replaceAll('_', ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

const rows = computed<TextRow[]>(() => keysOf(props.version).map((key) =>
  FIELDS.find((field) => field.key === key) ?? { key, where: 'Assessment', title: titleOf(key), rows: 3 }))

const part = useRaConfigPart(
  computed(() => props.version),
  (value) => Object.fromEntries(keysOf(value).map((key) => [key, value.stored_texts[key] || value.default_texts[key] || ''])) as Record<RaConfigTextField, string>,
  // The default as it is (or nothing) is not stored: the version keeps using the default.
  (code, value) => raConfigApi.setTexts(code, Object.fromEntries(Object.entries(value).map(([key, text]) => {
    const kept = text.trim()
    return [key, kept && kept !== (props.version.default_texts[key as RaConfigTextField] ?? '').trim() ? kept : null]
  }))),
  (saved) => emit('saved', saved),
  'Statements and notes saved',
)
const { draft, error, busy, dirty, submit, reset } = part
const editable = computed(() => props.version.can.edit)

async function save() {
  const ok = await confirm({
    title: 'Save statements?',
    description: 'The draft keeps the new texts; an empty text uses the default.',
    confirmLabel: 'Save statements',
  })
  if (ok) await submit()
}

async function undo() {
  const ok = await confirm({
    title: 'Undo changes?',
    description: 'Your changes since the last save are lost.',
    confirmLabel: 'Undo changes',
    destructive: true,
  })
  if (ok) reset()
}
</script>

<template>
  <UCard :ui="{ body: 'p-0 sm:p-0' }">
    <template #header>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h2 class="font-semibold text-highlighted">
          Statements and notes
        </h2>
        <div
          v-if="editable"
          class="flex gap-2"
        >
          <UButton
            v-if="dirty"
            color="neutral"
            variant="outline"
            label="Undo changes"
            @click="undo"
          />
          <UButton
            icon="i-lucide-save"
            label="Save statements"
            :disabled="!dirty"
            :loading="busy"
            @click="save"
          />
        </div>
      </div>
    </template>
    <UAlert
      v-if="error"
      class="m-4"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Couldn't save the statements"
      :ui="{ description: 'whitespace-pre-line' }"
      :description="error"
    />
    <div class="overflow-x-auto">
      <table class="w-full text-sm">
        <caption class="sr-only">
          Statements and notes
        </caption>
        <thead class="bg-muted text-left text-xs text-muted uppercase">
          <tr>
            <th class="w-64 px-3 py-2 ps-4">
              Where it appears
            </th>
            <th class="w-48 px-3 py-2">
              Title
            </th>
            <th class="px-3 py-2 pe-4">
              Text
            </th>
          </tr>
        </thead>
        <tbody class="divide-y divide-default">
          <tr
            v-for="row in rows"
            :key="row.key"
          >
            <td class="px-3 py-2 ps-4 align-top text-muted">
              {{ row.where }}
            </td>
            <th
              scope="row"
              class="px-3 py-2 text-left align-top font-medium text-highlighted"
            >
              {{ row.title }}
            </th>
            <td class="px-3 py-2 pe-4 align-top">
              <UTextarea
                v-model="draft[row.key]"
                lang="en"
                :rows="row.rows"
                :disabled="!editable"
                autoresize
                class="w-full min-w-72"
                :aria-label="row.title"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </UCard>
</template>

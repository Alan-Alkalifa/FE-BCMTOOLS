<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { SccaConfigVersion, SccaConfigVersionMeta } from '~/composables/useSccaConfigAdmin'

/** The versions (active, draft, retired) and, for the draft, its name, notes and renewal period. */
const props = defineProps<{ versions: SccaConfigVersionMeta[], version: SccaConfigVersion }>()
const emit = defineEmits<{ open: [code: string], saved: [version: SccaConfigVersion] }>()

const columns: TableColumn<SccaConfigVersionMeta>[] = [
  { accessorKey: 'code', header: 'Version' },
  { accessorKey: 'status', header: 'Status' },
  { accessorKey: 'used_by', header: 'SCCAs', meta: { class: { th: 'text-right', td: 'text-right' } } },
  { accessorKey: 'created_by', header: 'Started' },
  { accessorKey: 'published_by', header: 'Published' },
]

// The template of any version, built from its configuration (Upload Excel refuses a draft's).
const downloading = ref<string | null>(null)
const downloadError = ref('')
async function downloadTemplate(code: string) {
  downloading.value = code
  downloadError.value = ''
  try {
    await sccaConfigApi.downloadTemplate(code)
  } catch (error) {
    downloadError.value = `Couldn't download the ${code} template. ${configErrorText(error)}`
  } finally {
    downloading.value = null
  }
}

const part = useConfigPart(
  computed(() => props.version),
  (value) => ({ name: value.name, notes: value.notes ?? '', renewal_months: value.renewal_months }),
  (code, value) => sccaConfigApi.update(code, { ...value, notes: value.notes.trim() || null }),
  (saved) => emit('saved', saved),
  'Version saved',
)
const { draft, error, busy, dirty, submit } = part
</script>

<template>
  <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
    <UCard :ui="{ body: 'p-0 sm:p-0' }">
      <template #header>
        <h2 class="font-semibold text-highlighted">
          Versions
        </h2>
        <p class="mt-1 text-sm text-muted">
          Each SCCA keeps the version it was created on. New SCCAs use the active version. The Excel template of a version follows its settings; a draft's is marked DRAFT and can't be uploaded.
        </p>
      </template>
      <UAlert
        v-if="downloadError"
        role="alert"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        class="m-4"
        :description="downloadError"
      />
      <UTable
        :data="versions"
        :columns="columns"
        :ui="{ th: 'first:ps-4 last:pe-4', td: 'first:ps-4 last:pe-4' }"
      >
        <template #code-cell="{ row }">
          <UButton
            variant="link"
            class="p-0 font-medium"
            :label="row.original.code"
            :aria-current="row.original.code === version.code ? 'true' : undefined"
            @click="emit('open', row.original.code)"
          />
          <p class="max-w-72 truncate text-xs text-muted">
            {{ row.original.name }}
          </p>
          <UButton
            color="neutral"
            variant="link"
            size="xs"
            class="mt-1 px-0"
            icon="i-lucide-file-spreadsheet"
            label="Download template"
            :loading="downloading === row.original.code"
            :disabled="downloading !== null && downloading !== row.original.code"
            :aria-label="`Download template for ${row.original.code}`"
            @click="downloadTemplate(row.original.code)"
          />
        </template>
        <template #status-cell="{ row }">
          <StatusBadge
            :scale="sccaVersionStatus"
            :value="row.original.status"
            size="sm"
          />
          <p
            v-if="row.original.requested_by"
            class="mt-1 text-xs text-muted"
          >
            Publish requested by {{ row.original.requested_by }}
          </p>
        </template>
        <template #used_by-cell="{ row }">
          <span class="tabular-nums">{{ formatNumber(row.original.used_by) }}</span>
        </template>
        <template #created_by-cell="{ row }">
          <span v-if="row.original.based_on">From {{ row.original.based_on }}<br></span>
          <span class="text-xs text-muted">{{ row.original.created_by ?? 'Migration' }}<template v-if="row.original.created_at">, {{ formatDate(row.original.created_at) }}</template></span>
        </template>
        <template #published_by-cell="{ row }">
          <template v-if="row.original.published_at">
            {{ row.original.published_by ?? '—' }}
            <p class="text-xs text-muted">
              {{ formatDateTime(row.original.published_at) }}
            </p>
          </template>
          <span v-else>—</span>
        </template>
      </UTable>
    </UCard>

    <UCard>
      <template #header>
        <h2 class="font-semibold text-highlighted">
          {{ version.code }}
        </h2>
        <p
          v-if="version.based_on"
          class="mt-1 text-sm text-muted"
        >
          Copied from {{ version.based_on }}.
        </p>
      </template>
      <form
        class="space-y-4"
        novalidate
        @submit.prevent="submit"
      >
        <UAlert
          v-if="error"
          role="alert"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          title="Couldn't save the version"
          :ui="{ description: 'whitespace-pre-line' }"
          :description="error"
        />
        <fieldset
          :disabled="!version.can.edit"
          class="space-y-4"
        >
          <UFormField
            label="Name"
            name="name"
            required
          >
            <UInput
              v-model="draft.name"
              class="w-full"
            />
          </UFormField>
          <UFormField
            label="Renewal period"
            name="renewal_months"
            hint="months"
            :help="`An SCCA is renewed ${sccaRenewalPeriod(draft.renewal_months || 24)} after its assessment date. A reason marked 'custom due date' can pick a sooner date.`"
          >
            <UInputNumber
              v-model="draft.renewal_months"
              :min="1"
              :max="120"
              class="w-full"
            />
          </UFormField>
          <UFormField
            label="Notes"
            name="notes"
            help="What changes in this version and why. Shown to whoever approves the publish."
          >
            <UTextarea
              v-model="draft.notes"
              :rows="4"
              class="w-full"
            />
          </UFormField>
        </fieldset>
        <div
          v-if="version.can.edit"
          class="flex justify-end"
        >
          <UButton
            type="submit"
            label="Save version"
            :disabled="!dirty"
            :loading="busy"
          />
        </div>
      </form>
    </UCard>
  </div>
</template>

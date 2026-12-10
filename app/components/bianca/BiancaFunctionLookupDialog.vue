<script setup lang="ts">
import type { BiancaFunctionMasterRow } from '~/composables/useBianca'
import { biancaStatus, type BiancaStatus } from '~/utils/bianca'

/**
 * Look up a business function another Group (or this one, in an earlier BIA) put in a BIA:
 * Master business function (MoM 10 Dec). `pick` fires with the row; the caller copies its
 * latest content. `assessmentId`: the BIA asking, whose own functions aren't listed.
 */
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{ assessmentId?: number }>()
const emit = defineEmits<{ pick: [row: BiancaFunctionMasterRow] }>()

const search = ref('')
const rows = ref<BiancaFunctionMasterRow[]>([])
const loading = ref(false)
const failed = ref<string | null>(null)
let timer: ReturnType<typeof setTimeout> | undefined
let sequence = 0

async function load(term: string) {
  const mine = ++sequence
  loading.value = true
  failed.value = null
  try {
    const found = (await biancaApi.functionMasters(term, props.assessmentId)).items
    if (mine === sequence) rows.value = found
  } catch (error) {
    if (mine === sequence) failed.value = apiErrorMessage(error)
  } finally {
    if (mine === sequence) loading.value = false
  }
}

watch(search, (term) => {
  clearTimeout(timer)
  timer = setTimeout(() => load(term.trim()), 250)
})
watch(open, (now) => {
  if (now) load(search.value.trim())
}, { immediate: true })
onBeforeUnmount(() => clearTimeout(timer))

function where(row: BiancaFunctionMasterRow) {
  return [row.org_group, row.sub_directorate, row.directorate].filter(Boolean).join(' · ')
}

function pick(row: BiancaFunctionMasterRow) {
  emit('pick', row)
  open.value = false
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="Look up a business function"
    description="Business functions the Groups have put in their BIAs. The one you pick fills this function: you can change everything but its name."
    :ui="{ content: 'sm:max-w-2xl' }"
  >
    <template #body>
      <div class="space-y-3">
        <UInput
          v-model="search"
          icon="i-lucide-search"
          placeholder="Find by function name, Group or directorate"
          aria-label="Find a business function"
          class="w-full"
          autofocus
          :loading="loading"
        />
        <UAlert
          v-if="failed"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="failed"
        />
        <p
          v-else-if="!loading && !rows.length"
          class="py-6 text-center text-sm text-muted"
        >
          {{ search.trim() ? 'No business function in the master matches.' : 'No business function in the master yet.' }}
        </p>
        <ul
          v-else
          class="max-h-[50vh] divide-y divide-default overflow-y-auto rounded-md border border-default"
        >
          <li
            v-for="row in rows"
            :key="row.id"
          >
            <button
              type="button"
              class="flex w-full items-start justify-between gap-3 px-3 py-2.5 text-left hover:bg-elevated focus-visible:bg-elevated focus-visible:outline-none"
              @click="pick(row)"
            >
              <span class="min-w-0">
                <span class="block truncate text-sm font-medium text-highlighted">{{ row.name }}</span>
                <span class="block truncate text-xs text-muted">{{ where(row) }}</span>
              </span>
              <span
                v-if="row.latest"
                class="flex shrink-0 flex-col items-end gap-1 text-xs text-muted"
              >
                <span>{{ row.latest.ref_no ?? 'BIA' }}<template v-if="row.latest.period"> · {{ row.latest.period }}</template></span>
                <UBadge
                  v-if="row.latest.status && biancaStatus[row.latest.status as BiancaStatus]"
                  :color="biancaStatus[row.latest.status as BiancaStatus].color"
                  variant="subtle"
                  size="sm"
                  :label="biancaStatus[row.latest.status as BiancaStatus].label"
                />
              </span>
            </button>
          </li>
        </ul>
      </div>
    </template>
  </UModal>
</template>

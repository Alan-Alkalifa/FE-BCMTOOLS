<script setup lang="ts">
import type { DropdownMenuItem, TableColumn } from '@nuxt/ui'
import type { SccaExceptionState, SccaWindowException } from '~/composables/useScca'
import SccaRevokeExceptionDialog from '~/components/scca/SccaRevokeExceptionDialog.vue'
import SccaWindowExceptionForm from '~/components/scca/SccaWindowExceptionForm.vue'

/**
 * Window exceptions (BCM Admin, `scca.window.exception`): open one application for one reason
 * outside the assessment windows, until a date. An Annual review exception ignores the window's
 * due-by cut-off; a System change exception lets an overdue application take a System change.
 * Every grant, extension and revoke is in the audit log. A tab of SCCA > BCM Control Center
 * (it was SCCA > Window exceptions until 10 Dec 2026). The status filter is in the URL.
 */
const emit = defineEmits<{ changed: [] }>()

const route = useRoute()
const router = useRouter()
const exceptionForm = useOverlay().create(SccaWindowExceptionForm)
const revokeDialog = useOverlay().create(SccaRevokeExceptionDialog)

const STATUSES = [
  { label: 'Active', value: 'active' },
  { label: 'Ending within 7 days', value: 'expiring' },
  { label: 'Used (an SCCA started)', value: 'used' },
  { label: 'Ended unused', value: 'unused' },
  { label: 'Ended', value: 'ended' },
  { label: 'Revoked', value: 'revoked' },
  { label: 'All', value: 'all' },
]
const status = computed<string>({
  get: () => {
    const value = route.query.status
    return STATUSES.some((item) => item.value === value) ? value as string : 'active'
  },
  set: (value) => router.replace({ query: { ...route.query, status: value === 'active' ? undefined : value } }),
})
const reason = ref<string | undefined>(undefined)
const search = ref('')
const q = ref('')
let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(search, (value) => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => (q.value = value.trim()), 300)
})
onBeforeUnmount(() => clearTimeout(searchTimer))

const { data, status: loading, error, refresh } = useAsyncData(
  'scca-window-exceptions',
  () => sccaWindowExceptionApi.list({ status: status.value, reason: reason.value, q: q.value || undefined }),
  { watch: [status, reason, q] },
)
const rows = computed(() => data.value?.items ?? [])
const reasons = computed(() => data.value?.reasons ?? [])
const reasonItems = computed(() => reasons.value.map((item) => ({ label: item.label, value: item.code })))
const config = useSccaConfig()
const reasonLabel = (code: string) => sccaListLabel(config.data.value, 'assessment_reason', code) ?? code

const columns: TableColumn<SccaWindowException>[] = [
  { id: 'application', header: 'Application' },
  { accessorKey: 'reason', header: 'Reason' },
  { accessorKey: 'ends_on', header: 'Open until' },
  { accessorKey: 'note', header: 'Note' },
  { id: 'sccas', header: 'SCCA started' },
  { id: 'granted', header: 'Granted' },
  { id: 'state', header: 'Status' },
  { id: 'actions', header: '' },
]

const STATE: Record<SccaExceptionState | 'ended', { label: string, color: 'success' | 'warning' | 'neutral' | 'info' }> = {
  active: { label: 'Active', color: 'success' },
  expiring: { label: 'Ending soon', color: 'warning' },
  used: { label: 'Ended, used', color: 'info' },
  unused: { label: 'Ended unused', color: 'neutral' },
  revoked: { label: 'Revoked', color: 'neutral' },
  ended: { label: 'Ended', color: 'neutral' },
}
function state(row: SccaWindowException) {
  // An older backend sends no `state`: work it out from the dates.
  if (row.state) return STATE[row.state]
  if (row.revoked_at) return STATE.revoked
  return row.active ? STATE.active : STATE.ended
}

async function changed() {
  await refresh()
  emit('changed')
}

async function open(exception: SccaWindowException | null) {
  if (!reasons.value.length) return
  if (await exceptionForm.open({ exception, reasons: reasons.value }).result) await changed()
}

async function revoke(row: SccaWindowException) {
  if (await revokeDialog.open({ exception: row }).result) await changed()
}

function actions(row: SccaWindowException): DropdownMenuItem[] {
  return [
    { label: 'Extend or change the note', icon: 'i-lucide-calendar-plus', disabled: !!row.revoked_at, onSelect: () => open(row) },
    { label: 'Revoke', icon: 'i-lucide-ban', color: 'error' as const, disabled: !!row.revoked_at || !row.active, onSelect: () => revoke(row) },
  ]
}

defineExpose({ refresh, grant: () => open(null) })
</script>

<template>
  <div class="space-y-4">
    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Could not load the window exceptions"
      :description="apiErrorMessage(error)"
    />
    <UAlert
      v-else-if="data && !reasons.length"
      color="info"
      variant="subtle"
      icon="i-lucide-info"
      title="No reason needs an exception"
      description="Every reason is open all year in the active SCCA configuration. Mark a reason Windows only (SCCA configuration > Lists > Reason for assessment) to limit it to assessment windows."
    />

    <UCard :ui="{ body: 'p-0 sm:p-0' }">
      <template #header>
        <div class="flex flex-wrap items-end gap-3">
          <UFormField label="Status">
            <USelect
              v-model="status"
              :items="STATUSES"
              class="w-52"
            />
          </UFormField>
          <UFormField label="Reason">
            <USelect
              v-model="reason"
              :items="reasonItems"
              placeholder="Every reason"
              class="w-48"
            />
          </UFormField>
          <UFormField
            label="Search"
            class="min-w-56 flex-1"
          >
            <UInput
              v-model="search"
              icon="i-lucide-search"
              placeholder="Application code, name or note"
              class="w-full"
            />
          </UFormField>
          <UButton
            v-if="reason || search"
            color="neutral"
            variant="ghost"
            label="Clear"
            @click="() => { reason = undefined; search = '' }"
          />
          <UButton
            class="ms-auto"
            icon="i-lucide-plus"
            label="Grant exception"
            :disabled="!reasons.length"
            @click="open(null)"
          />
        </div>
      </template>
      <UTable
        :data="rows"
        :columns="columns"
        :loading="loading === 'pending'"
        caption="Window exceptions"
        role="region"
        aria-label="Window exceptions"
        tabindex="0"
        :ui="{ th: 'first:ps-4 last:pe-4 whitespace-nowrap', td: 'first:ps-4 last:pe-4 align-top text-sm' }"
      >
        <template #application-cell="{ row }">
          <p class="font-medium text-highlighted">
            {{ row.original.application_name || '—' }}
          </p>
          <p class="font-mono text-xs text-muted">
            {{ row.original.application_code || '—' }}
            <template v-if="!row.original.application_id">
              · not in the list yet
            </template>
          </p>
        </template>
        <template #reason-cell="{ row }">
          {{ reasonLabel(row.original.reason) }}
        </template>
        <template #ends_on-cell="{ row }">
          <span class="whitespace-nowrap">{{ formatDate(row.original.ends_on) }}</span>
        </template>
        <template #note-cell="{ row }">
          <p class="max-w-md whitespace-pre-line">
            {{ row.original.note }}
          </p>
        </template>
        <template #sccas-cell="{ row }">
          <template v-if="row.original.sccas?.length">
            <NuxtLink
              v-for="scca in row.original.sccas"
              :key="scca.id"
              :to="sccaPath('monitoring', scca.id)"
              class="block font-mono text-xs text-primary hover:underline"
            >
              {{ scca.ref_no || `#${scca.id}` }}
            </NuxtLink>
          </template>
          <span
            v-else
            class="text-muted"
          >None yet</span>
        </template>
        <template #granted-cell="{ row }">
          <p>{{ row.original.granted_by || '—' }}</p>
          <p class="text-xs text-muted">
            {{ formatDateTime(row.original.granted_at) }}
          </p>
          <p
            v-if="row.original.updated_by"
            class="text-xs text-muted"
          >
            Changed by {{ row.original.updated_by }}, {{ formatDateTime(row.original.updated_at) }}
          </p>
          <p
            v-if="row.original.revoked_by"
            class="text-xs text-muted"
          >
            Revoked by {{ row.original.revoked_by }}, {{ formatDateTime(row.original.revoked_at) }}
          </p>
        </template>
        <template #state-cell="{ row }">
          <UBadge
            :color="state(row.original).color"
            variant="subtle"
            :label="state(row.original).label"
          />
        </template>
        <template #actions-cell="{ row }">
          <UDropdownMenu
            :items="actions(row.original)"
            :content="{ align: 'end' }"
          >
            <UButton
              color="neutral"
              variant="ghost"
              icon="i-lucide-ellipsis-vertical"
              :aria-label="`Actions for ${row.original.application_name || row.original.application_code}`"
            />
          </UDropdownMenu>
        </template>
        <template #empty>
          <p class="py-6 text-center text-sm text-muted">
            {{ status === 'active' ? 'No active exceptions.' : 'No exceptions match.' }}
          </p>
        </template>
      </UTable>
    </UCard>
  </div>
</template>

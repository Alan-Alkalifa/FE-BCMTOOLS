<script setup lang="ts">
import type { DropdownMenuItem, TableColumn } from '@nuxt/ui'
import type { RaWindowException } from '~/composables/useRaWindows'
import RaWindowExceptionForm from '~/components/ra/RaWindowExceptionForm.vue'

/**
 * Window exceptions of RA HO or RA Branch (BCM Admin, `ra.window.exception` /
 * `ra_branch.window.exception`), as SCCA's: open one building or branch for one reason outside
 * the assessment windows, until a date. An Annual review exception ignores the window's due-by
 * cut-off; a Structural change exception lets an overdue building take a Structural change.
 * Every grant, change and revoke is in the audit log. A tab of the module's BCM Control Center
 * (it was RA HO and RA Branch > Window exceptions). The status filter is in the URL.
 */
const ra = useRaModule()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const confirm = useConfirm()
const exceptionForm = useOverlay().create(RaWindowExceptionForm)

const STATUSES = [
  { label: 'Active', value: 'active' },
  { label: 'Ending within 7 days', value: 'expiring' },
  { label: 'Used (an RA started)', value: 'used' },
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

// The tab is one module's for its whole life (each module has its own route).
const kind = ra.value.kind
const { data, status: loading, error, refresh } = useAsyncData(
  `ra-window-exceptions-${kind}`,
  () => raWindowExceptionApi.list(kind, { status: status.value, reason: reason.value, q: q.value || undefined }),
  { watch: [status, reason, q] },
)
const rows = computed(() => data.value?.items ?? [])
const reasons = computed(() => data.value?.reasons ?? [])
const reasonItems = computed(() => reasons.value.map((item) => ({ label: item.label, value: item.code })))
const allYear = computed(() => reasons.value.length > 0 && reasons.value.every((item) => item.availability === 'all_year'))

const columns = computed<TableColumn<RaWindowException>[]>(() => [
  { id: 'location', header: ra.value.location.single },
  { accessorKey: 'reason', header: 'Reason' },
  { accessorKey: 'ends_on', header: 'Open until' },
  { accessorKey: 'note', header: 'Note' },
  { id: 'granted', header: 'Granted' },
  { id: 'state', header: 'Status' },
  { id: 'actions', header: '' },
])

const STATE = {
  active: { label: 'Active', color: 'success' as const, icon: 'i-lucide-circle-check' },
  expiring: { label: 'Ending soon', color: 'warning' as const, icon: 'i-lucide-hourglass' },
  used: { label: 'Ended, used', color: 'neutral' as const, icon: 'i-lucide-circle-check-big' },
  unused: { label: 'Ended unused', color: 'neutral' as const, icon: 'i-lucide-circle-slash' },
  revoked: { label: 'Revoked', color: 'neutral' as const, icon: 'i-lucide-ban' },
}
/** The row's state (an older backend has none: from its dates). */
function state(row: RaWindowException) {
  if (row.state) return STATE[row.state]
  if (row.revoked_at) return STATE.revoked
  if (!row.active) return { label: 'Ended', color: 'neutral' as const, icon: 'i-lucide-circle-slash' }
  return STATE.active
}

async function open(exception: RaWindowException | null) {
  if (!reasons.value.length) return
  if (await exceptionForm.open({ kind, exception, reasons: reasons.value }).result) await refresh()
}

async function revoke(row: RaWindowException) {
  const ok = await confirm({
    title: `Revoke the exception for ${row.location_name}?`,
    description: `It ends now: the ${ra.value.location.lower} can't be started for this reason outside a window. Drafts already started under it keep their last day to submit.`,
    confirmLabel: 'Revoke exception',
    destructive: true,
  })
  if (!ok) return
  try {
    await raWindowExceptionApi.revoke(kind, row.id)
    toast.add({ title: 'Exception revoked', color: 'success', icon: 'i-lucide-circle-check' })
    await refresh()
  } catch (failure) {
    toast.add({ title: apiErrorMessage(failure), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}

function actions(row: RaWindowException): DropdownMenuItem[] {
  return [
    { label: 'Change end date or note', icon: 'i-lucide-pencil', disabled: !!row.revoked_at, onSelect: () => open(row) },
    { label: 'Revoke', icon: 'i-lucide-ban', color: 'error' as const, disabled: !!row.revoked_at || !row.active, onSelect: () => revoke(row) },
  ]
}
</script>

<template>
  <div class="space-y-6">
    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Could not load the window exceptions"
      :description="apiErrorMessage(error)"
    />
    <UAlert
      v-else-if="allYear"
      color="info"
      variant="subtle"
      icon="i-lucide-info"
      title="Every reason is open all year"
      :description="`In the active ${ra.title} configuration no reason is limited to assessment windows. An exception is only needed to let an overdue ${ra.location.lower} take a Structural change.`"
    />

    <UCard :ui="{ body: 'p-0 sm:p-0' }">
      <template #header>
        <div class="flex flex-wrap items-end gap-3">
          <UFormField label="Status">
            <USelect
              v-model="status"
              :items="STATUSES"
              class="w-56"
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
              :placeholder="`${ra.location.single} ID, name or note`"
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
        :caption="`${ra.title} window exceptions`"
        :ui="{ th: 'first:ps-4 last:pe-4 whitespace-nowrap', td: 'first:ps-4 last:pe-4 align-top text-sm' }"
      >
        <template #location-cell="{ row }">
          <p class="font-medium text-highlighted">
            {{ row.original.location_name || '—' }}
          </p>
          <p class="font-mono text-xs text-muted">
            {{ row.original.location_code || '—' }}
            <template v-if="!row.original.location_id">
              · not registered yet
            </template>
          </p>
          <p
            v-if="row.original.assessments?.length"
            class="text-xs text-muted"
          >
            {{ row.original.assessments.map((item) => item.ref_no ?? `#${item.id}`).join(', ') }}
          </p>
        </template>
        <template #reason-cell="{ row }">
          {{ row.original.reason_label }}
        </template>
        <template #ends_on-cell="{ row }">
          <span class="whitespace-nowrap">{{ formatDate(row.original.ends_on) }}</span>
        </template>
        <template #note-cell="{ row }">
          <p class="max-w-md whitespace-pre-line">
            {{ row.original.note }}
          </p>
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
            :icon="state(row.original).icon"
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
              :aria-label="`Actions for ${row.original.location_name}`"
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

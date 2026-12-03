<script setup lang="ts">
import type { DropdownMenuItem, TableColumn } from '@nuxt/ui'
import type { SccaWindowException } from '~/composables/useScca'
import SccaWindowExceptionForm from '~/components/scca/SccaWindowExceptionForm.vue'

/**
 * SCCA > Window exceptions (BCM Admin, `scca.window.exception`): open one application for one
 * reason outside the assessment windows, until a date. An Annual review exception ignores the
 * window's due-by cut-off; a System change exception lets an overdue application take a System
 * change. Every grant, change and revoke is in the audit log.
 */
definePageMeta({ permission: 'scca.window.exception' })

const toast = useToast()
const confirm = useConfirm()
const exceptionForm = useOverlay().create(SccaWindowExceptionForm)

const STATUSES = [
  { label: 'Active', value: 'active' },
  { label: 'Ended', value: 'ended' },
  { label: 'Revoked', value: 'revoked' },
  { label: 'All', value: 'all' },
]
const status = ref('active')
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
  { id: 'granted', header: 'Granted' },
  { id: 'state', header: 'Status' },
  { id: 'actions', header: '' },
]

function state(row: SccaWindowException) {
  if (row.revoked_at) return { label: 'Revoked', color: 'neutral' as const }
  if (!row.active) return { label: 'Ended', color: 'neutral' as const }
  return { label: 'Active', color: 'success' as const }
}

async function open(exception: SccaWindowException | null) {
  if (!reasons.value.length) return
  if (await exceptionForm.open({ exception, reasons: reasons.value }).result) await refresh()
}

async function revoke(row: SccaWindowException) {
  const ok = await confirm({
    title: `Revoke the exception for ${row.application_name ?? row.application_code}?`,
    description: 'It ends now: the application can\'t be started for this reason outside a window. Drafts already started under it keep their last day to submit.',
    confirmLabel: 'Revoke exception',
    destructive: true,
  })
  if (!ok) return
  try {
    await sccaWindowExceptionApi.revoke(row.id)
    toast.add({ title: 'Exception revoked', color: 'success', icon: 'i-lucide-circle-check' })
    await refresh()
  } catch (failure) {
    toast.add({ title: apiErrorMessage(failure), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}

function actions(row: SccaWindowException): DropdownMenuItem[] {
  return [
    { label: 'Change end date or note', icon: 'i-lucide-pencil', disabled: !!row.revoked_at, onSelect: () => open(row) },
    { label: 'Revoke', icon: 'i-lucide-ban', color: 'error' as const, disabled: !!row.revoked_at || !row.active, onSelect: () => revoke(row) },
  ]
}
</script>

<template>
  <AppPage
    title="Window exceptions"
    description="Open one application for one reason outside the assessment windows, until a date you set."
    icon="i-lucide-calendar-clock"
  >
    <template #actions>
      <UButton
        icon="i-lucide-plus"
        label="Grant exception"
        :disabled="!reasons.length"
        @click="open(null)"
      />
    </template>

    <UAlert
      v-if="error"
      class="mb-6"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Could not load the window exceptions"
      :description="apiErrorMessage(error)"
    />
    <UAlert
      v-else-if="data && !reasons.length"
      class="mb-6"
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
              class="w-36"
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
        </div>
      </template>
      <UTable
        :data="rows"
        :columns="columns"
        :loading="loading === 'pending'"
        caption="Window exceptions"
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
  </AppPage>
</template>

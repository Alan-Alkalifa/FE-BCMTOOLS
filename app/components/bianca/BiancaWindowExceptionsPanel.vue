<script setup lang="ts">
import type { DropdownMenuItem, TableColumn } from '@nuxt/ui'
import type { BiancaWindowException } from '~/composables/useBianca'
import BiancaWindowExceptionForm from '~/components/bianca/BiancaWindowExceptionForm.vue'

/**
 * Window exceptions (BCM Admin, `bianca.window.exception`): open one Group for one reason
 * outside the assessment windows, until a date. An Annual review exception ignores the window's
 * due-by cut-off. Every grant, change and revoke is in the audit log. A tab of BIA > BCM Control
 * Center (it was BIA > Window exceptions until 14 Dec 2026). The status filter is in the URL.
 */
const emit = defineEmits<{ changed: [] }>()

const route = useRoute()
const router = useRouter()
const toast = useToast()
const confirm = useConfirm()
const exceptionForm = useOverlay().create(BiancaWindowExceptionForm)

const STATUSES = [
  { label: 'Active', value: 'active' },
  { label: 'Ended', value: 'ended' },
  { label: 'Revoked', value: 'revoked' },
  { label: 'All', value: 'all' },
]
const REASON_LABELS: Record<string, string> = {
  new_group: 'Initial assessment',
  annual_review: 'Annual review',
}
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
  'bianca-window-exceptions',
  () => biancaWindowExceptionApi.list({ status: status.value, reason: reason.value, q: q.value || undefined }),
  { watch: [status, reason, q] },
)
const rows = computed(() => data.value?.items ?? [])
const reasons = computed(() => data.value?.reasons ?? [])
const reasonItems = computed(() => reasons.value.map((item) => ({ label: item.label, value: item.code })))

const columns: TableColumn<BiancaWindowException>[] = [
  { id: 'group', header: 'Group' },
  { accessorKey: 'reason', header: 'Reason' },
  { accessorKey: 'ends_on', header: 'Open until' },
  { accessorKey: 'note', header: 'Note' },
  { id: 'granted', header: 'Granted' },
  { id: 'state', header: 'Status' },
  { id: 'actions', header: '' },
]

function state(row: BiancaWindowException) {
  if (row.revoked_at) return { label: 'Revoked', color: 'neutral' as const }
  if (!row.active) return { label: 'Ended', color: 'neutral' as const }
  return { label: 'Active', color: 'success' as const }
}

async function changed() {
  clearNuxtData('bianca-windows-current')
  await refresh()
  emit('changed')
}

async function open(exception: BiancaWindowException | null) {
  if (!reasons.value.length) return
  if (await exceptionForm.open({ exception, reasons: reasons.value }).result) await changed()
}

async function revoke(row: BiancaWindowException) {
  const ok = await confirm({
    title: `Revoke the exception for ${row.org_group}?`,
    description: 'It ends now: this Group cannot start a BIA for this reason outside a window. Unsubmitted drafts already started under it keep their last day to submit.',
    confirmLabel: 'Revoke exception',
    destructive: true,
  })
  if (!ok) return
  try {
    await biancaWindowExceptionApi.revoke(row.id)
    toast.add({ title: 'Exception revoked', color: 'success', icon: 'i-lucide-circle-check' })
    await changed()
  } catch (failure) {
    toast.add({ title: apiErrorMessage(failure), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}

function actions(row: BiancaWindowException): DropdownMenuItem[] {
  return [
    { label: 'Change end date or note', icon: 'i-lucide-pencil', disabled: !!row.revoked_at, onSelect: () => open(row) },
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
      description="Every BIA reason is open all year in the active BIA configuration. Mark a reason Windows only in BIA configuration > Assessment windows to limit it to assessment windows."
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
              placeholder="Group, sub directorate, directorate or note"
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
        caption="BIA window exceptions"
        :ui="{ th: 'first:ps-4 last:pe-4 whitespace-nowrap', td: 'first:ps-4 last:pe-4 align-top text-sm' }"
      >
        <template #group-cell="{ row }">
          <p class="font-medium text-highlighted">
            {{ row.original.org_group }}
          </p>
          <p class="text-xs text-muted">
            {{ row.original.sub_directorate || '—' }} · {{ row.original.directorate }}
          </p>
        </template>
        <template #reason-cell="{ row }">
          {{ REASON_LABELS[row.original.reason] ?? row.original.reason }}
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
              :aria-label="`Actions for ${row.original.org_group}`"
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

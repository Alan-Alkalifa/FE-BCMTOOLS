<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { AuditEvent } from '~/composables/useAdmin'

/**
 * Assessment-scoped Audit & Activity history shown inside BIA Monitoring › Sign off page.
 * Displays a structured corporate audit table with search/filters and Excel/PDF export.
 */
const props = defineProps<{
  assessmentId: number
  refNo?: string | null
}>()

const emit = defineEmits<{
  total: [count: number]
}>()

const search = ref('')
const debouncedSearch = ref('')
const group = ref('all')
const statusFilter = ref('all')
const dateFrom = ref('')
const dateTo = ref('')
const page = ref(1)
const perPage = ref(ROWS_PER_PAGE)

let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(search, (value) => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    debouncedSearch.value = value.trim()
  }, 250)
})
onBeforeUnmount(() => clearTimeout(searchTimer))

watch([debouncedSearch, group, statusFilter, dateFrom, dateTo, perPage], () => {
  page.value = 1
})
watch(() => props.assessmentId, () => {
  search.value = ''
  debouncedSearch.value = ''
  group.value = 'all'
  statusFilter.value = 'all'
  dateFrom.value = ''
  dateTo.value = ''
  page.value = 1
})

const groupItems = BIANCA_ACTIVITY_GROUPS.filter((item) => item.value !== 'settings')
const filterParams = computed(() => ({
  q: debouncedSearch.value || undefined,
  group: group.value === 'all' ? undefined : group.value,
  status: statusFilter.value === 'all' ? undefined : statusFilter.value,
  from: dateFrom.value || undefined,
  to: dateTo.value || undefined,
}))

const activity = useBiaAssessmentActivity(
  () => props.assessmentId,
  computed(() => ({
    ...filterParams.value,
    page: page.value,
    per_page: perPage.value,
  })),
)

const total = computed(() => activity.data.value?.total ?? 0)
watch(total, (count) => emit('total', count), { immediate: true })

const hasFilters = computed(() => Boolean(debouncedSearch.value || group.value !== 'all' || statusFilter.value !== 'all' || dateFrom.value || dateTo.value))
function clearFilters() {
  search.value = ''
  debouncedSearch.value = ''
  group.value = 'all'
  statusFilter.value = 'all'
  dateFrom.value = ''
  dateTo.value = ''
  page.value = 1
}

const exportUrl = computed(() => biaAssessmentActivityExportUrl(props.assessmentId, filterParams.value, 'xlsx'))
const pdfExportUrl = computed(() => biaAssessmentActivityExportUrl(props.assessmentId, filterParams.value, 'pdf'))

const TONE_CLASS: Record<string, string> = {
  primary: 'text-primary',
  success: 'text-success',
  error: 'text-error',
  warning: 'text-warning',
  info: 'text-info',
  neutral: 'text-muted',
}
const SYSTEM_EVENTS = new Set([
  'bianca.reminded',
  'bianca.escalated',
  'bianca.approval_escalated',
  'bianca.renewal_notice',
])
function actorName(row: AuditEvent) {
  if (row.actor) return row.actor
  if (SYSTEM_EVENTS.has(row.event)) return 'BCM Tools'
  return row.username || 'System'
}

const columns: TableColumn<AuditEvent>[] = [
  { accessorKey: 'created_at', header: 'Created at', meta: { class: { th: 'w-40', td: 'w-40 whitespace-nowrap tabular-nums text-xs text-muted' } } },
  { id: 'task', header: 'Task', meta: { class: { th: 'w-56', td: 'w-56' } } },
  { id: 'event', header: 'Activity', meta: { class: { th: 'min-w-48', td: 'min-w-48' } } },
  { id: 'status', header: 'Status', meta: { class: { th: 'w-28 text-center', td: 'w-28 text-center' } } },
  { accessorKey: 'actor', header: 'Name', meta: { class: { th: 'w-36', td: 'w-36' } } },
]
</script>

<template>
  <UCard :ui="{ body: 'p-0 sm:p-0' }">
    <template #header>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="text-sm font-semibold text-highlighted">
            Activity &amp; audit history{{ refNo ? ` · ${refNo}` : '' }}
          </h2>
          <p class="text-xs text-muted">
            Full lifecycle trail of edits, sign-offs, reminders, and exports for this BIA.
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <UButton
            :to="exportUrl"
            external
            download
            color="neutral"
            variant="outline"
            size="sm"
            icon="i-lucide-file-spreadsheet"
            label="Export Excel"
          />
          <UButton
            :to="pdfExportUrl"
            external
            download
            color="neutral"
            variant="outline"
            size="sm"
            icon="i-lucide-file-down"
            label="Download PDF"
          />
        </div>
      </div>
    </template>

    <ListFilterBar
      :filtered="hasFilters"
      @clear="clearFilters"
    >
      <template #search>
        <UInput
          v-model="search"
          icon="i-lucide-search"
          placeholder="Search user or detail"
          aria-label="Search BIA activity history"
          class="w-full"
        />
      </template>
      <USelectMenu
        v-model="group"
        value-key="value"
        :items="groupItems"
        :search-input="false"
        aria-label="Activity group"
        class="w-52"
      />
      <USelectMenu
        v-model="statusFilter"
        value-key="value"
        :items="BIANCA_ACTIVITY_STATUSES"
        :search-input="false"
        aria-label="Activity status"
        class="w-48"
      />
      <UInput
        v-model="dateFrom"
        type="date"
        aria-label="From date"
        class="w-36"
      />
      <UInput
        v-model="dateTo"
        type="date"
        aria-label="To date"
        class="w-36"
      />
    </ListFilterBar>

    <div
      v-if="activity.status.value === 'pending' && !activity.data.value"
      class="space-y-3 p-5"
    >
      <USkeleton
        v-for="n in 4"
        :key="n"
        class="h-12 w-full"
      />
    </div>

    <p
      v-else-if="!(activity.data.value?.items.length)"
      class="py-10 text-center text-sm text-muted"
    >
      {{ hasFilters ? 'No activity matches the selected filters.' : 'No activity recorded for this BIA yet.' }}
    </p>

    <UTable
      v-else
      :data="activity.data.value.items"
      :columns="columns"
      :caption="`Audit and activity history of ${refNo || 'this BIA'}`"
      role="region"
      :aria-label="`Audit and activity history of ${refNo || 'this BIA'}`"
      tabindex="0"
      :loading="activity.status.value === 'pending'"
      :ui="{ th: 'first:ps-4 last:pe-4 whitespace-nowrap', td: 'first:ps-4 last:pe-4 align-top py-3' }"
    >
      <template #created_at-cell="{ row }">
        <span>{{ formatDateTime(row.original.created_at) || '—' }}</span>
      </template>
      <template #task-cell="{ row }">
        <span class="text-xs font-semibold leading-5 text-default">{{ biancaActivityTask(row.original) }}</span>
      </template>
      <template #event-cell="{ row }">
        <p class="flex flex-wrap items-center gap-1.5 text-sm font-medium leading-5 text-highlighted">
          <UIcon
            :name="biancaActivity(row.original.event).icon"
            class="size-4 shrink-0"
            :class="TONE_CLASS[biancaActivity(row.original.event).tone] ?? 'text-muted'"
          />
          <span>{{ biancaActivity(row.original.event).label }}</span>
          <span
            v-if="row.original.detail?.backfilled"
            class="text-xs font-normal text-muted"
          >· Earlier history</span>
        </p>
        <p
          v-if="biancaActivityDetail(row.original, { includeFailure: false })"
          class="mt-1 border-s-2 border-default ps-2.5 text-xs leading-relaxed text-muted"
        >
          {{ biancaActivityDetail(row.original, { includeFailure: false }) }}
        </p>
        <p
          v-if="biancaActivityFailureReason(row.original)"
          class="mt-1.5 flex items-start gap-1.5 rounded-e border-s-2 border-error bg-error/5 px-2.5 py-1 text-xs leading-relaxed text-error"
        >
          <UIcon
            name="i-lucide-circle-alert"
            class="mt-0.5 size-3.5 shrink-0"
          />
          <span><strong class="font-semibold">Reason:</strong> {{ biancaActivityFailureReason(row.original) }}</span>
        </p>
      </template>
      <template #status-cell="{ row }">
        <StatusBadge
          :scale="biancaAuditOutcome"
          :value="biancaActivityOutcome(row.original)"
          size="sm"
          class="w-[5.25rem] justify-center font-medium"
        />
      </template>
      <template #actor-cell="{ row }">
        <span class="text-xs font-medium text-highlighted">{{ actorName(row.original) }}</span>
      </template>
    </UTable>

    <p
      v-if="total > 1000"
      role="status"
      aria-live="polite"
      class="border-t border-default px-4 py-2 text-xs text-muted"
    >
      PDF export includes the latest 1,000 events (Excel up to 10,000 events). Use filters to narrow the range if needed.
    </p>

    <TablePagination
      v-model:page="page"
      v-model:per-page="perPage"
      page-sizes
      :total="total"
      label="Activity history"
    />
  </UCard>
</template>

<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { AuditEvent } from '~/composables/useAdmin'

/**
 * Plan-scoped Audit & Activity history shown inside BCP › Approval › [id].
 * Supports switching between a stepped timeline and an accessible table, plus Excel/PDF export.
 */
const props = defineProps<{
  planId: number
  refNo?: string | null
}>()

const emit = defineEmits<{
  total: [count: number]
}>()

type HistoryViewMode = 'steps' | 'table'
const viewMode = ref<HistoryViewMode>('steps')
const search = ref('')
const debouncedSearch = ref('')
const group = ref('all')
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

watch([debouncedSearch, group, dateFrom, dateTo, perPage], () => {
  page.value = 1
})
watch(() => props.planId, () => {
  search.value = ''
  debouncedSearch.value = ''
  group.value = 'all'
  dateFrom.value = ''
  dateTo.value = ''
  page.value = 1
})

const groupItems = BCP_ACTIVITY_GROUPS.filter((item) => item.value !== 'settings')
const filterParams = computed(() => ({
  q: debouncedSearch.value || undefined,
  group: group.value === 'all' ? undefined : group.value,
  from: dateFrom.value || undefined,
  to: dateTo.value || undefined,
}))

const activity = useBcpPlanActivity(
  () => props.planId,
  computed(() => ({
    ...filterParams.value,
    page: page.value,
    per_page: perPage.value,
  })),
)

const total = computed(() => activity.data.value?.total ?? 0)
watch(total, (count) => emit('total', count), { immediate: true })

const hasFilters = computed(() => Boolean(debouncedSearch.value || group.value !== 'all' || dateFrom.value || dateTo.value))
function clearFilters() {
  search.value = ''
  debouncedSearch.value = ''
  group.value = 'all'
  dateFrom.value = ''
  dateTo.value = ''
  page.value = 1
}

const exportUrl = computed(() => bcpPlanActivityExportUrl(props.planId, filterParams.value, 'xlsx'))
const pdfExportUrl = computed(() => bcpPlanActivityExportUrl(props.planId, filterParams.value, 'pdf'))

const TONE_CLASS: Record<string, string> = {
  primary: 'text-primary',
  success: 'text-success',
  error: 'text-error',
  warning: 'text-warning',
  info: 'text-info',
  neutral: 'text-muted',
}
const SYSTEM_EVENTS = new Set([
  'bcp.approval_escalated',
  'bcp.renewal_notice',
  'bcp.invalidated',
])
function actorName(row: AuditEvent) {
  if (row.actor) return row.actor
  if (SYSTEM_EVENTS.has(row.event) || row.detail?.auto === true) return 'BCM Tools'
  return row.username || 'System'
}

const columns: TableColumn<AuditEvent>[] = [
  { accessorKey: 'created_at', header: 'When' },
  { id: 'event', header: 'Activity' },
  { accessorKey: 'actor', header: 'By' },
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
            Full lifecycle trail of edits, sign-offs, reminders, and exports for this BCP.
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <div
            class="inline-flex rounded-lg border border-default bg-elevated/40 p-0.5"
            role="group"
            aria-label="History view mode"
          >
            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition"
              :class="viewMode === 'steps' ? 'bg-default text-highlighted shadow-xs' : 'text-muted hover:text-highlighted'"
              :aria-pressed="viewMode === 'steps'"
              @click="viewMode = 'steps'"
            >
              <UIcon
                name="i-lucide-history"
                class="size-3.5 shrink-0"
              />
              Steps
            </button>
            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition"
              :class="viewMode === 'table' ? 'bg-default text-highlighted shadow-xs' : 'text-muted hover:text-highlighted'"
              :aria-pressed="viewMode === 'table'"
              @click="viewMode = 'table'"
            >
              <UIcon
                name="i-lucide-table-2"
                class="size-3.5 shrink-0"
              />
              Table
            </button>
          </div>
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
          aria-label="Search BCP activity history"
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
      {{ hasFilters ? 'No activity matches the selected filters.' : 'No activity recorded for this BCP yet.' }}
    </p>

    <div
      v-else-if="viewMode === 'steps'"
      class="px-5 py-5"
    >
      <ol class="relative ms-3 space-y-3 border-s border-default ps-6">
        <li
          v-for="row in activity.data.value.items"
          :key="row.id"
          class="relative"
        >
          <span class="absolute -start-9 top-3 flex size-6 items-center justify-center rounded-full bg-default ring-1 ring-default">
            <UIcon
              :name="bcpActivity(row.event).icon"
              class="size-3.5"
              :class="TONE_CLASS[bcpActivity(row.event).tone] ?? 'text-muted'"
            />
          </span>
          <div class="rounded-lg border border-default/70 bg-default px-4 py-3">
            <div class="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <p class="text-sm font-medium text-highlighted">
                {{ bcpActivity(row.event).label }}
              </p>
              <div class="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted sm:text-right">
                <span class="font-medium text-default">{{ actorName(row) }}</span>
                <span v-if="row.created_at">· {{ formatDateTime(row.created_at) }}</span>
              </div>
            </div>
            <p
              v-if="bcpActivityDetail(row)"
              class="mt-2 rounded-md bg-elevated/60 px-3 py-1.5 text-xs text-default"
            >
              {{ bcpActivityDetail(row) }}
            </p>
          </div>
        </li>
      </ol>
    </div>

    <UTable
      v-else
      :data="activity.data.value.items"
      :columns="columns"
      :caption="`Audit and activity history of ${refNo || 'this BCP'}`"
      role="region"
      :aria-label="`Audit and activity history of ${refNo || 'this BCP'}`"
      tabindex="0"
      :loading="activity.status.value === 'pending'"
      :ui="{ th: 'first:ps-4 last:pe-4 whitespace-nowrap', td: 'first:ps-4 last:pe-4 align-top' }"
    >
      <template #created_at-cell="{ row }">
        <span class="whitespace-nowrap">{{ formatDateTime(row.original.created_at) || '—' }}</span>
      </template>
      <template #event-cell="{ row }">
        <p class="flex items-center gap-1.5 font-medium text-highlighted">
          <UIcon
            :name="bcpActivity(row.original.event).icon"
            class="size-4 shrink-0"
            :class="TONE_CLASS[bcpActivity(row.original.event).tone] ?? 'text-muted'"
          />
          <span>{{ bcpActivity(row.original.event).label }}</span>
        </p>
        <p
          v-if="bcpActivityDetail(row.original)"
          class="mt-0.5 max-w-xl text-xs text-muted"
        >
          {{ bcpActivityDetail(row.original) }}
        </p>
      </template>
      <template #actor-cell="{ row }">
        <span>{{ actorName(row.original) }}</span>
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
      label="BCP activity history"
    />
  </UCard>
</template>

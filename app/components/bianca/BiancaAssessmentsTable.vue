<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { BiaMonitorAssessmentRow } from '~/composables/useBiaWorkflow'

const props = withDefaults(defineProps<{
  rows: BiaMonitorAssessmentRow[]
  pickedIds: Set<number>
  loading?: boolean
  canManage?: boolean
  emptyText?: string
}>(), {
  loading: false,
  canManage: false,
  emptyText: 'No BIA matches these filters.',
})

const emit = defineEmits<{
  'pick': [row: BiaMonitorAssessmentRow, value: boolean | 'indeterminate']
  'pick-all': [rows: BiaMonitorAssessmentRow[], value: boolean | 'indeterminate']
  'cancel': [row: BiaMonitorAssessmentRow]
}>()

const { header: sortable, isSorted, sorting } = useTableSort([
  'functions',
  'approved_at',
  'renewal_date',
], { ariaSort: true })

const REF = 'min-w-36'
const NAME = 'min-w-44'
const ORG = 'min-w-36'
const PERSON = 'min-w-36'
const DATE = 'min-w-32'

function col(id: string, label: string, cls = '', sortKey?: string, end = false): TableColumn<BiaMonitorAssessmentRow> {
  return {
    id,
    header: sortKey ? sortable(label, sortKey, end) : label,
    enableSorting: sortKey ? isSorted(sortKey) : false,
    meta: { class: { th: end ? `${cls} text-right` : cls, td: end ? `${cls} text-right` : cls } },
  }
}

const columns = computed<TableColumn<BiaMonitorAssessmentRow>[]>(() => [
  { id: 'select', header: '', meta: { class: { th: 'w-0', td: 'w-0' } } },
  col('ref_no', 'BIA ref. no.', REF, 'ref_no'),
  col('group', 'Group', NAME, 'group'),
  col('status', 'BIA status', 'min-w-40', 'status'),
  col('directorate', 'Directorate', ORG, 'directorate'),
  col('sub_directorate', 'Sub directorate', ORG, 'sub_directorate'),
  col('category', 'Highest category', 'min-w-32', 'category'),
  col('shortest_mtd', 'Shortest MTD', 'min-w-28', 'shortest_mtd'),
  col('functions', 'Functions', 'min-w-24', 'functions', true),
  col('approved_at', 'Approved date', DATE, 'approved_at'),
  col('renewal_date', 'Renewal date', DATE, 'renewal_date'),
  col('assessor', 'Assessor', PERSON, 'assessor'),
  ...(props.canManage ? [{ id: 'actions', header: '' }] : []),
])

const allState = computed<boolean | 'indeterminate'>(() => {
  if (!props.rows.length) return false
  const ticked = props.rows.filter((row) => props.pickedIds.has(row.id)).length
  if (!ticked) return false
  return ticked === props.rows.length ? true : 'indeterminate'
})

function daysHint(row: BiaMonitorAssessmentRow): string | null {
  if (row.days_left == null) return null
  if (row.days_left < 0) return `${Math.abs(row.days_left)} ${Math.abs(row.days_left) === 1 ? 'day' : 'days'} overdue`
  if (row.days_left === 0) return 'Due today'
  return `${row.days_left} ${row.days_left === 1 ? 'day' : 'days'} left`
}

function detailBadgeKey(row: BiaMonitorAssessmentRow) {
  return row.status_detail && row.status_detail in biaStatusDetail
    ? row.status_detail as keyof typeof biaStatusDetail
    : null
}
</script>

<template>
  <UTable
    :data="rows"
    :columns="columns"
    :sorting="sorting"
    :sorting-options="SERVER_SORTING"
    caption="All BIAs"
    role="region"
    aria-label="All BIAs"
    tabindex="0"
    :loading="loading"
    :ui="{ th: 'first:ps-4 last:pe-4 whitespace-nowrap', td: 'first:ps-4 last:pe-4 align-top' }"
  >
    <template #select-header>
      <UCheckbox
        :model-value="allState"
        aria-label="Select all BIAs on this page"
        @update:model-value="emit('pick-all', rows, $event)"
      />
    </template>

    <template #select-cell="{ row }">
      <UCheckbox
        :model-value="pickedIds.has(row.original.id)"
        :aria-label="`Select ${row.original.ref_no ?? `#${row.original.id}`}`"
        @update:model-value="emit('pick', row.original, $event)"
      />
    </template>

    <template #ref_no-cell="{ row }">
      <NuxtLink
        :to="{ path: `/bianca/monitoring/${row.original.id}`, query: { from: 'assessments' } }"
        class="font-mono text-xs font-medium text-primary hover:underline"
      >
        {{ row.original.ref_no ?? `#${row.original.id}` }}
      </NuxtLink>
      <p class="mt-0.5 text-xs text-muted">
        {{ biaReasonLabel(row.original.reason) || '—' }}
      </p>
    </template>

    <template #group-cell="{ row }">
      <p class="font-medium text-highlighted">
        {{ row.original.group.name }}
      </p>
      <p
        v-if="row.original.group.code"
        class="font-mono text-xs text-muted"
      >
        {{ row.original.group.code }}
      </p>
    </template>

    <template #status-cell="{ row }">
      <NuxtLink
        :to="{ path: `/bianca/monitoring/${row.original.id}`, query: { from: 'assessments' } }"
        class="inline-block hover:underline"
      >
        <StatusBadge
          v-if="detailBadgeKey(row.original)"
          :scale="biaStatusDetail"
          :value="detailBadgeKey(row.original)!"
          size="sm"
        />
        <StatusBadge
          v-else-if="row.original.status_group"
          :scale="biaStatusGroup"
          :value="row.original.status_group"
          size="sm"
        />
        <span
          v-else
          class="text-muted"
        >{{ row.original.status_detail_label || '—' }}</span>
      </NuxtLink>
      <p
        v-if="row.original.current_step_title"
        class="mt-1 text-xs text-muted"
      >
        {{ row.original.current_step_title }}
      </p>
      <p
        v-else-if="daysHint(row.original)"
        class="mt-1 text-xs"
        :class="row.original.days_left != null && row.original.days_left < 0 ? 'text-error' : row.original.days_left != null && row.original.days_left <= 30 ? 'text-warning' : 'text-muted'"
      >
        {{ daysHint(row.original) }}
      </p>
    </template>

    <template #directorate-cell="{ row }">
      <span :class="row.original.group.directorate ? '' : 'text-muted'">{{ row.original.group.directorate || '—' }}</span>
    </template>

    <template #sub_directorate-cell="{ row }">
      <span :class="row.original.group.sub_directorate ? '' : 'text-muted'">{{ row.original.group.sub_directorate || '—' }}</span>
    </template>

    <template #category-cell="{ row }">
      <StatusBadge
        v-if="row.original.highest_category"
        :scale="biaCategory"
        :value="row.original.highest_category"
        size="sm"
      />
      <span
        v-else
        class="text-muted"
      >Not rated</span>
    </template>

    <template #shortest_mtd-cell="{ row }">
      <span :class="row.original.shortest_mtd ? '' : 'text-muted'">{{ row.original.shortest_mtd || '—' }}</span>
    </template>

    <template #functions-cell="{ row }">
      <span class="tabular-nums">{{ row.original.function_count }}</span>
    </template>

    <template #approved_at-cell="{ row }">
      {{ formatDate(row.original.approved_at) || '—' }}
    </template>

    <template #renewal_date-cell="{ row }">
      {{ formatDate(row.original.renewal_date) || '—' }}
    </template>

    <template #assessor-cell="{ row }">
      <p class="max-w-56 truncate">
        {{ row.original.assessor || '—' }}
      </p>
    </template>

    <template #actions-cell="{ row }">
      <UButton
        v-if="canManage && row.original.can_cancel && row.original.raw_status !== 'cancelled'"
        color="error"
        variant="ghost"
        size="xs"
        icon="i-lucide-ban"
        label="Cancel"
        @click="emit('cancel', row.original)"
      />
    </template>

    <template #empty>
      <p class="py-6 text-center text-sm text-muted">
        {{ emptyText }}
      </p>
    </template>
  </UTable>
</template>

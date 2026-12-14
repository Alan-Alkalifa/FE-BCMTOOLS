<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import {
  ORGANIZATION_PATH,
  organizationChangeKinds,
  organizationChangeSources,
  organizationOrigins,
  organizationPathLabel,
  type OrganizationChange,
  type OrganizationOrigin,
  type OrganizationPath,
  type UnitLevel,
} from '~/utils/bianca-organization'

export interface BiancaOrganizationUnitInfo {
  directorate: string | null
  sub_directorate: string | null
  org_group: string | null
  code: string | null
  origin: string | null
  description?: string | null
  is_active: boolean
  exists: boolean
  path_changed: boolean
}

const props = withDefaults(defineProps<{
  status?: string | null
  invalidReason?: string | null
  needsUpdate?: boolean
  needsUpdateReason?: string | null
  canStartUpdate?: boolean
  startingUpdate?: boolean
  updateDraft?: { id: number, ref_no?: string | null, status: string } | null
  recordedGroup: {
    directorate?: string | null
    sub_directorate?: string | null
    name?: string | null
    code?: string | null
  }
  organizationUnit?: BiancaOrganizationUnitInfo | null
  orgChanges?: OrganizationChange[] | null
  canManageOrganization?: boolean
  spacingClass?: string
}>(), {
  status: null,
  invalidReason: null,
  needsUpdate: false,
  needsUpdateReason: null,
  canStartUpdate: false,
  startingUpdate: false,
  updateDraft: null,
  organizationUnit: null,
  orgChanges: () => [],
  canManageOrganization: false,
  spacingClass: 'mt-3 space-y-3.5',
})

const emit = defineEmits<{
  'start-update': []
}>()

const DETAIL_CARD_UI = { header: 'px-3.5 py-2.5 sm:px-4', body: 'p-3.5 sm:p-4' }
const TABLE_CARD_UI = { header: 'px-3.5 py-2.5 sm:px-4', body: 'p-0 sm:p-0' }
const COMPACT_UTABLE_UI = {
  th: 'first:ps-3.5 last:pe-3.5 px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wide whitespace-nowrap',
  td: 'first:ps-3.5 last:pe-3.5 px-2.5 py-2 text-xs align-top',
}

const orgChangeColumns: TableColumn<OrganizationChange>[] = [
  { accessorKey: 'kind', header: 'Type', meta: { class: { th: 'w-28', td: 'w-28 whitespace-nowrap' } } },
  { accessorKey: 'level', header: 'Level', meta: { class: { th: 'w-32', td: 'w-32 whitespace-nowrap' } } },
  { accessorKey: 'previous', header: 'Before' },
  { accessorKey: 'current', header: 'After' },
  { accessorKey: 'effective_date', header: 'Effective date', meta: { class: { th: 'w-32', td: 'w-32 whitespace-nowrap' } } },
  { accessorKey: 'reference', header: 'Reference & note' },
  { accessorKey: 'source', header: 'Source', meta: { class: { th: 'w-24', td: 'w-24 whitespace-nowrap' } } },
  { accessorKey: 'recorded_by', header: 'Recorded by', meta: { class: { th: 'w-44', td: 'w-44 whitespace-nowrap' } } },
]

const ORG_LEVEL_LABELS: Record<UnitLevel, string> = {
  directorate: 'Directorate',
  sub_directorate: 'Sub directorate',
  org_group: 'Group',
}

const isFinalStatus = computed(() => props.status === 'approved' || props.status === 'final')

const recordedPathLabel = computed(() =>
  [props.recordedGroup.directorate, props.recordedGroup.sub_directorate, props.recordedGroup.name]
    .filter((part) => part && part !== '—')
    .join(' › ') || '—',
)

const changeRows = computed(() => props.orgChanges ?? [])

function orgLevelLabel(level: UnitLevel) {
  return ORG_LEVEL_LABELS[level] ?? level
}

function orgOriginLabel(origin: string | null | undefined) {
  if (!origin) return null
  return organizationOrigins[origin as OrganizationOrigin] ?? origin
}

function orgPathSegments(path: Partial<OrganizationPath> | null | undefined): Array<{ level: UnitLevel, name: string }> {
  if (!path) return []
  const items: Array<{ level: UnitLevel, name: string }> = []
  if (path.directorate) items.push({ level: 'directorate', name: path.directorate })
  if (path.sub_directorate) items.push({ level: 'sub_directorate', name: path.sub_directorate })
  if (path.org_group) items.push({ level: 'org_group', name: path.org_group })
  return items
}

function orgUnitPathLabel(unit: { directorate?: string | null, sub_directorate?: string | null, org_group?: string | null } | null | undefined) {
  if (!unit) return ''
  return organizationPathLabel({
    directorate: unit.directorate ?? undefined,
    sub_directorate: unit.sub_directorate ?? undefined,
    org_group: unit.org_group ?? undefined,
  })
}

function updateDraftTo(draft: { id: number, status: string }) {
  return draft.status === 'draft' ? biaPath('manage', draft.id) : `/bianca/monitoring/${draft.id}`
}
</script>

<template>
  <div :class="spacingClass">
    <UAlert
      v-if="status === 'cancelled'"
      color="neutral"
      variant="subtle"
      icon="i-lucide-ban"
      title="Assessment cancelled due to organization unit closure"
      :description="invalidReason || 'This Group was closed in Master Data before this BIA was finalised; it stays read-only for reference.'"
    />
    <UAlert
      v-else-if="needsUpdate"
      color="warning"
      variant="subtle"
      icon="i-lucide-refresh-cw"
      :title="isFinalStatus ? 'Final BIA flagged as Need Update' : 'BIA flagged as Need Update'"
      :description="needsUpdateReason || (isFinalStatus
        ? 'Organization or unit details changed after approval. Create an update draft using the latest Master Data path; this Final BIA stays active until approved.'
        : 'Organization or unit details changed while this BIA is open. Review and align unit details as needed.')"
    >
      <template
        v-if="isFinalStatus && (canStartUpdate || updateDraft)"
        #actions
      >
        <UButton
          v-if="canStartUpdate"
          color="warning"
          variant="solid"
          size="xs"
          icon="i-lucide-refresh-cw"
          label="Update BIA"
          :loading="startingUpdate"
          :disabled="startingUpdate"
          @click="emit('start-update')"
        />
        <UButton
          v-else-if="updateDraft"
          :to="updateDraftTo(updateDraft)"
          color="warning"
          variant="outline"
          size="xs"
          icon="i-lucide-arrow-up-right"
          :label="`Open ${updateDraft.ref_no || `#${updateDraft.id}`}`"
        />
      </template>
    </UAlert>
    <UAlert
      v-else-if="organizationUnit?.path_changed"
      color="warning"
      variant="subtle"
      icon="i-lucide-git-compare-arrows"
      title="Organization path updated after this BIA was recorded"
      :description="`In Master Data, this unit is now located at ${orgUnitPathLabel(organizationUnit)}. The BIA retains its recorded Group path for auditability.`"
    />
    <UAlert
      v-else-if="organizationUnit && !organizationUnit.is_active"
      color="warning"
      variant="subtle"
      icon="i-lucide-archive-x"
      title="Group is inactive in Organization Master Data"
      description="This Group or one of its parent units has been closed or deactivated in Master Data."
    />

    <UCard :ui="DETAIL_CARD_UI">
      <template #header>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-sm font-semibold text-highlighted">
              Organization hierarchy &amp; Master Data status
            </h2>
            <p class="text-xs text-muted">
              Recorded BIA Group path compared against the active organization structure.
            </p>
          </div>
          <UButton
            v-if="canManageOrganization"
            :to="ORGANIZATION_PATH"
            color="neutral"
            variant="outline"
            size="xs"
            icon="i-lucide-external-link"
            label="Open Organization"
          />
        </div>
      </template>

      <dl class="divide-y divide-default text-xs sm:text-[13px]">
        <div class="grid grid-cols-3 gap-3 py-2">
          <dt class="text-muted">
            Recorded in BIA
          </dt>
          <dd class="col-span-2 space-y-0.5">
            <p class="font-medium text-highlighted">
              {{ recordedPathLabel }}
            </p>
            <p
              v-if="recordedGroup.code && recordedGroup.code !== '—'"
              class="text-xs text-muted"
            >
              Code: {{ recordedGroup.code }}
            </p>
          </dd>
        </div>
        <div class="grid grid-cols-3 gap-3 py-2">
          <dt class="text-muted">
            Current Master Data
          </dt>
          <dd class="col-span-2 space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <UBadge
                v-if="!organizationUnit || !organizationUnit.exists"
                color="neutral"
                variant="subtle"
                size="xs"
                label="Not in Master Data"
              />
              <UBadge
                v-else-if="!organizationUnit.is_active"
                color="error"
                variant="subtle"
                size="xs"
                label="Closed / Inactive"
              />
              <UBadge
                v-else-if="organizationUnit.path_changed"
                color="warning"
                variant="subtle"
                size="xs"
                label="Moved / Renamed"
              />
              <UBadge
                v-else
                color="success"
                variant="subtle"
                size="xs"
                label="Active · Matches BIA"
              />
              <span
                v-if="organizationUnit?.exists"
                class="font-medium text-highlighted"
              >
                {{ orgUnitPathLabel(organizationUnit) }}
              </span>
            </div>
            <p
              v-if="organizationUnit && (organizationUnit.code || organizationUnit.origin)"
              class="text-xs text-muted"
            >
              <template v-if="organizationUnit.code">
                Code: {{ organizationUnit.code }}
              </template>
              <template v-if="organizationUnit.code && organizationUnit.origin">
                ·
              </template>
              <template v-if="organizationUnit.origin">
                Source: {{ orgOriginLabel(organizationUnit.origin) }}
              </template>
            </p>
          </dd>
        </div>
        <div
          v-if="invalidReason"
          class="grid grid-cols-3 gap-3 py-2"
        >
          <dt class="text-muted">
            Cancellation reason
          </dt>
          <dd class="col-span-2 font-medium text-default">
            {{ invalidReason }}
          </dd>
        </div>
      </dl>
    </UCard>

    <UCard :ui="TABLE_CARD_UI">
      <template #header>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div class="flex items-center gap-2">
              <h2 class="text-sm font-semibold text-highlighted">
                Organization change log
              </h2>
              <UBadge
                v-if="changeRows.length"
                color="neutral"
                variant="subtle"
                size="xs"
                :label="String(changeRows.length)"
              />
            </div>
            <p class="text-xs text-muted">
              Renames, moves, additions, and closures recorded for this Group and its parent Directorate / Sub Directorate.
            </p>
          </div>
        </div>
      </template>

      <div
        v-if="!changeRows.length"
        class="px-4 py-8 text-center text-sm text-muted"
      >
        No organization structure changes recorded for this unit or its parent hierarchy.
      </div>
      <UTable
        v-else
        :data="changeRows"
        :columns="orgChangeColumns"
        :ui="COMPACT_UTABLE_UI"
      >
        <template #kind-cell="{ row }">
          <StatusBadge
            :value="row.original.kind"
            :scale="organizationChangeKinds"
          />
        </template>
        <template #level-cell="{ row }">
          <span class="text-xs font-medium text-highlighted">
            {{ orgLevelLabel(row.original.level) }}
          </span>
        </template>
        <template #previous-cell="{ row }">
          <div
            v-if="orgPathSegments(row.original.previous).length"
            class="flex flex-wrap items-center gap-1 text-xs"
          >
            <template
              v-for="(seg, idx) in orgPathSegments(row.original.previous)"
              :key="seg.level"
            >
              <span
                v-if="idx > 0"
                class="text-muted"
              >›</span>
              <span
                :class="seg.level === row.original.level
                  ? 'font-medium text-highlighted underline decoration-error/60 underline-offset-2'
                  : 'text-muted'"
              >
                {{ seg.name }}
              </span>
            </template>
          </div>
          <span
            v-else
            class="text-xs text-muted"
          >—</span>
        </template>
        <template #current-cell="{ row }">
          <div
            v-if="orgPathSegments(row.original.current).length"
            class="flex flex-wrap items-center gap-1 text-xs"
          >
            <template
              v-for="(seg, idx) in orgPathSegments(row.original.current)"
              :key="seg.level"
            >
              <span
                v-if="idx > 0"
                class="text-muted"
              >›</span>
              <span
                :class="seg.level === row.original.level
                  ? 'font-medium text-highlighted underline decoration-success/60 underline-offset-2'
                  : 'text-muted'"
              >
                {{ seg.name }}
              </span>
            </template>
          </div>
          <span
            v-else
            class="text-xs text-muted"
          >—</span>
        </template>
        <template #effective_date-cell="{ row }">
          <span class="text-xs tabular-nums">
            {{ row.original.effective_date ? formatDate(row.original.effective_date) : '—' }}
          </span>
        </template>
        <template #reference-cell="{ row }">
          <div class="space-y-0.5 text-xs">
            <p
              v-if="row.original.reference"
              class="font-medium text-highlighted"
            >
              {{ row.original.reference }}
            </p>
            <p
              v-if="row.original.note"
              class="whitespace-pre-line text-muted"
            >
              {{ row.original.note }}
            </p>
            <span
              v-if="!row.original.reference && !row.original.note"
              class="text-muted"
            >—</span>
          </div>
        </template>
        <template #source-cell="{ row }">
          <UBadge
            color="neutral"
            variant="subtle"
            size="xs"
            :label="organizationChangeSources[row.original.source] ?? row.original.source"
          />
        </template>
        <template #recorded_by-cell="{ row }">
          <div class="space-y-0.5 text-xs">
            <p class="text-highlighted">
              {{ row.original.recorded_by?.name || 'System' }}
            </p>
            <p
              v-if="row.original.recorded_at"
              class="text-[11px] text-muted tabular-nums"
            >
              {{ formatDateTime(row.original.recorded_at) }}
            </p>
          </div>
        </template>
      </UTable>
    </UCard>

    <slot />
  </div>
</template>

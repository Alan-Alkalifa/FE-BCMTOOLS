<script setup lang="ts">
import type { DropdownMenuItem, TableColumn } from '@nuxt/ui'
import type { OrganizationImportPreview, OrganizationPath, OrganizationPreviewKind, OrganizationPreviewRow } from '~/utils/bianca-organization'
import OrganizationPathCell from '~/components/bianca/OrganizationPathCell.vue'
import { ORGANIZATION_PATH, organizationEndpoint, organizationImportSources, organizationImportStatuses, organizationLevels, organizationPathColumns, organizationPathLabel, organizationPreviewKinds } from '~/utils/bianca-organization'

/**
 * Administration › Organization structure › an HR (later LDAP) import: what the unit list would
 * change, row by row. Every row is applied unless unchecked; a stale row (the file is older than
 * the structure) never is. A closed and a new unit can be joined into one rename or move, so the
 * unit keeps its details and history. Confirm and Discard need `masterdata.organization.manage`.
 */
definePageMeta({ permission: ['masterdata.access', 'masterdata.organization.manage'] })
const { can } = useAuth()
const manage = computed(() => can('masterdata.organization.manage'))
const route = useRoute()
const confirm = useConfirm()
const toast = useToast()
const orgRevision = useBiancaOrgRevision()

const url = computed(() => `${organizationEndpoint}/imports/${route.params.id}`)
const { data, error, status } = useFetch<OrganizationImportPreview>(url)
const imp = computed(() => data.value)
const open = computed(() => imp.value?.status === 'preview')
const editable = computed(() => open.value && manage.value)
const title = computed(() => (imp.value ? `${organizationImportSources[imp.value.source] ?? 'HR'} import · ${imp.value.file_name}` : 'Import'))

// --- what to apply ---------------------------------------------------------------------------

const unchecked = ref(new Set<string>())
/** closed row key → new row key */
const pairs = ref(new Map<string, string>())
watch(() => imp.value?.id, () => {
  unchecked.value = new Set()
  pairs.value = new Map()
})

const rows = computed(() => imp.value?.rows ?? [])
const byKey = computed(() => new Map(rows.value.map((row) => [row.key, row])))
const pairedNew = computed(() => new Set(pairs.value.values()))
/** The new rows a pair took in are not listed on their own. */
const shown = computed(() => rows.value.filter((row) => !pairedNew.value.has(row.key)))
const applicable = computed(() => shown.value.filter((row) => row.kind !== 'stale'))
const checked = (row: OrganizationPreviewRow) => row.kind !== 'stale' && !unchecked.value.has(row.key)
const checkedCount = computed(() => applicable.value.filter(checked).length)
const allState = computed<boolean | 'indeterminate'>(() => (checkedCount.value === 0 ? false : checkedCount.value === applicable.value.length ? true : 'indeterminate'))

function toggle(row: OrganizationPreviewRow, value: boolean | 'indeterminate') {
  const next = new Set(unchecked.value)
  if (value === true) next.delete(row.key)
  else next.add(row.key)
  unchecked.value = next
}
function toggleAll(value: boolean | 'indeterminate') {
  unchecked.value = value === true ? new Set() : new Set(applicable.value.map((row) => row.key))
}

function unitOf(row: OrganizationPreviewRow): OrganizationPath {
  return row.previous.directorate ? row.previous : row.current
}
function kindLabel(kind: OrganizationPreviewKind) {
  return organizationPreviewKinds[kind]?.label ?? kind
}
function rowName(row: OrganizationPreviewRow) {
  return `${kindLabel(row.kind)} ${organizationPathLabel(unitOf(row))}`
}
function parentKey(path: OrganizationPath, level: OrganizationPreviewRow['level']) {
  const size = organizationLevels.findIndex((item) => item.value === level)
  return [path.directorate, path.sub_directorate, path.org_group].slice(0, size).map((part) => part.trim().toLowerCase()).join('\u0000')
}

/** The new rows a closed one can be joined with: same level, not taken by another pair. The
 * backend's suggestion comes first. */
function candidates(row: OrganizationPreviewRow) {
  return rows.value
    .filter((other) => other.kind === 'new' && other.level === row.level && (!pairedNew.value.has(other.key) || pairs.value.get(row.key) === other.key))
    .sort((a, b) => Number(b.key === row.suggested_pair) - Number(a.key === row.suggested_pair))
}
function pairItems(row: OrganizationPreviewRow): DropdownMenuItem[] {
  return candidates(row).map((other) => ({
    label: organizationPathLabel(other.current),
    description: other.key === row.suggested_pair ? 'Suggested' : undefined,
    icon: 'i-lucide-link',
    onSelect: () => pair(row, other),
  }))
}
function pair(row: OrganizationPreviewRow, other: OrganizationPreviewRow) {
  const next = new Map(pairs.value)
  next.set(row.key, other.key)
  pairs.value = next
  toggle(row, true)
}
function unpair(row: OrganizationPreviewRow) {
  const next = new Map(pairs.value)
  next.delete(row.key)
  pairs.value = next
}
function partner(row: OrganizationPreviewRow) {
  const key = pairs.value.get(row.key)
  return key ? byKey.value.get(key) : undefined
}
function pairedText(row: OrganizationPreviewRow) {
  const other = partner(row)
  if (!other) return ''
  const verb = parentKey(row.previous, row.level) === parentKey(other.current, other.level) ? 'Renamed' : 'Moved'
  return `${verb} to ${organizationPathLabel(other.current)}`
}
const PAST: Record<string, string> = { rename: 'renamed', move: 'moved', closed: 'closed' }
function staleText(row: OrganizationPreviewRow) {
  const stale = row.stale
  if (!stale) return ''
  const reference = stale.reference ? ` (${stale.reference})` : ''
  const now = stale.system ? ` The structure has ${organizationPathLabel(stale.system)}.` : ''
  return `Older than the structure: ${PAST[stale.kind] ?? stale.kind} on ${formatDate(stale.effective_date)}${reference}.${now}`
}

// --- table -----------------------------------------------------------------------------------

const columns: TableColumn<OrganizationPreviewRow>[] = [
  { id: 'apply', header: '', meta: { class: { th: 'w-10', td: 'w-10' } } },
  { accessorKey: 'kind', header: 'Type', meta: { class: { th: 'min-w-44', td: 'min-w-44' } } },
  ...organizationPathColumns,
  { id: 'bia_impact', header: 'BIA impact', meta: { class: { th: 'min-w-36', td: 'min-w-36' } } },
  { id: 'actions', header: '', meta: { class: { td: 'w-44 text-end' } } },
]
const perPage = useRowsPerPage()
const page = computed(() => Math.min(Math.max(1, Math.floor(Number(route.query.page)) || 1), Math.max(1, Math.ceil(shown.value.length / perPage.value))))
const pageRows = computed(() => shown.value.slice((page.value - 1) * perPage.value, page.value * perPage.value))
function pageTo(next: number) {
  return { query: { ...route.query, page: next > 1 ? next : undefined } }
}

const COUNTED = ['new', 'closed', 'rename', 'move', 'code', 'stale'] as const
const cards = computed(() => [
  ...COUNTED.map((kind) => ({ key: kind, label: organizationPreviewKinds[kind].label, icon: organizationPreviewKinds[kind].icon, value: imp.value?.counts?.[kind] ?? 0, tone: kind === 'stale' || kind === 'closed' ? 'warning' as const : 'neutral' as const })),
  { key: 'unchanged', label: 'Unchanged', icon: 'i-lucide-equal', value: imp.value?.counts?.unchanged ?? 0, tone: 'neutral' as const },
])

// --- actions ---------------------------------------------------------------------------------

const busy = ref(false)
const failure = ref('')
async function act(action: 'confirm' | 'discard') {
  if (!imp.value || busy.value) return
  const ok = action === 'confirm'
    ? await confirm({
        title: 'Confirm this import?',
        description: `${checkedCount.value} change${checkedCount.value === 1 ? '' : 's'} will be applied to the structure and recorded in the change history with effective date ${formatDate(imp.value.effective_date)}.`,
        confirmLabel: 'Confirm',
      })
    : await confirm({
        title: 'Discard this import?',
        description: 'The structure does not change. The file stays in the Imports list.',
        confirmLabel: 'Discard',
        destructive: true,
      })
  if (!ok) return
  busy.value = true
  failure.value = ''
  try {
    const body = action === 'confirm'
      ? {
          skip: applicable.value.filter((row) => !checked(row)).map((row) => row.key),
          pairs: [...pairs.value].map(([closed, other]) => ({ closed, new: other })),
        }
      : undefined
    data.value = await $fetch<OrganizationImportPreview>(`${url.value}/${action}`, { method: 'POST', body })
    if (action === 'confirm') orgRevision.value++
    toast.add({ title: action === 'confirm' ? 'Import confirmed' : 'Import discarded', color: 'success', icon: 'i-lucide-circle-check' })
  } catch (problem) {
    // 409 (handled already, or the structure changed after the preview) reads as it is.
    failure.value = adminErrorText(problem)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <AppPage
    :title="title"
    icon="i-lucide-file-up"
    description="What the unit list changes in the organization structure. Uncheck what should not be applied."
    :crumbs="[{ label: 'Administration' }, { label: 'Organization structure', to: ORGANIZATION_PATH }, { label: 'Imports', to: `${ORGANIZATION_PATH}?tab=imports` }]"
  >
    <template #actions>
      <UButton
        v-if="manage && imp"
        :to="`${url}/file`"
        external
        download
        color="neutral"
        variant="outline"
        icon="i-lucide-download"
        label="Download file"
      />
      <template v-if="editable">
        <UButton
          color="neutral"
          variant="outline"
          icon="i-lucide-x"
          label="Discard"
          :disabled="busy"
          @click="act('discard')"
        />
        <UButton
          icon="i-lucide-check"
          label="Confirm import"
          :loading="busy"
          :disabled="!checkedCount"
          @click="act('confirm')"
        />
      </template>
    </template>

    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Could not load the import"
      :description="adminErrorText(error)"
    />
    <template v-else-if="imp">
      <UAlert
        v-if="failure"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        :title="failure"
        aria-live="polite"
      />
      <UCard>
        <dl class="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt class="text-muted">
              Status
            </dt>
            <dd class="mt-1">
              <StatusBadge
                :scale="organizationImportStatuses"
                :value="imp.status"
                size="sm"
              />
            </dd>
          </div>
          <div>
            <dt class="text-muted">
              Effective date
            </dt>
            <dd class="mt-1 text-highlighted">
              {{ formatDate(imp.effective_date) }}
            </dd>
          </div>
          <div>
            <dt class="text-muted">
              Reference
            </dt>
            <dd class="mt-1 text-highlighted">
              {{ imp.reference || '—' }}
            </dd>
          </div>
          <div>
            <dt class="text-muted">
              Uploaded
            </dt>
            <dd class="mt-1 text-highlighted">
              {{ imp.uploaded_by?.name || '—' }}
              <span class="block text-xs text-muted">{{ formatDateTime(imp.uploaded_at) }}</span>
            </dd>
          </div>
        </dl>
      </UCard>
      <div class="grid gap-4 sm:grid-cols-3 xl:grid-cols-7">
        <KpiCard
          v-for="card in cards"
          :key="card.key"
          :label="card.label"
          :value="card.value"
          :icon="card.icon"
          :tone="card.tone"
        />
      </div>

      <UCard
        v-if="!open"
        :ui="{ body: 'flex flex-wrap items-center justify-between gap-2' }"
      >
        <p class="text-sm">
          {{ imp.status === 'confirmed' ? 'Confirmed' : 'Discarded' }} by {{ imp.confirmed_by?.name || 'someone' }}{{ imp.confirmed_at ? ` on ${formatDateTime(imp.confirmed_at)}` : '' }}.
          <template v-if="imp.status === 'confirmed'">
            {{ imp.counts?.applied ?? 0 }} change{{ imp.counts?.applied === 1 ? '' : 's' }} applied.
          </template>
        </p>
        <UButton
          v-if="imp.status === 'confirmed'"
          :to="`${ORGANIZATION_PATH}?tab=history`"
          color="neutral"
          variant="outline"
          icon="i-lucide-history"
          label="Open the change history"
        />
      </UCard>
      <UCard
        v-else
        :ui="{ body: 'p-0 sm:p-0' }"
      >
        <div class="flex flex-wrap items-center gap-3 border-b border-default p-4">
          <UCheckbox
            :model-value="allState"
            :disabled="!editable || !applicable.length"
            aria-label="Apply every row"
            @update:model-value="toggleAll"
          />
          <p class="text-sm text-muted">
            {{ checkedCount }} of {{ applicable.length }} change{{ applicable.length === 1 ? '' : 's' }} will be applied{{ pairs.size ? `, ${pairs.size} joined as a rename or move` : '' }}.
          </p>
        </div>
        <UTable
          :data="pageRows"
          :columns="columns"
          :loading="status === 'pending'"
          :ui="{ th: 'first:ps-4 last:pe-4 whitespace-nowrap', td: 'first:ps-4 last:pe-4 align-top' }"
        >
          <template #apply-cell="{ row }">
            <UCheckbox
              :model-value="checked(row.original)"
              :disabled="!editable || row.original.kind === 'stale'"
              :aria-label="`Apply: ${rowName(row.original)}`"
              @update:model-value="(value) => toggle(row.original, value)"
            />
          </template>
          <template #kind-cell="{ row }">
            <StatusBadge
              :scale="organizationPreviewKinds"
              :value="partner(row.original) ? (pairedText(row.original).startsWith('Renamed') ? 'rename' : 'move') : row.original.kind"
              size="sm"
            />
            <p
              v-if="partner(row.original)"
              class="mt-1 max-w-56 whitespace-normal text-xs text-muted"
            >
              {{ pairedText(row.original) }}
            </p>
            <p
              v-else-if="row.original.kind === 'stale'"
              class="mt-1 max-w-56 whitespace-normal text-xs text-muted"
            >
              {{ staleText(row.original) }}
            </p>
            <p
              v-else-if="row.original.kind === 'code'"
              class="mt-1 text-xs text-muted"
            >
              <span class="font-mono">{{ row.original.previous_code || '—' }}</span> → <span class="font-mono">{{ row.original.code }}</span>
            </p>
          </template>
          <template
            v-for="column in organizationPathColumns"
            :key="column.id"
            #[`${column.id}-cell`]="{ row }"
          >
            <OrganizationPathCell
              :change="partner(row.original) ? { ...row.original, current: partner(row.original)!.current } : row.original"
              :field="column.field"
              :side="column.side"
            />
          </template>
          <template #bia_impact-cell="{ row }">
            <span
              v-if="row.original.bia_impact === null"
              class="text-dimmed"
            >—</span>
            <span
              v-else-if="row.original.bia_impact"
              class="inline-flex items-center gap-1 text-warning"
            >
              <UIcon
                name="i-lucide-triangle-alert"
                class="size-4"
              />
              {{ row.original.bia_impact }} running BIA{{ row.original.bia_impact === 1 ? '' : 's' }}
            </span>
            <span
              v-else
              class="text-muted"
            >None</span>
          </template>
          <template #actions-cell="{ row }">
            <template v-if="editable && row.original.kind === 'closed'">
              <UButton
                v-if="partner(row.original)"
                color="neutral"
                variant="ghost"
                size="sm"
                icon="i-lucide-unlink"
                label="Unpair"
                :aria-label="`Unpair ${organizationPathLabel(row.original.previous)}`"
                @click="unpair(row.original)"
              />
              <UDropdownMenu
                v-else-if="candidates(row.original).length"
                :items="pairItems(row.original)"
                :content="{ align: 'end' }"
              >
                <UButton
                  color="neutral"
                  variant="outline"
                  size="sm"
                  icon="i-lucide-link"
                  trailing-icon="i-lucide-chevron-down"
                  label="Pair as rename"
                  :aria-label="`Pair ${organizationPathLabel(row.original.previous)} as a rename`"
                />
              </UDropdownMenu>
            </template>
          </template>
          <template #empty>
            <p class="py-6 text-center text-sm text-muted">
              The file matches the structure: nothing to change.
            </p>
          </template>
        </UTable>
        <TablePagination
          v-model:per-page="perPage"
          :page="page"
          page-sizes
          :total="shown.length"
          :to="pageTo"
          label="Import changes"
        />
      </UCard>
    </template>
  </AppPage>
</template>

<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { BiaDetailSection, BiaFunctionItem } from '~/composables/useBiaWorkflow'
import type { BiancaGapTab } from '~/components/bianca/BiancaGapSummary.vue'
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

definePageMeta({ permission: 'bianca.access' })

const route = useRoute()
const router = useRouter()
const { can } = useAuth()
const toast = useToast()
const confirm = useConfirm()
const id = computed(() => {
  const parsed = Number(route.params.id)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 0
})
const { data: detail, status, error, refresh } = useBiaAssessmentDetail(id)
const showSkeleton = useDelayedLoading(() => status.value === 'pending' && !detail.value)
const startingRenewal = ref(false)
async function startRenewal() {
  if (!detail.value || startingRenewal.value) return
  const ok = await confirm({
    title: 'Start annual renewal?',
    description: `Creates a new Draft BIA copied from ${detail.value.ref_no}, ready to review and submit in Manage.`,
    confirmLabel: 'Start renewal',
  })
  if (!ok) return
  startingRenewal.value = true
  try {
    const draft = await biancaApi.renew(detail.value.id)
    await refreshNuxtData()
    toast.add({
      title: 'Renewal draft created',
      description: `${draft.ref_no ?? `#${draft.id}`} is open in Manage.`,
      color: 'success',
      icon: 'i-lucide-file-plus-2',
    })
    await navigateTo(biaPath('manage', draft.id))
  } catch (err) {
    toast.add({
      title: 'Could not start renewal',
      description: apiErrorMessage(err),
      color: 'error',
      icon: 'i-lucide-circle-alert',
    })
  } finally {
    startingRenewal.value = false
  }
}

type DetailTab = 'sign' | 'ra' | 'functions' | 'organization' | 'appendix' | 'approval'
const FUNCTION_PARTS = ['impact', 'dependencies', 'recovery', 'timings'] as const
type FunctionPartTab = (typeof FUNCTION_PARTS)[number]
type FunctionCategoryFilter = 'all' | 'Business Critical' | 'Important' | 'Others'
type ImpactViewTab = 'summary' | 'loss' | 'scores' | 'reference'

const CATEGORY_FILTER_ITEMS: Array<{ label: string, value: FunctionCategoryFilter }> = [
  { label: 'All categories', value: 'all' },
  { label: 'Business Critical', value: 'Business Critical' },
  { label: 'Important', value: 'Important' },
  { label: 'Others', value: 'Others' },
]

const DETAIL_CARD_UI = { header: 'px-3.5 py-2.5 sm:px-4', body: 'p-3.5 sm:p-4' }
const TABLE_CARD_UI = { header: 'px-3.5 py-2.5 sm:px-4', body: 'p-0 sm:p-0' }
const COMPACT_UTABLE_UI = {
  th: 'first:ps-3.5 last:pe-3.5 px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wide whitespace-nowrap',
  td: 'first:ps-3.5 last:pe-3.5 px-2.5 py-2 text-xs align-top',
}

const fnSearch = ref('')
const fnCategory = ref<FunctionCategoryFilter>('all')
const impactView = ref<ImpactViewTab>('summary')
const impactIssuesOnly = ref(false)
type DepsViewTab = 'it' | 'non_it' | 'all'
const depsFilter = ref<'all' | 'issues'>('all')
const depsView = ref<DepsViewTab>('it')
const selectedDepSeqNo = ref<number | null>(null)
const recoveryIssuesOnly = ref(false)

const signFnPage = ref(1)
const signFnPerPage = ref(10)
const impactPage = ref(1)
const impactPerPage = ref(10)
const recoveryPage = ref(1)
const recoveryPerPage = ref(10)
const timingsPage = ref(1)
const timingsPerPage = ref(10)

const appendixSearch = ref('')
const appendixCategory = ref<FunctionCategoryFilter>('all')
const appendixPage = ref(1)
const appendixPerPage = ref(10)

const expandedTextCells = ref<Set<string>>(new Set())
const activeGapRow = ref<string | null>(null)
const activeGapCell = ref<string | null>(null)
let activeGapTimer: ReturnType<typeof setTimeout> | null = null

function isLongText(text: string | null | undefined) {
  return Boolean(text && (text.length > 140 || text.includes('\n')))
}

function isTextExpanded(key: string) {
  return expandedTextCells.value.has(key)
}

function toggleTextExpanded(key: string) {
  const next = new Set(expandedTextCells.value)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  expandedTextCells.value = next
}

function paginateList<T>(items: T[], page: number, perPage: number): T[] {
  const totalPages = Math.max(1, Math.ceil(items.length / perPage))
  const safePage = Math.min(Math.max(1, page), totalPages)
  const start = (safePage - 1) * perPage
  return items.slice(start, start + perPage)
}

const hasFnFilters = computed(() => Boolean(fnSearch.value.trim() || fnCategory.value !== 'all'))
function clearFnFilters() {
  fnSearch.value = ''
  fnCategory.value = 'all'
}

const hasAppendixFilters = computed(() => Boolean(appendixSearch.value.trim() || appendixCategory.value !== 'all'))
function clearAppendixFilters() {
  appendixSearch.value = ''
  appendixCategory.value = 'all'
}

function gapKey(...parts: Array<string | number | null | undefined>) {
  return parts
    .map((part) => String(part ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''))
    .filter(Boolean)
    .join('-')
}

function isGapTargetActive(key: string) {
  return activeGapRow.value === key || activeGapCell.value === key
}

function resolveGapTargets(gapTab: BiancaGapTab, message: string): { rowTarget: string | null, cellTarget: string | null, fallbackTarget: string | null } {
  if (gapTab === 'details') {
    return { rowTarget: 'details-ra', cellTarget: null, fallbackTarget: 'details-ra' }
  }

  const fnMatch = message.match(/^Function\s+(\d+)\s*\(/)
  const seq = fnMatch ? Number(fnMatch[1]) : null

  if (gapTab === 'impact' && seq !== null) {
    return {
      rowTarget: gapKey('impact-fn', seq),
      cellTarget: null,
      fallbackTarget: gapKey('impact-fn', seq),
    }
  }

  if (gapTab === 'dependencies') {
    if (/Part 2a RTO justification is missing/i.test(message)) {
      return { rowTarget: 'dep-rto-note', cellTarget: null, fallbackTarget: 'dep-rto-note' }
    }
    if (seq !== null) {
      const fn = detail.value?.functions.find((item) => item.seq_no === seq)
      const fallbackTarget = gapKey('dep-fn', seq)
      const prefix = fn ? `Function ${seq} (${fn.name}) > ` : null
      const rest = prefix && message.startsWith(prefix)
        ? message.slice(prefix.length)
        : (message.match(/\)\s*>\s*(.+)$/)?.[1] ?? '')
      const colonIdx = rest.indexOf(': ')
      const targetLabel = (colonIdx >= 0 ? rest.slice(0, colonIdx) : rest).trim()
      const nonItMatch = targetLabel.match(/^(Upstream|Downstream)\s*\((.+)\)$/i)
      if (nonItMatch) {
        const direction = nonItMatch[1]!.toLowerCase()
        const partyName = nonItMatch[2]!
        const rowTarget = gapKey('dep-nonit', seq, direction, partyName)
        return { rowTarget, cellTarget: null, fallbackTarget }
      }
      if (targetLabel) {
        return {
          rowTarget: gapKey('dep-it', seq, targetLabel),
          cellTarget: null,
          fallbackTarget,
        }
      }
      return { rowTarget: fallbackTarget, cellTarget: null, fallbackTarget }
    }
  }

  if (gapTab === 'recovery' && seq !== null) {
    const rowTarget = gapKey('recovery-fn', seq)
    let cellTarget: string | null = null
    if (/seat shortage/i.test(message)) cellTarget = gapKey('recovery-cell', seq, 'seats')
    else if (/Alternate site strategy/i.test(message)) cellTarget = gapKey('recovery-cell', seq, 'altsite')
    else if (/vital record/i.test(message)) cellTarget = gapKey('recovery-cell', seq, 'vital')
    else if (/recovery staff/i.test(message)) cellTarget = gapKey('recovery-cell', seq, 'staff')
    return { rowTarget, cellTarget, fallbackTarget: rowTarget }
  }

  return { rowTarget: null, cellTarget: null, fallbackTarget: null }
}

async function jumpToGap(payload: { tab: BiancaGapTab, message: string }) {
  const resolved = resolveGapTargets(payload.tab, payload.message)
  const fnMatch = payload.message.match(/^Function\s+(\d+)\s*\(/)
  const seq = fnMatch ? Number(fnMatch[1]) : null

  if (payload.tab !== 'details') {
    clearFnFilters()
  }
  if (payload.tab === 'impact') {
    impactIssuesOnly.value = false
    impactView.value = 'summary'
  } else if (payload.tab === 'dependencies') {
    depsFilter.value = 'all'
    const isNonItGap = Boolean(resolved.rowTarget?.startsWith('dep-nonit-')) || /Upstream|Downstream|Part 2b/i.test(payload.message)
    depsView.value = isNonItGap ? 'non_it' : 'it'
  } else if (payload.tab === 'recovery') {
    recoveryIssuesOnly.value = false
  }

  // Wait for filter-reset watchers before setting target page or selected function.
  await nextTick()

  if (payload.tab === 'impact' && seq !== null) {
    const idx = filteredImpactFunctions.value.findIndex((fn) => fn.seq_no === seq)
    if (idx >= 0) impactPage.value = Math.floor(idx / impactPerPage.value) + 1
  } else if (payload.tab === 'dependencies' && seq !== null) {
    selectedDepSeqNo.value = seq
  } else if (payload.tab === 'recovery' && seq !== null) {
    const idx = filteredRecoveryFunctions.value.findIndex((fn) => fn.seq_no === seq)
    if (idx >= 0) recoveryPage.value = Math.floor(idx / recoveryPerPage.value) + 1
  }

  const targetTab: DetailTab = payload.tab === 'details' ? 'ra' : 'functions'
  const targetPart: FunctionPartTab | undefined = payload.tab === 'details' ? undefined : payload.tab
  if (tab.value !== targetTab || (targetTab === 'functions' && functionPart.value !== targetPart)) {
    const nextQuery: Record<string, string | string[] | null | undefined> = {
      ...route.query,
      tab: targetTab,
      part: targetTab === 'functions' && targetPart && targetPart !== 'impact' ? targetPart : undefined,
    }
    await router.replace({ query: nextQuery })
  }

  activeGapRow.value = null
  activeGapCell.value = null
  if (activeGapTimer) {
    clearTimeout(activeGapTimer)
    activeGapTimer = null
  }

  await nextTick()
  await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)))

  const candidates = [resolved.cellTarget, resolved.rowTarget, resolved.fallbackTarget].filter(Boolean) as string[]
  let matchedKey: string | null = null
  for (const key of candidates) {
    const el = document.querySelector(`[data-gap-target="${key}"], .gap-target-${key}`) as HTMLElement | null
    if (el && el.getClientRects().length > 0) {
      matchedKey = key
      const reduceMotion = typeof window !== 'undefined'
        && window.matchMedia('(prefers-reduced-motion: reduce)').matches
      el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center', inline: 'center' })
      break
    }
  }

  activeGapRow.value = resolved.rowTarget && (matchedKey === resolved.rowTarget || matchedKey === resolved.cellTarget)
    ? resolved.rowTarget
    : resolved.fallbackTarget
  activeGapCell.value = resolved.cellTarget

  activeGapTimer = setTimeout(() => {
    activeGapRow.value = null
    activeGapCell.value = null
    activeGapTimer = null
  }, 3100)
}

onBeforeUnmount(() => {
  if (activeGapTimer) {
    clearTimeout(activeGapTimer)
    activeGapTimer = null
  }
})

function plural(count: number, one: string, many = `${one}s`) {
  return `${formatNumber(count, 0)} ${count === 1 ? one : many}`
}

function isWfhStrategy(fn: BiaFunctionItem) {
  if (typeof fn.is_wfh === 'boolean') return fn.is_wfh
  const code = (fn.alt_site_strategy_code || fn.alt_site_strategy || '').toLowerCase()
  return code.includes('work from home') || code.includes('wfh')
}

function altSiteOffRecommendation(fn: BiaFunctionItem) {
  const recommended = detail.value?.impact_reference?.alternate_site_by_category?.[fn.category]
  const chosenLabel = fn.alt_site_strategy
  const chosenCode = fn.alt_site_strategy_code
  if (!recommended?.length || (!chosenLabel && !chosenCode) || chosenLabel === '—') return null
  const matches = recommended.includes(chosenLabel) || (chosenCode ? recommended.includes(chosenCode) : false)
  return matches ? null : recommended.join(' / ')
}

function fnHasItDepIssue(fn: BiaFunctionItem) {
  return fn.it_dependencies.some((d) => d.daat_negative || d.daat.startsWith('-') || d.rto_reaches_mtd || (d.workaround_gap_required && !d.critical_gap))
}

function fnHasNonItDepIssue(fn: BiaFunctionItem) {
  return fn.non_it_dependencies.some((nd) => Boolean(nd.alignment_warnings?.length))
}

function fnHasDepIssue(fn: BiaFunctionItem) {
  if (depsView.value === 'it') return fnHasItDepIssue(fn)
  if (depsView.value === 'non_it') return fnHasNonItDepIssue(fn)
  return fnHasItDepIssue(fn) || fnHasNonItDepIssue(fn)
}

const totalItDepCount = computed(() =>
  (detail.value?.functions ?? []).reduce((sum, fn) => sum + fn.it_dependencies.length, 0),
)
const totalNonItDepCount = computed(() =>
  (detail.value?.functions ?? []).reduce((sum, fn) => sum + fn.non_it_dependencies.length, 0),
)
const depViewTabs = computed<Array<{ value: DepsViewTab, label: string, count?: number }>>(() => [
  { value: 'it', label: 'IT dependencies (Part 2a)', count: totalItDepCount.value },
  { value: 'non_it', label: 'Non-IT dependencies (Part 2b)', count: totalNonItDepCount.value },
  { value: 'all', label: 'All' },
])
const showDepJustificationsCard = computed(() => {
  const showIt = depsView.value !== 'non_it' && Boolean(detail.value?.notes?.justification_rto || detailSummary.value.missingRtoJustification)
  const showNonIt = depsView.value !== 'it' && Boolean(detail.value?.notes?.justification_dependency || detailSummary.value.missingDepJustification)
  return showIt || showNonIt
})

function itDependencySections(fn: BiaFunctionItem) {
  return [
    {
      key: 'listed',
      title: 'Listed IT application systems (Part 2a)',
      empty: 'No listed IT application dependency (NA).',
      rows: fn.it_dependencies.filter((d) => !d.is_other),
    },
    {
      key: 'others',
      title: 'Others — IT application systems (Part 2a)',
      empty: 'No other IT application dependency (NA).',
      rows: fn.it_dependencies.filter((d) => d.is_other),
    },
  ]
}

function nonItDependencySections(fn: BiaFunctionItem) {
  return [
    {
      key: 'upstream',
      title: 'Upstream dependencies (Part 2b)',
      empty: 'No upstream dependency (NA).',
      rows: fn.non_it_dependencies.filter((nd) => nd.direction === 'Upstream'),
    },
    {
      key: 'downstream',
      title: 'Downstream dependencies (Part 2b)',
      empty: 'No downstream dependency (NA).',
      rows: fn.non_it_dependencies.filter((nd) => nd.direction === 'Downstream'),
    },
  ]
}

function fnMatchesFilter(fn: BiaFunctionItem, search: string, category: FunctionCategoryFilter) {
  if (category !== 'all' && fn.category !== category) return false
  const q = search.trim().toLowerCase()
  if (!q) return true
  return fn.name.toLowerCase().includes(q)
    || String(fn.seq_no).includes(q)
    || (fn.category || '').toLowerCase().includes(q)
}

const filteredFunctions = computed(() => {
  const fns = detail.value?.functions ?? []
  return fns.filter((fn) => fnMatchesFilter(fn, fnSearch.value, fnCategory.value))
})

function fnHasImpactIssue(fn: BiaFunctionItem) {
  return fn.expected_within_suggested === false || fn.suggested_mtd_matches === false
}

const filteredImpactFunctions = computed(() =>
  impactIssuesOnly.value ? filteredFunctions.value.filter(fnHasImpactIssue) : filteredFunctions.value,
)
const pagedImpactFunctions = computed(() =>
  paginateList(filteredImpactFunctions.value, impactPage.value, impactPerPage.value),
)

const displayedDepFunctions = computed(() => {
  const fns = filteredFunctions.value
  if (depsFilter.value === 'issues') return fns.filter(fnHasDepIssue)
  return fns
})

const selectedDepFn = computed(() => {
  const list = displayedDepFunctions.value
  if (!list.length) return null
  return list.find((fn) => fn.seq_no === selectedDepSeqNo.value) ?? list[0] ?? null
})

const selectedDepIndex = computed(() => {
  if (!selectedDepFn.value) return -1
  return displayedDepFunctions.value.findIndex((fn) => fn.seq_no === selectedDepFn.value!.seq_no)
})

function selectRelativeDep(delta: -1 | 1) {
  const list = displayedDepFunctions.value
  const next = list[selectedDepIndex.value + delta]
  if (next) selectedDepSeqNo.value = next.seq_no
}

function fnHasRecoveryIssue(fn: BiaFunctionItem) {
  return (!isWfhStrategy(fn) && fn.bcp_seats_current < fn.bcp_seats_required)
    || (fn.total_staff > 0 && fn.required_staff > fn.total_staff)
    || Boolean(altSiteOffRecommendation(fn))
    || (fn.category === 'Business Critical' && ((!fn.vital_record || fn.vital_record === '—') || (!fn.vital_record_location || fn.vital_record_location === '—')))
}

const filteredRecoveryFunctions = computed(() =>
  recoveryIssuesOnly.value ? filteredFunctions.value.filter(fnHasRecoveryIssue) : filteredFunctions.value,
)
const pagedRecoveryFunctions = computed(() =>
  paginateList(filteredRecoveryFunctions.value, recoveryPage.value, recoveryPerPage.value),
)

const pagedTimingFunctions = computed(() =>
  paginateList(filteredFunctions.value, timingsPage.value, timingsPerPage.value),
)

const pagedSignFunctions = computed(() =>
  paginateList(detail.value?.functions ?? [], signFnPage.value, signFnPerPage.value),
)

const filteredAppendixFunctions = computed(() => {
  const fns = detail.value?.functions ?? []
  return fns.filter((fn) => fnMatchesFilter(fn, appendixSearch.value, appendixCategory.value))
})
const pagedAppendixFunctions = computed(() =>
  paginateList(filteredAppendixFunctions.value, appendixPage.value, appendixPerPage.value),
)

watch([fnSearch, fnCategory, impactIssuesOnly, impactPerPage], () => {
  impactPage.value = 1
})
watch([fnSearch, fnCategory, recoveryIssuesOnly, recoveryPerPage], () => {
  recoveryPage.value = 1
})
watch([fnSearch, fnCategory, timingsPerPage], () => {
  timingsPage.value = 1
})
watch(signFnPerPage, () => {
  signFnPage.value = 1
})
watch([appendixSearch, appendixCategory, appendixPerPage], () => {
  appendixPage.value = 1
})
watch(displayedDepFunctions, (list) => {
  if (!list.length) {
    selectedDepSeqNo.value = null
  } else if (!list.some((fn) => fn.seq_no === selectedDepSeqNo.value)) {
    selectedDepSeqNo.value = list[0]!.seq_no
  }
}, { immediate: true })

const hasPart1Notes = computed(() => Boolean(
  detail.value?.notes?.loss_formula
  || detail.value?.notes?.justification_regulatory
  || detail.value?.notes?.justification_customer,
))

function normalizeTabParam(raw: unknown): DetailTab {
  const val = String(raw || '')
  if (val === 'details' || val === 'sign') return 'sign'
  if (val === 'ra') return 'ra'
  if (val === 'functions' || FUNCTION_PARTS.includes(val as FunctionPartTab)) return 'functions'
  if (val === 'organization') return 'organization'
  if (val === 'appendix') return 'appendix'
  if (val === 'approval' || val === 'signoff') return 'approval'
  return 'sign'
}

function normalizePartParam(tabRaw: unknown, partRaw: unknown): FunctionPartTab {
  if (FUNCTION_PARTS.includes(partRaw as FunctionPartTab)) return partRaw as FunctionPartTab
  if (FUNCTION_PARTS.includes(tabRaw as FunctionPartTab)) return tabRaw as FunctionPartTab
  return 'impact'
}

const tab = computed<DetailTab>({
  get: () => normalizeTabParam(route.query.tab),
  set: (value) => router.replace({
    query: {
      ...route.query,
      tab: value === 'sign' ? undefined : value,
      part: value === 'functions' ? route.query.part : undefined,
    },
  }),
})

const functionPart = computed<FunctionPartTab>({
  get: () => normalizePartParam(route.query.tab, route.query.part),
  set: (value) => router.replace({
    query: {
      ...route.query,
      tab: 'functions',
      part: value === 'impact' ? undefined : value,
    },
  }),
})

const signPart = ref<'details' | 'history'>('details')
const signActivityCount = ref<number | null>(null)
watch(id, () => {
  signPart.value = 'details'
  signActivityCount.value = null
  clearFnFilters()
  clearAppendixFilters()
  impactIssuesOnly.value = false
  depsFilter.value = 'all'
  depsView.value = 'it'
  recoveryIssuesOnly.value = false
  selectedDepSeqNo.value = null
  signFnPage.value = 1
  impactPage.value = 1
  recoveryPage.value = 1
  timingsPage.value = 1
  appendixPage.value = 1
  expandedTextCells.value = new Set()
})

const DEFAULT_IMPACT_PERIODS = ['4 Hours', 'Day 1', 'Day 2', 'Day 3', 'Week 1', 'Week 2', 'Week 3', 'Week 4']
const impactPeriods = computed(() =>
  detail.value?.periods?.length ? detail.value.periods : DEFAULT_IMPACT_PERIODS,
)
const peakPeriodLabel = computed(() =>
  detail.value?.loss_totals?.peak_period
  || impactPeriods.value[impactPeriods.value.length - 1]
  || 'Peak',
)
const scoreRangeLabel = computed(() => {
  const scores = detail.value?.impact_reference?.scores
  if (scores?.length) {
    return `${Math.min(...scores)}–${Math.max(...scores)}`
  }
  return '1–3'
})

const impactColumns = computed<TableColumn<BiaFunctionItem>[]>(() => [
  { accessorKey: 'seq_no', header: 'No' },
  { accessorKey: 'name', header: 'Business function' },
  { accessorKey: 'suggested_mtd', header: 'Suggested MTD' },
  { accessorKey: 'expected_mtd', header: 'Expected MTD' },
  { accessorKey: 'category', header: 'Category' },
  { id: 'peak_loss', header: `Peak loss (${peakPeriodLabel.value})`, meta: { class: { th: 'text-right', td: 'text-right tabular-nums' } } },
  { id: 'scores', header: 'Max Reg (A) / Cust (B)' },
])

const impactTableMeta = computed(() => ({
  class: {
    tr: (row: { original: BiaFunctionItem }) => {
      const target = gapKey('impact-fn', row.original.seq_no)
      return [
        `gap-target-${target}`,
        activeGapRow.value === target ? 'gap-flash-row' : '',
      ].filter(Boolean).join(' ')
    },
  },
}))

const exporter = useBiancaExport()
const reporter = useBiancaReportExcel()
const sectionExporter = useBiancaDownload()
const activeExportSection = ref<BiaDetailSection | null>(null)
const appendixPicked = ref<number[]>([])
const allAppendixPicked = computed(() =>
  (detail.value?.functions.length ?? 0) > 0 && appendixPicked.value.length === detail.value?.functions.length,
)

watch(id, () => {
  appendixPicked.value = []
})

function toggleAppendixPick(seqNo: number, on: boolean) {
  appendixPicked.value = on
    ? [...new Set([...appendixPicked.value, seqNo])].sort((a, b) => a - b)
    : appendixPicked.value.filter((item) => item !== seqNo)
}

function toggleAllAppendix(on: boolean) {
  appendixPicked.value = on ? (detail.value?.functions.map((fn) => fn.seq_no) ?? []) : []
}

/** `legacy`: the BIA workbook (Excel legacy); otherwise the Excel report. */
async function exportAppendixFunctions(seqNos?: number[], legacy = false) {
  if (!detail.value) return
  await (legacy ? exporter : reporter).run(detail.value.id, seqNos)
}

async function exportDetailSection(section: BiaDetailSection) {
  if (!detail.value) return
  activeExportSection.value = section
  try {
    const url = biaDetailSectionExportUrl(
      detail.value.id,
      section,
      section === 'dependencies' && depsFilter.value === 'issues',
    )
    const safeRef = (detail.value.ref_no || `BIA-${detail.value.id}`).replace(/[^A-Za-z0-9._-]+/g, '-')
    const fallback = section === 'all'
      ? `${safeRef}-monitoring-all-sections.xlsx`
      : `${safeRef}-monitoring-${section}.xlsx`
    await sectionExporter.download(url, fallback, 'Excel file downloaded')
  } finally {
    activeExportSection.value = null
  }
}

const appendixColumns: TableColumn<BiaFunctionItem>[] = [
  { id: 'select', header: '', meta: { class: { th: 'w-10', td: 'w-10' } } },
  { accessorKey: 'seq_no', header: 'No', meta: { class: { th: 'w-12', td: 'w-12 tabular-nums text-muted' } } },
  { accessorKey: 'name', header: 'Business function' },
  { accessorKey: 'category', header: 'Business function category' },
  { accessorKey: 'expected_mtd', header: 'Expected MTD' },
]

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const timingColumns: TableColumn<BiaFunctionItem>[] = [
  { accessorKey: 'seq_no', header: 'No' },
  { accessorKey: 'name', header: 'Business function' },
  { accessorKey: 'category', header: 'Category' },
  { accessorKey: 'description', header: 'Brief description' },
  { accessorKey: 'frequency', header: 'Frequency' },
  { accessorKey: 'critical_timing', header: 'Critical timing' },
  { accessorKey: 'critical_activity', header: 'Activity performed' },
]

const COMMENT_TAB_LABELS: Record<string, string> = {
  sign: 'Sign off page',
  ra: 'RA questionnaire',
  functions: 'Business functions',
  organization: 'Organization',
  appendix: 'Appendix',
  approval: 'Approval template',
}

function commentTabLabel(key: string) {
  return COMMENT_TAB_LABELS[key] || key
}

const signoffStatus = defineStatusScale<'approved' | 'pending' | 'rejected'>({
  approved: { label: 'Approved', color: 'success', icon: 'i-lucide-circle-check' },
  pending: { label: 'Waiting', color: 'warning', icon: 'i-lucide-hourglass' },
  rejected: { label: 'Returned', color: 'error', icon: 'i-lucide-undo-2' },
})

function scoreTone(score: number | null | undefined) {
  const alertScore = detail.value?.impact_reference?.score_alert ?? 3
  const scores = detail.value?.impact_reference?.scores
  const minScore = scores?.length ? Math.min(...scores) : 1
  if ((score ?? 0) >= alertScore) return 'font-semibold text-error'
  if ((score ?? 0) > minScore) return 'font-medium text-warning'
  return 'text-muted'
}

function lossTone(amount: number | null | undefined) {
  const alertIdr = detail.value?.impact_reference?.loss_alert_idr
  if (alertIdr != null && (amount ?? 0) > alertIdr) return 'font-semibold text-error'
  return ''
}

function lossCellTitle(amount: number | null | undefined) {
  const alertIdr = detail.value?.impact_reference?.loss_alert_idr
  if (alertIdr != null && (amount ?? 0) > alertIdr) {
    return `Exceeds financial loss alert (> ${formatCurrency(alertIdr)}) — triggers Suggested MTD`
  }
  return undefined
}

function impactScoreTitle(kind: 'regulatory' | 'customer', score: number | null | undefined) {
  const row = detail.value?.impact_reference?.impact_matrix?.find((m) => m.score === score)
  if (!row) return undefined
  return `Score ${row.score}: ${kind === 'regulatory' ? row.regulatory : row.customer}`
}

function triggerSummary(fn: BiaFunctionItem) {
  const triggers = fn.suggested_triggers ?? []
  if (!triggers.length) {
    return fn.computed_suggested_mtd ? `No threshold met · fallback: ${fn.computed_suggested_mtd}` : null
  }
  const alertIdr = detail.value?.impact_reference?.loss_alert_idr
  const alertScore = detail.value?.impact_reference?.score_alert ?? 3
  const labels = triggers.map((t) => {
    if (t === 'loss') return alertIdr != null ? `Loss > ${formatCurrency(alertIdr)}` : 'Loss'
    if (t === 'regulatory') return `Regulatory ≥ ${alertScore}`
    return `Customer ≥ ${alertScore}`
  })
  return `Triggered at ${fn.suggested_trigger_period || fn.computed_suggested_mtd} (${labels.join(', ')})`
}

function isTriggerPeriod(fn: BiaFunctionItem, idx: number, kind: 'loss' | 'regulatory' | 'customer') {
  return Boolean(fn.suggested_triggers?.includes(kind)) && fn.suggested_trigger_index === idx
}

const detailSummary = computed(() => {
  const fns = detail.value?.functions ?? []
  const notes = detail.value?.notes
  const rtoReachesMtd = fns.some((fn) => fn.it_dependencies.some((dep) => dep.rto_reaches_mtd))
  const missingRtoJustification = Boolean(rtoReachesMtd && !notes?.justification_rto)
  const missingDepJustification = Boolean(
    fns.some((fn) =>
      fn.non_it_dependencies.some((ndep) =>
        Boolean(ndep.alignment_warnings?.length && !ndep.justification && !notes?.justification_dependency),
      ),
    ),
  )
  return {
    missingRtoJustification,
    missingDepJustification,
  }
})

const tabAlertCounts = computed(() => {
  const g = detail.value?.gaps
  const impact = g?.impact?.length ?? 0
  const dependencies = g?.dependencies?.length ?? 0
  const recovery = g?.recovery?.length ?? 0
  return {
    sign: 0,
    ra: g?.details?.length ?? 0,
    functions: impact + dependencies + recovery,
    impact,
    dependencies,
    recovery,
    timings: 0,
    appendix: 0,
    approval: 0,
  }
})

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

const canManageOrganization = computed(() => can('masterdata.access') || can('masterdata.organization.manage'))

const orgTabBadge = computed(() => {
  const current = detail.value
  if (!current) return undefined
  const count = current.org_changes?.length ?? 0
  if (count > 0) return count
  if (current.status === 'invalid' || current.organization_unit?.path_changed || (current.organization_unit && !current.organization_unit.is_active)) {
    return '!'
  }
  return undefined
})

const tabs = computed(() => [
  { label: 'Sign off page', value: 'sign', icon: 'i-lucide-signature', slot: 'sign' as const },
  { label: 'RA questionnaire', value: 'ra', icon: 'i-lucide-clipboard-list', slot: 'ra' as const, badge: tabAlertCounts.value.ra || undefined },
  { label: 'Business functions', value: 'functions', icon: 'i-lucide-workflow', slot: 'functions' as const, badge: tabAlertCounts.value.functions || undefined },
  { label: 'Organization', value: 'organization', icon: 'i-lucide-network', slot: 'organization' as const, badge: orgTabBadge.value },
  { label: 'Appendix', value: 'appendix', icon: 'i-lucide-table-2', slot: 'appendix' as const },
  { label: 'Approval template', value: 'approval', icon: 'i-lucide-badge-check', slot: 'approval' as const },
])

const functionParts = computed<Array<{ value: FunctionPartTab, label: string, icon: string, badge?: number }>>(() => [
  { value: 'impact', label: 'Part 1 · Impact assessment', icon: 'i-lucide-chart-column', badge: tabAlertCounts.value.impact || undefined },
  { value: 'dependencies', label: 'Part 2 · IT & non-IT dependencies', icon: 'i-lucide-network', badge: tabAlertCounts.value.dependencies || undefined },
  { value: 'recovery', label: 'Part 3 · Recovery strategies', icon: 'i-lucide-life-buoy', badge: tabAlertCounts.value.recovery || undefined },
  { value: 'timings', label: 'Part 4 · Critical timings', icon: 'i-lucide-calendar' },
])

const lossPeriodTotals = computed(() =>
  impactPeriods.value.map((_, idx) =>
    (detail.value?.functions ?? []).reduce((sum, fn) => sum + (fn.losses?.[idx] ?? 0), 0),
  ),
)

const origin = computed(() => (typeof route.query.from === 'string' ? route.query.from : undefined))

const backNavigation = computed(() => {
  const dir = detail.value?.group.directorate
  const hasDir = Boolean(dir && dir !== '—')
  switch (origin.value) {
    case 'assessments':
      return {
        label: 'Back to All BIA',
        to: '/bianca/monitoring?tab=register&view=assessments',
        middleCrumb: { label: 'All BIA', to: '/bianca/monitoring?tab=register&view=assessments' },
      }
    case 'flat':
      return {
        label: 'Back to All groups',
        to: '/bianca/monitoring?tab=register&view=flat',
        middleCrumb: { label: 'All groups', to: '/bianca/monitoring?tab=register&view=flat' },
      }
    case 'renewals':
      return {
        label: 'Back to Renewals',
        to: '/bianca/monitoring?tab=renewals',
        middleCrumb: { label: 'Renewals', to: '/bianca/monitoring?tab=renewals' },
      }
    case 'bottlenecks':
      return {
        label: 'Back to Approval',
        to: '/bianca/monitoring?tab=bottlenecks',
        middleCrumb: { label: 'Approval', to: '/bianca/monitoring?tab=bottlenecks' },
      }
    case 'directorate':
      return {
        label: hasDir ? 'Back to directorate' : 'Back to monitoring',
        to: hasDir ? `/bianca/monitoring/directorate?name=${encodeURIComponent(dir!)}` : '/bianca/monitoring',
        middleCrumb: hasDir ? { label: dir!, to: `/bianca/monitoring/directorate?name=${encodeURIComponent(dir!)}` } : null,
      }
    default:
      return {
        label: 'Back to monitoring',
        to: '/bianca/monitoring',
        middleCrumb: hasDir ? { label: dir!, to: `/bianca/monitoring/directorate?name=${encodeURIComponent(dir!)}` } : null,
      }
  }
})

const pageCrumbs = computed(() => [
  { label: 'BIA' },
  { label: 'Monitoring', to: '/bianca/monitoring' },
  ...(backNavigation.value.middleCrumb ? [backNavigation.value.middleCrumb] : []),
  ...(detail.value ? [{ label: detail.value.ref_no }] : []),
])

const statusGroupTooltip = computed(() => {
  const current = detail.value
  if (!current) return ''
  const group = current.status_group
  if (group === 'final' || current.status === 'approved') {
    return current.approved_at
      ? `All sign-off steps are complete and this BIA was finalised on ${formatDate(current.approved_at)}.`
      : 'All sign-off steps are complete and this BIA is finalised.'
  }
  if (group === 'in_approval' || current.status === 'in_signoff') {
    return current.current_step_title
      ? `Submitted for approval; currently awaiting sign-off at ${current.current_step_title}.`
      : 'Submitted and currently awaiting sign-off in the approval workflow.'
  }
  if (group === 'in_renewal') {
    return 'Annual renewal BIA is currently in progress.'
  }
  if (group === 'invalid' || current.status === 'invalid') {
    return current.invalid_reason || 'Its unit was renamed, moved or closed before it was final; it is kept read-only for reference.'
  }
  if (current.is_returned || current.revision_state === 'need_revision' || current.revision_state === 'in_revision') {
    return 'Returned by an approver for revision before resubmission.'
  }
  return 'Draft assessment that has not been submitted for approval yet.'
})

const statusDetailTooltip = computed(() => {
  const current = detail.value
  if (!current?.status_detail_label) return ''
  const due = current.renewal_date ? formatDate(current.renewal_date) : null
  switch (current.status_detail) {
    case 'full_approved':
      return due ? `Fully approved and valid until the next annual renewal on ${due}.` : 'Fully approved and currently valid.'
    case 'due_30':
    case 'due_60':
    case 'due_90':
      return due ? `Annual renewal is ${current.status_detail_label.toLowerCase()} (due ${due}).` : `Annual renewal is ${current.status_detail_label.toLowerCase()}.`
    case 'overdue':
      return due ? `Annual renewal is overdue (was due on ${due}).` : 'Annual renewal is overdue.'
    case 'expired':
      return 'This BIA belongs to a group that is no longer active or was renamed in Master Data.'
    case 'cancelled':
      return 'This BIA assessment was cancelled.'
    case 'invalid':
      return 'An organization change ended its unit; a new BIA is made for the new unit.'
    case 'waiting_approval':
      return current.current_step_title
        ? `Waiting for approval sign-off from ${current.current_step_title}.`
        : 'Waiting for approval sign-off.'
    case 'escalated':
      return 'Approval wait time has exceeded the escalation threshold.'
    case 'need_revision':
    case 'in_revision':
      return 'Returned by an approver; needs updates and resubmission.'
    case 'waiting_submission':
    case 'not_started':
      return 'Draft has not been submitted for sign-off yet.'
    default:
      return `Current lifecycle status: ${current.status_detail_label}.`
  }
})

const totalGapCount = computed(() =>
  tabAlertCounts.value.ra + tabAlertCounts.value.functions,
)

const pageDescription = computed(() => {
  if (!detail.value) return undefined
  const parts = [
    `${detail.value.group.directorate} › ${detail.value.group.sub_directorate}`,
    `Assessment date ${formatDate(detail.value.assessment_date)}`,
  ]
  if (detail.value.config_version) parts.push(`Config ${detail.value.config_version}`)
  return parts.join(' · ')
})

const DISTINCT_STATUS_DETAILS = new Set([
  'overdue',
  'due_30',
  'due_60',
  'due_90',
  'expired',
  'cancelled',
  'escalated',
  'need_revision',
  'in_revision',
])
const hasDistinctStatusDetail = computed(() =>
  Boolean(detail.value?.status_detail && DISTINCT_STATUS_DETAILS.has(detail.value.status_detail) && detail.value.status_detail_label),
)
const primaryStatusTooltip = computed(() =>
  hasDistinctStatusDetail.value ? statusDetailTooltip.value : (statusDetailTooltip.value || statusGroupTooltip.value),
)

const highestCategoryTooltip = computed(() => {
  const current = detail.value
  if (!current?.highest_category) return ''
  const mtdText = current.shortest_mtd ? ` (shortest Expected MTD: ${current.shortest_mtd})` : ''
  switch (current.highest_category) {
    case 'Business Critical':
      return `Highest criticality across all business functions: Business Critical${mtdText}.`
    case 'Important':
      return `Highest criticality across all business functions: Important${mtdText}.`
    default:
      return `Highest criticality across all business functions: ${current.highest_category}${mtdText}.`
  }
})
</script>

<template>
  <SkeletonCard
    v-if="showSkeleton"
    fields
    :lines="8"
  />

  <UAlert
    v-else-if="error || !detail"
    color="error"
    variant="subtle"
    icon="i-lucide-circle-alert"
    title="Could not load BIA"
    :description="error?.statusCode === 403
      ? 'You do not have access to inspect this BIA.'
      : error?.statusCode === 404
        ? 'BIA assessment not found.'
        : (error ? apiErrorMessage(error) : 'BIA assessment not found.')"
  >
    <template #actions>
      <UButton
        color="neutral"
        variant="outline"
        icon="i-lucide-arrow-left"
        label="Back to monitoring"
        to="/bianca/monitoring"
      />
      <UButton
        color="neutral"
        variant="outline"
        label="Try again"
        @click="refresh()"
      />
    </template>
  </UAlert>

  <AppPage
    v-else
    :title="`${detail.group.name} (${detail.ref_no})`"
    :tab-title="`${detail.ref_no} · ${detail.group.name}`"
    icon="i-lucide-chart-column"
  >
    <template #actions>
      <UButton
        :to="{ path: `/bianca/report/${detail.id}`, query: { from: 'monitoring', origin: origin } }"
        color="neutral"
        variant="outline"
        icon="i-lucide-file-text"
        label="View report"
      />
    </template>

    <div class="flex flex-wrap items-start justify-between gap-3 print:hidden">
      <div class="min-w-0 space-y-1.5">
        <UBreadcrumb :items="[{ label: 'Home', to: '/' }, ...pageCrumbs]" />
        <div class="flex flex-wrap items-center gap-2">
          <UTooltip :text="primaryStatusTooltip">
            <span class="inline-flex">
              <UBadge
                v-if="hasDistinctStatusDetail"
                :color="detail.status_detail === 'overdue' || detail.status_detail === 'need_revision' || detail.status_detail === 'escalated'
                  ? 'error'
                  : detail.status_detail === 'due_30' || detail.status_detail === 'in_revision'
                    ? 'warning'
                    : 'neutral'"
                variant="subtle"
                :label="detail.status_detail_label!"
              />
              <StatusBadge
                v-else-if="detail.status_group"
                :scale="biaStatusGroup"
                :value="detail.status_group"
              />
              <StatusBadge
                v-else
                :scale="biaStatus"
                :value="biaStatusKey(detail)"
              />
            </span>
          </UTooltip>
          <UTooltip
            v-if="detail.highest_category"
            :text="highestCategoryTooltip"
          >
            <span class="inline-flex">
              <StatusBadge
                :scale="biaCategory"
                :value="detail.highest_category"
              />
            </span>
          </UTooltip>
          <UTooltip
            v-if="detail.renewal_of"
            :text="`Annual renewal of ${detail.renewal_of.ref_no}. Click to open the previous assessment.`"
          >
            <UButton
              :to="`/bianca/monitoring/${detail.renewal_of.id}`"
              color="neutral"
              variant="subtle"
              size="xs"
              icon="i-lucide-history"
              :label="`Renewing ${detail.renewal_of.ref_no}`"
            />
          </UTooltip>
          <p
            v-if="pageDescription"
            class="text-sm text-muted"
          >
            {{ pageDescription }}
          </p>
        </div>
      </div>
      <div class="flex shrink-0 flex-wrap items-center gap-2">
        <UButton
          v-if="detail.status === 'in_signoff' && (detail.can_decide || can('bianca.approval.manage'))"
          :to="biancaApprovalPath(detail.id)"
          size="xs"
          icon="i-lucide-badge-check"
          :label="detail.can_decide ? 'Decide in Approval' : 'Open in Approval'"
        />
        <UButton
          v-if="detail.can_renew"
          size="xs"
          color="primary"
          variant="soft"
          icon="i-lucide-refresh-cw"
          label="Start renewal"
          :loading="startingRenewal"
          :disabled="startingRenewal"
          @click="startRenewal"
        />
        <UButton
          v-else-if="detail.open_renewal"
          :to="{ path: `/bianca/monitoring/${detail.open_renewal.id}`, query: origin ? { from: origin } : undefined }"
          size="xs"
          color="neutral"
          variant="subtle"
          icon="i-lucide-arrow-up-right"
          :label="`Renewal: ${detail.open_renewal.ref_no}`"
        />
        <UButton
          v-if="detail.can_edit"
          :to="biaPath('manage', detail.id)"
          color="neutral"
          variant="outline"
          size="xs"
          icon="i-lucide-file-pen"
          label="Edit draft in Manage"
        />
        <UButton
          color="neutral"
          variant="outline"
          size="xs"
          icon="i-lucide-file-spreadsheet"
          label="Export all sections"
          :loading="sectionExporter.busy.value && activeExportSection === 'all'"
          :disabled="sectionExporter.busy.value"
          @click="exportDetailSection('all')"
        />
        <UButton
          :to="backNavigation.to"
          color="neutral"
          variant="outline"
          size="xs"
          icon="i-lucide-arrow-left"
          :label="backNavigation.label"
        />
      </div>
    </div>

    <BiancaGapSummary
      v-if="totalGapCount > 0"
      class="mb-3"
      :gaps="detail.gaps"
      :status="detail.status"
      @check="jumpToGap"
    />

    <UTabs
      v-model="tab"
      :items="tabs"
      variant="link"
      :unmount-on-hide="false"
      :ui="{
        list: 'flex-wrap gap-1',
        trigger: 'shrink-0 px-2.5 py-1.5 gap-1.5 text-xs sm:text-sm whitespace-nowrap',
        leadingIcon: 'size-3.5',
      }"
    >
      <template #sign>
        <div class="mt-4 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div
              class="inline-flex flex-wrap gap-1.5 rounded-lg border border-default bg-elevated/40 p-1"
              role="tablist"
              aria-label="Sign off page view"
            >
              <button
                type="button"
                role="tab"
                :aria-selected="signPart === 'details'"
                class="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition"
                :class="signPart === 'details' ? 'bg-default text-highlighted shadow-xs' : 'text-muted hover:text-highlighted'"
                @click="signPart = 'details'"
              >
                <UIcon
                  name="i-lucide-file-text"
                  class="size-3.5 shrink-0"
                />
                <span>Sign-off details</span>
              </button>
              <button
                type="button"
                role="tab"
                :aria-selected="signPart === 'history'"
                class="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition"
                :class="signPart === 'history' ? 'bg-default text-highlighted shadow-xs' : 'text-muted hover:text-highlighted'"
                @click="signPart = 'history'"
              >
                <UIcon
                  name="i-lucide-history"
                  class="size-3.5 shrink-0"
                />
                <span>Activity history</span>
                <UBadge
                  v-if="signActivityCount"
                  color="neutral"
                  variant="subtle"
                  size="xs"
                  :label="String(signActivityCount)"
                />
              </button>
            </div>
            <UButton
              v-if="signPart === 'details'"
              color="neutral"
              variant="outline"
              size="xs"
              icon="i-lucide-file-spreadsheet"
              label="Export to Excel"
              :loading="sectionExporter.busy.value && activeExportSection === 'details'"
              :disabled="sectionExporter.busy.value"
              @click="exportDetailSection('details')"
            />
          </div>

          <div
            v-show="signPart === 'details'"
            class="space-y-3.5"
          >
            <p class="text-xs text-muted">
              Section A: general information of the Group, work locations, recovery strategy, BCM Coordinators, and business function criticality.
            </p>
            <UCard :ui="DETAIL_CARD_UI">
              <template #header>
                <h2 class="text-sm font-semibold text-highlighted">
                  Section A · General information of the Group
                </h2>
                <p class="text-xs text-muted">
                  General information on the work unit / Group
                </p>
              </template>
              <dl class="divide-y divide-default text-xs sm:text-[13px]">
                <div class="grid grid-cols-3 gap-3 py-1.5 sm:py-2">
                  <dt class="text-muted">
                    Directorate
                  </dt>
                  <dd class="col-span-2">
                    {{ detail.group.directorate }}
                  </dd>
                </div>
                <div class="grid grid-cols-3 gap-3 py-1.5 sm:py-2">
                  <dt class="text-muted">
                    Sub directorate
                  </dt>
                  <dd class="col-span-2">
                    {{ detail.group.sub_directorate }}
                  </dd>
                </div>
                <div class="grid grid-cols-3 gap-3 py-1.5 sm:py-2">
                  <dt class="text-muted">
                    Group
                  </dt>
                  <dd class="col-span-2 font-medium text-highlighted">
                    {{ detail.group.name }} ({{ detail.group.code }})
                  </dd>
                </div>
                <div class="grid grid-cols-3 gap-3 py-1.5 sm:py-2">
                  <dt class="text-muted">
                    Group description
                  </dt>
                  <dd class="col-span-2 whitespace-pre-line text-muted">
                    {{ detail.group.description }}
                  </dd>
                </div>
              </dl>
            </UCard>

            <UCard :ui="DETAIL_CARD_UI">
              <template #header>
                <h2 class="text-sm font-semibold text-highlighted">
                  Work locations
                </h2>
                <p class="text-xs text-muted">
                  Primary and alternative work locations: building and floor
                </p>
              </template>
              <div class="grid gap-3 sm:grid-cols-2 text-xs sm:text-[13px]">
                <div class="rounded-md border border-default p-2.5 space-y-0.5">
                  <p class="text-[11px] font-medium text-muted">
                    Main location
                  </p>
                  <p class="font-medium text-highlighted">
                    {{ detail.group.main_building }}
                  </p>
                  <p class="text-xs text-muted">
                    {{ detail.group.main_address }}
                  </p>
                </div>
                <div class="rounded-md border border-default p-2.5 space-y-0.5">
                  <p class="text-[11px] font-medium text-muted">
                    Alternate location
                  </p>
                  <p class="font-medium text-highlighted">
                    {{ detail.group.alt_building }}
                  </p>
                  <p class="text-xs text-muted">
                    {{ detail.group.alt_address }}
                  </p>
                </div>
              </div>
            </UCard>

            <UCard :ui="DETAIL_CARD_UI">
              <template #header>
                <h2 class="text-sm font-semibold text-highlighted">
                  Group recovery strategy
                </h2>
                <p class="text-xs text-muted">
                  Recovery strategy from the Group
                </p>
              </template>
              <dl class="text-xs sm:text-[13px]">
                <div class="grid grid-cols-3 gap-3">
                  <dt class="text-muted">
                    High-level recovery strategy
                  </dt>
                  <dd class="col-span-2 whitespace-pre-line text-highlighted">
                    {{ detail.group.recovery_strategy }}
                  </dd>
                </div>
              </dl>
            </UCard>

            <UCard :ui="DETAIL_CARD_UI">
              <template #header>
                <h2 class="text-sm font-semibold text-highlighted">
                  BCM Coordinator and Alternate BCM Coordinator
                </h2>
                <p class="text-xs text-muted">
                  Two different people, picked from the user directory. Their NIK, phone and email come from it.
                </p>
              </template>
              <div class="grid gap-4 sm:grid-cols-2">
                <section
                  v-for="person in [
                    { key: 'coord', title: 'BCM Coordinator', icon: 'i-lucide-user-round-check', data: detail.coordinator },
                    { key: 'alt', title: 'Alternate BCM Coordinator', icon: 'i-lucide-user-round', data: detail.alt_coordinator },
                  ]"
                  :key="person.key"
                  class="space-y-2"
                >
                  <h3 class="flex items-center gap-1.5 text-xs font-semibold text-highlighted">
                    <UIcon
                      :name="person.icon"
                      class="size-3.5 text-muted"
                    />
                    {{ person.title }}
                  </h3>
                  <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span class="text-muted">Name</span>
                    <div class="flex flex-wrap items-center gap-1.5">
                      <span class="font-medium text-highlighted">{{ person.data.name }}</span>
                      <UBadge
                        v-if="person.data.id"
                        color="neutral"
                        variant="subtle"
                        size="xs"
                        icon="i-lucide-user-check"
                        label="Directory"
                      />
                    </div>
                  </div>
                  <dl class="divide-y divide-default rounded-md border border-default bg-elevated/30 text-xs">
                    <div class="flex items-start justify-between gap-3 px-2.5 py-1.5">
                      <dt class="text-muted">
                        NIK
                      </dt>
                      <dd class="min-w-0 text-right break-all">
                        {{ person.data.nik || '—' }}
                      </dd>
                    </div>
                    <div class="flex items-start justify-between gap-3 px-2.5 py-1.5">
                      <dt class="text-muted">
                        Phone
                      </dt>
                      <dd class="min-w-0 text-right break-all">
                        {{ person.data.phone || '—' }}
                      </dd>
                    </div>
                    <div class="flex items-start justify-between gap-3 px-2.5 py-1.5">
                      <dt class="text-muted">
                        Email
                      </dt>
                      <dd class="min-w-0 text-right break-all">
                        {{ person.data.email || '—' }}
                      </dd>
                    </div>
                  </dl>
                  <div class="flex items-start justify-between gap-3 text-xs">
                    <span class="text-muted">Additional phone number</span>
                    <span class="font-medium text-highlighted">{{ person.data.phone_2 || '—' }}</span>
                  </div>
                </section>
              </div>
            </UCard>

            <UCard :ui="TABLE_CARD_UI">
              <template #header>
                <h2
                  id="sign-criticality-heading"
                  class="text-sm font-semibold text-highlighted"
                >
                  Business function criticality
                </h2>
                <p class="text-xs text-muted">
                  Filled in automatically from Part 1 and Part 2a (read only).
                </p>
              </template>
              <div
                tabindex="0"
                role="region"
                aria-labelledby="sign-criticality-heading"
                class="overflow-x-auto"
              >
                <table class="w-full text-left text-xs">
                  <thead class="bg-elevated/60 text-[11px] font-semibold uppercase tracking-wide text-muted">
                    <tr>
                      <th
                        scope="col"
                        class="w-10 px-3 py-1.5"
                      >
                        No.
                      </th>
                      <th
                        scope="col"
                        class="px-2.5 py-1.5"
                      >
                        Business function
                      </th>
                      <th
                        scope="col"
                        class="px-2.5 py-1.5"
                      >
                        Business function category
                      </th>
                      <th
                        scope="col"
                        class="px-2.5 py-1.5"
                      >
                        MTD
                      </th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-default">
                    <tr
                      v-for="fn in pagedSignFunctions"
                      :key="fn.seq_no"
                    >
                      <td class="px-3 py-1.5 tabular-nums text-muted">
                        {{ fn.seq_no }}
                      </td>
                      <td class="px-2.5 py-1.5 font-medium text-highlighted">
                        {{ fn.name }}
                      </td>
                      <td class="px-2.5 py-1.5">
                        <StatusBadge
                          v-if="fn.category"
                          :scale="biaCategory"
                          :value="fn.category"
                          size="sm"
                        />
                        <span
                          v-else
                          class="text-muted"
                        >—</span>
                      </td>
                      <td class="px-2.5 py-1.5">
                        {{ fn.expected_mtd || '—' }}
                      </td>
                    </tr>
                    <tr v-if="!detail.functions.length">
                      <td
                        colspan="4"
                        class="px-3 py-2.5 text-muted"
                      >
                        No business function recorded.
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <TablePagination
                v-model:page="signFnPage"
                v-model:per-page="signFnPerPage"
                page-sizes
                compact
                :total="detail.functions.length"
                label="Business function criticality"
              />
            </UCard>
          </div>

          <BiancaAssessmentHistory
            v-if="signPart === 'history'"
            :assessment-id="detail.id"
            :ref-no="detail.ref_no"
            @total="(n) => (signActivityCount = n)"
          />
        </div>
      </template>

      <template #ra>
        <div class="mt-4 flex flex-wrap items-center justify-between gap-2">
          <p class="text-sm text-muted">
            Group personnel breakdown, risk assessment questionnaire responses, and justification.
          </p>
          <UButton
            color="neutral"
            variant="outline"
            size="xs"
            icon="i-lucide-file-spreadsheet"
            label="Export to Excel"
            :loading="sectionExporter.busy.value && activeExportSection === 'details'"
            :disabled="sectionExporter.busy.value"
            @click="exportDetailSection('details')"
          />
        </div>
        <UCard
          class="mt-3"
          :ui="DETAIL_CARD_UI"
        >
          <template #header>
            <h2 class="text-sm font-semibold text-highlighted">
              Personnel &amp; risk assessment questionnaire
            </h2>
          </template>
          <dl class="divide-y divide-default text-xs sm:text-[13px]">
            <div class="grid grid-cols-3 gap-3 py-1.5 sm:py-2">
              <dt class="text-muted">
                Total personnel
              </dt>
              <dd class="col-span-2 font-medium tabular-nums text-highlighted">
                {{ formatNumber(detail.ra_questionnaire.total_staff, 0) }} staff
                <span
                  v-if="detail.ra_questionnaire.personnel_breakdown?.length"
                  class="font-normal text-muted"
                >
                  ({{ detail.ra_questionnaire.personnel_breakdown.map((g) => `${g.label}: ${g.count}`).join(', ') }})
                </span>
                <span
                  v-else
                  class="font-normal text-muted"
                >
                  (U1–U3: {{ detail.ra_questionnaire.senior_mgmt }}, U4–U5: {{ detail.ra_questionnaire.middle_mgmt }}, U6–U9: {{ detail.ra_questionnaire.executive_mgr }}, U10–U11: {{ detail.ra_questionnaire.staff }})
                </span>
                <template v-if="detail.ra_questionnaire.personnel_breakdown?.some((g) => g.note)">
                  <p
                    v-for="grade in detail.ra_questionnaire.personnel_breakdown.filter((g) => g.note)"
                    :key="`note-${grade.code}`"
                    class="mt-1 text-xs font-normal text-muted"
                  >
                    {{ grade.label }} note: {{ grade.note }}
                  </p>
                </template>
                <p
                  v-else-if="detail.ra_questionnaire.others_note"
                  class="mt-1 text-xs font-normal text-muted"
                >
                  Others note: {{ detail.ra_questionnaire.others_note }}
                </p>
              </dd>
            </div>
            <div class="grid grid-cols-3 gap-3 py-1.5 sm:py-2">
              <dt class="text-muted">
                BC considered in RA
              </dt>
              <dd class="col-span-2">
                {{ detail.ra_questionnaire.considered_bc }}
              </dd>
            </div>
            <div class="grid grid-cols-3 gap-3 py-1.5 sm:py-2">
              <dt class="text-muted">
                Risk assessment tools
              </dt>
              <dd class="col-span-2">
                {{ detail.ra_questionnaire.tools_used }} (BC controls included: {{ detail.ra_questionnaire.controls_included }})
              </dd>
            </div>
            <div class="grid grid-cols-3 gap-3 py-1.5 sm:py-2">
              <dt class="text-muted">
                Location RA completed
              </dt>
              <dd class="col-span-2">
                <div class="flex flex-wrap items-center gap-2">
                  <span>{{ detail.ra_questionnaire.location_ra_completed }}</span>
                  <UBadge
                    v-if="detail.ra_questionnaire.location_ra_completed_flag === false"
                    color="warning"
                    variant="subtle"
                    size="xs"
                    label="Follow up with Head of Sub-Directorate / BCM"
                  />
                </div>
              </dd>
            </div>
            <div
              v-if="detail.notes?.ra_justification || detail.ra_questionnaire.ra_justification_required"
              data-gap-target="details-ra"
              class="grid grid-cols-3 gap-3 rounded-md px-2 -mx-2 py-1.5 sm:py-2"
              :class="isGapTargetActive('details-ra') ? 'gap-flash-box' : ''"
            >
              <dt class="text-muted">
                RA justification
              </dt>
              <dd class="col-span-2">
                <span v-if="detail.notes?.ra_justification">{{ detail.notes.ra_justification }}</span>
                <UBadge
                  v-else
                  color="error"
                  variant="subtle"
                  size="xs"
                  label="Required when BC is not considered/included"
                />
              </dd>
            </div>
          </dl>
        </UCard>
      </template>

      <template #functions>
        <div class="mt-3 space-y-3">
          <div
            class="flex flex-wrap gap-1 rounded-lg border border-default bg-elevated/40 p-1"
            role="tablist"
            aria-label="Business function parts"
          >
            <button
              v-for="item in functionParts"
              :key="item.value"
              type="button"
              role="tab"
              :aria-selected="functionPart === item.value"
              class="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition"
              :class="functionPart === item.value ? 'bg-default text-highlighted shadow-xs' : 'text-muted hover:text-highlighted'"
              @click="functionPart = item.value"
            >
              <UIcon
                :name="item.icon"
                class="size-3.5 shrink-0"
              />
              <span>{{ item.label }}</span>
              <UBadge
                v-if="item.badge"
                color="neutral"
                variant="subtle"
                size="xs"
                :label="String(item.badge)"
              />
            </button>
          </div>

          <UCard :ui="{ body: 'p-0 sm:p-0' }">
            <ListFilterBar
              compact
              :bordered="false"
              :filtered="hasFnFilters"
              @clear="clearFnFilters"
            >
              <template #search>
                <UInput
                  v-model="fnSearch"
                  size="sm"
                  icon="i-lucide-search"
                  placeholder="Search business function..."
                  aria-label="Search business functions"
                  class="w-full"
                />
              </template>
              <USelectMenu
                v-model="fnCategory"
                size="sm"
                value-key="value"
                :items="CATEGORY_FILTER_ITEMS"
                :search-input="false"
                aria-label="Filter functions by category"
                class="w-44"
              />
              <template #actions>
                <span class="text-xs text-muted tabular-nums">
                  Showing {{ formatNumber(filteredFunctions.length, 0) }} of {{ formatNumber(detail.functions.length, 0) }} functions
                </span>
              </template>
            </ListFilterBar>
          </UCard>

          <div
            v-show="functionPart === 'impact'"
            class="space-y-3.5"
          >
            <UCard :ui="TABLE_CARD_UI">
              <div class="flex flex-wrap items-center justify-between gap-2.5 border-b border-default px-3.5 py-2.5">
                <div class="space-y-1.5">
                  <p class="text-xs text-muted">
                    Part 1 &amp; Part 2a: Suggested vs Expected MTD, Business Function Category, peak financial loss, and impact scores ({{ scoreRangeLabel }}).
                  </p>
                  <div
                    class="inline-flex flex-wrap gap-1 rounded-md border border-default bg-elevated/40 p-0.5 text-xs"
                    role="tablist"
                    aria-label="Part 1 views"
                  >
                    <button
                      v-for="viewOption in [
                        { value: 'summary', label: 'MTD & Peak summary' },
                        { value: 'loss', label: 'Financial loss (matrix)' },
                        { value: 'scores', label: 'Impact scores (A & B)' },
                        { value: 'reference', label: 'Reference & formula' },
                      ] as const"
                      :key="viewOption.value"
                      type="button"
                      role="tab"
                      :aria-selected="impactView === viewOption.value"
                      class="rounded px-2 py-0.5 text-xs font-medium transition"
                      :class="impactView === viewOption.value ? 'bg-default text-highlighted shadow-xs' : 'text-muted hover:text-highlighted'"
                      @click="impactView = viewOption.value"
                    >
                      {{ viewOption.label }}
                    </button>
                  </div>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                  <p
                    v-if="detail.loss_totals"
                    class="text-xs text-muted tabular-nums"
                  >
                    Total peak loss ({{ peakPeriodLabel }}):
                    <span class="font-semibold text-highlighted">{{ formatCurrency(detail.loss_totals.peak_loss ?? detail.loss_totals.fin_loss_w4) }}</span>
                  </p>
                  <div
                    v-if="impactView !== 'reference'"
                    class="inline-flex shrink-0 rounded-md border border-default p-0.5 text-xs"
                    role="group"
                    aria-label="Filter Part 1 functions"
                  >
                    <button
                      type="button"
                      class="rounded px-2 py-0.5 font-medium transition"
                      :class="!impactIssuesOnly ? 'bg-elevated text-highlighted shadow-xs' : 'text-muted hover:text-highlighted'"
                      @click="impactIssuesOnly = false"
                    >
                      All ({{ filteredFunctions.length }})
                    </button>
                    <button
                      type="button"
                      class="rounded px-2 py-0.5 font-medium transition"
                      :class="impactIssuesOnly ? 'bg-elevated text-highlighted shadow-xs' : 'text-muted hover:text-highlighted'"
                      @click="impactIssuesOnly = true"
                    >
                      MTD mismatches ({{ filteredFunctions.filter(fnHasImpactIssue).length }})
                    </button>
                  </div>
                  <UButton
                    color="neutral"
                    variant="outline"
                    size="xs"
                    icon="i-lucide-file-spreadsheet"
                    label="Export to Excel"
                    :loading="sectionExporter.busy.value && activeExportSection === 'impact'"
                    :disabled="sectionExporter.busy.value"
                    @click="exportDetailSection('impact')"
                  />
                </div>
              </div>
              <UTable
                v-if="impactView === 'summary'"
                :data="pagedImpactFunctions"
                :columns="impactColumns"
                :meta="impactTableMeta"
                :ui="COMPACT_UTABLE_UI"
              >
                <template #suggested_mtd-header>
                  <span class="inline-flex items-center gap-1">
                    <span>Suggested MTD</span>
                    <UTooltip text="Recommended Maximum Tolerable Downtime derived from financial loss and regulatory/customer impact.">
                      <button
                        type="button"
                        aria-label="About Suggested MTD"
                        class="inline-flex items-center rounded text-muted hover:text-highlighted focus-visible:outline-2 focus-visible:outline-primary"
                      >
                        <UIcon
                          name="i-lucide-info"
                          class="size-3.5"
                          aria-hidden="true"
                        />
                      </button>
                    </UTooltip>
                  </span>
                </template>
                <template #expected_mtd-header>
                  <span class="inline-flex items-center gap-1">
                    <span>Expected MTD</span>
                    <UTooltip text="Committed Maximum Tolerable Downtime target for this business function.">
                      <button
                        type="button"
                        aria-label="About Expected MTD"
                        class="inline-flex items-center rounded text-muted hover:text-highlighted focus-visible:outline-2 focus-visible:outline-primary"
                      >
                        <UIcon
                          name="i-lucide-info"
                          class="size-3.5"
                          aria-hidden="true"
                        />
                      </button>
                    </UTooltip>
                  </span>
                </template>
                <template #name-cell="{ row }">
                  <span class="font-medium text-highlighted">{{ row.original.name }}</span>
                </template>
                <template #suggested_mtd-cell="{ row }">
                  <div class="inline-flex items-center gap-1.5">
                    <span>{{ row.original.suggested_mtd }}</span>
                    <UTooltip
                      v-if="row.original.suggested_mtd_matches === false && row.original.computed_suggested_mtd"
                      :text="`Rule suggests ${row.original.computed_suggested_mtd}${triggerSummary(row.original) ? ` · ${triggerSummary(row.original)}` : ''}`"
                    >
                      <UIcon
                        name="i-lucide-triangle-alert"
                        class="size-3.5 text-warning"
                      />
                    </UTooltip>
                    <UTooltip
                      v-else-if="triggerSummary(row.original)"
                      :text="triggerSummary(row.original)!"
                    >
                      <UIcon
                        name="i-lucide-calculator"
                        class="size-3.5 text-muted"
                      />
                    </UTooltip>
                  </div>
                </template>
                <template #expected_mtd-cell="{ row }">
                  <div class="inline-flex items-center gap-1.5">
                    <span :class="row.original.expected_within_suggested === false ? 'font-medium text-error' : ''">
                      {{ row.original.expected_mtd }}
                    </span>
                    <UTooltip
                      v-if="row.original.expected_within_suggested === true"
                      text="Expected MTD is equal to or shorter than Suggested MTD"
                    >
                      <UIcon
                        name="i-lucide-circle-check"
                        class="size-3.5 text-success"
                      />
                    </UTooltip>
                    <UTooltip
                      v-else-if="row.original.expected_within_suggested === false"
                      text="Expected MTD exceeds Suggested MTD"
                    >
                      <UIcon
                        name="i-lucide-triangle-alert"
                        class="size-3.5 text-error"
                      />
                    </UTooltip>
                  </div>
                </template>
                <template #category-cell="{ row }">
                  <StatusBadge
                    :scale="biaCategory"
                    :value="row.original.category"
                    size="sm"
                  />
                </template>
                <template #peak_loss-cell="{ row }">
                  <span :class="lossTone(row.original.peak_loss ?? row.original.fin_loss_w4)">
                    {{ formatCurrency(row.original.peak_loss ?? row.original.fin_loss_w4) }}
                  </span>
                </template>
                <template #scores-cell="{ row }">
                  <span class="tabular-nums">A: {{ row.original.reg_score_max }} · B: {{ row.original.cust_score_max }}</span>
                </template>
              </UTable>
              <div
                v-else-if="impactView === 'loss'"
                id="part1-loss-region"
                tabindex="0"
                role="region"
                aria-label="Potential cumulative financial loss (IDR)"
                class="overflow-x-auto"
              >
                <table class="w-full border-separate border-spacing-0 text-left text-xs">
                  <thead class="sticky top-0 z-20 bg-default">
                    <tr class="text-[11px] font-semibold uppercase tracking-wide text-muted">
                      <th
                        scope="col"
                        class="sticky left-0 z-30 w-10 border-b border-default bg-default py-1.5 ps-3.5 pe-2 whitespace-nowrap"
                      >
                        No
                      </th>
                      <th
                        scope="col"
                        class="sticky left-10 z-30 min-w-40 max-w-52 border-b border-r border-default bg-default py-1.5 px-2.5 whitespace-nowrap"
                      >
                        Business function
                      </th>
                      <th
                        v-for="periodLabel in impactPeriods"
                        :key="`loss-h-${periodLabel}`"
                        scope="col"
                        class="border-b border-default py-1.5 px-2.5 text-right whitespace-nowrap"
                      >
                        {{ periodLabel }}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-if="!pagedImpactFunctions.length">
                      <td
                        :colspan="impactPeriods.length + 2"
                        class="border-b border-default px-3.5 py-4 text-center text-xs text-muted"
                      >
                        No business function matches the active filter.
                      </td>
                    </tr>
                    <tr
                      v-for="fn in pagedImpactFunctions"
                      :key="`loss-${fn.seq_no}`"
                      class="group hover:bg-elevated/40"
                    >
                      <td class="sticky left-0 z-10 w-10 border-b border-default bg-default py-1.5 ps-3.5 pe-2 tabular-nums text-muted group-hover:bg-elevated/40">
                        {{ fn.seq_no }}
                      </td>
                      <td class="sticky left-10 z-10 min-w-40 max-w-52 border-b border-r border-default bg-default py-1.5 px-2.5 font-medium text-highlighted group-hover:bg-elevated/40">
                        {{ fn.name }}
                      </td>
                      <td
                        v-for="(periodLabel, idx) in impactPeriods"
                        :key="`loss-${fn.seq_no}-${periodLabel}`"
                        class="border-b border-default py-1.5 px-2.5 text-right tabular-nums whitespace-nowrap"
                        :class="[lossTone(fn.losses?.[idx]), isTriggerPeriod(fn, idx, 'loss') ? 'bg-error/10 ring-1 ring-inset ring-error/30' : '']"
                        :title="lossCellTitle(fn.losses?.[idx])"
                      >
                        {{ formatCurrency(fn.losses?.[idx] ?? 0) }}
                      </td>
                    </tr>
                  </tbody>
                  <tfoot v-if="detail.functions.length">
                    <tr class="bg-elevated/40 font-semibold text-highlighted">
                      <td class="sticky left-0 z-10 border-t border-default bg-elevated/90 py-2 ps-3.5 pe-2" />
                      <td class="sticky left-10 z-10 border-t border-r border-default bg-elevated/90 py-2 px-2.5 whitespace-nowrap">
                        Total (all {{ formatNumber(detail.functions.length, 0) }})
                      </td>
                      <td
                        v-for="(totalVal, idx) in lossPeriodTotals"
                        :key="`loss-total-${idx}`"
                        class="border-t border-default py-2 px-2.5 text-right tabular-nums whitespace-nowrap"
                      >
                        {{ formatCurrency(totalVal) }}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              <div
                v-else-if="impactView === 'scores'"
                id="part1-scores-region"
                tabindex="0"
                role="region"
                aria-label="Potential regulatory and customer service impact scores"
                class="overflow-x-auto"
              >
                <table class="w-full border-separate border-spacing-0 text-left text-xs">
                  <thead class="sticky top-0 z-20 bg-default">
                    <tr class="text-[11px] font-semibold uppercase tracking-wide text-muted">
                      <th
                        scope="col"
                        class="sticky left-0 z-30 w-10 border-b border-default bg-default py-1.5 ps-3.5 pe-2 whitespace-nowrap"
                      >
                        No
                      </th>
                      <th
                        scope="col"
                        class="sticky left-10 z-30 min-w-40 max-w-52 border-b border-r border-default bg-default py-1.5 px-2.5 whitespace-nowrap"
                      >
                        Business function
                      </th>
                      <th
                        scope="col"
                        class="border-b border-default py-1.5 px-2.5 whitespace-nowrap"
                      >
                        Impact
                      </th>
                      <th
                        v-for="periodLabel in impactPeriods"
                        :key="`score-h-${periodLabel}`"
                        scope="col"
                        class="border-b border-default py-1.5 px-2.5 text-center whitespace-nowrap"
                      >
                        {{ periodLabel }}
                      </th>
                      <th
                        scope="col"
                        class="border-b border-default py-1.5 px-2.5 text-right whitespace-nowrap"
                      >
                        Suggested MTD
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-if="!pagedImpactFunctions.length">
                      <td
                        :colspan="impactPeriods.length + 4"
                        class="border-b border-default px-3.5 py-4 text-center text-xs text-muted"
                      >
                        No business function matches the active filter.
                      </td>
                    </tr>
                    <template
                      v-for="fn in pagedImpactFunctions"
                      :key="`score-${fn.seq_no}`"
                    >
                      <tr>
                        <td
                          rowspan="2"
                          class="sticky left-0 z-10 w-10 border-b border-default bg-default py-1.5 ps-3.5 pe-2 align-top tabular-nums text-muted"
                        >
                          {{ fn.seq_no }}
                        </td>
                        <td
                          rowspan="2"
                          class="sticky left-10 z-10 min-w-40 max-w-52 border-b border-r border-default bg-default py-1.5 px-2.5 align-top font-medium text-highlighted"
                        >
                          {{ fn.name }}
                        </td>
                        <td class="border-b border-default/60 py-1.5 px-2.5 text-[11px] font-medium text-muted whitespace-nowrap">
                          Regulatory (A)
                        </td>
                        <td
                          v-for="(periodLabel, idx) in impactPeriods"
                          :key="`reg-${fn.seq_no}-${periodLabel}`"
                          class="border-b border-default/60 py-1.5 px-2.5 text-center tabular-nums"
                          :class="[scoreTone(fn.regulatory_scores?.[idx]), isTriggerPeriod(fn, idx, 'regulatory') ? 'bg-error/10 ring-1 ring-inset ring-error/30' : '']"
                          :title="impactScoreTitle('regulatory', fn.regulatory_scores?.[idx])"
                        >
                          {{ fn.regulatory_scores?.[idx] ?? '—' }}
                        </td>
                        <td
                          rowspan="2"
                          class="border-b border-default py-1.5 px-2.5 text-right align-top"
                        >
                          <p class="font-medium text-highlighted whitespace-nowrap">
                            {{ fn.suggested_mtd }}
                          </p>
                          <p
                            v-if="fn.suggested_mtd_matches === false && fn.computed_suggested_mtd"
                            class="mt-0.5 text-[11px] font-medium text-warning whitespace-nowrap"
                          >
                            Rule suggests: {{ fn.computed_suggested_mtd }}
                          </p>
                          <p
                            v-if="triggerSummary(fn)"
                            class="mt-0.5 max-w-52 text-[11px] leading-snug text-muted"
                          >
                            {{ triggerSummary(fn) }}
                          </p>
                        </td>
                      </tr>
                      <tr class="bg-elevated/30">
                        <td class="border-b border-default py-1.5 px-2.5 text-[11px] font-medium text-muted whitespace-nowrap">
                          Customer (B)
                        </td>
                        <td
                          v-for="(periodLabel, idx) in impactPeriods"
                          :key="`cust-${fn.seq_no}-${periodLabel}`"
                          class="border-b border-default py-1.5 px-2.5 text-center tabular-nums"
                          :class="[scoreTone(fn.customer_scores?.[idx]), isTriggerPeriod(fn, idx, 'customer') ? 'bg-error/10 ring-1 ring-inset ring-error/30' : '']"
                          :title="impactScoreTitle('customer', fn.customer_scores?.[idx])"
                        >
                          {{ fn.customer_scores?.[idx] ?? '—' }}
                        </td>
                      </tr>
                    </template>
                  </tbody>
                </table>
              </div>
              <TablePagination
                v-if="impactView !== 'reference'"
                v-model:page="impactPage"
                v-model:per-page="impactPerPage"
                page-sizes
                compact
                :total="filteredImpactFunctions.length"
                label="Impact functions"
              />
            </UCard>

            <template v-if="impactView === 'reference'">
              <UCard
                v-if="detail.impact_reference"
                :ui="DETAIL_CARD_UI"
              >
                <template #header>
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <h2 class="text-sm font-semibold text-highlighted">
                      Impact reference matrix (Config {{ detail.config_version || 'active' }})
                    </h2>
                    <span class="text-xs text-muted">
                      Alert threshold: &gt; {{ formatCurrency(detail.impact_reference.loss_alert_idr) }} or Score ≥ {{ detail.impact_reference.score_alert }}
                    </span>
                  </div>
                </template>
                <div class="grid gap-4 lg:grid-cols-2">
                  <div v-if="detail.impact_reference.financial_bands.length">
                    <h3 class="text-[11px] font-semibold uppercase tracking-wide text-muted">
                      Potential cumulative financial loss matrix
                    </h3>
                    <dl class="mt-1.5 divide-y divide-default text-xs">
                      <div
                        v-for="band in detail.impact_reference.financial_bands"
                        :key="band.code"
                        class="flex items-baseline justify-between gap-3 py-1.5"
                      >
                        <dt class="font-medium text-highlighted">
                          {{ band.label }}
                        </dt>
                        <dd class="text-right text-muted tabular-nums">
                          {{ band.description }}
                        </dd>
                      </div>
                    </dl>
                  </div>
                  <div v-if="detail.impact_reference.impact_matrix.length">
                    <h3 class="text-[11px] font-semibold uppercase tracking-wide text-muted">
                      Regulatory (A) &amp; customer service (B) matrix
                    </h3>
                    <div class="mt-1.5 divide-y divide-default text-xs">
                      <div
                        v-for="item in detail.impact_reference.impact_matrix"
                        :key="item.score"
                        class="py-1.5"
                      >
                        <p
                          class="font-semibold"
                          :class="scoreTone(item.score)"
                        >
                          Score {{ item.score }}
                        </p>
                        <p class="mt-0.5 text-muted">
                          <span class="font-medium text-highlighted">Regulatory (A):</span> {{ item.regulatory }}
                        </p>
                        <p class="mt-0.5 text-muted">
                          <span class="font-medium text-highlighted">Customer (B):</span> {{ item.customer }}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
                <div
                  v-if="detail.impact_reference.expected_mtd?.length"
                  class="mt-3 border-t border-default pt-3"
                >
                  <h3 class="text-[11px] font-semibold uppercase tracking-wide text-muted">
                    Expected MTD → Business Function Category mapping (Config {{ detail.config_version || 'active' }})
                  </h3>
                  <div class="mt-1.5 flex flex-wrap gap-1.5">
                    <div
                      v-for="row in detail.impact_reference.expected_mtd"
                      :key="row.value"
                      class="inline-flex items-center gap-1.5 rounded-md border border-default px-2 py-0.5 text-xs"
                    >
                      <span class="font-medium text-highlighted">{{ row.value }}</span>
                      <span class="text-muted">→</span>
                      <StatusBadge
                        :scale="biaCategory"
                        :value="row.category"
                        size="sm"
                      />
                    </div>
                  </div>
                </div>
                <div
                  v-if="detail.guides?.suggested_mtd || detail.guides?.expected_mtd"
                  class="mt-3 space-y-1 border-t border-default pt-2.5 text-xs text-muted"
                >
                  <p v-if="detail.guides?.suggested_mtd">
                    <span class="font-medium text-highlighted">Suggested MTD guide:</span> {{ detail.guides.suggested_mtd }}
                  </p>
                  <p v-if="detail.guides?.expected_mtd">
                    <span class="font-medium text-highlighted">Expected MTD guide:</span> {{ detail.guides.expected_mtd }}
                  </p>
                </div>
              </UCard>

              <UCard :ui="DETAIL_CARD_UI">
                <template #header>
                  <h2 class="text-sm font-semibold text-highlighted">
                    Financial loss formula &amp; rating justifications (Part 1)
                  </h2>
                </template>
                <dl class="divide-y divide-default text-xs sm:text-[13px]">
                  <div class="grid grid-cols-3 gap-3 py-1.5 sm:py-2">
                    <dt class="text-muted">
                      Financial loss formula
                    </dt>
                    <dd class="col-span-2 whitespace-pre-line">
                      <span v-if="detail.notes?.loss_formula">{{ detail.notes.loss_formula }}</span>
                      <UBadge
                        v-else
                        color="warning"
                        variant="subtle"
                        size="xs"
                        label="Not provided"
                      />
                    </dd>
                  </div>
                  <div
                    v-if="detail.notes?.justification_regulatory || !hasPart1Notes"
                    class="grid grid-cols-3 gap-3 py-1.5 sm:py-2"
                  >
                    <dt class="text-muted">
                      Regulatory impact (A)
                    </dt>
                    <dd class="col-span-2 whitespace-pre-line text-muted">
                      {{ detail.notes?.justification_regulatory || '—' }}
                    </dd>
                  </div>
                  <div
                    v-if="detail.notes?.justification_customer || !hasPart1Notes"
                    class="grid grid-cols-3 gap-3 py-1.5 sm:py-2"
                  >
                    <dt class="text-muted">
                      Customer service impact (B)
                    </dt>
                    <dd class="col-span-2 whitespace-pre-line text-muted">
                      {{ detail.notes?.justification_customer || '—' }}
                    </dd>
                  </div>
                </dl>
              </UCard>
            </template>
          </div>

          <div
            v-show="functionPart === 'dependencies'"
            class="space-y-3.5"
          >
            <div class="space-y-2">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div
                  class="inline-flex flex-wrap items-center gap-1 rounded-md border border-default bg-elevated/40 p-0.5 text-xs"
                  role="tablist"
                  aria-label="Dependency type"
                >
                  <button
                    v-for="tabOpt in depViewTabs"
                    :key="tabOpt.value"
                    type="button"
                    role="tab"
                    :aria-selected="depsView === tabOpt.value"
                    class="inline-flex items-center gap-1.5 rounded px-2.5 py-1 font-medium transition"
                    :class="depsView === tabOpt.value ? 'bg-default text-highlighted shadow-xs' : 'text-muted hover:text-highlighted'"
                    @click="depsView = tabOpt.value"
                  >
                    <span>{{ tabOpt.label }}</span>
                    <span
                      v-if="tabOpt.count !== undefined"
                      class="rounded bg-elevated px-1 py-0 text-[10px] text-muted tabular-nums"
                    >
                      {{ formatNumber(tabOpt.count, 0) }}
                    </span>
                  </button>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                  <div
                    class="inline-flex shrink-0 rounded-md border border-default p-0.5 text-xs"
                    role="group"
                    aria-label="Filter dependency functions"
                  >
                    <button
                      type="button"
                      class="rounded px-2 py-0.5 font-medium transition"
                      :class="depsFilter === 'all' ? 'bg-elevated text-highlighted shadow-xs' : 'text-muted hover:text-highlighted'"
                      @click="depsFilter = 'all'"
                    >
                      All functions ({{ detail.functions.length }})
                    </button>
                    <button
                      type="button"
                      class="rounded px-2 py-0.5 font-medium transition"
                      :class="depsFilter === 'issues' ? 'bg-elevated text-highlighted shadow-xs' : 'text-muted hover:text-highlighted'"
                      @click="depsFilter = 'issues'"
                    >
                      With gaps / alerts ({{ detail.functions.filter(fnHasDepIssue).length }})
                    </button>
                  </div>
                  <UButton
                    color="neutral"
                    variant="outline"
                    size="xs"
                    icon="i-lucide-file-spreadsheet"
                    label="Export to Excel"
                    :loading="sectionExporter.busy.value && activeExportSection === 'dependencies'"
                    :disabled="sectionExporter.busy.value"
                    @click="exportDetailSection('dependencies')"
                  />
                </div>
              </div>
              <div
                v-if="(depsView !== 'non_it' && detail.guides?.it_dependency) || (depsView !== 'it' && detail.guides?.non_it_dependency)"
                class="space-y-0.5 text-xs text-muted"
              >
                <p v-if="depsView !== 'non_it' && detail.guides?.it_dependency">
                  <span class="font-medium text-highlighted">IT dependency guide:</span> {{ detail.guides.it_dependency }}
                </p>
                <p v-if="depsView !== 'it' && detail.guides?.non_it_dependency">
                  <span class="font-medium text-highlighted">Non-IT dependency guide:</span> {{ detail.guides.non_it_dependency }}
                </p>
              </div>
            </div>

            <UCard
              v-if="showDepJustificationsCard"
              :ui="DETAIL_CARD_UI"
            >
              <template #header>
                <h2 class="text-sm font-semibold text-highlighted">
                  {{ depsView === 'it'
                    ? 'IT RTO justification (Part 2a)'
                    : depsView === 'non_it'
                      ? 'Non-IT dependency justification (Part 2b)'
                      : 'RTO & dependency justifications (Part 2a & Part 2b)' }}
                </h2>
              </template>
              <dl class="divide-y divide-default text-xs sm:text-[13px]">
                <div
                  v-if="depsView !== 'non_it' && (detail.notes?.justification_rto || detailSummary.missingRtoJustification)"
                  data-gap-target="dep-rto-note"
                  class="grid grid-cols-3 gap-3 rounded-md px-2 -mx-2 py-1.5 sm:py-2"
                  :class="isGapTargetActive('dep-rto-note') ? 'gap-flash-box' : ''"
                >
                  <dt class="text-muted">
                    IT RTO justification (Part 2a)
                  </dt>
                  <dd class="col-span-2 whitespace-pre-line">
                    <span v-if="detail.notes?.justification_rto">{{ detail.notes.justification_rto }}</span>
                    <UBadge
                      v-else
                      color="error"
                      variant="subtle"
                      size="xs"
                      label="Required (an IT RTO ≥ Expected MTD)"
                    />
                  </dd>
                </div>
                <div
                  v-if="depsView !== 'it' && (detail.notes?.justification_dependency || detailSummary.missingDepJustification)"
                  class="grid grid-cols-3 gap-3 py-1.5 sm:py-2"
                >
                  <dt class="text-muted">
                    Dependency capacity / MTD justification (Part 2b)
                  </dt>
                  <dd class="col-span-2 whitespace-pre-line">
                    <span v-if="detail.notes?.justification_dependency">{{ detail.notes.justification_dependency }}</span>
                    <UBadge
                      v-else
                      color="error"
                      variant="subtle"
                      size="xs"
                      label="Required (misaligned capacity or MTD)"
                    />
                  </dd>
                </div>
              </dl>
            </UCard>

            <UCard
              v-if="!displayedDepFunctions.length"
              :ui="DETAIL_CARD_UI"
            >
              <p class="py-4 text-center text-xs text-muted">
                {{ hasFnFilters
                  ? 'No business function matches the active filter.'
                  : depsView === 'it'
                    ? 'No business function has IT dependency gaps or alerts.'
                    : depsView === 'non_it'
                      ? 'No business function has non-IT dependency gaps or alerts.'
                      : 'No business function has IT or non-IT dependency gaps or alerts.' }}
              </p>
            </UCard>

            <div
              v-else
              class="grid items-start gap-3.5 lg:grid-cols-[15.5rem_minmax(0,1fr)]"
            >
              <UCard
                class="lg:sticky lg:top-4"
                :ui="{ header: 'px-3 py-2 sm:px-3.5', body: 'p-1.5 sm:p-1.5' }"
              >
                <template #header>
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-[11px] font-semibold uppercase tracking-wide text-muted">
                      Business functions
                    </span>
                    <UBadge
                      color="neutral"
                      variant="subtle"
                      size="xs"
                      :label="String(displayedDepFunctions.length)"
                    />
                  </div>
                </template>
                <ul
                  class="max-h-[34rem] space-y-0.5 overflow-y-auto pe-1"
                  role="list"
                >
                  <li
                    v-for="item in displayedDepFunctions"
                    :key="`dep-nav-${item.seq_no}`"
                  >
                    <button
                      type="button"
                      class="flex w-full items-start justify-between gap-1.5 rounded-md px-2 py-1.5 text-left transition hover:bg-elevated"
                      :class="selectedDepFn?.seq_no === item.seq_no ? 'bg-primary/10 font-medium text-primary ring-1 ring-inset ring-primary/30' : ''"
                      :aria-current="selectedDepFn?.seq_no === item.seq_no ? 'true' : undefined"
                      @click="selectedDepSeqNo = item.seq_no"
                    >
                      <div class="min-w-0 flex-1">
                        <p class="truncate text-xs">
                          {{ item.seq_no }}. {{ item.name }}
                        </p>
                        <p class="mt-0.5 truncate text-[11px] text-muted">
                          <template v-if="depsView === 'it'">
                            {{ item.category }} · {{ plural(item.it_dependencies.length, 'IT app') }}
                          </template>
                          <template v-else-if="depsView === 'non_it'">
                            {{ item.category }} · {{ plural(item.non_it_dependencies.length, 'Non-IT dep') }}
                          </template>
                          <template v-else>
                            {{ item.category }} · {{ item.it_dependencies.length }} IT · {{ item.non_it_dependencies.length }} Non-IT
                          </template>
                        </p>
                      </div>
                      <UBadge
                        v-if="fnHasDepIssue(item)"
                        color="error"
                        variant="subtle"
                        size="xs"
                        label="Gap"
                        class="mt-0.5 shrink-0"
                      />
                    </button>
                  </li>
                </ul>
              </UCard>

              <UCard
                v-for="fn in (selectedDepFn ? [selectedDepFn] : [])"
                :key="fn.seq_no"
                :data-gap-target="gapKey('dep-fn', fn.seq_no)"
                :class="activeGapRow === gapKey('dep-fn', fn.seq_no) ? 'gap-flash-box' : ''"
                :ui="DETAIL_CARD_UI"
              >
                <template #header>
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 class="text-sm font-semibold text-highlighted">
                        {{ fn.seq_no }}. {{ fn.name }}
                      </h2>
                      <p class="mt-0.5 text-xs text-muted">
                        Suggested MTD: <span class="font-medium text-highlighted">{{ fn.suggested_mtd }}</span> ·
                        Expected MTD:
                        <span :class="fn.expected_within_suggested === false ? 'font-medium text-error' : 'font-medium text-highlighted'">
                          {{ fn.expected_mtd }}
                        </span> ·
                        Planned capacity: <span class="font-medium text-highlighted">{{ fn.planned_capacity }}</span>
                      </p>
                    </div>
                    <div class="flex flex-wrap items-center gap-1.5">
                      <StatusBadge
                        :scale="biaCategory"
                        :value="fn.category"
                        size="sm"
                      />
                      <div class="inline-flex items-center gap-0.5 rounded-md border border-default px-1 py-0.5 text-xs text-muted">
                        <UButton
                          color="neutral"
                          variant="ghost"
                          size="xs"
                          icon="i-lucide-chevron-left"
                          aria-label="Previous business function"
                          :disabled="selectedDepIndex <= 0"
                          @click="selectRelativeDep(-1)"
                        />
                        <span class="px-1 tabular-nums text-[11px]">
                          {{ selectedDepIndex + 1 }} / {{ displayedDepFunctions.length }}
                        </span>
                        <UButton
                          color="neutral"
                          variant="ghost"
                          size="xs"
                          icon="i-lucide-chevron-right"
                          aria-label="Next business function"
                          :disabled="selectedDepIndex < 0 || selectedDepIndex >= displayedDepFunctions.length - 1"
                          @click="selectRelativeDep(1)"
                        />
                      </div>
                    </div>
                  </div>
                </template>

                <div class="space-y-3">
                  <template v-if="depsView !== 'non_it'">
                    <div
                      v-for="itSection in itDependencySections(fn)"
                      :key="`${fn.seq_no}-it-${itSection.key}`"
                    >
                      <div class="flex items-center justify-between gap-2">
                        <h3 class="text-xs font-semibold text-highlighted">
                          {{ itSection.title }}
                        </h3>
                        <UBadge
                          v-if="itSection.rows.length"
                          color="neutral"
                          variant="subtle"
                          size="xs"
                          :label="plural(itSection.rows.length, 'app')"
                        />
                      </div>
                      <div
                        tabindex="0"
                        role="region"
                        :aria-label="`${fn.name} — ${itSection.title}`"
                        class="mt-1.5 overflow-x-auto"
                      >
                        <table class="w-full text-left text-xs">
                          <thead class="border-b border-default bg-muted text-[11px] uppercase text-muted">
                            <tr>
                              <th
                                scope="col"
                                class="px-2.5 py-1.5 whitespace-nowrap"
                              >
                                Application
                              </th>
                              <th
                                scope="col"
                                class="px-2.5 py-1.5 whitespace-nowrap"
                              >
                                <span class="inline-flex items-center gap-1">
                                  <span>Committed RTO</span>
                                  <UTooltip :text="detail.guides?.rto || 'Recovery Time Objective — target maximum time to restore the IT application.'">
                                    <button
                                      type="button"
                                      aria-label="About Committed RTO"
                                      class="inline-flex items-center rounded text-muted hover:text-highlighted focus-visible:outline-2 focus-visible:outline-primary"
                                    >
                                      <UIcon
                                        name="i-lucide-info"
                                        class="size-3"
                                        aria-hidden="true"
                                      />
                                    </button>
                                  </UTooltip>
                                </span>
                              </th>
                              <th
                                scope="col"
                                class="px-2.5 py-1.5 whitespace-nowrap"
                              >
                                <span class="inline-flex items-center gap-1">
                                  <span>Committed RPO</span>
                                  <UTooltip :text="detail.guides?.rpo || 'Recovery Point Objective — maximum acceptable data loss (LST, LSB, or LDB).'">
                                    <button
                                      type="button"
                                      aria-label="About Committed RPO"
                                      class="inline-flex items-center rounded text-muted hover:text-highlighted focus-visible:outline-2 focus-visible:outline-primary"
                                    >
                                      <UIcon
                                        name="i-lucide-info"
                                        class="size-3"
                                        aria-hidden="true"
                                      />
                                    </button>
                                  </UTooltip>
                                </span>
                              </th>
                              <th
                                scope="col"
                                class="px-2.5 py-1.5 whitespace-nowrap"
                              >
                                Workaround
                              </th>
                              <th
                                scope="col"
                                class="px-2.5 py-1.5 whitespace-nowrap"
                              >
                                Backlog clear
                              </th>
                              <th
                                scope="col"
                                class="px-2.5 py-1.5 whitespace-nowrap"
                              >
                                <span class="inline-flex items-center gap-1">
                                  <span>DAAT</span>
                                  <UTooltip :text="detail.guides?.daat || 'Damage Assessment & Activation Time (Expected MTD − RTO − Backlog). Negative means RTO + backlog exceeds MTD.'">
                                    <button
                                      type="button"
                                      aria-label="About DAAT"
                                      class="inline-flex items-center rounded text-muted hover:text-highlighted focus-visible:outline-2 focus-visible:outline-primary"
                                    >
                                      <UIcon
                                        name="i-lucide-info"
                                        class="size-3"
                                        aria-hidden="true"
                                      />
                                    </button>
                                  </UTooltip>
                                </span>
                              </th>
                              <th
                                scope="col"
                                class="px-2.5 py-1.5 whitespace-nowrap"
                              >
                                System usage
                              </th>
                              <th
                                scope="col"
                                class="px-2.5 py-1.5 whitespace-nowrap"
                              >
                                Workaround critical gaps
                              </th>
                            </tr>
                          </thead>
                          <tbody class="divide-y divide-default">
                            <tr v-if="!itSection.rows.length">
                              <td
                                colspan="8"
                                class="px-2.5 py-2 text-xs text-muted"
                              >
                                {{ itSection.empty }}
                              </td>
                            </tr>
                            <tr
                              v-for="dep in itSection.rows"
                              :key="`${itSection.key}-${dep.app_code}-${dep.app_name}`"
                              :data-gap-target="gapKey('dep-it', fn.seq_no, dep.app_name || dep.app_code)"
                              :class="isGapTargetActive(gapKey('dep-it', fn.seq_no, dep.app_name || dep.app_code)) ? 'gap-flash-row' : ''"
                            >
                              <td class="px-2.5 py-1.5 font-medium text-highlighted">
                                <template v-if="dep.app_name?.trim().toUpperCase() === 'NA'">
                                  <span class="text-muted">No IT application dependency (NA)</span>
                                </template>
                                <template v-else>
                                  {{ dep.app_name }}
                                </template>
                              </td>
                              <td class="px-2.5 py-1.5 tabular-nums whitespace-nowrap">
                                <div class="inline-flex items-center gap-1">
                                  <span :class="dep.rto_reaches_mtd ? 'font-medium text-warning' : ''">
                                    {{ dep.rto }}
                                  </span>
                                  <UTooltip
                                    v-if="dep.rto_reaches_mtd"
                                    text="RTO ≥ Expected MTD — requires Part 2a justification"
                                  >
                                    <UIcon
                                      name="i-lucide-triangle-alert"
                                      class="size-3.5 text-warning"
                                    />
                                  </UTooltip>
                                </div>
                              </td>
                              <td class="px-2.5 py-1.5 font-mono text-xs whitespace-nowrap">
                                {{ dep.rpo }}
                              </td>
                              <td class="px-2.5 py-1.5 whitespace-nowrap">
                                {{ dep.workaround }}
                              </td>
                              <td class="px-2.5 py-1.5 whitespace-nowrap">
                                {{ dep.backlog_time }}
                              </td>
                              <td class="px-2.5 py-1.5 whitespace-nowrap">
                                <div class="inline-flex items-center gap-1">
                                  <span :class="dep.daat_negative || dep.daat.startsWith('-') ? 'font-medium text-error' : ''">
                                    {{ dep.daat }}
                                  </span>
                                  <UBadge
                                    v-if="dep.daat && dep.daat !== '—' && dep.daat.toUpperCase() !== 'NA'"
                                    :color="dep.daat_negative || dep.daat.startsWith('-') ? 'error' : 'success'"
                                    variant="subtle"
                                    size="xs"
                                    :label="dep.daat_negative || dep.daat.startsWith('-') ? 'Gap' : 'OK'"
                                  />
                                  <UTooltip
                                    v-if="dep.daat_warnings?.length"
                                    :text="dep.daat_warnings.join(' ')"
                                  >
                                    <UIcon
                                      name="i-lucide-info"
                                      class="size-3.5 text-muted"
                                    />
                                  </UTooltip>
                                </div>
                              </td>
                              <td class="px-2.5 py-1.5 whitespace-nowrap">
                                {{ dep.system_usage }}
                              </td>
                              <td class="px-2.5 py-1.5 text-muted">
                                <UBadge
                                  v-if="dep.workaround_gap_required && !dep.critical_gap"
                                  color="error"
                                  variant="subtle"
                                  size="xs"
                                  label="Mandatory gap note missing"
                                />
                                <template v-else>
                                  {{ dep.critical_gap || '—' }}
                                </template>
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </template>

                  <template v-if="depsView !== 'it'">
                    <div
                      v-for="section in nonItDependencySections(fn)"
                      :key="`${fn.seq_no}-${section.key}`"
                    >
                      <h3 class="text-xs font-semibold text-highlighted">
                        {{ section.title }}
                      </h3>
                      <div
                        tabindex="0"
                        role="region"
                        :aria-label="`${fn.name} — ${section.title}`"
                        class="mt-1.5 overflow-x-auto"
                      >
                        <table class="w-full text-left text-xs">
                          <thead class="border-b border-default bg-muted text-[11px] uppercase text-muted">
                            <tr>
                              <th
                                scope="col"
                                class="px-2.5 py-1.5"
                              >
                                Party / business unit
                              </th>
                              <th
                                scope="col"
                                class="px-2.5 py-1.5"
                              >
                                Planned capacity
                              </th>
                              <th
                                scope="col"
                                class="px-2.5 py-1.5"
                              >
                                Expected MTD
                              </th>
                              <th
                                scope="col"
                                class="px-2.5 py-1.5"
                              >
                                SLA
                              </th>
                              <th
                                scope="col"
                                class="px-2.5 py-1.5"
                              >
                                Outsourcing
                              </th>
                              <th
                                scope="col"
                                class="px-2.5 py-1.5"
                              >
                                Material service
                              </th>
                              <th
                                scope="col"
                                class="px-2.5 py-1.5"
                              >
                                Alignment
                              </th>
                              <th
                                scope="col"
                                class="px-2.5 py-1.5"
                              >
                                Justification
                              </th>
                            </tr>
                          </thead>
                          <tbody class="divide-y divide-default">
                            <tr v-if="!section.rows.length">
                              <td
                                colspan="8"
                                class="px-2.5 py-2 text-xs text-muted"
                              >
                                {{ section.empty }}
                              </td>
                            </tr>
                            <tr
                              v-for="(ndep, idx) in section.rows"
                              :key="idx"
                              :data-gap-target="gapKey('dep-nonit', fn.seq_no, section.key, ndep.party_name)"
                              :class="isGapTargetActive(gapKey('dep-nonit', fn.seq_no, section.key, ndep.party_name)) ? 'gap-flash-row' : ''"
                            >
                              <td class="px-2.5 py-1.5 font-medium text-highlighted">
                                {{ ndep.party_name }}
                              </td>
                              <td class="px-2.5 py-1.5 tabular-nums">
                                {{ ndep.planned_capacity }}
                              </td>
                              <td class="px-2.5 py-1.5">
                                {{ ndep.expected_mtd }}
                              </td>
                              <td class="px-2.5 py-1.5">
                                {{ ndep.sla }}
                              </td>
                              <td class="px-2.5 py-1.5">
                                {{ ndep.is_outsourcing }}
                              </td>
                              <td class="px-2.5 py-1.5">
                                {{ ndep.is_material }}
                              </td>
                              <td class="px-2.5 py-1.5">
                                <UTooltip
                                  v-if="ndep.alignment_warnings?.length"
                                  :text="ndep.alignment_warnings.join(' ')"
                                >
                                  <UBadge
                                    color="warning"
                                    variant="subtle"
                                    size="xs"
                                    label="Needs justification"
                                  />
                                </UTooltip>
                                <UBadge
                                  v-else
                                  color="success"
                                  variant="subtle"
                                  size="xs"
                                  label="Aligned"
                                />
                              </td>
                              <td class="max-w-xs px-2.5 py-1.5 whitespace-pre-line text-xs text-muted">
                                <span
                                  v-if="ndep.justification"
                                  class="text-default"
                                >{{ ndep.justification }}</span>
                                <UBadge
                                  v-else-if="ndep.alignment_warnings?.length && !detail.notes?.justification_dependency"
                                  color="error"
                                  variant="subtle"
                                  size="xs"
                                  label="Required"
                                />
                                <template v-else>
                                  —
                                </template>
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </template>
                </div>
              </UCard>
            </div>
          </div>

          <div
            v-show="functionPart === 'recovery'"
            class="space-y-3.5"
          >
            <UCard :ui="TABLE_CARD_UI">
              <div class="flex flex-wrap items-start justify-between gap-2.5 border-b border-default px-3.5 py-2.5">
                <div class="min-w-0 flex-1 space-y-1">
                  <p class="text-xs text-muted">
                    Part 3: full recovery strategies, staffing, BCP seats, alternate-site equipment, and vital records.
                  </p>
                  <p
                    v-if="detail.guides?.recovery"
                    class="text-xs text-muted"
                  >
                    <span class="font-medium text-highlighted">Recovery guide (Config {{ detail.config_version || 'active' }}):</span> {{ detail.guides.recovery }}
                  </p>
                  <p
                    v-if="detail.guides?.alternate_site"
                    class="text-xs text-muted"
                  >
                    <span class="font-medium text-highlighted">Alternate site guide:</span> {{ detail.guides.alternate_site }}
                  </p>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                  <div
                    class="inline-flex shrink-0 rounded-md border border-default p-0.5 text-xs"
                    role="group"
                    aria-label="Filter recovery functions"
                  >
                    <button
                      type="button"
                      class="rounded px-2.5 py-1 font-medium transition"
                      :class="!recoveryIssuesOnly ? 'bg-elevated text-highlighted shadow-xs' : 'text-muted hover:text-highlighted'"
                      @click="recoveryIssuesOnly = false"
                    >
                      All ({{ filteredFunctions.length }})
                    </button>
                    <button
                      type="button"
                      class="rounded px-2.5 py-1 font-medium transition"
                      :class="recoveryIssuesOnly ? 'bg-elevated text-highlighted shadow-xs' : 'text-muted hover:text-highlighted'"
                      @click="recoveryIssuesOnly = true"
                    >
                      With recovery gaps ({{ filteredFunctions.filter(fnHasRecoveryIssue).length }})
                    </button>
                  </div>
                  <span class="inline-flex shrink-0 items-center gap-1 text-xs text-muted">
                    <UIcon
                      name="i-lucide-move-horizontal"
                      class="size-3.5"
                    />
                    <span>Scroll horizontally · Function pinned</span>
                  </span>
                  <UButton
                    color="neutral"
                    variant="outline"
                    size="xs"
                    icon="i-lucide-file-spreadsheet"
                    label="Export to Excel"
                    :loading="sectionExporter.busy.value && activeExportSection === 'recovery'"
                    :disabled="sectionExporter.busy.value"
                    @click="exportDetailSection('recovery')"
                  />
                </div>
              </div>
              <div
                tabindex="0"
                role="region"
                aria-label="Recovery strategies and resources"
                class="overflow-x-auto"
              >
                <table class="w-full border-separate border-spacing-0 text-left text-xs">
                  <thead class="sticky top-0 z-20 bg-default">
                    <tr class="bg-elevated/60 text-[10px] font-semibold uppercase tracking-wide text-muted">
                      <th
                        colspan="2"
                        class="sticky left-0 z-30 border-b border-r border-default bg-elevated/95 py-1.5 ps-3.5 pe-2.5 backdrop-blur-xs"
                      >
                        Business function
                      </th>
                      <th
                        colspan="3"
                        class="border-b border-default px-2.5 py-1.5"
                      >
                        Target &amp; classification
                      </th>
                      <th
                        colspan="3"
                        class="border-b border-l border-default px-2.5 py-1.5"
                      >
                        Staffing &amp; recovery level
                      </th>
                      <th
                        colspan="3"
                        class="border-b border-l border-default px-2.5 py-1.5"
                      >
                        Recovery strategies
                      </th>
                      <th
                        colspan="2"
                        class="border-b border-l border-default px-2.5 py-1.5"
                      >
                        BCP seats
                      </th>
                      <th
                        colspan="5"
                        class="border-b border-l border-default px-2.5 py-1.5"
                      >
                        Alternate-site equipment
                      </th>
                      <th
                        colspan="2"
                        class="border-b border-l border-default ps-2.5 pe-3.5 py-1.5"
                      >
                        Vital records
                      </th>
                    </tr>
                    <tr class="bg-default text-[11px] font-semibold uppercase tracking-wide text-muted">
                      <th class="sticky left-0 z-30 w-10 border-b border-default bg-default py-1.5 ps-3.5 pe-2 whitespace-nowrap">
                        No
                      </th>
                      <th class="sticky left-10 z-30 min-w-40 max-w-52 border-b border-r border-default bg-default px-2.5 py-1.5 whitespace-nowrap">
                        Name of business function
                      </th>
                      <th class="border-b border-default px-2.5 py-1.5 whitespace-nowrap">
                        Planned capacity
                      </th>
                      <th class="border-b border-default px-2.5 py-1.5 whitespace-nowrap">
                        Category
                      </th>
                      <th class="border-b border-default px-2.5 py-1.5 whitespace-nowrap">
                        Expected MTD
                      </th>
                      <th class="border-b border-l border-default px-2.5 py-1.5 text-right whitespace-nowrap">
                        Total staff
                      </th>
                      <th class="border-b border-default px-2.5 py-1.5 text-right whitespace-nowrap">
                        Staff required
                      </th>
                      <th class="border-b border-default px-2.5 py-1.5 whitespace-nowrap">
                        Recovery level
                      </th>
                      <th class="min-w-44 border-b border-l border-default px-2.5 py-1.5 whitespace-nowrap">
                        Prioritization strategy
                      </th>
                      <th class="min-w-44 border-b border-default px-2.5 py-1.5 whitespace-nowrap">
                        Outstanding strategy
                      </th>
                      <th class="min-w-36 border-b border-default px-2.5 py-1.5 whitespace-nowrap">
                        Alternate site strategy
                      </th>
                      <th class="border-b border-l border-default px-2.5 py-1.5 text-right whitespace-nowrap">
                        Current seats
                      </th>
                      <th class="border-b border-default px-2.5 py-1.5 text-right whitespace-nowrap">
                        Seats required
                      </th>
                      <th class="border-b border-l border-default px-2.5 py-1.5 text-right whitespace-nowrap">
                        PC
                      </th>
                      <th class="border-b border-default px-2.5 py-1.5 text-right whitespace-nowrap">
                        Phone (Fixed Line)
                      </th>
                      <th class="border-b border-default px-2.5 py-1.5 text-right whitespace-nowrap">
                        Fax
                      </th>
                      <th class="border-b border-default px-2.5 py-1.5 text-right whitespace-nowrap">
                        Copier
                      </th>
                      <th class="min-w-32 border-b border-default px-2.5 py-1.5 whitespace-nowrap">
                        Others
                      </th>
                      <th class="min-w-36 border-b border-l border-default px-2.5 py-1.5 whitespace-nowrap">
                        Vital record
                      </th>
                      <th class="min-w-36 border-b border-default ps-2.5 pe-3.5 py-1.5 whitespace-nowrap">
                        Vital record location
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-if="!pagedRecoveryFunctions.length">
                      <td
                        colspan="20"
                        class="px-3.5 py-4 text-center text-xs text-muted"
                      >
                        {{ hasFnFilters || recoveryIssuesOnly ? 'No business function matches the active filter.' : 'No business functions recorded.' }}
                      </td>
                    </tr>
                    <tr
                      v-for="fn in pagedRecoveryFunctions"
                      :key="`rec-${fn.seq_no}`"
                      :data-gap-target="gapKey('recovery-fn', fn.seq_no)"
                      class="group hover:bg-elevated/40"
                      :class="activeGapRow === gapKey('recovery-fn', fn.seq_no) ? 'gap-flash-row' : ''"
                    >
                      <td class="sticky left-0 z-10 w-10 border-b border-default bg-default py-2 ps-3.5 pe-2 align-top tabular-nums text-muted group-hover:bg-elevated/40">
                        {{ fn.seq_no }}
                      </td>
                      <td class="sticky left-10 z-10 min-w-40 max-w-52 border-b border-r border-default bg-default px-2.5 py-2 align-top font-medium text-highlighted group-hover:bg-elevated/40">
                        {{ fn.name }}
                      </td>
                      <td class="border-b border-default px-2.5 py-2 align-top tabular-nums whitespace-nowrap">
                        {{ fn.planned_capacity }}
                      </td>
                      <td class="border-b border-default px-2.5 py-2 align-top whitespace-nowrap">
                        <StatusBadge
                          :scale="biaCategory"
                          :value="fn.category"
                          size="sm"
                        />
                      </td>
                      <td class="border-b border-default px-2.5 py-2 align-top whitespace-nowrap">
                        {{ fn.expected_mtd }}
                      </td>
                      <td class="border-b border-l border-default px-2.5 py-2 text-right align-top tabular-nums whitespace-nowrap">
                        {{ formatNumber(fn.total_staff, 0) }}
                      </td>
                      <td
                        :data-gap-target="gapKey('recovery-cell', fn.seq_no, 'staff')"
                        class="border-b border-default px-2.5 py-2 text-right align-top tabular-nums whitespace-nowrap"
                        :class="isGapTargetActive(gapKey('recovery-cell', fn.seq_no, 'staff')) ? 'gap-flash-cell' : ''"
                      >
                        <div class="inline-flex items-center justify-end gap-1">
                          <span :class="fn.total_staff > 0 && fn.required_staff > fn.total_staff ? 'font-semibold text-warning' : ''">
                            {{ formatNumber(fn.required_staff, 0) }}
                          </span>
                          <UTooltip
                            v-if="fn.total_staff > 0 && fn.required_staff > fn.total_staff"
                            text="Required recovery staff exceeds total staff in the unit"
                          >
                            <UIcon
                              name="i-lucide-triangle-alert"
                              class="size-3.5 text-warning"
                            />
                          </UTooltip>
                        </div>
                      </td>
                      <td class="border-b border-default px-2.5 py-2 align-top tabular-nums whitespace-nowrap">
                        {{ fn.recovery_level }}
                      </td>
                      <td class="min-w-44 max-w-60 border-b border-l border-default px-2.5 py-2 align-top text-xs leading-relaxed text-default">
                        <p
                          :id="`rec-prio-${fn.seq_no}`"
                          :class="isTextExpanded(`rec-prio-${fn.seq_no}`) ? 'whitespace-pre-line break-words' : 'line-clamp-3 whitespace-pre-line'"
                        >
                          {{ fn.prioritization_strategy || '—' }}
                        </p>
                        <UButton
                          v-if="isLongText(fn.prioritization_strategy)"
                          color="neutral"
                          variant="link"
                          size="xs"
                          class="px-0"
                          :label="isTextExpanded(`rec-prio-${fn.seq_no}`) ? 'Show less' : 'Show more'"
                          :aria-expanded="isTextExpanded(`rec-prio-${fn.seq_no}`)"
                          :aria-controls="`rec-prio-${fn.seq_no}`"
                          @click="toggleTextExpanded(`rec-prio-${fn.seq_no}`)"
                        />
                      </td>
                      <td class="min-w-44 max-w-60 border-b border-default px-2.5 py-2 align-top text-xs leading-relaxed text-default">
                        <p
                          :id="`rec-out-${fn.seq_no}`"
                          :class="isTextExpanded(`rec-out-${fn.seq_no}`) ? 'whitespace-pre-line break-words' : 'line-clamp-3 whitespace-pre-line'"
                        >
                          {{ fn.outstanding_strategy || '—' }}
                        </p>
                        <UButton
                          v-if="isLongText(fn.outstanding_strategy)"
                          color="neutral"
                          variant="link"
                          size="xs"
                          class="px-0"
                          :label="isTextExpanded(`rec-out-${fn.seq_no}`) ? 'Show less' : 'Show more'"
                          :aria-expanded="isTextExpanded(`rec-out-${fn.seq_no}`)"
                          :aria-controls="`rec-out-${fn.seq_no}`"
                          @click="toggleTextExpanded(`rec-out-${fn.seq_no}`)"
                        />
                      </td>
                      <td
                        :data-gap-target="gapKey('recovery-cell', fn.seq_no, 'altsite')"
                        class="min-w-36 border-b border-default px-2.5 py-2 align-top"
                        :class="isGapTargetActive(gapKey('recovery-cell', fn.seq_no, 'altsite')) ? 'gap-flash-cell' : ''"
                      >
                        <div class="space-y-1">
                          <span class="block text-xs">{{ fn.alt_site_strategy }}</span>
                          <UTooltip
                            v-if="altSiteOffRecommendation(fn)"
                            :text="`Workbook recommends for ${fn.category}: ${altSiteOffRecommendation(fn)}`"
                          >
                            <UBadge
                              color="warning"
                              variant="subtle"
                              size="xs"
                              label="Outside category guidance"
                            />
                          </UTooltip>
                        </div>
                      </td>
                      <td class="border-b border-l border-default px-2.5 py-2 text-right align-top tabular-nums whitespace-nowrap">
                        <UTooltip
                          v-if="isWfhStrategy(fn)"
                          text="Alternate-site resource requirements exclude Work from Home (WFH)"
                        >
                          <UBadge
                            color="neutral"
                            variant="subtle"
                            size="xs"
                            label="WFH"
                          />
                        </UTooltip>
                        <span v-else>{{ formatNumber(fn.bcp_seats_current, 0) }}</span>
                      </td>
                      <td
                        :data-gap-target="gapKey('recovery-cell', fn.seq_no, 'seats')"
                        class="border-b border-default px-2.5 py-2 text-right align-top tabular-nums whitespace-nowrap"
                        :class="isGapTargetActive(gapKey('recovery-cell', fn.seq_no, 'seats')) ? 'gap-flash-cell' : ''"
                      >
                        <span
                          v-if="isWfhStrategy(fn)"
                          class="text-muted"
                        >—</span>
                        <span
                          v-else
                          :class="fn.bcp_seats_current < fn.bcp_seats_required ? 'font-semibold text-error' : ''"
                        >
                          {{ formatNumber(fn.bcp_seats_required, 0) }}
                          <template v-if="fn.bcp_seats_current < fn.bcp_seats_required">
                            (-{{ fn.bcp_seats_required - fn.bcp_seats_current }})
                          </template>
                        </span>
                      </td>
                      <td class="border-b border-l border-default px-2.5 py-2 text-right align-top tabular-nums whitespace-nowrap">
                        <span
                          v-if="isWfhStrategy(fn)"
                          class="text-muted"
                        >—</span>
                        <span v-else>{{ formatNumber(fn.equipment?.pc ?? 0, 0) }}</span>
                      </td>
                      <td class="border-b border-default px-2.5 py-2 text-right align-top tabular-nums whitespace-nowrap">
                        <span
                          v-if="isWfhStrategy(fn)"
                          class="text-muted"
                        >—</span>
                        <span v-else>{{ formatNumber(fn.equipment?.phone ?? 0, 0) }}</span>
                      </td>
                      <td class="border-b border-default px-2.5 py-2 text-right align-top tabular-nums whitespace-nowrap">
                        <span
                          v-if="isWfhStrategy(fn)"
                          class="text-muted"
                        >—</span>
                        <span v-else>{{ formatNumber(fn.equipment?.fax ?? 0, 0) }}</span>
                      </td>
                      <td class="border-b border-default px-2.5 py-2 text-right align-top tabular-nums whitespace-nowrap">
                        <span
                          v-if="isWfhStrategy(fn)"
                          class="text-muted"
                        >—</span>
                        <span v-else>{{ formatNumber(fn.equipment?.copier ?? 0, 0) }}</span>
                      </td>
                      <td class="min-w-32 max-w-48 border-b border-default px-2.5 py-2 align-top text-xs text-muted">
                        <span v-if="isWfhStrategy(fn)">Excluded (WFH)</span>
                        <span v-else>{{ fn.equipment?.others || '—' }}</span>
                      </td>
                      <td
                        :data-gap-target="gapKey('recovery-cell', fn.seq_no, 'vital')"
                        class="min-w-36 max-w-48 border-b border-l border-default px-2.5 py-2 align-top"
                        :class="isGapTargetActive(gapKey('recovery-cell', fn.seq_no, 'vital')) ? 'gap-flash-cell' : ''"
                      >
                        <UBadge
                          v-if="fn.category === 'Business Critical' && (!fn.vital_record || fn.vital_record === '—')"
                          color="error"
                          variant="subtle"
                          size="sm"
                          label="Vital record required"
                        />
                        <span
                          v-else
                          class="font-medium text-highlighted"
                        >{{ fn.vital_record }}</span>
                      </td>
                      <td class="min-w-36 max-w-48 border-b border-default ps-2.5 pe-3.5 py-2 align-top">
                        <UBadge
                          v-if="fn.category === 'Business Critical' && (!fn.vital_record_location || fn.vital_record_location === '—')"
                          color="error"
                          variant="subtle"
                          size="sm"
                          label="Storage location required"
                        />
                        <span
                          v-else
                          class="text-muted"
                        >{{ fn.vital_record_location }}</span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <TablePagination
                v-model:page="recoveryPage"
                v-model:per-page="recoveryPerPage"
                page-sizes
                compact
                :total="filteredRecoveryFunctions.length"
                label="Recovery functions"
              />
            </UCard>
          </div>

          <div
            v-show="functionPart === 'timings'"
            class="space-y-3.5"
          >
            <UCard :ui="TABLE_CARD_UI">
              <div class="flex flex-wrap items-center justify-between gap-2 border-b border-default px-3.5 py-2.5">
                <p class="text-xs text-muted">
                  Part 4: critical timing, frequency and activities that must be performed at the deadline.
                </p>
                <UButton
                  color="neutral"
                  variant="outline"
                  size="xs"
                  icon="i-lucide-file-spreadsheet"
                  label="Export to Excel"
                  :loading="sectionExporter.busy.value && activeExportSection === 'timings'"
                  :disabled="sectionExporter.busy.value"
                  @click="exportDetailSection('timings')"
                />
              </div>
              <UTable
                :data="pagedTimingFunctions"
                :columns="timingColumns"
                :ui="COMPACT_UTABLE_UI"
              >
                <template #name-cell="{ row }">
                  <span class="font-medium text-highlighted">{{ row.original.name }}</span>
                </template>
                <template #category-cell="{ row }">
                  <StatusBadge
                    :scale="biaCategory"
                    :value="row.original.category"
                    size="sm"
                  />
                </template>
                <template #description-cell="{ row }">
                  <div class="max-w-md">
                    <p
                      :id="`tim-desc-${row.original.seq_no}`"
                      class="whitespace-normal text-muted"
                      :class="isTextExpanded(`tim-desc-${row.original.seq_no}`) ? 'whitespace-pre-line break-words' : 'line-clamp-3'"
                    >
                      {{ row.original.description || '—' }}
                    </p>
                    <UButton
                      v-if="isLongText(row.original.description)"
                      color="neutral"
                      variant="link"
                      size="xs"
                      class="px-0"
                      :label="isTextExpanded(`tim-desc-${row.original.seq_no}`) ? 'Show less' : 'Show more'"
                      :aria-expanded="isTextExpanded(`tim-desc-${row.original.seq_no}`)"
                      :aria-controls="`tim-desc-${row.original.seq_no}`"
                      @click="toggleTextExpanded(`tim-desc-${row.original.seq_no}`)"
                    />
                  </div>
                </template>
                <template #critical_activity-cell="{ row }">
                  <div class="max-w-md">
                    <p
                      :id="`tim-act-${row.original.seq_no}`"
                      class="whitespace-normal"
                      :class="isTextExpanded(`tim-act-${row.original.seq_no}`) ? 'whitespace-pre-line break-words' : 'line-clamp-3'"
                    >
                      {{ row.original.critical_activity || '—' }}
                    </p>
                    <UButton
                      v-if="isLongText(row.original.critical_activity)"
                      color="neutral"
                      variant="link"
                      size="xs"
                      class="px-0"
                      :label="isTextExpanded(`tim-act-${row.original.seq_no}`) ? 'Show less' : 'Show more'"
                      :aria-expanded="isTextExpanded(`tim-act-${row.original.seq_no}`)"
                      :aria-controls="`tim-act-${row.original.seq_no}`"
                      @click="toggleTextExpanded(`tim-act-${row.original.seq_no}`)"
                    />
                  </div>
                </template>
              </UTable>
              <TablePagination
                v-model:page="timingsPage"
                v-model:per-page="timingsPerPage"
                page-sizes
                compact
                :total="filteredFunctions.length"
                label="Critical timing functions"
              />
            </UCard>
          </div>
        </div>
      </template>

      <template #approval>
        <div class="mt-3 space-y-3.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <p class="text-xs text-muted">
              Management attestation, approval sign-off steps, review comments, and approval history.
            </p>
            <UButton
              color="neutral"
              variant="outline"
              size="xs"
              icon="i-lucide-file-spreadsheet"
              label="Export to Excel"
              :loading="sectionExporter.busy.value && activeExportSection === 'signoff'"
              :disabled="sectionExporter.busy.value"
              @click="exportDetailSection('signoff')"
            />
          </div>
          <UCard
            v-if="detail.guides?.attestation"
            :ui="DETAIL_CARD_UI"
          >
            <template #header>
              <h2 class="text-sm font-semibold text-highlighted">
                Management attestation (Config {{ detail.config_version || 'active' }})
              </h2>
            </template>
            <p class="whitespace-pre-line text-xs leading-relaxed text-muted">
              {{ detail.guides.attestation }}
            </p>
          </UCard>
          <div class="grid gap-3 sm:grid-cols-2">
            <UCard
              v-for="step in detail.signoffs"
              :key="step.role"
              :ui="DETAIL_CARD_UI"
            >
              <div class="flex items-start justify-between gap-3">
                <div>
                  <p class="text-[11px] font-medium uppercase tracking-wide text-muted">
                    {{ step.label }}
                  </p>
                  <p class="mt-0.5 text-sm font-semibold text-highlighted">
                    {{ step.title }}
                  </p>
                  <p class="mt-1.5 text-xs font-medium text-default">
                    {{ step.signer_name }}
                  </p>
                  <p class="text-[11px] text-muted">
                    {{ step.signer_title }}
                  </p>
                  <p
                    v-if="step.signed_at"
                    class="mt-1.5 text-[11px] text-muted"
                  >
                    Signed {{ formatDateTime(step.signed_at) }}
                  </p>
                  <p
                    v-if="step.decision_note"
                    class="mt-1 text-xs text-error"
                  >
                    Note: {{ step.decision_note }}
                  </p>
                </div>
                <StatusBadge
                  :scale="signoffStatus"
                  :value="step.status"
                  size="sm"
                />
              </div>
            </UCard>
          </div>

          <UCard
            v-if="detail.comments?.length"
            :ui="DETAIL_CARD_UI"
          >
            <template #header>
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h2 class="text-sm font-semibold text-highlighted">
                  Review comments
                </h2>
                <span class="text-xs text-muted">{{ plural(detail.comments.length, 'comment') }}</span>
              </div>
            </template>
            <ul class="divide-y divide-default text-xs sm:text-[13px]">
              <li
                v-for="comment in detail.comments"
                :key="comment.id"
                class="space-y-1 py-2"
              >
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <UBadge
                      color="neutral"
                      variant="subtle"
                      size="xs"
                      :label="commentTabLabel(comment.tab)"
                    />
                    <span class="font-medium text-highlighted">{{ comment.author || 'Approver' }}</span>
                    <span
                      v-if="comment.role_title"
                      class="text-xs text-muted"
                    >· {{ comment.role_title }}</span>
                  </div>
                  <span
                    v-if="comment.created_at"
                    class="text-[11px] text-muted whitespace-nowrap"
                  >
                    {{ formatDateTime(comment.created_at) }}
                  </span>
                </div>
                <p class="whitespace-pre-line text-xs text-default">
                  {{ comment.body }}
                </p>
              </li>
            </ul>
          </UCard>

          <UCard
            v-if="detail.events?.length"
            :ui="DETAIL_CARD_UI"
          >
            <template #header>
              <h2 class="text-sm font-semibold text-highlighted">
                Approval &amp; reminder history
              </h2>
            </template>
            <ul class="divide-y divide-default text-xs sm:text-[13px]">
              <li
                v-for="(ev, idx) in detail.events"
                :key="idx"
                class="flex flex-wrap items-start justify-between gap-2 py-2"
              >
                <div class="min-w-0 space-y-0.5">
                  <p class="font-medium text-highlighted capitalize">
                    {{ ev.action.replaceAll('_', ' ') }}<template v-if="ev.role_title">
                      · {{ ev.role_title }}
                    </template>
                  </p>
                  <p
                    v-if="ev.note || ev.actor"
                    class="text-xs text-muted"
                  >
                    <template v-if="ev.actor">
                      {{ ev.actor }}
                    </template>
                    <template v-if="ev.actor && ev.note">
                      —
                    </template>
                    <template v-if="ev.note">
                      {{ ev.note }}
                    </template>
                  </p>
                </div>
                <span
                  v-if="ev.created_at"
                  class="text-xs text-muted whitespace-nowrap"
                >
                  {{ formatDateTime(ev.created_at) }}
                </span>
              </li>
            </ul>
          </UCard>
        </div>
      </template>

      <template #organization>
        <div class="mt-3 space-y-3.5">
          <UAlert
            v-if="detail.status === 'invalid'"
            color="error"
            variant="subtle"
            icon="i-lucide-triangle-alert"
            title="Assessment marked Invalid due to organization structure changes"
            :description="detail.invalid_reason || 'This Group was renamed, moved, or closed before this BIA was finalised; it is kept read-only for reference.'"
          />
          <UAlert
            v-else-if="detail.organization_unit?.path_changed"
            color="warning"
            variant="subtle"
            icon="i-lucide-git-compare-arrows"
            title="Organization path updated after this BIA was recorded"
            :description="`In Master Data, this unit is now located at ${orgUnitPathLabel(detail.organization_unit)}. The BIA retains its recorded Group path for auditability.`"
          />
          <UAlert
            v-else-if="detail.organization_unit && !detail.organization_unit.is_active"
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
                    {{ [detail.group.directorate, detail.group.sub_directorate, detail.group.name].filter((part) => part && part !== '—').join(' › ') || '—' }}
                  </p>
                  <p
                    v-if="detail.group.code && detail.group.code !== '—'"
                    class="text-xs text-muted"
                  >
                    Code: {{ detail.group.code }}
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
                      v-if="!detail.organization_unit || !detail.organization_unit.exists"
                      color="neutral"
                      variant="subtle"
                      size="xs"
                      label="Not in Master Data"
                    />
                    <UBadge
                      v-else-if="!detail.organization_unit.is_active"
                      color="error"
                      variant="subtle"
                      size="xs"
                      label="Closed / Inactive"
                    />
                    <UBadge
                      v-else-if="detail.organization_unit.path_changed"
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
                      v-if="detail.organization_unit?.exists"
                      class="font-medium text-highlighted"
                    >
                      {{ orgUnitPathLabel(detail.organization_unit) }}
                    </span>
                  </div>
                  <p
                    v-if="detail.organization_unit && (detail.organization_unit.code || detail.organization_unit.origin)"
                    class="text-xs text-muted"
                  >
                    <template v-if="detail.organization_unit.code">
                      Code: {{ detail.organization_unit.code }}
                    </template>
                    <template v-if="detail.organization_unit.code && detail.organization_unit.origin">
                      ·
                    </template>
                    <template v-if="detail.organization_unit.origin">
                      Source: {{ orgOriginLabel(detail.organization_unit.origin) }}
                    </template>
                  </p>
                </dd>
              </div>
              <div
                v-if="detail.invalid_reason"
                class="grid grid-cols-3 gap-3 py-2"
              >
                <dt class="text-muted">
                  Invalidation reason
                </dt>
                <dd class="col-span-2 font-medium text-error">
                  {{ detail.invalid_reason }}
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
                      v-if="detail.org_changes?.length"
                      color="neutral"
                      variant="subtle"
                      size="xs"
                      :label="String(detail.org_changes.length)"
                    />
                  </div>
                  <p class="text-xs text-muted">
                    Renames, moves, additions, and closures recorded for this Group and its parent Directorate / Sub Directorate.
                  </p>
                </div>
              </div>
            </template>

            <div
              v-if="!detail.org_changes?.length"
              class="px-4 py-8 text-center text-sm text-muted"
            >
              No organization structure changes recorded for this unit or its parent hierarchy.
            </div>
            <UTable
              v-else
              :data="detail.org_changes"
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

          <UCard :ui="DETAIL_CARD_UI">
            <template #header>
              <h2 class="text-sm font-semibold text-highlighted">
                Group Organisation Structure (RA Questionnaire Attachment)
              </h2>
            </template>
            <div
              v-if="detail.org_structure"
              class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-default p-3.5 text-sm"
            >
              <div class="flex items-center gap-3 min-w-0">
                <UIcon
                  name="i-lucide-paperclip"
                  class="size-5 shrink-0 text-muted"
                />
                <div class="min-w-0">
                  <p class="truncate font-medium text-highlighted">
                    {{ detail.org_structure.filename }}
                  </p>
                  <p class="text-xs text-muted">
                    {{ formatFileSize(detail.org_structure.size) }}
                    <template v-if="detail.org_structure.uploaded_by">
                      · Uploaded by {{ detail.org_structure.uploaded_by }}
                    </template>
                    <template v-if="detail.org_structure.uploaded_at">
                      · {{ formatDateTime(detail.org_structure.uploaded_at) }}
                    </template>
                  </p>
                </div>
              </div>
              <UButton
                :to="detail.org_structure.url"
                external
                download
                color="neutral"
                variant="outline"
                size="sm"
                icon="i-lucide-download"
                label="Download"
              />
            </div>
            <p
              v-else
              class="text-sm text-muted"
            >
              No organisation structure file attached to this BIA.
            </p>
            <BiancaOrgStructureHistory
              class="mt-3"
              :versions="detail.org_structure_versions ?? []"
            />
          </UCard>
        </div>
      </template>

      <template #appendix>
        <div class="mt-3 space-y-3.5">
          <UCard :ui="TABLE_CARD_UI">
            <div class="space-y-2.5 border-b border-default px-3.5 py-2.5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 class="text-sm font-semibold text-highlighted">
                    Business Function Criticality Summary
                  </h2>
                  <p class="text-xs text-muted">
                    For BCM use only: overview of Business Functions&apos; Criticality and Expected MTD (automatically propagated from Part 1 &amp; Part 2a).
                  </p>
                </div>
                <div class="flex flex-wrap items-center gap-1.5">
                  <UBadge
                    color="neutral"
                    variant="subtle"
                    size="xs"
                    label="For BCM Use Only"
                  />
                  <UButton
                    color="neutral"
                    variant="outline"
                    size="xs"
                    icon="i-lucide-file-spreadsheet"
                    label="Export section summary"
                    :loading="sectionExporter.busy.value && activeExportSection === 'appendix'"
                    :disabled="sectionExporter.busy.value"
                    @click="exportDetailSection('appendix')"
                  />
                  <UButton
                    size="xs"
                    icon="i-lucide-file-spreadsheet"
                    :label="`Excel (${appendixPicked.length ? `${appendixPicked.length} selected` : 'all'})`"
                    title="A report to calculate with: tables, key figures and charts"
                    :disabled="!detail.functions.length"
                    :loading="reporter.busy.value"
                    @click="exportAppendixFunctions(appendixPicked.length ? appendixPicked : undefined)"
                  />
                  <UButton
                    color="neutral"
                    variant="outline"
                    size="xs"
                    icon="i-lucide-file-spreadsheet"
                    :label="`Excel legacy (${appendixPicked.length ? `${appendixPicked.length} selected` : 'all'})`"
                    title="The BIA workbook, in the template's layout (to fill in and upload back)"
                    :disabled="!detail.functions.length"
                    :loading="exporter.busy.value"
                    @click="exportAppendixFunctions(appendixPicked.length ? appendixPicked : undefined, true)"
                  />
                </div>
              </div>
              <div class="grid gap-2.5 rounded-lg border border-default bg-elevated/40 p-2.5 text-xs sm:grid-cols-4">
                <div>
                  <span class="text-[11px] text-muted">Sub-directorate:</span>
                  <p class="mt-0.5 font-medium text-highlighted">
                    {{ detail.group.sub_directorate }}
                  </p>
                </div>
                <div>
                  <span class="text-[11px] text-muted">Group:</span>
                  <p class="mt-0.5 font-medium text-highlighted">
                    {{ detail.group.name }}
                  </p>
                </div>
                <div>
                  <span class="text-[11px] text-muted">Highest category:</span>
                  <div class="mt-0.5">
                    <StatusBadge
                      v-if="detail.highest_category"
                      :scale="biaCategory"
                      :value="detail.highest_category"
                      size="sm"
                    />
                    <span
                      v-else
                      class="text-muted"
                    >—</span>
                  </div>
                </div>
                <div>
                  <span class="text-[11px] text-muted">Shortest Expected MTD:</span>
                  <p class="mt-0.5 font-medium text-highlighted">
                    {{ detail.shortest_mtd || '—' }}
                  </p>
                </div>
              </div>
            </div>
            <ListFilterBar
              compact
              :filtered="hasAppendixFilters"
              @clear="clearAppendixFilters"
            >
              <template #search>
                <UInput
                  v-model="appendixSearch"
                  size="sm"
                  icon="i-lucide-search"
                  placeholder="Search business function..."
                  aria-label="Search appendix business functions"
                  class="w-full"
                />
              </template>
              <USelectMenu
                v-model="appendixCategory"
                size="sm"
                value-key="value"
                :items="CATEGORY_FILTER_ITEMS"
                :search-input="false"
                aria-label="Filter appendix by category"
                class="w-44"
              />
              <template #actions>
                <span class="text-xs text-muted tabular-nums">
                  {{ formatNumber(filteredAppendixFunctions.length, 0) }} of {{ formatNumber(detail.functions.length, 0) }} functions
                </span>
              </template>
            </ListFilterBar>
            <UTable
              :data="pagedAppendixFunctions"
              :columns="appendixColumns"
              :ui="COMPACT_UTABLE_UI"
            >
              <template #select-header>
                <UCheckbox
                  :model-value="allAppendixPicked ? true : appendixPicked.length ? 'indeterminate' : false"
                  aria-label="Select every function"
                  :disabled="!detail.functions.length"
                  @update:model-value="toggleAllAppendix($event === true)"
                />
              </template>
              <template #select-cell="{ row }">
                <UCheckbox
                  :model-value="appendixPicked.includes(row.original.seq_no)"
                  :aria-label="`Select ${row.original.name}`"
                  @update:model-value="toggleAppendixPick(row.original.seq_no, $event === true)"
                />
              </template>
              <template #name-cell="{ row }">
                <NuxtLink
                  :to="biancaReportPath(detail.id, row.original.seq_no)"
                  class="font-medium text-primary hover:underline"
                >
                  {{ row.original.name }}
                </NuxtLink>
              </template>
              <template #category-cell="{ row }">
                <StatusBadge
                  :scale="biaCategory"
                  :value="row.original.category"
                  size="sm"
                />
              </template>
            </UTable>
            <TablePagination
              v-model:page="appendixPage"
              v-model:per-page="appendixPerPage"
              page-sizes
              compact
              :total="filteredAppendixFunctions.length"
              label="Appendix functions"
            />
          </UCard>
        </div>
      </template>
    </UTabs>
  </AppPage>
</template>

<style scoped>
@keyframes gap-flash-fade {
  0% {
    background-color: rgba(239, 68, 68, 0.22);
    box-shadow: inset 0 0 0 2px rgba(245, 158, 11, 0.85), 0 0 0 3px rgba(239, 68, 68, 0.2);
  }
  25% {
    background-color: rgba(245, 158, 11, 0.22);
    box-shadow: inset 0 0 0 2px rgba(239, 68, 68, 0.7), 0 0 0 3px rgba(245, 158, 11, 0.16);
  }
  65% {
    background-color: rgba(245, 158, 11, 0.1);
    box-shadow: inset 0 0 0 1px rgba(245, 158, 11, 0.35), 0 0 0 0 transparent;
  }
  100% {
    background-color: transparent;
    box-shadow: inset 0 0 0 0 transparent, 0 0 0 0 transparent;
  }
}

@keyframes gap-flash-row-fade {
  0% {
    box-shadow: inset 0 0 0 9999px rgba(239, 68, 68, 0.16), inset 0 1px 0 rgba(245, 158, 11, 0.85), inset 0 -1px 0 rgba(245, 158, 11, 0.85);
  }
  25% {
    box-shadow: inset 0 0 0 9999px rgba(245, 158, 11, 0.16), inset 0 1px 0 rgba(239, 68, 68, 0.65), inset 0 -1px 0 rgba(239, 68, 68, 0.65);
  }
  65% {
    box-shadow: inset 0 0 0 9999px rgba(245, 158, 11, 0.08), inset 0 1px 0 rgba(245, 158, 11, 0.25), inset 0 -1px 0 rgba(245, 158, 11, 0.25);
  }
  100% {
    box-shadow: inset 0 0 0 9999px transparent, inset 0 1px 0 transparent, inset 0 -1px 0 transparent;
  }
}

@keyframes gap-flash-cell-fade {
  0% {
    box-shadow: inset 0 0 0 9999px rgba(239, 68, 68, 0.24), inset 0 0 0 2px rgba(245, 158, 11, 0.9);
  }
  25% {
    box-shadow: inset 0 0 0 9999px rgba(245, 158, 11, 0.24), inset 0 0 0 2px rgba(239, 68, 68, 0.75);
  }
  65% {
    box-shadow: inset 0 0 0 9999px rgba(245, 158, 11, 0.12), inset 0 0 0 1px rgba(245, 158, 11, 0.35);
  }
  100% {
    box-shadow: inset 0 0 0 9999px transparent, inset 0 0 0 0 transparent;
  }
}

:deep(.gap-flash-box) {
  animation: gap-flash-fade 3s ease-out forwards;
}

:deep(tr.gap-flash-row > td) {
  animation: gap-flash-row-fade 3s ease-out forwards;
}

:deep(td.gap-flash-cell) {
  animation: gap-flash-cell-fade 3s ease-out forwards;
}
</style>

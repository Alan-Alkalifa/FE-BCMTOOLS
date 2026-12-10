<script setup lang="ts">
/**
 * The business functions as a table (the Table view of BiancaForm's Business functions; the
 * form stays): one tab per Part, laid out as the sheet of the BIA workbook (utils/biancaGrid), so
 * rows copied from the template paste straight in.
 *
 * Like a spreadsheet: click or move with the arrows, type to fill a cell (Enter goes down, Tab
 * across), Delete empties the cells picked, Ctrl+C / Ctrl+V copy and paste blocks (to or from
 * Excel), Ctrl+D fills the first row of the cells picked down, Ctrl+Z / Ctrl+Y undo and redo.
 * The functions ticked on the left take Set value, Copy from function, Duplicate and Remove.
 * As in the form, a function's cells open once it has a name, and its Part 2a to 4 once its
 * Part 1 is filled in.
 */
import type { BiancaApplication, BiancaFunction, BiancaFunctionMasterRow, BiancaLookups, BiancaPreview } from '~/composables/useBianca'
import type { EditorMove } from '~/components/bianca/BiancaGridCellEditor.vue'
import {
  GRID_PARTS, PART_FIELDS, cellLock, cloneFunction, copyCell, displayCell, gridColumns, hasCell, isBlank, itMode,
  listChoices, maxRows, named, parseCell, part1Done, rowsOfFunction, rowsPerFunction, ruleMtd, type GridColumn, type GridContext,
} from '~/utils/biancaGrid'
import { BIANCA_PARTS, biancaPartDone, type BiancaPart } from '~/utils/biancaParts'

const functions = defineModel<BiancaFunction[]>({ required: true })
const part = defineModel<BiancaPart>('part', { default: 'p1' })
const props = defineProps<{
  lookups: BiancaLookups
  preview?: BiancaPreview | null
  disabled?: boolean
  /** The Group's personnel on the RA questionnaire: no function has more staff than that. */
  personnelTotal?: number | null
  /** The saved BIA: its own functions aren't offered by the master lookup. */
  assessmentId?: number
}>()
const emit = defineEmits<{ open: [index: number, part: BiancaPart] }>()
defineSlots<{
  /** The notes of the BIA (for every function together) that go with the part shown. */
  notes?: (props: { part: BiancaPart }) => unknown
}>()

const toast = useToast()
const confirm = useConfirm()
const periods = computed(() => props.lookups.periods.length)

// --- rows, columns and cells --------------------------------------------------------------------

const columns = computed(() => gridColumns(part.value, props.lookups))
const perFunction = computed(() => rowsPerFunction(part.value, props.lookups))
/** Each function's rows: Part 2a / 2b grow past the template's four with the function's systems. */
const counts = computed(() => functions.value.map((fn) => rowsOfFunction(part.value, props.lookups, fn)))
const firstRows = computed(() => {
  let at = 0
  return counts.value.map((count) => {
    const first = at
    at += count
    return first
  })
})
const growing = computed(() => part.value === 'p2a' || part.value === 'p2b')
/** One more row for the function (Part 2a / 2b), up to the web's limit. */
function addRow(index: number) {
  const fn = functions.value[index]
  if (!fn || counts.value[index]! >= maxRows(part.value, props.lookups)) return
  remember()
  const list = part.value === 'p2a' ? fn.it_dependencies : fn.dependencies
  while (list.length < counts.value[index]!) list.push({})
  list.push({})
  nextTick(() => {
    moveTo({ r: firstRows.value[index]! + counts.value[index]! - 1, c: growing.value ? columns.value.findIndex((column) => !column.first && !isFormula(column)) : 1 })
    scroller.value?.focus({ preventScroll: true })
  })
}
type Side = 'it' | 'up' | 'down'
/** The column a Part 2a / 2b entry is named in: where its Remove (and the + to add one) sit. */
function handleSide(column: GridColumn): Side | null {
  if (part.value === 'p2a' && column.key === 'application') return 'it'
  if (part.value === 'p2b' && column.key === 'up_name') return 'up'
  if (part.value === 'p2b' && column.key === 'down_name') return 'down'
  return null
}
const addLabel = computed(() => (part.value === 'p2a' ? 'Add an IT system' : 'Add a row of upstream / downstream'))
const blankEntry = (row: object) => Object.values(row).every((item) => item == null || item === false || item === '')
const editable = (fn: number) => !props.disabled && !!p1Done.value[fn]
/** The + on the function's last row, beside the IT system (Part 2a) or the upstream (Part 2b). */
function addsHere(row: Row, column: GridColumn) {
  const side = handleSide(column)
  if (side !== 'it' && side !== 'up') return false
  return editable(row.fn) && row.sub === counts.value[row.fn]! - 1 && counts.value[row.fn]! < maxRows(part.value, props.lookups)
}
/** Remove: on an entry filled in, or on a row added past the template's and left empty. */
function canRemove(row: Row, side: Side) {
  const fn = functions.value[row.fn]
  if (!fn || !editable(row.fn)) return false
  if (side === 'it') {
    const entry = fn.it_dependencies[row.sub]
    return !!entry && (!blankEntry(entry) || row.sub >= perFunction.value)
  }
  const entry = fn.dependencies[row.sub] as Record<string, unknown> | undefined
  if (!entry) return false
  if (entry[`${side}_name`] != null && entry[`${side}_name`] !== '') return true
  // An empty row: one Remove, beside the upstream.
  return side === 'up' && blankEntry(entry) && row.sub >= perFunction.value
}
function removeTitle(row: Row, side: Side) {
  const fn = functions.value[row.fn]!
  if (side === 'it') {
    const entry = fn.it_dependencies[row.sub]
    const name = entry?.application_name
    return name ? `Remove ${name} from ${label(row.fn)}` : `Remove this empty row from ${label(row.fn)}`
  }
  const name = (fn.dependencies[row.sub] as Record<string, unknown> | undefined)?.[`${side}_name`]
  return name ? `Remove ${String(name)} (${side === 'up' ? 'upstream' : 'downstream'}) from ${label(row.fn)}` : `Remove this empty row from ${label(row.fn)}`
}
/**
 * Removes the IT system, or the upstream / downstream, as Remove does in the form: an IT
 * system's row goes (the ones under it move up); an upstream goes with what was filled for it,
 * and its row too when it has no downstream (and the other way round). Ctrl+Z brings it back.
 */
function removeEntry(row: Row, side: Side) {
  const fn = functions.value[row.fn]
  if (!fn || !canRemove(row, side)) return
  const title = removeTitle(row, side).replace(/^Remove /, 'Removed ')
  remember()
  if (side === 'it') fn.it_dependencies.splice(row.sub, 1)
  else {
    const entry = fn.dependencies[row.sub] as Record<string, unknown>
    for (const key of Object.keys(entry)) if (key.startsWith(`${side}_`)) Reflect.deleteProperty(entry, key)
    if (blankEntry(entry)) fn.dependencies.splice(row.sub, 1)
  }
  toast.add({ id: 'bianca-table-removed', title, color: 'neutral', icon: 'i-lucide-trash-2', actions: [{ label: 'Undo', color: 'neutral', variant: 'outline', onClick: () => undo() }] })
  nextTick(() => {
    moveTo({ r: Math.min(active.value.r, rows.value.length - 1), c: active.value.c })
    scroller.value?.focus({ preventScroll: true })
  })
}
interface Row { fn: number, sub: number }
const rows = computed<Row[]>(() => functions.value.flatMap((_, fn) => Array.from({ length: counts.value[fn]! }, (__, sub) => ({ fn, sub }))))

/** The preview leaves the functions without a name out: the n-th named function is its n-th. */
const previewIndex = computed(() => {
  let at = 0
  return functions.value.map((fn) => (named(fn) ? at++ : null))
})
function ctxOf(row: Row): GridContext {
  const at = previewIndex.value[row.fn]
  return {
    fn: functions.value[row.fn]!,
    index: row.fn,
    sub: row.sub,
    lookups: props.lookups,
    preview: at == null ? null : props.preview?.functions[at] ?? null,
  }
}

/** The function's Part 1 is filled in: its Part 2a to 4 are open. */
const p1Done = computed(() => functions.value.map((fn) => part1Done(fn, periods.value)))
const partDone = computed(() => functions.value.map((fn, index) => {
  const at = previewIndex.value[index]
  const category = (at == null ? null : props.preview?.functions[at]?.category) ?? fn.category
  return named(fn) && biancaPartDone(fn as never, part.value, periods.value, category)
}))

function lockOf(column: GridColumn, row: Row) {
  if (props.disabled) return 'Read only'
  return cellLock(column, ctxOf(row), part.value)
}
const isFormula = (column: GridColumn) => column.kind === 'readonly' || !column.set
/**
 * A cell's background, opaque (mixed with the page's): the number and the name stay on the left
 * while scrolling across, and what scrolls under them mustn't show through.
 */
const BG = {
  formula: 'bg-[color-mix(in_oklab,var(--ui-bg-elevated)_60%,var(--ui-bg))] text-muted',
  lock: 'bg-[color-mix(in_oklab,var(--ui-bg-elevated)_30%,var(--ui-bg))] text-dimmed',
  warning: 'bg-[color-mix(in_oklab,var(--ui-error)_10%,var(--ui-bg))]',
  missing: 'bg-[color-mix(in_oklab,var(--ui-error)_5%,var(--ui-bg))]',
  plain: 'bg-default group-hover/row:bg-[color-mix(in_oklab,var(--ui-bg-elevated)_50%,var(--ui-bg))]',
  picked: '!bg-[color-mix(in_oklab,var(--ui-info)_10%,var(--ui-bg))]',
}
function bgOf(r: number, c: number) {
  const cell = grid.value[r]?.[c]
  if (!cell) return BG.plain
  if (cell.formula) return BG.formula
  if (cell.lock) return BG.lock
  if (cell.warning) return BG.warning
  if (cell.missing) return BG.missing
  return BG.plain
}

interface Cell { exists: boolean, text: string, lock: string | null, formula: boolean, missing: boolean, warning: string | null }
function cellOf(r: number, c: number): Cell {
  const row = rows.value[r]!
  const column = columns.value[c]!
  if (!hasCell(column, row.sub)) return { exists: false, text: '', lock: null, formula: false, missing: false, warning: null }
  const ctx = ctxOf(row)
  const text = displayCell(column, ctx)
  const lock = lockOf(column, row)
  const formula = isFormula(column)
  const missing = !formula && !lock && !!column.required && !text && named(ctx.fn)
  let warning: string | null = null
  if (column.key === 'total_staff' && props.personnelTotal != null && typeof ctx.fn.total_staff === 'number' && ctx.fn.total_staff > props.personnelTotal) {
    warning = `More than the Group's ${props.personnelTotal} personnel on the RA questionnaire.`
  }
  // Part 1: below an earlier period (the impact never goes down over time).
  const floor = column.floor?.(ctx)
  const value = column.get(ctx)
  if (floor && typeof value === 'number' && value < floor.value) {
    warning = `Below ${floor.period} (${floor.value.toLocaleString('en-US')}): it can't go down over time.`
  }
  return { exists: true, text, lock, formula, missing, warning }
}
/** Every cell of the part, worked out once per change (the table re-reads it while moving). */
const grid = computed(() => rows.value.map((_, r) => columns.value.map((__, c) => cellOf(r, c))))

/** The headings above the columns: consecutive columns of a group share one. */
const groups = computed(() => {
  // The number and the name, kept on the left, share the first (empty) one.
  const found: { label: string, span: number, start: number }[] = [{ label: '', span: 2, start: 0 }]
  columns.value.slice(2).forEach((column, at) => {
    const label = column.group ?? ''
    const last = found[found.length - 1]!
    if (found.length > 1 && last.label === label && label) last.span += 1
    else found.push({ label, span: 1, start: at + 2 })
  })
  return found
})
const hasGroups = computed(() => groups.value.some((group) => group.label))
/**
 * Styled as the other tables of the app (app.config's table: muted uppercase headings, rows
 * apart by a line). Only the borders of the groups of columns (the loss, the scores, the systems
 * of the list and the others...) and the name kept on the left have a line down: twenty-odd
 * columns of figures would be easy to misread without them.
 */
// One line per heading: the column takes the width of its heading.
const TH = 'px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide whitespace-nowrap text-muted bg-muted'
// The headings over a group of columns (the loss, the scores, the systems...) sit in its middle.
const TH_GROUP = TH.replace('text-start', 'text-center')
const startsGroup = (c: number) => c > 2 && (columns.value[c]?.group ?? '') !== (columns.value[c - 1]?.group ?? '')

// --- picking cells ------------------------------------------------------------------------------

interface Pos { r: number, c: number }
const active = ref<Pos>({ r: 0, c: 1 })
const anchor = ref<Pos>({ r: 0, c: 1 })
const range = computed(() => ({
  top: Math.min(active.value.r, anchor.value.r),
  bottom: Math.max(active.value.r, anchor.value.r),
  left: Math.min(active.value.c, anchor.value.c),
  right: Math.max(active.value.c, anchor.value.c),
}))
const inRange = (r: number, c: number) => r >= range.value.top && r <= range.value.bottom && c >= range.value.left && c <= range.value.right
const multi = computed(() => range.value.top !== range.value.bottom || range.value.left !== range.value.right)
const scroller = ref<HTMLElement | null>(null)

function clamp(pos: Pos): Pos {
  return {
    r: Math.max(0, Math.min(pos.r, rows.value.length - 1)),
    c: Math.max(0, Math.min(pos.c, columns.value.length - 1)),
  }
}
function moveTo(pos: Pos, extend = false) {
  const at = clamp(pos)
  // Into a merged cell (Part 1's row B under the loss, a slot under the function's name): its first row.
  if (columns.value[at.c]?.first) at.r = ownerRow(at.r)
  active.value = at
  if (!extend) anchor.value = { ...active.value }
  nextTick(() => {
    scroller.value?.querySelector<HTMLElement>(`[data-cell="${active.value.r}-${active.value.c}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  })
}
watch(part, () => {
  editing.value = null
  moveTo({ r: 0, c: 1 })
})
watch(() => rows.value.length, () => moveTo(active.value, true))

const dragging = ref(false)
function onCellDown(event: MouseEvent, r: number, c: number) {
  if (event.button !== 0) return
  if (editing.value) finishEdit()
  scroller.value?.focus({ preventScroll: true })
  moveTo({ r, c }, event.shiftKey)
  dragging.value = true
}
function onCellEnter(r: number, c: number) {
  if (dragging.value) active.value = { r, c }
}
function stopDrag() {
  dragging.value = false
}
onMounted(() => window.addEventListener('mouseup', stopDrag))
onBeforeUnmount(() => window.removeEventListener('mouseup', stopDrag))

// --- undo ---------------------------------------------------------------------------------------

const past = ref<string[]>([])
const future = ref<string[]>([])
const LIMIT = 30
/** Keeps how the functions are, before a change: Ctrl+Z goes back to it. */
function remember() {
  past.value.push(JSON.stringify(toRaw(functions.value)))
  if (past.value.length > LIMIT) past.value.shift()
  future.value = []
}
function restore(from: typeof past, to: typeof future) {
  const snapshot = from.value.pop()
  if (!snapshot) return
  to.value.push(JSON.stringify(toRaw(functions.value)))
  functions.value.splice(0, functions.value.length, ...(JSON.parse(snapshot) as BiancaFunction[]))
  checked.value = new Set()
  moveTo(active.value)
}
const undo = () => restore(past, future)
const redo = () => restore(future, past)

// --- filling cells ------------------------------------------------------------------------------

interface Outcome { filled: number, locked: number, refused: string[] }
const newOutcome = (): Outcome => ({ filled: 0, locked: 0, refused: [] })

/** Fills one cell from what was typed or pasted (text), or with a value as it is (an application,
 *  a copy). Locked and formula cells are left; a value that doesn't fit is told. */
function fill(r: number, c: number, input: { raw: string } | { value: unknown }, outcome: Outcome) {
  const row = rows.value[r]
  const column = columns.value[c]
  if (!row || !column || !hasCell(column, row.sub) || isFormula(column)) return
  if (lockOf(column, row)) {
    outcome.locked += 1
    return
  }
  const ctx = ctxOf(row)
  let value: unknown
  if ('raw' in input) {
    if (column.kind === 'app') {
      outcome.refused.push(`${where(r, c)}: pick the system from the list`)
      return
    }
    const parsed = parseCell(column, ctx, input.raw)
    if (!parsed.ok) {
      outcome.refused.push(`${where(r, c)}: ${parsed.reason}`)
      return
    }
    value = parsed.value
  } else {
    value = input.value
  }
  column.set!(ctx, value)
  outcome.filled += 1
}
function where(r: number, c: number) {
  const row = rows.value[r]!
  const column = columns.value[c]!
  const fn = functions.value[row.fn]
  const sub = part.value === 'p1' ? (row.sub ? ' row B' : ' row A') : (counts.value[row.fn] ?? 1) > 1 ? ` row ${row.sub + 1}` : ''
  return `${fn?.name || `Function ${row.fn + 1}`}${sub} · ${column.header}`
}
function report(outcome: Outcome, done: string) {
  const parts: string[] = []
  if (outcome.locked) parts.push(`${outcome.locked} locked cell${outcome.locked > 1 ? 's' : ''} left as they were (a function opens once it has a name, and Part 2a to 4 once Part 1 is filled in)`)
  if (outcome.refused.length) {
    const shown = outcome.refused.slice(0, 4).join('; ')
    const more = outcome.refused.length > 4 ? `; and ${outcome.refused.length - 4} more` : ''
    parts.push(`Not taken: ${shown}${more}.`)
  }
  toast.add({
    title: done,
    description: parts.join('. ') || undefined,
    color: outcome.refused.length ? 'warning' : outcome.locked ? 'info' : 'success',
    icon: outcome.refused.length ? 'i-lucide-triangle-alert' : 'i-lucide-check',
  })
}

/** The value of a cell to carry as it is (an application stays the application). */
function valueOf(column: GridColumn, row: Row): unknown {
  const ctx = ctxOf(row)
  if (column.kind === 'app') {
    const it = ctx.fn.it_dependencies[row.sub]
    const mode = itMode(it)
    if (mode === 'na') return 'NA'
    if (mode === 'listed' && it?.application_id != null) {
      return { id: it.application_id, label: it.application_name ?? '', rto: it.rto, rpo: it.rpo }
    }
    return undefined
  }
  const value = column.get(ctx)
  return value && typeof value === 'object' ? cloneFunction(value) : value
}

// --- editing a cell -----------------------------------------------------------------------------

const editing = ref<{ r: number, c: number, initial: string, typed: boolean } | null>(null)
const editingColumn = computed(() => (editing.value ? columns.value[editing.value.c] : undefined))
const editingChoices = computed(() => {
  if (!editing.value || !editingColumn.value) return []
  const column = editingColumn.value
  if (column.kind === 'score') {
    // Below the period before: can't be picked (the impact never goes down over time).
    const floor = column.floor?.(ctxOf(rows.value[editing.value.r]!))
    return props.lookups.scores.map((score) => ({ value: String(score), label: String(score), disabled: !!floor && score < floor.value }))
  }
  return column.choices?.(ctxOf(rows.value[editing.value.r]!)) ?? []
})
function startEdit(typed?: string) {
  const { r, c } = active.value
  const cell = grid.value[r]?.[c]
  const column = columns.value[c]
  if (!cell?.exists || !column) return
  if (cell.formula) return
  if (cell.lock) {
    toast.add({ id: 'bianca-table-locked', title: cell.lock, color: 'warning', icon: 'i-lucide-lock' })
    return
  }
  const raw = column.get(ctxOf(rows.value[r]!))
  editing.value = { r, c, initial: typed ?? (isBlank(raw) ? '' : String(raw)), typed: typed != null }
}
function finishEdit() {
  editing.value = null
}
function onCommit(value: string | BiancaApplication | 'NA', move: EditorMove) {
  const target = editing.value
  editing.value = null
  if (!target) return
  const column = columns.value[target.c]!
  const before = column.get(ctxOf(rows.value[target.r]!))
  const unchanged = typeof value === 'string' && value !== 'NA' && value.trim() === (isBlank(before) ? '' : String(before))
  if (!unchanged) {
    remember()
    const outcome = newOutcome()
    fill(target.r, target.c, typeof value === 'string' && value !== 'NA' ? { raw: value } : { value }, outcome)
    if (outcome.refused.length) {
      past.value.pop()
      toast.add({ title: 'Not taken', description: outcome.refused[0], color: 'error', icon: 'i-lucide-circle-alert' })
    }
  }
  scroller.value?.focus({ preventScroll: true })
  if (move) step(move)
}
function onCancel() {
  editing.value = null
  scroller.value?.focus({ preventScroll: true })
}
/** The function's first row: a cell merged down (its name, its loss...) is that row's. */
function ownerRow(r: number) {
  return r - (rows.value[r]?.sub ?? 0)
}
function step(move: Exclude<EditorMove, null>, extend = false) {
  const { r, c } = active.value
  const merged = !!columns.value[c]?.first
  const next = {
    // Down / up a merged column goes to the next / previous function.
    down: { r: merged ? ownerRow(r) + (counts.value[rows.value[r]?.fn ?? 0] ?? 1) : r + 1, c },
    up: { r: merged ? ownerRow(r) - 1 : r - 1, c },
    right: { r, c: c + 1 },
    left: { r, c: c - 1 },
  }[move]
  moveTo(next, extend)
}

// --- keyboard -----------------------------------------------------------------------------------

function onKey(event: KeyboardEvent) {
  // Only the table's own keys: not a key typed in a cell's editor or on a tick box.
  if (editing.value || event.target !== scroller.value) return
  const ctrl = event.ctrlKey || event.metaKey
  const keys: Record<string, Exclude<EditorMove, null>> = { ArrowDown: 'down', ArrowUp: 'up', ArrowRight: 'right', ArrowLeft: 'left' }
  if (keys[event.key]) {
    event.preventDefault()
    step(keys[event.key]!, event.shiftKey)
  } else if (event.key === 'Tab') {
    event.preventDefault()
    step(event.shiftKey ? 'left' : 'right')
  } else if (event.key === 'Enter' || event.key === 'F2') {
    event.preventDefault()
    startEdit()
  } else if (event.key === 'Delete' || event.key === 'Backspace') {
    event.preventDefault()
    clearRange()
  } else if (event.key === 'Escape') {
    anchor.value = { ...active.value }
  } else if (ctrl && event.key.toLowerCase() === 'z') {
    event.preventDefault()
    if (event.shiftKey) redo()
    else undo()
  } else if (ctrl && event.key.toLowerCase() === 'y') {
    event.preventDefault()
    redo()
  } else if (ctrl && event.key.toLowerCase() === 'd') {
    event.preventDefault()
    fillDown()
  } else if (ctrl && event.key.toLowerCase() === 'a') {
    event.preventDefault()
    anchor.value = { r: 0, c: 0 }
    active.value = { r: rows.value.length - 1, c: columns.value.length - 1 }
  } else if (!ctrl && !event.altKey && event.key.length === 1) {
    const column = columns.value[active.value.c]
    if (column?.kind === 'select' || column?.kind === 'score') {
      event.preventDefault()
      startEdit()
    } else if (column) {
      event.preventDefault()
      startEdit(event.key)
    }
  }
}

// --- copy, paste, clear, fill down --------------------------------------------------------------

function tsvCell(value: string) {
  return /[\t\n"]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}
/** The cells picked, as Excel copies them (tabs and lines). */
function rangeText() {
  const lines: string[] = []
  for (let r = range.value.top; r <= range.value.bottom; r++) {
    const row = rows.value[r]!
    const cells: string[] = []
    for (let c = range.value.left; c <= range.value.right; c++) {
      const column = columns.value[c]!
      cells.push(hasCell(column, row.sub) ? tsvCell(copyCell(column, ctxOf(row))) : '')
    }
    lines.push(cells.join('\t'))
  }
  return lines.join('\n')
}
/** Text copied from Excel: rows by line, cells by tab, a cell with a line break in quotes. */
function parseTsv(text: string): string[][] {
  const out: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const source = text.replace(/\r\n?/g, '\n')
  for (let i = 0; i < source.length; i++) {
    const char = source[i]!
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') {
        cell += '"'
        i++
      } else if (char === '"') {
        quoted = false
      } else {
        cell += char
      }
    } else if (char === '"' && cell === '') {
      quoted = true
    } else if (char === '\t') {
      row.push(cell)
      cell = ''
    } else if (char === '\n') {
      row.push(cell)
      out.push(row)
      row = []
      cell = ''
    } else {
      cell += char
    }
  }
  if (cell !== '' || row.length) {
    row.push(cell)
    out.push(row)
  }
  return out
}
const focused = () => !!scroller.value && scroller.value.contains(document.activeElement) && !editing.value
function onCopy(event: ClipboardEvent) {
  if (!focused()) return
  event.preventDefault()
  event.clipboardData?.setData('text/plain', rangeText())
  toast.add({ id: 'bianca-table-copied', title: 'Copied', description: 'Paste it in Excel, or in another place of the table.', color: 'neutral', icon: 'i-lucide-copy' })
}
function onPaste(event: ClipboardEvent) {
  if (!focused() || props.disabled) return
  const text = event.clipboardData?.getData('text/plain')
  if (!text) return
  event.preventDefault()
  paste(parseTsv(text))
}
onMounted(() => {
  document.addEventListener('copy', onCopy)
  document.addEventListener('paste', onPaste)
})
onBeforeUnmount(() => {
  document.removeEventListener('copy', onCopy)
  document.removeEventListener('paste', onPaste)
})

/** The application a pasted label names ("Name (CODE)", the code or the name), or NA. */
async function resolveApplications(labels: string[]) {
  const found = new Map<string, BiancaApplication | 'NA'>()
  await Promise.all([...new Set(labels)].map(async (label) => {
    if (label.toUpperCase() === 'NA') {
      found.set(label, 'NA')
      return
    }
    const code = /\(([^()]+)\)\s*$/.exec(label)?.[1]?.trim()
    try {
      const { items } = await biancaApi.applications(code ?? label)
      const wanted = label.toLowerCase()
      const app = items.find((item) => (code ? item.code === code : false))
        ?? items.find((item) => item.label.toLowerCase() === wanted || item.name.toLowerCase() === wanted || item.code.toLowerCase() === wanted)
      if (app) found.set(label, app)
    } catch {
      // Not found: told below.
    }
  }))
  return found
}

async function paste(block: string[][]) {
  if (!block.length) return
  let height = block.length
  let width = Math.max(...block.map((line) => line.length))
  const single = height === 1 && width === 1
  // One value over several cells picked: each of them takes it (as Excel does).
  if (single && multi.value) {
    height = range.value.bottom - range.value.top + 1
    width = range.value.right - range.value.left + 1
  }
  const start = { r: range.value.top, c: range.value.left }
  remember()
  // Part 1: rows past the last function make new functions (the sheet's rows of the template).
  let added = 0
  if (part.value === 'p1') {
    const needed = Math.ceil((start.r + height) / perFunction.value)
    const limit = props.lookups.max_functions
    while (functions.value.length < Math.min(needed, limit)) {
      functions.value.push(emptyBiancaFunction(periods.value))
      added += 1
    }
  }
  await nextTick()
  const appColumn = columns.value.findIndex((column) => column.kind === 'app')
  const labels: string[] = []
  if (appColumn >= start.c && appColumn < start.c + width) {
    for (let i = 0; i < height; i++) {
      const raw = (single ? block[0]![0] : block[i]?.[appColumn - start.c])?.trim()
      if (raw) labels.push(raw)
    }
  }
  const apps = labels.length ? await resolveApplications(labels) : new Map()
  const outcome = newOutcome()
  let outside = 0
  for (let i = 0; i < height; i++) {
    const r = start.r + i
    if (r >= rows.value.length) {
      outside += 1
      continue
    }
    for (let j = 0; j < width; j++) {
      const c = start.c + j
      if (c >= columns.value.length) break
      const raw = single ? block[0]![0]! : block[i]?.[j] ?? ''
      if (c === appColumn) {
        const text = raw.trim()
        if (!text) fill(r, c, { value: undefined }, outcome)
        else if (apps.has(text)) fill(r, c, { value: apps.get(text) }, outcome)
        else if (hasCell(columns.value[c]!, rows.value[r]!.sub)) outcome.refused.push(`${where(r, c)}: "${text}" isn't in the application list`)
        continue
      }
      fill(r, c, { raw }, outcome)
    }
  }
  if (!outcome.filled && !added) past.value.pop()
  anchor.value = clamp(start)
  active.value = clamp({ r: start.r + height - 1, c: start.c + width - 1 })
  if (outside) outcome.refused.push(`${outside} row${outside > 1 ? 's' : ''} past the last function (add the functions in Part 1 first)`)
  report(outcome, `Pasted ${outcome.filled} cell${outcome.filled === 1 ? '' : 's'}${added ? `, ${added} new function${added > 1 ? 's' : ''}` : ''}`)
}

function clearRange() {
  if (props.disabled) return
  remember()
  const outcome = newOutcome()
  for (let r = range.value.top; r <= range.value.bottom; r++) {
    for (let c = range.value.left; c <= range.value.right; c++) {
      const column = columns.value[c]!
      const row = rows.value[r]!
      if (!hasCell(column, row.sub) || isFormula(column) || isBlank(column.get(ctxOf(row)))) continue
      fill(r, c, { value: undefined }, outcome)
    }
  }
  if (!outcome.filled) past.value.pop()
  if (outcome.locked) report(outcome, `Emptied ${outcome.filled} cell${outcome.filled === 1 ? '' : 's'}`)
}

/** The first row of the cells picked, down the others (Ctrl+D). */
function fillDown() {
  if (props.disabled) return
  if (range.value.top === range.value.bottom) {
    toast.add({ id: 'bianca-table-filldown', title: 'Pick the cells to fill first', description: 'Pick a cell and the cells under it (Shift and the arrows, or drag), then Fill down: the first row goes down the others.', color: 'info', icon: 'i-lucide-arrow-down-to-line' })
    return
  }
  remember()
  const outcome = newOutcome()
  for (let c = range.value.left; c <= range.value.right; c++) {
    const column = columns.value[c]!
    if (isFormula(column)) continue
    // The first row of the range that has this cell (Part 1's row B has no loss, for one).
    let source: number | null = null
    for (let r = range.value.top; r <= range.value.bottom; r++) {
      if (hasCell(column, rows.value[r]!.sub)) {
        source = r
        break
      }
    }
    if (source == null) continue
    for (let r = source + 1; r <= range.value.bottom; r++) {
      const row = rows.value[r]!
      if (!hasCell(column, row.sub)) continue
      // Part 1's scores: row A takes row A's (regulatory), row B row B's (customer).
      let from = source
      if (part.value === 'p1' && !column.first && row.sub !== rows.value[source]!.sub) {
        const twin = source + (row.sub - rows.value[source]!.sub)
        if (twin < range.value.top || twin > range.value.bottom) continue
        from = twin
      }
      fill(r, c, { value: valueOf(column, rows.value[from]!) }, outcome)
    }
  }
  if (!outcome.filled) past.value.pop()
  report(outcome, `Filled ${outcome.filled} cell${outcome.filled === 1 ? '' : 's'} down`)
}

// --- the Suggested MTD by the workbook's rule (Part 1) ------------------------------------------

/** The rule's Suggested MTD of a function, when it differs from the one picked. */
function ruleOf(index: number) {
  const rule = ruleMtd(ctxOf({ fn: index, sub: 0 }))
  const fn = functions.value[index]
  return rule && fn && rule !== fn.suggested_mtd ? rule : null
}
const ruleLabel = (value: string) => listChoices(props.lookups, 'suggested_mtd', props.lookups.suggested_mtd, value).find((item) => item.value === value)?.label ?? value
/** Takes the rule's Suggested MTD on the functions given (the ticked ones, or one row's). */
function useRule(indexes: number[]) {
  const column = columns.value.findIndex((item) => item.key === 'suggested_mtd')
  remember()
  const outcome = newOutcome()
  for (const index of indexes) {
    const rule = ruleOf(index)
    if (rule) fill(firstRows.value[index]!, column, { value: rule }, outcome)
  }
  if (!outcome.filled) {
    past.value.pop()
    toast.add({ id: 'bianca-table-rule', title: 'Already as the workbook\'s rule', description: 'Or the rule has nothing yet: fill in the loss and the scores first.', color: 'info', icon: 'i-lucide-info' })
    return
  }
  if (indexes.length > 1 || outcome.locked) report(outcome, `Suggested MTD by the workbook's rule on ${outcome.filled} function${outcome.filled === 1 ? '' : 's'}`)
}

// --- the functions ticked: Set value, Copy from function, Duplicate, Remove ---------------------

const checked = ref(new Set<number>())
const allChecked = computed(() => functions.value.length > 0 && checked.value.size === functions.value.length)
function toggleChecked(index: number, on: boolean) {
  const next = new Set(checked.value)
  if (on) next.add(index)
  else next.delete(index)
  checked.value = next
}
function toggleAll(on: boolean) {
  checked.value = on ? new Set(functions.value.map((_, index) => index)) : new Set()
}
const checkedList = computed(() => [...checked.value].sort((a, b) => a - b))
const label = (index: number) => functions.value[index]?.name || `Function ${index + 1}`

function addFunction() {
  if (functions.value.length >= props.lookups.max_functions) return
  remember()
  functions.value.push(emptyBiancaFunction(periods.value))
  part.value = 'p1'
  nextTick(() => {
    moveTo({ r: (functions.value.length - 1) * rowsPerFunction('p1', props.lookups), c: 1 })
    scroller.value?.focus({ preventScroll: true })
  })
}

// A function looked up from Master business function (MoM 10 Dec), added at the end.
const lookupOpen = ref(false)
const lookingUp = ref(false)
async function addFromMaster(row: BiancaFunctionMasterRow) {
  if (functions.value.length >= props.lookups.max_functions) return
  lookingUp.value = true
  try {
    const { function: content, master } = await biancaApi.functionMasterContent(row.id, props.assessmentId)
    remember()
    functions.value.push(biancaFunctionFromMaster(content, master, periods.value))
    part.value = 'p1'
    toast.add({ title: `${master.name} added from ${master.org_group}`, description: 'Check every part: it is your Group\'s now.', color: 'success', icon: 'i-lucide-check' })
    nextTick(() => {
      moveTo({ r: (functions.value.length - 1) * rowsPerFunction('p1', props.lookups), c: 1 })
      scroller.value?.focus({ preventScroll: true })
    })
  } catch (error) {
    toast.add({ title: 'The business function couldn\'t be looked up', description: apiErrorMessage(error), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    lookingUp.value = false
  }
}

function duplicate() {
  const picked = checkedList.value
  if (!picked.length) return
  const room = props.lookups.max_functions - functions.value.length
  if (picked.length > room) {
    toast.add({ title: `A BIA has up to ${props.lookups.max_functions} functions`, description: `Room for ${room} more.`, color: 'error', icon: 'i-lucide-circle-alert' })
    return
  }
  remember()
  for (const index of [...picked].reverse()) {
    const copy = cloneFunction(toRaw(functions.value[index]!))
    copy.name = `${copy.name || `Function ${index + 1}`} (copy)`.slice(0, 255)
    functions.value.splice(index + 1, 0, copy)
  }
  checked.value = new Set()
  toast.add({ title: `${picked.length} function${picked.length > 1 ? 's' : ''} duplicated`, description: 'Each copy is under its function, named "(copy)": rename it.', color: 'success', icon: 'i-lucide-copy-plus' })
}

async function removeChecked() {
  const picked = checkedList.value
  if (!picked.length) return
  if (picked.length >= functions.value.length) {
    toast.add({ title: 'A BIA keeps one function at least', color: 'error', icon: 'i-lucide-circle-alert' })
    return
  }
  if (!await confirm({
    title: `Remove ${picked.length} function${picked.length > 1 ? 's' : ''}?`,
    description: `${picked.map(label).slice(0, 5).join(', ')}${picked.length > 5 ? '…' : ''}. Undo (Ctrl+Z) brings them back until you leave the page.`,
    confirmLabel: 'Remove',
    destructive: true,
  })) return
  remember()
  for (const index of [...picked].reverse()) functions.value.splice(index, 1)
  checked.value = new Set()
}

// Set value: one column of the part shown, for every function ticked.
const setOpen = ref(false)
const setColumn = ref<string>()
const setSub = ref(0)
const setRaw = ref('')
const setApp = ref<BiancaApplication | 'NA' | null>(null)
const settable = computed(() => columns.value.filter((column) => !isFormula(column)))
const setTarget = computed(() => settable.value.find((column) => column.key === setColumn.value))
/** The rows the column has: Part 1's scores A or B, Part 2a / 2b's row 1 to 4. */
const subChoices = computed(() => {
  const column = setTarget.value
  if (!column || column.first) return []
  if (part.value === 'p1') return [{ value: 0, label: 'Row A: regulatory impact' }, { value: 1, label: 'Row B: customer service impact' }]
  const most = Math.max(perFunction.value, ...checkedList.value.map((index) => counts.value[index] ?? 1))
  if (most > 1) return Array.from({ length: most }, (_, i) => ({ value: i, label: `Row ${i + 1}` }))
  return []
})
const setChoices = computed(() => {
  const column = setTarget.value
  if (!column) return []
  if (column.kind === 'score') return props.lookups.scores.map((score) => ({ value: String(score), label: String(score) }))
  const first = checkedList.value[0] ?? 0
  return column.choices?.(ctxOf({ fn: first, sub: setSub.value })) ?? []
})
function openSet() {
  setColumn.value = settable.value.find((column) => column.key !== 'name')?.key
  setSub.value = 0
  setRaw.value = ''
  setApp.value = null
  setOpen.value = true
}
watch(setColumn, () => {
  setSub.value = 0
  setRaw.value = ''
  setApp.value = null
})
function applySet() {
  const column = setTarget.value
  if (!column) return
  const c = columns.value.indexOf(column)
  remember()
  const outcome = newOutcome()
  for (const index of checkedList.value) {
    const sub = column.first ? 0 : setSub.value
    if (sub >= (counts.value[index] ?? 1)) {
      outcome.refused.push(`${label(index)} has no row ${sub + 1}`)
      continue
    }
    const r = firstRows.value[index]! + sub
    if (column.kind === 'app') fill(r, c, { value: setApp.value ?? undefined }, outcome)
    else fill(r, c, { raw: setRaw.value }, outcome)
  }
  if (!outcome.filled) past.value.pop()
  setOpen.value = false
  report(outcome, `${column.header}: set on ${outcome.filled} function${outcome.filled === 1 ? '' : 's'}`)
}
const appQuery = ref('')
const appFound = ref<BiancaApplication[]>([])
let appTimer: ReturnType<typeof setTimeout> | undefined
watch(appQuery, (term) => {
  clearTimeout(appTimer)
  appTimer = setTimeout(async () => {
    try {
      appFound.value = (await biancaApi.applications(term.trim())).items
    } catch {
      appFound.value = []
    }
  }, 250)
})
watch(setTarget, (column) => {
  if (column?.kind === 'app') appQuery.value = ' '
})

// Copy from function: some parts of one function onto every function ticked.
const copyOpen = ref(false)
const copySource = ref<number>()
const copyParts = ref<BiancaPart[]>(BIANCA_PARTS.map((entry) => entry.value))
const sourceChoices = computed(() => functions.value.map((fn, index) => ({ value: index, label: label(index) })).filter((item) => named(functions.value[item.value]!)))
const copyTargets = computed(() => checkedList.value.filter((index) => index !== copySource.value))
function openCopy() {
  copySource.value = sourceChoices.value.find((item) => !checked.value.has(item.value))?.value ?? sourceChoices.value[0]?.value
  copyParts.value = BIANCA_PARTS.map((entry) => entry.value)
  copyOpen.value = true
}
function applyCopy() {
  const source = copySource.value == null ? undefined : functions.value[copySource.value]
  if (!source) return
  remember()
  let copied = 0
  const skipped: string[] = []
  for (const index of copyTargets.value) {
    const target = functions.value[index]!
    if (!named(target)) {
      skipped.push(`${label(index)} (no name yet)`)
      continue
    }
    const parts = BIANCA_PARTS.map((entry) => entry.value).filter((value) => copyParts.value.includes(value))
    let took = false
    for (const value of parts) {
      // As in the form, Part 2a to 4 open once Part 1 is filled in (copied just now, or before).
      if (value !== 'p1' && !part1Done(target, periods.value)) {
        skipped.push(`${label(index)} · ${GRID_PARTS.find((item) => item.value === value)?.label} (Part 1 isn't filled in)`)
        continue
      }
      for (const name of PART_FIELDS[value]) {
        (target as unknown as Record<string, unknown>)[name] = cloneFunction(toRaw(source)[name] ?? null) ?? undefined
      }
      took = true
    }
    if (took) copied += 1
  }
  if (!copied) past.value.pop()
  copyOpen.value = false
  toast.add({
    title: `Copied onto ${copied} function${copied === 1 ? '' : 's'}`,
    description: skipped.length ? `Left: ${skipped.slice(0, 4).join('; ')}${skipped.length > 4 ? `; and ${skipped.length - 4} more` : ''}.` : undefined,
    color: skipped.length ? 'warning' : 'success',
    icon: 'i-lucide-clipboard-copy',
  })
}

/** The parts of a function, for the copy dialog. */
const partItems = BIANCA_PARTS.map((entry) => ({ value: entry.value, label: entry.label }))
const sheet = computed(() => GRID_PARTS.find((item) => item.value === part.value)!)
const partTabs = GRID_PARTS.map((item) => ({ label: item.label, value: item.value }))
/** The columns that stay on the left while scrolling across: the tick, the number, the name. */
const TICK_WIDTH = 40
const NO_WIDTH = 56
const NAME_WIDTH = 240
function stuck(c: number) {
  if (c === 0) return { position: 'sticky' as const, left: `${TICK_WIDTH}px`, width: `${NO_WIDTH}px`, minWidth: `${NO_WIDTH}px`, maxWidth: `${NO_WIDTH}px` }
  if (c === 1) return { position: 'sticky' as const, left: `${TICK_WIDTH + NO_WIDTH}px`, width: `${NAME_WIDTH}px`, minWidth: `${NAME_WIDTH}px`, maxWidth: `${NAME_WIDTH}px` }
  return undefined
}
const tickStyle = { position: 'sticky' as const, left: '0px', width: `${TICK_WIDTH}px`, minWidth: `${TICK_WIDTH}px`, maxWidth: `${TICK_WIDTH}px` }

defineExpose({ undo, redo })
</script>

<template>
  <div class="space-y-3">
    <UTabs
      v-model="part"
      :items="partTabs"
      :content="false"
      variant="link"
      size="sm"
      class="overflow-x-auto"
    />

    <!-- What can be done with the cells and the functions ticked -->
    <div class="flex flex-wrap items-center gap-2">
      <template v-if="!disabled">
        <UButton
          color="neutral"
          variant="outline"
          size="sm"
          icon="i-lucide-plus"
          label="Add function"
          :disabled="functions.length >= lookups.max_functions"
          @click="addFunction"
        />
        <UButton
          color="neutral"
          variant="outline"
          size="sm"
          icon="i-lucide-search"
          label="Look up function"
          title="Add a business function from Master business function"
          :loading="lookingUp"
          :disabled="functions.length >= lookups.max_functions"
          @click="lookupOpen = true"
        />
        <BiancaFunctionLookupDialog
          v-model:open="lookupOpen"
          :assessment-id="assessmentId"
          @pick="addFromMaster"
        />
        <USeparator
          orientation="vertical"
          class="h-6"
        />
        <span class="text-xs text-muted">
          {{ checked.size ? `${checked.size} ticked:` : 'Tick functions for:' }}
        </span>
        <UButton
          color="neutral"
          variant="outline"
          size="sm"
          icon="i-lucide-pencil-line"
          label="Set value"
          :disabled="!checked.size"
          @click="openSet"
        />
        <UButton
          color="neutral"
          variant="outline"
          size="sm"
          icon="i-lucide-clipboard-copy"
          label="Copy from function"
          :disabled="!checked.size || sourceChoices.length < 1"
          @click="openCopy"
        />
        <UButton
          v-if="part === 'p1'"
          color="neutral"
          variant="outline"
          size="sm"
          icon="i-lucide-wand-sparkles"
          label="Use the workbook's MTD"
          title="Set the Suggested MTD to the one the workbook's rule gives for their impact"
          :disabled="!checked.size"
          @click="useRule(checkedList)"
        />
        <UButton
          color="neutral"
          variant="outline"
          size="sm"
          icon="i-lucide-copy-plus"
          label="Duplicate"
          :disabled="!checked.size"
          @click="duplicate"
        />
        <UButton
          color="error"
          variant="ghost"
          size="sm"
          icon="i-lucide-trash-2"
          label="Remove"
          :disabled="!checked.size"
          @click="removeChecked"
        />
        <USeparator
          orientation="vertical"
          class="h-6"
        />
        <UButton
          color="neutral"
          variant="ghost"
          size="sm"
          icon="i-lucide-arrow-down-to-line"
          label="Fill down"
          title="Fill down (Ctrl+D): the first row of the cells picked goes down the others"
          @click="fillDown"
        />
        <UButton
          color="neutral"
          variant="ghost"
          size="sm"
          icon="i-lucide-undo-2"
          aria-label="Undo"
          title="Undo (Ctrl+Z)"
          :disabled="!past.length"
          @click="undo"
        />
        <UButton
          color="neutral"
          variant="ghost"
          size="sm"
          icon="i-lucide-redo-2"
          aria-label="Redo"
          title="Redo (Ctrl+Y)"
          :disabled="!future.length"
          @click="redo"
        />
        <BiancaTableHelp />
      </template>
      <p class="ms-auto text-xs text-muted">
        As the sheet <span class="font-medium">{{ sheet.sheet }}</span>: copy its rows in the template and paste (Ctrl+V) on the first cell.
      </p>
    </div>

    <div
      ref="scroller"
      tabindex="0"
      role="grid"
      :aria-label="`Business functions, ${sheet.label}`"
      :aria-readonly="disabled || undefined"
      class="relative max-h-[70vh] overflow-auto rounded-md border border-default outline-none focus-visible:ring-2 focus-visible:ring-info/40"
      @keydown="onKey"
    >
      <table class="border-separate border-spacing-0 text-sm">
        <thead class="sticky top-0 z-20 bg-muted">
          <tr v-if="hasGroups">
            <th
              class="z-20 border-b border-default"
              :class="TH"
              :style="tickStyle"
              rowspan="2"
            >
              <UCheckbox
                v-if="!disabled"
                class="justify-center"
                :model-value="allChecked"
                aria-label="Tick every function"
                @update:model-value="toggleAll(!!$event)"
              />
            </th>
            <th
              v-for="(group, i) in groups"
              :key="i"
              :colspan="group.span"
              class="border-b border-default whitespace-nowrap"
              :class="[TH_GROUP, i === 0 ? 'z-20 border-e' : '', startsGroup(group.start) ? 'border-s' : '']"
              :style="i === 0 ? { position: 'sticky', left: `${TICK_WIDTH}px` } : undefined"
            >
              {{ group.label }}
            </th>
          </tr>
          <tr>
            <th
              v-if="!hasGroups"
              class="z-20 border-b border-default"
              :class="TH"
              :style="tickStyle"
            >
              <UCheckbox
                v-if="!disabled"
                class="justify-center"
                :model-value="allChecked"
                aria-label="Tick every function"
                @update:model-value="toggleAll(!!$event)"
              />
            </th>
            <th
              v-for="(column, c) in columns"
              :key="column.key"
              class="border-b border-default align-bottom"
              :class="[TH, c < 2 ? 'z-20' : column.width, c === 1 ? 'border-e' : '', startsGroup(c) ? 'border-s' : '']"
              :style="stuck(c)"
              :title="column.letter ? `Column ${column.letter} of the sheet ${sheet.sheet}` : 'Not in the workbook: after its columns'"
              scope="col"
            >
              {{ column.header }}<span
                v-if="column.required"
                class="text-error"
              > *</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(row, r) in rows"
            :key="`${row.fn}-${row.sub}`"
            class="group/row"
            :class="row.sub === 0 && r > 0 ? '[&>td]:border-t-accented' : ''"
          >
            <td
              v-if="row.sub === 0"
              :rowspan="counts[row.fn]"
              class="z-10 border-t border-default bg-default text-center"
              :style="tickStyle"
            >
              <UCheckbox
                v-if="!disabled"
                class="justify-center"
                :model-value="checked.has(row.fn)"
                :aria-label="`Tick ${label(row.fn)}`"
                @update:model-value="toggleChecked(row.fn, !!$event)"
              />
            </td>
            <template
              v-for="(column, c) in columns"
              :key="column.key"
            >
              <!-- What a function has once (its name, its loss...) spans its rows, as merged in the workbook -->
              <td
                v-if="!column.first || row.sub === 0"
                :rowspan="column.first ? counts[row.fn] : undefined"
                :data-cell="`${r}-${c}`"
                role="gridcell"
                :aria-selected="inRange(r, c) || undefined"
                :aria-readonly="!!grid[r]?.[c]?.lock || grid[r]?.[c]?.formula || undefined"
                :title="grid[r]?.[c]?.warning ?? grid[r]?.[c]?.lock ?? (grid[r]?.[c]?.text && grid[r]![c]!.text.length > 30 ? grid[r]![c]!.text : undefined)"
                class="relative h-9 max-w-72 cursor-cell border-t border-default px-3 py-2 text-sm text-default"
                :class="[
                  c < 2 ? 'z-10' : column.width,
                  c === 1 ? 'border-e' : '',
                  startsGroup(c) ? 'border-s' : '',
                  bgOf(r, c),
                  inRange(r, c) && multi ? BG.picked : '',
                  active.r === r && active.c === c ? 'outline-2 -outline-offset-2 outline-info' : '',
                  column.kind === 'number' || column.kind === 'int' || column.kind === 'score' ? 'text-right tabular-nums' : '',
                ]"
                :style="stuck(c)"
                @mousedown="onCellDown($event, r, c)"
                @mouseenter="onCellEnter(r, c)"
                @dblclick="startEdit()"
              >
                <!-- The number: opens the function in the form; the tick when the part is done -->
                <div
                  v-if="c === 0 && row.sub === 0"
                  class="flex items-center gap-1"
                >
                  <button
                    type="button"
                    class="tabular-nums text-primary hover:underline"
                    :title="`Open ${label(row.fn)} in the form`"
                    @mousedown.stop
                    @click="emit('open', row.fn, part)"
                  >
                    {{ row.fn + 1 }}
                  </button>
                  <UIcon
                    v-if="part !== 'p1' && !p1Done[row.fn]"
                    name="i-lucide-lock"
                    class="size-3 text-dimmed"
                    :aria-label="`Part 1 of ${label(row.fn)} isn't filled in`"
                  />
                  <UIcon
                    v-else-if="partDone[row.fn]"
                    name="i-lucide-check"
                    class="size-3.5 text-success"
                    aria-label="This part is filled in"
                  />
                </div>
                <!-- The workbook's rule: matches, or "Use" to take it -->
                <div
                  v-else-if="column.key === 'rule_mtd' && grid[r]?.[c]?.text"
                  class="flex items-center justify-between gap-2"
                >
                  <span class="truncate">{{ ruleLabel(grid[r]![c]!.text) }}</span>
                  <UIcon
                    v-if="!ruleOf(row.fn)"
                    name="i-lucide-check"
                    class="size-3.5 shrink-0 text-success"
                    aria-label="Matches the Suggested MTD picked"
                  />
                  <UButton
                    v-else-if="!disabled && named(functions[row.fn]!)"
                    size="xs"
                    variant="link"
                    label="Use it"
                    class="shrink-0 px-0"
                    :aria-label="`Use ${ruleLabel(grid[r]![c]!.text)} as the Suggested MTD of ${label(row.fn)}`"
                    @mousedown.stop
                    @click="useRule([row.fn])"
                  />
                </div>
                <!-- Part 2a / 2b: the system or the upstream / downstream, with Remove, and + on the function's last row -->
                <div
                  v-else-if="handleSide(column)"
                  class="flex items-center gap-1"
                >
                  <span class="min-w-0 flex-1 truncate">{{ grid[r]?.[c]?.text }}</span>
                  <UButton
                    v-if="canRemove(row, handleSide(column)!)"
                    size="xs"
                    color="neutral"
                    variant="ghost"
                    icon="i-lucide-x"
                    class="-my-1 shrink-0 opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100"
                    :class="active.r === r ? 'opacity-100' : ''"
                    :title="removeTitle(row, handleSide(column)!)"
                    :aria-label="removeTitle(row, handleSide(column)!)"
                    @mousedown.stop
                    @click="removeEntry(row, handleSide(column)!)"
                  />
                  <UButton
                    v-if="addsHere(row, column)"
                    size="xs"
                    color="neutral"
                    variant="ghost"
                    icon="i-lucide-plus"
                    class="-my-1 shrink-0"
                    :title="`${addLabel} to ${label(row.fn)} (the Excel export gives the function a row for each)`"
                    :aria-label="`${addLabel} to ${label(row.fn)}`"
                    @mousedown.stop
                    @click="addRow(row.fn)"
                  />
                </div>
                <span
                  v-else
                  class="block truncate"
                >{{ grid[r]?.[c]?.text }}</span>
                <BiancaGridCellEditor
                  v-if="editing && editing.r === r && editing.c === c && editingColumn"
                  :kind="editingColumn.kind"
                  :initial="editing.initial"
                  :typed="editing.typed"
                  :choices="editingChoices"
                  :maxlength="editingColumn.maxlength"
                  :label="where(r, c)"
                  @commit="onCommit"
                  @cancel="onCancel"
                />
              </td>
            </template>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="text-xs text-muted">
      Type or double-click to fill a cell · Enter down, Tab across · Shift and the arrows or a drag to pick cells · Delete empties them · Ctrl+C / Ctrl+V copy and paste (to and from Excel) · Ctrl+D fills down · Ctrl+Z undoes. The number opens the function in the form.
    </p>

    <slot
      name="notes"
      :part="part"
    />

    <!-- Set value -->
    <UModal
      v-model:open="setOpen"
      title="Set a value on the functions ticked"
      :description="`${checked.size} function${checked.size === 1 ? '' : 's'} · ${sheet.label}`"
      :ui="{ footer: 'justify-end' }"
    >
      <template #body>
        <div class="space-y-4">
          <UFormField label="Column">
            <USelect
              v-model="setColumn"
              class="w-full"
              :items="settable.map((column) => ({ value: column.key, label: `${column.letter ? `${column.letter} · ` : ''}${column.group ? `${column.group}: ` : ''}${column.header}` }))"
            />
          </UFormField>
          <UFormField
            v-if="subChoices.length"
            label="Row"
          >
            <USelect
              v-model="setSub"
              class="w-full"
              :items="subChoices"
            />
          </UFormField>
          <UFormField
            v-if="setTarget"
            label="Value"
            :help="setTarget.kind === 'long' || setTarget.kind === 'text' ? 'Leave it empty to empty the cell.' : undefined"
          >
            <USelect
              v-if="setTarget.kind === 'select' || setTarget.kind === 'score'"
              v-model="setRaw"
              class="w-full"
              :items="setChoices"
            />
            <div
              v-else-if="setTarget.kind === 'app'"
              class="space-y-2"
            >
              <UInput
                v-model="appQuery"
                class="w-full"
                placeholder="Search by name or code"
                icon="i-lucide-search"
              />
              <ul class="max-h-48 overflow-y-auto rounded-md border border-default text-sm">
                <li
                  v-for="row in [{ key: 'NA', text: 'NA: no IT application system', value: 'NA' as const }, ...appFound.map((app) => ({ key: String(app.id), text: app.label, value: app }))]"
                  :key="row.key"
                >
                  <button
                    type="button"
                    class="w-full px-2 py-1 text-left hover:bg-elevated"
                    :class="(setApp === 'NA' && row.value === 'NA') || (typeof setApp === 'object' && setApp && typeof row.value === 'object' && setApp.id === row.value.id) ? 'bg-primary/10 text-primary' : ''"
                    @click="setApp = row.value"
                  >
                    {{ row.text }}
                  </button>
                </li>
              </ul>
            </div>
            <BiancaTextarea
              v-else-if="setTarget.kind === 'long'"
              v-model="setRaw"
              class="w-full"
              :rows="3"
              :maxlength="setTarget.maxlength"
            />
            <UInput
              v-else
              v-model="setRaw"
              class="w-full"
              :inputmode="setTarget.kind === 'number' || setTarget.kind === 'int' ? 'decimal' : undefined"
              :maxlength="setTarget.maxlength"
            />
          </UFormField>
        </div>
      </template>
      <template #footer>
        <UButton
          color="neutral"
          variant="ghost"
          label="Cancel"
          @click="setOpen = false"
        />
        <UButton
          label="Set value"
          icon="i-lucide-check"
          :disabled="!setTarget"
          @click="applySet"
        />
      </template>
    </UModal>

    <!-- Copy from function -->
    <UModal
      v-model:open="copyOpen"
      title="Copy from a function"
      :description="`Onto ${copyTargets.length} function${copyTargets.length === 1 ? '' : 's'} ticked. What they have in these parts is replaced; the names stay.`"
      :ui="{ footer: 'justify-end' }"
    >
      <template #body>
        <div class="space-y-4">
          <UFormField label="Copy from">
            <USelect
              v-model="copySource"
              class="w-full"
              :items="sourceChoices"
            />
          </UFormField>
          <UFormField label="Parts">
            <UCheckboxGroup
              v-model="copyParts"
              :items="partItems"
            />
          </UFormField>
          <p
            v-if="copyParts.some((value) => value !== 'p1') && !copyParts.includes('p1')"
            class="text-xs text-muted"
          >
            Part 2a to 4 are copied onto the functions whose Part 1 is filled in.
          </p>
        </div>
      </template>
      <template #footer>
        <UButton
          color="neutral"
          variant="ghost"
          label="Cancel"
          @click="copyOpen = false"
        />
        <UButton
          label="Copy"
          icon="i-lucide-clipboard-copy"
          :disabled="copySource == null || !copyParts.length || !copyTargets.length"
          @click="applyCopy"
        />
      </template>
    </UModal>
  </div>
</template>

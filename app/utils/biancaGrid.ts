/**
 * The Table view of a BIA's business functions (BiancaFunctionTable): one tab per Part, laid out
 * as the sheet of the BIA workbook (Template BIA ver 2.4, BE app/services/bianca/layout.py), so a
 * block of rows copied from the template pastes straight in.
 *
 * - Part 1: two rows per function, A (name, loss D:K, regulatory score M:T, Suggested MTD U) and
 *   B (customer service score M:T).
 * - Part 2a and 2b: four rows per function, one per IT system / upstream and downstream.
 * - Part 3 and 4: one row per function.
 *
 * The workbook's formula columns (the name in Part 2a to 4, the category, the DAAT...) are shown
 * read only: a paste skips them. Like the form, the cells of a function open once it has a name,
 * and its Part 2a to 4 once its Part 1 is filled in.
 */
import type { BiancaDependency, BiancaFunction, BiancaItDependency, BiancaLookups, BiancaPreview } from '~/composables/useBianca'
import type { BiancaListKey } from '~/composables/useBiancaConfigAdmin'
import { biancaFloor, biancaPartDone, type BiancaPart } from '~/utils/biancaParts'
import { TEXT_LIMITS } from '~/utils/limits'

export type GridKind = 'text' | 'long' | 'number' | 'int' | 'score' | 'select' | 'app' | 'readonly'
export interface GridChoice { value: string, label: string, disabled?: boolean }
export type FunctionPreview = BiancaPreview['functions'][number]

export interface GridContext {
  fn: BiancaFunction
  /** The function's place in the list. */
  index: number
  /** Part 1: 0 row A, 1 row B; Part 2a and 2b: the slot (0 to 3); Part 3 and 4: 0. */
  sub: number
  lookups: BiancaLookups
  /** What the API works out for this function (category, DAAT), when it has. */
  preview: FunctionPreview | null
}

export interface GridColumn {
  key: string
  /** The workbook's column. */
  letter: string
  header: string
  /** The heading above a few columns (e.g. "Potential cumulative financial loss (IDR)"). */
  group?: string
  kind: GridKind
  /** Tailwind width of the cell. */
  width: string
  required?: boolean
  maxlength?: number
  /** Only on the function's first row (the workbook merges it down). */
  first?: boolean
  /** Only on row B of Part 1. */
  second?: boolean
  get: (ctx: GridContext) => unknown
  set?: (ctx: GridContext, value: unknown) => void
  choices?: (ctx: GridContext) => GridChoice[]
  /** Why the cell can't be filled now (null: it can), on top of the function's lock. */
  blocked?: (ctx: GridContext) => string | null
  /** The least it takes: Part 1's impact never goes down over time (the highest period before). */
  floor?: (ctx: GridContext) => { value: number, period: string } | null
}

export const GRID_PARTS: { value: BiancaPart, label: string, sheet: string }[] = [
  { value: 'p1', label: 'Part 1 · Impact', sheet: 'Part 1 Impact Assessment' },
  { value: 'p2a', label: 'Part 2a · IT dependency', sheet: 'Part 2a Identify IT Dependency' },
  { value: 'p2b', label: 'Part 2b · Non-IT dependency', sheet: 'Pt2b Identify Non-IT Dependency' },
  { value: 'p3', label: 'Part 3 · Recovery', sheet: 'Part 3 Recovery Strategies' },
  { value: 'p4', label: 'Part 4 · Critical timings', sheet: 'Part 4 Critical Timings' },
]

/** The rows each function takes in the sheet of `part` (Part 2a / 2b: the template's four). */
export function rowsPerFunction(part: BiancaPart, lookups: BiancaLookups) {
  if (part === 'p1') return 2
  if (part === 'p2a') return lookups.it_slots
  if (part === 'p2b') return lookups.dependency_slots
  return 1
}
/**
 * The rows a function takes in the table: the template's, or more when it has more IT systems or
 * upstreams / downstreams (MoM 7 Dec: as many as wanted, up to the web's limit).
 */
export function rowsOfFunction(part: BiancaPart, lookups: BiancaLookups, fn: BiancaFunction) {
  const least = rowsPerFunction(part, lookups)
  if (part === 'p2a') return Math.max(least, fn.it_dependencies?.length ?? 0)
  if (part === 'p2b') return Math.max(least, fn.dependencies?.length ?? 0)
  return least
}
/** How many the web takes a function in Part 2a / 2b. */
export function maxRows(part: BiancaPart, lookups: BiancaLookups) {
  if (part === 'p2a') return lookups.max_it_systems ?? 50
  if (part === 'p2b') return lookups.max_dependency_rows ?? 50
  return rowsPerFunction(part, lookups)
}

// --- values -----------------------------------------------------------------------------------

export const isBlank = (value: unknown) => value == null || value === '' || (typeof value === 'number' && Number.isNaN(value))
const isNa = (value: unknown) => typeof value === 'string' && value.trim().toUpperCase() === 'NA'

/** The choices of a BIA configuration list, with their labels, plus the value already chosen. */
export function listChoices(lookups: BiancaLookups, key: BiancaListKey, items: readonly string[], current?: unknown): GridChoice[] {
  const labels = new Map(lookups.list_items?.[key]?.map((row) => [row.code, row.label]))
  const values = !isBlank(current) && !items.includes(String(current)) ? [String(current), ...items] : [...items]
  return values.map((value) => ({ value, label: labels.get(value) || value }))
}
export function mtdChoices(lookups: BiancaLookups, items: readonly string[], current?: unknown): GridChoice[] {
  const values = !isBlank(current) && !items.includes(String(current)) ? [String(current), ...items] : [...items]
  return values.map((value) => ({ value, label: lookups.mtd_options?.find((row) => row.value === value)?.label ?? value }))
}

/**
 * A number typed or pasted: "1.500.000", "1,500,000", "Rp 2.000.000,50", "2,5" all read. A lone
 * separator followed by three digits is a thousands separator (IDR amounts have no cents).
 */
export function parseNumber(raw: string): number | null {
  let value = raw.replace(/\s|rp|idr/gi, '')
  if (!value) return null
  const negative = value.startsWith('-')
  value = value.replace(/[^\d.,]/g, '')
  if (!/\d/.test(value)) return null
  const dots = (value.match(/\./g) ?? []).length
  const commas = (value.match(/,/g) ?? []).length
  if (dots && commas) {
    const decimal = value.lastIndexOf('.') > value.lastIndexOf(',') ? '.' : ','
    value = value.split(decimal === '.' ? ',' : '.').join('').replace(decimal, '.')
  } else if (dots + commas > 1) {
    value = value.replace(/[.,]/g, '')
  } else if (dots + commas === 1) {
    const [, after = ''] = value.split(/[.,]/)
    value = after.length === 3 ? value.replace(/[.,]/, '') : value.replace(',', '.')
  }
  const number = Number(value)
  return Number.isFinite(number) ? (negative ? -number : number) : null
}

export interface Parsed { ok: true, value: unknown }
export interface Refused { ok: false, reason: string }

/** A value typed or pasted into a cell of `column`, checked against its kind and its choices. */
export function parseCell(column: GridColumn, ctx: GridContext, raw: string): Parsed | Refused {
  const value = raw.trim()
  if (!value) return { ok: true, value: undefined }
  switch (column.kind) {
    case 'number':
    case 'int': {
      const number = parseNumber(value)
      if (number == null || number < 0) return { ok: false, reason: `"${value}" isn't a number` }
      if (column.kind === 'int' && !Number.isInteger(number)) return { ok: false, reason: `"${value}" isn't a whole number` }
      const floor = column.floor?.(ctx)
      if (floor && number < floor.value) return { ok: false, reason: `${number.toLocaleString('en-US')} is less than ${floor.period} (${floor.value.toLocaleString('en-US')}): the loss can't go down over time` }
      return { ok: true, value: number }
    }
    case 'score': {
      const number = Number(value)
      if (!ctx.lookups.scores.includes(number)) return { ok: false, reason: `"${value}" isn't a score (${ctx.lookups.scores.join(', ')})` }
      const floor = column.floor?.(ctx)
      if (floor && number < floor.value) return { ok: false, reason: `${number} is lower than ${floor.period} (${floor.value}): the score can't go down over time` }
      return { ok: true, value: number }
    }
    case 'select': {
      const choices = column.choices?.(ctx) ?? []
      const wanted = value.toLowerCase()
      const found = choices.find((choice) => choice.value.toLowerCase() === wanted)
        ?? choices.find((choice) => choice.label.toLowerCase() === wanted)
      if (!found) return { ok: false, reason: `"${value}" isn't in the list` }
      return { ok: true, value: found.value }
    }
    case 'text':
    case 'long': {
      const limit = column.maxlength
      if (limit && value.length > limit) return { ok: false, reason: `longer than ${limit} characters` }
      return { ok: true, value }
    }
    default:
      return { ok: false, reason: 'read only' }
  }
}

/** What a cell shows. */
export function displayCell(column: GridColumn, ctx: GridContext): string {
  const value = column.get(ctx)
  if (isBlank(value)) return ''
  if (column.kind === 'number' && typeof value === 'number') return value.toLocaleString('en-US', { maximumFractionDigits: 2 })
  if (column.kind === 'select') return column.choices?.(ctx).find((choice) => choice.value === value)?.label ?? String(value)
  return String(value)
}

/** What a copy of the cell carries (the value a paste reads back). */
export function copyCell(column: GridColumn, ctx: GridContext): string {
  const value = column.get(ctx)
  if (isBlank(value)) return ''
  return String(value)
}

// --- locks ------------------------------------------------------------------------------------

export const named = (fn: BiancaFunction) => !!fn.name?.trim()
export function part1Done(fn: BiancaFunction, periods: number) {
  return named(fn) && biancaPartDone(fn as never, 'p1', periods)
}

/** Why the cell can't be filled: a formula column, the function's lock or the row's own rule. */
export function cellLock(column: GridColumn, ctx: GridContext, part: BiancaPart): string | null {
  if (column.kind === 'readonly' || !column.set) return 'Worked out, as in the workbook'
  if (column.key === 'name' && ctx.fn.lookup_master_id) {
    return 'Looked up from Master business function: its name stays. Open the function in the form to type a name instead.'
  }
  if (column.key !== 'name') {
    if (!named(ctx.fn)) return 'Type the function\'s name first (Part 1, column C)'
    if (part !== 'p1' && !part1Done(ctx.fn, ctx.lookups.periods.length)) return 'Fill in Part 1 of this function first'
  }
  return column.blocked?.(ctx) ?? null
}

/** Whether the cell exists on this row (Part 1 row B and the slots under a function's first row
 *  have no name, MTD...). */
export function hasCell(column: GridColumn, sub: number) {
  if (column.first) return sub === 0
  if (column.second) return sub === 1
  return true
}

// --- the columns ------------------------------------------------------------------------------

const ro = (key: string, letter: string, header: string, width: string, get: GridColumn['get'], extra: Partial<GridColumn> = {}): GridColumn =>
  ({ key, letter, header, width, kind: 'readonly', get, ...extra })

function field<K extends keyof BiancaFunction>(name: K) {
  return {
    get: (ctx: GridContext) => ctx.fn[name],
    set: (ctx: GridContext, value: unknown) => {
      (ctx.fn as unknown as Record<string, unknown>)[name] = value
    },
  }
}

function period(name: 'loss' | 'regulatory_scores' | 'customer_scores', i: number) {
  return {
    get: (ctx: GridContext) => ctx.fn[name]?.[i],
    set: (ctx: GridContext, value: unknown) => {
      const periods = ctx.lookups.periods.length
      const values = Array.from({ length: periods }, (_, at) => ctx.fn[name]?.[at])
      values[i] = value as number | undefined
      // A score raised raises the later periods that were lower: it never goes down over time.
      if (name !== 'loss' && typeof value === 'number') {
        for (let at = i + 1; at < periods; at++) {
          const later = values[at]
          if (typeof later === 'number' && later < value) values[at] = value
        }
      }
      ctx.fn[name] = values
    },
    floor: (ctx: GridContext) => {
      const values = ctx.fn[name]
      const floor = biancaFloor(values, i)
      if (floor == null) return null
      return { value: floor, period: ctx.lookups.periods[values?.findIndex((item, at) => at < i && item === floor) ?? 0] ?? '' }
    },
  }
}

/** The slot's IT system (Part 2a), created when a cell of an empty slot is filled. */
function itRow(ctx: GridContext, create = false): BiancaItDependency | undefined {
  const rows = ctx.fn.it_dependencies
  if (!rows[ctx.sub] && create) {
    while (rows.length <= ctx.sub) rows.push({})
  }
  return rows[ctx.sub]
}
function trimIt(fn: BiancaFunction) {
  const blankRow = (row: object) => Object.values(row).every((item) => item == null || item === false || item === '')
  while (fn.it_dependencies.length && blankRow(fn.it_dependencies[fn.it_dependencies.length - 1]!)) fn.it_dependencies.pop()
}
/** Empties an IT system's row in place (it stays in its slot). */
function emptyRow(row: object) {
  for (const key of Object.keys(row)) Reflect.deleteProperty(row, key)
}
type ItMode = 'listed' | 'other' | 'na' | 'empty'
export function itMode(row: BiancaItDependency | undefined): ItMode {
  if (!row || (row.application_id == null && isBlank(row.application_name) && !row.is_other)) return 'empty'
  if (row.is_other) return 'other'
  if (row.application_id == null && isNa(row.application_name)) return 'na'
  return 'listed'
}
/** A field of the slot's system, under the list (G..N) or under Others (O..V). */
function itField(key: keyof BiancaItDependency, side: 'listed' | 'other') {
  return {
    get: (ctx: GridContext) => {
      const row = itRow(ctx)
      return itMode(row) === side ? row?.[key] : undefined
    },
    set: (ctx: GridContext, value: unknown) => {
      const row = itRow(ctx, true)!
      ;(row as Record<string, unknown>)[key] = value
    },
    blocked: (ctx: GridContext) => {
      const mode = itMode(itRow(ctx))
      if (mode === 'na') return 'NA: no IT system on this row'
      if (side === 'listed' && mode !== 'listed') return mode === 'other' ? 'This row is a system under Others (column O)' : 'Pick the system first (column G)'
      if (side === 'other' && mode !== 'other') return mode === 'listed' ? 'This row is a system of the list (column G)' : 'Type the system first (column O)'
      return null
    },
  }
}

/** The slot's upstream / downstream (Part 2b). */
function depRow(ctx: GridContext, create = false): BiancaDependency | undefined {
  const rows = ctx.fn.dependencies
  if (!rows[ctx.sub] && create) {
    while (rows.length <= ctx.sub) rows.push({})
  }
  return rows[ctx.sub]
}
const DEP_FIELDS = ['name', 'capacity', 'mtd', 'sla', 'outsourced', 'material', 'justification'] as const
function trimDeps(fn: BiancaFunction) {
  const blankRow = (row: object) => Object.values(row).every((item) => item == null || item === '')
  while (fn.dependencies.length && blankRow(fn.dependencies[fn.dependencies.length - 1]!)) fn.dependencies.pop()
}
function depField(side: 'up' | 'down', name: typeof DEP_FIELDS[number]) {
  const key = `${side}_${name}` as keyof BiancaDependency
  return {
    get: (ctx: GridContext) => depRow(ctx)?.[key],
    set: (ctx: GridContext, value: unknown) => {
      const row = depRow(ctx, true)! as Record<string, unknown>
      if (name === 'name' && isBlank(value)) {
        // No name: the entry is gone, with what was filled for it (as Remove does in the form).
        for (const item of DEP_FIELDS) row[`${side}_${item}`] = undefined
        trimDeps(ctx.fn)
        return
      }
      row[key] = value
    },
    blocked: name === 'name'
      ? undefined
      : (ctx: GridContext) => {
          const entry = depRow(ctx)?.[`${side}_name`]
          if (isBlank(entry)) return `Type the ${side === 'up' ? 'upstream' : 'downstream'} first (column ${side === 'up' ? 'F' : 'L'})`
          if (isNa(entry)) return `NA: no ${side === 'up' ? 'upstream' : 'downstream'}`
          return null
        },
  }
}

/** The Suggested MTD the workbook's rule gives for the function's impact (Part 1). */
export function ruleMtd(ctx: GridContext): string | undefined {
  return ctx.preview?.recommended_suggested_mtd ?? undefined
}

function category(ctx: GridContext) {
  return ctx.preview?.category ?? ctx.fn.category ?? undefined
}

/** The DAAT the API works out for the slot's system (the preview leaves the empty slots out). */
function daat(ctx: GridContext) {
  const rows = ctx.fn.it_dependencies
  if (!rows[ctx.sub] || itMode(rows[ctx.sub]) === 'empty') return undefined
  const before = rows.slice(0, ctx.sub).filter((row) => itMode(row) !== 'empty').length
  const hours = ctx.preview?.it_dependencies[before]?.daat_hours
  return hours == null ? undefined : `${hours} h`
}

const WFH = (ctx: GridContext) => (ctx.fn.alt_site_strategy?.toLowerCase().includes('work from home') ? 'Not asked when working from home' : null)

export function gridColumns(part: BiancaPart, lookups: BiancaLookups): GridColumn[] {
  const periods = lookups.periods
  const name: GridColumn = { key: 'name', letter: 'C', header: 'Name of business function', kind: 'text', width: 'min-w-56', required: true, first: true, maxlength: 255, ...field('name') }
  const nameShown = (letter: string) => ro('name_ro', letter, 'Name of business function', 'min-w-56', (ctx) => ctx.fn.name || `Function ${ctx.index + 1}`, { first: true })
  const no = (letter: string) => ro('no', letter, 'No', 'w-12', (ctx) => ctx.index + 1, { first: true })
  switch (part) {
    case 'p1':
      return [
        no('B'),
        name,
        ...periods.map((label, i): GridColumn => ({
          key: `loss_${i}`, letter: 'DEFGHIJK'[i] ?? '', header: label, group: 'Potential cumulative financial loss (IDR)',
          kind: 'number', width: 'min-w-32', required: true, first: true, ...period('loss', i),
        })),
        ro('row', 'L', 'A / B', 'w-14', (ctx) => (ctx.sub === 0 ? 'A' : 'B')),
        ...periods.map((label, i): GridColumn => ({
          key: `score_${i}`, letter: 'MNOPQRST'[i] ?? '', header: label, group: 'Potential impact score: A regulatory, B customer service',
          kind: 'score', width: 'min-w-16', required: true,
          get: (ctx) => (ctx.sub === 0 ? period('regulatory_scores', i) : period('customer_scores', i)).get(ctx),
          set: (ctx, value) => (ctx.sub === 0 ? period('regulatory_scores', i) : period('customer_scores', i)).set(ctx, value),
          floor: (ctx) => (ctx.sub === 0 ? period('regulatory_scores', i) : period('customer_scores', i)).floor(ctx),
        })),
        {
          key: 'suggested_mtd', letter: 'U', header: 'Suggested MTD', kind: 'select', width: 'min-w-36', required: true, first: true,
          choices: (ctx) => listChoices(lookups, 'suggested_mtd', lookups.suggested_mtd, ctx.fn.suggested_mtd),
          ...field('suggested_mtd'),
        },
        // Not in the workbook's sheet (its rule, as the form shows it under the Suggested MTD):
        // after its columns, so a paste of the sheet's rows still lines up.
        ro('rule_mtd', '', 'Suggested by the workbook\'s rule', 'min-w-48', (ctx) => ruleMtd(ctx), { first: true }),
      ]
    case 'p2a': {
      const listed = (key: keyof BiancaItDependency) => itField(key, 'listed')
      const other = (key: keyof BiancaItDependency) => itField(key, 'other')
      const usage = (ctx: GridContext) => listChoices(lookups, 'system_usage', lookups.system_usage, itRow(ctx)?.system_usage)
      const yesNo = (ctx: GridContext) => listChoices(lookups, 'yes_no', lookups.yes_no, itRow(ctx)?.workaround)
      const listedGroup = 'IT application systems (pick from the list, or NA)'
      const otherGroup = 'Others: IT application systems not in the list'
      return [
        no('B'),
        nameShown('C'),
        ro('suggested_ro', 'D', 'Suggested MTD', 'min-w-32', (ctx) => ctx.fn.suggested_mtd, { first: true }),
        {
          key: 'expected_mtd', letter: 'E', header: 'Expected MTD', kind: 'select', width: 'min-w-36', required: true, first: true,
          choices: (ctx) => mtdChoices(lookups, lookups.expected_mtd.map((item) => item.value), ctx.fn.expected_mtd),
          ...field('expected_mtd'),
        },
        ro('category', 'F', 'Business function category', 'min-w-40', category, { first: true }),
        {
          key: 'application', letter: 'G', header: 'IT application system', group: listedGroup, kind: 'app', width: 'min-w-60',
          get: (ctx) => {
            const row = itRow(ctx)
            const mode = itMode(row)
            return mode === 'listed' || mode === 'na' ? row?.application_name : undefined
          },
          // The value is the application picked ({ id, label, rto, rpo }), "NA", or nothing.
          set: (ctx, value) => {
            const row = itRow(ctx, true)!
            emptyRow(row)
            if (value === 'NA') row.application_name = 'NA'
            else if (value && typeof value === 'object') {
              const app = value as { id: number, label: string, rto?: string | null, rpo?: string | null }
              Object.assign(row, { application_id: app.id, application_name: app.label, rto: app.rto ?? undefined, rpo: app.rpo ?? undefined })
            }
            trimIt(ctx.fn)
          },
          blocked: (ctx) => (itMode(itRow(ctx)) === 'other' ? 'This row is a system under Others (column O)' : null),
        },
        ro('rto', 'H', 'RTO (from the list)', 'min-w-24', (ctx) => (itMode(itRow(ctx)) === 'listed' ? itRow(ctx)?.rto : undefined), { group: listedGroup }),
        ro('rpo', 'I', 'RPO (from the list)', 'min-w-24', (ctx) => (itMode(itRow(ctx)) === 'listed' ? itRow(ctx)?.rpo : undefined), { group: listedGroup }),
        { key: 'workaround', letter: 'J', header: 'Process workaround', group: listedGroup, kind: 'select', width: 'min-w-28', choices: yesNo, ...listed('workaround') },
        { key: 'backlog_hours', letter: 'K', header: 'Time to clear backlog (hours)', group: listedGroup, kind: 'number', width: 'min-w-28', ...listed('backlog_hours') },
        ro('daat', 'L', 'DAAT', 'min-w-20', (ctx) => (itMode(itRow(ctx)) === 'listed' ? daat(ctx) : undefined), { group: listedGroup }),
        { key: 'system_usage', letter: 'M', header: 'System usage', group: listedGroup, kind: 'select', width: 'min-w-36', choices: usage, ...listed('system_usage') },
        { key: 'gaps', letter: 'N', header: 'Workaround critical gaps', group: listedGroup, kind: 'long', width: 'min-w-56', maxlength: TEXT_LIMITS.bia, ...listed('gaps') },
        {
          key: 'other_name', letter: 'O', header: 'System (not in the list)', group: otherGroup, kind: 'text', width: 'min-w-52', maxlength: 255,
          get: (ctx) => (itMode(itRow(ctx)) === 'other' ? itRow(ctx)?.application_name : undefined),
          set: (ctx, value) => {
            const row = itRow(ctx, true)!
            if (isBlank(value)) {
              emptyRow(row)
              trimIt(ctx.fn)
              return
            }
            if (itMode(row) !== 'other') {
              emptyRow(row)
              row.is_other = true
            }
            row.application_name = String(value)
          },
          blocked: (ctx) => {
            const mode = itMode(itRow(ctx))
            if (mode === 'listed') return 'This row is a system of the list (column G)'
            if (mode === 'na') return 'NA: no IT system on this row'
            return null
          },
        },
        { key: 'other_rto', letter: 'P', header: 'RTO', group: otherGroup, kind: 'text', width: 'min-w-24', maxlength: 64, ...other('rto') },
        { key: 'other_rpo', letter: 'Q', header: 'RPO', group: otherGroup, kind: 'text', width: 'min-w-24', maxlength: 64, ...other('rpo') },
        { key: 'other_workaround', letter: 'R', header: 'Process workaround', group: otherGroup, kind: 'select', width: 'min-w-28', choices: yesNo, ...other('workaround') },
        { key: 'other_backlog', letter: 'S', header: 'Time to clear backlog (hours)', group: otherGroup, kind: 'number', width: 'min-w-28', ...other('backlog_hours') },
        ro('other_daat', 'T', 'DAAT', 'min-w-20', (ctx) => (itMode(itRow(ctx)) === 'other' ? daat(ctx) : undefined), { group: otherGroup }),
        { key: 'other_usage', letter: 'U', header: 'System usage', group: otherGroup, kind: 'select', width: 'min-w-36', choices: usage, ...other('system_usage') },
        { key: 'other_gaps', letter: 'V', header: 'Workaround critical gaps', group: otherGroup, kind: 'long', width: 'min-w-56', maxlength: TEXT_LIMITS.bia, ...other('gaps') },
      ]
    }
    case 'p2b': {
      const sideColumns = (side: 'up' | 'down', letters: string): GridColumn[] => {
        const group = side === 'up' ? 'Upstream (who triggers the activity)' : 'Downstream (who receives or processes your output)'
        const capacity = side === 'down' && lookups.downstream_capacity
          ? (ctx: GridContext) => listChoices(lookups, 'downstream_capacity', lookups.downstream_capacity!, depRow(ctx)?.down_capacity)
          : (ctx: GridContext) => listChoices(lookups, 'upstream_capacity', lookups.upstream_capacity, depRow(ctx)?.[`${side}_capacity`])
        const yesNo = (key: 'outsourced' | 'material') => (ctx: GridContext) => listChoices(lookups, 'yes_no', lookups.yes_no, depRow(ctx)?.[`${side}_${key}`])
        return [
          { key: `${side}_name`, letter: letters[0]!, header: side === 'up' ? 'Upstream' : 'Downstream', group, kind: 'text', width: 'min-w-52', maxlength: 255, ...depField(side, 'name') },
          { key: `${side}_capacity`, letter: letters[1]!, header: 'Planned capacity (%)', group, kind: 'select', width: 'min-w-32', choices: capacity, ...depField(side, 'capacity') },
          {
            key: `${side}_mtd`, letter: letters[2]!, header: 'Expected MTD', group, kind: 'select', width: 'min-w-36',
            choices: (ctx) => mtdChoices(lookups, lookups.dependency_mtd, depRow(ctx)?.[`${side}_mtd`]), ...depField(side, 'mtd'),
          },
          { key: `${side}_sla`, letter: letters[3]!, header: 'SLA', group, kind: 'text', width: 'min-w-28', maxlength: 64, ...depField(side, 'sla') },
          { key: `${side}_outsourced`, letter: letters[4]!, header: 'Outsourcing service provider', group, kind: 'select', width: 'min-w-28', choices: yesNo('outsourced'), ...depField(side, 'outsourced') },
          { key: `${side}_material`, letter: letters[5]!, header: 'Material services', group, kind: 'select', width: 'min-w-28', choices: yesNo('material'), ...depField(side, 'material') },
        ]
      }
      return [
        no('B'),
        nameShown('C'),
        {
          key: 'planned_capacity', letter: 'D', header: 'Planned capacity (%) of the function', kind: 'select', width: 'min-w-36', required: true, first: true,
          choices: (ctx) => listChoices(lookups, 'percentages', lookups.percentages, ctx.fn.planned_capacity), ...field('planned_capacity'),
        },
        ro('expected_ro', 'E', 'Expected MTD', 'min-w-32', (ctx) => ctx.fn.expected_mtd, { first: true }),
        ...sideColumns('up', 'FGHIJK'),
        ...sideColumns('down', 'LMNOPQ'),
        // Not in the workbook (BIANCA asks it on the row): after its columns, so a paste of the
        // sheet's rows still lines up.
        { key: 'up_justification', letter: '', header: 'Justification (upstream)', group: 'Justification of a lower capacity or a longer MTD', kind: 'long', width: 'min-w-56', maxlength: TEXT_LIMITS.bia, ...depField('up', 'justification') },
        { key: 'down_justification', letter: '', header: 'Justification (downstream)', group: 'Justification of a lower capacity or a longer MTD', kind: 'long', width: 'min-w-56', maxlength: TEXT_LIMITS.bia, ...depField('down', 'justification') },
      ]
    }
    case 'p3': {
      const int = (key: keyof BiancaFunction, letter: string, header: string, group?: string, extra: Partial<GridColumn> = {}): GridColumn =>
        ({ key, letter, header, group, kind: 'int', width: 'min-w-28', required: true, ...field(key), ...extra })
      const long = (key: keyof BiancaFunction, letter: string, header: string, extra: Partial<GridColumn> = {}): GridColumn =>
        ({ key, letter, header, kind: 'long', width: 'min-w-56', maxlength: TEXT_LIMITS.bia, ...field(key), ...extra })
      const resources = 'Resources at the alternate site'
      return [
        no('B'),
        nameShown('C'),
        ro('capacity_ro', 'D', 'Planned capacity (%)', 'min-w-28', (ctx) => ctx.fn.planned_capacity),
        ro('category', 'E', 'Business function category', 'min-w-40', category),
        ro('expected_ro', 'F', 'Expected MTD', 'min-w-32', (ctx) => ctx.fn.expected_mtd),
        int('total_staff', 'G', 'Total staff strength'),
        int('staff_required', 'H', 'Staff required for the planned capacity'),
        {
          key: 'recovery_level', letter: 'I', header: 'Expected recovery level (%)', kind: 'select', width: 'min-w-32', required: true,
          choices: (ctx) => (lookups.expected_support_capacity
            ? listChoices(lookups, 'expected_support_capacity', lookups.expected_support_capacity, ctx.fn.recovery_level)
            : listChoices(lookups, 'percentages', lookups.percentages, ctx.fn.recovery_level)),
          ...field('recovery_level'),
        },
        long('prioritization_strategy', 'J', 'Prioritization strategy', { required: true }),
        long('outstanding_strategy', 'K', 'Outstanding strategy', { required: true }),
        {
          key: 'alt_site_strategy', letter: 'L', header: 'Recommended alternate site strategy', kind: 'select', width: 'min-w-48', required: true,
          choices: (ctx) => listChoices(lookups, 'alt_site_strategies', lookups.alt_site_strategies, ctx.fn.alt_site_strategy),
          ...field('alt_site_strategy'),
        },
        int('seats_current', 'M', 'Current BCP seats', resources, { blocked: WFH }),
        int('seats_required', 'N', 'BCP seats required after the BIA', resources, { blocked: WFH }),
        int('res_pc', 'O', 'PC', resources, { width: 'min-w-20' }),
        int('res_phone', 'P', 'Phone (fixed line)', resources, { width: 'min-w-24' }),
        int('res_fax', 'Q', 'Fax', resources, { width: 'min-w-20' }),
        int('res_copier', 'R', 'Copier', resources, { width: 'min-w-20' }),
        long('res_others', 'S', 'Others (please specify)', { group: resources }),
        long('vital_record', 'T', 'Vital record'),
        long('vital_record_location', 'U', 'Vital record location'),
      ]
    }
    case 'p4':
      return [
        no('A'),
        nameShown('B'),
        ro('category', 'C', 'Business function category', 'min-w-40', category),
        { key: 'description', letter: 'D', header: 'Brief description of the critical activity', kind: 'long', width: 'min-w-64', required: true, maxlength: TEXT_LIMITS.bia, ...field('description') },
        {
          key: 'frequency', letter: 'E', header: 'Frequency', kind: 'select', width: 'min-w-36', required: true,
          choices: (ctx) => listChoices(lookups, 'frequencies', lookups.frequencies, ctx.fn.frequency), ...field('frequency'),
        },
        { key: 'critical_timings', letter: 'F', header: 'Critical timings', kind: 'long', width: 'min-w-56', required: true, maxlength: TEXT_LIMITS.bia, ...field('critical_timings') },
        { key: 'critical_activity', letter: 'G', header: 'Activity performed at critical timings', kind: 'long', width: 'min-w-64', required: true, maxlength: TEXT_LIMITS.bia, ...field('critical_activity') },
      ]
  }
}

// --- copying a function -----------------------------------------------------------------------

/** The fields each part carries, for "Copy from function" (Part 1 leaves the name). */
export const PART_FIELDS: Record<BiancaPart, (keyof BiancaFunction)[]> = {
  p1: ['loss', 'regulatory_scores', 'customer_scores', 'suggested_mtd'],
  p2a: ['expected_mtd', 'it_dependencies'],
  p2b: ['planned_capacity', 'dependencies'],
  p3: [
    'total_staff', 'staff_required', 'recovery_level', 'prioritization_strategy', 'outstanding_strategy', 'alt_site_strategy',
    'seats_current', 'seats_required', 'res_pc', 'res_phone', 'res_fax', 'res_copier', 'res_others', 'vital_record', 'vital_record_location',
  ],
  p4: ['description', 'frequency', 'critical_timings', 'critical_activity'],
}

export function cloneFunction<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

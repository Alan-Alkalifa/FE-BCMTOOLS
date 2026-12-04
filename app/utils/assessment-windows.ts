/**
 * Assessment windows, shared by SCCA and RA / RA Branch: the shapes the API sends and the
 * sentences both modules show. A reason marked "Windows only" can be started only while one of
 * its windows is open, or under a window exception.
 */

export type WindowAvailability = 'all_year' | 'windows'

/** A window of a configuration version: a Windows-only reason can be started from `starts_on`
 *  to `ends_on` (inclusive); drafts started in it can change for `grace_days` after the end. An
 *  Annual review window covers what is due by `due_by`. With `repeat_yearly` it runs on the same
 *  days every year. `key` stays the same across versions (null for a window not saved yet). */
export interface ConfigWindow {
  key: string | null
  name: string
  reasons: string[]
  starts_on: string
  ends_on: string
  grace_days: number
  reminder_days: number[]
  due_by: string | null
  /** Runs every year on the same days (Q1 each year, say), from its first year on; the
   *  cut-off moves along. */
  repeat_yearly: boolean
}

/** A window (or one year's run of a yearly one) as the pages show it. */
export interface WindowView {
  id: number
  key: string
  name: string
  reasons: string[]
  starts_on: string
  ends_on: string
  grace_days: number
  grace_ends_on: string
  reminder_days: number[]
  due_by: string | null
  /** A yearly window: these are this run's dates, and the name ends with its year. */
  repeat_yearly?: boolean
}

/** One reason for assessment today. */
export interface ReasonWindow {
  code: string
  label: string
  availability: WindowAvailability
  /** Can be started today (all year, or a window is open). */
  open: boolean
  window: WindowView | null
  next_window: WindowView | null
}

/** Under a reason in a select: its window today. Nothing for a reason open all year. */
export function windowReasonText(info: ReasonWindow | null | undefined) {
  if (!info || info.availability !== 'windows') return undefined
  if (info.open && info.window) return `Window open until ${formatDate(info.window.ends_on)}`
  if (info.next_window) return `Closed · next window opens ${formatDate(info.next_window.starts_on)}`
  return 'Closed · no window planned'
}

/** Under the reason select, for a Windows-only reason just picked: until when it is open, or
 *  that only a window exception for this `place` lets it be saved. */
export function windowReasonNote(info: ReasonWindow | null | undefined, place: string) {
  if (!info || info.availability !== 'windows') return null
  if (info.open && info.window) {
    const until = info.window.grace_days ? info.window.grace_ends_on : info.window.ends_on
    return {
      color: 'info' as const,
      icon: 'i-lucide-calendar-clock',
      title: `${info.label} is open in the window ${info.window.name} until ${formatDate(info.window.ends_on)}.`,
      description: `Drafts started now can be changed and submitted until ${formatDate(until)}. Approval can finish later.`,
    }
  }
  return {
    color: 'warning' as const,
    icon: 'i-lucide-calendar-x',
    title: `${info.label} can only be started in an assessment window.`,
    description: (info.next_window
      ? `The next window opens on ${formatDate(info.next_window.starts_on)} and closes on ${formatDate(info.next_window.ends_on)}.`
      : 'No window is planned.') + ` Saving works only if BCM Admin granted a window exception for this ${place}.`,
  }
}

export interface WindowBannerWords {
  /** What an Annual review window covers: "applications", "buildings", "branches". */
  plural: string
  /** The last line while something is closed: how to open one case anyway. */
  exceptionLine: string
  /** The reason code of the Annual review, whose open line names the cut-off. */
  annual: string | null | undefined
}

/** The banner of the pages where assessments are started: null while every reason is open all
 *  year; a warning while a Windows-only reason is closed; else (unless `closedOnly`) a note with
 *  the end dates. */
export function windowBanner(rows: ReasonWindow[], words: WindowBannerWords, closedOnly = false) {
  const limited = rows.filter((row) => row.availability === 'windows')
  if (!limited.length) return null
  const closed = limited.filter((row) => !row.open)
  const open = limited.filter((row) => row.open)
  const allYear = rows.filter((row) => row.availability === 'all_year').map((row) => row.label)
  const closedLine = (row: ReasonWindow) => row.next_window
    ? `${row.label}: closed. The next window, ${row.next_window.name}, opens on ${formatDate(row.next_window.starts_on)} and closes on ${formatDate(row.next_window.ends_on)}.`
    : `${row.label}: closed, no window planned yet.`
  const openLine = (row: ReasonWindow) => {
    const window = row.window!
    const cutoff = row.code === words.annual && window.due_by ? ` (${words.plural} due by ${formatDate(window.due_by)})` : ''
    return `${row.label}: open until ${formatDate(window.ends_on)}${cutoff}.`
  }
  if (closed.length) {
    return {
      color: 'warning' as const,
      icon: 'i-lucide-calendar-x',
      title: closed.length === limited.length
        ? 'Assessment windows are closed'
        : `The ${closed.map((row) => row.label).join(' and ')} window is closed`,
      lines: [
        ...closed.map(closedLine),
        ...open.map(openLine),
        ...(allYear.length ? [`${allYear.join(' and ')} can be started at any time.`] : []),
        words.exceptionLine,
      ],
    }
  }
  if (closedOnly) return null
  return { color: 'info' as const, icon: 'i-lucide-calendar-check', title: 'Assessment windows are open', lines: open.map(openLine) }
}

/** Monitoring > Renewals: the Annual review window bar (only when it is Windows only). */
export function windowRenewalBar(info: ReasonWindow | null | undefined, plural: string) {
  if (!info || info.availability !== 'windows') return null
  if (info.open && info.window) {
    const window = info.window
    return {
      color: 'info' as const,
      icon: 'i-lucide-calendar-check',
      title: `${info.label} window ${window.name} is open until ${formatDate(window.ends_on)}.`,
      description: `It covers ${plural} due by ${formatDate(window.due_by ?? window.ends_on)}, overdue ones too. Start or generate their annual reviews before it closes${window.grace_days ? `; drafts can be submitted until ${formatDate(window.grace_ends_on)}` : ''}.`,
    }
  }
  return {
    color: 'warning' as const,
    icon: 'i-lucide-calendar-x',
    title: `${info.label} can only be started in an assessment window.`,
    description: info.next_window
      ? `The next window, ${info.next_window.name}, opens on ${formatDate(info.next_window.starts_on)} and closes on ${formatDate(info.next_window.ends_on)}. Until then Generate is off, except for ${plural} BCM Admin granted a window exception.`
      : `No window is planned. Generate is off, except for ${plural} BCM Admin granted a window exception.`,
  }
}

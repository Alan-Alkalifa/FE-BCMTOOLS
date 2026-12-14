/**
 * BCP: the names the screens show for configuration labels. The BCP document follows the bank's
 * Indonesian template ("Ketua", "Kondisi 1: …", "Disiapkan oleh: Ketua RTF"); the backend sends
 * an English name for the screens beside each (`ui_title`, `ui_label`, D102), as the other modules
 * read in English. An older backend sends none: the label is shown as it is.
 */

/** The screen name of a condition or a sign-off step. */
export function bcpTitle(item: { title: string, ui_title?: string }) {
  return item.ui_title || item.title
}

/** A condition's tab name: the part before the colon ("Condition 1"). */
export function bcpShortTitle(item: { title: string, ui_title?: string }) {
  const title = bcpTitle(item)
  return title.split(':')[0]?.trim() || title
}

/** The screen name of a crisis role ("Lead"). */
export function bcpRoleLabel(role: { label: string, ui_label?: string }) {
  return role.ui_label || role.label
}

/** The screen name of a sign-off step by its code, from the plan's steps (a stored sign-off row
 * keeps the title it had when it was submitted). */
export function bcpStepTitle(steps: { code: string, title: string, ui_title?: string }[], code: string | null | undefined, fallback: string) {
  const step = steps.find((row) => row.code === code)
  return step ? bcpTitle(step) : fallback
}

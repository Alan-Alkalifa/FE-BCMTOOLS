/**
 * One quoted CSV cell. Text that a spreadsheet would run as a formula (starting with =, +, -, @,
 * a tab or a carriage return) gets a leading apostrophe, so it opens as text, the same rule the
 * API's Excel exports follow (OWASP: CSV injection). Workbook names and contents come from many
 * people, so they are never trusted to be plain text.
 */
export function csvCell(value: unknown): string {
  let text = String(value ?? '')
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return `"${text.replaceAll('"', '""')}"`
}

/** Rows of cells as CSV text (Windows line ends, as Excel writes it). */
export function csvText(rows: unknown[][]): string {
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n')
}

import type { SccaAssessment } from '~/composables/useScca'

/**
 * The checks an SCCA must pass before Submit (the same rules as the API's submit check,
 * services/scca/approval.py), and its gaps, grouped by tab. Manage, Approval and Monitoring
 * all show them with SccaGapSummary, so they read the same everywhere.
 */

export type SccaCheckTab = 'details' | 'rating' | 'interdependencies' | 'recovery' | 'result'

export const SCCA_CHECK_TABS: { value: SccaCheckTab, label: string }[] = [
  { value: 'details', label: 'Application' },
  { value: 'rating', label: 'Rating' },
  { value: 'interdependencies', label: 'Interdependencies' },
  { value: 'recovery', label: 'Recovery' },
  { value: 'result', label: 'Result and sign-off' },
]

const HEADER_FIELDS: [keyof SccaAssessment, string][] = [
  ['application_code', 'Application code'],
  ['application_name', 'Application name'],
  ['assessment_reason', 'Reason for assessment'],
  ['assessment_date', 'Assessment date'],
  ['application_owner', 'Application owner'],
  ['business_stakeholders', 'Business stakeholder'],
  ['country', 'Country'],
  ['vendor_name', 'Vendor'],
  ['deployment_model', 'Deployment model'],
  ['customer_facing', 'Customer facing'],
  ['business_days', 'Business days'],
  ['business_hours', 'Business hours'],
]

const INTERDEPENDENCY_FIELDS: [string, string][] = [
  ['criticality_category', 'category'],
  ['rto', 'RTO (hours)'],
  ['rpo', 'RPO'],
  ['dr_capacity', 'DR capacity (%)'],
  ['processing_mode', 'processing mode'],
  ['dependency', 'dependency'],
]

/** The assessor's recovery blocks are required at Submit, except Regulatory requirements. The
 *  CIMBN block comes from SCCA configuration > Formula, read-only. Matches the API. */
const REQUIRED_RECOVERY_KINDS = ['current_it', 'business', 'final'] as const

/** A New application reason: neither the renewal reason nor one that looks up an existing
 *  application (the API's `reason_kind` "new"). */
export function sccaReasonIsNew(config: SccaConfig | null | undefined, reason: string | null | undefined) {
  if (!reason) return false
  const item = config?.lists.assessment_reason?.find((row) => row.code === reason)
  if (!item) return reason === 'new_application'
  if (item.attrs.renewal) return false
  // As the Application tab: without the `lookup` rule, only New application types a new one.
  return typeof item.attrs.lookup === 'boolean' ? !item.attrs.lookup : reason === 'new_application'
}

function empty(value: unknown) {
  return value === null || value === undefined || (typeof value === 'string' && value.trim() === '')
}

/** What still has to be filled in before Submit, by tab. */
export function sccaMissing(assessment: SccaAssessment, config?: SccaConfig | null): Record<SccaCheckTab, string[]> {
  const missing: Record<SccaCheckTab, string[]> = { details: [], rating: [], interdependencies: [], recovery: [], result: [] }

  for (const [field, label] of HEADER_FIELDS) {
    if (empty(assessment[field])) missing.details.push(label)
  }
  if (sccaReasonIsNew(config, assessment.assessment_reason)) {
    if (empty(assessment.planned_go_live)) missing.details.push('Planned go-live date')
    else if (assessment.planned_go_live! < sccaTodayIso()) missing.details.push('Planned go-live date has passed')
  }

  const unrated = assessment.missing_answers.length
  if (unrated) missing.rating.push(`${unrated} question${unrated === 1 ? '' : 's'} not rated`)
  const unjustified = assessment.answers.filter((row) => row.rating != null && empty(row.justification)).map((row) => row.code)
  if (unjustified.length) missing.rating.push(`Justification missing: ${unjustified.join(', ')}`)

  for (const direction of ['upstream', 'downstream'] as const) {
    assessment.interdependencies
      .filter((row) => row.direction === direction)
      .forEach((row, index) => {
        const fields = INTERDEPENDENCY_FIELDS
          .filter(([field]) => empty((row as unknown as Record<string, unknown>)[field]))
          .map(([, label]) => label)
        if (!row.application_id) fields.unshift('application')
        if (fields.length) {
          missing.interdependencies.push(`${direction === 'upstream' ? 'Upstream' : 'Downstream'} ${index + 1}${row.system_name ? ` (${row.system_name})` : ''}: ${fields.join(', ')}`)
        }
      })
  }

  const rows = Object.fromEntries(assessment.recovery_values.map((row) => [row.kind, row]))
  for (const kind of REQUIRED_RECOVERY_KINDS) {
    const row = rows[kind]
    const fields = SCCA_RECOVERY_SECTIONS[kind]
      .filter((field) => empty(row?.[field.key]))
      .map((field) => field.label)
    if (fields.length) {
      const label = SCCA_RECOVERY_KINDS.find((item) => item.value === kind)?.label ?? kind
      missing.recovery.push(`${label}: ${fields.join(', ')}`)
    }
  }

  if (assessment.dr_decision?.status === 'needs_answer') {
    missing.recovery.push('Answer the DR decision questions')
  }

  if (assessment.override_type) {
    if (empty(assessment.override_category)) missing.result.push('New category')
    if (empty(assessment.justification)) missing.result.push('Justification')
    if (empty(assessment.cim_ref_no)) missing.result.push('CIM / MKK / RA ref. no.')
  }
  const steps = config?.steps
    ?? SCCA_SIGNOFF_ROLES.map((role) => ({ code: role.value, short: role.short, mandatory: true, signer_mode: 'chosen' }))
  const unassigned = steps
    .filter((step) => step.mandatory && step.signer_mode !== 'fixed')
    .filter((step) => !assessment.signoffs.some((row) => row.role === step.code && row.user_id))
    .map((step) => step.short)
  if (unassigned.length) missing.result.push(`Sign-off user for: ${unassigned.join(', ')}`)
  // Nobody signs their own SCCA (the API refuses it too): the assessor and contributor need
  // someone else on every step.
  const editors = new Set([assessment.assessor_user?.id, assessment.contributor?.id].filter(Boolean))
  const own = steps
    .filter((step) => assessment.signoffs.some((row) => row.role === step.code && !row.skipped && row.user_id && editors.has(row.user_id)))
    .map((step) => step.short)
  if (own.length) missing.result.push(`Someone other than the assessor or contributor to sign: ${own.join(', ')}`)
  return missing
}

export function sccaMissingCount(missing: Record<SccaCheckTab, string[]>) {
  return Object.values(missing).reduce((total, items) => total + items.length, 0)
}

/** The gaps to explain (they don't block Submit), by tab. */
export function sccaGaps(
  assessment: SccaAssessment,
  config?: SccaConfig | null,
  standards?: SccaConfigStandard[],
): Record<SccaCheckTab, string[]> {
  const gaps: Record<SccaCheckTab, string[]> = { details: [], rating: [], interdependencies: [], recovery: [], result: [] }

  const ratings = Object.fromEntries(assessment.answers.map((row) => [row.code, row.rating]))
  gaps.rating = ratingNoteWarnings(ratings, assessment.interdependencies, config).map((warning) => warning.message)

  const committedRto = assessment.recovery_values.find((row) => row.kind === 'current_it')?.rto ?? ''
  for (const row of assessment.interdependencies) {
    const where = `${row.system_name || 'An application'} (${row.direction})`
    const auto = interdependencyGap({
      system_name: row.system_name,
      criticality_category: row.criticality_category ?? undefined,
      rto: row.rto ?? '',
      rpo: row.rpo ?? '',
      dr_capacity: row.dr_capacity ?? '',
      dependency: row.dependency ?? undefined,
      workaround: row.workaround ?? '',
    }, committedRto, config)
    if (auto) gaps.interdependencies.push(`${where}: ${auto}`)
    if (row.gaps_note?.trim()) gaps.interdependencies.push(`${where}, noted: ${row.gaps_note.trim()}`)
  }

  const category = assessment.result.final_category ?? assessment.result.computed_category
  gaps.recovery = previousTabGapMessages({
    recoveryValues: assessment.recovery_values,
    category,
    standards,
    config,
  })
  if (config?.dr) {
    const final = assessment.recovery_values.find((row) => row.kind === 'final')
    gaps.recovery.push(...drGapMessages(config.dr, assessment.dr_decision, final?.rto, final?.dr_type))
  }
  return gaps
}

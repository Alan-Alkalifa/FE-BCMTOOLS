# SCCA Manage and Monitoring refresh — tasks (8 Dec 2026)

- [x] `utils/scca.ts`: `need_revision` status, `sccaRevisionState`; gap items with block/field (`recoveryGapItems`, `standardGapItems`, `interdependencyGapItems`)
- [x] `utils/scca-dr.ts`: `drGapItems` on Final DR capacity, `drNoDrMessage`, `sccaMeaningful`
- [x] `utils/scca-checks.ts`: placeholder checks; planned go-live checks removed
- [x] Types: `revision_state` on refs, summary, detail; new overview cards; `SccaOrgValues.categories`
- [x] `SccaGapList.vue` (new), used by Interdependencies, Recovery and `SccaGapSummary`
- [x] `SccaInterdependencyForm.vue`: columns, widths, workaround gap
- [x] `SccaRecoveryForm.vue`: gaps under fields, count alert
- [x] `SccaDrDecision.vue`: placeholder errors
- [x] `SccaGapSummary.vue`: shared list, "Save to update" hint
- [x] `SccaReport.vue`: SCCA REF. NO. and Final date
- [x] `SccaDetailsForm.vue`: planned go-live field removed
- [x] Monitoring page: filters, labels, four panels; `KpiCard` `compact`
- [x] e2e: fixtures; scca, scca-workflow, scca-windows specs updated; new tests for filters, panels, workaround gap, DR wording and placeholders
- [x] eslint, nuxt typecheck, nuxt generate, SCCA e2e

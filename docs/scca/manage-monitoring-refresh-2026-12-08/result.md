# SCCA Manage and Monitoring refresh — result (8 Dec 2026)

Built and tested. Not committed: the files are written to the working tree.

## Checks
- eslint and `nuxt typecheck`: clean. `nuxt generate`: builds.
- Playwright (UI, mocked API): scca, scca-workflow, scca-windows, scca-approval, scca-import and
  scca-config specs, 89 passed.
- Screens checked at 1440, 820 and 390 px: four panels on one row on desktop, two on tablet, one
  on phone.

## Notes
- The DR "no DR" gap is under Final **DR capacity**: the Final row has no DR type field (the
  old check read a field that is never sent, so it always fired).
- Old Monitoring card keys are still sent by the API; the page uses the new ones.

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

## Follow-up (8 Dec 2026): overview layout like BIA
- The overview now stacks Draft, In approval, Final and In renewal sections, each a full-width
  row of cards under its heading (as BIA Monitoring), instead of four side-by-side panels with
  totals. Draft: Need revision, In revision, Waiting for submission. `KpiCard` is back to its
  original (no `compact` variant).
- A backend from before the grouped cards sends only the older card names: the page reads
  those where they give the same number (waiting = drafts - need - in revision, escalated,
  active, overdue), so a card shows "—" rather than NaN. e2e covers both.

## Export check (8 Dec 2026)
- Export buttons send the on-screen sort (`sort`, `dir`) and, on Renewals, the KPI card
  (`bucket`): Monitoring Register / Renewals / Bottlenecks, Approval My inbox / BCM board.
- My history Status now badge reads Need revision / In revision.
- Register, Renewals and Bottlenecks show the full step title (as the BCM board and the Excel).
- e2e: the export links carry the filters, sort and bucket.

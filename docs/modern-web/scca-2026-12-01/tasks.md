# Modern web guidance pass on the SCCA frontend — tasks

Date: 1 Dec 2026. Plan: `plan.md`. Result: `result.md`. ✅ done · ⏳ left for the owner.

## Setup
- ✅ Started after the SCCA security fixes; `eslint` and `nuxt typecheck` passed.
- ✅ Read the earlier pass (`docs/modern-web/2026-12-01/`) so its dropped findings and auth-form work
  are not repeated.

## Part 1: scan
- ✅ `legacy-scan --json` on each SCCA path (65 files). 1 finding (`js/structured-clone` in
  `useSccaConfigAdmin`), dropped by its `dropWhen` rule (Vue reactive state).

## Part 2: guided audit
- ✅ Searched: "file upload drop zone", "file input upload", "sortable data table", "responsive data
  table", "accessible svg chart", "numeric input field", "textarea character counter", "print
  stylesheet page".
- ✅ Retrieved: `sortable-table`, `responsive-table`, `progress`, `forms`.
- ✅ Tables (`sortable-table`, `responsive-table`):
  - `useTableSort` option `ariaSort` (returns `isSorted`, `sorting`; `SERVER_SORTING`), and the same
    header function per column;
  - `SortHeader` prop `stateOnHeader`;
  - 7 tables in `pages/scca/{manage,monitoring,approval}/index.vue`: computed columns with
    `enableSorting: isSorted(key)`, `sorting`, `caption`, `role="region"`, `aria-label`,
    `tabindex="0"`.
- ✅ Found and fixed while testing: after a sort the button lost focus, because a new header function
  remounted it. Fixed by caching the header function per column (`useTableSort`).
- ✅ Migration progress (`progress`): `role="status"` line in `pages/admin/scca-migration.vue`.
- ✅ Save errors (`forms`): `role="alert"` on 17 `UAlert`s in `components/scca/*` and
  `components/admin/scca-config/*`.
- ✅ Checked and clean: charts, number fields, filter bars (`role="search"`), uploads, dialogs.

## Tests
- ✅ `e2e/ui/scca-workflow.spec.ts` `table columns sort on the server and keep the sort in the URL`:
  rewritten for the column-name button, `aria-sort` on one header, the "Sortable" description, the
  named region and focus after sorting.
- ✅ `e2e/ui/scca-import.spec.ts` `a screen reader hears how far the import is, without moving focus`
  (new; holds the upload request to read the status mid-run).
- ✅ `e2e/ui/scca-approval.spec.ts`: the Result save error is a `role="alert"`.

## Verification
- ✅ `eslint`, `nuxt typecheck`, `nuxt generate`.
- ✅ Playwright UI project (4 workers): 391/392. The 1 failure (`ra.spec.ts:1004`, a 1.5 min timeout
  under load) passed when run alone. SCCA specs: 78/78.
- ✅ Re-scan of the changed files: 0 findings.

## Left for the owner
- ⏳ Turn on `useTableSort(…, { ariaSort: true })` for the BCP, BIA and RA lists (and update their
  "Sort by …" e2e names).
- ⏳ A shared "Sorted by …" status after a sorted page loads (`TablePagination`).
- ⏳ `npx -y modern-web-guidance@latest update` to refresh the pinned skill.

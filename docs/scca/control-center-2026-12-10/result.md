# SCCA BCM Control Center: result (10 Dec 2026)

PRD: "PRD: SCCA BCM Control Center" (Claude Doc, https://claude.ai/artifact/B3SsaWsWdkK2NZ7mRe86EQ).
UI layout: iteration A "Panel grid" (https://claude.ai/artifact/EsPXPmLe5TZ2UnxUKf6Srv).
Needs the backend with `GET /api/scca/control-center/overview` (BE migration `b1d3f5a7c9e2`).

## What changed

- **`pages/scca/control-center.vue`** (`scca.control_center.view`): tabs Overview, BCM board
  (`scca.approval.manage`), Window exceptions (`scca.window.exception`), the tab in `?tab=`.
  Only the tab shown is mounted.
- **Overview** (`components/scca/SccaControlOverview.vue`, `composables/useSccaControlCenter.ts`):
  filters in the URL (directorate, sub directorate, division, department, category, reason),
  six KPI cards, Window campaign, BCM board (steps, 5 longest waiting with Send reminder,
  Reassign, Approve on behalf), Window exceptions (counts, ending soon with Extend and Revoke,
  Grant), Renewal pipeline, Configuration status, Reminder and email health, Needs attention.
- **BCM board** moved from SCCA > Approval into `components/scca/SccaBoardPanel.vue`; its row
  actions are shared with the Overview (`composables/useSccaBoardActions.ts`). Approval keeps
  My inbox and My history.
- **Window exceptions** moved into `components/scca/SccaWindowExceptionsPanel.vue`: status
  filter (Active, Ending within 7 days, Used, Ended unused, Ended, Revoked, All), SCCA started
  column, Extend; Revoke asks why (`SccaRevokeExceptionDialog.vue`).
- **Old links**: `/scca/approval?tab=board` (middleware `01.moved-pages.global.ts`) and
  `/scca/window-exceptions` (forwarding page) open the Control Center tab. Monitoring >
  Bottlenecks links to the new board. Home > Overview Administrator (SCCA) links to the
  Control Center.

## Checks

- ESLint and `nuxt typecheck` pass.
- Playwright (UI project, mocked API): new `e2e/ui/scca-control-center.spec.ts` (5 tests);
  `scca-workflow`, `scca-windows`, `scca-approval`, `admin-menu-nesting`, `tabs` pass (some
  needed a second run on the loaded sandbox; they pass alone).
- `e2e/ui/tasks.spec.ts` (Home): the Overview Administrator now counts its KPI cards only, and
  checks the Control Center link on the SCCA tab (and that RA HO has none). Fixed after CI
  found 3 links where it expected 2.
- Run locally with a dummy `NUXT_PUBLIC_POSTHOG_PROJECT_TOKEN` (the PostHog plugin throws
  without one in dev).

# RA assessment windows — frontend result (3 Dec 2026)

Built as planned. Ship the backend first (migration `a5c7e9b1d3f6`): an older backend has no
window or version routes.

## Files
- New: `AssessmentWindowsEditor.vue`, `AssessmentWindowBanner.vue`,
  `utils/assessment-windows.ts`, `composables/useRaWindows.ts`,
  `components/admin/ra-config/Windows.vue`, `components/ra/RaWindowStatus.vue`,
  `RaWindowExceptionForm.vue`, `RaWindowExceptionsPage.vue`, both `window-exceptions` pages,
  `e2e/ui/ra-windows.spec.ts`.
- Removed: `admin/ra-config/AssessmentPeriod.vue`, `RaAssessmentPeriodLine.vue`,
  `e2e/ui/ra-assessment-period.spec.ts`.

## Security review
No high-confidence vulnerabilities: no raw HTML, both exception pages need their module's
permission, and the API checks every action.

## Checks
- ESLint clean, `nuxt typecheck` clean, `nuxt build` OK.
- Playwright `ui` project against the production build: 491 tests. 489 passed on the full run;
  the other 2 (window exceptions) matched the toast twice, were fixed in the spec, and the
  file's 15 tests then passed.

## Before production
See the backend result. After the upgrade, signed-in users see the Window exceptions menus once
their permissions refresh.

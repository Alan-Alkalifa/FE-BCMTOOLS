# RA assessment windows and versioned divisions and diagrams — frontend plan (3 Dec 2026)

The rules and the API are in BE-BCMTOOLS `docs/ra/assessment-windows-2026-12-03/`.

## RA configuration
- Live tabs: Reminders and escalation, Access scope, Past disasters, Emergency places. Every tab
  shows the module picker and the version bar; live tabs carry the live note and are read only
  only without the permission.
- Divisions and Team diagrams follow the picked version. New **Assessment windows** tab:
  availability per reason and SCCA's window editor.
- The Assessment period tab and its Manage line are removed; `?tab=assessment-period` opens
  Assessment windows.

## RA screens
- New assessment, Details, Import from Excel, Manage and Monitoring > Renewals show the window
  state; a record says its last day to submit or why it is read only.
- RA HO and RA Branch > Window exceptions.
- Divisions come from the module's active version; an assessment's charts from its own version.

## Shared with SCCA
`AssessmentWindowsEditor.vue`, `AssessmentWindowBanner.vue`, `utils/assessment-windows.ts`.

## Decisions
- A closed reason stays selectable: an exception for the picked building may open it.
- Generate annual review stays visible but off outside the window; the row menu says why.

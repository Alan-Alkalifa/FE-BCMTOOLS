---
description: Add or change a page or feature the standard way (graph, guidance, composable, page, UI, permission, tests)
---

# /add-page

1. **Map it.** `graphify query "<what the feature does>"` and `graphify explain "<composable or
   component>"` to find the feature's composable, pages, components and tests. Then read those
   files: the graph says where to look, the file is the truth. Read one existing page that does
   something similar and follow it.
2. **Check the backend.** Which endpoints and fields does it need, and are they in DEV, PROD or
   neither? A field not yet in PROD is optional in the types. A missing endpoint is a
   BE-BCMTOOLS change first (its `/add-endpoint`); say so and stop if it isn't there.
3. **Guidance.** For each UI capability (a dialog, a data table, a form with validation, a date
   picker ...) run the `modern-web-guidance` search with a 2–5 word, framework-free query, and
   read the matching section of `docs/design-system.md`. Apply the guidance through Nuxt UI and
   the design system; the design system wins a disagreement (note it in the reply).
4. **Composable.** Types for the responses, fetchers and mutations in
   `app/composables/use<Feature>.ts`, next to the existing ones. Relative `/api/...` URLs;
   `sealedFetch` for anything secret the user types; 422 `details` mapped to field errors.
5. **Page.** `app/pages/<feature>/...vue` with `definePageMeta({ permission: '<module>.<action>' })`
   (the same code the backend checks), content in `<AppPage>`, actions behind `can('<code>')`.
   Reuse `ListFilterBar`, `UTable` + `SortHeader`, `TablePagination`, `StatusBadge`,
   `ConfirmDialog`, `AppChart`, `KpiCard`. Formats through `utils/format.ts`. Icons as literal
   strings.
6. **Components.** Only when the page grows: `app/components/<feature>/<Feature><Thing>.vue`.
   Pure helpers in `app/utils/<feature>.ts`.
7. **Menu.** Menus come from the backend (`GET /api/me/menu`, edited in Administration > Menus).
   A new page needs its menu entry there, and its permission in BE's `rbac.py`. Say which.
8. **Accessibility.** Labels on every control, keyboard order, focus after dialogs close,
   errors next to fields, nothing by colour alone.
9. **Tests.** `e2e/ui/<feature>[-<area>].spec.ts` with fixtures in `e2e/fixtures/<feature>.ts`:
   the page without the permission (`/forbidden` or hidden actions), the happy path, a 422 shown
   on the field, and the empty state.
10. **Security.** If the page renders HTML from data, builds URLs or redirects from data, uploads,
    imports or downloads: run the `security-review` skill on the change.
11. Run `/verify`. End the reply with what changed (file links), the checks and their output,
    the security review result, a `### Modern Web Guidance` section, and anything a person must
    do (backend change, menu entry, environment variable).

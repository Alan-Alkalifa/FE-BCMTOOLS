# Modern web guidance pass on the SCCA frontend — plan

Date: 1 Dec 2026. Repo: `BCMTOOLS/frontend` (Nuxt 4, Vue 3, Nuxt UI 4, Tailwind 4, `ssr: false`).
Skill: `.agents/skills/modern-web-guidance` (pinned `2026_11_16-268fb9ea`). Follows the SCCA security
review (`docs/security/scca-review-2026-12-01/`) and the earlier whole-app pass
(`docs/modern-web/2026-12-01/`). Companion files: `tasks.md`, `result.md`.

## Rules for this pass

- The skill's rules: search, retrieve, apply, disclose. Baseline *widely available* features need no
  fallback; anything newer follows the guide's fallback advice.
- The repo's rules win where they differ (`.agents/rules/frontend-standards.md`): apply guidance
  **through Nuxt UI, Tailwind and `docs/design-system.md`**, no new dependency, no `v-html`, no
  hand-written CSS where Nuxt UI does the job, light mode only, English UI text.
- SCCA only. A shared component (`SortHeader`, `useTableSort`) changes only behind an opt-in, so the
  BCP, BIA and RA screens and their e2e tests stay as they are.

## Scope

1. **Deterministic scan of the SCCA code:** `legacy-scan` on `components/scca`,
   `components/admin/scca-config`, `pages/scca`, the three SCCA admin pages, `composables/useScca*`,
   `utils/scca*` and the new `utils/csv.ts`. Each finding checked against its `keepWhen` / `dropWhen`.
2. **Guided audit of the SCCA UI patterns** the scan doesn't cover:

| Pattern | Where | Guides to search |
|---|---|---|
| Sortable, paged list tables | Manage, Monitoring (Renewals, Register, Bottlenecks), Approval (Inbox, History, Board) | `sortable-table`, `responsive-table` |
| Long-running import | SCCA migration (read and import workbooks) | `progress` |
| Workbook and evidence uploads | Upload Excel, Approve on behalf, migration | file input / upload searches |
| Charts | `SccaBarChart`, `SccaLineChart` | `accessibility` |
| Numbers and percentages | Recovery, interdependency DR capacity, configuration | `forms` (input types, `inputmode`) |
| Save errors and dialogs | every SCCA form and dialog | `forms` (dynamic error announcements) |
| Filter bars | list pages | `forms` (`<search>`) |

## Steps

1. Baseline: `eslint` and `nuxt typecheck` pass (after the security fixes).
2. Scan, verify, fix (part 1).
3. Search and retrieve the guides; compare each pattern; fix what the guides require and Nuxt UI
   allows; record what was checked and found clean.
4. Verify: `eslint`, `nuxt typecheck`, `nuxt generate`, Playwright UI project (SCCA specs plus the
   whole project, because `useTableSort` is shared); new e2e checks for each change; re-scan.
5. Write `result.md` with a "Modern Web Guidance" disclosure per applied guide.

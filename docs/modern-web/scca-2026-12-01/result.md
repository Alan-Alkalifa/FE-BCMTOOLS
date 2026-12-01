# Modern web guidance pass on the SCCA frontend — result

Date: 1 Dec 2026. Plan: `plan.md`. Steps: `tasks.md`. Skill `modern-web-guidance`
(`2026_11_16-268fb9ea`), applied through Nuxt UI and `docs/design-system.md`.

**Summary.**
- The legacy scan of the SCCA code finds nothing new. The only finding is the JSON clone of Vue
  state in `useSccaConfigAdmin`, which the earlier pass already dropped.
- The guided audit changed three things:
  - **The 7 SCCA list tables** now follow the `sortable-table` / `responsive-table` guides:
    - `aria-sort` on the sorted column's header only;
    - sort buttons named by the column, described as "Sortable";
    - focus stays on the button after a sort;
    - each table has a caption and is a named, keyboard-scrollable region.
  - **SCCA migration** tells screen-reader users how far reading and importing have got, in a polite
    status (`progress`).
  - **17 SCCA save-error alerts** are now announced (`role="alert"`, `forms`).
- Charts, number fields, filter bars and uploads were checked and are already in line.
- No new dependency, no visual change, and other modules' tables keep their behaviour (opt-in).

## Part 1: legacy-scan (SCCA code, 65 files)

| Path | Findings |
|---|---|
| `components/scca` (27), `components/admin/scca-config` (11), `pages/scca` (14), `pages/admin/{scca-config,scca-migration,settings/scca}.vue`, `composables/useScca{,Import,Workflow}.ts`, `utils/scca*.ts`, `utils/csv.ts` | 0 |
| `composables/useSccaConfigAdmin.ts` | 1 `js/structured-clone`, **dropped** (the `copy()` helper clones Vue reactive state, a `Proxy`, where `structuredClone` throws; same reason as in the earlier pass) |

After the changes in part 2, a re-scan of every changed file reports 0.

## Part 2: guided audit

| Pattern (guide) | Before | After |
|---|---|---|
| Sort state on the header (`sortable-table`) | No `aria-sort` anywhere. The button's name carried the state and the next action ("Application name, sorted ascending. Sort descending") | `UTable` gets the server's sort (`sorting`, `manualSorting`). Only the sorted column is `enableSorting`, so Nuxt UI sets `aria-sort="ascending"/"descending"` on that one `<th>` and on no other (never `"none"`) |
| Sort button name (`sortable-table`) | "Sort by X" / state sentence | The column name, with `aria-description="Sortable"`, `type="button"`. The arrow icon was already `aria-hidden` (Nuxt Icon default) |
| Focus after sorting (`sortable-table`) | Lost: the column list is rebuilt and TanStack's `FlexRender` treated each new header function as a new component, replacing the button | `useTableSort` returns the same header function per column, so the button is kept and keeps focus |
| Table name and scrolling (`responsive-table`, `sortable-table`) | No caption; the scroll container was not focusable | `caption` on each table (Nuxt UI renders it `sr-only`); the scroll container is `role="region"`, named like the caption, `tabindex="0"` (Nuxt UI already draws its `focus-visible` outline) |
| Long import (`progress`) | Only the button text changed ("Importing 3 of 20…"), which a screen reader doesn't read | An always-present `role="status"` line: "Importing 20 SCCAs: 25% done", once at the start and then at each quarter, also while reading workbooks. Focus never moves; the finished run is announced by its toast |
| Save errors (`forms`) | 17 `UAlert`s that appear after Save / Submit had no live role (`UAlert` sets none) | `role="alert"` on each: the five SCCA tab forms, the on-behalf, reassign and generate dialogs, and the configuration parts (versions, questions, steps, formula, DR, notes, reminders, access rule). Load errors stay as they are |

### Checked and already in line
- **Charts** (`accessibility`): `AppChart` gives each chart `role="img"`, a title, a summary and the
  same numbers as a table.
- **Number fields** (`forms`): RTO, percentages and configuration numbers are quantities with
  `min`/`max`/`step`, so `type="number"` (or `UInputNumber`) is right. The guide's warning is for
  codes ("DON'T use `type="number"` for credit cards, ZIP codes, or one-time passcodes").
- **Filter bars** (`forms`, `<search>`): `ListFilterBar` already has `role="search"`. Vue's
  compiler doesn't list `<search>` as an HTML tag, so the role is the right form here.
- **Uploads:** the native file input is labelled ("Choose the SCCA workbook") and limited with
  `accept`. A visible button opens it, and the API checks type and size (security review).
- **Dialogs:** Nuxt UI `UModal` (Reka) gives a title, focus trap and Escape.

### Not changed (decisions)
- **First sort direction.** The guide's first activation sorts ascending. The SCCA tables start dates
  and counts descending on purpose (`firstDesc`: the newest or largest is the useful end). Kept.
- **Row reordering with `moveBefore()` / view transitions.** These don't apply: rows come sorted and
  paged from the server, so a sort loads a new page of rows.
- **A visible progress bar.** `UProgress` puts attributes on its outer `div`, so its
  `role="progressbar"` can't be named (the guide's labelling rule). The status line gives the same
  information without an unnamed progress bar. Worth raising with Nuxt UI.

### Recommendations
- **Other modules:** BCP, BIA and RA lists use the same `useTableSort`. Turning on
  `{ ariaSort: true }` there gives them the same header semantics. Their e2e tests look for
  "Sort by …" names and would need the same update as `scca-workflow.spec.ts`.
- **"Sorted by" announcement:** the guide also suggests one polite message per sort ("Sorted by
  Renewal date, descending, 27 rows"). For server-sorted pages it belongs after the new page
  loads; a small shared status in `TablePagination` would do it for every list.
- **Update the skill:** `npx -y modern-web-guidance@latest update` (newer SKILL.md available).

## Verification
Run on a Linux copy of the frontend (the PC's shell was not responding):
- `eslint` (app and e2e) and `nuxt typecheck` pass. `nuxt generate` builds.
- **Playwright UI project, Chrome, 4 workers:** 391 passed, 1 failed. The failure was
  `ra.spec.ts:1004`, which timed out after 1.5 min under load and passed when run alone; it doesn't
  touch a changed file. All 5 SCCA specs pass (78 tests), including:
  - the updated sort test (`aria-sort` on one header only, the button's description, the named
    region, focus kept after sorting);
  - `a screen reader hears how far the import is, without moving focus`;
  - the alert role on a Result save error.
- Re-scan: 0 findings in the changed files.

### Modern Web Guidance
- **`sortable-table`**: I set the sort state through Nuxt UI's `sorting` with `manualSorting`, and
  enabled sorting only on the sorted column, because Nuxt UI otherwise writes `aria-sort="none"`
  ("Do not set `aria-sort="none"`"). I also kept the same header function per column so the
  button isn't remounted ("Keep focus on the header button that was activated").
- **`responsive-table`**: I made each `UTable` scroll container a named region with `tabindex="0"`
  and gave the table a caption, so keyboard users can scroll wide tables ("Add a `tabindex="0"`
  attribute to the container").
- **`progress`**: I didn't use `UProgress` because its progressbar can't be named. Reading and
  importing are announced in a polite status at each quarter, without moving focus ("update a
  polite status element").
- **`forms`**: I added `role="alert"` to the SCCA save-error alerts, since Nuxt UI's `UAlert`
  has no live role ("DO use `aria-live` for dynamic error announcements").

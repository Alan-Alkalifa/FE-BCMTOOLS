# BCM Tools design system

The visual and interaction rules for BCM Tools, CIMB Niaga's internal Business Continuity Management app. It is built on [Nuxt UI 4](https://ui.nuxt.com/docs) and Tailwind CSS 4: we theme Nuxt UI rather than write components from scratch, and only add components for patterns Nuxt UI doesn't cover.

| | |
|---|---|
| Scope | BCM Tools only (not a shared package) |
| Style | Corporate and clean: white surfaces, thin borders, minimal shadows, red as an accent |
| Colour mode | Light only |
| Accessibility | WCAG 2.2 AA |
| UI language | English |
| Formats | Dates in English: `16 Oct 2026`; numbers and money Indonesian: `1.234.567,89`, `Rp 1.234.567`; times in WIB |

**Where things live**

| File | Contents |
|---|---|
| `app/assets/css/main.css` | Tokens: CIMB palette, chart palette, font, motion, accessible shade choices |
| `app/app.config.ts` | Nuxt UI colour aliases and component overrides (e.g. compact tables) |
| `app/utils/format.ts` | Date, number, currency and percent formatting |
| `app/utils/chart.ts` | Chart palette and ECharts base theme |
| `app/utils/status.ts`, `app/components/StatusBadge.vue` | Status scale pattern |
| `app/layouts/default.vue`, `app/components/AppPage.vue`, `AppLogo.vue`, `UserMenu.vue`, `NotificationsMenu.vue` | App shell |

> **Brand colours are an approximation.** The red palette is built around the two colours in the official logo (`#ED3024` and `#790008`). Confirm the official values with the CIMB Niaga brand team and update `--color-cimb-*` in `main.css`; everything else follows.

---

## Contents

- [Foundations](#foundations)
  - [Colour](#colour)
  - [Typography](#typography)
  - [Spacing and layout](#spacing-and-layout)
  - [Radius, borders and elevation](#radius-borders-and-elevation)
  - [Iconography](#iconography)
  - [Motion](#motion)
  - [Formatting](#formatting)
- [Components](#components)
  - [Buttons and links](#buttons-and-links)
  - [Forms](#forms)
  - [Data tables](#data-tables)
  - [User search with filters](#user-search-with-filters)
  - [Feedback](#feedback)
  - [Loading states](#loading-states)
  - [Status badges](#status-badges)
  - [Cards and KPI tiles](#cards-and-kpi-tiles)
  - [Charts](#charts)
  - [Navigation and page structure](#navigation-and-page-structure)
- [Accessibility checklist](#accessibility-checklist)
- [Writing style](#writing-style)
- [Changing the system](#changing-the-system)

---

## Foundations

### Colour

Always use **semantic** colours (`primary`, `error`, `text-muted`, `bg-elevated`, ...) in components, never raw palette classes like `text-red-600`. Semantic names are what let us retune the palette in one place.

The one exception is **brand surfaces**: large areas that are the brand rather than UI, such as the login page's left panel (`from-cimb-950 via-cimb-900 to-cimb-700` gradient with white text). They use the `cimb-*` palette directly. Keep text on the dark end (`cimb-900`/`950`), in white or `white/70` and above, so it stays above 4.5:1; translucent white on `cimb-700` drops below that.

#### Semantic colours

| Name | Palette | Shade used for fills and text | Use for |
|---|---|---|---|
| `primary` | `cimb` (CIMB red) | 600 `#D21E13` | Primary actions, active navigation, links, focus rings |
| `neutral` | Tailwind `slate` | — | Text, borders, backgrounds, secondary buttons |
| `secondary` | Tailwind `slate` | — | Rarely; prefer `neutral` |
| `success` | Tailwind `green` | 700 `#15803D` | Completed, passed, healthy |
| `info` | Tailwind `blue` | 600 `#2563EB` | Neutral information, in progress |
| `warning` | Tailwind `amber` | 700 `#B45309` | Needs attention, at risk |
| `error` | Tailwind `rose` | 700 `#BE123C` | Failures, validation errors, destructive actions |

Nuxt UI uses shade 500 for fills by default. We override that in `main.css` (`--ui-primary`, `--ui-error`, ...) because white text on the 500 shades of red, green and amber is below 4.5:1. Every shade in the table above reaches at least 4.5:1 against white, so solid buttons, badges and coloured text all pass AA.

#### CIMB red palette (`cimb`)

| Shade | Hex | Notes |
|---|---|---|
| 50 | `#FEF3F2` | Tinted backgrounds (subtle badges, selected rows) |
| 100 | `#FEE4E2` | |
| 200 | `#FDCDCA` | |
| 300 | `#FAA7A1` | |
| 400 | `#F5736A` | |
| **500** | **`#ED3024`** | **Logo red.** Logo and large decorative accents only: 4.2:1 on white, too low for text |
| **600** | **`#D21E13`** | **`primary`.** Buttons, links, active states (5.3:1 on white) |
| 700 | `#B0170F` | Hover/pressed on primary |
| 800 | `#911611` | |
| 900 | `#790008` | Logo maroon |
| 950 | `#44030A` | |

#### Brand red vs. error red

CIMB's brand colour is red, and red also means "error". To keep them apart:

1. **Different hue.** Brand red is a warm orange-red (`#D21E13`); errors use a cooler crimson (`rose-700`, `#BE123C`).
2. **Errors always carry an icon and words.** `i-lucide-circle-alert` plus a message such as "Sign-in failed". Never signal an error with colour alone.
3. **Destructive buttons are not primary-red.** Use `color="error"` with `variant="soft"` or `"outline"` (`variant="solid"` only inside the confirmation dialog), and a verb that names the action ("Delete plan").
4. **Use red sparingly.** One primary button per view. Most of the screen is white and slate; red marks the one thing to do next or where you are.

#### Neutrals and surfaces

Use Nuxt UI's semantic utilities. Values come from `slate`.

| Utility | Use for |
|---|---|
| `text-highlighted` | Headings, key values |
| `text-default` | Body text, table cells |
| `text-muted` | Labels, secondary text, helper text (4.8:1, passes AA) |
| `text-dimmed` | Placeholders and disabled text only (below 4.5:1, so never for content people need to read) |
| `bg-default` | Page and card surface (white) |
| `bg-muted` | Table headers, login background |
| `bg-elevated` | Hover and selected states |
| `border-default` | Card borders, dividers |
| `border-accented` | Input borders, stronger separators |

#### Data visualisation palette

The [Okabe-Ito](https://jfly.uni-koeln.de/color/) palette, which stays distinguishable for the common forms of colour blindness. Use the series **in order**; don't pick colours by preference.

| Token | Hex | |
|---|---|---|
| `chart-1` | `#0072B2` | Blue |
| `chart-2` | `#E69F00` | Orange |
| `chart-3` | `#009E73` | Bluish green |
| `chart-4` | `#D55E00` | Vermillion |
| `chart-5` | `#56B4E9` | Sky blue |
| `chart-6` | `#CC79A7` | Reddish purple |
| `chart-7` | `#7A6F00` | Olive (darkened Okabe-Ito yellow, which is unreadable on white) |
| `chart-8` | `#64748B` | Slate, for "Other" or baseline series |

CSS: `bg-chart-1`, `text-chart-3`, `var(--color-chart-2)`. TypeScript: `CHART_PALETTE` from `app/utils/chart.ts`. Brand red is deliberately **not** a series colour, so a red bar never reads as "bad".

When a chart shows status (e.g. passed/failed), use the status colours with labels instead of the series palette.

### Typography

**Typeface:** [Inter](https://rsms.me/inter/) (variable), self-hosted from the `@fontsource-variable/inter` package so it works on the private network. Nuxt UI's Google Fonts download is turned off (`ui.fonts: false`). Stylistic set `cv11` (single-storey `a`) is on for legibility.

| Role | Classes | Size / line height | Use |
|---|---|---|---|
| Page title | set by `AppPage` | 16 / 24px semibold | `h1` in the navbar, with the page's icon; also the browser tab title |
| Display | `text-2xl font-semibold` | 24 / 32px | A person or record name heading a detail page |
| Section heading | `text-lg font-semibold` | 18 / 28px | Card or section titles (`<h2>`) |
| Card title | `font-semibold` | 16 / 24px | Titles inside cards (`<h3>`) |
| Body | `text-sm` | 14 / 20px | Default for forms, tables and content |
| Small | `text-xs` | 12 / 16px | Table headers (uppercase, tracking-wide), captions, footers |
| KPI value | `text-3xl font-semibold tabular-nums` | 30 / 36px | Numbers on stat tiles |

Rules:

- **14px is the base size.** This is a data-dense work tool; 16px is reserved for titles.
- **Numbers in tables, KPIs and anything compared vertically use `tabular-nums`** so digits line up. Compact tables apply it automatically.
- Weights: 400 regular, 500 medium (buttons, labels), 600 semibold (headings). Don't use 700+.
- Headings are sentence case ("Recovery plans", not "Recovery Plans"). No all-caps except table headers.
- Keep heading levels in order: one `h1` (the navbar title from `AppPage`), then `h2`, then `h3`.

### Spacing and layout

Tailwind's 4px scale. Prefer these steps:

| Token | px | Use |
|---|---|---|
| `1` | 4 | Icon to text inside badges |
| `2` | 8 | Between related controls, compact table cell padding (vertical) |
| `3` | 12 | Compact table cell padding (horizontal), gaps inside cards |
| `4` | 16 | Form field spacing, card padding on mobile |
| `6` | 24 | Between cards and sections, card padding on desktop |
| `8` | 32 | Between major page regions |

**Density:** comfortable layout, compact data. Pages and cards breathe (24px gaps); tables and forms are tight (32px controls, 8×12px table cells).

**Layout:**

- App shell: a collapsible sidebar (menu from the database) and a 64px navbar per page (title, icon, actions). See [Navigation](#navigation-and-page-structure).
- Page content is capped at `max-w-7xl` (1280px) and centred, so tables and forms don't stretch on wide monitors.
- Grids: `grid gap-6 md:grid-cols-2` for cards, `lg:grid-cols-4` for KPI rows.
- Breakpoints are Tailwind's (`sm` 640, `md` 768, `lg` 1024, `xl` 1280). The app is designed for desktop (≥1280px) but must stay usable at 768px. The module grid goes from one column to two at `sm` and three at `lg`.

### Radius, borders and elevation

Radius is controlled by `--ui-radius: 0.25rem` and Nuxt UI's multiples of it:

| Element | Radius |
|---|---|
| Badges, checkboxes | 4px |
| Buttons, inputs, selects, menu items | 6px |
| Cards, modals, popovers, tables | 8px |
| Avatars | Full circle |

Borders do the work shadows do elsewhere:

- Cards, tables and inputs: 1px `border-default` / `ring-default`. **No shadow.**
- Shadows only for things that float above the page: dropdown menus, popovers, tooltips, modals, toasts (Nuxt UI defaults).
- Don't stack cards inside cards. Use a divider or a sub-heading instead.

### Iconography

- **Set:** [Lucide](https://lucide.dev/icons/) only (`i-lucide-*`), bundled at build time.
- **Write icon names as literal strings** so the build can find them; names built at runtime (`` `i-lucide-${name}` ``) won't be bundled and will be blank.
- **Sizes:** 16px inline with 14px text (default), 20px in navigation, 24px+ only for empty states.
- **Icons support text, not replace it.** An icon-only button needs `aria-label` and a tooltip.
- Standard meanings: `circle-alert` error, `triangle-alert` warning, `circle-check` success, `info` information, `circle-help` unknown, `log-out` sign out, `plus` create, `pencil` edit, `trash-2` delete, `download` export, `search` search, `filter` filter.

### Motion

| Token | Value | Use |
|---|---|---|
| `--duration-fast` | 150ms | Hover, focus, small state changes |
| `--duration-normal` | 200ms | Menus, popovers, modals, toasts appearing |
| `--ease-standard` | `cubic-bezier(0.2, 0, 0, 1)` | Everything |

- Only fades and short slides (≤8px). No bouncing, scaling or decorative animation.
- Never animate content people are reading (tables, numbers).
- `prefers-reduced-motion: reduce` turns all animation and transitions off (global rule in `main.css`).

### Formatting

The UI is in English; numbers, dates and currency follow Indonesian conventions. Always format through `app/utils/format.ts` (auto-imported), never with `toLocaleString()` directly, so the locale and the WIB time zone are consistent.

| Function | Example output | Notes |
|---|---|---|
| `formatDate(value)` | `16 Oct 2026` | Three-letter English months everywhere |
| `formatDateTime(value)` | `16 Oct 2026, 22:30 WIB` | Always shown in Jakarta time, whatever the browser's time zone |
| `formatNumber(value)` | `1.234.567,89` | Up to 2 decimals by default |
| `formatCurrency(value)` | `Rp 1.234.567` | No decimals by default |
| `formatPercent(0.125)` | `12,5%` | Input is a fraction |

All return `null` for missing values; render that as an em dash `—`. The backend sends UTC timestamps; convert only for display.

---

## Components

Use Nuxt UI components (`U*`) with the props below. Only build a custom component when the same combination appears on three or more screens.

### Buttons and links

| Variant | Props | Use |
|---|---|---|
| Primary | `color="primary"` (default), `variant="solid"` | The main action of a page or dialog. **One per view.** |
| Secondary | `color="neutral" variant="outline"` | Other actions next to a primary ("Cancel", "Export") |
| Tertiary | `color="neutral" variant="ghost"` | Toolbar and low-emphasis actions, icon buttons |
| Destructive | `color="error" variant="soft"` | Delete/revoke. Opens a confirmation; the dialog's confirm button is `color="error" variant="solid"` |
| Link | `variant="link"` | Navigation inside text or card footers |

- **Sizes:** `md` (32px) is the default everywhere, including forms. `lg` (36px) only for a single hero action (e.g. "Sign in with Microsoft"). `sm` (28px) in table rows and dense toolbars.
- **Labels** are verbs in sentence case: "Create plan", "Save changes", not "OK" or "Submit".
- **Order:** in dialogs and forms, primary on the right, secondary to its left. In page headers, primary is the right-most action.
- **States:** show a spinner while the action runs (see [Loading states](#loading-states)); `disabled` only with a visible reason nearby.
- **Full-page navigations** (`/auth/*`) need `external`, so the router doesn't handle them.

### Forms

Use `UForm` + `UFormField` with a [Zod](https://zod.dev) schema for validation.

```vue
<UForm :schema="schema" :state="state" class="space-y-4" @submit="onSubmit">
  <UFormField label="Plan name" name="name" required>
    <UInput v-model="state.name" class="w-full" />
  </UFormField>
  <UFormField label="Owner" name="owner" help="The person accountable for keeping this plan current.">
    <USelectMenu v-model="state.owner" :items="owners" class="w-full" />
  </UFormField>
  <div class="flex justify-end gap-2">
    <UButton color="neutral" variant="outline" label="Cancel" />
    <UButton type="submit" label="Save plan" loading-auto />
  </div>
</UForm>
```

- **Layout:** one column, labels above fields, 16px between fields (`space-y-4`), max width `max-w-xl` for single-column forms. Group long forms into cards with `h2` section headings.
- **Controls:** `md` size (32px). `UInput` text, `UInputNumber` numbers, `USelect` for ≤7 fixed options, `USelectMenu` for longer or searchable lists, `UInputDate` for dates, `UTextarea` for free text, `URadioGroup` for 2–4 visible choices, `USwitch` for settings that apply immediately, `UCheckbox` for opt-ins in a form.
- **Required fields:** mark with `required` (asterisk). If most fields are required, mark the optional ones "(optional)" instead.
- **Help text** goes in `help`, below the field, in `text-muted`. Don't use placeholders as labels; placeholders are for format examples only (`e.g. 4 hours`). Help that changes with a choice (e.g. a reason) says what that choice does, and is updated the moment the choice changes.
- **A field that decides the rest of the form goes first** (SCCA's and RA's *Reason for assessment*): on its own row, the control half width (`w-full sm:w-[calc(50%-0.5rem)]` in a two-column form) and its help across the whole row, never squeezed into the control's width. Everything after it sits in a `<fieldset :disabled>` with `opacity-60` until it is chosen, and its help says so ("Pick the reason first…"). Links that act like buttons in that part get `:disabled` too, since a fieldset doesn't disable links. When the choice brings a whole record to enter with it (RA's New building), that record's tabs sit below the form, outside it (their forms are their own), and one **Create** button under them checks every tab, opens the first that needs attention and saves everything at once.
- **A choice that limits a later one** (SCCA's reason → application, RA's reason → building) filters the later picker and says so in its help. Changing the first choice to one the later pick doesn't fit asks first (*Change the reason?*, saying why and what is cleared, **Change reason** / Cancel); Cancel keeps both. Where the later pick can't change (an existing record), the unfitting options are disabled with the reason as their description.
- **What a pick brings with it** is a `UAlert` under the picker, not a checkbox: `info` (*No RA yet for this building*, *Existing building* — what was copied, check it) or `warning` when something is already in progress (*This building already has an RA in approval* — check with its owner first).
- **Two-column forms** pair related fields on one row: dates side by side (*Assessment date* | *Renewal due date*); a computed value that replaces a field (e.g. "Renewal due 28 Oct 2027, one year after this assessment.") takes that field's place as `text-muted` text. Don't ask for a value that follows from another one (the RA period is the year of the assessment date; say so in the date's help).
- **Validation:** validate on blur and on submit, not on every keystroke. Error text appears under the field in `error` colour, says what's wrong and how to fix it ("Enter an RTO between 1 and 72 hours"), and the field gets `aria-invalid`. On submit failure, focus the first invalid field.
- **Server errors** that aren't about one field: a `UAlert color="error"` at the top of the form.
- **Dates** are entered and shown as `16 Oct 2026`; send ISO dates (`2026-10-16`) to the API.
- **Text limits**: every text field shows how many characters it uses of its limit under the field (`<FieldCount>` in the field's `#hint` slot, and `maxlength` on the input), with the limits of `utils/limits.ts` (`TEXT_LIMITS`: 32, 64, 255, 2,000, and 3,000 for an RA hazard's existing mitigation and action plan), the same as the API's.
- **Money:** prefix `Rp`, no decimals unless the field needs them; format with `formatCurrency` when displayed.
- **A fixed word before the value** (the Hyspace floor: "Lantai" then the floor) is a leading slot of the `UInput`, not a separate label: the user types only the variable part, the form adds the word on save and takes it off what was saved (`raHyspaceFloorShown` / `raHyspaceFloorStored`), and the length limit is the whole stored text's.
- **A choice that is closed for now but can be opened by an exception** (SCCA's and RA's reason outside its assessment window) stays selectable, with its window in the option's `description` and a note under the field once picked (`windowReasonText`, `windowReasonNote`).

### Data tables

Use `UTable` (TanStack Table under the hood). The app config makes every table compact: 8×12px cells, 12px uppercase headers on `bg-muted`, `tabular-nums`.

| Concern | Rule |
|---|---|
| Alignment | Text left, numbers and money **right**, status badges and actions left |
| Columns | Most important identifying column first (name/ID). Actions column last, `sm` ghost icon buttons or a `...` dropdown |
| Width | Don't wrap identifiers; truncate long text with a tooltip showing the full value |
| Sorting | Sortable headers are `<SortHeader>` buttons in the column's `#<column>-header` slot: the header's type (12px uppercase), an up/down arrow on the sorted column and a faint ↕ on the others, an `aria-label` saying the current order. A click sorts by that column in its natural first direction (dates and counts newest/largest first, text A–Z); a second click reverses it. The sort is done on the server across all pages, lives in the URL (`sort`, `dir`; the default is left out) and survives *Clear filters*. The default sort is the most useful one (e.g. Buildings: *Last updated*, newest first). The SCCA and RA lists (Monitoring, Manage, Approval) sort on every column. Two tables on one page keep their own sort: the second gets its own URL keys (`useTableSort(firstDesc, { prefix: 'coming_', page: 'coming' })`, as RA Approval's *Coming up*) |
| Filtering | `<ListFilterBar>` above the table, the same on every list: search first (`#search`), then the filters in the order status/step → category → reason → person → dates, *Clear filters* when one is set, export or primary actions on the right (`#actions`). Filters live in the URL |
| Pagination | `UPagination` below the table, right-aligned, with "Showing 1–20 of 312" and **Rows per page** (10, 20, 50 or 100) on the left. 20 rows per page by default (`ROWS_PER_PAGE`); list pages keep the size in the URL with `useRowsPerPage()`, and pass `page-sizes` to `TablePagination` |
| Row click | If rows open a detail page, the whole row is clickable **and** the name cell is a real link (for keyboard and new-tab use) |
| Row actions | Open / edit only. Decisions (approve, reject) are made on the record's page, where its details are in view, never from a list row; lists show the status that waits for a decision. Nothing that removes data sits on a row |
| Last updated | A list people revisit gets a *Last updated* column (date; date and time in WIB in a tooltip) |
| Excel exports | One row per record (an RA, not a building with an RA count), dates as Excel date cells (`d mmm yyyy`), statuses and codes in words, the filters written above the table |
| Selection | Checkbox column first, with a header box for the page (indeterminate when part of it is ticked); the toolbar says how many are selected, offers *Clear selection*, and the action names what it acts on (*Export 3 selected to Excel*; without a selection it acts on every row that matches the filters). A selection survives paging |
| Loading | `<SkeletonTable>` for the first load; `UTable :loading` (progress bar, rows stay visible) for refreshes. See [Loading states](#loading-states) |
| Empty | Centred message in the table body: what's missing and the next step ("No plans yet. Create the first plan."), with the primary action if the user can take it |
| Error | `UAlert color="error"` above the table with a "Try again" button; keep the last good data visible if there is any |
| Missing values | `—`, never blank or `null` |
| Dates and numbers | Through `format.ts` |

### User search with filters

Finding a person among thousands: the search narrows by six filters, always in this order: **Directorate**, **Sub-directorate**, **Group**, **Province**, **City**, **District** (the HR file's fields). Don't build your own dropdowns for these.

| You are building | Use | You get |
|---|---|---|
| A field that picks one user | `<UserPicker filters>` | The picker, a **Filters** button with the number of active filters, and the filters in a popover |
| A list or table of your own that is narrowed by these fields | `<UserFilters>` | The six dropdowns, the count and **Clear filters** |
| Your own controls over the same data | `useUserFilters()` | The picks, the values of each list and the query parameters, with no layout |

Filters are on in the approver and signer pickers: RA signers (`RaSignerSelect`), RA **Change the signer**, SCCA and BIA **Reassign** dialogs, and the SCCA form's Contributor and Business stakeholder.

#### How the lists behave

- Each list holds what still finds someone with the **other** picks: a Directorate narrows Sub-directorate and Group, a Province narrows City and District, and a later pick narrows the earlier lists too. To move to another Directorate, set Sub-directorate back to *All sub-directorates* first, or **Clear filters**.
- When an earlier filter of a chain changes (Directorate → Sub-directorate → Group; Province → City → District), a later pick that its list no longer holds is cleared. This happens when picks are made faster than the lists refresh, or when your code changes the v-model.
- Each dropdown has a search box and an *All …* item that clears it. A list with nothing to pick is disabled and says so under it (*No districts yet*: the HR file has no District column yet).
- A search that is cut short says *Showing 20 of 134. Narrow with the filters.*

#### The v-model

One object of the picked values, keyed by the API's query parameters. A filter that isn't picked is left out. The object is replaced on each change, never changed in place, so a plain `watch` sees it.

```ts
import type { UserFilterValues } from '~/composables/useUserFilters'

const filters = ref<UserFilterValues>({})
// { directorate?, sub_directorate?, org_group?, province?, city?, district? }
```

#### `<UserPicker>`

| Prop | Type | Default | |
|---|---|---|---|
| `v-model` | `number \| null` | | The picked user's id |
| `filters` | `boolean` | `false` | Adds the Filters button. Ignored (no button) when `endpoint` isn't `/api/users` |
| `permission` | `string` | | Only users holding it; passed to the search and the lists |
| `levels` | `string[]` | | Only these organization levels; passed to the search and the lists |
| `selected` | `PickedUser \| null` | `null` | Names the current value before a search returns it |
| `placeholder`, `ariaLabel`, `disabled` | | | As on any select; `disabled` disables the Filters button too |
| `endpoint` | `string` | `/api/users` | Another search with the same answer shape |
| `text` | `string` | | Free text mode: the name shown, which need not be a user's. Nothing is searched until the list opens |
| `compactFilters` | `boolean` | `false` | The Filters button as an icon only (a table row); its name stays "Filters" |

Events: `update:modelValue` (the id), `pick` (the user, or `null` when cleared) and, in free text mode, `type` (the text kept with *Use “…” as typed*, empty when cleared).

A name that can also be a note ("(Sesuai Shift)") or someone outside BCM Tools, as in the recovery team and call tree:

```vue
<UserPicker
  :model-value="row.userId"
  :text="row.name"
  filters
  compact-filters
  aria-label="Name"
  @pick="(user) => user && fill(row, user)"
  @type="(text) => keep(row, text)"
/>
```

#### `<UserFilters>`

| Prop | Type | Default | |
|---|---|---|---|
| `v-model` | `UserFilterValues` | `{}` | The picks |
| `permission` | `string` | | The lists count only users holding it |
| `levels` | `string[]` | | The lists count only these organization levels |
| `layout` | `'inline' \| 'stacked'` | `'stacked'` | `inline` for a row above a table, `stacked` in a popover or a side column |
| `disabled` | `boolean` | `false` | Disables the dropdowns and **Clear filters** |

Event: `update:modelValue`.

`<UserFilterField>` is the wrapper behind `UserPicker filters`: put it around a picker of your own (`v-model` the picks; props `enabled`, `permission`, `levels`, `disabled`, `subject`, `compact`) and send `userFilterQuery(picks)` with your search.

#### `useUserFilters(options)`

Options, all optional: `values` (a `Ref` the picks live in, e.g. a v-model; its own otherwise), `permission` and `levels` (values, refs or getters) and `debounce` (milliseconds, 250). The lists are read once per combination of picks, and a read that is overtaken is cancelled. It has no events.

| Returns | |
|---|---|
| `values` | The picks (`UserFilterValues`), writable |
| `query` | The picks as query parameters, for your own request |
| `lists` | `{ directorates, sub_directorates, groups, provinces, cities, districts }`, `null` before the first answer |
| `pending`, `failed` | The lists are being read, or could not be |
| `activeCount` | How many filters are picked |
| `set(key, value)`, `clear()`, `reload()` | Pick or clear one, clear all, read the lists again |

`userFilterQuery(values)` and `userSearchHint(shown, total)` are exported by the same file; `USER_FILTERS` holds the keys, labels and hints in order.

#### API

`GET /api/users` (needs `scca.access`, `ra.access`, `ra_branch.access`, `bianca.access`, `bianca.config.manage` or `admin.users.manage`) answers `{ items, total }`: the first 20 active users by name, and how many match.

| Parameter | |
|---|---|
| `q` | Part of the name, email, ID, NIP, department or division |
| `permission` | Users holding this permission code |
| `levels` | Organization levels, comma-separated (`D-1,D-2`) |
| `directorate`, `sub_directorate`, `org_group`, `province`, `city`, `district` | Exact values; all must match |

Item fields: `id`, `display_name`, `email`, `job_title`, `department`, `mobile_phone`, `division`, `directorate`, `org_level`, `sub_directorate`, `org_group`, `province`, `city`, `district`. The last five and `total` are newer than the rest: treat them as optional.

`GET /api/users/filter-options` takes the same parameters except `q`, with the same permissions, and answers `{ directorates: [], sub_directorates: [], groups: [], provinces: [], cities: [], districts: [] }`: sorted values as stored, each list from the users who match every other pick.

#### Examples

A picker with filters:

```vue
<UFormField label="New approver" name="user_id" required>
  <UserPicker v-model="userId" permission="scca.access" aria-label="New approver" filters />
</UFormField>
```

Filters above your own table (your endpoint must accept the six parameters):

```vue
<script setup lang="ts">
import type { UserFilterValues } from '~/composables/useUserFilters'

const filters = ref<UserFilterValues>({})
const query = computed(() => userFilterQuery(filters.value))
const { data, status } = useFetch<{ items: { name: string }[] }>('/api/my-feature/people', { query })
</script>

<template>
  <UCard :ui="{ body: 'p-0 sm:p-0' }">
    <UserFilters v-model="filters" layout="inline" class="border-b border-default p-4" />
    <UTable :data="data?.items ?? []" :loading="status === 'pending'" />
  </UCard>
</template>
```

Filters restricted to a permission (the lists hold only places and units with someone who may sign an RA, at D-1 or D-2):

```vue
<UserFilters v-model="filters" permission="ra.access" :levels="['D-1', 'D-2']" />
```

The same without the component:

```ts
const { values, lists, query, set } = useUserFilters({ permission: 'ra.access' })
set('province', 'DKI Jakarta') // query.value is { province: 'DKI Jakarta' }
```

### Feedback

| Component | When | Rules |
|---|---|---|
| `UAlert` (inline) | A message about a page, form or section that stays until resolved | `variant="subtle"`, always an icon, title states the situation, description says what to do |
| Toast (`useToast()`) | Confirmation of an action the user just took ("Plan saved") | Success and info only; auto-dismiss after 5s; bottom-right; never for errors the user must act on |
| `UModal` | A focused task or a decision that blocks the flow | Title is a question or task ("Delete this plan?"), body explains consequences, actions: secondary "Cancel", then primary/destructive confirm |
| Confirmation dialog | Before destructive or irreversible actions | Name the object ("Delete 'Data centre outage'?"), say what is lost, confirm button repeats the verb ("Delete plan"). For very destructive actions, ask the user to type the name |
| Skeletons, spinners, progress | Anything that takes time | See [Loading states](#loading-states) |

Alert colours: `info` (blue) neutral information, `success` (green) completed, `warning` (amber) attention needed, `error` (rose) something failed. Icons: `info`, `circle-check`, `triangle-alert`, `circle-alert`.

### Loading states

Every wait gets feedback, but the right kind: brief waits get none, content gets a skeleton in its own shape, actions get a spinner on the control that started them, and long jobs get real progress.

#### What to show

| Situation | Show | Component |
|---|---|---|
| Navigating between pages | Thin red bar across the top of the window | `NuxtLoadingIndicator` in `app.vue` (automatic; appears after 300ms) |
| A page or section loading its data **for the first time** | Skeleton shaped like the content | `SkeletonGroup`, `SkeletonText`, `SkeletonCard`, `SkeletonTable`, `SkeletonKpi` |
| Data **refreshing** (filter, sort, page change, refetch) | Keep the current content visible, add a progress bar | `UTable :loading`, or `UProgress` (indeterminate) at the top of the card |
| A button action (save, delete, export) | Spinner in the button | `UButton loading-auto` (or `:loading`) |
| A form submitting | Spinner in the submit button; fields stay visible | `UForm loading-auto` + submit `UButton loading-auto` |
| A long job with known progress (import, bulk update) | Progress bar with percentage and what's happening ("Importing 120 of 450 plans") | `UProgress :model-value` |
| A long job without progress, over ~10s | Spinner plus a message that it's still working, and a way to leave | `UAlert color="info"` with `i-lucide-loader-circle` |
| Redirecting away (Microsoft sign-in) | Spinner in the button that started it | `UButton :loading` |

Never use a full-page spinner or overlay that blocks the whole app. Never show a skeleton and a spinner for the same thing.

#### Timing

| Wait | Behaviour |
|---|---|
| Under 300ms | Show nothing; the content just appears. A skeleton that flashes for 100ms reads as flicker. |
| 300ms – 10s | Skeleton (content) or spinner (action). |
| Over 10s | Add text saying what's happening; offer cancel if the API supports it. |
| Failed | Replace the skeleton with an error `UAlert` and a "Try again" button. Never leave a skeleton showing after a request has ended. |

`useDelayedLoading(source, delay = 300)` implements the 300ms rule:

```ts
const { data, status } = useFetch<Plan[]>('/api/plans')
const showSkeleton = useDelayedLoading(() => status.value === 'pending')
```

```vue
<SkeletonTable v-if="showSkeleton" toolbar />
<UAlert v-else-if="error" color="error" ... />
<UTable v-else-if="data" :data="data" :loading="status === 'pending'" />
```

#### Skeletons

Skeletons are grey placeholders in the **shape of the real content**, so the page doesn't jump when data arrives and the user can see what's coming.

| Component | Props | Use for |
|---|---|---|
| `SkeletonText` | `lines` (3) | A paragraph or a few lines of text |
| `SkeletonCard` | `lines` (4), `header` (true), `fields` (false: label/value rows) | A card; with `fields`, a details card like the profile's |
| `SkeletonTable` | `rows` (8), `columns` (5), `toolbar` (false) | A data table, optionally with its search/filter toolbar |
| `SkeletonKpi` | | A KPI tile |
| `SkeletonGroup` | `label` ("Loading") | Wraps several skeletons, or custom shapes, as one loading region |
| `.skeleton` class | | A single custom bar or circle inside a `SkeletonGroup`: `<div class="skeleton h-4 w-32" />` |

Rules:

- **Match the layout.** Same grid, same card count, roughly the same text widths and heights as the loaded state. `SkeletonTable` should use the real number of columns.
- **Vary widths** so it reads as text, and make the last line of a paragraph shorter (the components do this).
- **Only structure, never real labels.** Static parts that don't depend on data (page title, card titles you already know, buttons) render normally; only data-dependent parts are skeletons.
- **Pulse animation** only (no shimmer sweep). It switches off with reduced motion.
- **Don't use `USkeleton` for groups.** Nuxt UI's `USkeleton` makes every bar its own `role="alert"`, so a screen reader would announce "Loading" for each one. The components above announce once per region: a standalone skeleton is its own `role="status"` region, and inside a `SkeletonGroup` they are hidden from assistive technology while the group announces its `label`.
- **Give regions a specific label** when there are several on a page: `<SkeletonGroup label="Loading recovery plans">`.

Example, a dashboard's first load:

```vue
<SkeletonGroup v-if="showSkeleton" label="Loading dashboard" class="space-y-6">
  <div class="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
    <SkeletonKpi v-for="n in 4" :key="n" />
  </div>
  <SkeletonTable :rows="5" :columns="4" />
</SkeletonGroup>
```

#### Spinners in buttons

- Prefer `loading-auto`: Nuxt UI shows the spinner while the `@click` (or `UForm @submit`) handler's promise is pending, so you can't forget to reset it.
- The spinner replaces the leading icon; the label stays, so the button keeps its width and the user knows what's running.
- If you fill the `#leading` slot yourself (like the Microsoft logo on the login page), the slot replaces the spinner too, so render `<UIcon name="i-lucide-loader-circle" class="size-5 animate-spin" />` in it while loading.
- Spinners keep turning (slower) under reduced motion, because they're the only sign that work is running. Other animations stop.
- A loading button can't be clicked again (prevents double submits). Other controls stay usable unless the action would conflict with them.
- If the action is quick and succeeds, follow it with a success toast ("Plan saved"); if it fails, an error message, never a silent reset.

#### Accessibility

- Loading regions use `role="status"` with `aria-busy="true"` and a label, so screen readers say "Loading profile" once (polite, doesn't interrupt).
- When content arrives, don't move focus; when a user-started action finishes, keep focus on the button (or move it to the error message if it failed).
- Loading indicators must not be the only signal for a failure; see [Feedback](#feedback).

### Status badges

Statuses are shown with `<StatusBadge>`, driven by a **status scale**: a single definition of every value's label, colour and icon. Define each scale once, next to the feature that owns it, and use it everywhere that status appears (tables, detail pages, charts, filters).

```ts
// app/utils/status.ts or the feature's own file
export const planStatus = defineStatusScale({
  draft: { label: 'Draft', color: 'neutral', icon: 'i-lucide-file-pen' },
  in_review: { label: 'In review', color: 'info', icon: 'i-lucide-eye' },
  approved: { label: 'Approved', color: 'success', icon: 'i-lucide-circle-check' },
  expired: { label: 'Expired', color: 'warning', icon: 'i-lucide-clock-alert' },
})
```

```vue
<StatusBadge :scale="planStatus" :value="plan.status" />
```

(The example is illustrative; BCM scales will be defined with their features.)

Rules:

- **Every status has an icon**, so it never depends on colour alone.
- **Colour by meaning, not by position:** `success` good/done, `info` in progress/neutral, `warning` needs attention, `error` failed/breached, `neutral` not started/unknown. A scale may reuse a colour (e.g. two neutral states) but then the icons and labels must differ.
- **Ordered severity scales** (e.g. low → critical) use `neutral` → `info` → `warning` → `error`. Never use brand red (`primary`) for a status.
- Badges are `variant="subtle"` and `size="md"` (`sm` in dense tables). An unrecognised value renders as an outlined "Unknown" badge rather than breaking the page.
- Labels are short (1–3 words) and sentence case.
- Keys match the API's values exactly (`in_review`), so data can be passed straight in.

### Cards and KPI tiles

**Cards** (`UCard`) group related content. Header with an `h2`/`h3` title (optional leading icon and right-aligned actions), body, optional footer for links or secondary actions. Border only, no shadow, 24px padding (Nuxt UI default). Don't nest cards.

**KPI tiles** summarise one number on dashboards. Compose them from `UCard`:

```vue
<UCard>
  <p class="text-sm text-muted">Plans due for review</p>
  <p class="mt-1 text-3xl font-semibold tabular-nums text-highlighted">{{ formatNumber(12) }}</p>
  <p class="mt-1 text-xs text-muted">
    <UIcon name="i-lucide-arrow-up-right" class="text-warning" /> 3 more than last month
  </p>
</UCard>
```

- Label on top (what is counted), value large, context below (trend, target, or time period).
- Trend direction: arrow icon + words. Colour the arrow by whether the change is **good or bad**, not by direction (more overdue plans is bad even though it's "up").
- Rows of 2–4 tiles (`grid gap-6 sm:grid-cols-2 lg:grid-cols-4`). If a tile is clickable, the whole tile links to the filtered list behind the number.
- Show `—` with a short reason when a value can't be computed; never show `0` for "unknown".

### Charts

**Library:** [Apache ECharts](https://echarts.apache.org) through [`vue-echarts`](https://github.com/ecomfe/vue-echarts). Use **`<AppChart>`** (`app/components/AppChart.vue`): it is the card with the title, the summary sentence, the *View as table* switch, the loading skeleton and the empty message at a fixed height, and it loads ECharts on demand (`app/charts/echarts.ts`, SVG renderer so text keeps its size at any width). Pass it an ECharts `option` and the same data as `table`. `SccaBarChart` and `SccaLineChart` are examples. The theme is registered once in `app/charts/echarts.ts`:

```ts
import * as echarts from 'echarts/core'
echarts.registerTheme('bcm', CHART_THEME) // from app/utils/chart.ts
```

Then render with `<VChart theme="bcm" :option="option" autoresize />`. Import only the chart types you use (`echarts/charts`, `echarts/components`) to keep the bundle small.

Rules:

- **Choose the simplest chart:** bar for comparing categories, line for trends over time, stacked bar for parts of a whole across categories. Avoid pie charts beyond 3 slices; never use 3D.
- **Colours:** series palette in order; status colours (with legend labels) when the series *are* statuses. Brand red is not a series colour.
- **Always** a title (in the card header), axis labels with units, and a legend when there's more than one series. Format axis and tooltip values with `format.ts`.
- **Accessibility:** charts also need a text alternative: a summary sentence above or below ("12 of 40 plans are overdue"), and a "View as table" toggle for anything non-trivial. Set `aria` in the ECharts option to enable generated descriptions.
- **Gridlines** light (`#E2E8F0`), horizontal only. Start value axes at zero for bars.
- **Empty and loading** states as for tables: a `<SkeletonCard>` with the chart's height while loading, and keep the card size fixed so the page doesn't jump.

### Navigation and page structure

**App shell** (`app/layouts/default.vue` and `AppPage`):

```text
┌───────────────┬──────────────────────────────────────────────────────┐
│ [logo] BCM    │ [⇤] Page title     [actions] │ [🔔] [avatar] Name ▾  │  ← navbar (h1)
│ Tools         ├──────────────────────────────────────────────────────┤
│               │ Home / Module / Page                                 │  ← breadcrumbs
│ Home          │ One-line description                                 │
│ SCCA        ▾ │                                                      │
│   Assessments │   page content (<main>), max-w-7xl, centred          │
│   New …       │                                                      │
│ Administration│                                                      │
└───────────────┴──────────────────────────────────────────────────────┘
```

- **Sidebar** (`UDashboardSidebar` + `UNavigationMenu`): built from `GET /api/me/menu`, so each user sees only what their roles allow. Groups expand; the current page is highlighted in primary. Collapsible to icons (`⇤` in the navbar), resizable, and a slide-over on small screens. Background `bg-muted/60`, a border on the right.
- **Every page** is wrapped in `<AppPage title="..." icon="..." description="..." :crumbs="...">`. It renders the navbar (the page `h1` with its icon, and an `actions` slot), breadcrumbs and a one-line description, and sets the browser tab title to "Page · BCM Tools".
- **Top-right of the navbar**, on every page: the page actions, a divider, the **notification bell** (`NotificationsMenu`) and the **user menu** (`UserMenu`: avatar, with name and roles from `lg` up; opens Profile, Change password and Sign out). Below `sm` (phones) the page actions move to a row under the navbar (`UDashboardToolbar`) so the title, bell and avatar always fit.
- **Notifications** are a placeholder for now: the bell opens a panel with a "Coming soon" badge and an empty state. `composables/useNotifications.ts` holds the type, the unread count (shown as a dot on the bell) and where to plug in the future `GET /api/me/notifications`; the menu needs no change when it goes live.
- **Home** greets the user, then the **Overview**: `UTabs` (`variant="link"`, the module icon, a `warning` badge with what waits for the user) with one tab per module the user's roles open (SCCA, RA HO, RA Branch, BIA, Sites). A tab shows two `KpiCard`s for everyone, Waiting for me (`warning`) and In approval (`info`); for the module's BCM the **Overview Administrator** above them (a small heading with `i-lucide-shield-alert`) shows the admin tasks, Stuck sign-offs and Overdue renewals (`error`) and, in RA HO and RA Branch, Buildings waiting (`warning`). The cards are built once (`taskCards`) and are the same in Task Management. Each card opens that module's Task Management tab, filtered: Home summarises, Task Management has the details. No waiting banners on Home.
- **Top-level pages** without children (Home, Task Management) are single links in the sidebar; a group with children (SCCA, RA HO, RA Branch, Location, Administration) expands. Top-level order: Home, SCCA, RA HO, RA Branch, Location, Task Management, Administration.
- **Menu icons** come from the database, so they must be in `utils/menu-icons.ts` (bundled at build time); the Menus admin page only offers those.
- **Page actions** go in the `actions` slot (primary on the right).
- **Breadcrumbs** (`AppPage` `crumbs`) on module pages, starting from Home: `Home / SCCA` on the module list, `Home / SCCA / New assessment` (or the record name) one level down. Not on Home itself. The last crumb is the current page and is not a link.
- **Tabs** (`UTabs`) to switch between views of the same record. Don't use tabs for steps in a process (use a stepper, `UStepper`). When a page has more tabs than fit (RA configuration has nine), keep the full labels and let the strip scroll sideways (`:ui="{ list: 'overflow-x-auto overflow-y-hidden [scrollbar-width:thin]', indicator: 'bottom-0', trigger: 'shrink-0' }"`) rather than cut the labels short.
- **Public pages** (sign-in, forgot and reset password, a forced password change) opt out of the shell with `definePageMeta({ layout: false })` and use `AuthShell`: the brand panel on the left, one card on `bg-muted` on the right.
- **Data tables** sit edge to edge in a card (`:ui="{ body: 'p-0 sm:p-0' }"`): filters in a toolbar above the table (`border-b p-4`), "Showing x–y of z" and pagination in a footer (`border-t p-4`). Row actions go in a `⋮` menu in the last column.

---

## Accessibility checklist

Target: **WCAG 2.2 AA**. Check every new screen against this list.

- [ ] Text contrast ≥ 4.5:1 (≥ 3:1 for text ≥ 18px or 14px bold, and for icons and input borders). Use semantic colours; don't introduce new ones without checking.
- [ ] Nothing is communicated by colour alone: statuses have icons and labels, errors have icons and text, charts have labels.
- [ ] Everything works with the keyboard, in a logical order, with a visible focus ring (Nuxt UI's default; never remove `outline`).
- [ ] Icon-only buttons have `aria-label` (and a tooltip).
- [ ] Form fields have visible labels; errors are linked to their field and announced.
- [ ] One `h1` per page (from `AppPage`, screen-reader only), headings in order.
- [ ] Images have `alt` text (`alt=""` if decorative).
- [ ] Click targets are at least 24×24px (WCAG 2.5.8).
- [ ] Usable at 200% browser zoom and at 768px width.
- [ ] Respects reduced motion (handled globally).
- [ ] Charts have a text summary and a table view.

---

## Writing style

- **English, plain and direct.** Write for busy bank staff, not engineers. "Plan saved", not "The operation completed successfully".
- **Sentence case** everywhere: titles, buttons, labels, menu items.
- **Buttons are verbs** naming the outcome: "Create plan", "Export to Excel".
- **Short sentences ending in full stops.** Don't join sentences with a semicolon: "Copied the assessment details from its last RA (RA-2026-0006, 23 Oct 2026). Approvals start over. Check with its LIC before starting another one." — not "…(RA-2026-0006); approvals start over…". The same goes for toasts ("Building added. It waits for approval") and API messages.
- **Errors** say what happened and what to do: "Couldn't save the plan. Check your connection and try again."
- **Empty states** say what's missing and the next step.
- Use BCM terms consistently (pick one: "BCP" or "plan", "exercise" or "test") and keep a glossary in this file as features are added.
- Dates and numbers through `format.ts`. Write "WIB" after times.

### Glossary (SCCA)

| Term | Meaning |
|---|---|
| SCCA | System Criticality Categorisation Assessment |
| SCC | The resulting criticality category |
| CIA | Combined Confidentiality, Integrity and Availability score |
| Potential Loss | Impact dimension (financial, customer, reputation, regulatory) |
| MTD | Maximum tolerable downtime |
| RTO | Recovery time objective |
| RPO | Recovery point objective |

SCCA categories use `sccaCategory` in `app/utils/scca.ts`: Critical (`error`), Very Important (`warning`), Important (`info`), Necessary and Other (`neutral`).

### Glossary (RA)

| Term | Meaning |
|---|---|
| RA | Risk Assessment of a work location (office building) |
| RA Branch | The same assessment for a branch, from the Cabang workbook: one residual risk per hazard and three sign-offs |
| Disaster | What was called an incident or crisis: declared on the building map, with its affected area (Sites › Disaster › Monitoring, Manage, Approval; Declare Disaster). An incident works the same, in Sites › Incident. The LIC and LICOM keep their titles (Location Incident Coordinator / Commander). Code and routes keep `crisis` |
| Building approver | The sign-off step **Building approved by**: signs an RA only while its building is new and waiting for approval (RA configuration › Sign-off steps, *Signs: Building waiting for approval*), and always **first**, before the other steps (the step editor keeps such steps at the top). The Sign-off tab highlights it with the **building approver card** (`RaBuildingApproverCard`: `ring-warning`, "Must be signed by the … first", the step's signer and status); its text is RA configuration › Statements and notes › *Building approver card*. Their signature also approves the building; until it is approved, the building form's **Active** checkbox stays unticked and disabled |
| Sites | The menu group for the places RA and RA Branch assess and what happens to them (the routes keep `/locations`; breadcrumbs Home › Sites › Building map): the building map, and the Disaster and Incident groups, each with its guidebook. Called Location before. The register of head office buildings and branches is Administration › Master building |
| Assessment window | When a reason marked *Windows only* can be started (SCCA, RA HO, RA Branch; RA configuration › Assessment windows): from a first to a last day, then grace days to finish drafts. A **window exception** opens one building, branch or application for one reason until a date |
| Disaster or incident | Every hazard is one or the other (Sites configuration › Disaster or incident; by default Natural disasters are disasters). The Disaster and Incident menus each have Monitoring, Manage and Approval; words follow the type (Declare Incident, Update incident) |
| Division | A unit working in a building, picked from the division list in RA configuration; its MTD and critical rating follow it |
| LRP | Location Risk Profile, the RA scorecard workbook |
| LIC | Head-office label for the assessor; RA Branch displays **BOSM** |
| LICOM | Head-office label for the incident lead; RA Branch displays **NRSOH** |
| CBF | Critical business function |
| Gross risk | Probability × impact before the existing mitigation measures |
| Residual risk | Probability × impact after the existing mitigation measures |
| CIM | Control Issue Management, the follow-up for a high residual risk |
| DAT / ERT | Damage Assessment Team / Emergency Response Team |
| IMT / RTF | Disaster Management Team / Recovery Task Force of a critical business function |
| LCP | Location Continuity Plan: the building's occupants, continuity strategy, recovery team and call tree (RA only). In the recovery team and call tree a role or caller is written once in a bordered block with its people under it (indented, a left rule), as the workbook's merged cell; any field may hold a note instead of a person ("(Sesuai Shift)") |
| Upload Excel on a draft | As SCCA's record: on an RA, the status badge, the completion badge (drafts), the highest residual badge (*Highest residual* written beside it from 2xl) and *N/33 rated* (full words for screen readers and on hover) lead the top bar, then (a draft in Manage) **Upload Excel** (ghost, `i-lucide-file-spreadsheet`), View report and Save. The title row under it keeps only the building and period. Its dialog, *Replace this draft from Excel*, has the template, the file, the review (errors block it) and **Replace draft** (`i-lucide-replace`). They show once, in the top bar, not again beside the title |
| Import from Excel | A dialog on RA HO › New assessment (HO workbook) and RA Branch › New assessment (Cabang workbook), opened from **Import from Excel** in the page actions as SCCA's Upload Excel, never in Manage or Master building (`RaImportModal`, the type follows the module, no type picker). New assessment has no Cancel button. One workbook at a time, the reason first, as SCCA's upload. New building shows the building's details at once, Annual review and Structural change pick the registered building. Then the template, then the file, whose review shows **Values** as counts (*8 emergency contacts*), **To fix in the workbook** (errors with sheet and cell, as SCCA's: a required input missing or unreadable blocks Import) and **Check after import** (warnings). The footer says what is still missing. Nothing is saved before **Import**. Wording is short and plain, for every user |
| RA migration | Administration › RA migration is the same page as SCCA migration (choose, review, import, runs with undo). Several signed workbooks at once belong here, not in Import from Excel. A migrated RA's page carries a neutral alert, *Brought in from the signed workbook*, with **Signed workbook** to download it |
| Active, not in force | Say *active* for what applies now (BMKG's warnings, *Active (3)*, *No active weather warning.*) and *current RA* for a building's latest approved RA. Don't write *in force* |
| Team diagrams | The recovery team structure and location call tree charts (the HO workbook's LCP pictures by default), per kind and configuration version, set in a draft of RA configuration › Team diagrams. A location's Recovery team and Call tree tabs open them with **View structure chart** / **View call tree chart** (`RaDiagramButton`, neutral outline; `compact` is a small link for lists such as a disaster's affected places), and the downloads print them |
| BOSM / BM / NRSOH | Branch roles in RA Branch: BOSM is the assessor and prepares the RA, the branch manager (BM) approves it, and NRSOH is the incident lead and reviews it |
| Disaster | One of the 33 RA hazards happening now at a point, with an affected radius; open until closed, with a history |
| Map legend | Every map has one under it (`RaMapLegend`): the symbols that map can draw (the same `RaMapSymbol` as the pins) and what the pin colours mean. The Location map lists all of them; the disaster dialog and disaster page only theirs. Maps in a dialog or on the disaster pages zoom with the scroll wheel; the Location map has a **Scroll to zoom** switch |
| Disaster print view | `/disasters/{id}/report`: plain tables, no links or buttons on paper, a page per affected place |
| Guidebook | Disaster › Guidebook and Incident › Guidebook: BCM's standard steps per hazard of that type (right away, within the first hours, recovery), shown with every disaster or incident of that hazard |
| Alternate place | A building or branch outside a disaster's area, nearest first, where an affected place can move |
| Reason for assessment | Why an RA is made, picked first: Annual review (renews the last final RA), New building (the first RA), Structural change (like SCCA's System change: the renewal due date is picked, at most a year on) |
| RA period | The year of the assessment date, not entered separately. One RA per building per period, except a Structural change once that period's RA is final |
| Region / Area | A branch's place in the Network organisation (HR's DataRegion sheet, LDAP in production): the region is the Sub Directorate, the area the Group within it, each with a head (D-1 / D-2) |
| Task Management | The top-level page (`/tasks`) listing what waits for someone across SCCA, RA HO, RA Branch, BIA and Sites: sign-offs, renewals, buildings, disasters and incidents. One tab per module the user's roles open (SCCA, RA HO, RA Branch, BIA, Sites), `variant="link"` with the module icon and its count; the module's BCM sees every task, others their own. The cards are Home's: an **Admin Task** row for the BCM on top, then Waiting for me and In approval, then Buildings, Disasters or Incidents (no Sign-offs or Renewals cards). Each task is done on its own page; the row offers **Review** / **Renew** (primary, when it waits for the user) or **Open**. No Remind |
| Approval reminders | The approvers are emailed when a building or disaster starts waiting, then reminded: buildings like a sign-off step (working days, inside the sending window), disasters every few hours at any hour, each escalated to BCM once |
| RA activity | The Audit log tab with every `ra.*` event: a building's details, emergency contacts, occupants, recovery team and call tree, its approval; RAs, their ratings and sign-off; disasters; approvals and reminders; RA configuration and the guidebook. A building's **Activity** button (for `admin.audit.view`) opens it filtered to that building |
| Sign-off step | One approval of an RA, set per configuration version in RA configuration like SCCA's steps: a **Title** (the box heading, e.g. Prepared by Location Incident Coordinator (LIC)), a **Short name** (who signs, e.g. LIC), Required or optional (an optional step without a signer is skipped, "Not required"), who picks the signer (Chosen, Default, Fixed, the LIC or the LICOM) and its box on the Excel report |
| Rating guide | The Lampiran description under each rating 1–5 (historical, probability and the four impacts), in English since 29 Oct 2026 |

Maps (`RaMap.vue`, Leaflet) are a supplement, never the only way to see something: every pin also appears as text next to the map (a list, a table or the location card), and the map region has an accessible name. Pins use the semantic risk colours (`RA_PIN_CLASS`: High `text-error`, Medium `text-warning`, Low `text-info`, none `text-muted`) with a legend in words whose symbols are the map's own (`<RaMapSymbol>`, from `utils/ra-map-symbols.ts`, the same SVGs `RaMap` draws; never a generic icon standing in for a marker). Scroll-wheel zoom is off by default so the page scrolls normally (use the + / − buttons or the keyboard); a page whose map is the main content (the Building map) offers a **Scroll to zoom** switch above it, on by default (`RaMap` `scroll-zoom`). A place that isn't approved yet, was rejected or is inactive stays on the map with a badge on its marker — an orange hourglass while it waits (new, or to deactivate), a red cross when rejected, a grey pause sign when inactive (`raPinHtml`) — its status at the end of its name, and the same badge in the legend. A place **not in service** (inactive, new and waiting for approval, or rejected; `raInService`) is faded, and the legend says what the fading means; disasters don't affect it. The list next to the map shows the same status badge. A building's status reads the same everywhere and is one badge (`raBuildingState`): *Waiting for approval*, *Deactivation requested* or *Rejected* while that stands, otherwise *Active* or *Inactive*. The register's Inactive filter still lists every building not in service (inactive, new and waiting, or rejected). A BMKG earthquake is a third shape: a dot in two rings at the epicentre (`RA_QUAKE_SVG`), `warning` below magnitude 6,0 and `error` from it, with the selected one's alert radius dotted orange (`.ra-radius-quake`); its magnitude badge uses the same colours (`info` for a smaller one felt by people) and is written *M5,6* (`raFormatMagnitude`). External data on a page always names its source next to it: each says *Source:* and the provider, e.g. *Source: BMKG (Badan Meteorologi, Klimatologi, dan Geofisika)* under the earthquake list, the dialog and the disaster, and *Source: Earthquakes and weather warnings, BMKG (…)* under the map; a list fed by another system says when it was last read and warns (`warning` alert) when that is old. WAQI's air quality is credited to the *World Air Quality Index Project* and the stations' own sources, under the map and in its tab. A WAQI station is a fourth shape, a pill with its AQI inside in its band's colour (`WAQI_BANDS`, US EPA's colours as WAQI uses them, Good, Moderate, Unhealthy for sensitive groups, Unhealthy, Very unhealthy, Hazardous, grey with a dash without a reading), drawn below the buildings, its area a thin dashed ring of the same colour, thicker but still dashed when selected so it never reads as a disaster's solid area. Its band's name is always next to the number, never colour alone. A map legend is a two-column list, a short heading per row (Places, Status, Events, the colour meaning, Air quality, WAQI) and the map's own symbols beside it. A BMKG weather warning's badge names its severity and takes its colour from it (`raWeatherSeverityColor`, Extreme and Severe `error`, Moderate `warning`, Minor `info`, otherwise `neutral`), the same wherever it shows. Whether a building is inside is the building line under it, never the badge's colour. Clicking something drawn on the map that has a row in a report below (an earthquake, a weather warning's area) opens that report's tab and scrolls the row into view, highlighted. WAQI's air quality is credited to the *World Air Quality Index Project* and the stations' own sources, under the map and in its tab. A WAQI station is a fourth shape, a pill with its AQI inside in its band's colour (`WAQI_BANDS`, US EPA's colours as WAQI uses them, Good, Moderate, Unhealthy for sensitive groups, Unhealthy, Very unhealthy, Hazardous, grey with a dash without a reading), drawn below the buildings, its area a thin dashed ring of the same colour, thicker but still dashed when selected so it never reads as a disaster's solid area. Its band's name is always next to the number, never colour alone. A map legend is a two-column list, a short heading per row (Places, Status, Events, the colour meaning, Air quality, WAQI) and the map's own symbols beside it. Clicking something drawn on the map that has a row in a report below (an earthquake, a weather warning's area) opens that report's tab and scrolls the row into view, highlighted. A GDELT incident news place is a fifth shape, an amber square (`#b45309`, white text at 5:1) with its number of articles inside, below the buildings, its radius dashed amber only while it is selected; its tooltip and tab say *Incident news*. A NASA FIRMS fire hotspot is a small dot drawn on a canvas (there can be thousands), orange (`#f97316`), red (`#dc2626`) and bigger within the radius of a building; it has no keyboard stop of its own, so the hotspots near a building are listed in their tab. A GDACS alert is a tag with a flat corner and its event type's letters (EQ, TC, FL, VO, DR, WF) in GDACS's level colour (Green `#15803d`, Orange `#c2410c`, Red `#b91c1c`, all with white text at 4.5:1 or more); its level is also written next to it in the tab and the tooltip, never colour alone, and its radius is dashed in that colour only while selected. Names go into tooltips as text, never HTML. A second kind of place on the same map gets a different shape, not only a different colour: branches are rounded squares with a bank glyph, head office buildings pins, and a disaster point a siren in a circle. A distance ring around the selected place is dashed (`.ra-radius`, `primary` when it belongs to the selection), a disaster's affected area is a solid `error` ring (`.ra-radius-crisis`) — orange (`warning`) and dashed while the disaster waits for approval (`.ra-radius-pending`, its point orange too) — and a measured distance a dashed `primary` line (`.ra-measure`). Distances are written `850 m` / `7,1 km` (`raFormatDistance`) and say they are straight-line; road distance is a link to Google Maps.

Disaster statuses use `raCrisisStatus`: Open (`error`, `i-lucide-siren`) and Closed (`neutral`). Open disasters are an `error` `UAlert` above the location map with a link to their instructions. Declaring a disaster is the page's one solid action, in `error`. Playbook steps not yet reviewed by BCM carry `raPlaybookReview` *Starter steps* (`warning`) and a warning banner on the disaster; reviewed ones *Reviewed by BCM* (`success`).

RA statuses use SCCA's words and colours everywhere (`raStatus`, like `sccaStatus`): **Draft** (`neutral`), **Need revision** (`error`, `i-lucide-undo-2`: a signer returned it and its assessor hasn't accepted the return yet; the RA is read-only), **In revision** (`warning`, `i-lucide-pencil-line`: accepted and being changed), always through `raStatusKey`, **In approval** (`warning`), **Final** (`success`). A returned RA's page shows `RaRevisionBanner` on every tab: who returned it, when and why; for Need revision an error banner with **Accept revision** (primary) for the assessor, or *Waiting for … to accept the revision* for anyone else; for In revision a warning banner saying who accepted it. A status column is centred, header and badges (`RA_STATUS_COLUMN`), and holds the badge only: whose step an RA waits for is its own column (*Waiting for*), as are an RA's code and its level (*Risk Assessment ID*, *Residual Risk* in the Buildings register). RA (head office) is called **RA HO** beside **RA Branch** in menus, titles and breadcrumbs. `raCompletion` (Complete / Incomplete) only says whether a draft is ready to submit. A locked (in sign-off or approved) assessment shows its forms with disabled controls and no save buttons, plus one banner naming who is up next — not an error. Approve is the primary action of the sign-off step; Return for changes is a destructive outline button that always asks for a comment. On the Sign-off tab a step whose signer the user doesn't pick (the LIC or LICOM of the Details tab, or BCM's fixed signer) shows a disabled field with a lock icon and says where the signer comes from; an optional step shows an *Optional* badge in a draft and *Not required* once skipped. RA configuration › Sign-off steps reuses SCCA's step cards (number, move up and down, Required switch, Remove step, the default or fixed signer picked under the card).

RA risk levels use `raRiskLevel` in `app/utils/ra.ts`: High (`error`), Medium (`warning`), Low (`info`), Not applicable (`neutral`). Heat-map cells add a light tint of the same semantic colour (`bg-error/10`, `bg-warning/10`, `bg-info/5`), always with the level badge, so the level never depends on colour alone. Workbook content (hazard names, rating guidance, the sign-off statement) stays in Indonesian as data; the interface around it is English.

RA and RA Branch share their screens (`app/components/ra/Ra*Page.vue`, used by thin pages under `pages/ra/` and `pages/ra-branch/`). Anything that differs on screen — titles, "location" or "branch", the LIC/LICOM hints, the sign-off roles, the region field — comes from `RA_MODULES` in `app/utils/ra.ts` through `useRaModule()`; don't branch on the route in a component. The places both assess live in the **Sites** menu group (`/sites/map`, `/disasters/guidebook`, and the Disaster and Incident groups nested in it); the one register for buildings and branches, with a Type filter, is Administration › Master building, and a location page provides its own kind (`raKindKey`) so its children still say *building* or *branch*. Page actions sit in the top bar, as in SCCA: **New assessment** on Manage, **Building map** and **Input building data** on Master building, **New assessment** on a building page. The page's main action is the primary (red) button, right-most; the others are `neutral` outline. Reports download only once an RA is approved. Like SCCA, each module has **Monitoring** (read-only), **Manage** (drafts) and **Approval** (inbox, history, BCM board); build links with `raPath()` / `raRecordPath()`, never by hand. The Hazards tab is a table of every hazard; its pencil opens the hazard's page, where the group and type are dropdowns. Monitoring's Renewals, List and Approval tabs read like SCCA's: Renewals has a checkbox column for the rows the user may generate, **Generate annual review (n)** (primary) above the table and an **Act** menu per row; the List keeps its checkbox column for the Excel export and opens **RA(s)** in a dialog (Current `success` badge, Replaced `neutral`); the List shows **Directorate**, **Sub directorate** (a branch's region) and **Group / Area** (the location's Group, a branch's area) side by side, Group / Area where Department was, and the toolbar adds the Directorate, Sub Directorate, Group / Area and Division filters after the region. A branch has an optional free-text **Region Description** right below its name (its own words for the region; the Region and Area themselves come from the directory). The building form puts its **Organization** card (Directorate, Sub Directorate, Group, Organization level) on the right of the building card, stacked below when the form is narrow (`@container` / `@3xl:`). RA configuration has an **Access scope** tab, the same table and rule dialog as SCCA's. As SCCA's record, Manage puts the open tab's **Save** in the top bar (primary, right-most) next to **View report**, with an *Unsaved changes* badge; there is no Delete. A changed signer is saved before Submit. **View report** opens the printable report (Print primary; Download, once approved, `neutral` outline); printed, the hazards table starts on a new page with ten hazards to a page (a page break after every tenth row, the headings repeated), and the whole report is landscape (mark a page that only prints in landscape with `data-print-landscape`). On screen the report's hazards table has the Hazards tab's Hazard group column and filter. A wide table never squeezes its headings into each other: columns size to their content (short headings `whitespace-nowrap`, text columns with a minimum width) and the table scrolls sideways on screen, as the list tables do. In Manage, a draft's tabs carry SCCA's red count badge (`color: 'error'`, `variant: 'subtle'`) for what is still needed before Submit. A hazard ends with the action plan at full width; it has no CIM ref. no. Previous hazard and Next hazard sit at the bottom of the hazard and slide the reader back to the top of the next one (a smooth scroll; instant when the system asks for reduced motion). A step is named by its title (*Prepared by Location Incident Coordinator (LIC)*), as in SCCA; its short name (*LIC*) is the smaller line under it where both show. The LIC is always the assessor: a read-only field (no picker) in the location incident team, with no "Signs as …" help under either member. As SCCA's **Assessor**, the person who made the RA shows read-only under Assessment date (on New assessment it is the signed-in user), and Monitoring's List and Renewals tabs have an **Assessor** column, not the LIC. Nobody acts for the signer of an RA they made, a BCM admin included (as SCCA's): on the BCM board its row says "Your own RA: reminders only" and Change the signer and Approve on behalf are disabled; the Sign-off tab doesn't show the *Act for the signer* card. Both follow the API's `can_act` / `can_act_for_signer`.

**The Sites menu has its own permission** (`sites.access`): the Sites menu needs it, and with it every building and branch page opens read-only; editing still follows the RA side's edit permission. An RA reference the user can't open is plain text, never a link that ends on Forbidden. In Roles and permissions it is its own **Sites** group, between RA and Administration, with `sites.master`, `sites.disaster.declare`, `sites.disaster.update`, `sites.incident.declare`, `sites.incident.update`, `sites.approve`, `sites.config.view` and `sites.config.manage`. Every Sites permission code starts with `sites.`. Its live settings (Disaster or incident per hazard and Earthquakes) are their own page, Administration › **Sites configuration**, beside RA configuration, with the same tab bar and cards. **Sites configuration is closed**: it keeps only those two tabs, and gets no new tabs or settings. A new live setting is a live tab of RA configuration (like Past disasters and Emergency places, which moved there on 2 Dec 2026: no version or module picker when it is the same for RA and RA Branch), or belongs on the page it affects.

**Four-eyes approval of buildings and disasters** works like publishing a configuration version: a new building, making a building inactive and a declared disaster each wait for someone else with `sites.approve`. `RaApprovalBanner` shows where it stands at the top of the building or disaster page — a `warning` banner while it waits (who asked, when) with **Approve** (primary) and **Reject** (`error` outline, always asks for a reason), a `error` banner with the reason once rejected and, for a building, **Submit for approval** again. The requester never sees Approve, except the Administrator and BCM admin (`ra.manage`), who may decide on their own requests. Building status uses `raBuildingStatus` (Waiting for approval, Rejected, Deactivation requested, Active, Inactive). Buildings and disasters have no Delete button anywhere: a building no longer used is made inactive, a disaster declared by mistake is rejected and a real one closed (the API's delete is a soft delete); a pending disaster is `warning` / *Pending approval* in `raCrisisStatus`, on the map too. Declaring a disaster is the page's primary action, not a destructive one: `color="primary"`, never `error`. Everything waiting is also on **Task Management** (KPI cards per kind of task that filter the list, like Monitoring's, a search, a task filter and a module filter; disasters use `error` tone, buildings and renewals `warning`, sign-offs `info`), and the RA activity tab of the Audit log shows the same changes as Action (icon + label, the tone of the outcome) with a one-line detail such as "Changed address, postal code" or "4 → 5 rows".

### Glossary (BCP)

| Term | Meaning |
|---|---|
| BCP | Business Continuity Plan of a Group, from Template BCP Unit Kerja ver.23. Written after the Group's final BIA when it has a business critical function. Say "BCP", not "plan" or "BC Plan", in the interface |
| BIA | Business Impact Analysis: where a BCP takes its functions, MTD, locations and staff from |
| Level of disruption (LoD) | Black, Red, Amber, Yellow or Green: how bad a disruption is, and which plans it activates |
| IMT / RTF | Incident Management Team and Recovery Task Force of the Group; their lead is *Ketua* |
| CMT / CCT | Crisis Management Team and Crisis Coordination Team (bank-wide) |
| Workaround | How a critical function keeps running in one of the conditions (main site closed, system down, staff shortage, pandemic, cyber attack) |
| Alternate site | The work location used when the main one can't be |
| Condition | A workaround condition of the BCP (Kondisi 1–4 and any the BCP configuration adds); one tab each on a BCP |
| Scenario / Procedure | A scenario of a condition and its standard procedures (procedure, form, PIC), kept in Master data › BCP scenario and procedure and copied into each BCP |
| Waiting to start | A Group whose latest final BIA has a business critical function and no BCP yet (BCP › Manage) |
| Sign-off (BCP) | The approval steps of a BCP; the coordinator picks the signers of Ketua RTF/IMT and chosen steps before Submit, fixed steps come from the BCP configuration |
| Workflow History | The last tab of a BCP: what happened to it (created, saved, attachment, submitted, invalid), newest first |
| No longer required | A BCP whose Group's latest final BIA has no business critical function; it stays for reference |

BCP configuration (Administration › BCP configuration) follows SCCA configuration's layout: the version picker and Start draft, Discard, Withdraw request, Request publish and Publish V*n* in the top bar (one primary at a time), the three version alerts above the tabs, and one card per tab with *Unsaved changes* and the tab's Save at its bottom right. Template text stays in Indonesian as data; the interface around it is English.

---

## Changing the system

1. **Tokens** (colours, font, motion) change in `app/assets/css/main.css`. Keep `CHART_PALETTE` in `app/utils/chart.ts` in sync with `--color-chart-*`.
2. **Component defaults** change in `app/app.config.ts` (see each component's "Theme" section in the Nuxt UI docs for slot names).
3. **New colours:** check contrast against white (≥ 4.5:1 for text and fills with white text) before adding.
4. **New shared components** go in `app/components/` and get a section here.
5. Update this document in the same pull request as the change.

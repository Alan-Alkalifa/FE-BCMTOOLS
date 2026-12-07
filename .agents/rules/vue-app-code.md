---
trigger: glob
globs: app/**
---

# Application code (`app/`)

Read `docs/design-system.md` before UI work, and `docs/tabs.md` before touching tabs.

## A page

```vue
<script setup lang="ts">
definePageMeta({ permission: 'scca.access' })   // several: permission: ['a', 'b']

const { can } = useAuth()
const { data, status, error, refresh } = await useFetch<SccaPage>('/api/scca/assessments')
</script>

<template>
  <AppPage title="Manage SCCA" icon="i-lucide-clipboard-list">
    <!-- ListFilterBar, UTable with SortHeader, TablePagination, StatusBadge ... -->
  </AppPage>
</template>
```

- Routes are lower-case and nested by feature; `[id]` for a record (`pages/scca/monitoring/[id]/report.vue`).
- Public pages (sign-in, forgot and reset password) only: `definePageMeta({ public: true, layout: false })`.
- Reuse the app shell before making layout: `AppPage`, `AppTabBar`, `ListFilterBar`,
  `TablePagination`, `SortHeader`, `ConfirmDialog` (through `useConfirm`), `KpiCard`, `AppChart`,
  `StatusBadge`, `UserPicker`, `DatePicker`.
- Pages stay thin: data and mutations come from the feature's composable.

## Composables and API calls

- One `use<Feature>.ts` per feature area. It owns the feature's response interfaces, fetchers,
  mutations and `useState` keys. Read the neighbouring composable and follow it.
- `$fetch` or `useFetch` with **relative** URLs (`/api/...`). The session cookie goes along
  because everything is one origin; `plugins/api.client.ts` adds `X-CSRF-Token` to every write and
  sends a 401 back to sign-in. Don't add either by hand.
- Passwords and other secrets the user types go through `sealedFetch` (`utils/seal.ts`), as
  sign-in, change password, reset password and the SMTP settings do.
- A 422 carries field errors in `details`; show them next to the fields (see the SCCA forms and
  their 422 helpers in `useScca.ts`). 403 and 409 messages from the backend are written for
  people: show them as they are.
- New fields from the backend are optional in the types (`field?: T`) until that backend
  release is in PROD.

## UI

- Nuxt UI components (`UButton`, `UTable`, `UForm`, `UModal`, ...) themed by `app/app.config.ts`
  and the tokens in `main.css`. No hard-coded colours; no new global CSS without a reason.
- Light mode only. UI text in English, short and plain (the writing style in
  `docs/design-system.md`).
- Formats only through `app/utils/format.ts`: `formatDate` (`16 Oct 2026`), `formatDateTime`,
  `formatNumber` and `formatCurrency` (Indonesian `1.234.567,89`, `Rp 1.234.567`),
  `formatPercent`; times in WIB. Never format inline.
- Statuses through `StatusBadge` and the scales in `utils/status.ts`: never colour alone.
- Icons as literal strings (`'i-lucide-house'`): the client bundle only includes names the build
  can find. No remote icon sets.
- Charts through `AppChart` with the `bcm` theme (`app/charts/echarts.ts`, `utils/chart.ts`),
  with a summary and "View as table".

## No explanatory banners

No explanatory banners: don't put text that only explains (how a feature works, what a setting
means, why nothing is shown) in an alert or boxed note. Show a state the user needs as one short
plain line next to what it's about, and leave explanations out unless the request asks for them.
Alerts are only for errors and for warnings that need action. This also applies when copying a
feature from another module: copy its behaviour and information, not its explanatory banners. If a
note seems useful, suggest it in the report instead of adding it.

## Accessibility (WCAG 2.2 AA)

Keyboard reachable, visible focus, every control labelled, enough contrast, nothing conveyed by
colour alone, errors announced next to the field. Use `getByRole`/`getByLabel` in the tests to
prove it.

## Safety in the client

- No `v-html` or `innerHTML` with API or user text. If HTML is truly needed, sanitize it and say
  why in a comment.
- Redirects only to in-app paths (see `nextPath` in `pages/login.vue`).
- Tokens never stay in the URL (see `pages/reset-password.vue`), and never reach PostHog: the
  plugin's `before_send` uses `utils/redact.ts`. Keep both when changing those files.
- `localStorage` and `sessionStorage` hold nothing sensitive; drafts are cleared on sign-out
  (`useAuth().logout`).

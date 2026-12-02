---
trigger: always_on
---

# FE-BCMTOOLS frontend standards

The BCM Tools web app for CIMB Niaga: Nuxt 4, Vue 3, TypeScript, Nuxt UI 4, Tailwind CSS 4,
client-side only (`ssr: false`, built with `nuxt generate`). It talks to BE-BCMTOOLS through one
origin: `/api/*` is forwarded by `middleware.ts` on Vercel and by `nginx/` in the Docker image.
Modules: `scca`, `ra` and `ra-branch`, `bianca` (BIA), `bcp`, `sites` (locations, disasters,
incidents, crises), `tasks`, `admin`.

## Where things go

| Path | Holds |
| --- | --- |
| `app/pages/<feature>/` | One file per route. `definePageMeta({ permission: '<module>.<action>' })`; content inside `<AppPage>`. |
| `app/composables/use<Feature>.ts` | A feature's API types, fetchers and mutations, and its `useState` state. One per feature area. |
| `app/components/<feature>/` | Components named `<Feature><Thing>.vue`, so the auto-import name is the file name. Shared ones at the root. |
| `app/utils/` | Pure, auto-imported helpers: `format.ts` (dates, numbers, Rp, WIB), `status.ts`, `<feature>.ts`. No API calls. |
| `app/middleware/auth.global.ts`, `app/plugins/api.client.ts` | Route guard (sign-in, forced password change, page permission) and CSRF and 401 handling. |
| `app/assets/css/main.css`, `app/app.config.ts` | Design tokens and the Nuxt UI theme. |
| `e2e/ui/`, `e2e/fixtures/` | Playwright tests with the API mocked, and their shared fixtures. |
| `e2e/smoke/` | Playwright tests against a real backend (after every deploy). |
| `.github/`, `scripts/`, `Dockerfile`, `nginx/`, `vercel.json`, `middleware.ts` | CI/CD and runtime (see the ci-cd-docker rule). Code-owned. |
| `docs/` | `design-system.md` (UI), `tabs.md`, `ci-cd.md`. README for architecture, auth and testing. |

## Non-negotiables

1. **Every gate passes before a push**: `lint`, `typecheck`, `build`, `e2e`, `security`,
   `secrets` (`.github/workflows/ci.yml`). Run `/verify`. Never disable a lint rule, skip or
   weaken a test, or add `// @ts-ignore` to get green: fix the cause.
2. **The backend may be a release ahead or behind.** Treat a new response field as optional until
   the backend that sends it is in PROD; ship the backend change first; never rely on a field
   being removed (README > Compatibility with the backend).
3. **The API checks access; the UI only follows it.** Every page that needs a permission sets
   `definePageMeta({ permission })`, and actions are hidden with `can('<code>')`, but never
   treat a hidden button as protection. Menus come from `GET /api/me/menu`, not from the code.
4. **One origin.** The browser calls relative `/api/...` URLs only. Never call the backend URL
   directly, and never put a server-side value (`BACKEND_URL`, `BACKEND_EDGE_KEY`) in client code
   or `runtimeConfig.public`.
5. **No secrets anywhere in the repo.** Never read, print or paste `.env` or `.env.*`; refer to
   variables by name. A new variable goes into `.env.example.*`, `docs/ci-cd.md` and the pull
   request, and a person adds it to the Vercel project (Preview and Production).
6. **Stay on the stack.** No new library without the user's agreement (`/add-dependency`). Use
   Nuxt UI before writing a component; ECharts through `AppChart`; Leaflet for maps; Zod for
   validation; Lucide icons from `@iconify-json/lucide`; npm only.
7. **Small changes, one concern per commit**, on `DEV/<name>`, through a pull request into
   `DEV-BCMTOOLS`. Merge `DEV-BCMTOOLS` into your branch often (`/sync-dev`).
8. **Ask first, act second, for anything hard to undo.** Commit, push, open pull requests or run
   workflows only when asked. Never push to `DEV-BCMTOOLS` or `PROD-BCMTOOLS`, never start a PROD
   deploy or rollback, never skip hooks (`--no-verify`).
9. **Sites configuration is closed.** Administration > Sites configuration keeps only Disaster or
   incident and Earthquakes (`app/pages/admin/sites-config.vue`; e2e/ui/sites-config.spec.ts fails
   on a third tab). Don't add tabs or settings to it. New live settings go to RA configuration as
   a live tab (`app/pages/admin/ra-config.vue`, `LIVE`), or to the page they belong to.

## Commands (PowerShell, from the repo root)

```powershell
npm ci                      # install exactly what package-lock.json says
npm run dev:local           # dev server on :3000 (npm run dev listens on 0.0.0.0)
npm run lint                # ESLint (npm run lint:fix for the automatic fixes)
npm run typecheck           # nuxt typecheck (vue-tsc)
npm run build               # writes public/version.json, then nuxt generate
npm run test:e2e            # Playwright UI tests; needs the frontend on :3000
npm run test:smoke          # Playwright smoke tests; needs frontend and backend
```

Node is the version in `.nvmrc`. Read versions from `package.json` and `.nvmrc`; don't repeat them
in comments or docs, where they go stale.

## Verify before you assert

- Never state an API, option or version from memory. Check `node_modules/<pkg>` (its `.d.ts`),
  working code in this repo, or the current docs, and say what you checked.
- If a graph answer (`graphify-out/`) and a file disagree, the file is right; run
  `graphify update .`.
- Report what really happened: show a failing check's output, and say when a step was skipped.

## Writing style

- ESLint enforces the style (`@nuxt/eslint` stylistic: no semicolons, single quotes, trailing
  commas on multiline, `1tbs`). Run `npm run lint:fix` instead of formatting by hand.
- English everywhere: identifiers, comments, UI text. Comments say *why* (the business rule,
  the workbook, the backend behaviour), not *what*. A short doc comment at the top of each
  composable and util says what it is for.
- Strict types: no `any`. Type API responses with interfaces next to the composable that
  fetches them.
- Names in BCM terms (`approvalInbox`, `residualLevel`), matching the neighbouring files.

## Skills in this repo (`.agents/skills/`, also in `.claude/skills/` for Claude Code)

| Skill | Use it |
| --- | --- |
| `graphify` | Before changing code: `graphify query "<question>"`, `graphify explain "<symbol>"`, `graphify path "<A>" "<B>"` to find what a change touches. The graph is in `graphify-out/` (not in Git). Build it once with `/graphify .` (code only, no token cost). |
| `modern-web-guidance` | Before writing HTML, CSS or client-side behaviour: search the current best practice, then apply it **through Nuxt UI, Tailwind and `docs/design-system.md`**. The design system wins a disagreement. |
| `security-review` | Before a pull request that touches auth, sessions, permissions, route guards, `middleware.ts`, `nginx/`, `vercel.json`, `v-html`, redirects, uploads, imports, exports, env variables, PostHog or new dependencies. Report only confirmed findings. |
| `ci-cd-and-automation` | Any change to `.github/`, `scripts/`, `Dockerfile`, `nginx/`, `vercel.json`, `playwright.config.ts`. |

**On every task:** graphify before changing code (`graphify update .`, then query/explain/path);
modern-web-guidance before any HTML, CSS or client-side change, applied through Nuxt UI, Tailwind and
`docs/design-system.md`; security-review on the diff before every commit, fixing confirmed findings.
These are a standing step of every task, not only of a pull request.

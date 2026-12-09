# Project rules: BCM Tools frontend

Rules for AI agents working in this repository. They apply to every task. The step-by-step process is in `.claude/rules/workflow.md`.

## 1. Graphify: keep the knowledge graph current

- The graph lives in `graphify-out/` and is **not committed** (it is in `.gitignore`). Each developer builds it once with `/graphify .`. It is code-only AST extraction: no API key and no token cost.
- `.claude/settings.json` has a `Stop` hook that runs `graphify update .` after each Claude turn, in the background. It does nothing when the graph or the `graphify` CLI is missing, so nobody is blocked.
- After a large refactor that deletes or renames many files, the update may refuse to shrink the graph. Run `graphify update . --force`, or rebuild with `/graphify .`.
- If a graph answer disagrees with the file, trust the file and run `graphify update .`.
- Never commit `graphify-out/`.

## 2. Verify before you assert

- Never state an API, option, version or repo fact from memory. Check the installed source (`node_modules/<pkg>`, its `.d.ts`), existing working code in this repo, and current docs through Context7.
- Versions come from `package.json` and `.nvmrc`. Read them; do not restate them in code comments or docs where they will go stale.
- Cite what you checked when a recommendation depends on it.

## 3. Stay on the stack

| Concern | Use | Do not add |
|---|---|---|
| Framework | Nuxt 4, Vue 3, TypeScript, client-side only (`ssr: false`, `nuxt generate`) | SSR-only features, server routes that need a Nuxt server in production |
| UI | Nuxt UI 4 components, themed in `app/app.config.ts` and `app/assets/css/main.css` | Another component library, hand-written versions of Nuxt UI components |
| Styling | Tailwind CSS 4 utilities and the design-system tokens | Hard-coded colours, CSS-in-JS, new global CSS without a reason |
| State | `useState` composables in `app/composables/` | Pinia, unless the user agrees state has outgrown composables |
| Validation | Zod | Another schema library |
| Charts | ECharts via `vue-echarts`, base theme in `app/utils/chart.ts` | Another chart library |
| Maps | Leaflet | Another map library |
| Icons | Lucide via `@iconify-json/lucide` (bundled, no runtime Iconify API) | Remote icon sets |
| Tests | Playwright (`e2e/ui`, `e2e/smoke`) | Another test runner without agreement |
| Package manager | npm (`package-lock.json`) | pnpm, yarn, bun |

A new dependency needs the user's agreement first. Prefer what is already installed.

## 4. Code conventions

- Style is enforced by ESLint (`@nuxt/eslint`, stylistic: no semicolons, single quotes, trailing commas on multiline, `1tbs` braces). Run `npm run lint:fix` rather than formatting by hand.
- Code is in English: identifiers, comments, UI text.
- Keep a composable per feature area (`useBcp`, `useBia...`, `useRa`, `useScca`); keep pure helpers in `app/utils/`. Match the patterns of neighbouring files.
- Comments explain *why*, not *what*. Keep the short doc comment at the top of a composable or util describing its purpose.
- Strict typing: no `any`; type API responses with interfaces next to the composable that fetches them.

## 5. UI and accessibility

- `docs/design-system.md` is the source of truth for colour, typography, spacing, components and formats. Read it before UI work.
- Light mode only. UI language is English.
- Formats: dates in English (`16 Oct 2026`), numbers and money Indonesian (`1.234.567,89`, `Rp 1.234.567`), times in WIB. Use the helpers in `app/utils/format.ts`; never format inline.
- Target WCAG 2.2 AA: keyboard reachable, visible focus, labelled controls, sufficient contrast, no information by colour alone (use `StatusBadge` for statuses).
- Reuse the app shell (`AppPage`, `AppTabBar`, `ListFilterBar`, `TablePagination`, `SortHeader`, `ConfirmDialog`) before creating new layout components.

## 6. Security and secrets

- Never read, print or paste the contents of `.env`, `.env.*` or any secret. Refer to variables by name only. `.env.example.production` is the only env file that may be read.
- Never render API or user text with `v-html` / `innerHTML` unless it is sanitized; prefer text interpolation.
- The browser talks to one origin; `/api/*` is forwarded by `middleware.ts` (Vercel) and `nginx/` (Docker). Do not call the backend URL directly from the client, and never expose `BACKEND_EDGE_KEY` or other server-side values to client code or `runtimeConfig.public`.
- Changes to auth, routing guards, `middleware.ts`, `nginx/`, uploads or new dependencies go through the security review in `workflow.md` (Phase 4).

## 7. CI/CD and deployment safety

- Branch flow: `DEV/<name>` → `DEV-BCMTOOLS` → `PROD-BCMTOOLS`. Work on your own `DEV/<name>` branch.
- Commit, push, open pull requests, or trigger workflows only when the user asks. Never push to `DEV-BCMTOOLS` or `PROD-BCMTOOLS` directly, and never trigger a production deploy or rollback.
- A change must pass the CI jobs `lint`, `typecheck`, `build`, `e2e`, `security`, `secrets` before merge.
- Paths with a code owner need that owner's review: `.github/`, `scripts/`, `vercel.json`, `middleware.ts`, `Dockerfile`, `nginx/`. Say so whenever a change touches them.
- New or changed environment variables must be listed in the pull request and added to the Vercel project (Preview and Production) by a human.
- Never skip hooks (`--no-verify`) or weaken a CI check to make a change pass. Fix the cause.

## 8. Communication

- Report outcomes faithfully: if a check fails, show the output; if a step was skipped, say so.
- Give one clear recommendation when there is a choice, with the trade-off in a sentence.
- Ask before anything hard to reverse: deleting files, rewriting history, changing CI or deployment config.

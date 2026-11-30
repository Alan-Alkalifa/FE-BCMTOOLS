# Development workflow

How to take a task in this repository from request to merge-ready pull request. Follow the phases in order. Skip a phase only where the "Skip when" line says so, and say in your reply that you skipped it.

Project rules (stack, safety, conventions) are in `.claude/rules/rules.md`. When a step here and a rule there seem to conflict, the rule wins.

## Phase 1: Understand the code (graphify)

Before you change code, find out what it touches.

1. If `graphify-out/graph.json` exists, use it first for structural questions:
   - `graphify query "<question>"` to find where a behaviour lives or how a flow works.
   - `graphify explain "<symbol>"` for one composable, component or util and its neighbours.
   - `graphify path "<A>" "<B>"` to see how two parts connect.
2. If it does not exist, tell the user once that `/graphify .` builds it (code only, no token cost). Then carry on with Grep/Glob. Do not block on it.
3. Read the actual files the graph points to before editing them. The graph says where to look; the file is the truth.
4. Read the guide that owns the area:
   - UI, colours, formats, components: `docs/design-system.md`
   - Tabs: `docs/tabs.md`
   - CI/CD, branches, deploys: `docs/ci-cd.md`
   - Architecture, auth, pages, testing: `README.md`

**Skip when:** the change is a typo, a copy edit, or a single-line fix whose impact is obvious.

## Phase 2: Check modern web guidance (modern-web-guidance)

Before writing HTML, CSS or client-side JS behaviour, check the current best practice. Use the `modern-web-guidance` skill; it is mandatory for UI work.

- Search with a 2–5 word, framework-free query for one capability (for example `"confirmation modal dialog"`, `"responsive data table"`, `"form validation errors"`). Split compound features into separate searches.
- Retrieve the matching guides and apply them **through the project's stack**: Nuxt UI 4 components and Tailwind CSS 4, themed per `docs/design-system.md`. Guidance never justifies adding a library or hand-writing a component that Nuxt UI already provides.
- Where the guidance and `docs/design-system.md` disagree (for example colour mode, density, formats), the design system wins. Note the disagreement in your reply.
- End the reply that delivers the change with the skill's `### Modern Web Guidance` section.

**Skip when:** the change has no UI or client-side behaviour (types, API shapes in composables, CI config, docs, tests only).

## Phase 3: Implement

1. Make the smallest change that solves the task. Reuse existing composables (`app/composables/`), utils (`app/utils/`) and components (`app/components/`) before adding new ones.
2. Follow the conventions in `rules.md` (stack, style, formatting, accessibility).
3. Add or update Playwright tests in `e2e/ui/` for behaviour users can see. API calls are mocked in the browser there; reuse `e2e/fixtures/`.
4. Verify locally, and report the real output:

   ```sh
   npm run lint
   npm run typecheck
   npm run test:e2e   # when UI behaviour changed
   ```

   Do not claim a check passed unless you ran it and saw it pass. If a check fails and you cannot fix it, say so with the output.

## Phase 4: Security review (sentry-security-review)

Run the `sentry-security-review` skill on the diff when the change touches any of:

- authentication, sessions, roles or menu permissions (`useAuth`, `app/middleware/`, route guards)
- `middleware.ts`, `nginx/`, `Dockerfile`, `vercel.json`, or anything that forwards `/api/*`
- rendering of user- or API-provided text as HTML (`v-html`, `innerHTML`), URLs built from data, redirects
- file upload or import (for example SCCA import), export, or download
- environment variables, tokens, PostHog or other third-party scripts
- new dependencies

Report only HIGH-confidence findings, as the skill instructs. Fix them before moving on, or list them for the user if fixing is out of scope.

**Skip when:** none of the areas above is touched. Say "Security review: skipped, no sensitive area touched" in your reply.

## Phase 5: CI/CD and delivery (ci-cd-and-automation)

Every change reaches DEV and PROD only through GitHub Actions. Before you hand over:

1. Make sure the change passes what CI runs on every pull request: `lint`, `typecheck`, `build`, `e2e`, `security`, `secrets` (`.github/workflows/ci.yml`).
2. If the change needs a new environment variable, a backend release first, or a different rollback, fill in the matching line of `.github/pull_request_template.md`.
3. Use the `ci-cd-and-automation` skill **only** when the task changes the pipeline itself: `.github/workflows/`, `scripts/ci/`, `Dockerfile`, `nginx/`, `vercel.json`, `playwright.config.ts`. Those paths have a code owner; say in your reply that the pull request needs that owner's review.
4. Commit, push or open a pull request only when the user asks. Branch flow: `DEV/<name>` → `DEV-BCMTOOLS` → `PROD-BCMTOOLS`.

## Hand-over checklist

End the reply for a finished task with:

- What changed, with file links.
- Checks run and their results (lint, typecheck, e2e).
- Security review: findings, or why it was skipped.
- `### Modern Web Guidance` section, when Phase 2 ran.
- Anything the user must do by hand (env vars on Vercel, backend change, code-owner review).

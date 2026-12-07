# FE-BCMTOOLS: instructions for Claude Code

The rules, workflows and skills for every coding agent live in `.agents/` (see
`.agents/README.md`). Antigravity reads them there; this file brings the same rules into Claude
Code. Change a rule in `.agents/rules/`, never here.

## Rules

Always:
@.agents/rules/frontend-standards.md

When the change touches `app/**`:
@.agents/rules/vue-app-code.md

When it touches `e2e/**` or `playwright.config.ts`:
@.agents/rules/e2e-tests.md

When it touches `.github/`, `scripts/`, `Dockerfile`, `.dockerignore`, `nginx/`, `vercel.json`, `middleware.ts` or `compose.yaml`:
@.agents/rules/ci-cd-docker.md

When it touches `package.json`, `package-lock.json`, `.nvmrc` or `.github/dependabot.yml`:
@.agents/rules/dependencies.md

Sites configuration (Administration > Sites configuration) is closed: it keeps only Disaster or
incident and Earthquakes. Don't add tabs or settings to it. New live settings go to RA
configuration as a live tab, or to the page they belong to.

No explanatory banners: don't put text that only explains (how a feature works, what a setting
means, why nothing is shown) in an alert or boxed note. Show a state the user needs as one short
plain line next to what it's about, and leave explanations out unless the request asks for them.
Alerts are only for errors and for warnings that need action. This also applies when copying a
feature from another module: copy its behaviour and information, not its explanatory banners. If a
note seems useful, suggest it in the report instead of adding it.

## Workflows (slash commands)

`/verify`, `/sync-dev`, `/add-page`, `/pre-pr-review`, `/release-prod`, `/add-dependency`,
`/fix-dependabot-pr`, `/update-ci-pins`. Each runs the matching file in `.agents/workflows/`.
When a request matches one (for example "make this Dependabot PR green"), follow that workflow
even if the command wasn't typed.

## Skills

`graphify`, `modern-web-guidance`, `security-review` and `ci-cd-and-automation` are in
`.claude/skills/` (copies of `.agents/skills/`, kept by the `skills` CLI). When to use each is in
the standards above.

On every task: graphify before changing code (`graphify update .`, then query/explain/path);
modern-web-guidance before any HTML, CSS or client-side change, applied through Nuxt UI, Tailwind
and docs/design-system.md; security-review on the diff before every commit, fixing confirmed
findings.

---
description: Review a branch before opening a pull request (scope, standards, security, tests, CI)
---

# /pre-pr-review

1. `git fetch origin` then `git diff origin/DEV-BCMTOOLS...HEAD --stat`: one concern; split
   unrelated changes into their own branches.
2. Read the whole diff against the rules in `.agents/rules/` (frontend standards, app code, e2e
   tests, CI/CD, dependencies). List each departure with file and line, and fix them.
3. **Security.** If the diff touches auth, sessions, permissions, route guards, `middleware.ts`,
   `nginx/`, `vercel.json`, `v-html`/`innerHTML`, URLs or redirects built from data, uploads,
   imports, exports, downloads, environment variables, PostHog or dependencies: run the
   `security-review` skill on the diff. Report only confirmed findings and fix them.
4. **Pipeline.** If it touches `.github/`, `scripts/`, `Dockerfile`, `nginx/`, `vercel.json` or
   `playwright.config.ts`: check it against the `ci-cd-and-automation` skill and the ci-cd-docker
   rule, and note that the code owner must review.
5. **Tests.** Every behaviour change and bug fix has a UI test; no test was skipped, deleted or
   loosened; fixtures match what the backend returns.
6. **Backend.** Does it need a backend release first? New fields are optional in the types.
7. **UI.** If it changed UI or client behaviour: the `modern-web-guidance` searches were done and
   the design system followed; run `npx -y modern-web-guidance@latest legacy-scan app --json`
   on the changed files when in doubt.
8. Run `/verify`.
9. Write the pull request with `.github/pull_request_template.md`: what changes for users,
   backend first or not, environment variables (and that they are on Vercel), tests, rollback.
   Open it only when asked.

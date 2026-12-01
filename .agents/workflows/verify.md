---
description: Run every CI quality gate locally before a push or pull request (lock, lint, typecheck, build, e2e, audit)
---

# /verify

Run from the repo root (PowerShell). Stop at the first failure, fix the cause (never the rule or
the test), then run that step again.

1. Dependencies match the lock: `npm ci`. If it fails, `package.json` and `package-lock.json`
   disagree: run `npm install` and commit the lock with the change that caused it.
2. Lint: `npm run lint` (`npm run lint:fix` for the automatic fixes; the rest by hand).
3. Types: `npm run typecheck`. Fix the type; `// @ts-expect-error` only with a reason on the same
   line, when the library's types are wrong.
4. Build: `npm run build` (the same `nuxt generate` CI and Vercel run).
5. UI tests, when anything under `app/`, `e2e/` or `playwright.config.ts` changed. Start the
   frontend on :3000 in a second terminal, either `npm run dev:local` (quick) or the production
   image, as CI does:
   ```powershell
   docker build --target prod -t bcm-frontend .
   docker run -d --rm -p 3000:8080 -e BACKEND_URL=http://127.0.0.1:9 bcm-frontend
   ```
   then `npm run test:e2e`. For a quick loop run one file first
   (`npx playwright test e2e/ui/scca.spec.ts`), but finish with the whole project.
   First time only: `npx playwright install chromium`.
6. Audit: `npm audit --omit=dev --audit-level=high`. New advisories from your change: fix them
   (`/add-dependency`); old ones: note them, don't fix them in an unrelated pull request.
7. If `.github/`, `scripts/` or the `Dockerfile` changed, and the tools are installed (Git Bash
   or WSL): `actionlint`, `shellcheck scripts/ci/*.sh`, `hadolint Dockerfile`. Otherwise say they
   were not run; CI and the code owner's review check them.
8. `git status`: nothing generated is staged (`graphify-out/`, `test-results/`,
   `playwright-report/`, `.output/`, `.nuxt/`, `public/version.json`, `.env*`), and no secret is
   in the diff (`git diff --cached`).

Report each step's result in one line. All green means CI's `lint`, `typecheck`, `build`, `e2e`
and `security` should pass; `secrets` (gitleaks) runs only in CI.

---
trigger: glob
globs: .github/**, scripts/**, Dockerfile, .dockerignore, nginx/**, vercel.json, middleware.ts, compose.yaml, playwright.config.ts
---

# CI/CD, Docker, nginx and Vercel

Use the `ci-cd-and-automation` skill for any change here, and the `security-review` skill
before the pull request. Guide: `docs/ci-cd.md` (the full one for both repos is in BE-BCMTOOLS).
These paths have a code owner (`.github/CODEOWNERS`): say in the pull request that it needs that
review.

## Pipelines (`.github/workflows/`)

| Workflow | Runs |
| --- | --- |
| `ci.yml` | Every pull request into `DEV-BCMTOOLS` or `PROD-BCMTOOLS`, and first in both deploys |
| `deploy-dev.yml` → `vercel-deploy.yml` | Merge into `DEV-BCMTOOLS`: Vercel Preview, the DEV domain points at it, smoke tests, status `deploy-dev` |
| `deploy-prod.yml` | Merge into `PROD-BCMTOOLS`: `scripts/ci/prod-gate.sh`, CI, Vercel production, smoke tests, tag `vYYYY.MM.DD` |
| `rollback.yml` | Vercel Instant Rollback of PROD (approvers only) |
| `codeql.yml` | Code scanning, when enabled |

- The required checks are matched **by job name**: `lint`, `typecheck`, `build`, `e2e`,
  `security`, `secrets`. Renaming or removing one silently drops it from the branch rules.
- `permissions: contents: read` at the top; more per job, only what it needs. Every job has
  `timeout-minutes`.
- **Never put `${{ inputs.* }}`, `${{ github.event.* }}` or any user-controlled value inside a
  `run:` script.** Pass it through `env:`, quote it (`"$TARGET"`), validate its shape. Free text
  echoed into a workflow command (`::warning::`) is flattened to one line first.
- **Secrets only in the steps that need them.** `VERCEL_TOKEN` can deploy to PROD: it is set on
  the Vercel steps alone, never on `npm ci` (dependency install scripts) or Playwright. Called
  workflows get the secrets they declare, not `secrets: inherit`.
- Actions: GitHub's own (`actions/*`, `github/codeql-action`) by major tag, updated by
  Dependabot. A third-party action is pinned to a full commit SHA with the version in a comment.
- Downloaded tools are checked: version and SHA-256 together (gitleaks in `ci.yml`). The Vercel
  CLI is pinned in `vercel-deploy.yml` and `rollback.yml` (variable `VERCEL_CLI_VERSION`
  overrides), never `latest`.
- Artifacts are public (public repository): no trace, HAR, `.env` or `.vercel/` in an upload.
- Shell scripts start with `set -euo pipefail` and pass shellcheck; workflows pass actionlint.

## Vercel (`vercel.json`, `middleware.ts`)

- Vercel's own Git deployments stay off for `DEV-BCMTOOLS` and `PROD-BCMTOOLS`: those reach
  Vercel only through the workflows, after CI.
- `middleware.ts` forwards `/api/*` to `BACKEND_URL` and sets `x-bcm-edge-key` from
  `BACKEND_EDGE_KEY` itself (never from the browser). Keep the matcher to `/api/:path*`.
- Security headers live in **both** `vercel.json` and `nginx/default.conf.template`; change them
  together. The enforced CSP has only what cannot break the app; the full policy is report-only
  (reports go to `POST /api/csp-report`) until the reports are clean.

## Image and nginx (`Dockerfile`, `nginx/`)

- Targets `dev`, `build`, `prod`; `prod` is nginx-unprivileged on port 8080 serving
  `.output/public`, with `BACKEND_URL` filled into the template at start.
- The Node base image is the same major version as `.nvmrc` (CI builds with `.nvmrc`).
- `.dockerignore` keeps `node_modules`, `.git`, `e2e`, `graphify-out`, `.claude` and other local
  files out of the build context.
- `/_nuxt/` is cached for a year; everything else `expires -1` (the SPA must pick up a release at
  once).

## Releases

PROD is reached only through `deploy-prod.yml`: someone on `PROD_APPROVERS`, weekdays
09:00–16:00 WIB (a hotfix outside it needs a reason), and the same files already green on DEV.
Backend first when both change. Never deploy to PROD by hand.

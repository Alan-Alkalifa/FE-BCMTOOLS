---
description: Update a pinned GitHub Action, CI tool, Vercel CLI or base image safely
---

# /update-ci-pins

Dependabot proposes actions, npm packages and the Docker base images every Monday (7-day
cooldown); review those pull requests like code. By hand:

**A GitHub Action**
1. Read its release notes between the current and the new version (breaking changes, Node
   runtime, inputs that changed).
2. GitHub's own actions (`actions/*`, `github/codeql-action`): change the major tag everywhere it
   is used (`git grep -n "uses: actions/cache@"`). A third-party action: pin the full commit SHA
   with the version in a comment (`uses: owner/repo@<40-character sha> # v1.2.3`; find it with
   `git ls-remote --tags https://github.com/<owner>/<repo>`, the `^{}` line for annotated tags).

**gitleaks (`ci.yml`, job `secrets`)**
1. New version and its SHA-256 from the release's `gitleaks_<version>_checksums.txt`
   (the `linux_x64.tar.gz` line).
2. Change `GITLEAKS_VERSION` and `GITLEAKS_SHA256` together; never remove the check.

**The Vercel CLI**
1. Read the CLI's changelog for `pull`, `build`, `deploy`, `rollback` changes.
2. Change the default in `vercel-deploy.yml` **and** `rollback.yml` together (or set the
   repository variable `VERCEL_CLI_VERSION` to try one first). Never `latest`: it runs with
   `VERCEL_TOKEN`.

**Base images (`Dockerfile`)**
1. `node:<major>-alpine` has the same major as `.nvmrc`; change both in the same pull request.
2. `nginxinc/nginx-unprivileged:<version>-alpine`: read the nginx changes; keep port 8080 and the
   template path.

**Playwright browsers** follow `@playwright/test` (an npm update); the CI cache key uses its
version, so nothing else changes.

Then push to a branch and let CI run: every job, `e2e` builds and runs the production image.
Use the `ci-cd-and-automation` skill, and note that the code owner must review.

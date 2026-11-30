---
trigger: glob
globs: package.json, package-lock.json, .nvmrc, .github/dependabot.yml
---

# Dependencies

- npm only. `package.json` holds the ranges; `package-lock.json` is **generated**: never edit it
  by hand. Change packages with `npm install` / `npm uninstall` and commit both files together
  (`/add-dependency`).
- CI installs with `npm ci`, so a lock that doesn't match `package.json` fails every job.
- Prefer what is installed and what the platform does. A new runtime package needs the user's
  agreement and a reason in the pull request: what it does that we can't, an active maintainer,
  a licence that allows commercial use, and its size in the client bundle.
- `npm audit --omit=dev --audit-level=high` should stay clean (the `security` job; blocking once
  the repository variable `NPM_AUDIT_BLOCKING` is `true`). Fix an advisory by updating the
  package, not by ignoring it.
- Dependabot opens one grouped pull request a week per ecosystem (npm, actions, Docker), with a
  7-day cooldown. A major version in that group can break the toolchain: fix it with
  `/fix-dependabot-pr`, and when a tool is not ready for a major, add an `ignore` with the reason
  in `.github/dependabot.yml` (TypeScript 7 is ignored until `vue-tsc` and `typescript-eslint`
  support it).
- Node: `.nvmrc` is the version CI uses; keep the Dockerfile's `node:<major>-alpine` on the same
  major, and change both in one pull request.

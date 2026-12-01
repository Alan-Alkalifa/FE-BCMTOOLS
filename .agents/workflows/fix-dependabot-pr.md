---
description: Make a failing Dependabot pull request green (find the breaking package, pin or fix, keep it out next time)
---

# /fix-dependabot-pr

Dependabot groups every npm update into one weekly pull request (and one for actions, one for
Docker). One major version in the group can break a check for everything else.

1. **Read the failure.** The failing job's log (`gh run view <run-id> --log-failed`, or the log
   pasted by the user). Note which check fails (`lint`, `typecheck`, `build`, `e2e`) and the first
   real error, not the stack's last line.
2. **Find the package.** Check out the branch (`git fetch origin` then
   `git checkout dependabot/...`) and `git diff origin/DEV-BCMTOOLS -- package.json`. Major
   jumps are the usual cause. Read their release notes, and check peers:
   `npm view <tool>@<version> peerDependencies` for the tools that load it (example: TypeScript 7
   has no JavaScript API, so `vue-tsc` crashed with `ERR_PACKAGE_PATH_NOT_EXPORTED` and
   `typescript-eslint`, which supports `<6.1`, with `Cannot read properties of undefined`).
3. **Fix**, in this order of preference:
   - our code needs a small change for the new version: make it;
   - the ecosystem isn't ready: keep the highest version that works
     (`npm install -D <name>@~<version>`) and add an `ignore` for the broken major to the npm
     entry in `.github/dependabot.yml`, with a comment saying why and when to lift it.
   Never `--force`, `--legacy-peer-deps`, or disabling the check.
4. **Major runtime updates** in the same pull request (charts, Nuxt UI, Vue): `/verify` with the
   UI tests, and look at the affected pages yourself (`npm run dev:local`).
5. **Commit on the Dependabot branch** with the reason in the message. Push only when asked. Once
   a person pushes to it, Dependabot stops rebasing that branch, so merge it soon after it is
   green (or close it and comment `@dependabot recreate` after the `ignore` is on `DEV-BCMTOOLS`).
6. Report: the breaking package, the error, what was pinned or changed, the checks and their
   output.

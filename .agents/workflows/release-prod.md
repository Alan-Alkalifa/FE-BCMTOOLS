---
description: Release DEV-BCMTOOLS to PROD-BCMTOOLS through the gated Vercel pipeline
---

# /release-prod

An agent prepares and checks; a person on `PROD_APPROVERS` merges and watches. Never merge into
`PROD-BCMTOOLS`, run *Deploy PROD* or *Roll back frontend* yourself.

1. **DEV is green.** The latest *Deploy DEV* run on `DEV-BCMTOOLS` passed (commit status
   `deploy-dev`) and the changes were tried on the DEV site. `prod-gate.sh` refuses files that
   were not green on DEV.
2. **Backend first.** List the API changes the release needs
   (`git log --oneline <last vYYYY.MM.DD>..origin/DEV-BCMTOOLS`, then the composables touched).
   Each must already be in BE-BCMTOOLS PROD. If not, the backend releases first.
3. **Variables.** New or changed environment variables since the last tag are on the Vercel
   project's **Production** environment before the merge (a person adds them).
4. **Pull request** `DEV-BCMTOOLS` → `PROD-BCMTOOLS` with the template filled in: the list of
   changes for users, backend dependency, variables, rollback plan.
5. **Merge** (merge commit) by an approver, weekdays 09:00–16:00 WIB. Outside that window only a
   hotfix: *Deploy PROD* by hand with the reason.
6. **Watch *Deploy PROD*:** gate → CI → Vercel production build and deploy → `/version.json`
   shows the commit → smoke tests → tag `vYYYY.MM.DD` and GitHub Release.
7. **After:** the PROD site loads, sign-in works, the changed pages work. On a problem an approver
   runs *Roll back frontend* (Vercel Instant Rollback, seconds, no build) and tells the team. The
   next release must then be promoted by hand (`vercel promote <url>`): the production domains
   stay on the rolled-back deployment until then (`docs/ci-cd.md`).

Use the `ci-cd-and-automation` skill if anything in the pipeline itself must change.

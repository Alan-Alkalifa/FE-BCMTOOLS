# Modern web guidance pass on the frontend — plan

Date: 1 Dec 2026. Repo: `BCMTOOLS/frontend` (Nuxt 4, Vue 3, Nuxt UI 4, Tailwind 4, `ssr: false`).
Skill: `.agents/skills/modern-web-guidance` (pinned `2026_11_16-268fb9ea`; the CLI reports a newer
`2026_11_26` SKILL.md is available: update with `npx -y modern-web-guidance@latest update`).
Companion files: `tasks.md`, `result.md`.

## Rules for this pass

- The skill's own rules: search, retrieve, apply, disclose; Baseline *widely available* features need
  no fallback; everything else follows the guide's fallback advice.
- The repo's rules win where they differ (`.agents/rules/frontend-standards.md`): apply guidance
  **through Nuxt UI, Tailwind and `docs/design-system.md`**, no new dependency, no `v-html`, no
  hand-written CSS where Nuxt UI already does the job, light mode only, English UI text.
- No behaviour change that the API or e2e tests rely on (labels, roles and texts used by
  `e2e/ui/auth.spec.ts` stay as they are).

## Scope

Two parts, because the request is "on FE" and follows the auth review:

1. **Whole app, deterministic scan.** `legacy-scan app --json` (the skill's modernisation flow, which
   covers about 20 % of the guide catalogue with deterministic rules). Each finding is checked against
   its `keepWhen` / `dropWhen` rubric; kept findings are fixed, dropped ones are listed with the reason.
2. **Auth surface, guided audit** (the pages reviewed for security): `login`, `forgot-password`,
   `reset-password`, `account/password` + `ChangePasswordForm`, `PasswordRules`, `AuthShell`,
   `admin/AdminPasswordDialog`. Guides: `autofill-sign-in-form`, `autofill-sign-up-form` (new-password
   fields), `forms`, `accessible-error-announcement`, `validate-input-after-interaction`,
   `required-field-feedback`, plus the relevant parts of `accessibility` and `security`.

Out of scope: redesigns, passkeys (a new sign-in method needs a backend and a decision; listed as a
recommendation only), other modules' UI beyond the scan.

## Steps

1. Baseline: `eslint`, `nuxt typecheck` green before any change.
2. Scan, verify, fix (part 1).
3. Search and retrieve the guides above; compare each auth page line by line; fix what the guides
   require and Nuxt UI allows (part 2).
4. Re-run `legacy-scan` on the changed files, `eslint`, `nuxt typecheck`; check rendered markup of the
   auth pages where the change is about attributes (autocomplete, aria, names).
5. Write `result.md` with a "Modern Web Guidance" disclosure per applied guide.

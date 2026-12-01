# Modern web guidance pass on the frontend — result

Date: 1 Dec 2026. Plan: `plan.md`. Steps: `tasks.md`. Skill `modern-web-guidance`
(`2026_11_16-268fb9ea`), applied through Nuxt UI and `docs/design-system.md`.

**Summary.**
- The deterministic scan of the whole app found 24 legacy patterns. 20 are modernised (copying
  array methods); 4 are false positives and stay as they are.
- The guided audit of the sign-in, forgot, reset and change-password forms brought them in line
  with the guides and the design system's own Forms rules:
  - autofill and keyboard attributes;
  - required fields;
  - errors under the field, with `aria-invalid` and focus;
  - no submit buttons disabled without a reason;
  - live-region alerts;
  - a correct heading order.
- No new dependency, no visual redesign. All checks pass (below).

## Part 1: legacy-scan (whole `app/`, 429 files)

| Rule | Found | Kept and fixed | Dropped |
|---|---|---|---|
| `js/copying-array-methods` | 20 | 20 | 0 |
| `js/structured-clone` | 4 | 0 | 4 |

Fixed (`toSorted` / `toReversed` instead of copying, then sorting or reversing):
- **Components:** `admin/ra-config/Guides.vue`, `admin/ra-config/Steps.vue`,
  `bianca/BiancaActivityDialog.vue`, `ra/RaAirQualityCard.vue`, `ra/RaCrisisContacts.vue`,
  `ra/RaCrisisMonitoringPage.vue`, `ra/RaMonitoringPage.vue` (×2), `ra/RaSignoffForm.vue`,
  `scca/SccaApprovalPanel.vue`, `scca/SccaBarChart.vue`.
- **Pages:** `admin/roles.vue`, `bcp/monitoring/index.vue` (×2), `bianca/monitoring/index.vue`
  (×2), `scca/monitoring/index.vue` (×3).
- **Utils:** `scca-dr.ts`.

Dropped: the `copy()` / `clone()` helpers in `useBcpConfigAdmin`, `useBcpSection`,
`useRaConfigAdmin` and `useSccaConfigAdmin`. They clone Vue reactive state (a `Proxy`, on which
`structuredClone` throws `DataCloneError`), and their drafts are compared with `JSON.stringify`, so
the JSON round trip is intended. After the fixes the scan reports only these 4.

The scan covers about 20 % of the guide catalogue. The rest needs targeted searches like part 2.

## Part 2: the auth forms

| Check (guide) | Before | After |
|---|---|---|
| `autocomplete` username / current-password / new-password | Already right | Unchanged |
| Stable `name`/`id`, label linked (Nuxt UI `UFormField`) | Already right | Covered by a new e2e test |
| `required` on sign-in, forgot, reset and change-password fields | Missing | Added (on the input; every field is required, so no asterisks, as the design system says) |
| `spellcheck="false"` on ID fields | Missing | Added on the ID, and on the password fields that can show plain text (sign-in toggle, admin temporary password), so a browser's enhanced spell check never sends them away |
| `enterkeyhint` | Missing | `next` / `done` / `send` |
| Errors under the field, `aria-invalid`, focus on the first invalid field | Page-level alert for empty sign-in fields; reset and change forms only checked the match | Every form checks on submit, names the problem under the field and focuses the first one; errors clear as the field changes |
| Submit buttons not disabled to block validation | Reset, change-password and admin dialog disabled their submit until valid | Always enabled; the reason is shown instead |
| Rules list linked with `aria-describedby` | The list sat after the repeat field, not linked | In the New password field's help slot, so Nuxt UI links it |
| Dynamic errors announced | `UAlert` without a live role | `role="alert"` for errors, `role="status"` for notices |
| Toggle button for showing the password | Name switched between "Show" and "Hide" as well as `aria-pressed` | One name, state in `aria-pressed` |
| Heading order | The side panel's `h2` came before the card's `h1` | The brand line is a paragraph |

The new `utils/password.ts` has `passwordProblem()`, with the backend's policy and messages. The
three password forms share it.

### Recommendations (not changed; they need a product decision)
- **Repeat-password fields.** The sign-up guide advises against asking twice: browsers suggest
  strong passwords, and a reset is always possible. The reset and change forms still ask twice.
  Replacing the repeat field with a Show-password toggle would follow the guide.
- **Passkeys** (`passkey-authentication`, `passkey-registration`): phishing-resistant sign-in.
  This needs WebAuthn on the backend and a policy decision for the bank. Worth planning alongside
  the LDAP integration.
- **Update the skill:** `npx -y modern-web-guidance@latest update` (a newer SKILL.md, 2026_11_26,
  is available).

## Verification
Run on a Linux copy of the frontend (the shell on the PC was not responding):
- `eslint app e2e middleware.ts nuxt.config.ts`: exit 0. `nuxt typecheck`: exit 0.
- `nuxt generate`: built.
- **Playwright UI project, Chrome 153**, against the generated build served like nginx's
  `try_files`: **386 passed, 2 failed with 4 workers**. The 2 failures were
  `profile.spec.ts:132` (skeleton timing) and `scca-import.spec.ts:98`. Neither touches a changed
  file, and both passed when run again on their own (timing under load).
- `e2e/ui/auth.spec.ts`: 15/15, including the updated reset test and the new autofill and error test.
- Re-scan: only the 4 dropped findings remain.

### Modern Web Guidance
- **`js`**: I replaced the copy-then-sort and copy-then-reverse patterns, checking each receiver is a
  real array. I kept the four JSON clones because they copy Vue proxies ("`structuredClone()` throws
  … on … any `Proxy` instance").
- **`autofill-sign-in-form`**: I added `required`, `spellcheck="false"` and `enterkeyhint` to the ID
  and password inputs through `UInput` attributes ("MANDATORY: Add the `required` attribute to both
  email and password fields").
- **`forms`**: I removed the disabled-until-valid submit buttons, and I check on submit, mark the
  field and move focus to it ("DON'T disable submit buttons to block validation"). The password
  toggle keeps a fixed name with `aria-pressed`.
- **`validate-input-after-interaction`**: I put the password rules in `UFormField`'s help slot, so
  the input's `aria-describedby` reaches them ("Use `aria-describedby` to link the rules list to
  the input"). I kept the design system's placement under the field rather than above it.
- **`accessibility`**: I gave the auth alerts live-region roles and fixed the `h2`-before-`h1` order
  ("Use `<h1>`–`<h6>` elements sequentially").
- **`accessible-error-announcement` / `required-field-feedback`**: I checked them but applied no
  `:user-invalid` CSS. Nuxt UI keeps `aria-invalid` in step with the visible error, and errors
  appear only after a submit, which meets the same goal inside the design system.

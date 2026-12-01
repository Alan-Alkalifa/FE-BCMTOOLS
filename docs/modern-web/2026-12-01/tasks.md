# Modern web guidance pass on the frontend — tasks

Date: 1 Dec 2026. Plan: `plan.md`. Result: `result.md`. ✅ done · ⏳ left for the owner.

## Part 1: whole app, `legacy-scan`
- ✅ `npx -y modern-web-guidance@latest legacy-scan app --json`: 429 files, 52 deterministic rules
  over 38 guides, **24 findings** (20 `js/copying-array-methods`, 4 `js/structured-clone`).
- ✅ Retrieved guide `js` and checked each finding against its `keepWhen` / `dropWhen` rubric.
- ✅ Kept and fixed 20 (`[...arr].sort(fn)` → `arr.toSorted(fn)`, `[...arr].reverse()` →
  `arr.toReversed()`): every receiver is a real array (props, refs, computed), no `Set`/`NodeList`/
  `TypedArray`, no sparse holes. `toSorted`/`toReversed` are Baseline widely available, and the
  project's TypeScript lib is `ESNext`.
- ✅ Dropped 4 (`JSON.parse(JSON.stringify(x))` in `useBcpConfigAdmin`, `useBcpSection`,
  `useRaConfigAdmin`, `useSccaConfigAdmin`): they clone Vue reactive state (a `Proxy`, which
  `structuredClone` refuses) and the drafts are compared through `JSON.stringify`, so the JSON
  normalisation is relied on.
- ✅ Re-scan: 4 findings left, the 4 dropped ones.

## Part 2: auth surface, guided audit
- ✅ Searched (`sign in form`, `set new password form`, `form error message announcement`,
  `show password toggle`, `reset password link`) and retrieved `autofill-sign-in-form`,
  `autofill-sign-up-form`, `forms`, `accessible-error-announcement`, `required-field-feedback`,
  `validate-input-after-interaction`, `accessibility`.
- ✅ Checked Nuxt UI 4 in `node_modules` before relying on it: `UFormField` gives the input a stable
  `id`/`name`, links the label, and sets `aria-invalid` and `aria-describedby` (error, help); `UInput`
  passes `required`, `spellcheck`, `enterkeyhint` through; `UButton` defaults to `type="button"`;
  `UAlert` passes `role` to its root.
- ✅ Compared each page with the guides and `docs/design-system.md` (Forms > Validation says the same:
  validate on submit, error under the field, `aria-invalid`, focus the first invalid field).

| File | Change |
|---|---|
| `pages/login.vue` | `required`, `spellcheck="false"`, `enterkeyhint` on both fields; empty fields named under the field with focus (was a page-level alert); focus back on the password after a failed attempt; error alert `role="alert"`, notices `role="status"`; Show-password toggle keeps one name and reports `aria-pressed` |
| `pages/forgot-password.vue` | `required`, `spellcheck="false"`, `enterkeyhint="send"`; empty ID named under the field with focus; `role="alert"` / `role="status"` |
| `pages/reset-password.vue` | Submit no longer disabled: policy and match checked on submit, named under the fields, focus on the first; password rules moved into the field's help (linked by `aria-describedby`); a password error from the server shown on the field; `required`, `enterkeyhint`; `role="alert"` |
| `components/ChangePasswordForm.vue` | Same as the reset page, for the current, new and repeated password |
| `components/admin/AdminPasswordDialog.vue` | Submit no longer disabled; temporary password checked on submit, error under the field with focus; `spellcheck="false"`, `required`; `role="alert"` |
| `components/AuthShell.vue` | The brand "BCM Tools" in the side panel is a paragraph, not an `h2` before the page's `h1` |
| `utils/password.ts` (new) | `passwordProblem()`: the backend's policy and messages, shared by the three password forms |
| `e2e/ui/auth.spec.ts` | Reset test: clicks the enabled button and expects the error, `aria-invalid` and focus (was `toBeDisabled`); toggle test checks `aria-pressed`; new test for autofill attributes and the empty-field error |

## Verification
- ✅ `eslint app e2e middleware.ts nuxt.config.ts`: exit 0.
- ✅ `nuxt typecheck`: exit 0.
- ✅ `nuxt generate`: built.
- ✅ Playwright UI project in Chrome against the generated build (served like nginx's `try_files`):
  see `result.md`.

## Left for the owner
- ⏳ `/verify` on the PC before committing; nothing was committed or pushed.
- ⏳ Update the skill: `npx -y modern-web-guidance@latest update` (2026_11_16 → 2026_11_26).
- ⏳ Decide the recommendations in `result.md` (repeat-password field, passkeys).

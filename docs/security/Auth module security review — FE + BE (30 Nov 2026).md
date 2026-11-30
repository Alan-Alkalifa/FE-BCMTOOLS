# Auth module security review — FE + BE (30 Nov 2026)

Plan: `claude/BCM_Auth_Security_Review_Plan_2026-11-30.md`. Review: manual reading of the code. **Fixes for all 11 findings applied the same day: see "Fixes applied (30 Nov 2026)". A second review of the fixed code is at the end: see "Round 2".**
- Backend: `NEW\BCMTOOLS\backend`. The checked-out branch was **`dependabot/pip/DEV-BCMTOOLS/python-9bc018f391`**, not DEV/ALAN. The auth files are identical on both branches (checked on a copy of `.git`).
- Frontend: `NEW\BCMTOOLS\frontend`, branch DEV/ALAN.
- Not repeated here: VULN-001 (secrets in git history) and the upload-size DoS. Both are in `BCM_Backend_Security_Review_2026-11-30.md`.

## Findings (most severe first)

### AUTH-01 High: reset and invite tokens are sent to PostHog (FE)
- `posthog.init` runs with defaults (`app/plugins/posthog.client.ts`). The pageview and autocapture events carry `$current_url`, which is the full `/reset-password?token=…`.
- An invite link stays valid for 72 h (a reset link for 30 min). Anyone with access to the PostHog project can open an unused invite and set the new user's password, which is an account takeover.

### AUTH-02 Medium: a password change or reset doesn't end the user's other sessions (BE)
- A session ends only on deactivation. A stolen session survives the victim's password change, password reset or new email.

### AUTH-03 Medium: user enumeration (BE)
- An unknown ID skips Argon2, so it answers faster than a real one.
- `/auth/forgot` sends over SMTP inside the request, so it's slow only for real accounts.
- "locked" is returned only for real accounts.

### AUTH-04 Medium (only if delegated): `admin.users.manage` can become Administrator (BE)
- Someone with this permission can:
  - grant any role, Administrator included;
  - set a temporary password on an Administrator;
  - change an Administrator's email, by edit or by HR import, then use "forgot password".

### AUTH-05 Medium (needs verification): rate limits may count the proxy's IP (BE + deploy)
- `ProxyFix(x_for=1)`. On the Vercel → ngrok path the last `X-Forwarded-For` entry is probably Vercel's IP, so every user shares the per-IP limits and the audit IP.

### AUTH-06 Low: no absolute session limit
- The 1 h idle timer is refreshed on every request, and the Sites map polls, so an open tab never expires.

### AUTH-07 Low: forgot-password flooding and targeted lockout
- `/auth/forgot` is limited per IP only.

### AUTH-08 Low: no attempt limit on the current-password check
- With a stolen session, the password can be guessed at Argon2 speed.

### AUTH-09 Low: reset links stored in plain text in `email_outbox.html_body`

### AUTH-10 Low: no CSP; no HSTS on the nginx image

### AUTH-11 Low: BIANCA drafts stay in localStorage after sign-out

## Checked and clean
- **Session:** server-side Redis session; regenerated at login (no fixation); cookie HttpOnly, SameSite=Lax and Secure; logout deletes the session; deactivation and role changes apply on the next request.
- **CSRF:** the header is compared with `compare_digest` on every write. The public endpoints take JSON only, so with SameSite=Lax and no CORS they can't be posted cross-site.
- **Passwords:**
  - Argon2id hashes, 12 to 256 characters, and the last 5 can't be reused.
  - Temporary passwords come from `secrets`.
  - The `must_change_password` gate is enforced on the server.
- **Reset tokens:** 32 random bytes, stored as SHA-256, single use, expiring. The link is built from `PUBLIC_BASE_URL`.
- **Sealing:**
  - RSA-OAEP-256 with AES-256-GCM.
  - The key is encrypted at rest and rotated every 12 h.
  - The nonce is single use and bound to the purpose, and only the expected fields are accepted.
- **Authorization:** every `/me*` and admin route is guarded; nobody can deactivate themselves; at least one Administrator is always kept.
- **Photo:** limited to PNG, JPEG or WebP and 2 MB, served with `nosniff`.
- **FE:**
  - No secrets in storage; the CSRF token is held in memory.
  - `?redirect=` stays inside the app.
  - `middleware.ts` always sets the edge key itself.
  - X-Frame-Options, nosniff and Referrer-Policy are set.

## Fixes applied (30 Nov 2026)
Uncommitted in the working trees. Backend: 11 files changed plus 1 new test file. Frontend: 6 files changed plus 1 new file.

| ID | Fix | Files |
|---|---|---|
| AUTH-01 | <ul><li>New `utils/redact.ts`: a `before_send` hook that redacts `token=` in every string of every event (properties, `$set`, nested values).</li><li>Session recording: inputs masked, network request URLs redacted.</li><li>`reset-password.vue` keeps the token in memory and removes it from the address bar on open (`navigateTo(..., { replace: true })`).</li><li>The e2e spec checks that the URL is clean.</li></ul> | FE `app/utils/redact.ts`, `plugins/posthog.client.ts`, `pages/reset-password.vue`, `e2e/ui/auth.spec.ts` |
| AUTH-02 | <ul><li>The session holds `auth` = HMAC(SECRET_KEY, id + username + password_hash). `_load_user` signs out on a mismatch.</li><li>A new password (own change, reset link, admin) or a new email ends every other session.</li><li>Changing your own password calls `start_session`, which gives a new session ID and a new CSRF token; the new token is returned in the response.</li><li>An admin changing their own account calls `keep_signed_in`, which updates the stamp but keeps the CSRF token.</li><li>`set_password` voids all unused reset and invitation links.</li></ul> | BE `app/auth.py`, `api/auth/users.py`, `api/admin/users.py`, `services/auth/users.py`, `tests/conftest.py` |
| AUTH-03 | <ul><li>Unknown or inactive IDs, and locked accounts, run Argon2 against a dummy hash.</li><li>Unknown IDs answer "locked" after 5 failures, like real accounts (a Redis counter `ghost-fail:<id>` with a 15-min window).</li><li>`/auth/forgot` looks up the ID and sends the email in `response.call_on_close`, after the answer has gone out.</li></ul> | BE `services/auth/users.py`, `api/auth/users.py` |
| AUTH-04 | <ul><li>Without `admin.roles.manage`, an actor can only give or remove roles whose permissions they all hold.</li><li>They can't change the email, status or password of a user who holds permissions they lack.</li><li>HR import skips such email changes and gives a remark on the row.</li></ul> | BE `services/auth/users.py` (`can_manage`, `_check_grant`), `services/auth/hr_import.py` |
| AUTH-05 | New env `TRUSTED_PROXY_HOPS` (default 1, so nothing changes until it's set). **Set it to 2 on the Vercel → ngrok PROD after the `audit_events.ip` check.** | BE `app/config.py`, `app/__init__.py`, README |
| AUTH-06 | `login_at` is stored in the session, and the session ends after `SESSION_MAX_HOURS` (default 12) however active it is. | BE `app/auth.py`, `app/config.py` |
| AUTH-07 | Forgot-password: at most 3 per ID per hour, on top of the 5/min per-IP limit. | BE `api/auth/users.py` |
| AUTH-08 | Change password: at most 5 attempts per user per 15 min (then 429). | BE `api/auth/users.py` |
| AUTH-09 | After a successful send, `token=` in `html_body` becomes `token=[redacted]`. | BE `services/admin/mail.py` |
| AUTH-10 | <ul><li>Enforced CSP: `frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'`.</li><li>The full policy as `Content-Security-Policy-Report-Only`; enforce it once the browser console shows no violations.</li><li>nginx also gets HSTS and Permissions-Policy.</li></ul> | FE `vercel.json`, `nginx/default.conf.template` |
| AUTH-11 | `logout()` removes that user's `bianca:unsaved:<id>:*` drafts. Drafts survive an expired session, so they can still be recovered. | FE `composables/useAuth.ts` |

### Verified (in the session's Linux VM)
- Backend:
  - **1,007 tests passed, 0 failed**, including the 13 new tests in `tests/auth/test_auth_hardening.py`.
  - ruff check and format are clean.
  - `scripts/ci/typecheck.py`: no new mypy errors (696 = baseline).
- Frontend, on a Linux copy with its own `npm install`: `eslint .` exit 0, `nuxt typecheck` exit 0. The redaction function was run in Node against sample events, nested values included.
- Not run: Playwright e2e (the browser download is blocked by the network allowlist). Run `npm run test:e2e` on the PC.

### Deploy notes
- Every session open at deploy time ends once (old sessions have no `auth` stamp).
- PROD: check `audit_events.ip`, then set `TRUSTED_PROXY_HOPS=2` in backend-prod `.env`.
- PostHog:
  - delete or purge events whose URL contains `reset-password?token=`;
  - resend any invitations still unused;
  - a new invite or reset voids the older ones once a password is set.
- Watch the browser console for CSP report-only violations before enforcing the full CSP.

## Round 2: review of the fixed code (30 Nov 2026, afternoon)

Scope: the same files as round 1, plus every change from the fixes. Read-only; nothing was changed in this round.
- Every API route was checked with an AST scan. The only routes without `login_required` or `require_permission` are health, health/ready, seal-key, login, forgot, reset, and the Sites sync endpoint (which uses an HMAC key compared in constant time).
- The 79 auth and admin tests still pass.
- Findings marked "confirmed" were reproduced with a scratch test kept outside the repo.

**No High or Medium issues remain.** All 11 round-1 fixes hold. Remaining items:

### R2-01 Low (confirmed): the unknown-ID lock can still be told apart over time (`services/auth/users.py` `authenticate`)
- A real account's failure count never expires and it locks 15 min from the 5th failure. `ghost-fail:<id>` is a fixed 15-min window from the first failure.
- Test: 4 failures, wait out the window, 2 more failures.
  - Real account: `invalid_credentials`, then `locked`.
  - Unknown ID: `invalid_credentials` twice.
- This is a slow probe (about 20 min per ID).
- Fix: copy the real account's logic. Use a long-lived counter (e.g. TTL 30 days). At 5 failures, set `ghost-lock:<id>` with a 15-min TTL and reset the counter; answer `locked` while that key exists.

### R2-02 Low (confirmed): PostHog saves the first URL, token included, on the device (FE `plugins/posthog.client.ts`)
- At `init`, PostHog runs `register_once({$initial_person_info: {u: <full URL>}})` into its first-party cookie/localStorage (kept for up to a year). This happens before any event, so `before_send` never sees it. When it is later sent as `$initial_current_url`, the hook redacts it; only the copy on the device stays.
- Fix: add `mask_personal_data_properties: true` and `custom_personal_data_properties: ['token']` to `posthog.init`. PostHog then masks that query parameter in the stored initial URL and in `$current_url`.

### R2-03 Low (confirmed): IDs typed at failed logins are stored and shown in the audit log (`authenticate`, `request_reset` → `audit.record(username=…)`; `GET /api/admin/audit/events` returns `username`)
- People sometimes type their password into the ID field. That text then appears in the admin audit page and in the DB.
- Fix: for unknown IDs, store a masked form (e.g. `a***@example.co.id` when the text is an email, else `[not an account]`) or a keyed hash.

### R2-04 Low (confirmed): LDAP accounts fail without running Argon2 (`_check_password`)
- Accounts with `auth_provider='ldap'` return before Argon2, so they answer faster than other accounts and can be found by timing.
- Fix: call `passwords.verify(_DUMMY_HASH, password)` in the LDAP branch until the LDAP API is built.

### R2-05 Low: the rate-limit counter isn't set atomically (`services/auth/ratelimit.py` `hit`)
- `INCR` runs, then `EXPIRE` runs only when the count is 1. If the worker dies between the two, the key never expires, so that ID or IP gets 429 forever (`login-id:`, `change-password:`, `forgot-id:`, `ghost-fail:`).
- Fix: run `INCR` and `EXPIRE … NX` in one pipeline (redis-py `expire(name, t, nx=True)`) on every hit.

### R2-06 Low: the reset token reaches server and CDN logs
- The link is `/reset-password?token=…`. Opening it requests that path from Vercel (or nginx in the Docker image), whose request logs keep the query string.
- Fix: send the token in the fragment (`/reset-password#token=…`); browsers never send fragments to servers. The page reads `route.hash` first and still accepts `?token=` for links already sent. The redaction pattern already covers `#token=`.

### Info
- I1: Swagger UI (`/api/docs`) is public on the deployed DEV and TEST environments (`API_DOCS_ENABLED` is off only when `APP_ENV=prod`). It exposes the API map, not data. Consider `login_required` or turning it off when deployed.
- I2: `login.vue` `nextPath()` accepts `/\evil.com` and `/<TAB>/evil.com`. This is **not** an open redirect: Nuxt treats it as an internal path and `pushState` refuses another origin, so sign-in just shows an error. Still, reject `\` and control characters.
- I3: the report-only CSP has no reporting endpoint, so violations only appear in each user's console. Add `report-to` or `report-uri` (PostHog or Sentry can collect them) before you decide to enforce.
- I4: `redact.ts` stops at depth 6. Strings nested deeper pass through unredacted. Today the token isn't that deep; a JSON-string pass, or no depth limit, would make it airtight.

### Suggested order
R2-02 and R2-06 together (the token handling), then R2-03, R2-01, R2-04 and R2-05 (small backend changes), then the Info items.
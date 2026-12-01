---
trigger: glob
globs: e2e/**, playwright.config.ts
---

# Playwright tests (`e2e/`)

| Project | Folder | Backend | Runs |
| --- | --- | --- | --- |
| `ui` | `e2e/ui/` | Mocked in the browser (`page.route`) | CI on every pull request, against the production nginx image |
| `smoke` | `e2e/smoke/` | Real | After every DEV and PROD deploy, and locally against the full stack |

## UI tests

- Sign in with the fixture, then mock exactly the endpoints the page calls:

  ```ts
  import { signIn } from '../fixtures/auth'

  test('viewers cannot create assessments', async ({ page }) => {
    await signIn(page, { roles: [{ code: 'viewer', name: 'Viewer' }], permissions: ['scca.access'] })
    await page.route('**/api/scca/assessments**', (route) =>
      route.fulfill({ json: { items: [], page: 1, per_page: 25, total: 0, pages: 0 } }))
    await page.goto('/scca/manage')
    await expect(page.getByRole('link', { name: 'New assessment' })).toHaveCount(0)
  })
  ```

- A feature's sample data and route helpers live in `e2e/fixtures/<feature>.ts`; reuse them
  rather than repeating JSON in each test. Keep fixtures free of import cycles.
- File names: `e2e/ui/<feature>[-<area>].spec.ts`. Name a test by what the user sees, as a
  sentence.
- Locators by role, label and text (`getByRole`, `getByLabel`, `getByText`), not CSS. That also
  checks the accessibility.
- Mock responses match what the backend really returns (field names, 403/409/422 bodies). When
  the backend changes a shape, change the fixture in the same pull request.
- Test the permission paths (a button hidden without the code, `/forbidden` for a page), the
  422 field errors, and the happy path.
- Each bug fix comes with the test that would have caught it. Never delete, skip or loosen a
  failing test to get green; fix the code or the test's wrong assumption, and say which.
- No fixed waits (`waitForTimeout`); wait for what the user would see (`expect(...).toBeVisible()`).

## Smoke tests

- They never sign in with a real account and never need a password: proxy health, the sign-in
  page, a refused wrong password.
- Anything that the backend counts or locks (failed sign-ins lock an ID for 15 minutes after 5,
  for real and unknown IDs alike) uses a new value on every attempt, or retries and repeated
  deploys will lock it.
- Import `test` and `expect` from `e2e/smoke/fixtures.ts`: it sends Vercel's protection-bypass
  header to the site under test only. The smoke project records no trace, because the report is
  uploaded as an artifact and the repository is public.

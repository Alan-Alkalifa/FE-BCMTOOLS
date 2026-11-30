import { expect, test } from './fixtures'

test('backend is reachable through the frontend proxy', async ({ request }) => {
  const response = await request.get('/api/health')
  expect(response.ok()).toBeTruthy()
  expect(await response.json()).toMatchObject({ status: 'ok' })
})

test('unauthenticated users are sent to the login page', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/login/)
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await expect(page.getByLabel('ID')).toBeVisible()
})

test('a wrong password is refused by the backend', async ({ page }) => {
  // A new ID every attempt: the backend counts an unknown ID's failures for 30 days and locks it
  // for 15 minutes after 5, like a real account, so a fixed ID would answer "locked" after a few
  // deploys and retries.
  const nobody = `smoke-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`
  await page.goto('/login')
  await page.getByLabel('ID').fill(nobody)
  await page.getByLabel('Password', { exact: true }).fill('not-a-real-password')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByText('Invalid ID or password.')).toBeVisible()
})

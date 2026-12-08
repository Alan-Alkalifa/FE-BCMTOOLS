import { expect, test } from '@playwright/test'
import { mockRa } from '../fixtures/ra'

test.setTimeout(90_000)
// Headless Chrome hides scrollbars; this file shows them, as a Windows browser does.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } })

test('the app has no page scrollbar, so opening a dropdown moves nothing', async ({ page }) => {
  await mockRa(page)
  await page.goto('/ra/manage/1?tab=hazards&hazard=H03')
  const select = page.getByRole('combobox', { name: /Monetary impact/ }).first()
  await expect(select).toBeVisible({ timeout: 60_000 })
  // Something outside the app that is taller than the window, as a browser extension adds.
  await page.evaluate(() => {
    const extra = document.createElement('div')
    extra.style.cssText = 'position:absolute;top:0;left:0;width:1px;height:200vh'
    document.body.append(extra)
  })
  expect(await page.evaluate(() => window.innerWidth - document.documentElement.clientWidth)).toBe(0)
  // The page's content, found by its id: an open dropdown hides it from role lookups.
  const content = page.locator('#main-content')
  const before = await content.boundingBox()
  await select.scrollIntoViewIfNeeded()
  const scrolled = await content.boundingBox()
  await select.click()
  await expect(page.getByRole('option', { name: '5 - Critical' })).toBeVisible()
  const open = await content.boundingBox()
  expect([open?.x, open?.width]).toEqual([before?.x, before?.width])
  expect(open?.y).toBe(scrolled?.y)
})

test('the sign-in page has no page scrollbar either, and a short window scrolls inside it', async ({ page }) => {
  await page.route(/\/api\/me/, (route) => route.fulfill({ status: 401, json: { error: 'unauthenticated' } }))
  await page.goto('/login')
  const signIn = page.getByRole('button', { name: 'Sign in', exact: true })
  await expect(signIn).toBeVisible({ timeout: 60_000 })
  await page.evaluate(() => {
    const extra = document.createElement('div')
    extra.style.cssText = 'position:absolute;top:0;left:0;width:1px;height:200vh'
    document.body.append(extra)
  })
  expect(await page.evaluate(() => window.innerWidth - document.documentElement.clientWidth)).toBe(0)
  // A window too short for the card: the shell scrolls, and the button can be reached.
  await page.setViewportSize({ width: 1280, height: 420 })
  const shell = page.locator('[data-auth-shell]')
  expect(await shell.evaluate((node) => node.scrollHeight > node.clientHeight)).toBe(true)
  await signIn.scrollIntoViewIfNeeded()
  await expect(signIn).toBeInViewport()
})

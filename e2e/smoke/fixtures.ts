/**
 * Smoke tests against a protected Vercel deployment (DEV) need Vercel's Protection Bypass for
 * Automation header. It is a secret, so it goes only to the site under test: not as Playwright's
 * `extraHTTPHeaders`, which the browser would also send to every other origin the page calls
 * (PostHog, map tiles).
 */
import { test as base } from '@playwright/test'

const secret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET

export const test = base.extend({
  context: async ({ context, baseURL }, use) => {
    if (secret && baseURL) {
      const origin = new URL(baseURL).origin
      await context.route(
        (url) => url.origin === origin,
        (route) => route.continue({
          headers: { ...route.request().headers(), 'x-vercel-protection-bypass': secret },
        }),
      )
    }
    await use(context)
  },
  request: async ({ playwright, baseURL }, use) => {
    const request = await playwright.request.newContext({
      baseURL,
      extraHTTPHeaders: secret ? { 'x-vercel-protection-bypass': secret } : undefined,
    })
    await use(request)
    await request.dispose()
  },
})

export { expect } from '@playwright/test'

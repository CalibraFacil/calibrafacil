import { expect, test } from '@playwright/test'

import {
  clientOrganization,
  labOrganization,
  mockDashboardOrganizations,
  mockLabSession,
} from './helpers'

test.use({
  viewport: { width: 390, height: 700 },
  hasTouch: true,
  isMobile: true,
})

/**
 * Regression test: a touch-drag that starts on a navigation link in the phone
 * drawer (module rail + views panel) must scroll the drawer, not dismiss it or
 * navigate. The drawer closes only on a real tap of a link, never on router
 * events a touch can trigger (a prefetch settling on the same location).
 */
test('touch-drag starting on a drawer link scrolls without closing the drawer', async ({
  page,
}) => {
  const lab = labOrganization()
  await mockLabSession(page)
  await mockDashboardOrganizations(page, {
    organizations: [clientOrganization(), lab],
    activeOrganization: lab,
  })

  await page.goto('/dashboard')
  await page.getByRole('button', { name: 'Abrir navegação' }).click()

  const sheet = page.locator('[data-slot="sheet-popup"]')
  await expect(sheet).toBeVisible()

  const link = sheet
    .getByRole('navigation', { name: /Visões/ })
    .locator('a[href]')
    .first()
  const box = await link.boundingBox()
  if (!box) throw new Error('drawer link has no bounding box')
  const x = box.x + box.width / 2
  const startY = box.y + box.height / 2

  // Playwright's touchscreen API has no drag, so dispatch the gesture via CDP
  // (the suite only runs on chromium). Total drag time must comfortably exceed
  // the 120ms prewarm-intent debounce that triggers the same-location event.
  const client = await page.context().newCDPSession(page)
  await client.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x, y: startY }],
  })
  for (let i = 1; i <= 12; i++) {
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x, y: startY - i * 12 }],
    })
    await page.waitForTimeout(16)
  }
  await client.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  })

  // Give the debounced prewarm time to settle before asserting.
  await page.waitForTimeout(400)

  await expect(sheet).toBeVisible()
  await expect(page).toHaveURL(/\/dashboard$/)
})

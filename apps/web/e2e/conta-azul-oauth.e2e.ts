import { expect, test } from '@playwright/test'

import {
  labOrganization,
  mockDashboardOrganizations,
  mockLabSession,
  mockNotifications,
} from './helpers'

const CONTA_AZUL_AUTH_URL =
  'https://auth.contaazul.com/login?client_id=test&redirect_uri=cb&state=abc'

async function setupIntegrationsPage(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  page: import('@playwright/test').Page,
) {
  const oauthStartCalls: Array<Record<string, unknown>> = []

  const org = labOrganization({
    id: 'lab-1',
    name: 'Laboratório Central',
    members: [{ userId: 'user-1', role: 'owner' }],
  })

  await mockLabSession(page)
  await mockDashboardOrganizations(page, {
    organizations: [org],
    activeOrganization: org,
  })
  await mockNotifications(page)

  await page.addInitScript(() => {
    window.localStorage.setItem('dashboard-active-org', 'lab-1')
  })

  await page.route('**/api/integrations**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname

    if (
      path.endsWith('/conta-azul/oauth/start') &&
      request.method() === 'POST'
    ) {
      const raw = request.postData()
      oauthStartCalls.push(raw ? JSON.parse(raw) : {})
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          authorizationUrl: CONTA_AZUL_AUTH_URL,
          expiresInSeconds: 600,
        }),
      })
      return
    }

    if (path.endsWith('/conta-azul/app') && request.method() === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          source: 'server',
          clientId: null,
          clientSecretLast4: null,
          redirectUri:
            'http://localhost:3000/api/integrations/conta-azul/oauth/callback',
          updatedAt: null,
        }),
      })
      return
    }

    if (path.endsWith('/api/integrations') && request.method() === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: [], units: [] }),
      })
      return
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({}),
    })
  })

  await page.route('https://auth.contaazul.com/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<html><body>conta azul auth stub</body></html>',
    })
  })

  return { oauthStartCalls }
}

test.describe('Conta Azul OAuth connect button', () => {
  test('starts the OAuth flow and redirects', async ({ page }) => {
    const { oauthStartCalls } = await setupIntegrationsPage(page)

    await page.goto('/dashboard/settings/integrations')

    const connectButton = page.getByRole('button', {
      name: /Conectar Conta Azul/i,
    })
    await expect(connectButton).toBeEnabled()

    await connectButton.click()

    await expect.poll(() => oauthStartCalls.length).toBeGreaterThan(0)
    expect(oauthStartCalls[0]).toMatchObject({
      returnTo: '/dashboard/settings/integrations',
    })

    await expect.poll(() => page.url()).toContain('auth.contaazul.com')
  })
})

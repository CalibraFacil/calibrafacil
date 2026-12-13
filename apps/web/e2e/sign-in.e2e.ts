import { expect, test } from '@playwright/test'

import { expectRequestPayload, routeJson } from './helpers'

test.describe('sign-in', () => {
  test('starts SSO with organization, email hint, and redirect path', async ({
    page,
  }) => {
    const ssoRequests: Array<Record<string, unknown>> = []

    // An instance with several laboratories names no provider of its own.
    await routeJson(page, '**/api/sso/instance-provider', {
      body: { provider: null },
    })
    await routeJson(page, '**/api/sso/start', {
      status: 200,
      body: {},
      onRequest: (payload) => ssoRequests.push(payload),
    })

    await page.goto('/sign-in?redirect=/dashboard/jobs')

    // The SSO form lives in its own scene, reached from the credentials form.
    await page
      .getByRole('button', { name: 'Entrar com SSO corporativo' })
      .click()

    // `exact` tells the submit button apart from the scene toggle above, whose
    // name also contains "Entrar com SSO".
    const submitButton = page.getByRole('button', {
      name: 'Entrar com SSO',
      exact: true,
    })
    await expect(submitButton).toBeDisabled()

    await page.getByLabel('Slug da organização').fill('lab-acreditado')
    await page.getByLabel('Email corporativo').fill('tecnico@lab.test')
    await submitButton.click()

    await expectRequestPayload(ssoRequests, {
      organizationSlug: 'lab-acreditado',
      email: 'tecnico@lab.test',
      redirectPath: '/dashboard/jobs',
    })
    await expect(page.getByText('Falha ao iniciar login via SSO')).toBeVisible()
  })

  test('signs in with one button when the instance names its identity provider', async ({
    page,
  }) => {
    const ssoRequests: Array<Record<string, unknown>> = []
    const idpUrl = 'https://idp.example.test/authorize?state=e2e-state'

    await routeJson(page, '**/api/sso/instance-provider', {
      body: { provider: { name: 'Microsoft' } },
    })
    await routeJson(page, '**/api/sso/start', {
      body: { url: idpUrl, redirect: true },
      onRequest: (payload) => ssoRequests.push(payload),
    })
    await page.route('https://idp.example.test/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<h1>IdP</h1>' }),
    )

    await page.goto('/sign-in?redirect=/dashboard/jobs')

    // One button, no slug form behind it.
    const oneButton = page.getByRole('button', { name: 'Entrar com Microsoft' })
    await expect(oneButton).toBeVisible()
    await expect(
      page.getByRole('button', { name: 'Entrar com SSO corporativo' }),
    ).toHaveCount(0)
    await oneButton.click()

    await expectRequestPayload(ssoRequests, {
      redirectPath: '/dashboard/jobs',
    })
    expect(ssoRequests[0]).not.toHaveProperty('organizationSlug')
    expect(ssoRequests[0]).not.toHaveProperty('email')
    await expect(page).toHaveURL(idpUrl)
  })

  test('says why an SSO sign-in failed, and only for SSO errors', async ({
    page,
  }) => {
    await routeJson(page, '**/api/sso/instance-provider', {
      body: { provider: null },
    })

    // Where the API sends the browser when the IdP refuses the sign-in.
    await page.goto(
      '/sign-in?source=sso&redirect=%2Fdashboard%2Fjobs&error=access_denied',
    )
    await expect(
      page.getByText('O provedor de identidade recusou o acesso'),
    ).toBeVisible()

    // A magic-link error lands on the same page without `source=sso`: no SSO
    // reason is made up for it.
    await page.goto('/sign-in?error=INVALID_TOKEN')
    await expect(
      page.getByRole('button', { name: 'Entrar com SSO corporativo' }),
    ).toBeVisible()
    await expect(page.getByText('Não foi possível entrar com SSO')).toHaveCount(
      0,
    )
  })
})

import { expect, test, type Page } from '@playwright/test'

import { labOrganization, mockLabSession, routeJson } from './helpers'

type Json = Record<string, unknown>

function profile(overrides: Json = {}): Json {
  return {
    cnpj: null,
    accreditationNumber: null,
    accreditationBodyCode: null,
    accreditationBody: null,
    accreditationActive: false,
    accreditationValidFrom: null,
    accreditationValidUntil: null,
    permissionariaAuthorizationNumber: null,
    permissionariaAuthorizationState: null,
    street: null,
    number: null,
    complement: null,
    neighbourhood: null,
    city: null,
    state: null,
    cep: null,
    phone: null,
    email: null,
    website: null,
    technicalManagerName: null,
    technicalManagerTitle: null,
    timeZone: 'Europe/Paris',
    currency: 'EUR',
    country: 'FR',
    countryConfirmed: true,
    enabledModules: [],
    postalCode: null,
    subdivision: null,
    locality: null,
    cityCode: null,
    unitDetail: null,
    identifiers: [
      {
        id: 1,
        scheme: 'FR_SIREN',
        value: '732829320',
        display: '732 829 320',
        issuingCountry: 'FR',
        isPrimary: true,
        validationState: 'valid',
      },
    ],
    ...overrides,
  }
}

function frenchLab(country: string | null): Json {
  return {
    ...labOrganization({
      name: 'Laboratoire Exemple SAS',
      members: [{ role: 'admin', userId: 'user-1' }],
    }),
    timeZone: country ? 'Europe/Paris' : 'America/Sao_Paulo',
    ...(country ? { country, countryConfirmed: true } : {}),
  }
}

async function mockLab(page: Page, state: { country: string | null }) {
  await page.route('**/api/**', (route) => route.abort())
  await mockLabSession(page)
  await page.route('**/api/auth/lab/organization/list*', (route) =>
    route.fulfill({ json: [frenchLab(state.country)] }),
  )
  await page.route(
    '**/api/auth/lab/organization/get-full-organization*',
    (route) => route.fulfill({ json: frenchLab(state.country) }),
  )
  await page.route('**/api/auth/lab/organization/set-active*', (route) =>
    route.fulfill({ json: frenchLab(state.country) }),
  )
  await routeJson(page, '**/api/notifications/unread-count*', {
    body: { count: 0 },
  })
  await routeJson(page, '**/api/notifications?*', {
    body: { data: [], total: 0 },
  })
}

test('a French laboratory onboards with its SIREN and sees no Brazilian module', async ({
  page,
}, testInfo) => {
  const state: { country: string | null } = { country: null }
  const profileUpdates: Json[] = []
  const currencyUpdates: Json[] = []
  await mockLab(page, state)
  await page.route('**/api/organization/profile', async (route) => {
    if (route.request().method() === 'PATCH') {
      const body: Json = route.request().postDataJSON()
      profileUpdates.push(body)
      if (typeof body.country === 'string') state.country = body.country
      await route.fulfill({ json: profile() })
      return
    }
    await route.fulfill({ json: profile() })
  })
  await page.route('**/api/finance/currency', async (route) => {
    if (route.request().method() === 'PUT') {
      currencyUpdates.push(route.request().postDataJSON())
      await route.fulfill({ json: { currency: 'EUR' } })
      return
    }
    await route.fulfill({ json: { currency: 'BRL' } })
  })

  await page.goto('/onboarding/organization')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Onde fica o seu laboratório?',
  )
  await page.getByTestId('onboarding-country-search').fill('Fran')
  await page.getByTestId('onboarding-country-option-FR').click()
  const defaults = page.getByTestId('onboarding-regional-defaults')
  await expect(defaults).toContainText('França: padrões regionais')
  await expect(defaults).toContainText('EUR')
  await expect(defaults).toContainText('A4')
  await expect(page.getByTestId('onboarding-asked-for')).toContainText('SIREN')
  await expect(page.getByTestId('onboarding-asked-for')).toContainText(
    'SIRET por unidade',
  )
  const notUsed = page.getByTestId('onboarding-not-used')
  await expect(notUsed).toContainText('NFS-e')
  await expect(notUsed).toContainText('Conta Azul e Omie')
  await page.screenshot({ path: testInfo.outputPath('onboarding-country.png') })

  await page.getByTestId('onboarding-continue').click()
  await expect(page.getByTestId('onboarding-step')).toHaveAttribute(
    'data-step',
    'identity',
  )
  await page.getByLabel('SIREN', { exact: true }).fill('732 829 320')
  await expect(page.getByTestId('identifier-row')).toHaveAttribute(
    'data-state',
    'valid',
  )
  await page.getByTestId('onboarding-continue').click()
  await page
    .getByLabel('Email do laboratório', { exact: true })
    .fill('labo@exemple.fr')
  await page.getByRole('button', { name: 'Concluir e abrir o painel' }).click()

  await expect.poll(() => profileUpdates.length).toBe(1)
  expect(profileUpdates[0]).toMatchObject({
    country: 'FR',
    confirmCountry: true,
    timeZone: 'Europe/Paris',
    identifiers: [{ scheme: 'FR_SIREN', value: '732829320', isPrimary: true }],
    email: 'labo@exemple.fr',
  })
  await expect.poll(() => currencyUpdates).toEqual([{ currency: 'EUR' }])
  await expect(page).toHaveURL(/\/dashboard/)

  await page.goto('/dashboard/settings/organization')
  await expect(page.getByTestId('address-fields')).toHaveAttribute(
    'data-country',
    'FR',
  )
  await page
    .getByLabel('Endereço (linha 1)', { exact: true })
    .fill('12 rue des Acacias')
  await page.getByLabel('Code postal', { exact: true }).fill('69003')
  await page.getByLabel('Cidade', { exact: true }).fill('LYON')
  await page.getByRole('button', { name: 'Salvar alterações' }).click()
  await expect.poll(() => profileUpdates.length).toBe(2)
  expect(profileUpdates[1]).toMatchObject({
    street: '12 rue des Acacias',
    postalCode: '69003',
    city: 'LYON',
  })
  expect(profileUpdates[1]).not.toHaveProperty('subdivision')
  await page.screenshot({ path: testInfo.outputPath('lab-identity-fr.png') })

  const settingsNav = page.getByRole('navigation', { name: 'Configurações' })
  await expect(settingsNav.getByRole('link', { name: 'Módulos' })).toBeVisible()
  await expect(settingsNav.getByRole('link', { name: 'NFS-e' })).toHaveCount(0)

  await page
    .getByRole('button', { name: /^Buscar/ })
    .first()
    .click()
  const palette = page.getByRole('dialog', { name: 'Paleta de comandos' })
  await expect(palette).toBeVisible()
  for (const term of ['NFS-e', 'Conta Azul', 'Omie']) {
    await palette.getByRole('combobox').fill(term)
    await expect(
      palette.getByRole('option', { name: new RegExp(term) }),
    ).toHaveCount(0)
  }
  await page.keyboard.press('Escape')

  await page.goto('/dashboard/settings/nfse')
  await expect(page.getByTestId('country-module-hidden')).toBeVisible()
})

async function mockCustomerCreation(page: Page) {
  const creates: Json[] = []
  await page.route('**/api/customers', async (route) => {
    if (route.request().method() !== 'POST') return route.abort()
    const body: Json = route.request().postDataJSON()
    creates.push(body)
    await route.fulfill({
      status: 201,
      json: {
        id: creates.length,
        name: body.name,
        tradeName: null,
        taxId: null,
        country: body.country ?? null,
        identifiers: [],
        email: null,
        phone: null,
        address: body.address ?? null,
        authOrganizationId: null,
        groupId: null,
        groupName: null,
        certificateLanguage: null,
        compliance: null,
        createdAt: '2026-12-14T10:00:00.000Z',
        updatedAt: '2026-12-14T10:00:00.000Z',
        invitationId: null,
      },
    })
  })
  return creates
}

async function pickCountry(page: Page, search: string, code: string) {
  const input = page.getByTestId('country-select')
  await input.click()
  await input.fill(search)
  await page.getByTestId(`country-option-${code}`).click()
}

test('a laboratory creates a German and a US customer in their own formats', async ({
  page,
}, testInfo) => {
  await mockLab(page, { country: 'FR' })
  await routeJson(page, '**/api/organization/profile', { body: profile() })
  const creates = await mockCustomerCreation(page)

  await page.goto('/dashboard/clients/new')
  await expect(page.getByTestId('country-select')).toHaveValue('França')
  await pickCountry(page, 'Alem', 'DE')
  await page
    .getByLabel('Nome / Razão social *', { exact: true })
    .fill('Muster Messtechnik GmbH')
  await page.getByLabel('USt-IdNr.', { exact: true }).fill('DE136695976')
  await expect(page.getByTestId('identifier-row')).toHaveAttribute(
    'data-state',
    'valid',
  )
  await page.getByLabel('Rua', { exact: true }).fill('Industriestraße')
  await page.getByLabel('Número', { exact: true }).fill('5')
  await page.getByLabel('PLZ', { exact: true }).fill('38116')
  await page.getByLabel('Cidade', { exact: true }).fill('Braunschweig')
  await page.screenshot({ path: testInfo.outputPath('customer-de.png') })
  await page.getByRole('button', { name: 'Criar cliente' }).click()

  await expect.poll(() => creates.length).toBe(1)
  expect(creates[0]).toMatchObject({
    name: 'Muster Messtechnik GmbH',
    country: 'DE',
    identifiers: [{ scheme: 'EU_VAT', value: 'DE136695976', isPrimary: true }],
    address: {
      country: 'DE',
      street: 'Industriestraße',
      number: '5',
      postalCode: '38116',
      city: 'Braunschweig',
    },
  })

  await page.goto('/dashboard/clients/new')
  await pickCountry(page, 'Estados', 'US')
  await page
    .getByLabel('Nome / Razão social *', { exact: true })
    .fill('Example Instruments LLC')
  await page.getByLabel('EIN', { exact: true }).fill('12-3456789')
  await page
    .getByLabel('Endereço (linha 1)', { exact: true })
    .fill('1234 Main St')
  await page.getByLabel('Cidade', { exact: true }).fill('Springfield')
  await page.getByLabel('Estado', { exact: true }).selectOption('US-IL')
  await page.getByLabel('ZIP Code', { exact: true }).fill('62701-1234')
  await page.screenshot({ path: testInfo.outputPath('customer-us.png') })
  await page.getByRole('button', { name: 'Criar cliente' }).click()

  await expect.poll(() => creates.length).toBe(2)
  expect(creates[1]).toMatchObject({
    name: 'Example Instruments LLC',
    country: 'US',
    identifiers: [{ scheme: 'US_EIN', value: '123456789', isPrimary: true }],
    address: {
      country: 'US',
      street: '1234 Main St',
      city: 'Springfield',
      subdivision: 'US-IL',
      state: 'IL',
      postalCode: '62701-1234',
    },
  })
})

import { expect, test } from '@playwright/test'

import { routeJson } from './helpers'

const FIRST_VISIT = {
  de: 'Zum ersten Mal hier? Die Administration Ihres Labors sendet Ihnen die Einladung.',
  'fr-FR':
    'Première visite ? L’administrateur de votre laboratoire envoie l’invitation.',
  'fr-CA':
    'Première visite? L’administrateur de votre laboratoire envoie l’invitation.',
}

test.beforeEach(async ({ page }) => {
  await routeJson(page, '**/api/sso/instance-provider', {
    body: { provider: null },
  })
})

test.describe('choosing a language on the sign-in page', () => {
  test('switches to German and to the French of France, and keeps the choice', async ({
    page,
  }) => {
    await page.goto('/sign-in')
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR')

    await page
      .getByRole('button', { name: 'Idioma: Português (Brasil)' })
      .click()
    await page.getByRole('menuitemradio', { name: 'Deutsch' }).click()

    await expect(page.locator('html')).toHaveAttribute('lang', 'de')
    await expect(page.getByText(FIRST_VISIT.de)).toBeVisible()
    await expect(
      page.getByRole('button', { name: 'Mit Unternehmens-SSO anmelden' }),
    ).toBeVisible()

    await page.getByRole('button', { name: 'Sprache: Deutsch' }).click()
    await page.getByRole('menuitemradio', { name: 'Français (France)' }).click()

    await expect(page.locator('html')).toHaveAttribute('lang', 'fr-FR')
    await expect(page.getByText(FIRST_VISIT['fr-FR'])).toBeVisible()

    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr-FR')
    await expect(page.getByText(FIRST_VISIT['fr-FR'])).toBeVisible()
  })
})

test.describe('a French browser outside Canada', () => {
  test.use({ locale: 'fr-BE' })

  test('opens in the French of France', async ({ page }) => {
    await page.goto('/sign-in')
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr-FR')
    await expect(page.getByText(FIRST_VISIT['fr-FR'])).toBeVisible()
  })
})

test.describe('a Canadian French browser', () => {
  test.use({ locale: 'fr-CA' })

  test('opens in Canadian French', async ({ page }) => {
    await page.goto('/sign-in')
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr-CA')
    await expect(page.getByText(FIRST_VISIT['fr-CA'])).toBeVisible()
  })
})

test.describe('an Austrian browser', () => {
  test.use({ locale: 'de-AT' })

  test('opens in German', async ({ page }) => {
    await page.goto('/sign-in')
    await expect(page.locator('html')).toHaveAttribute('lang', 'de')
    await expect(page.getByText(FIRST_VISIT.de)).toBeVisible()
  })
})

const SSO_BUTTON = {
  it: 'Accedi con SSO aziendale',
  nl: 'Inloggen met zakelijke SSO',
  pl: 'Zaloguj się przez firmowe SSO',
  'pt-PT': 'Iniciar sessão com SSO corporativo',
}

test.describe('Italian, Dutch, Polish and the Portuguese of Portugal', () => {
  test('switches to each from the sign-in page, writing each name in itself', async ({
    page,
  }) => {
    test.setTimeout(90_000)
    await page.goto('/sign-in')
    const choose = async (
      opener: string,
      name: string,
      locale: string,
      label: string,
    ) => {
      await page.getByRole('button', { name: opener }).click()
      await page.getByRole('menuitemradio', { name }).click()
      await expect(page.locator('html')).toHaveAttribute('lang', locale)
      await expect(page.getByRole('button', { name: label })).toBeVisible()
    }
    await choose(
      'Idioma: Português (Brasil)',
      'Italiano',
      'it',
      'Lingua: Italiano',
    )
    await choose('Lingua: Italiano', 'Nederlands', 'nl', 'Taal: Nederlands')
    await choose('Taal: Nederlands', 'Polski', 'pl', 'Język: Polski')
    await choose(
      'Język: Polski',
      'Português (Portugal)',
      'pt-PT',
      'Idioma: Português (Portugal)',
    )
  })
})

for (const [browser, locale] of [
  ['nl-BE', 'nl'],
  ['pt-PT', 'pt-PT'],
  ['pt-AO', 'pt-PT'],
  ['pl-PL', 'pl'],
] as const) {
  test.describe(`a ${browser} browser`, () => {
    test.use({ locale: browser })

    test(`opens in ${locale}`, async ({ page }) => {
      await page.goto('/sign-in')
      await expect(page.locator('html')).toHaveAttribute('lang', locale)
      await expect(
        page.getByRole('button', { name: SSO_BUTTON[locale] }),
      ).toBeVisible()
    })
  })
}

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

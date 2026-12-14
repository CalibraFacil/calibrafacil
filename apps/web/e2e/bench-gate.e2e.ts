import { expect, test, type Page } from '@playwright/test'
import {
  buildExecutableJobDetail,
  buildStandardsList,
  fixturePublicId,
} from '@calibra-facil/contracts/fixtures'

import {
  labOrganization,
  mockDashboardOrganizations,
  mockLabSession,
  mockNotifications,
  routeJson,
} from './helpers'

const JOB_PUBLIC_ID = fixturePublicId(7)

async function openBench(page: Page) {
  const lab = labOrganization({
    id: 'lab-1',
    name: 'Laboratório Central',
    slug: 'lab-central',
  })
  const writes: string[] = []
  await page.route('**/api/**', async (route) => {
    const request = route.request()
    if (request.method() !== 'GET') {
      writes.push(`${request.method()} ${new URL(request.url()).pathname}`)
      await route.abort()
      return
    }
    await route.fallback()
  })
  await mockLabSession(page)
  await mockDashboardOrganizations(page, {
    organizations: [lab],
    activeOrganization: lab,
  })
  await mockNotifications(page)
  await routeJson(page, `**/api/jobs/${JOB_PUBLIC_ID}`, {
    body: buildExecutableJobDetail(),
  })
  await routeJson(page, '**/api/standards?*', {
    body: buildStandardsList([]),
  })

  await page.goto(`/dashboard/jobs/${JOB_PUBLIC_ID}/execute`)
  await expect(page.getByRole('heading', { name: 'CAL-0007' })).toBeVisible({
    timeout: 15_000,
  })
  return writes
}

async function chromeControlsNamed(page: Page, prefix: string) {
  const cdp = await page.context().newCDPSession(page)
  const { nodes } = await cdp.send('Accessibility.getFullAXTree')
  await cdp.detach()
  return nodes
    .filter((node) => !node.ignored)
    .map((node) => ({
      role: String(node.role?.value ?? ''),
      name: String(node.name?.value ?? ''),
    }))
    .filter(
      (node) =>
        node.name.startsWith(prefix) &&
        (node.role === 'button' || node.role === 'link'),
    )
    .map((node) => `${node.role}: ${node.name}`)
}

test.describe('bench gate', () => {
  test('pressing "Enviar para revisão" with gaps lists them, submits nothing, and jumps to the gap', async ({
    page,
  }) => {
    const writes = await openBench(page)

    await expect(page.getByText('Ainda não salvo nesta sessão')).toBeVisible()

    await expect(
      page.locator('button', { hasText: 'Enviar para revisão' }),
    ).toBeDisabled()
    const submit = page.getByRole('link', {
      name: 'Enviar para revisão: ver o que falta',
    })
    await expect(submit).toHaveAccessibleDescription(/^Falta: /)
    expect(await chromeControlsNamed(page, 'Enviar para revisão')).toEqual([
      'link: Enviar para revisão: ver o que falta',
    ])

    await page.locator('button', { hasText: 'Enviar para revisão' }).click({
      force: true,
    })
    const checklist = page.getByRole('dialog', {
      name: 'O que falta para enviar',
    })
    await expect(checklist).toBeVisible()
    const blockers = checklist.getByRole('region', { name: 'Impedem o envio' })
    await expect(
      blockers.getByText('Informe a data da calibração'),
    ).toBeVisible()

    await checklist
      .getByRole('button', { name: /informe a data da calibração/i })
      .click()
    await expect(checklist).toBeHidden()
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            document
              .getElementById('bench-date')
              ?.contains(document.activeElement) ?? false,
        ),
      )
      .toBe(true)

    await submit.focus()
    await page.keyboard.press('Enter')
    await expect(checklist).toBeVisible()
    await checklist
      .getByRole('button', { name: /informe a data da calibração/i })
      .press('Enter')
    await expect(checklist).toBeHidden()
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            document
              .getElementById('bench-date')
              ?.contains(document.activeElement) ?? false,
        ),
      )
      .toBe(true)

    expect(writes).toEqual([])
  })
})

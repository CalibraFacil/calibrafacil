import { expect, test, type Page } from '@playwright/test'
import {
  buildExecutableJobDetail,
  buildStandardsList,
} from '@calibra-facil/contracts/fixtures'

import {
  labOrganization,
  mockDashboardOrganizations,
  mockLabSession,
  mockNotifications,
  routeJson,
} from './helpers'

/**
 * The bench's gate with gaps: "Enviar para revisão" opens what is missing,
 * nothing is submitted, and a checklist item takes the technician to the
 * field that fills it. Every API call is mocked; any write is refused and
 * recorded, so the test fails if one is attempted.
 */
async function openBench(page: Page) {
  const lab = labOrganization({
    id: 'lab-1',
    name: 'Laboratório Central',
    slug: 'lab-central',
  })
  const writes: string[] = []
  // Registered first, so the specific mocks below take precedence.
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
  // No execution date yet: the submit's blocker.
  await routeJson(page, '**/api/jobs/CAL-0007', {
    body: buildExecutableJobDetail(),
  })
  await routeJson(page, '**/api/standards?*', {
    body: buildStandardsList([]),
  })

  await page.goto('/dashboard/jobs/CAL-0007/execute')
  await expect(page.getByRole('heading', { name: 'CAL-0007' })).toBeVisible({
    timeout: 15_000,
  })
  return writes
}

/** "role: name" of every node in Chrome's accessibility tree whose name starts so. */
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

    // The save state claims nothing it has not done.
    await expect(page.getByText('Ainda não salvo nesta sessão')).toBeVisible()

    // The real submit is closed; the one control a user meets carries its
    // visible name first and is described by what is missing.
    await expect(
      page.locator('button', { hasText: 'Enviar para revisão' }),
    ).toBeDisabled()
    const submit = page.getByRole('link', {
      name: 'Enviar para revisão: ver o que falta',
    })
    await expect(submit).toHaveAccessibleDescription(/^Falta: /)
    // Chrome's own accessibility tree (Playwright's role engine ignores
    // `inert`): one control named "Enviar para revisão…", the link.
    expect(await chromeControlsNamed(page, 'Enviar para revisão')).toEqual([
      'link: Enviar para revisão: ver o que falta',
    ])

    // Pointer: a click on the button's face reaches the control over it.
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

    // The jump: the dialog closes and the focus lands in the date field.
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

    // Keyboard: the same control opens the list again with Enter, and the
    // jump works from there too.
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

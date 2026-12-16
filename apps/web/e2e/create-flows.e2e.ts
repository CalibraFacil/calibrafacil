import { expect, test, type Page } from '@playwright/test'
import {
  labOrganization,
  mockDashboardOrganizations,
  mockLabSession,
  mockNotifications,
  routeJson,
} from './helpers'
import { fixturePublicId } from '@calibra-facil/contracts/fixtures'

const REQUEST_77 = fixturePublicId(77)

const emptyPage = {
  data: [],
  pagination: { page: 1, limit: 25, total: 0, totalPages: 0 },
}

function match(
  id: number,
  tag: string,
  overrides: Record<string, unknown> = {},
) {
  return {
    id,
    name: `Balança ${tag}`,
    tag,
    serialNumber: `SN-${tag}`,
    manufacturer: 'Ohaus',
    model: 'PX623',
    assetTypeName: 'Balança',
    status: 'ACTIVE',
    metrologyRegime: 'INDUSTRIAL',
    lastCalibrationDate: null,
    nextCalibrationDate: '2099-01-01',
    customerId: 10,
    customerName: 'Laticínios Coxilha Branca',
    customerTaxId: null,
    customerSuspended: false,
    openServiceOrder: null,
    ...overrides,
  }
}

async function signedInAsAdmin(page: Page) {
  await page.route('**/api/**', (route) => route.abort())
  await mockLabSession(page)
  const lab = labOrganization({
    members: [{ role: 'admin', userId: 'user-1' }],
  })
  await mockDashboardOrganizations(page, {
    organizations: [lab],
    activeOrganization: lab,
  })
  await mockNotifications(page)
}

async function mockNovaOs(page: Page) {
  const creates: Array<Record<string, unknown>> = []
  await routeJson(page, '**/api/service-orders?*', { body: emptyPage })
  await routeJson(page, '**/api/assets/intake-search?*', {
    body: {
      data: [
        match(20, 'LCB-BAL-003'),
        match(21, 'LCB-BAL-005', {
          openServiceOrder: {
            publicId: 'so-3',
            serviceOrderNumber: 'OS-2026-000003',
            status: 'under_evaluation',
          },
        }),
      ],
    },
  })
  let next = 6
  await page.route('**/api/service-orders', async (route) => {
    if (route.request().method() !== 'POST') return route.abort()
    creates.push(route.request().postDataJSON())
    const number = `OS-2026-00000${next}`
    next += 1
    await route.fulfill({
      status: 201,
      json: {
        data: {
          id: next,
          publicId: `so-${next}`,
          serviceOrderNumber: number,
          status: 'awaiting_tech_evaluation',
        },
      },
    })
  })
  return creates
}

test('Nova OS: search across customers, Criar mais with Ctrl+Enter, Esc closes', async ({
  page,
}, testInfo) => {
  await signedInAsAdmin(page)
  const creates = await mockNovaOs(page)

  await page.goto('/dashboard/service-orders')
  await page.getByTestId('new-service-order').first().click()
  const dialog = page.getByTestId('service-order-create-dialog')
  await expect(dialog).toBeVisible()
  const search = page.getByTestId('intake-instrument-search')
  await expect(search).toBeFocused()

  await search.fill('LCB-BAL')
  await expect(page.getByTestId('intake-instrument-option')).toHaveCount(2)
  await expect(dialog).toContainText('Laticínios Coxilha Branca')
  await expect(dialog).toContainText('no laboratório · OS-2026-000003')
  await page.screenshot({ path: testInfo.outputPath('nova-os-search.png') })

  await page.keyboard.press('Enter')
  await expect(page.getByTestId('intake-chosen-instrument')).toContainText(
    'LCB-BAL-003',
  )
  await expect(page.getByTestId('service-order-create-status')).toHaveText(
    'Falta: defeito reclamado, condição aparente',
  )
  await expect(page.getByTestId('service-order-create-submit')).toBeDisabled()

  await page.getByPlaceholder('O que o cliente relata').fill('Display oscila')
  await page
    .getByPlaceholder('Estado físico, danos, lacres, embalagem')
    .fill('Riscos leves')
  await page.getByTestId('service-order-create-more').click()
  await page.getByPlaceholder('O que o cliente relata').focus()
  await page.keyboard.press('Control+Enter')

  await expect(page.getByTestId('service-order-create-status')).toContainText(
    'OS-2026-000006',
  )
  expect(creates).toHaveLength(1)
  expect(creates[0]).toMatchObject({
    customerId: 10,
    assetId: 20,
    claimedDefect: 'Display oscila',
    intakeCondition: 'Riscos leves',
  })
  await expect(search).toBeFocused()
  await expect(search).toHaveValue('')
  await expect(dialog).toContainText('Laticínios Coxilha Branca')

  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(page).toHaveURL(/\/dashboard\/service-orders$/)
})

test('Nova OS at 390: the window fills the phone without horizontal scroll', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await signedInAsAdmin(page)
  await mockNovaOs(page)

  await page.goto('/dashboard/service-orders')
  await page.getByTestId('new-service-order').first().click()
  await page.getByTestId('intake-instrument-search').fill('LCB-BAL')
  await expect(page.getByTestId('intake-instrument-option')).toHaveCount(2)
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)
  await page.screenshot({ path: testInfo.outputPath('nova-os-390.png') })
})

test('Registrar solicitação: the lab logs a phone or e-mail request and lands on it', async ({
  page,
}, testInfo) => {
  await signedInAsAdmin(page)
  const posted: Array<Record<string, unknown>> = []
  await routeJson(page, '**/api/calibration-requests?*', { body: emptyPage })
  await routeJson(page, '**/api/customers?*', {
    body: {
      data: [
        {
          id: 10,
          name: 'Laticínios Coxilha Branca',
          tradeName: null,
          identifiers: [
            {
              id: 1,
              scheme: 'BR_CNPJ',
              value: '12345678000190',
              display: '12.345.678/0001-90',
              issuingCountry: 'BR',
              isPrimary: true,
              validationState: 'valid',
              verification: null,
            },
          ],
          email: 'qualidade@coxilha.test',
          phone: null,
          compliance: null,
        },
      ],
      pagination: { page: 1, limit: 100, total: 1, totalPages: 1 },
    },
  })
  await routeJson(page, '**/api/assets?*', {
    body: {
      data: [
        {
          id: 30,
          name: 'Balança Filizola BP-15',
          tag: 'LCB-BAL-030',
          status: 'ACTIVE',
          nextCalibrationDate: '2026-01-01',
        },
        {
          id: 31,
          name: 'Manômetro Ashcroft',
          tag: 'LCB-MAN-003',
          status: 'ACTIVE',
          nextCalibrationDate: '2026-01-02',
        },
        {
          id: 32,
          name: 'Pipeta 5 mL',
          tag: 'LCB-VID-002',
          status: 'ACTIVE',
          nextCalibrationDate: '2099-01-01',
        },
      ],
      pagination: { page: 1, limit: 100, total: 3, totalPages: 1 },
    },
  })
  await page.route('**/api/calibration-requests', async (route) => {
    if (route.request().method() !== 'POST') return route.abort()
    posted.push(route.request().postDataJSON())
    await route.fulfill({
      status: 201,
      json: { id: 77, publicId: REQUEST_77, status: 'PENDING' },
    })
  })
  await routeJson(page, `**/api/calibration-requests/${REQUEST_77}`, {
    body: {
      id: 77,
      publicId: REQUEST_77,
      status: 'PENDING',
      channel: 'email',
      observations: 'Pedido da Joana',
      internalNotes: null,
      requestedDueDate: null,
      deliveryMethod: 'dropoff',
      onsiteAddress: null,
      preferredVisitDate: null,
      submittedAt: '2026-12-14T12:00:00.000Z',
      reviewedAt: null,
      approvedAt: null,
      rejectedAt: null,
      rejectionReason: null,
      convertedAt: null,
      customerId: 10,
      customerName: 'Laticínios Coxilha Branca',
      submittedBy: 'user-1',
      submittedByName: 'Técnico Laboratório',
      reviewedBy: null,
      reviewedByName: null,
      approvedBy: null,
      approvedByName: null,
      rejectedBy: null,
      rejectedByName: null,
      convertedBy: null,
      convertedByName: null,
      items: [],
    },
  })

  await page.goto('/dashboard/requests')
  await page.getByTestId('new-request').first().click()
  const dialog = page.getByTestId('request-create-dialog')
  await expect(dialog).toBeVisible()
  await expect(page.getByTestId('request-create-status')).toHaveText(
    'Falta: cliente, instrumentos',
  )

  await page.getByTestId('request-customer-input').fill('Latic')
  await page.getByRole('option', { name: /Laticínios Coxilha Branca/ }).click()
  await dialog.getByRole('button', { name: 'Adicionar os 2' }).click()
  await expect(page.getByTestId('request-selected-instrument')).toHaveCount(2)

  await page.getByTestId('request-channel-pill').click()
  await page.getByRole('option', { name: 'Por e-mail' }).click()
  await dialog
    .getByPlaceholder('Quem pediu, o que pediu, prazo combinado')
    .fill('Pedido da Joana')
  await page.screenshot({ path: testInfo.outputPath('request-composer.png') })
  await page.keyboard.press('Control+Enter')

  await expect.poll(() => posted.length).toBe(1)
  expect(posted[0]).toMatchObject({
    customerId: 10,
    assetIds: [30, 31],
    channel: 'email',
    observations: 'Pedido da Joana',
    deliveryMethod: 'dropoff',
  })
  await expect(page).toHaveURL(new RegExp(`/dashboard/requests/${REQUEST_77}`))
})

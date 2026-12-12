import { expect, test, type Page } from '@playwright/test'
import {
  labOrganization,
  mockDashboardOrganizations,
  mockLabSession,
  mockNotifications,
} from './helpers'

// Pronto para faturar (spec §3.6) against a mocked API: two tabs with counts,
// the one-customer selection of a consolidated document, the request it sends
// and the document the server answers with. The calibrations tab lists what
// eligible-jobs returns: the API already leaves out a service order's
// calibrations, so the page neither filters nor warns about them. No request reaches a real server:
// the one write is answered here, anything else unmocked is aborted.

function order(
  id: number,
  readinessStatus: 'READY' | 'BLOCKED' | 'SENT',
  amountCents: number,
) {
  return {
    serviceOrderId: id,
    serviceOrderNumber: `OS-2026-${String(id).padStart(4, '0')}`,
    customer: { id: 1, name: 'Marte Indústria' },
    unit: { id: 1, name: 'Matriz' },
    amountCents,
    currency: 'BRL',
    completedAt: '2026-12-01T10:00:00.000Z',
    certificateRefs: [],
    readinessStatus,
    blockers:
      readinessStatus === 'BLOCKED'
        ? [
            {
              code: 'CUSTOMER_TAX_ID_MISSING',
              label: 'CNPJ ausente',
              owner: 'ADMIN',
              fixAction: 'Cadastre o CNPJ',
              scope: 'CUSTOMER',
            },
          ]
        : [],
    lines: [],
    warnings: [],
    existingBillingDocumentId: null,
  }
}

function eligibleJob(id: number, customer: 'marte' | 'venus') {
  return {
    id,
    jobId: `CAL-2026-${String(id).padStart(4, '0')}`,
    customerId: customer === 'marte' ? 1 : 2,
    customerName:
      customer === 'marte' ? 'Marte Indústria' : 'Vênus Metalúrgica',
    unitId: 1,
    unitName: 'Matriz',
    serviceId: 1,
    serviceName: 'Calibração dimensional',
    servicePrice: 250,
    currency: 'BRL',
    approvedAt: `2026-12-0${id}T10:00:00.000Z`,
    priceCents: 25_000,
    paymentTermDays: 30,
    snapshotId: id,
  }
}

async function mockBillingApi(page: Page) {
  const state = { billed: new Set<number>() }
  const writes: unknown[] = []

  await page.route('**/api/finance/access', (route) =>
    route.fulfill({
      json: {
        canReadFinancial: true,
        canManageFinancial: true,
        canExportFinancial: true,
        role: 'admin',
      },
    }),
  )
  await page.route('**/api/finance/billing-readiness*', (route) =>
    route.fulfill({
      json: {
        billing: { integrationState: 'connected' },
        summary: { ready: 1, blocked: 1, billed: 0, sent: 1 },
        data: [
          order(11, 'READY', 120_000),
          order(12, 'BLOCKED', 40_000),
          order(13, 'SENT', 300_000),
        ],
      },
    }),
  )
  await page.route('**/api/finance/documents/eligible-jobs*', (route) =>
    route.fulfill({
      json: {
        data: [
          eligibleJob(1, 'marte'),
          eligibleJob(2, 'marte'),
          eligibleJob(3, 'venus'),
        ].filter((job) => !state.billed.has(job.id)),
      },
    }),
  )
  await page.route('**/api/finance/documents', async (route) => {
    if (route.request().method() !== 'POST') return route.abort()
    const body: unknown = route.request().postDataJSON()
    writes.push(body)
    for (const id of [1, 2]) state.billed.add(id)
    await route.fulfill({
      status: 201,
      json: {
        data: {
          id: 77,
          publicId: 'doc-pub-77',
          organizationId: 'lab-1',
          customerId: 1,
          unitId: 1,
          documentNumber: 'FAT-2026-0042',
          status: 'DRAFT',
          dueDate: '2027-01-10T00:00:00.000Z',
          currency: 'BRL',
          subtotalCents: 50_000,
          discountCents: 0,
          totalCents: 50_000,
          createdAt: '2026-12-11T10:00:00.000Z',
          updatedAt: '2026-12-11T10:00:00.000Z',
        },
      },
    })
  })
  return writes
}

async function mockShell(page: Page) {
  // Registered first, so it runs last (Playwright runs the newest match
  // first): anything not answered below is aborted.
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

test.describe('billing readiness', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('two tabs with counts; one customer per consolidated document; the server’s document', async ({
    page,
  }, testInfo) => {
    await mockShell(page)
    const writes = await mockBillingApi(page)
    // The eligible-jobs GET writes price snapshots on the server: it may run
    // only once someone opens the calibrations tab.
    let eligibleRequests = 0
    page.on('request', (request) => {
      if (request.url().includes('/api/finance/documents/eligible-jobs')) {
        eligibleRequests += 1
      }
    })

    await page.goto('/dashboard/finance/billing-readiness')
    // The first paint of a cold preview build can take a while under load.
    await expect(
      page.getByRole('heading', { name: 'Pronto para faturar' }),
    ).toBeVisible({ timeout: 15_000 })
    // Orders: ready + blocked wait; the sent one does not count.
    await expect(
      page.getByRole('tab', { name: /Ordens de serviço\s*2/ }),
    ).toBeVisible()
    await expect(page.getByText(/em 1 ordem pronta/)).toBeVisible()
    await expect(
      page.getByRole('tab', { name: 'Calibrações avulsas', exact: true }),
    ).toBeVisible()
    expect(eligibleRequests).toBe(0)
    await page.screenshot({ path: testInfo.outputPath('billing-orders.png') })

    await page.getByRole('tab', { name: /Calibrações avulsas/ }).click()
    await expect(page).toHaveURL(/tab=calibracoes/)
    await expect(
      page.getByRole('tab', { name: /Calibrações avulsas\s*3/ }),
    ).toBeVisible()
    const rowOf = (code: string) =>
      page.locator('main table tbody tr').filter({ hasText: code })
    await expect(rowOf('CAL-2026-0001')).toBeVisible()
    // Three rows, below the API limit: the total is the whole standalone work.
    await expect(page.locator('[data-slot="page-meta"]')).toHaveText(
      /750,00\s+a faturar$/,
    )

    // A select-all over two customers selects nothing and says why.
    await page.getByRole('checkbox', { name: 'Selecionar todos' }).click()
    await expect(
      page.getByRole('status').filter({ hasText: 'um só cliente' }),
    ).toBeVisible()

    await rowOf('CAL-2026-0001').getByRole('checkbox').click()
    await expect(rowOf('CAL-2026-0003').getByRole('checkbox')).toBeDisabled()
    await rowOf('CAL-2026-0002').getByRole('checkbox').click()
    await expect(page.getByText(/Só Marte Indústria · Matriz/)).toBeVisible()
    await page.screenshot({
      path: testInfo.outputPath('billing-selection.png'),
    })

    await page.getByRole('button', { name: /Faturar juntas \(2\)/ }).click()
    const dialog = page.getByRole('alertdialog')
    await expect(dialog).toContainText(
      'reúne 2 calibrações de Marte Indústria · Matriz',
    )
    await expect(dialog).not.toContainText('ordem de serviço')
    await dialog
      .getByRole('button', { name: 'Criar cobrança consolidada' })
      .click()

    await expect(
      page.getByText('Documento de cobrança criado para Marte Indústria'),
    ).toBeVisible()
    expect(writes).toEqual([{ mode: 'consolidated', jobIds: [1, 2] }])
    await expect(page.getByText('FAT-2026-0042')).toBeVisible()
    await expect(
      page.getByRole('link', { name: 'Abrir documento' }),
    ).toHaveAttribute('href', '/dashboard/finance/documents/doc-pub-77')
    // The billed jobs leave once the server lists the rest.
    await expect(rowOf('CAL-2026-0001')).toHaveCount(0)
    await expect(
      page.getByRole('tab', { name: /Calibrações avulsas\s*1/ }),
    ).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath('billing-created.png') })
  })

  test('Enviar lists every line the order’s document charges and the quote-repeats-calibration warning before anything is sent', async ({
    page,
  }, testInfo) => {
    await mockShell(page)
    await mockBillingApi(page)
    const warning =
      'Confira: o orçamento pode já incluir a calibração CAL-2026-0021 (item "Calibração do manômetro"), que a OS também cobra.'
    const ready = {
      ...order(11, 'READY', 135_000),
      lines: [
        {
          kind: 'own',
          description: 'Calibração do manômetro',
          jobNumber: null,
          quantity: 1,
          unitPriceCents: 85_000,
          totalCents: 85_000,
          currency: 'BRL',
        },
        {
          kind: 'calibration',
          description: 'Calibração de pressão',
          jobNumber: 'CAL-2026-0021',
          quantity: 1,
          unitPriceCents: 50_000,
          totalCents: 50_000,
          currency: 'BRL',
        },
      ],
      warnings: [{ code: 'QUOTE_MAY_INCLUDE_CALIBRATION', label: warning }],
    }
    // Newer than mockBillingApi's route, so it answers first.
    await page.route('**/api/finance/billing-readiness*', (route) =>
      route.fulfill({
        json: {
          billing: { integrationState: 'connected' },
          summary: { ready: 1, blocked: 0, billed: 0, sent: 0 },
          data: [ready],
        },
      }),
    )
    let sends = 0
    page.on('request', (request) => {
      if (request.url().includes('/api/finance/billing-readiness/send')) {
        sends += 1
      }
    })

    await page.goto('/dashboard/finance/billing-readiness')
    const row = page.locator('main table tbody tr').filter({
      hasText: 'OS-2026-0011',
    })
    // The warning reads on the row; the order stays ready to send.
    await expect(row).toContainText('Confira: o orçamento pode já incluir', {
      timeout: 15_000,
    })
    await row.getByRole('button', { name: 'Enviar' }).click()

    const dialog = page.getByRole('alertdialog')
    const items = dialog
      .getByRole('list', { name: 'Itens da cobrança' })
      .getByRole('listitem')
    await expect(items).toHaveCount(2)
    await expect(items.nth(0)).toContainText('Calibração do manômetro')
    await expect(items.nth(0)).toContainText('850,00')
    await expect(items.nth(1)).toContainText('CAL-2026-0021')
    await expect(items.nth(1)).toContainText('500,00')
    await expect(dialog).toContainText(warning)
    await page.screenshot({
      path: testInfo.outputPath('billing-send-review.png'),
    })
    await dialog.getByRole('button', { name: 'Cancelar' }).click()
    await expect(dialog).toBeHidden()
    expect(sends).toBe(0)
  })

  test('phone: stacked rows with a selection per customer', async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await mockShell(page)
    await mockBillingApi(page)

    await page.goto('/dashboard/finance/billing-readiness?tab=calibracoes')
    await expect(
      page.getByRole('heading', { name: 'Pronto para faturar' }),
    ).toBeVisible({ timeout: 15_000 })
    const list = page.getByRole('list', { name: 'Calibrações', exact: true })
    await expect(list.getByRole('listitem')).toHaveCount(3)
    await list
      .getByRole('checkbox', { name: 'Selecionar CAL-2026-0001' })
      .click()
    await expect(
      list.getByRole('checkbox', { name: 'Selecionar CAL-2026-0003' }),
    ).toBeDisabled()
    await page.screenshot({
      path: testInfo.outputPath('billing-phone.png'),
      fullPage: true,
    })
  })
})

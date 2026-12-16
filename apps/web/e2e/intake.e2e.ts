import { expect, test, type Page } from '@playwright/test'
import { fixturePublicId } from '@calibra-facil/contracts/fixtures'
import {
  labOrganization,
  mockDashboardOrganizations,
  mockLabSession,
  mockNotifications,
} from './helpers'

const REQUEST_31 = fixturePublicId(31)

const pageOf = (rows: unknown[]) => ({
  data: rows,
  pagination: { page: 1, limit: 100, total: rows.length, totalPages: 1 },
})

function requestRow(id: number, status: string, submittedAt: string) {
  return {
    id,
    publicId: fixturePublicId(id),
    status,
    observations: null,
    requestedDueDate: null,
    submittedAt,
    reviewedAt: null,
    approvedAt: null,
    rejectedAt: null,
    convertedAt: null,
    customerId: 1,
    customerName: 'Marte Indústria',
    submittedByName: 'Ana Compras',
    itemCount: 1,
  }
}

function orderRow(publicId: string, status: string) {
  return {
    id: 187,
    publicId,
    serviceOrderNumber: 'OS-2026-0187',
    customerName: 'Vênus Metalúrgica',
    assetName: 'Manômetro 0–10 bar',
    assetSerialNumber: 'MN-221',
    status,
    statusLabel: 'Aberta',
    priority: 'normal',
    responsibleTechnicianName: 'Tina Técnica',
    openedAt: '2026-12-01T10:00:00.000Z',
    quotedAt: null,
    approvedAt: null,
    totalApprovedCents: 0,
    totalQuotedCents: 0,
    unitName: null,
  }
}

function requestDetail(status: string) {
  return {
    id: 31,
    publicId: REQUEST_31,
    status,
    observations: 'Precisamos até o fim do mês.',
    internalNotes: 'confirmar faixa',
    requestedDueDate: null,
    deliveryMethod: 'dropoff',
    onsiteAddress: null,
    preferredVisitDate: null,
    submittedAt: '2026-12-03T10:00:00.000Z',
    reviewedAt: null,
    approvedAt: status === 'APPROVED' ? '2026-12-10T12:00:00.000Z' : null,
    rejectedAt: null,
    rejectionReason: null,
    convertedAt: null,
    customerId: 1,
    customerName: 'Marte Indústria',
    submittedBy: 'u-portal',
    submittedByName: 'Ana Compras',
    reviewedBy: null,
    reviewedByName: null,
    approvedBy: status === 'APPROVED' ? 'user-1' : null,
    approvedByName: status === 'APPROVED' ? 'Técnico Laboratório' : null,
    rejectedBy: null,
    rejectedByName: null,
    convertedBy: null,
    convertedByName: null,
    items: [
      {
        id: 1,
        assetId: 10,
        assetName: 'Paquímetro 150 mm',
        assetTag: 'PAQ-0042',
        assetSerialNumber: 'S-0042',
        assetManufacturer: 'Mitutoyo',
        assetModel: null,
        assetTypeId: 7,
        assetTypeName: 'Paquímetro',
        convertedJobId: null,
        convertedJobCode: null,
        convertedJobStatus: null,
        convertedServiceName: null,
      },
    ],
  }
}

async function mockIntakeApi(
  page: Page,
  options: { pendingTotal?: number } = {},
) {
  const state = { requestStatus: 'PENDING' }
  const writes: Array<{ path: string; body: unknown }> = []

  await page.route('**/api/calibration-requests?*', async (route) => {
    const status = new URL(route.request().url()).searchParams.get('status')
    const rows = [
      ...(status === state.requestStatus
        ? [requestRow(31, state.requestStatus, '2026-12-03T10:00:00.000Z')]
        : []),
      ...(status === 'PENDING'
        ? [requestRow(32, 'PENDING', '2026-12-08T10:00:00.000Z')]
        : []),
    ]
    const body = pageOf(rows)
    if (status === 'PENDING' && options.pendingTotal !== undefined) {
      body.pagination.total = options.pendingTotal
    }
    await route.fulfill({ json: body })
  })
  await page.route('**/api/service-orders?*', async (route) => {
    const status = new URL(route.request().url()).searchParams.get('status')
    await route.fulfill({
      json: pageOf(
        status === 'opened' ? [orderRow('so-pub-187', 'opened')] : [],
      ),
    })
  })
  await page.route(
    `**/api/calibration-requests/${REQUEST_31}`,
    async (route) => {
      await route.fulfill({ json: requestDetail(state.requestStatus) })
    },
  )
  await page.route('**/api/services?*', async (route) => {
    await route.fulfill({
      json: {
        data: [
          {
            id: 100,
            name: 'Calibração de paquímetro',
            assetTypeId: 7,
            methodId: 5,
            methodStatus: 'PUBLISHED',
          },
        ],
        pagination: { page: 1, limit: 100, total: 1, totalPages: 1 },
      },
    })
  })
  await page.route(
    `**/api/calibration-requests/${REQUEST_31}/approve`,
    async (route) => {
      writes.push({
        path: 'approve',
        body: route.request().postDataJSON(),
      })
      state.requestStatus = 'APPROVED'
      await route.fulfill({ json: { success: true } })
    },
  )
  await page.route(
    `**/api/calibration-requests/${REQUEST_31}/convert`,
    async (route) => {
      writes.push({
        path: 'convert',
        body: route.request().postDataJSON(),
      })
      await route.fulfill({
        status: 422,
        json: { error: 'Serviço sem método publicado' },
      })
    },
  )
  return writes
}

test('Entrada: lanes, keyboard selection and approve-then-convert with a failed conversion', async ({
  page,
}, testInfo) => {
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
  const writes = await mockIntakeApi(page)

  await page.goto('/dashboard/intake')
  await expect(page.getByRole('heading', { name: 'Entrada' })).toBeVisible()
  const list = page.getByRole('listbox', { name: /Entrada · Triagem/ })
  await expect(list.getByRole('option')).toHaveCount(3)
  await expect(list.getByRole('option').first()).toContainText('OS-2026-0187')
  await expect(
    page.getByRole('button', { name: /Triagem\s*3/ }).first(),
  ).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('intake-triage.png') })

  await list.getByRole('option').first().focus()
  await page.keyboard.press('j')
  await expect(page).toHaveURL(new RegExp(`item=sol-${REQUEST_31}`))
  await expect(
    page.getByRole('button', { name: 'Aprovar e converter' }),
  ).toBeEnabled()

  await page.getByRole('button', { name: 'Aprovar e converter' }).click()
  const dialog = page.getByRole('alertdialog')
  await expect(dialog).toContainText('1 calibração será criada')
  await dialog.getByRole('button', { name: 'Aprovar e converter' }).click()

  await expect(
    page.getByRole('heading', { name: 'Aprovada, mas a conversão falhou' }),
  ).toBeVisible()
  await expect(
    page
      .getByRole('region', { name: 'Registro selecionado' })
      .getByText('Aprovada, mas a conversão falhou'),
  ).toBeVisible()
  await expect(page.getByText('Agora em “Pronto para a bancada”')).toBeVisible()
  expect(writes.map((write) => write.path)).toEqual(['approve', 'convert'])
  expect(writes[0]?.body).toMatchObject({ internalNotes: 'confirmar faixa' })
  expect(writes[1]?.body).toMatchObject({
    items: [{ itemId: 1, serviceId: 100 }],
  })
  await page.screenshot({
    path: testInfo.outputPath('intake-partial-failure.png'),
  })
})

async function openIntakeAsAdmin(
  page: Page,
  options: { pendingTotal?: number } = {},
) {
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
  return mockIntakeApi(page, options)
}

test('Entrada: a state that holds more than the lane read says so at the top of the lane', async ({
  page,
}, testInfo) => {
  await openIntakeAsAdmin(page, { pendingTotal: 230 })
  await page.goto('/dashboard/intake')
  const list = page.getByRole('listbox', { name: /Entrada · Triagem/ })
  await expect(list.getByRole('option')).toHaveCount(3)

  const note = page.getByText('As mais antigas podem estar ocultas')
  await expect(note).toBeVisible()
  await expect(
    page.getByText(/Mostrando as 2 mais recentes de 230 solicitações em “/),
  ).toBeVisible()
  const link = page.getByRole('link', { name: 'Ver todas em Solicitações' })
  await expect(link).toHaveAttribute(
    'href',
    /\/dashboard\/requests\?status=PENDING/,
  )
  const noteBox = await note.boundingBox()
  const firstRow = await list.getByRole('option').first().boundingBox()
  expect(noteBox && firstRow && noteBox.y < firstRow.y).toBe(true)
  await page.screenshot({ path: testInfo.outputPath('intake-overflow.png') })
})

test('Entrada at 390: the selected request opens full width with the notes across the plate', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openIntakeAsAdmin(page)
  await page.goto(`/dashboard/intake?item=sol-${REQUEST_31}`)
  await expect(page.getByText('Precisamos até o fim do mês.')).toBeVisible()
  const notes = page.getByText('Precisamos até o fim do mês.')
  const box = await notes.boundingBox()
  expect(box && box.width > 200).toBe(true)
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)
  await page.screenshot({
    path: testInfo.outputPath('intake-detail-390.png'),
    fullPage: true,
  })
})

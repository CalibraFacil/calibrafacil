import { expect, test, type Page } from '@playwright/test'
import {
  labOrganization,
  mockDashboardOrganizations,
  mockLabSession,
  mockNotifications,
} from './helpers'

const SHOTS = process.env.CATALOG_SHOTS_DIR

const SCALE_TYPE = {
  id: 1,
  name: 'Balança Digital',
  slug: 'balanca-digital',
  description: 'Balanças analíticas, de precisão e semi-analíticas',
  definition: [
    {
      key: 'capacity',
      label: 'Capacidade Máxima',
      type: 'number',
      unit: 'g',
      required: true,
    },
    {
      key: 'resolution',
      label: 'Resolução (d)',
      type: 'number',
      unit: 'g',
      required: true,
    },
    {
      key: 'accuracyClass',
      label: 'Classe de exatidão',
      type: 'select',
      options: ['I', 'II', 'III', 'IIII'],
      required: false,
    },
    {
      key: 'verificationScaleInterval',
      label: 'Divisão de verificação (e)',
      type: 'number',
      unit: 'g',
      required: false,
    },
    {
      key: 'minimumCapacity',
      label: 'Carga mínima (Min)',
      type: 'number',
      unit: 'g',
      required: false,
    },
    {
      key: 'verificationScaleIntervals',
      label: 'Número de divisões (n)',
      type: 'number',
      required: false,
    },
    { key: 'portaria', label: 'Portaria', type: 'text', required: false },
  ],
}

const CUSTOMER = {
  id: 10,
  name: 'Mercado Central Ltda',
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
  email: null,
  phone: null,
  address: null,
  compliance: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}

const SKY_LED = {
  key: 'm:m-upx-skyled',
  kind: 'model',
  modelId: 'm-upx-skyled',
  brand: 'UPX',
  manufacturer: null,
  model: 'SKY LED',
  family: false,
  part: 'instrument',
  approval: {
    name: 'Portaria Inmetro 421/2026',
    number: 421,
    year: 2026,
    status: 'em_vigor',
    pdfUrl: 'http://sistema-sil.inmetro.gov.br/pam/PAM008838.pdf',
  },
  plate: {
    classes: ['III'],
    max: { from: 6, to: 30, unit: 'kg' },
    e: { from: 2, unit: 'g' },
    dEqualsE: true,
    minLoad: '20.e',
  },
  verified: true,
  match: 'exact',
  brandApprox: false,
  approvalMatched: false,
}

const VTX_FAMILY = {
  ...SKY_LED,
  key: 'm:m-mettlertoledo-vtxxxx',
  modelId: 'm-mettlertoledo-vtxxxx',
  brand: 'Mettler Toledo',
  manufacturer: 'Mettler-Toledo Indústria e Comércio Ltda',
  model: 'VTX-xxx',
  family: true,
  typedModel: 'VTX-120',
  match: 'family',
  approval: {
    name: 'Portaria Inmetro 424/2026',
    number: 424,
    year: 2026,
    status: 'em_vigor',
    pdfUrl: 'http://sistema-sil.inmetro.gov.br/pam/PAM008700.pdf',
  },
  plate: {
    classes: ['III'],
    max: { from: 50000, to: 250000, unit: 'kg' },
    e: { from: 5, unit: 'kg' },
    dEqualsE: true,
    minLoad: '20.e',
    n: { to: 10000, unit: '' },
  },
}

const UPX_BRAND = {
  ...SKY_LED,
  key: 'b:b-upx',
  kind: 'brand',
  modelId: null,
  model: null,
  approval: null,
  plate: null,
  match: 'brand_only',
}

type Write = { path: string; body: Record<string, unknown> }

async function openAsAdmin(page: Page) {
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
  const writes: Write[] = []
  await page.route('**/api/asset-types*', (route) =>
    route.fulfill({ json: { data: [SCALE_TYPE] } }),
  )
  await page.route('**/api/customers?*', (route) =>
    route.fulfill({
      json: {
        data: [CUSTOMER],
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
      },
    }),
  )
  await page.route('**/api/legal-metrology-regulations*', (route) =>
    route.fulfill({ json: { data: [] } }),
  )
  await page.route('**/api/instrument-catalog/search?*', (route) => {
    const q = new URL(route.request().url()).searchParams.get('q') ?? ''
    const data = /vtx/i.test(q)
      ? [VTX_FAMILY]
      : /upx|sky/i.test(q)
        ? [SKY_LED, UPX_BRAND]
        : []
    return route.fulfill({ json: { data } })
  })
  await page.route('**/api/assets', async (route) => {
    if (route.request().method() !== 'POST') return route.abort()
    writes.push({ path: 'create', body: route.request().postDataJSON() })
    return route.fulfill({ status: 500, json: { error: 'parado no teste' } })
  })
  return writes
}

async function chooseScaleAndCustomer(page: Page) {
  await page.locator('#assetType').fill('Balança')
  await page.getByRole('option', { name: 'Balança Digital' }).click()
  await page.locator('#customer').fill('Mercado')
  await page.getByRole('option', { name: /Mercado Central/ }).click()
}

async function chooseBaseUnit(page: Page, unit: string) {
  await page.locator('#baseMeasurementUnit').click()
  await page.getByRole('option', { name: unit, exact: true }).click()
}

test('the catalog fills manufacturer and model, and the plate only with "Usar"', async ({
  page,
}, testInfo) => {
  test.setTimeout(60_000)
  await page.setViewportSize({ width: 1440, height: 1100 })
  const writes = await openAsAdmin(page)
  await page.goto('/dashboard/assets/new')
  await chooseScaleAndCustomer(page)

  const picker = page.locator('#catalogModel')
  await picker.fill('upx sky')
  const row = page.getByRole('option', { name: /UPX · SKY LED/ })
  await expect(row).toContainText('Portaria Inmetro 421/2026')
  await expect(row.getByRole('link', { name: 'PDF' })).toHaveAttribute(
    'href',
    'http://sistema-sil.inmetro.gov.br/pam/PAM008838.pdf',
  )
  await expect(page.getByRole('option').last()).toContainText('Outro')
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/picker-1440.png` })
  await page.screenshot({ path: testInfo.outputPath('picker.png') })
  await row.click()

  await expect(page.locator('#manufacturer')).toHaveValue('UPX')
  await expect(page.locator('#model')).toHaveValue('SKY LED')
  const suggestions = page.getByRole('region', {
    name: 'Sugestões da aprovação do modelo',
  })
  await expect(suggestions).toContainText('Portaria Inmetro 421/2026')
  await expect(suggestions).toContainText('6 kg a 30 kg')
  await expect(page.locator('#spec-portaria')).toHaveValue('')
  await expect(suggestions.getByText('Confira na placa').first()).toBeVisible()

  await suggestions
    .getByRole('button', {
      name: 'Usar Aprovação do modelo: Portaria Inmetro 421/2026',
    })
    .click()
  await expect(page.locator('#spec-portaria')).toHaveValue(
    'Portaria Inmetro 421/2026',
  )
  await suggestions
    .getByRole('button', { name: /^Usar Classe de exatidão/ })
    .click()
  await expect(suggestions.getByText('Em uso')).toHaveCount(2)
  await suggestions.scrollIntoViewIfNeeded()
  if (SHOTS) {
    await suggestions.screenshot({ path: `${SHOTS}/suggestions-1440.png` })
  }

  await chooseBaseUnit(page, 'kg')
  await page.locator('#name').fill('Balança do caixa 3')
  await page.locator('#tag').fill('BAL-0031')
  await page.locator('#serialNumber').fill('SKY-99812')
  await page.locator('#capacity').or(page.locator('#spec-capacity')).fill('30')
  await page
    .locator('#resolution')
    .or(page.locator('#spec-resolution'))
    .fill('0.002')
  await page.getByRole('button', { name: 'Criar instrumento' }).click()
  await expect.poll(() => writes.length).toBe(1)
  expect(writes[0]?.body).toMatchObject({
    manufacturer: 'UPX',
    model: 'SKY LED',
    modelId: 'm-upx-skyled',
    specifications: {
      portaria: 'Portaria Inmetro 421/2026',
      accuracyClass: 'III',
    },
  })
})

test('a family keeps the member typed and never turns its range into a number', async ({
  page,
}) => {
  await openAsAdmin(page)
  await page.goto('/dashboard/assets/new')
  await chooseScaleAndCustomer(page)
  await page.locator('#catalogModel').fill('mettler vtx-120')
  await page.getByRole('option', { name: /Mettler Toledo · VTX…/ }).click()
  await expect(page.locator('#model')).toHaveValue('VTX-120')
  const suggestions = page.getByRole('region', {
    name: 'Sugestões da aprovação do modelo',
  })
  await expect(suggestions).toContainText('50.000 kg a 250.000 kg')
  await expect(
    suggestions.getByRole('button', { name: /^Usar Capacidade/ }),
  ).toHaveCount(0)
  await expect(
    suggestions.getByRole('button', { name: /^Usar Classe de exatidão/ }),
  ).toBeVisible()
})

test('"Outro" keeps the typed text and links no model', async ({ page }) => {
  const writes = await openAsAdmin(page)
  await page.goto('/dashboard/assets/new')
  await chooseScaleAndCustomer(page)
  await page.locator('#catalogModel').fill('marca nenhuma')
  await expect(page.getByText('Nada no catálogo com esse nome')).toBeVisible()
  await page.getByRole('option', { name: /Outro/ }).click()
  await page.locator('#manufacturer').fill('Balanças do Sul')
  await page.locator('#model').fill('BS-15')
  await chooseBaseUnit(page, 'kg')
  await page.locator('#name').fill('Balança da padaria')
  await page.locator('#tag').fill('BAL-0032')
  await page.locator('#serialNumber').fill('BS-1')
  await page.locator('#capacity').or(page.locator('#spec-capacity')).fill('15')
  await page
    .locator('#resolution')
    .or(page.locator('#spec-resolution'))
    .fill('0.005')
  await page.getByRole('button', { name: 'Criar instrumento' }).click()
  await expect.poll(() => writes.length).toBe(1)
  expect(writes[0]?.body).toMatchObject({
    manufacturer: 'Balanças do Sul',
    model: 'BS-15',
  })
  expect(writes[0]?.body).not.toHaveProperty('modelId')
})

test('the asset form at 390 keeps the picker and the suggestions within the screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 1400 })
  await openAsAdmin(page)
  await page.goto('/dashboard/assets/new')
  await chooseScaleAndCustomer(page)
  await page.locator('#catalogModel').fill('upx sky')
  await expect(
    page.getByRole('option', { name: /UPX · SKY LED/ }),
  ).toBeVisible()
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/picker-390.png` })
  await page.getByRole('option', { name: /UPX · SKY LED/ }).click()
  const suggestions = page.getByRole('region', {
    name: 'Sugestões da aprovação do modelo',
  })
  await suggestions.scrollIntoViewIfNeeded()
  const box = await suggestions.boundingBox()
  expect(box && box.x + box.width).toBeLessThanOrEqual(390)
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/suggestions-390.png` })
  const scrollWidth = await page.evaluate(
    () => document.documentElement.scrollWidth,
  )
  expect(scrollWidth).toBeLessThanOrEqual(390)
})

test('the review queue lists pending models and records a decision', async ({
  page,
}) => {
  await openAsAdmin(page)
  const decisions: Record<string, unknown>[] = []
  await page.route('**/api/instrument-catalog/review', (route) =>
    route.fulfill({
      json: {
        syncEnabled: true,
        canDecide: true,
        lastRun: {
          startedAt: '2026-12-14T02:00:00.000Z',
          finishedAt: '2026-12-14T02:04:00.000Z',
          outcome: 'ok',
          actsNew: 3,
          modelsNew: 2,
        },
        pending: [
          {
            id: 'm-inove-inpscxxxxid12b40',
            brand: 'Inove',
            model: 'INPSC-XXXX-ID-12B 4.0',
            family: true,
            part: 'instrument',
            assetTypeSlugs: ['balanca-digital'],
            approval: {
              name: 'Portaria Inmetro 530/2026',
              number: 530,
              year: 2026,
              status: 'em_vigor',
              pdfUrl: 'http://sistema-sil.inmetro.gov.br/pam/PAM008894.pdf',
              ementa:
                'Aprovar os modelos da família INPSC-XXXX-ID-12B 4.0, de instrumentos de pesagem não automáticos, classe de exatidão III, marca INOVE',
            },
            createdAt: '2026-12-14T02:04:00.000Z',
          },
          {
            id: 'm-upx-tendalxxxx',
            brand: 'UPX',
            model: 'Tendal X xxx',
            family: true,
            part: 'instrument',
            assetTypeSlugs: ['balanca-digital'],
            approval: {
              name: 'Portaria Inmetro 475/2026',
              number: 475,
              year: 2026,
              status: 'em_vigor',
              pdfUrl: 'http://sistema-sil.inmetro.gov.br/pam/PAM008867.pdf',
              ementa:
                'Aprovar os modelos da família Tendal X xxx, de instrumentos de pesagem não automáticos, classe de exatidão III, marca UPX',
            },
            createdAt: '2026-12-14T02:04:00.000Z',
          },
        ],
        counts: { brands: 30, models: 35, approvals: 18, pending: 2 },
      },
    }),
  )
  await page.route('**/api/instrument-catalog/review/decisions', (route) => {
    decisions.push(route.request().postDataJSON())
    return route.fulfill({ json: { changed: 1 } })
  })
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/dashboard/settings/instrument-catalog')
  await expect(
    page.getByRole('heading', { name: 'Fabricantes e modelos' }),
  ).toBeVisible()
  const rows = page.getByTestId('pending-model')
  await expect(rows).toHaveCount(2)
  await expect(rows.first()).toContainText('Portaria Inmetro 530/2026')
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/review-1440.png` })
  await rows.first().getByRole('button', { name: 'Aceitar' }).click()
  await expect.poll(() => decisions.length).toBe(1)
  expect(decisions[0]).toEqual({
    modelIds: ['m-inove-inpscxxxxid12b40'],
    decision: 'accepted',
  })
  await page.setViewportSize({ width: 390, height: 1200 })
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/review-390.png` })
})

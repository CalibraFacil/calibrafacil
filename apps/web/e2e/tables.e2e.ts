import { expect, test, type Page } from '@playwright/test'
import {
  buildAssetRecord,
  buildAssetsListResponse,
  buildExecutableJobDetail,
  buildSimpleMethodSnapshot,
  buildStandard,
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
const STANDARD_PUBLIC_ID = fixturePublicId(1)

const SCHEMES = ['light', 'dark'] as const

const TOTAL = 142
const PAGE_SIZE = 25

function job(id: number) {
  return {
    id,
    publicId: fixturePublicId(id),
    jobId: `CAL-2026-${String(id).padStart(4, '0')}`,
    certificateName: null,
    status: id % 3 === 0 ? 'REVIEW' : 'IN_PROGRESS',
    dueDate: '2026-12-20',
    performedAt: null,
    createdAt: '2026-11-02T10:00:00.000Z',
    updatedAt: '2026-11-02T10:00:00.000Z',
    approvedAt: null,
    customerId: 1,
    customerName:
      id === 2
        ? 'Indústria Metalúrgica de Precisão e Usinagem do Vale do Rio dos Sinos Ltda'
        : 'Marte Indústria',
    assetId: id,
    assetName: `Paquímetro digital 150 mm nº ${id}`,
    assetTag: `PAQ-${String(id).padStart(4, '0')}`,
    serviceId: 1,
    serviceName: 'Calibração dimensional',
    technicianId: null,
    technicianName: id % 2 === 0 ? 'Ana Técnica' : null,
    isOverdue: false,
    daysUntilDue: 10,
  }
}

function serviceOrder(id: number) {
  return {
    id,
    publicId: `pub-${id}`,
    serviceOrderNumber: `OS-2026-${String(id).padStart(6, '0')}`,
    status: 'awaiting_tech_evaluation',
    priority: id === 1 ? 'urgent' : 'normal',
    customerName:
      id === 2
        ? 'Indústria Metalúrgica de Precisão e Usinagem do Vale do Rio dos Sinos Ltda'
        : `Cliente ${id}`,
    unitName: null,
    assetName: `Balança ${id}`,
    assetSerialNumber: `SN-${id}`,
    responsibleTechnicianName: null,
    openedAt: '2026-11-20T10:00:00.000Z',
    totalApprovedCents: id * 12_345,
    totalQuotedCents: id * 12_345,
    syncState: null,
  }
}

const LONG_NAME =
  'Indústria Metalúrgica de Precisão e Usinagem do Vale do Rio dos Sinos Ltda'

function calibrationRequest(id: number) {
  return {
    id,
    publicId: fixturePublicId(id),
    status: id % 2 === 0 ? 'UNDER_REVIEW' : 'PENDING',
    observations: null,
    requestedDueDate: id % 3 === 0 ? null : '2026-12-20',
    submittedAt: '2026-11-20T10:00:00.000Z',
    reviewedAt: null,
    approvedAt: null,
    rejectedAt: null,
    convertedAt: null,
    customerId: id,
    customerName: id === 2 ? LONG_NAME : `Cliente ${id}`,
    submittedByName: id % 2 === 0 ? 'Ana Cliente' : null,
    itemCount: id,
  }
}

function standard(id: number) {
  return buildStandard({
    id,
    publicId: fixturePublicId(id),
    name: id === 2 ? `Conjunto de massas padrão ${LONG_NAME}` : `Massa ${id}`,
    serialNumber: `SN-STD-${id}`,
    certificateNumber: `CERT-${String(id).padStart(4, '0')}`,
    daysUntilExpiry: id === 1 ? 12 : 120,
  })
}

function billingItem(id: number) {
  return {
    serviceOrderId: id,
    serviceOrderNumber: `OS-2026-${String(id).padStart(6, '0')}`,
    customer: { id, name: id === 2 ? LONG_NAME : `Cliente ${id}` },
    unit: { id: 1, name: 'Matriz' },
    amountCents: id * 12_345,
    currency: 'BRL',
    completedAt: id % 4 === 0 ? null : '2026-11-30T10:00:00.000Z',
    certificateRefs: [],
    readinessStatus: id % 3 === 0 ? 'BLOCKED' : 'READY',
    blockers:
      id % 3 === 0
        ? [
            {
              code: 'BLOCKED_BY_CUSTOMER_DATA',
              label: 'Cadastro do cliente incompleto',
              owner: 'commercial',
              fixAction:
                'Completar CNPJ e endereço de cobrança no cadastro do cliente',
              scope: 'customer',
            },
            {
              code: 'BLOCKED_BY_POLICY',
              label: 'Política de faturamento',
              owner: 'finance',
              fixAction: 'Revisar a política',
              scope: 'order',
            },
          ]
        : [],
    lines: [],
    warnings: [],
    existingBillingDocumentId: null,
  }
}

function listBody<T>(rows: T[], total = TOTAL) {
  return {
    data: rows,
    pagination: {
      page: 1,
      limit: PAGE_SIZE,
      total,
      totalPages: Math.ceil(total / PAGE_SIZE),
    },
  }
}

const rowsOf = <T>(make: (id: number) => T) =>
  Array.from({ length: PAGE_SIZE }, (_, i) => make(i + 1))

async function guardApi(page: Page) {
  await page.route('**/api/**', async (route) => {
    if (route.request().method() !== 'GET') {
      await route.abort()
      return
    }
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify(listBody([], 0)),
    })
  })
}

async function mockShell(page: Page) {
  await guardApi(page)
  await mockLabSession(page)
  await mockDashboardOrganizations(page, {
    organizations: [labOrganization()],
    activeOrganization: labOrganization(),
  })
  await mockNotifications(page)
}

type Pending = { release: () => void }

async function routeHeld(page: Page, url: string, body: unknown) {
  let release = () => {}
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(url, async (route) => {
    await held
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify(body),
    })
  })
  const pending: Pending = { release: () => release() }
  return pending
}

type TableReport = {
  layers: Array<{ slot: string; tag: string; background: string }>
  nestedPaintedFrames: string[]
  headerProblems: string[]
  rowHeights: number[]
  wrappingCells: string[]
  numericProblems: string[]
  numericCells: number
  headerTypes: string[]
}

async function inspectFirstTable(page: Page): Promise<TableReport> {
  return page.evaluate(() => {
    const alpha = (color: string) => {
      if (color === 'transparent') return 0
      const slash = /\/\s*([\d.]+%?)\s*\)$/.exec(color)
      if (slash?.[1]) {
        const value = slash[1]
        return value.endsWith('%')
          ? Number.parseFloat(value) / 100
          : Number(value)
      }
      const rgba = /^rgba\((?:[^,]+,){3}\s*([\d.]+)\)$/.exec(color)
      return rgba?.[1] ? Number(rgba[1]) : 1
    }
    const painted = (el: Element) =>
      alpha(getComputedStyle(el).backgroundColor) > 0.001
    const describe = (el: Element) =>
      `${el.tagName.toLowerCase()}${el.getAttribute('data-slot') ? `[${el.getAttribute('data-slot')}]` : ''}.${String(el.className).slice(0, 60)}`

    const table = document.querySelector('main table')
    if (!table) throw new Error('no table in main')
    const firstCell = table.querySelector('tbody td')
    if (!firstCell) throw new Error('no body cell')

    const layers: TableReport['layers'] = []
    for (
      let el: Element | null = firstCell;
      el && el.tagName !== 'MAIN';
      el = el.parentElement
    ) {
      if (painted(el)) {
        layers.push({
          slot: el.getAttribute('data-slot') ?? '',
          tag: el.tagName.toLowerCase(),
          background: getComputedStyle(el).backgroundColor,
        })
      }
    }
    const frameSelector =
      '[data-slot=frame],[data-slot=list-frame],[data-slot=card-frame],[data-slot=data-table],[data-slot=table-frame]'
    const nestedPaintedFrames: string[] = []
    for (const frame of document.querySelectorAll(
      `main :is(${frameSelector})`,
    )) {
      if (!painted(frame)) continue
      const outer = frame.parentElement?.closest(frameSelector)
      if (outer && painted(outer)) nestedPaintedFrames.push(describe(frame))
    }

    const headerProblems: string[] = []
    for (const th of table.querySelectorAll('thead th')) {
      const style = getComputedStyle(th)
      const a = alpha(style.backgroundColor)
      if (a <= 0.001) continue
      if (style.position !== 'sticky') {
        headerProblems.push(
          `${th.textContent}: painted ${style.backgroundColor}`,
        )
        continue
      }
      if (a < 0.999) {
        headerProblems.push(`${th.textContent}: translucent sticky fill`)
      }
      const box = th.getBoundingClientRect()
      for (
        let el = th.parentElement;
        el && el.tagName !== 'MAIN';
        el = el.parentElement
      ) {
        const r = Number.parseFloat(getComputedStyle(el).borderTopLeftRadius)
        if (!r) continue
        const clips = getComputedStyle(el).overflow !== 'visible'
        if (clips) break
        const outer = el.getBoundingClientRect()
        const inset = Math.min(box.left - outer.left, box.top - outer.top)
        if (inset < 0.293 * r) {
          headerProblems.push(
            `${th.textContent}: square corner ${inset.toFixed(1)}px inside r${r}`,
          )
        }
      }
    }

    const rowHeights = [...table.querySelectorAll('tbody > tr')].map(
      (tr) => tr.getBoundingClientRect().height,
    )

    const wrappingCells = [...table.querySelectorAll('tbody td')]
      .filter(
        (td) =>
          getComputedStyle(td).whiteSpace === 'normal' &&
          !td.hasAttribute('data-wrap'),
      )
      .map((td) => (td.textContent ?? '').slice(0, 40))

    const numeric = [...table.querySelectorAll('[data-numeric]')]
    const numericProblems = numeric
      .filter((cell) => {
        const style = getComputedStyle(cell)
        return (
          !['right', 'end'].includes(style.textAlign) ||
          !style.fontVariantNumeric.includes('tabular-nums')
        )
      })
      .map((cell) => (cell.textContent ?? '').slice(0, 40))

    const headerTypes = [
      ...new Set(
        [...table.querySelectorAll('thead th, thead th button')]
          .filter((el) => (el.textContent ?? '').trim() !== '')
          .map((el) => {
            const style = getComputedStyle(el)
            return `${style.fontSize}/${style.fontWeight}`
          }),
      ),
    ]

    return {
      layers,
      nestedPaintedFrames,
      headerProblems,
      rowHeights,
      wrappingCells,
      numericProblems,
      numericCells: numeric.length,
      headerTypes,
    }
  })
}

function expectTableSystem(report: TableReport) {
  expect(
    report.layers.length,
    JSON.stringify(report.layers),
  ).toBeLessThanOrEqual(2)
  expect(report.nestedPaintedFrames).toEqual([])
  expect(report.headerProblems).toEqual([])
  const heights = report.rowHeights
  expect(heights.length).toBeGreaterThan(1)
  expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(1)
  expect(report.wrappingCells).toEqual([])
  expect(report.numericProblems).toEqual([])
  expect(report.headerTypes).toHaveLength(1)
}

type ListCase = {
  name: string
  path: string
  api: string
  row?: (id: number) => unknown
  body?: unknown
  extra?: ReadonlyArray<{ url: string; body: unknown }>
  numeric?: boolean
  pendingStep?: string
}

const LISTS: ListCase[] = [
  {
    name: 'service orders',
    path: '/dashboard/service-orders',
    api: '**/api/service-orders?*',
    row: serviceOrder,
    numeric: true,
  },
  {
    name: 'calibrations',
    path: '/dashboard/jobs',
    api: '**/api/jobs?*',
    row: job,
  },
  {
    name: 'calibration requests',
    path: '/dashboard/requests',
    api: '**/api/calibration-requests?*',
    row: calibrationRequest,
    numeric: true,
  },
  {
    name: 'instruments',
    path: '/dashboard/assets',
    api: '**/api/assets?*',
    body: {
      ...buildAssetsListResponse(
        rowsOf((id) =>
          buildAssetRecord({
            id,
            name: id === 2 ? `Balança ${LONG_NAME}` : `Balança ${id}`,
            serialNumber: `SN-${id}`,
            tag: `TAG-${id}`,
            nextCalibrationDate: id === 1 ? null : '2027-01-10',
          }),
        ),
      ),
      pagination: listBody([]).pagination,
    },
  },
  {
    name: 'reference standards',
    path: '/dashboard/standards',
    api: '**/api/standards?*',
    row: standard,
  },
  {
    name: 'billing readiness (finance)',
    path: '/dashboard/finance/billing-readiness',
    api: '**/api/finance/billing-readiness',
    extra: [
      {
        url: '**/api/finance/access',
        body: {
          canReadFinancial: true,
          canManageFinancial: true,
          canExportFinancial: true,
          role: 'admin',
        },
      },
    ],
    body: {
      billing: { integrationState: 'connected' },
      summary: { ready: 17, blocked: 8, billed: 0, sent: 0 },
      data: rowsOf(billingItem),
    },
    numeric: true,
  },
]

async function gotoList(page: Page, list: ListCase) {
  await mockShell(page)
  for (const extra of list.extra ?? []) {
    await routeJson(page, extra.url, { body: extra.body })
  }
  await routeJson(page, list.api, {
    body: list.body ?? listBody(rowsOf(list.row ?? job)),
  })
  await page.goto(list.path)
}

async function openList(page: Page, list: ListCase) {
  await gotoList(page, list)
  await expect(page.locator('main table tbody tr').nth(1)).toBeVisible()
}

function listCase(name: string): ListCase {
  const list = LISTS.find((item) => item.name === name)
  if (!list) throw new Error(`no list case "${name}"`)
  return list
}

for (const scheme of SCHEMES) {
  test.describe(`table system (T8 checks 1–5), ${scheme}`, () => {
    test.use({ viewport: { width: 1440, height: 900 }, colorScheme: scheme })

    for (const list of LISTS) {
      test(`${list.name}: one frame, clean header, constant rows, no wrap, numbers aligned`, async ({
        page,
      }, testInfo) => {
        test.fixme(
          Boolean(list.pendingStep),
          `pending the table-system step ${list.pendingStep}`,
        )
        await openList(page, list)

        const report = await inspectFirstTable(page)
        await page.screenshot({
          path: testInfo.outputPath(`${list.name}-${scheme}.png`),
        })
        expectTableSystem(report)
        if (list.numeric) expect(report.numericCells).toBeGreaterThan(0)
      })
    }

    test('calibrations: the focus ring stays whole on the current row’s first cell', async ({
      page,
    }, testInfo) => {
      await openList(page, listCase('calibrations'))
      const row = page.locator('main table tbody tr').nth(1)
      await page.keyboard.press('Shift')
      await row.focus()
      await expect(row).toHaveAttribute('aria-current', 'true')
      const cells = await row.evaluate((tr) => {
        const style = (td: Element | undefined) => {
          if (!td) throw new Error('no cell')
          const computed = getComputedStyle(td)
          return {
            shadow: computed.boxShadow,
            color: computed.backgroundColor,
            image: computed.backgroundImage,
          }
        }
        const tds = [...tr.querySelectorAll('td')]
        return {
          focusVisible: tr.matches(':focus-visible'),
          first: style(tds[0]),
          middle: style(tds[1]),
          last: style(tds.at(-1)),
        }
      })
      await row.screenshot({
        path: testInfo.outputPath(`focus-current-${scheme}.png`),
      })
      expect(cells.focusVisible).toBe(true)
      const top = '0px 2px 0px 0px inset'
      const bottom = '0px -2px 0px 0px inset'
      expect(cells.first.shadow).toContain(top)
      expect(cells.first.shadow).toContain(bottom)
      expect(cells.first.shadow).toContain(' 2px 0px 0px 0px inset')
      expect(cells.first.shadow).toContain(' 4px 0px 0px 0px inset')
      for (const cell of [cells.middle, cells.last]) {
        expect(cell.shadow).toContain(top)
        expect(cell.shadow).toContain(bottom)
      }
      expect(cells.last.shadow).toContain('-2px 0px 0px 0px inset')
      for (const cell of [cells.first, cells.middle, cells.last]) {
        expect(cell.color).not.toMatch(/\/\s*0?\.\d+\s*\)$|^transparent$/)
        expect(cell.image).toContain('linear-gradient')
      }

      await page.locator('main').evaluate((main) => {
        main.setAttribute('tabindex', '-1')
        main.focus()
      })
      const current = await row.evaluate((tr) => {
        const td = tr.querySelector('td')
        if (!td) throw new Error('no cell')
        return getComputedStyle(td).boxShadow
      })
      expect(current).toContain(' 2px 0px 0px 0px inset')
      expect(current).not.toContain(top)
    })

    test('service orders: a hovered row’s fill follows the card’s rounded corners', async ({
      page,
    }) => {
      await openList(page, listCase('service orders'))
      const rows = page.locator('main table tbody tr')
      for (const [row, corners] of [
        [rows.first(), ['borderTopLeftRadius', 'borderTopRightRadius']],
        [rows.last(), ['borderBottomLeftRadius', 'borderBottomRightRadius']],
      ] as const) {
        await row.hover()
        const result = await row.evaluate((tr, names) => {
          const tds = [...tr.querySelectorAll('td')]
          const first = tds[0]
          const last = tds.at(-1)
          if (!first || !last) throw new Error('no cells')
          return {
            rowBackground: getComputedStyle(tr).backgroundColor,
            cellBackground: getComputedStyle(first).backgroundColor,
            radii: [
              Number.parseFloat(getComputedStyle(first)[names[0]]),
              Number.parseFloat(getComputedStyle(last)[names[1]]),
            ],
            clip: getComputedStyle(first).backgroundClip,
          }
        }, corners)
        expect(result.rowBackground).toBe('rgba(0, 0, 0, 0)')
        expect(result.cellBackground).not.toBe('rgba(0, 0, 0, 0)')
        expect(result.radii[0]).toBeGreaterThan(0)
        expect(result.radii[1]).toBeGreaterThan(0)
        expect(result.clip).toBe('padding-box')
      }
    })

    test('phone (390 px): the status filter is one menu button, nothing scrolls sideways', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      await gotoList(page, listCase('calibrations'))
      await expect(
        page.getByRole('button', { name: /^Filtrar por status:/ }),
      ).toBeVisible()
      await expect(page.locator('main [data-slot=list-filter]')).toBeHidden()
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      )
      expect(overflow).toBeLessThanOrEqual(0)
    })
  })
}

test.describe('table system: grouped rows', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('calibrations grouped by status: each group is its own rounded card under a header on the tray', async ({
    page,
  }) => {
    const list = listCase('calibrations')
    await gotoList(page, { ...list, path: `${list.path}?grouping=status` })
    const header = page.locator('main [data-slot=table-group-header]').first()
    await expect(header).toBeVisible()
    const report = await page.evaluate(() => {
      const headers = [
        ...document.querySelectorAll('main [data-slot=table-group-header] th'),
      ]
      const bodies = [
        ...document.querySelectorAll('main [data-slot=table-group-body]'),
      ]
      return {
        headerFills: headers.map((th) => getComputedStyle(th).backgroundColor),
        corners: bodies.map((body) => {
          const first = body.querySelector('tr:first-child > td:first-child')
          const last = body.querySelector('tr:last-child > td:last-child')
          if (!first || !last) return [0, 0]
          return [
            Number.parseFloat(getComputedStyle(first).borderTopLeftRadius),
            Number.parseFloat(getComputedStyle(last).borderBottomRightRadius),
          ]
        }),
      }
    })
    expect(report.corners.length).toBeGreaterThan(0)
    for (const fill of report.headerFills) expect(fill).toBe('rgba(0, 0, 0, 0)')
    for (const [top, bottom] of report.corners) {
      expect(top).toBeGreaterThan(0)
      expect(bottom).toBeGreaterThan(0)
    }
    await header.getByRole('button').click()
    await expect(header.getByRole('button')).toHaveAttribute(
      'aria-expanded',
      'false',
    )
  })
})

test.describe('table system: lists fit at 1280 px', () => {
  test.use({ viewport: { width: 1280, height: 800 } })
  for (const name of [
    'service orders',
    'calibrations',
    'reference standards',
  ]) {
    test(`${name}: no horizontal overflow`, async ({ page }) => {
      await openList(page, listCase(name))
      const overflow = await page
        .locator('main [data-slot=table-container]')
        .first()
        .evaluate((el) => el.scrollWidth - el.clientWidth)
      expect(overflow).toBeLessThanOrEqual(1)
    })
  }
})

test.describe('table system: loading', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('service orders: the skeleton rows are the real rows’ height', async ({
    page,
  }) => {
    await mockShell(page)
    const held = await routeHeld(
      page,
      '**/api/service-orders?*',
      listBody(rowsOf(serviceOrder)),
    )
    await page.goto('/dashboard/service-orders')
    const skeletonRow = page.locator('[data-slot=table-skeleton-row]').first()
    await expect(skeletonRow).toBeVisible()
    await expect(
      page.getByRole('status').filter({ hasText: 'Carregando' }),
    ).toHaveCount(1)
    const skeletonHeight = (await skeletonRow.boundingBox())?.height ?? 0
    const skeletonColumns = await skeletonRow.locator('td').count()

    held.release()
    const realRow = page.locator('main table tbody tr').nth(1)
    await expect(realRow).toBeVisible()
    await expect(page.locator('[data-slot=table-skeleton-row]')).toHaveCount(0)
    const realHeight = (await realRow.boundingBox())?.height ?? 0
    expect(Math.abs(realHeight - skeletonHeight)).toBeLessThanOrEqual(1)
    expect(await realRow.locator('td').count()).toBe(skeletonColumns)
  })
})

type FrameReport = {
  frameRadius: number
  frameOverflow: string
  firstColumnPosition: string
  firstColumnOpaque: boolean
  firstColumnMatchesFrame: boolean
  frameDiffersFromPage: boolean
  firstColumnHairline: string
  rowHeights: number[]
  numericProblems: string[]
  numericCells: number
  rowHeaders: number
}

async function inspectFrame(page: Page, label: string): Promise<FrameReport> {
  return page.evaluate((name) => {
    const table = document.querySelector(
      `[data-slot=table-frame] table[aria-label="${name}"]`,
    )
    if (!table) throw new Error(`no framed table "${name}"`)
    const frame = table.closest('[data-slot=table-frame]')
    if (!frame) throw new Error('no frame')
    const frameStyle = getComputedStyle(frame)
    const firstBodyCell = table.querySelector('tbody tr > :first-child')
    if (!firstBodyCell) throw new Error('no body row')
    const firstStyle = getComputedStyle(firstBodyCell)
    const opaque = (color: string) =>
      color !== 'transparent' &&
      !/\/\s*0?\.\d+\s*\)$/.test(color) &&
      !/^rgba\((?:[^,]+,){3}\s*0?\.\d+\)$/.test(color)
    const numeric = [...table.querySelectorAll('[data-numeric]')]
    const numericProblems = numeric
      .flatMap((cell) => {
        const input = cell.querySelector('input')
        return [cell, ...(input ? [input] : [])]
      })
      .filter((el) => {
        const style = getComputedStyle(el)
        return (
          !['right', 'end'].includes(style.textAlign) ||
          !style.fontVariantNumeric.includes('tabular-nums')
        )
      })
      .map((el) => `${el.tagName}:${(el.textContent ?? '').slice(0, 30)}`)
    return {
      frameRadius: Number.parseFloat(frameStyle.borderTopLeftRadius),
      frameOverflow: frameStyle.overflow,
      firstColumnPosition: firstStyle.position,
      firstColumnOpaque: opaque(firstStyle.backgroundColor),
      firstColumnMatchesFrame:
        firstStyle.backgroundColor === frameStyle.backgroundColor,
      frameDiffersFromPage:
        frameStyle.backgroundColor !==
        getComputedStyle(document.body).backgroundColor,
      firstColumnHairline: `${firstStyle.borderBottomWidth} ${firstStyle.borderBottomStyle}`,
      rowHeights: [...table.querySelectorAll('tbody > tr')].map(
        (tr) => tr.getBoundingClientRect().height,
      ),
      numericProblems,
      numericCells: numeric.length,
      rowHeaders: table.querySelectorAll('tbody th[scope=row]').length,
    }
  }, label)
}

function expectClippedPinnedFrame(
  report: FrameReport,
  scheme: (typeof SCHEMES)[number],
) {
  expect(report.frameRadius).toBeGreaterThan(0)
  expect(report.frameOverflow).toBe('hidden')
  expect(report.firstColumnPosition).toBe('sticky')
  expect(report.firstColumnOpaque).toBe(true)
  expect(report.firstColumnMatchesFrame).toBe(true)
  if (scheme === 'dark') expect(report.frameDiffersFromPage).toBe(true)
  expect(report.firstColumnHairline).toBe('1px solid')
  const heights = report.rowHeights
  expect(heights.length).toBeGreaterThan(1)
  expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(1)
  expect(report.numericCells).toBeGreaterThan(0)
  expect(report.numericProblems).toEqual([])
}

async function openStandardDetail(page: Page) {
  await mockShell(page)
  const certifiedValues = Array.from({ length: 14 }, (_, i) => ({
    nominal: String((i + 1) * 100),
    value: (i + 1) * 100 + 0.00012,
    uncertainty: 0.003,
    unit: 'g',
    coverageFactor: 2,
  }))
  await routeJson(page, `**/api/standards/${STANDARD_PUBLIC_ID}`, {
    body: buildStandard({ certifiedValues }),
  })
  await routeJson(page, `**/api/standards/${STANDARD_PUBLIC_ID}/recall`, {
    body: { data: null },
  })
  await routeJson(page, `**/api/standards/${STANDARD_PUBLIC_ID}/usage`, {
    body: { data: { inUse: [], inUseTotal: 0, issuedCount: 0 } },
  })
  await routeJson(
    page,
    `**/api/standards/${STANDARD_PUBLIC_ID}/impacted-certificates*`,
    {
      body: {
        data: [],
        inFlight: [],
        window: { from: '2026-01-10', to: '2026-12-10' },
      },
    },
  )
  await page.goto(`/dashboard/standards/${STANDARD_PUBLIC_ID}`)
  const table = page.getByRole('table', { name: 'Valores certificados' })
  await expect(table.locator('tbody tr').nth(1)).toBeVisible()
  return table
}

for (const scheme of SCHEMES) {
  test.describe(`embedded and entry tables (TableFrame, bench grid), ${scheme}`, () => {
    test.use({ viewport: { width: 1440, height: 900 }, colorScheme: scheme })

    test('standard detail: certified values in one clipped frame, header tint once, units in the header', async ({
      page,
    }, testInfo) => {
      const table = await openStandardDetail(page)

      await expect(
        table.getByRole('columnheader', { name: /^Valor\s*g$/ }),
      ).toBeVisible()
      await expect(
        table.getByRole('columnheader', { name: /^Incerteza U\s*g, k = 2$/ }),
      ).toBeVisible()
      await expect(
        table.getByRole('columnheader', { name: 'Unidade' }),
      ).toHaveCount(0)

      const report = await inspectFrame(page, 'Valores certificados')
      await page.screenshot({
        path: testInfo.outputPath(`standard-values-${scheme}.png`),
      })
      expectClippedPinnedFrame(report, scheme)

      const shared = await inspectFirstTable(page)
      expect(shared.nestedPaintedFrames).toEqual([])
      expect(shared.headerProblems).toEqual([])
      expect(shared.wrappingCells).toEqual([])
    })

    test('bench worksheet grid: clipped frame, opaque pinned quantity column, readings right-aligned', async ({
      page,
    }, testInfo) => {
      await mockShell(page)
      const columns = ['ponto', 'l1', 'l2', 'l3', 'media', 'erro'].map(
        (key, index) => ({
          key,
          label: index === 0 ? 'Carga' : `Leitura ${index}`,
          type: 'number' as const,
          unit: 'g',
        }),
      )
      const rows = [100, 200, 500].map((load) => ({
        ponto: load,
        l1: load + 0.001,
        l2: load + 0.002,
        l3: load - 0.001,
        media: load + 0.0007,
        erro: 0.0007,
      }))
      await routeJson(page, `**/api/jobs/${JOB_PUBLIC_ID}`, {
        body: buildExecutableJobDetail({
          status: 'IN_PROGRESS',
          methodSnapshot: {
            ...buildSimpleMethodSnapshot(),
            dataFields: [
              {
                key: 'leituras',
                label: 'Leituras',
                type: 'table',
                required: false,
                columns,
              },
            ],
          },
          data: { leituras: rows },
        }),
      })
      await routeJson(page, '**/api/standards?*', {
        body: buildStandardsList([]),
      })
      await page.goto(`/dashboard/jobs/${JOB_PUBLIC_ID}/execute`)
      await expect(
        page.getByRole('heading', { name: 'CAL-0007' }),
      ).toBeVisible()
      const label = 'Leituras: leituras por ponto'
      const grid = page.getByRole('table', { name: label })
      await expect(grid.locator('tbody tr').nth(1)).toBeVisible()

      const report = await inspectFrame(page, label)
      await grid.screenshot({
        path: testInfo.outputPath(`bench-grid-${scheme}.png`),
      })
      expectClippedPinnedFrame(report, scheme)
      expect(report.rowHeaders).toBeGreaterThan(1)
      const first = Math.round(report.rowHeights[0] ?? 0)
      expect(first).toBeGreaterThanOrEqual(40)
      expect(first).toBeLessThanOrEqual(41)
    })
  })
}

test.describe('pinned value table scrolling sideways (390 px)', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('the end fade follows real overflow and the pinned column draws its edge once scrolled', async ({
    page,
  }, testInfo) => {
    const table = await openStandardDetail(page)
    const container = table.locator(
      'xpath=ancestor::*[@data-slot="table-container"][1]',
    )
    const read = () =>
      container.evaluate((el) => {
        const first = el.querySelector('tbody tr > :first-child')
        if (!first) throw new Error('no pinned cell')
        return {
          end: el.hasAttribute('data-overflow-end'),
          start: el.hasAttribute('data-overflow-start'),
          fades: /transparent|rgba\(0, 0, 0, 0\)/.test(
            getComputedStyle(el).maskImage,
          ),
          edge: getComputedStyle(first).boxShadow,
          max: el.scrollWidth - el.clientWidth,
        }
      })

    const atStart = await read()
    expect(atStart.max).toBeGreaterThan(1)
    expect(atStart.end).toBe(true)
    expect(atStart.start).toBe(false)
    expect(atStart.fades).toBe(true)
    expect(atStart.edge).not.toContain('-1px 0px 0px 0px inset')

    await container.evaluate((el) => {
      el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2
    })
    await expect(container).toHaveAttribute('data-overflow-start', '')
    const middle = await read()
    expect(middle.end).toBe(true)
    expect(middle.fades).toBe(true)
    expect(middle.edge).toContain('-1px 0px 0px 0px inset')
    await container.screenshot({
      path: testInfo.outputPath('values-390-middle.png'),
    })

    await container.evaluate((el) => {
      el.scrollLeft = el.scrollWidth
    })
    await expect(container).not.toHaveAttribute('data-overflow-end', '')
    const end = await read()
    expect(end.fades).toBe(false)
    expect(end.edge).toContain('-1px 0px 0px 0px inset')
  })

  test('a table that only scrolls down never fades its end', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    const table = await openStandardDetail(page)
    const state = await table
      .locator('xpath=ancestor::*[@data-slot="table-container"][1]')
      .evaluate((el) => ({
        overflowX: el.scrollWidth - el.clientWidth > 1,
        fades: /transparent|rgba\(0, 0, 0, 0\)/.test(
          getComputedStyle(el).maskImage,
        ),
      }))
    expect(state.fades).toBe(state.overflowX)
  })
})

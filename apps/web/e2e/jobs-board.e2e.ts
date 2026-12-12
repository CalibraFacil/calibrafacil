import { expect, test, type Page } from '@playwright/test'
import {
  labOrganization,
  mockDashboardOrganizations,
  mockLabSession,
  mockNotifications,
} from './helpers'

// The calibration pipeline board (spec §3.2) against a mocked API: one
// `jobs.list` per status, a drag along an illegal edge (REVIEW → Emitindo,
// which needs "Aprovar e assinar") names the command and snaps back, and the
// keyboard path (the card menu) follows the same rules. Run at a laptop's
// 1440 px with the views panel open (every column must fit, none clipped) and
// at 1720; at 1280 a drag near the edge scrolls the board to the columns out
// of view. No request reaches a real server and nothing is written: every
// non-GET is aborted and counted.

function jobRow(
  id: number,
  status: string,
  extra: Record<string, unknown> = {},
) {
  return {
    id,
    jobId: `CAL-2026-${String(id).padStart(4, '0')}`,
    certificateName: null,
    status,
    dueDate: null,
    performedAt: null,
    createdAt: '2026-12-01T12:00:00.000Z',
    updatedAt: '2026-12-08T12:00:00.000Z',
    approvedAt: null,
    customerId: 1,
    customerName: 'Metalúrgica Horizonte',
    assetId: id,
    assetName: 'Paquímetro 0-150 mm',
    assetTag: `PAQ-${id}`,
    serviceId: 1,
    serviceName: 'Calibração',
    technicianId: 'tech-1',
    technicianName: 'Tina Técnica',
    isOverdue: false,
    daysUntilDue: null,
    ...extra,
  }
}

type Rows = Record<string, unknown[]>

const ROWS: Rows = {
  DRAFT: [jobRow(128, 'DRAFT')],
  IN_PROGRESS: [
    jobRow(125, 'IN_PROGRESS', { isOverdue: true, daysUntilDue: -1 }),
  ],
  REVIEW: [jobRow(122, 'REVIEW')],
  REJECTED: [],
  GENERATING_PDF: [],
  RENDER_FAILED: [jobRow(114, 'RENDER_FAILED')],
  APPROVED: [],
}

async function mockBoardApi(
  page: Page,
  {
    rows = ROWS,
    totals = {},
  }: { rows?: Rows; totals?: Record<string, number> } = {},
) {
  const writes: string[] = []
  // Registered first, so it runs last: an unmocked read gets an honest
  // network error and any write is recorded and aborted.
  await page.route('**/api/**', (route) => {
    const method = route.request().method()
    if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
      writes.push(`${method} ${route.request().url()}`)
    }
    return route.abort()
  })
  await mockLabSession(page)
  const lab = labOrganization({
    members: [{ role: 'admin', userId: 'user-1' }],
  })
  await mockDashboardOrganizations(page, {
    organizations: [lab],
    activeOrganization: lab,
  })
  await mockNotifications(page)
  await page.route('**/api/jobs?*', async (route) => {
    if (route.request().method() !== 'GET') {
      writes.push(`${route.request().method()} ${route.request().url()}`)
      return route.abort()
    }
    const status =
      new URL(route.request().url()).searchParams.get('status') ?? ''
    const data = rows[status] ?? []
    const limit = Number(
      new URL(route.request().url()).searchParams.get('limit') ?? 50,
    )
    await route.fulfill({
      json: {
        data,
        pagination: {
          page: 1,
          limit,
          total: totals[status] ?? data.length,
          totalPages: 1,
        },
      },
    })
  })
  return writes
}

/** No column cut off: the board does not scroll sideways at this width. */
async function expectEveryColumnInView(page: Page) {
  const board = page.getByRole('region', { name: 'Quadro de calibrações' })
  const overflow = await board.evaluate(
    (element) => element.scrollWidth - element.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(1)
  const box = await board.boundingBox()
  const columns = await page.locator('[data-board-column]').all()
  const columnBoxes = await Promise.all(
    columns.map((column) => column.boundingBox()),
  )
  expect(columnBoxes.length).toBeGreaterThan(0)
  for (const columnBox of columnBoxes) {
    expect(columnBox).not.toBeNull()
    if (!box || !columnBox) continue
    expect(columnBox.x + columnBox.width).toBeLessThanOrEqual(
      box.x + box.width + 1,
    )
  }
}

for (const width of [1440, 1720]) {
  test.describe(`at ${width}px`, () => {
    // The laptop width with the views panel open, and a wide screen.
    test.use({ viewport: { width, height: 960 } })

    test(`Pipeline at ${width}px: an illegal drag names the command and snaps back; nothing is written`, async ({
      page,
    }, testInfo) => {
      const writes = await mockBoardApi(page)

      await page.goto('/dashboard/jobs?view=board')
      await expect(
        page.getByRole('heading', { name: 'Pipeline de calibrações' }),
      ).toBeVisible()
      const review = page.locator('section[data-board-column="review"]')
      const issuing = page.locator('section[data-board-column="issuing"]')
      const card = page.locator('[data-job-card="CAL-2026-0122"]')
      await expect(
        review.locator('[data-job-card="CAL-2026-0122"]'),
      ).toBeVisible()
      // Emitindo pins the failed render, in critical text.
      await expect(issuing.getByText('Falha')).toBeVisible()

      await card.dragTo(issuing)

      await expect(
        page.getByText(
          'Esta mudança exige Aprovar e assinar na página da calibração.',
          { exact: true },
        ),
      ).toBeVisible()
      // Snapped back: still in "Em revisão", nothing in "Emitindo" but the failure.
      await expect(
        review.locator('[data-job-card="CAL-2026-0122"]'),
      ).toBeVisible()
      await expect(
        issuing.locator('[data-job-card="CAL-2026-0122"]'),
      ).toHaveCount(0)
      await page.screenshot({
        path: testInfo.outputPath(`board-illegal-drop-${width}.png`),
      })

      // The keyboard path: the card menu, same rule.
      await page.getByRole('button', { name: 'Ações de CAL-2026-0128' }).click()
      await page.getByRole('menuitem', { name: 'Em execução' }).click()
      await expect(
        page.getByText(
          'Esta mudança exige Iniciar execução na página da calibração.',
          { exact: true },
        ),
      ).toBeVisible()
      await expect(
        page.locator(
          'section[data-board-column="draft"] [data-job-card="CAL-2026-0128"]',
        ),
      ).toBeVisible()

      expect(writes).toEqual([])
    })

    test(`Pipeline at ${width}px: every column fits beside the views panel; an empty one folds`, async ({
      page,
    }, testInfo) => {
      await mockBoardApi(page)
      await page.goto('/dashboard/jobs?view=board')
      await expect(
        page.getByRole('heading', { name: 'Pipeline de calibrações' }),
      ).toBeVisible()
      await expect(
        page.getByRole('navigation', { name: /^Visões:/ }),
      ).toBeVisible()
      await expect(
        page.locator('section[data-board-column="issuing"]').getByText('Falha'),
      ).toBeVisible()
      // "Devolvidas" has nothing: a slim strip, still on the board.
      await expect(
        page.getByRole('region', { name: 'Devolvidas: nenhuma calibração' }),
      ).toBeVisible()
      await expectEveryColumnInView(page)
      await page.screenshot({
        path: testInfo.outputPath(`board-fit-${width}.png`),
      })
    })
  })
}

test.describe('at 1440px, approved count', () => {
  test.use({ viewport: { width: 1440, height: 960 } })

  test('Pipeline: a partial approved read says so and links to the list', async ({
    page,
  }) => {
    const approvedAt = new Date().toISOString()
    await mockBoardApi(page, {
      rows: {
        ...ROWS,
        APPROVED: [jobRow(101, 'APPROVED', { approvedAt })],
      },
      totals: { APPROVED: 340 },
    })
    await page.goto('/dashboard/jobs?view=board')
    const collapsed = page.getByRole('button', {
      name: 'Mostrar aprovadas nos últimos 7 dias (1+, contagem parcial)',
    })
    await expect(collapsed).toBeVisible()
    await collapsed.click()
    const approved = page.locator('section[data-board-column="approved"]')
    await expect(approved.getByText('1+', { exact: true })).toBeVisible()
    await expect(approved.getByText(/Contagem parcial/)).toBeVisible()
    await expect(
      approved.getByRole('link', { name: 'Ver na lista' }),
    ).toHaveAttribute('href', /status=APPROVED/)
  })
})

test.describe('at 1280px, every column full', () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  test('Pipeline: a drag near the edge scrolls the board to hidden columns', async ({
    page,
  }) => {
    const writes = await mockBoardApi(page, {
      rows: {
        ...ROWS,
        REJECTED: [jobRow(119, 'REJECTED')],
        GENERATING_PDF: [jobRow(117, 'GENERATING_PDF')],
      },
    })
    await page.goto('/dashboard/jobs?view=board')
    const board = page.getByRole('region', { name: 'Quadro de calibrações' })
    const card = page.locator('[data-job-card="CAL-2026-0128"]')
    await expect(card).toBeVisible()
    const overflow = await board.evaluate(
      (element) => element.scrollWidth - element.clientWidth,
    )
    test.skip(overflow <= 0, 'every column already fits at this width')
    const box = await board.boundingBox()
    const cardBox = await card.boundingBox()
    if (!box || !cardBox) throw new Error('no board or card')
    expect(await board.evaluate((element) => element.scrollLeft)).toBe(0)

    await page.mouse.move(cardBox.x + 24, cardBox.y + 12)
    await page.mouse.down()
    const edgeX = box.x + box.width - 8
    const y = cardBox.y + 40
    // Each move is one `dragover` near the edge; they must run in order.
    for (let step = 0; step < 40; step += 1) {
      // oxlint-disable-next-line no-await-in-loop
      await page.mouse.move(edgeX - (step % 2), y)
    }
    await expect
      .poll(() => board.evaluate((element) => element.scrollLeft))
      .toBeGreaterThan(0)
    await page.mouse.up()
    expect(writes).toEqual([])
  })
})

test.describe('at 1720px, view switch', () => {
  test.use({ viewport: { width: 1720, height: 960 } })

  test('Pipeline: "Lista · Quadro" switches the view in the URL', async ({
    page,
  }) => {
    await mockBoardApi(page)
    await page.goto('/dashboard/jobs?view=board&status=REVIEW')
    await expect(
      page.getByRole('heading', { name: 'Pipeline de calibrações' }),
    ).toBeVisible()
    await page.getByText('Lista', { exact: true }).click()
    await expect(page).not.toHaveURL(/view=board/)
    await expect(
      page.getByRole('heading', { name: 'Calibrações' }),
    ).toBeVisible()
    await page.getByText('Quadro', { exact: true }).click()
    await expect(page).toHaveURL(/view=board/)
  })
})

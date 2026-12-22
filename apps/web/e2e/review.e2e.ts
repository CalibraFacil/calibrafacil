import { expect, test, type Page } from '@playwright/test'
import type { JobAllowedActions, JobStatus } from '@calibra-facil/contracts'
import {
  buildJobDetail,
  buildJobMutationResponse,
  buildJobsList,
  fixturePublicId,
} from '@calibra-facil/contracts/fixtures'
import {
  labOrganization,
  mockDashboardOrganizations,
  mockLabSession,
  mockNotifications,
} from './helpers'

const pageOf = (rows: unknown[], total = rows.length) => ({
  data: rows,
  pagination: { page: 1, limit: 25, total, totalPages: 1 },
})

const ALLOWED: JobAllowedActions = {
  approve: { allowed: true },
  reject: { allowed: true },
  cancel: { allowed: true },
  assign: { allowed: true },
  amend: { allowed: false, reason: 'status' },
  withdraw: { allowed: false, reason: 'status' },
  retry_render: { allowed: false, reason: 'status' },
}

function row(id: number, asset: string, updatedAt: string) {
  const base = buildJobsList().data[0]
  return {
    ...base,
    id,
    publicId: fixturePublicId(id),
    jobId: `CAL-2026-${String(id).padStart(4, '0')}`,
    status: 'REVIEW',
    assetId: 100 + id,
    assetName: asset,
    technicianName: 'Tina Técnica',
    updatedAt,
  }
}

const FIRST = row(122, 'Tacômetro digital', '2026-12-01T10:00:00.000Z')
const SECOND = row(123, 'Dinamômetro', '2026-12-05T10:00:00.000Z')

type ScopeAssessment = ReturnType<typeof buildJobDetail>['scopeAssessment']

async function mockReviewApi(
  page: Page,
  {
    selfExecuted = false,
    scopeAssessment = null,
  }: { selfExecuted?: boolean; scopeAssessment?: ScopeAssessment } = {},
) {
  const state: { firstStatus: JobStatus } = { firstStatus: 'REVIEW' }
  const writes: Array<{ path: string; body: unknown }> = []

  await page.route('**/api/jobs?*', async (route) => {
    const params = new URL(route.request().url()).searchParams
    const status = params.get('status')
    if (status === 'REVIEW') {
      const rows = state.firstStatus === 'REVIEW' ? [FIRST, SECOND] : [SECOND]
      return route.fulfill({ json: pageOf(rows) })
    }
    if (status === 'RENDER_FAILED') return route.fulfill({ json: pageOf([]) })
    return route.fulfill({ json: pageOf([]) })
  })
  const detailPath = new RegExp(
    `/api/jobs/(${FIRST.publicId}|${SECOND.publicId})(\\?.*)?$`,
  )
  await page.route(detailPath, async (route) => {
    const publicId = new URL(route.request().url()).pathname.split('/').pop()
    const first = publicId === FIRST.publicId
    const source = first ? FIRST : SECOND
    await route.fulfill({
      json: buildJobDetail({
        id: source.id,
        publicId: source.publicId,
        jobId: source.jobId,
        status: first ? state.firstStatus : 'REVIEW',
        assetId: source.assetId,
        assetName: source.assetName,
        technicianName: 'Tina Técnica',
        scopeAssessment,
        allowedActions:
          selfExecuted && first
            ? {
                ...ALLOWED,
                approve: { allowed: false, reason: 'self_approval' },
              }
            : ALLOWED,
      }),
    })
  })
  await page.route('**/api/methods?*', (route) =>
    route.fulfill({ json: pageOf([]) }),
  )
  await page.route('**/api/nc?*', (route) =>
    route.fulfill({ json: pageOf([], 0) }),
  )
  await page.route('**/api/capa?*', (route) =>
    route.fulfill({ json: pageOf([]) }),
  )
  await page.route('**/api/competences?*', (route) =>
    route.fulfill({ json: pageOf([]) }),
  )
  await page.route(/\/api\/jobs\/[^/]+\/approve$/, async (route) => {
    writes.push({ path: 'approve', body: route.request().postDataJSON() })
    await new Promise((resolve) => setTimeout(resolve, 600))
    state.firstStatus = 'GENERATING_PDF'
    await route.fulfill({
      json: buildJobMutationResponse({
        id: FIRST.id,
        jobId: FIRST.jobId,
        status: 'GENERATING_PDF',
      }),
    })
  })
  await page.route(/\/api\/jobs\/[^/]+\/reject$/, async (route) => {
    writes.push({ path: 'reject', body: route.request().postDataJSON() })
    await route.fulfill({
      json: buildJobMutationResponse({
        id: FIRST.id,
        jobId: FIRST.jobId,
        status: 'REJECTED',
      }),
    })
  })
  return { writes, state }
}

async function openAsAdmin(
  page: Page,
  options?: { selfExecuted?: boolean; scopeAssessment?: ScopeAssessment },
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
  return mockReviewApi(page, options)
}

test('Decisões: tabs, J/K in the URL, approval with the next item after the server answers', async ({
  page,
}, testInfo) => {
  const { writes } = await openAsAdmin(page)
  await page.goto('/dashboard/review')
  await expect(page.getByRole('heading', { name: 'Decisões' })).toBeVisible()
  const list = page.getByRole('listbox', { name: /Calibrações aguardando/ })
  await expect(list.getByRole('option')).toHaveCount(2)
  await expect(list.getByRole('option').first()).toContainText(FIRST.jobId)
  await expect(
    page.getByRole('button', { name: /Calibrações\s*2/ }).first(),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: /aprovar todos|em lote/i }),
  ).toHaveCount(0)

  await list.getByRole('option').first().focus()
  await page.keyboard.press('j')
  await expect(page).toHaveURL(/item=CAL-2026-0123/)
  await page.keyboard.press('k')
  await expect(page).toHaveURL(/item=CAL-2026-0122/)
  await page.screenshot({ path: testInfo.outputPath('review-selected.png') })

  await page.getByRole('button', { name: /^Aprovar e assinar\b/ }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Aprovar e assinar' }).click()
  await expect(page).toHaveURL(/item=CAL-2026-0122/)
  await expect(page.getByText('Aprovação registrada')).toHaveCount(0)

  await expect(page).toHaveURL(/item=CAL-2026-0123/)
  await expect(page.getByText(/Aprovação registrada/)).toBeVisible()
  await expect(list.getByRole('option')).toHaveCount(1)
  expect(writes.map((write) => write.path)).toEqual(['approve'])
  await expect(
    page.getByRole('region', { name: 'Última decisão' }),
  ).toBeFocused()
  expect(
    await page.evaluate(() => document.activeElement === document.body),
  ).toBe(false)
})

test('Decisões at 390: the outcomes stay on screen in a bar under the evidence', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const { writes } = await openAsAdmin(page)
  await page.goto('/dashboard/review?tab=calibrations&item=CAL-2026-0122')
  const bar = page.getByRole('region', { name: 'Decidir' })
  await expect(bar).toBeVisible()
  await expect(
    bar.getByRole('button', { name: /^Aprovar e assinar\b/ }),
  ).toBeInViewport()
  await expect(
    bar.getByRole('button', { name: 'Devolver para correção' }),
  ).toBeInViewport()
  await expect(bar).toContainText('Executada por')
  await page.screenshot({ path: testInfo.outputPath('review-390-bar.png') })
  await bar.getByRole('button', { name: /^Aprovar e assinar\b/ }).click()
  const dialog = page.getByRole('dialog')
  await expect(
    dialog.getByRole('button', { name: 'Aprovar e assinar' }),
  ).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  expect(writes).toEqual([])
})

test('Decisões: the executor cannot approve, and a return needs a reason code', async ({
  page,
}) => {
  const { writes } = await openAsAdmin(page, { selfExecuted: true })
  await page.goto('/dashboard/review?tab=calibrations&item=CAL-2026-0122')
  await expect(
    page.getByRole('button', { name: /^Aprovar e assinar\b/ }),
  ).toBeDisabled()
  await expect(
    page
      .getByRole('complementary', { name: 'Decisão' })
      .getByText(/outro aprovador deve liberar o certificado/)
      .first(),
  ).toBeVisible()

  await page.getByRole('button', { name: 'Devolver para correção' }).click()
  const dialog = page.getByRole('dialog')
  const submit = dialog.getByRole('button', { name: 'Devolver para correção' })
  await dialog
    .getByRole('textbox')
    .fill('Falta a leitura de retorno do ponto 3.')
  await expect(submit).toBeDisabled()
  await dialog.getByText('Leituras incompletas ou inconsistentes').click()
  await expect(submit).toBeEnabled()
  await submit.click()
  await expect.poll(() => writes.length).toBe(1)
  expect(writes[0]).toEqual({
    path: 'reject',
    body: {
      reason:
        'Leituras incompletas ou inconsistentes: Falta a leitura de retorno do ponto 3.',
    },
  })
})

test('Decisões: a result partly outside the scope of accreditation is approved only after the approver confirms', async ({
  page,
}, testInfo) => {
  const { writes } = await openAsAdmin(page, {
    scopeAssessment: {
      verdict: 'partly_outside',
      status: 'U_BELOW_CMC',
      findings: [
        {
          kind: 'u_below_cmc',
          pointValue: 1000,
          pointUnit: 'g',
          reportedU: '0.004',
          cmcValue: '0.52',
          cmcUnit: 'g',
          scopeLineId: 41,
          message: '',
        },
      ],
      pointsTotal: 3,
      pointsEvaluated: 3,
    },
  })
  await page.goto('/dashboard/review')
  const list = page.getByRole('listbox', { name: /Calibrações aguardando/ })
  await expect(list.getByRole('option')).toHaveCount(2)

  await page.getByRole('button', { name: /^Aprovar e assinar\b/ }).click()
  const dialog = page.getByRole('dialog')
  await expect(
    dialog.getByText('Parte dos pontos fora do escopo da acreditação'),
  ).toBeVisible()
  await expect(dialog.getByText(/menor que a CMC/)).toBeVisible()
  const approve = dialog.getByRole('button', { name: 'Aprovar fora do escopo' })
  await expect(approve).toBeDisabled()
  await page.screenshot({ path: testInfo.outputPath('review-scope.png') })

  await dialog
    .getByRole('checkbox', {
      name: /confirmo a emissão fora do escopo da acreditação/,
    })
    .click()
  await approve.click()
  await expect(page.getByText(/Aprovação registrada/)).toBeVisible()
  expect(writes).toEqual([
    {
      path: 'approve',
      body: expect.objectContaining({ outsideScopeConfirmed: true }),
    },
  ])
})

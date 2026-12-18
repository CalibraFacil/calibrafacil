import { expect, test } from '@playwright/test'
import {
  buildExecutableJobDetail,
  buildJobMutationResponse,
  buildStandardsList,
  fixturePublicId,
} from '@calibra-facil/contracts/fixtures'

import {
  expectRequestPayload,
  labOrganization,
  mockDashboardOrganizations,
  mockLabSession,
  mockNotifications,
  routeJson,
} from './helpers'

const JOB_PUBLIC_ID = fixturePublicId(7)

test.describe('method execution', () => {
  test('submits normalized execution data for review', async ({ page }) => {
    const submitRequests: Array<Record<string, unknown>> = []
    const lab = labOrganization({
      id: 'lab-1',
      name: 'Laboratório Central',
      slug: 'lab-central',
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
    await routeJson(page, `**/api/jobs/${JOB_PUBLIC_ID}/submit`, {
      body: buildJobMutationResponse(
        { status: 'REVIEW' },
        'Calibração enviada para revisão',
      ),
      onRequest: (payload) => submitRequests.push(payload),
    })

    await page.goto(`/dashboard/jobs/${JOB_PUBLIC_ID}/execute`)

    await expect(page.getByRole('heading', { name: 'CAL-0007' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'CAL-0007' })).toContainText(
      'Cliente Exemplo',
    )
    await page.getByRole('button', { name: /data da calibração/i }).click()

    await page.getByRole('button', { name: 'Abrir calendário' }).click()
    await page.getByRole('button', { name: 'Hoje' }).click()
    await expect(
      page.getByRole('textbox', { name: 'Data realizada' }),
    ).not.toHaveValue('')
    await page.keyboard.press('Escape')

    const submitButton = page.getByRole('button', {
      name: 'Enviar para Revisão',
    })
    await expect(submitButton).toBeEnabled()
    await submitButton.click()

    await expectRequestPayload(submitRequests, {
      selectedStandardIds: [],
      data: { load: '10' },
      results: {},
      calibrationLocation: {
        type: 'lab',
        addressText: 'Rua Laboratório',
        notes: null,
      },
      performedAt: expect.any(String),
    })
    await expect(page).toHaveURL(/\/dashboard\/jobs/)
  })
})

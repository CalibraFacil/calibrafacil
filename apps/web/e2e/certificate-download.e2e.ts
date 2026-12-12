import { expect, test } from '@playwright/test'
import {
  buildApprovedJobDetail,
  buildJobDownloadUrlResponse,
} from '@calibra-facil/contracts/fixtures'

import {
  labOrganization,
  mockDashboardOrganizations,
  mockLabSession,
  mockNotifications,
  routeJson,
} from './helpers'

declare global {
  interface Window {
    __openedUrls?: Array<{ url: string; target: string | null }>
  }
}

test.describe('certificate distribution', () => {
  test('opens a fresh signed certificate download URL from an approved job', async ({
    page,
  }) => {
    const lab = labOrganization({
      id: 'lab-1',
      name: 'Laboratório Central',
      slug: 'lab-central',
    })
    const signedDownloadUrl =
      'https://signed-download.example.test/certificates/7.pdf'
    const downloadRequests: Array<Record<string, unknown>> = []

    await page.addInitScript(() => {
      window.__openedUrls = []
      window.open = (url?: string | URL, target?: string) => {
        window.__openedUrls?.push({
          url: url ? String(url) : '',
          target: target ?? null,
        })

        return null
      }
    })

    await mockLabSession(page)
    await mockDashboardOrganizations(page, {
      organizations: [lab],
      activeOrganization: lab,
    })
    await mockNotifications(page)
    await routeJson(page, '**/api/jobs/CAL-0007', {
      body: buildApprovedJobDetail({
        customerName: 'Cliente Exemplo',
      }),
    })
    await routeJson(page, '**/api/jobs/7/download*', {
      body: buildJobDownloadUrlResponse(signedDownloadUrl),
      onRequest: (payload) => downloadRequests.push(payload),
    })

    await page.goto('/dashboard/jobs/CAL-0007')

    // The record heading: the instrument as the title, the code beside it.
    await expect(
      page.getByRole('region', { name: 'Dados da calibração' }),
    ).toContainText('CAL-0007')
    // The certificate lifecycle badge in the record header ("Vigente" while
    // nothing replaced or withdrew it); the history list below has its own
    // "Aprovado" entry, so match the badge itself.
    await expect(
      page.locator('[data-slot="badge"]', { hasText: /^Vigente$/ }),
    ).toBeVisible()

    // The download is the issued record's one primary, in the rail's
    // next-action card; the amendment is not a page button (it is in ⋯).
    const nextAction = page.locator('[data-slot="next-action-card"]')
    await expect(nextAction).toContainText('Certificado emitido')
    const downloadButton = nextAction.getByRole('button', {
      name: /baixar certificado/i,
    })
    await expect(downloadButton).toBeEnabled()
    await expect(
      page.getByRole('button', { name: /baixar certificado/i }),
    ).toHaveCount(1)
    await expect(
      page.getByRole('button', { name: /retificar certificado/i }),
    ).toHaveCount(0)
    await expect.poll(() => downloadRequests.length).toBeGreaterThan(0)

    await downloadButton.click()

    await expect.poll(() => downloadRequests.length).toBeGreaterThan(1)
    await expect
      .poll(() => page.evaluate(() => window.__openedUrls?.length ?? 0))
      .toBe(1)

    const openedUrls = await page.evaluate(() => window.__openedUrls ?? [])
    expect(openedUrls).toContainEqual({
      url: signedDownloadUrl,
      target: '_blank',
    })
  })
})

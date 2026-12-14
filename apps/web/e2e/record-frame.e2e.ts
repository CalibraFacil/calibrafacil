import { expect, test } from '@playwright/test'
import {
  buildJobDetail,
  fixturePublicId,
} from '@calibra-facil/contracts/fixtures'

import {
  labOrganization,
  mockDashboardOrganizations,
  mockLabSession,
  routeJson,
} from './helpers'

const JOBS = [
  { id: 6, code: 'CAL-0006' },
  { id: 7, code: 'CAL-0007' },
  { id: 8, code: 'CAL-0008' },
].map((job) => ({ ...job, publicId: fixturePublicId(job.id) }))

function jobPublicId(code: string): string {
  const job = JOBS.find((entry) => entry.code === code)
  if (!job) throw new Error(`no fixture job ${code}`)
  return job.publicId
}

const EMPTY_ACTIVITY = {
  data: [],
  chain: { state: 'intact', links: 0, firstBreakSeq: null },
}

test.describe('the record frame on a calibration', () => {
  test.beforeEach(async ({ page }) => {
    const lab = labOrganization()
    await mockLabSession(page)
    await mockDashboardOrganizations(page, {
      organizations: [lab],
      activeOrganization: lab,
    })
    for (const job of JOBS) {
      await routeJson(page, `**/api/jobs/${job.publicId}`, {
        body: buildJobDetail({
          id: job.id,
          publicId: job.publicId,
          jobId: job.code,
          status: 'REVIEW',
        }),
      })
      await routeJson(page, `**/api/jobs/${job.publicId}/activity`, {
        body: EMPTY_ACTIVITY,
      })
    }
    await page.addInitScript(
      (ids) => {
        window.sessionStorage.setItem(
          'calibra.record-queue',
          JSON.stringify({ kind: 'jobs', label: 'Em revisão', ids }),
        )
      },
      JOBS.map((job) => job.publicId),
    )
  })

  test('says where the record sits in the queue it came from, and J moves to the next', async ({
    page,
  }) => {
    await routeJson(page, '**/api/records/calibration_job/*/comments', {
      body: { data: [] },
    })
    await page.goto(`/dashboard/jobs/${jobPublicId('CAL-0007')}`)
    const bar = page.locator('[data-slot="record-top-bar"]')
    await expect(bar).toContainText('CAL-0007', { timeout: 15_000 })
    await expect(bar).toContainText('2 / 3 em Em revisão')
    await expect(
      bar.locator('[data-slot="status-glyph"][role="img"]'),
    ).toHaveAttribute('aria-label', 'Em revisão')
    await expect(
      page.locator('[data-slot="page-header"] [data-slot="badge"]'),
    ).toHaveCount(0)

    await page.locator('body').press('j')
    await expect(page).toHaveURL(
      new RegExp(`/dashboard/jobs/${jobPublicId('CAL-0008')}$`),
    )
    await expect(bar).toContainText('3 / 3 em Em revisão')

    await page.locator('body').press('k')
    await expect(page).toHaveURL(
      new RegExp(`/dashboard/jobs/${jobPublicId('CAL-0007')}$`),
    )
  })

  test('posts a comment with Ctrl+Enter and shows it as a card', async ({
    page,
  }) => {
    const posted: Array<Record<string, unknown>> = []
    let comments: Array<Record<string, unknown>> = []
    await page.route(
      '**/api/records/calibration_job/*/comments',
      async (route) => {
        if (route.request().method() === 'POST') {
          const payload = route.request().postDataJSON()
          posted.push(payload)
          const comment = {
            id: 1,
            recordType: 'calibration_job',
            recordId: 7,
            body: payload.body,
            author: { id: 'user-1', name: 'Ana Administradora' },
            createdAt: '2026-12-10T12:00:00.000Z',
          }
          comments = [comment]
          return route.fulfill({
            status: 201,
            contentType: 'application/json',
            body: JSON.stringify({ comment }),
          })
        }
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ data: comments }),
        })
      },
    )
    await page.goto(`/dashboard/jobs/${jobPublicId('CAL-0007')}`)
    const box = page.getByRole('textbox', { name: 'Comentário' })
    await expect(box).toBeVisible({ timeout: 15_000 })
    await box.fill('  Conferido contra o certificado do padrão.  ')
    await box.press('Control+Enter')

    await expect(page.locator('[data-slot="timeline-comment"]')).toContainText(
      'Conferido contra o certificado do padrão.',
    )
    expect(posted).toEqual([
      { body: 'Conferido contra o certificado do padrão.' },
    ])
    await expect(box).toHaveValue('')
  })
})

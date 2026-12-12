import { expect, test, type Locator, type Page } from '@playwright/test'
import { buildJobDetail } from '@calibra-facil/contracts/fixtures'

import {
  labOrganization,
  mockDashboardOrganizations,
  mockLabSession,
  routeJson,
} from './helpers'

test.use({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
})

const NOW = '2026-12-10T12:00:00.000Z'

/** GET /api/nc/1: an open NC with no disposition yet (contract shape). */
const OPEN_NC = {
  id: 1,
  ncNumber: 'NC-2026-0001',
  organizationId: 'lab-1',
  jobId: null,
  type: 'work',
  triggerSource: null,
  description: 'Leitura registrada fora da sequência do método.',
  detectedBy: 'user-1',
  detectedAt: NOW,
  disposition: null,
  dispositionJustification: null,
  dispositionApprovedBy: null,
  dispositionApprovedAt: null,
  correctionTaken: null,
  resolvedAt: null,
  resolvedBy: null,
  status: 'open',
  capaId: null,
  createdBy: 'user-1',
  createdAt: NOW,
  updatedAt: NOW,
  detectedByName: 'Técnico Laboratório',
  dispositionApproverName: null,
  resolverName: null,
  capa: null,
  job: null,
  ageDays: 1,
}

async function mockOpenNc(page: Page) {
  await page.route(/\/api\/nc\/1(\?.*)?$/, (route) =>
    route.fulfill({ json: OPEN_NC }),
  )
  await page.route(/\/api\/nc\/1\/audit-log(\?.*)?$/, (route) =>
    route.fulfill({
      json: {
        data: [
          {
            id: 1,
            ncId: 1,
            organizationId: 'lab-1',
            action: 'create',
            changes: null,
            performedBy: 'user-1',
            performedAt: NOW,
            ipAddress: null,
            reason: null,
          },
        ],
      },
    }),
  )
}

/**
 * A real touch at the element's centre. `locator.tap()` refuses an
 * `aria-disabled` element ("not enabled"), which is exactly the element under
 * test, so tap the screen at its coordinates instead.
 */
async function tapAt(page: Page, target: Locator) {
  await target.scrollIntoViewIfNeeded()
  const box = await target.boundingBox()
  if (!box) throw new Error('target has no bounding box')
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
}

test.describe('a record shows why a command or stage is blocked on touch', () => {
  test.beforeEach(async ({ page }) => {
    // A member reads NCs but may not treat them: the primary stays, blocked.
    const lab = labOrganization({ members: [{ role: 'member' }] })
    await mockLabSession(page)
    await mockDashboardOrganizations(page, {
      organizations: [lab],
      activeOrganization: lab,
    })
    await mockOpenNc(page)
    await page.goto('/dashboard/nc/1')
    // The record heading: the NC's description as the title, its number
    // muted beside it.
    await expect(
      page.getByRole('region', { name: 'Dados da não conformidade' }),
    ).toContainText('NC-2026-0001', { timeout: 15_000 })
  })

  test('a tapped blocked stage tab keeps the open tab and shows its reason', async ({
    page,
  }) => {
    const resolution = page.getByRole('tab', { name: /^Resolução/ })
    await expect(resolution).toHaveAttribute('aria-disabled', 'true')
    const selectedBefore = await page
      .getByRole('tab', { selected: true })
      .textContent()

    await tapAt(page, resolution)

    const note = page.locator('[data-slot="blocked-stage-note"]')
    await expect(note).toContainText('Resolução ainda não está disponível')
    await expect(note).toBeInViewport()
    await expect(page.getByRole('tab', { selected: true })).toHaveText(
      selectedBefore ?? '',
    )
  })

  test('a tapped blocked primary shows its reason on the page', async ({
    page,
  }) => {
    // The primary is the rail's next action: on a phone, a bar fixed to the
    // bottom of the screen.
    const primary = page
      .locator('[data-slot="next-action-commands"]')
      .getByRole('button', { name: 'Definir disposição' })
    await expect(primary).toHaveAttribute('aria-disabled', 'true')
    await expect(primary).toBeInViewport()
    // Nothing overflows the viewport.
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)

    // The reason is on the page before any tap (no hover on a phone).
    const note = page.locator('[data-slot="record-command-note"]')
    await expect(note).toHaveText(
      'Seu papel não permite tratar não conformidades.',
    )
    await expect(note).toBeInViewport()

    await tapAt(page, primary)

    await expect(note).toHaveText(
      'Seu papel não permite tratar não conformidades.',
    )
    await expect(note).toBeInViewport()
    await expect(page).toHaveURL(/\/dashboard\/nc\/1$/)
  })
})

test.describe('the calibration record on a phone: the decision bar keeps the reason on screen', () => {
  test.beforeEach(async ({ page }) => {
    const lab = labOrganization()
    await mockLabSession(page)
    await mockDashboardOrganizations(page, {
      organizations: [lab],
      activeOrganization: lab,
    })
    // In review, executed by this member: approval is someone else's
    // (separation of duties); the return stays available.
    await routeJson(page, '**/api/jobs/CAL-0007', {
      body: buildJobDetail({
        status: 'REVIEW',
        allowedActions: {
          approve: { allowed: false, reason: 'self_approval' },
          reject: { allowed: true },
          cancel: { allowed: true },
          assign: { allowed: true },
          amend: { allowed: false, reason: 'status' },
          withdraw: { allowed: false, reason: 'status' },
          retry_render: { allowed: false, reason: 'status' },
        },
      }),
    })
    await page.goto('/dashboard/jobs/CAL-0007')
    await expect(
      page.getByRole('region', { name: 'Dados da calibração' }),
    ).toContainText('CAL-0007', { timeout: 15_000 })
  })

  test('the blocked approve sits in the fixed bottom bar and a tap shows why', async ({
    page,
  }) => {
    const bar = page.locator('[data-slot="next-action-commands"]')
    const approve = bar.getByRole('button', { name: /Aprovar e assinar/ })
    // Both outcomes are on screen without scrolling (the bar is fixed).
    await expect(approve).toBeInViewport()
    await expect(bar.getByRole('button', { name: 'Devolver' })).toBeInViewport()
    await expect(approve).toHaveAttribute('aria-disabled', 'true')
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)

    // The reason sits beside the blocked button in the bar from the start.
    const note = bar.locator('[data-slot="record-command-note"]')
    await expect(note).toContainText('outro aprovador deve liberar')
    await expect(note).toBeInViewport()

    await tapAt(page, approve)

    await expect(note).toContainText('outro aprovador deve liberar')
    await expect(note).toBeInViewport()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page).toHaveURL(/\/dashboard\/jobs\/CAL-0007$/)
  })

  test('a tapped locked stage keeps the open stage and shows what unlocks it', async ({
    page,
  }) => {
    const certificate = page.getByRole('tab', { name: /^Certificado/ })
    await expect(certificate).toHaveAttribute('aria-disabled', 'true')
    await tapAt(page, certificate)
    const note = page.locator('[data-slot="blocked-stage-note"]')
    await expect(note).toContainText('Certificado ainda não está disponível')
    await expect(page.getByRole('tab', { selected: true })).toContainText(
      'Revisão',
    )
  })
})

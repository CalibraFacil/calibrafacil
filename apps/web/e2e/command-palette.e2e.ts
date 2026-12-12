import { expect, test, type Page } from '@playwright/test'
import {
  labOrganization,
  mockDashboardOrganizations,
  mockLabSession,
  routeJson,
} from './helpers'

const emptyPage = {
  data: [],
  pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
}

/** Every register the palette asks answers; only the jobs list has a match. */
async function mockSearchRegisters(page: Page) {
  for (const path of [
    'service-orders',
    'calibration-requests',
    'assets',
    'customers',
    'standards',
    'methods',
    'nc',
    'capa',
  ]) {
    await routeJson(page, `**/api/${path}?*`, { body: emptyPage })
  }
  await page.route('**/api/jobs?*', async (route) => {
    const query = new URL(route.request().url()).searchParams.get('query')
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify(
        query === 'CAL-2026-0125'
          ? {
              data: [
                {
                  id: 125,
                  jobId: 'CAL-2026-0125',
                  certificateName: null,
                  status: 'REVIEW',
                  dueDate: null,
                  performedAt: null,
                  createdAt: '2026-01-02T10:00:00.000Z',
                  updatedAt: '2026-01-02T10:00:00.000Z',
                  approvedAt: null,
                  customerId: 1,
                  customerName: 'Marte Indústria',
                  assetId: 1,
                  assetName: 'Paquímetro 150 mm',
                  assetTag: 'PAQ-0042',
                  serviceId: 1,
                  serviceName: 'Calibração',
                  technicianId: null,
                  technicianName: null,
                  isOverdue: false,
                  daysUntilDue: null,
                },
              ],
              pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
            }
          : emptyPage,
      ),
    })
  })
}

test('command palette supports keyboard navigation, root search and organization selection', async ({
  page,
}, testInfo) => {
  await mockLabSession(page)
  await mockDashboardOrganizations(page, {
    organizations: [
      labOrganization({
        id: 'lab-1',
        name: 'Laboratório Matriz',
        slug: 'matriz',
      }),
      labOrganization({
        id: 'lab-2',
        name: 'Laboratório Filial',
        slug: 'filial',
      }),
    ],
    activeOrganization: labOrganization({
      id: 'lab-1',
      name: 'Laboratório Matriz',
      slug: 'matriz',
    }),
  })
  await mockSearchRegisters(page)
  await page.goto('/dashboard/jobs')
  await expect(
    page.getByRole('button', { name: /^Buscar/ }).first(),
  ).toBeVisible()
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog', { name: 'Paleta de comandos' })
  await expect(dialog).toBeVisible()
  // No keyboard hints anywhere in the palette flow, in the whole document
  // (popups are portaled out of the dialog node). The only `kbd` the page may
  // hold is the shell's own ⌘K launcher behind the backdrop, not the palette.
  const hints = page.locator('kbd:not([data-tour="search"] kbd)')
  await expect(hints).toHaveCount(0)
  await page.screenshot({ path: testInfo.outputPath('command-palette.png') })

  // Nothing to pick first: a pasted code is searched at the root and its
  // exact match leads.
  await dialog.getByRole('combobox').fill('CAL-2026-0125')
  await expect(dialog.getByText('Melhor resultado')).toBeVisible()
  await expect(dialog.getByRole('option').first()).toContainText(
    'CAL-2026-0125',
  )
  await page.screenshot({
    path: testInfo.outputPath('command-palette-search.png'),
  })

  // The actions of the result are a second page of the same dialog: no popup
  // over the input, no hints; Escape steps back to the results.
  await page.keyboard.press('Control+Enter')
  await expect(dialog.getByText('Abrir calibração')).toBeVisible()
  await expect(page.locator('[data-slot="action-panel"]')).toHaveCount(0)
  await expect(page.locator('[role="dialog"]')).toHaveCount(1)
  await expect(hints).toHaveCount(0)
  await expect(dialog.getByRole('combobox')).toBeFocused()
  await page.screenshot({
    path: testInfo.outputPath('command-palette-actions.png'),
  })
  await page.keyboard.press('Escape')
  await expect(dialog.getByText('Abrir calibração')).toHaveCount(0)
  await expect(dialog.getByRole('combobox')).toHaveValue('CAL-2026-0125')
  await expect(dialog.getByText('Melhor resultado')).toBeVisible()

  // Commands share the list: Enter runs the one that starts with the query.
  await dialog.getByRole('combobox').fill('Trocar')
  await page.keyboard.press('Enter')
  await expect(dialog.getByText('Laboratório Filial')).toBeVisible()
  await expect(dialog.getByRole('combobox')).toBeFocused()
  await page.screenshot({
    path: testInfo.outputPath('command-palette-organizations.png'),
  })
  await dialog.getByRole('button', { name: 'Voltar' }).click()
  await expect(dialog.getByText('Trocar de laboratório')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).not.toBeVisible()
})

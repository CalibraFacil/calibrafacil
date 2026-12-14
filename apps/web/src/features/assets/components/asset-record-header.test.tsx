// @vitest-environment jsdom

import React from 'react'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { roleCan } from '@/components/list/peek-access'
import {
  assetPrimaryCommand,
  assetSecondaryCommands,
} from '@/features/assets/record-model'
import type { AssetDetail } from '@/features/assets/types'

import { registerNcAction } from '@/features/quality/register-nc-action'

import {
  AssetNextActionCard,
  AssetPropertyRows,
  AssetTitle,
  AssetTopBar,
  assetRecordActions,
} from './asset-record-header'

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
Element.prototype.scrollIntoView ??= function scrollIntoView() {}
Element.prototype.getAnimations ??= () => []

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    search,
    className,
  }: {
    children?: React.ReactNode
    to: string
    search?: Record<string, unknown>
    className?: string
  }) => (
    <a
      href={to}
      data-search={search ? JSON.stringify(search) : undefined}
      className={className}
    >
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
}))
vi.mock('@calibra-facil/ui/toast-facade', () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}))

function asset(overrides: Partial<AssetDetail> = {}): AssetDetail {
  return {
    id: 7,
    publicId: 'asset-7',
    customerId: 2,
    customerPublicId: 'customer-2',
    assetTypeId: 1,
    name: 'Balança de Bancada Filizola BP-15',
    manufacturer: 'Filizola',
    model: 'BP-15',
    serialNumber: 'XKUUX4B7A',
    tag: 'MHA-BAL-001',
    status: 'ACTIVE',
    baseMeasurementUnit: 'g',
    specifications: null,
    lastCalibrationDate: '2026-10-20',
    nextCalibrationDate: '2099-04-20',
    comments: null,
    metrologyRegime: 'INDUSTRIAL',
    createdAt: '2026-01-15T12:49:00.000Z',
    updatedAt: '2026-12-09T12:50:00.000Z',
    customerName: 'Metalúrgica Horizonte Azul S.A.',
    customerTaxId: '44.718.903/0001-88',
    assetTypeName: 'Balança Digital',
    assetTypeSlug: 'balanca-digital',
    assetTypeDefinition: null,
    installedAt: null,
    regulatedInterval: null,
    nextLegalVerificationDate: null,
    ...overrides,
  }
}

function renderFor(role: Parameters<typeof roleCan>[0], record = asset()) {
  const can = roleCan(role)
  const primary = assetPrimaryCommand(can, record)
  const secondary = assetSecondaryCommands(can, record, primary)
  render(
    <>
      <AssetTopBar
        asset={record}
        actions={assetRecordActions({
          asset: record,
          routeId: 'mha-bal-001',
          primary,
          secondary,
          navigate: vi.fn(),
        })}
      />
      <AssetTitle asset={record} />
      <AssetNextActionCard
        asset={record}
        primary={primary}
        secondary={secondary}
      />
      <AssetPropertyRows
        asset={record}
        routeId="mha-bal-001"
        canEdit={false}
        statusEdit={null}
      />
    </>,
  )
}

function titleRegion(): HTMLElement {
  const header = document.querySelector<HTMLElement>(
    '[data-slot="page-header"]',
  )
  if (!header) throw new Error('no record title')
  return header
}

function nextAction() {
  return screen.getByRole('region', { name: /Próxima calibração|descartado/ })
}

describe('instrument record frame', () => {
  afterEach(() => cleanup())

  it('shows one title line and one identity line: the tag in the top bar, the situation in the properties', () => {
    renderFor('admin')
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Balança de Bancada Filizola BP-15',
      }),
    ).toBeTruthy()
    const header = titleRegion()
    expect(within(header).queryByText('MHA-BAL-001')).toBeNull()
    expect(
      document.querySelector('[data-slot="record-top-bar-code"]')?.textContent,
    ).toBe('MHA-BAL-001')
    const properties = screen.getByRole('region', { name: 'Propriedades' })
    expect(within(properties).getByText('Ativo')).toBeTruthy()
    expect(within(header).getByText('XKUUX4B7A')).toBeTruthy()
    expect(within(header).queryByText('Filizola BP-15')).toBeNull()
    expect(
      within(header)
        .getByText('Metalúrgica Horizonte Azul S.A.')
        .closest('a')
        ?.getAttribute('href'),
    ).toBe('/dashboard/clients/$id/overview')
    expect(
      within(header).queryByRole('link', { name: /Nova calibração/ }),
    ).toBeNull()
  })

  it('adds the make and model to the identity line when the name lacks them', () => {
    renderFor('admin', asset({ name: 'Balança da expedição' }))
    const header = titleRegion()
    expect(within(header).getByText('Filizola BP-15')).toBeTruthy()
  })

  it('states each fact once: the type and dates in the properties, not the header', () => {
    renderFor('admin')
    const header = titleRegion()
    expect(within(header).queryByText('Balança Digital')).toBeNull()
    const properties = screen.getByRole('region', { name: 'Propriedades' })
    expect(within(properties).getByText('Balança Digital')).toBeTruthy()
    expect(within(properties).getByText(/20\/10\/2026/)).toBeTruthy()
    expect(screen.getAllByText('XKUUX4B7A')).toHaveLength(1)
    expect(screen.getAllByText('Balança Digital')).toHaveLength(1)
  })

  it('makes "Nova calibração" the card primary for an admin, prefilled with customer and instrument', () => {
    renderFor('admin')
    const card = nextAction()
    expect(within(card).getByText(/Vence em/)).toBeTruthy()
    const links = within(card).getAllByRole('link')
    expect(links[0]?.textContent).toMatch(/Nova calibração/)
    expect(links[0]?.getAttribute('href')).toBe('/dashboard/jobs/new')
    expect(JSON.parse(links[0]?.getAttribute('data-search') ?? '{}')).toEqual({
      customerId: 2,
      assetId: 7,
    })
    expect(links[1]?.textContent).toMatch(/Nova OS/)
    expect(links[1]?.getAttribute('href')).toBe('/dashboard/service-orders/new')
  })

  it('makes "Nova calibração" the card primary for a technician, without the OS', () => {
    renderFor('technician')
    const card = nextAction()
    expect(
      within(card)
        .getByRole('link', { name: /Nova calibração/ })
        .getAttribute('href'),
    ).toBe('/dashboard/jobs/new')
    expect(within(card).queryByRole('link', { name: /Nova OS/ })).toBeNull()
  })

  it('tones an overdue instrument and says recalibration comes first', () => {
    renderFor('admin', asset({ nextCalibrationDate: '2020-01-10' }))
    expect(within(nextAction()).getByText(/Venceu em/)).toBeTruthy()
    expect(
      within(nextAction()).getByText(/Recalibração necessária antes do uso/),
    ).toBeTruthy()
  })

  it('keeps the primary on a retired instrument, disabled with the reason', () => {
    renderFor('admin', asset({ status: 'SCRAPPED' }))
    const card = nextAction()
    const button = within(card).getByRole('button', { name: /Nova calibração/ })
    expect(button.getAttribute('aria-disabled')).toBe('true')
    const reasonId = button.getAttribute('aria-describedby')
    expect(reasonId).toBeTruthy()
    expect(document.getElementById(reasonId ?? '')?.textContent).toBe(
      'Instrumento descartado: fora do controle de calibração.',
    )
  })

  it('offers "Registrar NC" in the panel, pre-filled from the instrument (spec §3.7)', () => {
    const navigate = vi.fn()
    const can = roleCan('admin')
    const record = asset()
    const primary = assetPrimaryCommand(can, record)
    render(
      <AssetTopBar
        asset={record}
        actions={assetRecordActions({
          asset: record,
          routeId: 'mha-bal-001',
          primary,
          secondary: assetSecondaryCommands(can, record, primary),
          navigate: vi.fn(),
          extraActions: [
            registerNcAction(
              { kind: 'asset', id: record.id, code: record.tag },
              { navigate, can },
            ),
          ],
        })}
      />,
    )
    fireEvent.click(
      screen.getByRole('button', { name: 'Ações do instrumento' }),
    )
    fireEvent.click(screen.getByRole('option', { name: /Registrar NC/ }))
    expect(navigate).toHaveBeenCalledWith({
      to: '/dashboard/nc/new',
      search: expect.objectContaining({ assetId: 7, assetCode: 'MHA-BAL-001' }),
    })
  })
})

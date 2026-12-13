// @vitest-environment jsdom

import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { buildJobDetail } from '@calibra-facil/contracts/fixtures'
import type { JobDetail } from '@calibra-facil/contracts'

const queryMocks = vi.hoisted(() => ({
  getJobCertificateDownloadUrl: vi.fn(),
  getJobLabelDownloadUrl: vi.fn(),
  useJobCertificateDownloadUrlData: vi.fn(),
  useJobDetailData: vi.fn(),
}))

vi.mock('@/features/methods/runtime/math-runtime', () => ({
  normalizeMethodValidations: (validations: unknown) =>
    Array.isArray(validations) ? validations : [],
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    params,
    className,
  }: {
    children?: ReactNode
    to: string
    params?: { id?: string }
    className?: string
  }) => (
    <a
      href={params?.id ? to.replace('$id', params.id) : to}
      className={className}
    >
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
}))

vi.mock('@/features/jobs/queries', () => queryMocks)

vi.mock('@/utils/api', () => ({
  calibraApi: {
    jobs: { amend: vi.fn(), withdrawCertificate: vi.fn() },
    finance: { getCertificateRelease: vi.fn().mockResolvedValue(null) },
  },
}))

vi.mock('@calibra-facil/ui/toast-facade', () => ({
  toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() },
}))

vi.mock('@/runtime/use-operation-availability', () => ({
  useOperationAvailability: () => ({ available: true }),
}))

import { expectRecordSkeleton } from '@/components/record/record-skeleton-test-support'

import { CertificateRecordPage } from './record-page'

// cmdk (the "⋯" action panel) measures items and scrolls the active one.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
Element.prototype.scrollIntoView ??= function scrollIntoView() {}
Element.prototype.getAnimations ??= () => []

function renderRecord(overrides: Partial<JobDetail>) {
  queryMocks.useJobDetailData.mockReturnValue({
    data: buildJobDetail({
      certificateName: 'Certificado CAL-0007',
      approvedAt: '2026-05-20T10:00:00.000Z',
      approverName: 'Rui Revisor',
      certificateUrl: '/certificates/7.pdf',
      ...overrides,
    }),
    error: null,
    isLoading: false,
  })
  return render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <CertificateRecordPage id="CAL-0007" />
    </QueryClientProvider>,
  )
}

function panelOptions() {
  fireEvent.click(screen.getByRole('button', { name: 'Ações do certificado' }))
  return screen.getAllByRole('option').map((option) => option.textContent)
}

describe('CertificateRecordPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    queryMocks.useJobCertificateDownloadUrlData.mockReturnValue({ data: null })
  })

  afterEach(cleanup)

  it('an issued certificate: one title line, the revision once in the properties, "Baixar certificado" as the rail primary (as on the calibration), lifecycle commands in the panel', () => {
    renderRecord({ status: 'APPROVED' })

    // The numbering's title; the number is the calibration code.
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      'Certificado CAL-0007',
    )
    const header = screen.getByRole('region', { name: 'Dados do certificado' })
    expect(within(header).getByText('Vigente')).toBeTruthy()
    // The title carries the code: it is not repeated beside it.
    expect(within(header).getAllByText(/CAL-0007/)).toHaveLength(1)
    const properties = screen.getByRole('region', { name: 'Propriedades' })
    expect(within(properties).getByText('Rev. 0')).toBeTruthy()
    expect(screen.getAllByText('Rev. 0')).toHaveLength(1)
    const card = screen.getByRole('region', { name: 'Certificado em vigor' })
    expect(
      within(card).getByRole('button', { name: 'Baixar certificado' }),
    ).toBeTruthy()
    expect(
      screen.getAllByRole('button', { name: /Baixar certificado/ }),
    ).toHaveLength(1)
    expect(screen.queryByText(/Baixar PDF/)).toBeNull()
    expectRecordSkeleton({ primary: 'Baixar certificado' })
    // Immutable: there is no edit, only the lifecycle commands.
    expect(screen.queryByRole('button', { name: /editar/i })).toBeNull()
    const options = panelOptions()
    expect(
      options.some((text) => text?.includes('Retificar certificado')),
    ).toBe(true)
    expect(options.some((text) => text?.includes('Retirar certificado'))).toBe(
      true,
    )
    expect(options.some((text) => text?.includes('Abrir calibração'))).toBe(
      true,
    )
  })

  it('a withdrawn certificate: retirado, with no amendment or withdrawal left', () => {
    renderRecord({
      status: 'APPROVED',
      certificateLifecycle: {
        status: 'WITHDRAWN',
        changedAt: '2026-06-01T12:00:00.000Z',
        reason: 'Padrão de referência recolhido',
      },
    })

    expect(screen.getAllByText('Retirado').length).toBeGreaterThan(0)
    const options = panelOptions()
    expect(options.some((text) => text?.includes('Retificar'))).toBe(false)
    expect(options.some((text) => text?.includes('Retirar'))).toBe(false)
  })

  it('a rectification shows its revision', () => {
    renderRecord({ status: 'APPROVED', supersedesId: 3, amendmentNumber: 2 })
    expect(screen.getByText('Rev. 2')).toBeTruthy()
  })

  it('a calibration with no certificate yet points back to it', () => {
    renderRecord({ status: 'REVIEW' })

    expect(
      screen.getByText('Esta calibração ainda não emitiu certificado'),
    ).toBeTruthy()
    expect(
      screen.getByRole('link', { name: /Abrir calibração CAL-0007/ }),
    ).toBeTruthy()
  })

  it("#416: a Cgcre certificate lists its seal; another body's lists the accreditation, never a seal", () => {
    const seal = {
      accredited: true,
      withheldReason: null,
      evaluatedAt: '2026-05-20T10:00:00.000Z',
    }
    renderRecord({
      status: 'APPROVED',
      accreditationSeal: { ...seal, bodyCode: 'cgcre' },
    })
    let properties = screen.getByRole('region', { name: 'Propriedades' })
    expect(within(properties).getByText('Selo')).toBeTruthy()
    expect(
      within(properties).getByText('Com o símbolo de acreditação'),
    ).toBeTruthy()
    cleanup()

    for (const bodyCode of ['a2la', 'other']) {
      renderRecord({
        status: 'APPROVED',
        accreditationSeal: { ...seal, bodyCode },
      })
      properties = screen.getByRole('region', { name: 'Propriedades' })
      expect(within(properties).getByText('Acreditação')).toBeTruthy()
      expect(within(properties).getByText('Com a acreditação')).toBeTruthy()
      expect(within(properties).queryByText(/Selo|símbolo/)).toBeNull()
      cleanup()
    }

    renderRecord({
      status: 'APPROVED',
      accreditationSeal: { ...seal, accredited: false, bodyCode: 'ukas' },
    })
    properties = screen.getByRole('region', { name: 'Propriedades' })
    expect(within(properties).getByText('Sem a acreditação')).toBeTruthy()
  })

  it('says how to verify in one plain line, with no developer note', () => {
    renderRecord({ status: 'APPROVED' })
    expect(
      screen.getByText('Pelo QR code impresso no certificado'),
    ).toBeTruthy()
    expect(screen.queryByText(/código de verificação do servidor/)).toBeNull()
  })

  it('reads the release only when asked: no request (and no 404) on load', async () => {
    const { calibraApi } = await import('@/utils/api')
    renderRecord({ status: 'APPROVED' })
    expect(calibraApi.finance.getCertificateRelease).not.toHaveBeenCalled()
    const ask = screen.queryByRole('button', {
      name: 'Consultar a liberação',
    })
    // A role that may read the release asks for it; nobody else sees it.
    if (ask) {
      fireEvent.click(ask)
      await vi.waitFor(() =>
        expect(calibraApi.finance.getCertificateRelease).toHaveBeenCalled(),
      )
    }
  })
})

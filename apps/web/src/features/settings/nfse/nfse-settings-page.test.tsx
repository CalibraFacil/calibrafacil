// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

type UnitsState = {
  isCheckingAccess: boolean
  isConsolidated: boolean
  selectedUnit: { id: number; name: string } | null
}

const mocks = vi.hoisted(() => {
  const units: { value: UnitsState } = {
    value: {
      isCheckingAccess: false,
      isConsolidated: false,
      selectedUnit: { id: 4, name: 'Matriz' },
    },
  }
  return {
    getSettings: vi.fn(),
    saveSettings: vi.fn(),
    listServiceCodes: vi.fn(),
    saveServiceCode: vi.fn(),
    removeServiceCode: vi.fn(),
    canSave: { value: true },
    units,
  }
})

vi.mock('@/utils/api', () => ({
  calibraApi: {
    nfse: {
      getSettings: mocks.getSettings,
      saveSettings: mocks.saveSettings,
      listServiceCodes: mocks.listServiceCodes,
      saveServiceCode: mocks.saveServiceCode,
      removeServiceCode: mocks.removeServiceCode,
    },
  },
}))
vi.mock('@/components/permission-gate', () => ({
  useHasPermission: () => mocks.canSave.value,
}))
vi.mock('@/hooks/use-dashboard-units', () => ({
  useDashboardUnits: () => mocks.units.value,
}))

import { NfseSettingsPage } from './nfse-settings-page'

const PROFILE = {
  municipalRegistration: '123',
  municipalityCode: '3550308',
  simplesOption: 'me_epp',
  simplesTaxRegime: 'all_inside_simples',
  specialTaxRegime: 'none',
  signingCertificateId: 7,
  environment: 'restricted_production',
  productionEnabledAt: null,
  dpsSeries: 1,
  nextDpsNumber: 1,
  approximateTaxBps: null,
  fallbackServiceId: null,
  updatedAt: '2026-12-01T00:00:00.000Z',
}

const ECNPJ = {
  id: 7,
  name: 'e-CNPJ do laboratório',
  subjectCn: 'LAB:11222333000181',
  subjectCpfCnpj: '11222333000181',
  validUntil: '2027-12-01T00:00:00.000Z',
  eligible: true,
  refusalCode: null,
  refusalMessage: null,
}

const ECPF = {
  id: 8,
  name: 'e-CPF do responsável técnico',
  subjectCn: 'FULANO:52998224725',
  subjectCpfCnpj: '52998224725',
  validUntil: '2027-12-01T00:00:00.000Z',
  eligible: false,
  refusalCode: 'certificate_is_ecpf',
  refusalMessage:
    'Este certificado é um e-CPF, de uma pessoa. Para emitir NFS-e use o e-CNPJ do laboratório: a API nacional recusa a assinatura de quem não é o emitente da nota.',
}

function settings(overrides: Record<string, unknown> = {}) {
  return {
    unit: { unitId: 4, unitName: 'Matriz' },
    emitter: {
      source: 'organization',
      cnpj: '11222333000181',
      legalName: 'Laboratório Teste Ltda',
      city: 'São Paulo',
      state: 'SP',
    },
    profile: PROFILE,
    certificates: [ECNPJ, ECPF],
    blockers: [],
    ...overrides,
  }
}

const SERVICES = {
  unit: { unitId: 4, unitName: 'Matriz' },
  data: [
    {
      serviceId: 1,
      serviceName: 'Calibração de balança',
      isActive: true,
      code: null,
    },
    {
      serviceId: 2,
      serviceName: 'Calibração de paquímetro',
      isActive: true,
      code: {
        nationalTaxCode: '170901',
        lc116Item: '17.09',
        municipalTaxCode: null,
        nbsCode: '114044200',
        issRateBps: 200,
        issRetention: 'not_retained',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
    },
  ],
}

function renderPage() {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <NfseSettingsPage />
    </QueryClientProvider>,
  )
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  mocks.canSave.value = true
  mocks.units.value = {
    isCheckingAccess: false,
    isConsolidated: false,
    selectedUnit: { id: 4, name: 'Matriz' },
  }
})

describe('NfseSettingsPage', () => {
  it('asks for a unit in the consolidated view and loads nothing', () => {
    mocks.units.value = {
      isCheckingAccess: false,
      isConsolidated: true,
      selectedUnit: null,
    }
    renderPage()
    expect(screen.getByText('Escolha uma unidade')).toBeTruthy()
    expect(mocks.getSettings).not.toHaveBeenCalled()
  })

  it('says what stops the unit from issuing and shows the emitter', async () => {
    mocks.getSettings.mockResolvedValue(
      settings({
        profile: null,
        blockers: [
          {
            code: 'profile_missing',
            message:
              'As configurações fiscais da NFS-e ainda não foram preenchidas para esta unidade.',
          },
        ],
      }),
    )
    mocks.listServiceCodes.mockResolvedValue(SERVICES)
    renderPage()

    expect(
      await screen.findByText('Esta unidade ainda não pode emitir NFS-e'),
    ).toBeTruthy()
    expect(
      screen.getByText(
        'As configurações fiscais da NFS-e ainda não foram preenchidas para esta unidade.',
      ),
    ).toBeTruthy()
    expect(screen.getByText('11.222.333/0001-81')).toBeTruthy()
    expect(screen.getByText('São Paulo / SP')).toBeTruthy()
  })

  it('does not save a new profile until the Simples Nacional situation is chosen', async () => {
    mocks.getSettings.mockResolvedValue(settings({ profile: null }))
    mocks.listServiceCodes.mockResolvedValue(SERVICES)
    renderPage()

    const code = await screen.findByLabelText('Código IBGE do município')
    fireEvent.change(code, { target: { value: '3550308' } })
    const form = code.closest('form')
    if (!form) throw new Error('no form')
    fireEvent.submit(form)

    expect(
      await screen.findByText('Escolha a situação perante o Simples Nacional'),
    ).toBeTruthy()
    expect(mocks.saveSettings).not.toHaveBeenCalled()
  })

  it('explains why an e-CPF of the wallet cannot issue', async () => {
    mocks.getSettings.mockResolvedValue(settings())
    mocks.listServiceCodes.mockResolvedValue(SERVICES)
    renderPage()

    const refused = await screen.findByRole('list', {
      name: 'Certificados que não podem emitir NFS-e',
    })
    expect(
      within(refused).getByText(/Este certificado é um e-CPF/),
    ).toBeTruthy()
    expect(
      within(refused).getByText('e-CPF do responsável técnico'),
    ).toBeTruthy()
  })

  it('saves a change in produção restrita without asking for the production confirmation', async () => {
    mocks.getSettings.mockResolvedValue(settings())
    mocks.listServiceCodes.mockResolvedValue(SERVICES)
    mocks.saveSettings.mockResolvedValue(
      settings({ profile: { ...PROFILE, municipalRegistration: '999' } }),
    )
    renderPage()

    const registration = await screen.findByLabelText('Inscrição municipal')
    fireEvent.change(registration, { target: { value: '999' } })
    fireEvent.click(
      screen.getByRole('button', { name: 'Salvar configurações' }),
    )

    await waitFor(() => expect(mocks.saveSettings).toHaveBeenCalledTimes(1))
    const body = mocks.saveSettings.mock.calls[0]?.[0].body
    expect(body.municipalRegistration).toBe('999')
    expect(body.environment).toBe('restricted_production')
    expect('confirmProduction' in body).toBe(false)
    expect(screen.queryByText('Emitir NFS-e em produção?')).toBeNull()
  })

  it('flags the services without fiscal codes and never fills a code by itself', async () => {
    mocks.getSettings.mockResolvedValue(settings())
    mocks.listServiceCodes.mockResolvedValue(SERVICES)
    renderPage()

    const withoutCodes = await screen.findByTestId('service-fiscal-code-1')
    expect(within(withoutCodes).getByText('Sem códigos fiscais')).toBeTruthy()
    expect(
      within(withoutCodes).getByText('Não pode ser faturado em NFS-e'),
    ).toBeTruthy()
    expect(screen.getByText(/peça os códigos ao contador/)).toBeTruthy()

    const withCodes = screen.getByTestId('service-fiscal-code-2')
    expect(
      within(withCodes).getByText(/Tributação nacional 17\.09\.01/),
    ).toBeTruthy()

    fireEvent.click(
      within(withoutCodes).getByRole('button', { name: 'Informar códigos' }),
    )
    const input = await screen.findByLabelText('Código de tributação nacional')
    if (!(input instanceof HTMLInputElement)) throw new Error('not an input')
    expect(input.value).toBe('')

    fireEvent.click(screen.getByRole('button', { name: 'Salvar códigos' }))
    expect(
      await screen.findByText('Informe o código de tributação nacional'),
    ).toBeTruthy()
    expect(screen.getByText('Escolha a regra de retenção do ISS')).toBeTruthy()
    expect(mocks.saveServiceCode).not.toHaveBeenCalled()
  })

  it('offers sourced suggestions for a calibration laboratory; using one fills the codes and saves nothing', async () => {
    mocks.getSettings.mockResolvedValue(settings())
    mocks.listServiceCodes.mockResolvedValue(SERVICES)
    renderPage()

    const withoutCodes = await screen.findByTestId('service-fiscal-code-1')
    fireEvent.click(
      within(withoutCodes).getByRole('button', { name: 'Informar códigos' }),
    )
    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Sugestões para laboratórios de calibração',
      }),
    )
    const calibration = await screen.findByTestId(
      'code-suggestion-calibration-physical',
    )
    expect(within(calibration).getByText(/17\.09\.01/)).toBeTruthy()
    expect(
      within(calibration).queryByText(/LC 116|Lei Complementar/),
    ).toBeNull()
    expect(
      within(calibration).getByRole('button', {
        name: 'Base legal: Lei Complementar nº 116, de 2003, lista de serviços, subitem 17.09',
      }),
    ).toBeTruthy()
    expect(screen.getByText(/Não é orientação tributária/)).toBeTruthy()
    expect(
      screen
        .getByRole('link', { name: 'Ler o guia fiscal' })
        .getAttribute('href'),
    ).toContain('/financeiro/nfse-guia-fiscal')

    fireEvent.click(within(calibration).getByRole('button', { name: 'Usar' }))
    const national = screen.getByLabelText('Código de tributação nacional')
    const nbs = screen.getByLabelText('Código NBS')
    if (
      !(national instanceof HTMLInputElement) ||
      !(nbs instanceof HTMLInputElement)
    ) {
      throw new Error('not inputs')
    }
    expect(national.value).toBe('170901')
    expect(nbs.value).toBe('114044200')
    expect(mocks.saveServiceCode).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Salvar códigos' }))
    expect(
      await screen.findByText('Escolha a regra de retenção do ISS'),
    ).toBeTruthy()
    expect(mocks.saveServiceCode).not.toHaveBeenCalled()
  })

  it('shows the settings read-only to someone who may not change them', async () => {
    mocks.canSave.value = false
    mocks.getSettings.mockResolvedValue(settings())
    mocks.listServiceCodes.mockResolvedValue(SERVICES)
    renderPage()

    expect(
      await screen.findByText(/Só proprietários e administradores alteram/),
    ).toBeTruthy()
    expect(
      screen.queryByRole('button', { name: 'Salvar configurações' }),
    ).toBeNull()
    expect(screen.queryByRole('button', { name: 'Editar' })).toBeNull()
  })
})

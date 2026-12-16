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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SubjectIdentifier } from '@calibra-facil/shared/subject-identifier'

const mocks = vi.hoisted(() => ({
  useSigningCertificatesData: vi.fn(),
  useSigningProfileData: vi.fn(),
  refetch: vi.fn(),
  setDefault: vi.fn(),
  upload: vi.fn(),
  setProfile: vi.fn(),
}))

vi.mock('@/hooks/use-dashboard-units', () => ({
  useDashboardUnits: () => ({
    isCheckingAccess: false,
    isConsolidated: false,
    selectedUnit: { id: 1, name: 'Matriz' },
  }),
}))
vi.mock('@/features/settings/queries', () => ({
  useSigningCertificatesData: mocks.useSigningCertificatesData,
  useSigningProfileData: mocks.useSigningProfileData,
}))
vi.mock('@/features/onboarding/step-hint', () => ({
  OnboardingStepHint: () => null,
}))
vi.mock('@/utils/api', () => ({
  calibraApi: {
    signingCertificates: {
      setDefault: mocks.setDefault,
      upload: mocks.upload,
      setProfile: mocks.setProfile,
    },
  },
}))

import { CertificatesSettingsPage } from './certificates-page'

const FUTURE = '2030-01-01T00:00:00.000Z'
const PAST = '2020-01-01T00:00:00.000Z'

const noIdentifier: SubjectIdentifier | null = null

function certificate(
  overrides: Partial<{
    id: number
    name: string
    status: 'valid' | 'expired' | 'not_yet_valid' | 'revoked'
    isDefault: boolean
    validUntil: string
    subjectIdentifier: SubjectIdentifier
    qualifiedService: {
      list?: 'eu' | 'uk'
      territory: string
      tspName: string
      serviceName: string
    }
  }> = {},
) {
  return {
    id: 1,
    unitId: 1,
    name: 'Certificado principal',
    serialNumber: '01',
    issuerCn: 'AC Teste',
    subjectCn: 'Laboratório Exemplo',
    validFrom: PAST,
    validUntil: FUTURE,
    isActive: true,
    isDefault: false,
    createdAt: PAST,
    createdByName: null,
    revokedAt: null,
    revokedReason: null,
    status: 'valid' as const,
    subjectIdentifier: noIdentifier,
    ...overrides,
  }
}

function load(
  certificates: Array<ReturnType<typeof certificate>>,
  overrides: Record<string, unknown> = {},
) {
  mocks.useSigningCertificatesData.mockReturnValue({
    data: {
      certificates,
      unit: { id: 1, name: 'Matriz' },
      requireSignature: false,
      unsignedIssuance: { enabled: false, reason: null },
      ...overrides,
    },
    isLoading: false,
    error: null,
    refetch: mocks.refetch,
  })
}

type ProfileName =
  | 'icp_brasil'
  | 'eu_seal_qualified_certificate'
  | 'pades_advanced'
  | 'named_release'
  | 'esign_simple'

function profileState(
  current: ProfileName,
  overrides: Record<string, unknown> = {},
) {
  return {
    current,
    stored: null,
    countryDefault: current,
    allowed: [current],
    country: 'BR',
    tsaUrl: null,
    serverTsaConfigured: false,
    trustLists: [
      { list: 'eu', sequenceNumber: 399, builtAt: '2026-12-15T02:26:36.372Z' },
    ],
    ...overrides,
  }
}

function useProfile(
  current: ProfileName,
  overrides: Record<string, unknown> = {},
) {
  mocks.useSigningProfileData.mockReturnValue({
    data: { profile: profileState(current, overrides) },
    isLoading: false,
  })
}

function renderPage() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <CertificatesSettingsPage />
    </QueryClientProvider>,
  )
}

vi.setConfig({ testTimeout: 15_000 })

beforeEach(() => {
  useProfile('icp_brasil', {
    allowed: ['icp_brasil', 'pades_advanced'],
  })
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('CertificatesSettingsPage signing strip', () => {
  it('signature required, no certificate: issuance is blocked, in both tiles', () => {
    load([], { requireSignature: true })
    renderPage()

    const strip = screen.getByLabelText('Situação da assinatura nesta unidade')
    expect(within(strip).getByText('Obrigatória')).toBeTruthy()
    expect(
      within(strip).getByText('Sem padrão, a emissão é bloqueada'),
    ).toBeTruthy()
    expect(
      within(strip).getByText(
        'Sem certificado padrão válido, a emissão é bloqueada',
      ),
    ).toBeTruthy()
    expect(within(strip).queryByText(/sai sem assinatura/)).toBeNull()
  })

  it('optional, never had a certificate: the certificate goes out unsigned', () => {
    load([])
    renderPage()

    const strip = screen.getByLabelText('Situação da assinatura nesta unidade')
    expect(within(strip).getByText('Opcional')).toBeTruthy()
    expect(
      within(strip).getByText('Sem certificado, a emissão sai sem assinatura'),
    ).toBeTruthy()
    expect(
      within(strip).getByText('Sem padrão: saem sem assinatura'),
    ).toBeTruthy()
  })

  it('optional but a revoked certificate is on record: blocked, never "sai sem assinatura"', () => {
    load([certificate({ status: 'revoked', isDefault: true })])
    renderPage()

    const strip = screen.getByLabelText('Situação da assinatura nesta unidade')
    expect(within(strip).getByText('Opcional · emissão bloqueada')).toBeTruthy()
    expect(
      within(strip).getByText(
        'A unidade já teve certificado: sem um padrão válido, a emissão é bloqueada',
      ),
    ).toBeTruthy()
    expect(within(strip).queryByText(/sai sem assinatura/)).toBeNull()
    expect(within(strip).queryByText(/saem sem assinatura/)).toBeNull()
  })

  it('an expired default certificate on an optional unit is blocked too', () => {
    load([
      certificate({ status: 'expired', isDefault: true, validUntil: PAST }),
    ])
    renderPage()
    expect(
      screen.getByText(
        'A unidade já teve certificado: sem um padrão válido, a emissão é bloqueada',
      ),
    ).toBeTruthy()
  })

  it('the "optional" confirmation does not promise unsigned issuance after a certificate existed', async () => {
    load(
      [certificate({ status: 'expired', isDefault: true, validUntil: PAST })],
      {
        requireSignature: true,
      },
    )
    renderPage()
    fireEvent.click(
      screen.getByRole('switch', { name: 'Assinatura obrigatória' }),
    )
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog.textContent).toContain('continua bloqueada')
    expect(dialog.textContent).not.toContain(
      'poderão ser emitidos sem assinatura',
    )
  })
})

describe('CertificatesSettingsPage valid certificate but no default', () => {
  it('tells the user to pick the existing valid one, not to upload another', () => {
    load([certificate({ id: 7, name: 'Reserva' })])
    renderPage()

    const strip = screen.getByLabelText('Situação da assinatura nesta unidade')
    expect(
      within(strip).getByText('Defina um padrão: há 1 certificado válido'),
    ).toBeTruthy()
    expect(within(strip).getByText('Defina um padrão na carteira')).toBeTruthy()
    expect(within(strip).queryByText('Envie um certificado A1')).toBeNull()
    expect(within(strip).queryByText(/Sem padrão, a emissão/)).toBeNull()
  })

  it('offers the action: one click sets the only valid certificate as the default', async () => {
    mocks.setDefault.mockResolvedValue({})
    load([certificate({ id: 7, name: 'Reserva' })])
    renderPage()

    const guidance = screen.getByTestId('set-default-guidance')
    expect(guidance.textContent).toContain('“Reserva” está válido')
    expect(guidance.textContent).toContain('a emissão fica bloqueada')
    fireEvent.click(
      within(guidance).getByRole('button', { name: 'Definir como padrão' }),
    )
    await waitFor(() =>
      expect(mocks.setDefault).toHaveBeenCalledWith({ params: { id: 7 } }),
    )
  })

  it('several valid ones: points at the star in the wallet instead of guessing', () => {
    load([certificate({ id: 1, name: 'A' }), certificate({ id: 2, name: 'B' })])
    renderPage()

    const guidance = screen.getByTestId('set-default-guidance')
    expect(guidance.textContent).toContain('Há 2 certificados válidos')
    expect(guidance.textContent).toContain('ícone de estrela')
    expect(within(guidance).queryByRole('button')).toBeNull()
  })

  it('no guidance when the default is usable, or when nothing valid exists', () => {
    load([
      certificate({ id: 1, isDefault: true }),
      certificate({ id: 2, name: 'Reserva' }),
    ])
    renderPage()
    expect(screen.queryByTestId('set-default-guidance')).toBeNull()
    cleanup()

    load([certificate({ status: 'expired', validUntil: PAST })])
    renderPage()
    expect(screen.queryByTestId('set-default-guidance')).toBeNull()
  })

  it('an expired default with a valid spare points at the spare', () => {
    load([
      certificate({
        id: 1,
        name: 'Velho',
        status: 'expired',
        isDefault: true,
        validUntil: PAST,
      }),
      certificate({ id: 2, name: 'Novo' }),
    ])
    renderPage()
    const guidance = screen.getByTestId('set-default-guidance')
    expect(guidance.textContent).toContain(
      'O certificado padrão não pode assinar',
    )
    expect(guidance.textContent).toContain('“Novo” está válido')
  })

  it('revoking the default states the certain outcome, derived from the policy', async () => {
    load([
      certificate({ id: 1, name: 'Padrão', isDefault: true }),
      certificate({ id: 2, name: 'Reserva' }),
    ])
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Revogar Padrão' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog.textContent).toContain(
      'a emissão será bloqueada até você definir outro dos 1 certificado válido como padrão',
    )
    expect(dialog.textContent).not.toContain('pode ser bloqueada')
  })

  it('revoking the default of a unit that issues unsigned says it goes out unsigned', async () => {
    load([certificate({ id: 1, name: 'Padrão', isDefault: true })], {
      unsignedIssuance: { enabled: true, reason: 'Decisão do laboratório' },
    })
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Revogar Padrão' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog.textContent).toContain('sair sem assinatura')
    expect(dialog.textContent).not.toContain('será bloqueada')
  })
})

describe('CertificatesSettingsPage list errors', () => {
  it('a failed load says what could not be read, with no raw error text, and a 403 says "Sem acesso"', () => {
    mocks.useSigningCertificatesData.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('Failed to fetch'),
      refetch: mocks.refetch,
    })
    renderPage()
    expect(
      screen.getByText(
        'Não foi possível carregar os certificados desta unidade',
      ),
    ).toBeTruthy()
    expect(screen.queryByText(/Failed to fetch/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    expect(mocks.refetch).toHaveBeenCalledOnce()
    cleanup()

    mocks.useSigningCertificatesData.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: Object.assign(new Error('x'), { status: 403 }),
      refetch: mocks.refetch,
    })
    renderPage()
    expect(screen.getByText('Sem acesso')).toBeTruthy()
  })
})

describe('CertificatesSettingsPage upload dialog', () => {
  it('forgets the name and the .p12 password after Cancel', async () => {
    load([])
    renderPage()

    fireEvent.click(
      screen.getAllByRole('button', { name: 'Adicionar certificado' })[0],
    )
    let dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('Nome do certificado'), {
      target: { value: 'Meu A1' },
    })
    fireEvent.change(within(dialog).getByLabelText('Senha do certificado'), {
      target: { value: 'segredo' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    fireEvent.click(
      screen.getAllByRole('button', { name: 'Adicionar certificado' })[0],
    )
    dialog = await screen.findByRole('dialog')
    const name = within(dialog).getByLabelText('Nome do certificado')
    const password = within(dialog).getByLabelText('Senha do certificado')
    if (
      !(name instanceof HTMLInputElement) ||
      !(password instanceof HTMLInputElement)
    ) {
      throw new Error('expected inputs')
    }
    expect(name.value).toBe('')
    expect(password.value).toBe('')
  })
})

describe('CertificatesSettingsPage upload in flight', () => {
  async function fillAndSubmit() {
    load([])
    renderPage()
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Adicionar certificado' })[0],
    )
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('Nome do certificado'), {
      target: { value: 'Meu A1' },
    })
    fireEvent.change(within(dialog).getByLabelText('Arquivo do certificado'), {
      target: { files: [new File(['x'], 'a1.p12')] },
    })
    fireEvent.change(within(dialog).getByLabelText('Senha do certificado'), {
      target: { value: 'segredo' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Adicionar' }))
    await within(dialog).findByRole('button', { name: 'Enviando...' })
    return dialog
  }

  it('Escape mid-upload does not close the dialog, and the failure stays visible', async () => {
    let fail: (error: Error) => void = () => undefined
    mocks.upload.mockReturnValue(
      new Promise((_resolve, reject) => {
        fail = reject
      }),
    )
    const dialog = await fillAndSubmit()

    fireEvent.keyDown(dialog, { key: 'Escape' })
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(screen.getByRole('dialog')).toBeTruthy()

    await waitFor(() => expect(mocks.upload).toHaveBeenCalled())
    fail(new Error('Senha do certificado incorreta'))
    expect(
      await screen.findByText('Senha do certificado incorreta'),
    ).toBeTruthy()
    const password = within(screen.getByRole('dialog')).getByLabelText(
      'Senha do certificado',
    )
    if (!(password instanceof HTMLInputElement)) throw new Error('input')
    expect(password.value).toBe('segredo')
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
})

describe('CertificatesSettingsPage row actions', () => {
  it('keeps the revoke icon in one column: a default or expired row reserves the star slot', () => {
    load([
      certificate({ id: 1, name: 'Padrão', isDefault: true }),
      certificate({ id: 2, name: 'Reserva' }),
    ])
    renderPage()

    const rows = within(
      screen.getByLabelText('Carteira de certificados'),
    ).getAllByRole('listitem')
    const buttons = (row: HTMLElement) =>
      Array.from(
        row.querySelectorAll('button, span[aria-hidden="true"].size-8'),
      )
    const defaultRow = rows.find((r) => r.textContent?.includes('Padrão'))
    const otherRow = rows.find((r) => r.textContent?.includes('Reserva'))
    if (!defaultRow || !otherRow) throw new Error('rows not found')
    expect(buttons(defaultRow)).toHaveLength(3)
    expect(buttons(otherRow)).toHaveLength(3)
  })
})

describe('CertificatesSettingsPage signing profiles', () => {
  it('a Brazilian lab keeps the ICP-Brasil wallet and sees the profile it uses', () => {
    load([certificate({ isDefault: true })])
    renderPage()

    expect(
      screen.getByRole('heading', { name: 'Certificados ICP-Brasil' }),
    ).toBeTruthy()
    const row = screen.getByTestId('signing-profile-icp_brasil')
    expect(within(row).getByText('Em uso')).toBeTruthy()
    expect(within(row).getByText('Padrão do país')).toBeTruthy()
    expect(
      within(screen.getByTestId('signing-profile-pades_advanced')).getByRole(
        'button',
        { name: 'Usar este perfil' },
      ),
    ).toBeTruthy()
  })

  it('a Brazilian certificate names its CNPJ in the details, with the mask, and nowhere in the row', async () => {
    load([
      certificate({
        isDefault: true,
        subjectIdentifier: {
          scheme: 'BR_CNPJ',
          value: '12345678000195',
          country: 'BR',
        },
      }),
    ])
    renderPage()

    expect(screen.queryByTestId('subject-identifier')).toBeNull()
    fireEvent.click(
      screen.getByRole('button', { name: 'Visualizar Certificado principal' }),
    )
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('CNPJ')).toBeTruthy()
    expect(within(dialog).getByText('12.345.678/0001-95')).toBeTruthy()
  })

  it('a certificate with no identifier says so in the details', async () => {
    load([certificate({ isDefault: true })])
    renderPage()

    fireEvent.click(
      screen.getByRole('button', { name: 'Visualizar Certificado principal' }),
    )
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('CPF/CNPJ')).toBeTruthy()
    expect(within(dialog).getByText('Não informado')).toBeTruthy()
  })

  it('an EU seal lab sees the seal wallet, the TSA it needs and the trusted list it is checked against', () => {
    useProfile('eu_seal_qualified_certificate', {
      country: 'FR',
      allowed: ['eu_seal_qualified_certificate', 'pades_advanced'],
    })
    load([
      certificate({
        isDefault: true,
        subjectIdentifier: {
          scheme: 'EU_VAT',
          value: 'FR12345678901',
          country: 'FR',
        },
      }),
    ])
    renderPage()

    expect(
      screen.getByRole('heading', { name: 'Assinatura dos certificados' }),
    ).toBeTruthy()
    expect(screen.getByTestId('subject-identifier').textContent).toBe(
      'Número de IVA intracomunitário FR12345678901',
    )
    const tsa = screen.getByTestId('signing-tsa')
    expect(within(tsa).getByText('Não configurada')).toBeTruthy()
    expect(
      within(screen.getByTestId('signing-eu-trust-list')).getByText(/nº 399/),
    ).toBeTruthy()
  })

  it('a UK seal lab sees both lists it is checked against and which one named its provider', async () => {
    useProfile('eu_seal_qualified_certificate', {
      country: 'GB',
      allowed: ['pades_advanced', 'eu_seal_qualified_certificate'],
      trustLists: [
        { list: 'uk', sequenceNumber: 36, builtAt: '2026-12-15T07:00:00.000Z' },
        {
          list: 'eu',
          sequenceNumber: 399,
          builtAt: '2026-12-15T07:00:00.000Z',
        },
      ],
    })
    load([
      certificate({
        isDefault: true,
        subjectIdentifier: {
          scheme: 'GB_VAT',
          value: 'GB123456789',
          country: 'GB',
        },
        qualifiedService: {
          list: 'eu',
          territory: 'IE',
          tspName: 'Fixture QTSP',
          serviceName: 'Qualified seals',
        },
      }),
    ])
    renderPage()

    expect(screen.getByTestId('subject-identifier').textContent).toBe(
      'Número de VAT (Reino Unido) GB123456789',
    )
    const uk = screen.getByTestId('signing-uk-trust-list')
    expect(
      within(uk).getByText('Lista de confiança do Reino Unido'),
    ).toBeTruthy()
    expect(within(uk).getByText(/Reino Unido nº 36/)).toBeTruthy()
    expect(
      within(screen.getByTestId('signing-eu-trust-list')).getByText(
        /reconhece os prestadores qualificados da UE/,
      ),
    ).toBeTruthy()
    fireEvent.click(
      screen.getByRole('button', { name: 'Visualizar Certificado principal' }),
    )
    expect(
      (await screen.findByTestId('qualified-service-list')).textContent,
    ).toBe('União Europeia')
  })

  it('named release hides the wallet and the signing policy, and explains what prints instead', () => {
    useProfile('named_release', {
      country: 'DE',
      allowed: [
        'eu_seal_qualified_certificate',
        'pades_advanced',
        'named_release',
      ],
    })
    load([])
    renderPage()

    expect(screen.queryByText('Carteira')).toBeNull()
    expect(screen.queryByText('Política de assinatura')).toBeNull()
    expect(
      screen.getByTestId('signing-without-certificate').textContent,
    ).toMatch(/nomeia, por escrito, quem o liberou/)
    expect(
      screen.queryByRole('button', { name: 'Adicionar certificado' }),
    ).toBeNull()
  })

  it('switching profile asks first and sends the chosen profile with the current TSA', async () => {
    mocks.setProfile.mockResolvedValue({
      profile: profileState('pades_advanced'),
    })
    load([certificate({ isDefault: true })])
    renderPage()

    fireEvent.click(
      within(screen.getByTestId('signing-profile-pades_advanced')).getByRole(
        'button',
        { name: 'Usar este perfil' },
      ),
    )
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText(/já emitidos não mudam/)).toBeTruthy()
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Usar este perfil' }),
    )

    await waitFor(() =>
      expect(mocks.setProfile).toHaveBeenCalledWith({
        body: { profile: 'pades_advanced', tsaUrl: null },
      }),
    )
  })

  it('an upload refused for an EU seal shows why in the UI language', async () => {
    useProfile('eu_seal_qualified_certificate', { country: 'FR' })
    const refusal = Object.assign(
      new Error('O certificado não é qualificado'),
      {
        payload: {
          details: {
            reason: 'NOT_A_SEAL',
            profile: 'eu_seal_qualified_certificate',
          },
        },
      },
    )
    mocks.upload.mockRejectedValue(refusal)
    load([])
    renderPage()

    fireEvent.click(
      screen.getAllByRole('button', { name: 'Adicionar certificado' })[0],
    )
    const dialog = await screen.findByRole('dialog')
    expect(
      within(dialog).getByText(
        'Adicionar certificado qualificado de selo eletrônico',
      ),
    ).toBeTruthy()
    fireEvent.change(within(dialog).getByLabelText('Nome do certificado'), {
      target: { value: 'Selo' },
    })
    fireEvent.change(within(dialog).getByLabelText('Senha do certificado'), {
      target: { value: 'pw' },
    })
    const file = new File(['p12'], 'selo.p12', { type: 'application/x-pkcs12' })
    fireEvent.change(within(dialog).getByLabelText('Arquivo do certificado'), {
      target: { files: [file] },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Adicionar' }))

    expect(
      await within(dialog).findByText(
        /não é um selo eletrônico da organização/,
      ),
    ).toBeTruthy()
  })
})

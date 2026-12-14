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

const mocks = vi.hoisted(() => ({
  listDocuments: vi.fn(),
  linkDocument: vi.fn(),
  removeDocument: vi.fn(),
  getDocumentFile: vi.fn(),
  importDocument: vi.fn(),
  checkIssue: vi.fn(),
  prepareIssue: vi.fn(),
  confirmIssue: vi.fn(),
  resendIssue: vi.fn(),
  cancelDocument: vi.fn(),
}))

const toasts = vi.hoisted(() => ({
  success: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
}))

vi.mock('@calibra-facil/ui/toast-facade', () => ({ toast: toasts }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    hash,
    params: _params,
    ...rest
  }: React.PropsWithChildren<Record<string, unknown>>) => (
    <a href={`${String(to)}${hash ? `#${String(hash)}` : ''}`} {...rest}>
      {children}
    </a>
  ),
}))

vi.mock('@/utils/api', () => ({
  calibraApi: { nfse: mocks },
}))

import { NfseSection } from './nfse-section'

const KEY = '3550308221122233300018100000000000122612000015A7K3'

function note(overrides: Record<string, unknown> = {}) {
  return {
    id: 9,
    publicId: 'a-public-id',
    billingDocumentId: 7,
    source: 'linked',
    status: 'AUTHORIZED',
    environment: 'production',
    accessKey: KEY,
    nfseNumber: '12',
    dpsSeries: 1,
    dpsNumber: 5,
    issuedAt: '2026-12-10T17:32:07.000Z',
    competenceDate: '2026-12-09T00:00:00.000Z',
    nationalTaxCode: '170901',
    description: 'Calibração',
    serviceAmountCents: 45000,
    netAmountCents: 45000,
    customerTaxId: '45997418000153',
    customerName: 'CLIENTE FIXTURE SA',
    hasXml: true,
    hasPdf: false,
    verifiedAt: null,
    signatureVerified: false,
    rejections: [],
    cancelReason: null,
    canceledAt: null,
    consultUrl: `https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=${KEY}`,
    lines: [],
    draft: null,
    sendAttempts: 0,
    lastError: null,
    heldNoteAccessKey: null,
    createdAt: '2026-12-10T18:00:00.000Z',
    ...overrides,
  }
}

function renderSection(canManage = true) {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <NfseSection billingDocumentId={7} currency="BRL" canManage={canManage} />
    </QueryClientProvider>,
  )
}

const NO_CHECK = {
  canIssue: true,
  environment: 'restricted_production',
  noteCount: 1,
  blockers: [],
}

beforeEach(() => {
  mocks.checkIssue.mockResolvedValue(NO_CHECK)
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('NfseSection', () => {
  it('says there is no note yet and offers to link one', async () => {
    mocks.listDocuments.mockResolvedValue({ data: [] })
    renderSection()
    expect(
      await screen.findByText(/Nenhuma NFS-e para este documento/),
    ).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Vincular NFS-e' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Emitir NFS-e' })).toBeTruthy()
    expect(mocks.listDocuments).toHaveBeenCalledWith({
      query: { billingDocumentId: 7 },
    })
  })

  it('shows a linked note with its number, key, status and what it still lacks', async () => {
    mocks.listDocuments.mockResolvedValue({ data: [note()] })
    renderSection()
    const card = await screen.findByTestId('nfse-9')
    expect(within(card).getByText('NFS-e nº 12')).toBeTruthy()
    expect(within(card).getByText('Autorizada')).toBeTruthy()
    expect(within(card).getByText('Emitida fora do sistema')).toBeTruthy()
    expect(within(card).getByText('Não conferida')).toBeTruthy()
    expect(within(card).getByText(/3550 3082 2112/)).toBeTruthy()
    expect(
      within(card)
        .getByText('Consulta pública')
        .closest('a')
        ?.getAttribute('href'),
    ).toBe(`https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=${KEY}`)
    expect(
      within(card).getByRole('button', { name: 'Baixar XML' }),
    ).toBeTruthy()
    expect(
      within(card).queryByRole('button', { name: 'Baixar DANFSe' }),
    ).toBeNull()
  })

  it('marks a test note and shows the national system’s refusal as it came', async () => {
    mocks.listDocuments.mockResolvedValue({
      data: [
        note({
          source: 'issued',
          status: 'REJECTED',
          environment: 'restricted_production',
          accessKey: null,
          nfseNumber: null,
          consultUrl: null,
          hasXml: false,
          rejections: [
            {
              code: 'E0312',
              message: 'O município do tomador não corresponde ao cadastro.',
            },
          ],
        }),
      ],
    })
    renderSection()
    const card = await screen.findByTestId('nfse-9')
    expect(within(card).getByText('Rejeitada')).toBeTruthy()
    expect(within(card).getByText('Produção restrita (testes)')).toBeTruthy()
    expect(within(card).getByText('E0312')).toBeTruthy()
    expect(
      within(card).getByText(
        /O município do tomador não corresponde ao cadastro\./,
      ),
    ).toBeTruthy()
    expect(
      within(card).queryByRole('button', { name: 'Desvincular' }),
    ).toBeNull()
  })

  it('links by access key and shows what to check afterwards', async () => {
    mocks.listDocuments.mockResolvedValue({ data: [] })
    mocks.linkDocument.mockResolvedValue({
      data: note(),
      warnings: ['amount_differs', 'not_verified'],
    })
    renderSection()
    fireEvent.click(
      await screen.findByRole('button', { name: 'Vincular NFS-e' }),
    )

    fireEvent.click(
      await screen.findByRole('button', { name: 'Vincular nota' }),
    )
    expect(
      await screen.findByText(
        'Informe a chave de acesso ou envie o XML da NFS-e',
      ),
    ).toBeTruthy()
    expect(mocks.linkDocument).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText('Chave de acesso'), {
      target: { value: KEY.slice(0, 20) },
    })
    expect(screen.getByText('20 de 50')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Chave de acesso'), {
      target: { value: KEY },
    })
    expect(screen.getByText('Chave completa')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Vincular nota' }))
    await waitFor(() => expect(mocks.linkDocument).toHaveBeenCalledTimes(1))
    expect(mocks.linkDocument.mock.calls[0]?.[0]).toEqual({
      body: {
        billingDocumentId: 7,
        accessKey: KEY,
        xmlBase64: null,
        pdfBase64: null,
      },
    })
    expect(
      await screen.findByText(
        'O valor do serviço na nota é diferente do total deste documento.',
      ),
    ).toBeTruthy()
    expect(
      screen.getByText('A nota ainda não foi conferida no sistema nacional.'),
    ).toBeTruthy()
  })

  it('keeps the dialog open with the server’s reason when the link is refused', async () => {
    mocks.listDocuments.mockResolvedValue({ data: [] })
    mocks.linkDocument.mockRejectedValue(
      new Error('Esta NFS-e foi emitida por outro prestador'),
    )
    renderSection()
    fireEvent.click(
      await screen.findByRole('button', { name: 'Vincular NFS-e' }),
    )
    fireEvent.change(await screen.findByLabelText('Chave de acesso'), {
      target: { value: KEY },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Vincular nota' }))
    expect(
      await screen.findByText('Esta NFS-e foi emitida por outro prestador'),
    ).toBeTruthy()
    expect(screen.getByLabelText('Chave de acesso')).toBeTruthy()
  })

  it('unlinks a linked note after a confirmation that says the note itself stays valid', async () => {
    mocks.listDocuments.mockResolvedValue({ data: [note()] })
    mocks.removeDocument.mockResolvedValue(undefined)
    renderSection()
    const card = await screen.findByTestId('nfse-9')
    fireEvent.click(
      within(card).getByRole('button', { name: 'Mais ações da NFS-e nº 12' }),
    )
    fireEvent.click(
      await screen.findByRole('menuitem', { name: 'Desvincular' }),
    )
    expect(await screen.findByText(/A nota em si não muda/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Desvincular' }))
    await waitFor(() =>
      expect(mocks.removeDocument).toHaveBeenCalledWith({ params: { id: 9 } }),
    )
  })

  it('checks a note in the national system and says the record was filled in', async () => {
    mocks.listDocuments.mockResolvedValue({ data: [note()] })
    mocks.importDocument.mockResolvedValue({
      data: note({ verifiedAt: '2026-12-13T12:00:00.000Z' }),
      result: {
        environment: 'production',
        remoteState: 'authorized',
        updatedFields: ['issuedAt'],
      },
    })
    renderSection()
    const card = await screen.findByTestId('nfse-9')
    fireEvent.click(
      within(card).getByRole('button', {
        name: 'Conferir no sistema nacional',
      }),
    )
    await waitFor(() =>
      expect(mocks.importDocument).toHaveBeenCalledWith({ params: { id: 9 } }),
    )
    await waitFor(() =>
      expect(toasts.success).toHaveBeenCalledWith(
        'NFS-e conferida: os dados do registro foram atualizados com os da nota.',
      ),
    )
    await waitFor(() => expect(mocks.listDocuments).toHaveBeenCalledTimes(2))
  })

  it('warns when the national system says the note was canceled, and shows its refusal as it came', async () => {
    mocks.listDocuments.mockResolvedValue({
      data: [note({ verifiedAt: '2026-12-12T12:00:00.000Z' })],
    })
    mocks.importDocument.mockResolvedValueOnce({
      data: note({ status: 'CANCELED' }),
      result: {
        environment: 'production',
        remoteState: 'canceled',
        updatedFields: [],
      },
    })
    renderSection()
    const card = await screen.findByTestId('nfse-9')
    const again = async () => {
      fireEvent.click(
        within(card).getByRole('button', { name: 'Mais ações da NFS-e nº 12' }),
      )
      fireEvent.click(
        await screen.findByRole('menuitem', { name: 'Conferir de novo' }),
      )
    }
    await again()
    await waitFor(() =>
      expect(toasts.warning).toHaveBeenCalledWith(
        expect.stringContaining('foi cancelada'),
      ),
    )
    expect(toasts.success).not.toHaveBeenCalled()

    mocks.importDocument.mockRejectedValueOnce(
      new Error('O sistema nacional da NFS-e recusou o certificado digital'),
    )
    await again()
    await waitFor(() =>
      expect(toasts.error).toHaveBeenCalledWith(
        'O sistema nacional da NFS-e recusou o certificado digital',
      ),
    )
  })

  it('marks a linked note whose uploaded XML could not be verified, until it is checked in the national system', async () => {
    mocks.listDocuments.mockResolvedValue({
      data: [
        note({ id: 9, hasXml: true, signatureVerified: false }),
        note({ id: 10, hasXml: true, signatureVerified: true }),
        note({
          id: 11,
          hasXml: true,
          signatureVerified: false,
          verifiedAt: '2026-12-12T12:00:00.000Z',
        }),
        note({ id: 12, hasXml: false, signatureVerified: false }),
      ],
    })
    renderSection()
    const unverified = await screen.findByTestId('nfse-9')
    expect(
      within(unverified).getByText('Assinatura não verificada'),
    ).toBeTruthy()
    for (const id of [10, 11, 12]) {
      expect(
        within(screen.getByTestId(`nfse-${id}`)).queryByText(
          'Assinatura não verificada',
        ),
      ).toBeNull()
    }
  })

  it('is read-only for someone who may not manage finance', async () => {
    mocks.listDocuments.mockResolvedValue({ data: [note()] })
    renderSection(false)
    const card = await screen.findByTestId('nfse-9')
    expect(screen.queryByRole('button', { name: 'Vincular NFS-e' })).toBeNull()
    expect(
      within(card).queryByRole('button', { name: 'Desvincular' }),
    ).toBeNull()
    expect(
      within(card).queryByRole('button', {
        name: 'Conferir no sistema nacional',
      }),
    ).toBeNull()
    expect(
      within(card).getByRole('button', { name: 'Baixar XML' }),
    ).toBeTruthy()
  })
})

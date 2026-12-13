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
  requestDanfse: vi.fn(),
}))

const toasts = vi.hoisted(() => ({
  success: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
}))

vi.mock('@/utils/api', () => ({
  calibraApi: { nfse: mocks },
}))
vi.mock('@calibra-facil/ui/toast-facade', () => ({ toast: toasts }))

import { NfseSection } from './nfse-section'
import { draftFixture } from './test-fixtures'

const KEY = '3550308221122233300018100000000000122612000015A7K3'

function note(overrides: Record<string, unknown> = {}) {
  return {
    id: 9,
    publicId: 'a-public-id',
    billingDocumentId: 7,
    source: 'issued',
    status: 'DRAFT',
    environment: 'restricted_production',
    accessKey: null,
    nfseNumber: null,
    dpsSeries: null,
    dpsNumber: null,
    issuedAt: null,
    competenceDate: '2026-12-09T00:00:00.000Z',
    nationalTaxCode: '170901',
    description: 'Calibração de balança',
    serviceAmountCents: 45000,
    netAmountCents: 45000,
    customerTaxId: '45997418000153',
    customerName: 'Cliente Fixture SA',
    hasXml: false,
    hasPdf: false,
    verifiedAt: null,
    rejections: [],
    cancelReason: null,
    canceledAt: null,
    consultUrl: null,
    lines: [{ billingDocumentItemId: 3, amountCents: 45000 }],
    draft: draftFixture(),
    sendAttempts: 0,
    lastError: null,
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

const READY = {
  canIssue: true,
  environment: 'restricted_production',
  noteCount: 1,
  blockers: [],
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('issuing an NFS-e', () => {
  it('says why a note cannot be issued and offers nothing to send', async () => {
    mocks.listDocuments.mockResolvedValue({ data: [] })
    mocks.checkIssue.mockResolvedValue({
      canIssue: false,
      environment: 'restricted_production',
      noteCount: 0,
      blockers: [
        {
          code: 'lines_without_codes',
          message:
            'Há linhas sem códigos fiscais. O sistema não escolhe um código fiscal: peça os códigos ao contador.',
        },
      ],
    })
    renderSection()
    fireEvent.click(await screen.findByRole('button', { name: 'Emitir NFS-e' }))
    expect(
      await screen.findByText('Esta nota ainda não pode ser emitida'),
    ).toBeTruthy()
    expect(screen.getByText(/peça os códigos ao contador/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Preparar nota' })).toBeNull()
    expect(screen.queryByLabelText(/Data em que o serviço/)).toBeNull()
    expect(mocks.prepareIssue).not.toHaveBeenCalled()
  })

  it('asks where and when the service was rendered, with nothing preselected, before preparing', async () => {
    mocks.listDocuments.mockResolvedValue({ data: [] })
    mocks.checkIssue.mockResolvedValue(READY)
    renderSection()
    fireEvent.click(await screen.findByRole('button', { name: 'Emitir NFS-e' }))
    const prepare = await screen.findByRole('button', { name: 'Preparar nota' })
    // The test environment is named before anything is asked.
    expect(screen.getByText(/não tem valor fiscal/)).toBeTruthy()

    fireEvent.click(prepare)
    expect(
      await screen.findByText('Informe onde o serviço foi prestado'),
    ).toBeTruthy()
    expect(
      screen.getByText('Informe a data em que o serviço foi concluído'),
    ).toBeTruthy()
    expect(mocks.prepareIssue).not.toHaveBeenCalled()
  })

  it('prepares the draft, then shows the whole declaration and sends only when the person confirms', async () => {
    mocks.listDocuments.mockResolvedValue({ data: [] })
    mocks.checkIssue.mockResolvedValue(READY)
    mocks.prepareIssue.mockResolvedValue({ data: [note()] })
    mocks.confirmIssue.mockResolvedValue({
      data: note({ status: 'SENT', draft: null, dpsNumber: 5 }),
    })
    renderSection()
    fireEvent.click(await screen.findByRole('button', { name: 'Emitir NFS-e' }))
    fireEvent.click(
      await screen.findByRole('radio', { name: 'No laboratório' }),
    )
    fireEvent.change(
      screen.getByLabelText('Data em que o serviço foi concluído'),
      { target: { value: '2026-12-09' } },
    )
    fireEvent.click(screen.getByRole('button', { name: 'Preparar nota' }))

    await waitFor(() =>
      expect(mocks.prepareIssue).toHaveBeenCalledWith({
        body: {
          billingDocumentId: 7,
          servicePlace: 'provider',
          competenceDate: '2026-12-09',
        },
      }),
    )

    // Preparing sent nothing: the confirmation is its own step.
    const confirm = await screen.findByRole('button', {
      name: 'Confirmar e enviar a nota de teste',
    })
    expect(mocks.confirmIssue).not.toHaveBeenCalled()
    expect(screen.getByText('11.222.333/0001-81')).toBeTruthy()
    expect(screen.getByText('45.997.418/0001-53')).toBeTruthy()
    expect(screen.getByText('170901 (item 17.09 da LC 116)')).toBeTruthy()
    expect(screen.getByText('No laboratório · São Paulo/SP')).toBeTruthy()
    expect(
      screen.getByText('Calibração de balança; Ref. documento FAT-12'),
    ).toBeTruthy()

    fireEvent.click(confirm)
    await waitFor(() =>
      expect(mocks.confirmIssue).toHaveBeenCalledWith({ params: { id: 9 } }),
    )
    await waitFor(() =>
      expect(toasts.success).toHaveBeenCalledWith(
        'NFS-e enviada ao sistema nacional',
      ),
    )
  })

  it('a production draft says the note has fiscal value on the confirmation', async () => {
    mocks.listDocuments.mockResolvedValue({
      data: [
        note({
          environment: 'production',
          draft: draftFixture({ environment: 'production' }),
        }),
      ],
    })
    renderSection()
    const card = await screen.findByTestId('nfse-9')
    fireEvent.click(
      within(card).getByRole('button', { name: 'Conferir e enviar' }),
    )
    expect(await screen.findByText(/Esta nota tem valor fiscal/)).toBeTruthy()
    expect(
      screen.getByRole('button', { name: 'Confirmar e emitir a nota' }),
    ).toBeTruthy()
    // Going back sends nothing.
    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }))
    expect(mocks.confirmIssue).not.toHaveBeenCalled()
  })

  it('keeps the confirmation open with the server’s reason when it refuses', async () => {
    mocks.listDocuments.mockResolvedValue({ data: [note()] })
    mocks.confirmIssue.mockRejectedValue(
      new Error(
        'O ambiente da NFS-e mudou depois que este rascunho foi preparado.',
      ),
    )
    renderSection()
    const card = await screen.findByTestId('nfse-9')
    fireEvent.click(
      within(card).getByRole('button', { name: 'Conferir e enviar' }),
    )
    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Confirmar e enviar a nota de teste',
      }),
    )
    expect(await screen.findByText(/O ambiente da NFS-e mudou/)).toBeTruthy()
  })

  it('a draft can be discarded; a note that waits shows why and can be sent again', async () => {
    mocks.listDocuments.mockResolvedValue({
      data: [
        note(),
        note({
          id: 10,
          status: 'SENT',
          draft: null,
          dpsNumber: 5,
          sendAttempts: 5,
          lastError: 'O sistema nacional está indisponível: HTTP 503',
        }),
      ],
    })
    mocks.removeDocument.mockResolvedValue(undefined)
    mocks.resendIssue.mockResolvedValue({ data: note({ id: 10 }) })
    renderSection()

    const waiting = await screen.findByTestId('nfse-10')
    expect(
      within(waiting).getByText(/O sistema nacional está indisponível/),
    ).toBeTruthy()
    expect(
      within(waiting).getByText(/nunca cria uma segunda nota/),
    ).toBeTruthy()
    // A note that waits can be neither removed nor canceled.
    expect(
      within(waiting).queryByRole('button', { name: /Remover|Descartar/ }),
    ).toBeNull()
    fireEvent.click(
      within(waiting).getByRole('button', { name: 'Enviar de novo' }),
    )
    await waitFor(() =>
      expect(mocks.resendIssue).toHaveBeenCalledWith({ params: { id: 10 } }),
    )

    const draft = screen.getByTestId('nfse-9')
    fireEvent.click(within(draft).getByRole('button', { name: 'Descartar' }))
    expect(
      await screen.findByText(/Nada foi enviado ao sistema nacional/),
    ).toBeTruthy()
    const confirm = screen.getAllByRole('button', { name: 'Descartar' }).at(-1)
    if (!confirm) throw new Error('no confirm button')
    fireEvent.click(confirm)
    await waitFor(() =>
      expect(mocks.removeDocument).toHaveBeenCalledWith({ params: { id: 9 } }),
    )
  })

  it('cancels an authorised note with a reason of at least 15 characters', async () => {
    mocks.listDocuments.mockResolvedValue({
      data: [
        note({
          status: 'AUTHORIZED',
          environment: 'production',
          draft: null,
          accessKey: KEY,
          nfseNumber: '12',
        }),
      ],
    })
    mocks.cancelDocument.mockResolvedValue({
      data: note({ status: 'CANCELED', draft: null }),
    })
    renderSection()
    const card = await screen.findByTestId('nfse-9')
    // An authorised production note cannot be removed, only canceled.
    expect(
      within(card).queryByRole('button', { name: /Remover|Descartar/ }),
    ).toBeNull()
    fireEvent.click(within(card).getByRole('button', { name: 'Cancelar nota' }))

    const submit = await screen.findByRole('button', {
      name: 'Cancelar a nota',
    })
    fireEvent.click(submit)
    expect(
      await screen.findByText('Escolha o motivo do cancelamento'),
    ).toBeTruthy()
    expect(mocks.cancelDocument).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('radio', { name: 'Erro na emissão' }))
    fireEvent.change(screen.getByLabelText('Explicação'), {
      target: { value: 'Valor do serviço informado errado.' },
    })
    fireEvent.click(submit)
    await waitFor(() =>
      expect(mocks.cancelDocument).toHaveBeenCalledWith({
        params: { id: 9 },
        body: {
          reason: 'issuance_error',
          text: 'Valor do serviço informado errado.',
        },
      }),
    )
  })

  it('offers to generate the DANFSe of a note that has its XML and no PDF yet', async () => {
    mocks.listDocuments.mockResolvedValue({
      data: [
        note({
          status: 'AUTHORIZED',
          draft: null,
          accessKey: KEY,
          nfseNumber: '12',
          hasXml: true,
          hasPdf: false,
        }),
      ],
    })
    mocks.requestDanfse.mockResolvedValue({ data: note() })
    renderSection()
    const card = await screen.findByTestId('nfse-9')
    expect(
      within(card).queryByRole('button', { name: 'Baixar DANFSe' }),
    ).toBeNull()
    fireEvent.click(within(card).getByRole('button', { name: 'Gerar DANFSe' }))
    await waitFor(() =>
      expect(mocks.requestDanfse).toHaveBeenCalledWith({ params: { id: 9 } }),
    )
    await waitFor(() =>
      expect(toasts.success).toHaveBeenCalledWith(
        'O DANFSe está sendo gerado e aparece aqui em instantes',
      ),
    )
  })

  it('offers nothing that issues to someone who may not manage finance', async () => {
    mocks.listDocuments.mockResolvedValue({ data: [note()] })
    renderSection(false)
    const card = await screen.findByTestId('nfse-9')
    expect(screen.queryByRole('button', { name: 'Emitir NFS-e' })).toBeNull()
    expect(
      within(card).queryByRole('button', { name: 'Conferir e enviar' }),
    ).toBeNull()
  })
})

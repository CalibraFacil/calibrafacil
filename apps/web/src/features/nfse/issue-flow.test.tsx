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
  closeHeldDocument: vi.fn(),
  requestDanfse: vi.fn(),
}))

const toasts = vi.hoisted(() => ({
  info: vi.fn(),
  success: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
}))

vi.mock('@/utils/api', () => ({
  calibraApi: { nfse: mocks },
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
    signatureVerified: false,
    rejections: [],
    cancelReason: null,
    canceledAt: null,
    consultUrl: null,
    lines: [{ billingDocumentItemId: 3, amountCents: 45000 }],
    draft: draftFixture(),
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
      <NfseSection
        billingDocumentId={7}
        currency="BRL"
        canManage={canManage}
        customerId={31}
      />
    </QueryClientProvider>,
  )
}

const IBSCBS_READY = {
  requiredFrom: '2027-01-01',
  gapsAtLab: [],
  gapsOnSite: [],
  addsToTotal: false,
}

const READY = {
  canIssue: true,
  environment: 'restricted_production',
  noteCount: 1,
  blockers: [],
  ibsCbs: IBSCBS_READY,
}

const LINES_HELD = {
  canIssue: false,
  environment: 'restricted_production',
  noteCount: 0,
  blockers: [
    {
      code: 'nothing_to_invoice',
      message: 'Todas as linhas deste documento já têm NFS-e.',
    },
  ],
}

beforeEach(() => {
  mocks.checkIssue.mockResolvedValue(LINES_HELD)
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('issuing an NFS-e', () => {
  it('says why a note cannot be issued, where to fix it, and offers nothing to send', async () => {
    mocks.listDocuments.mockResolvedValue({ data: [] })
    mocks.checkIssue.mockResolvedValue({
      canIssue: false,
      environment: 'restricted_production',
      noteCount: 0,
      ibsCbs: IBSCBS_READY,
      blockers: [
        {
          code: 'lines_without_codes',
          message:
            'Há linhas sem códigos fiscais. O sistema não escolhe um código fiscal: peça os códigos ao contador.',
        },
        {
          code: 'customer_tax_id_invalid',
          message: 'O cliente não tem um CNPJ ou CPF válido.',
        },
      ],
    })
    renderSection()
    expect(await screen.findByText('Antes de emitir a NFS-e')).toBeTruthy()
    expect(screen.getByText(/peça os códigos ao contador/)).toBeTruthy()
    expect(
      screen
        .getByRole('link', { name: 'Abrir as configurações da NFS-e' })
        .getAttribute('href'),
    ).toBe('/dashboard/settings/nfse#codigos-fiscais')
    expect(
      screen.getByRole('link', { name: 'Abrir o cadastro do cliente' }),
    ).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Emitir NFS-e' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Vincular NFS-e' })).toBeTruthy()
    expect(mocks.prepareIssue).not.toHaveBeenCalled()
  })

  it('when the integration of the unit issues the notes, offers to link and nothing that issues', async () => {
    mocks.listDocuments.mockResolvedValue({ data: [] })
    mocks.checkIssue.mockResolvedValue({
      canIssue: false,
      environment: 'production',
      noteCount: 1,
      blockers: [
        {
          code: 'erp_issues_notes',
          message: 'As cobranças desta unidade vão para o Omie.',
        },
      ],
    })
    renderSection()
    expect(
      await screen.findByText(
        'As notas desta unidade são emitidas pela integração financeira',
      ),
    ).toBeTruthy()
    expect(
      screen.getByText('As cobranças desta unidade vão para o Omie.'),
    ).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Emitir NFS-e' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Vincular NFS-e' })).toBeTruthy()
    expect(
      screen
        .getByRole('link', { name: 'Abrir a integração financeira' })
        .getAttribute('href'),
    ).toBe('/dashboard/finance/erp')
  })

  it('says so when the check itself fails, and still offers to link', async () => {
    mocks.listDocuments.mockResolvedValue({ data: [] })
    mocks.checkIssue.mockRejectedValue(
      new Error('Erro ao verificar a emissão da NFS-e'),
    )
    renderSection()
    expect(
      await screen.findByText('Erro ao verificar a emissão da NFS-e'),
    ).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Emitir NFS-e' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Vincular NFS-e' })).toBeTruthy()
  })

  it('offers to issue again on the refused note only while the lines are free', async () => {
    const refused = note({
      status: 'REJECTED',
      draft: null,
      dpsNumber: 5,
      rejections: [{ code: 'E0312', message: 'Código não administrado.' }],
    })
    mocks.listDocuments.mockResolvedValue({ data: [refused] })
    mocks.checkIssue.mockResolvedValue(READY)
    renderSection()
    const card = await screen.findByTestId('nfse-9')
    expect(within(card).getByText(/é uma nova declaração/)).toBeTruthy()
    fireEvent.click(
      await within(card).findByRole('button', { name: 'Emitir de novo' }),
    )
    expect(
      await screen.findByRole('button', { name: 'Preparar nota' }),
    ).toBeTruthy()
    cleanup()

    mocks.checkIssue.mockResolvedValue(LINES_HELD)
    renderSection()
    const held = await screen.findByTestId('nfse-9')
    await waitFor(() => expect(mocks.checkIssue).toHaveBeenCalledTimes(3))
    expect(
      within(held).queryByRole('button', { name: 'Emitir de novo' }),
    ).toBeNull()
  })

  it('asks where and when the service was rendered, with nothing preselected, before preparing', async () => {
    mocks.listDocuments.mockResolvedValue({ data: [] })
    mocks.checkIssue.mockResolvedValue(READY)
    renderSection()
    fireEvent.click(await screen.findByRole('button', { name: 'Emitir NFS-e' }))
    const prepare = await screen.findByRole('button', { name: 'Preparar nota' })
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText(/não tem valor fiscal/)).toBeTruthy()
    for (const radio of within(dialog).getAllByRole('radio')) {
      expect(radio.getAttribute('aria-checked')).toBe('false')
    }
    expect(
      within(dialog)
        .getByLabelText('Data em que o serviço foi concluído')
        .getAttribute('value'),
    ).toBe('')

    fireEvent.click(prepare)
    expect(
      await screen.findByText('Informe onde o serviço foi prestado'),
    ).toBeTruthy()
    expect(
      screen.getByText('Informe a data em que o serviço foi concluído'),
    ).toBeTruthy()
    expect(mocks.prepareIssue).not.toHaveBeenCalled()
  })

  it('from 2027 the dialog lists what the IBS/CBS settings lack, with the link to fix it, and the date field names the gap for the place', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-01-04T13:00:00.000Z'))
    try {
      mocks.listDocuments.mockResolvedValue({ data: [] })
      mocks.checkIssue.mockResolvedValue({
        ...READY,
        ibsCbs: {
          ...IBSCBS_READY,
          gapsAtLab: ['nbs'],
          gapsOnSite: ['nbs', 'operation'],
        },
      })
      renderSection()
      fireEvent.click(
        await screen.findByRole('button', { name: 'Emitir NFS-e' }),
      )
      const dialog = await screen.findByRole('dialog')
      const blockers = await within(dialog).findByRole('list', {
        name: 'O que falta para emitir',
      })
      expect(within(blockers).getByText(/código NBS/)).toBeTruthy()
      expect(
        within(blockers)
          .getByRole('link', { name: /Abrir as configurações da NFS-e/ })
          .getAttribute('href'),
      ).toContain('codigos-fiscais')
      fireEvent.click(
        within(dialog).getByRole('radio', {
          name: /Nas instalações do cliente/,
        }),
      )
      fireEvent.change(
        within(dialog).getByLabelText('Data em que o serviço foi concluído'),
        { target: { value: '2027-01-02' } },
      )
      expect(
        within(dialog).getByText(/indicador da operação para o local/),
      ).toBeTruthy()
    } finally {
      vi.useRealTimers()
    }
  })

  it('prepares the draft, then shows the whole declaration and sends only when the person confirms', async () => {
    mocks.listDocuments
      .mockResolvedValueOnce({ data: [] })
      .mockResolvedValue({ data: [note()] })
    mocks.checkIssue.mockResolvedValue(READY)
    mocks.prepareIssue.mockResolvedValue({ data: [note()] })
    mocks.confirmIssue.mockResolvedValue({
      data: note({
        status: 'SENT',
        draft: null,
        dpsSeries: 1,
        dpsNumber: 5,
        sendAttempts: 1,
      }),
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

    const confirm = await screen.findByRole('button', {
      name: /^Enviar nota de teste de R\$\s450,00$/,
    })
    expect(mocks.confirmIssue).not.toHaveBeenCalled()
    expect(screen.getByText('11.222.333/0001-81')).toBeTruthy()
    expect(screen.getByText('45.997.418/0001-53')).toBeTruthy()
    expect(
      screen.getByText('17.09.01 (item 17.09 da lista de serviços)'),
    ).toBeTruthy()
    expect(screen.getByText('No laboratório · São Paulo/SP')).toBeTruthy()
    expect(
      screen.getByText('Calibração de balança; Ref. documento FAT-12'),
    ).toBeTruthy()

    fireEvent.click(confirm)
    await waitFor(() =>
      expect(mocks.confirmIssue).toHaveBeenCalledWith({
        params: { id: 9 },
        body: {},
      }),
    )
    const tracking = await screen.findByRole('dialog', {
      name: 'Enviando a NFS-e',
    })
    expect(
      within(tracking).getByText('Numerada e assinada: série 1, número 5'),
    ).toBeTruthy()
    expect(within(tracking).getByText('Aguardando a resposta')).toBeTruthy()
    expect(within(tracking).getByText(/o envio continua/)).toBeTruthy()
    expect(
      within(tracking).queryByRole('button', { name: /Enviar nota/ }),
    ).toBeNull()
  })

  it('follows the note in the same window until the national system answers', async () => {
    const sent = note({
      status: 'SENT',
      draft: null,
      dpsSeries: 1,
      dpsNumber: 5,
      sendAttempts: 1,
    })
    mocks.listDocuments.mockResolvedValueOnce({ data: [note()] })
    mocks.listDocuments.mockResolvedValue({
      data: [
        {
          ...sent,
          status: 'AUTHORIZED',
          environment: 'production',
          nfseNumber: '12',
          accessKey: KEY,
          hasXml: true,
          hasPdf: true,
          issuedAt: '2026-12-10T18:01:00.000Z',
          verifiedAt: '2026-12-10T18:01:00.000Z',
        },
      ],
    })
    mocks.confirmIssue.mockResolvedValue({ data: sent })
    mocks.getDocumentFile.mockResolvedValue({
      url: 'about:blank',
      fileName: 'x',
    })
    renderSection()
    const card = await screen.findByTestId('nfse-9')
    fireEvent.click(
      within(card).getByRole('button', { name: 'Conferir e enviar' }),
    )
    fireEvent.click(
      await screen.findByRole('button', { name: /^Enviar nota de teste de/ }),
    )
    const done = await screen.findByRole('dialog', {
      name: 'NFS-e nº 12 autorizada',
    })
    expect(within(done).getByText(/3550 3082 2112/)).toBeTruthy()
    expect(
      within(done).getByRole('button', { name: 'Copiar a chave de acesso' }),
    ).toBeTruthy()
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    fireEvent.click(within(done).getByRole('button', { name: 'Baixar DANFSe' }))
    await waitFor(() =>
      expect(mocks.getDocumentFile).toHaveBeenCalledWith({
        params: { id: 9, kind: 'pdf' },
      }),
    )
    open.mockRestore()
  })

  it('reviews each note of a document with two fiscal codes on its own, and says which one it is', async () => {
    const first = note({ id: 21 })
    const second = note({ id: 22, nationalTaxCode: '140101' })
    mocks.listDocuments.mockResolvedValue({ data: [first, second] })
    mocks.confirmIssue.mockResolvedValue({
      data: {
        ...first,
        status: 'SENT',
        draft: null,
        dpsSeries: 1,
        dpsNumber: 5,
      },
    })
    renderSection()
    const card = await screen.findByTestId('nfse-21')
    expect(screen.getByText('2 notas (rascunho: 2)')).toBeTruthy()
    fireEvent.click(
      within(card).getByRole('button', { name: 'Conferir e enviar' }),
    )
    expect(await screen.findByText('Nota 1 de 2')).toBeTruthy()
    fireEvent.click(
      screen.getByRole('button', { name: /^Enviar nota de teste de/ }),
    )
    fireEvent.click(
      await screen.findByRole('button', { name: 'Conferir a próxima nota' }),
    )
    expect(await screen.findByText('Nota 2 de 2')).toBeTruthy()
    expect(mocks.confirmIssue).toHaveBeenCalledTimes(1)
  })

  it('a note whose IBS and CBS add to the total is sent only after the person accepts it', async () => {
    mocks.checkIssue.mockResolvedValue(READY)
    const onTop = draftFixture({
      competenceDate: '2027-01-02',
      provider: {
        ...draftFixture().provider,
        ibsCbsSimplesRegime: 'outside_simples',
      },
      ibsCbs: { operationCode: '050101', cst: '000', classCode: '000001' },
    })
    mocks.listDocuments
      .mockResolvedValueOnce({ data: [] })
      .mockResolvedValue({ data: [note({ draft: onTop })] })
    mocks.prepareIssue.mockResolvedValue({ data: [note({ draft: onTop })] })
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

    const confirm = await screen.findByRole('button', {
      name: /^Enviar nota de teste de/,
    })
    expect(
      screen.getByText('O total da nota será maior que o valor cobrado'),
    ).toBeTruthy()
    expect(confirm.hasAttribute('disabled')).toBe(true)
    fireEvent.click(confirm)
    expect(mocks.confirmIssue).not.toHaveBeenCalled()

    fireEvent.click(
      screen.getByRole('checkbox', {
        name: 'Entendi: emitir a nota com o IBS e a CBS somados ao valor cobrado',
      }),
    )
    fireEvent.click(confirm)
    await waitFor(() =>
      expect(mocks.confirmIssue).toHaveBeenCalledWith({
        params: { id: 9 },
        body: { acceptIbsCbsOnTop: true },
      }),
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
      screen.getByRole('button', { name: /^Emitir nota de R\$\s450,00$/ }),
    ).toBeTruthy()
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
      await screen.findByRole('button', { name: /^Enviar nota de teste de/ }),
    )
    expect(await screen.findByText(/O ambiente da NFS-e mudou/)).toBeTruthy()
  })

  it('a record held by another issuer’s note can be closed with a reason, and only by someone who manages finance', async () => {
    const FOREIGN = '3550308221122233300018100000000000122612000015A7K3'
    const held = note({
      id: 11,
      status: 'SENT',
      draft: null,
      dpsNumber: 5,
      lastError:
        'A série 1 e o número 5 desta declaração já pertencem a outra NFS-e deste CNPJ. Esta nota NÃO foi emitida.',
      heldNoteAccessKey: FOREIGN,
    })
    mocks.listDocuments.mockResolvedValue({ data: [held] })
    mocks.closeHeldDocument.mockRejectedValueOnce(
      new Error('A nota encontrada confere com esta declaração.'),
    )
    mocks.closeHeldDocument.mockResolvedValueOnce({
      data: { ...held, status: 'REJECTED', heldNoteAccessKey: null },
    })
    renderSection()

    const card = await screen.findByTestId('nfse-11')
    expect(
      within(card).getByText('O número desta declaração pertence a outra nota'),
    ).toBeTruthy()
    expect(within(card).getByText(/3550 3082 2112/)).toBeTruthy()
    expect(
      within(card)
        .getByRole('link', { name: 'Abrir as configurações da NFS-e' })
        .getAttribute('href'),
    ).toBe('/dashboard/settings/nfse#emissao')
    expect(
      within(card).getByText(/encerrar o registro libera as linhas/),
    ).toBeTruthy()
    fireEvent.click(
      within(card).getByRole('button', { name: 'Ver a resposta completa' }),
    )
    expect(await within(card).findByText(/NÃO foi emitida/)).toBeTruthy()
    expect(within(card).queryByText(/nunca cria uma segunda nota/)).toBeNull()
    fireEvent.click(
      within(card).getByRole('button', { name: 'Encerrar registro' }),
    )

    expect(
      await screen.findByText(/pertencem a uma NFS-e de outro emissor/),
    ).toBeTruthy()
    const submit = screen
      .getAllByRole('button', { name: 'Encerrar registro' })
      .at(-1)
    if (!submit) throw new Error('no submit button')
    fireEvent.click(submit)
    expect(await screen.findByText(/com pelo menos 15 caracteres/)).toBeTruthy()
    expect(mocks.closeHeldDocument).not.toHaveBeenCalled()

    fireEvent.change(screen.getByRole('textbox', { name: /Motivo/ }), {
      target: { value: 'A série 1 era usada também pelo emissor nacional.' },
    })
    fireEvent.click(submit)
    expect(
      await screen.findByText('A nota encontrada confere com esta declaração.'),
    ).toBeTruthy()
    fireEvent.click(submit)
    await waitFor(() =>
      expect(mocks.closeHeldDocument).toHaveBeenLastCalledWith({
        params: { id: 11 },
        body: { reason: 'A série 1 era usada também pelo emissor nacional.' },
      }),
    )
    await waitFor(() =>
      expect(toasts.success).toHaveBeenCalledWith(
        'Registro encerrado; as linhas estão livres',
      ),
    )
  })

  it('a record that waits for any other reason, or a reader, gets no way to close it', async () => {
    mocks.listDocuments.mockResolvedValue({
      data: [
        note({
          id: 10,
          status: 'SENT',
          draft: null,
          lastError: 'O sistema nacional está indisponível: HTTP 503',
        }),
      ],
    })
    renderSection()
    const waiting = await screen.findByTestId('nfse-10')
    expect(
      within(waiting).queryByRole('button', { name: 'Encerrar registro' }),
    ).toBeNull()
    cleanup()

    mocks.listDocuments.mockResolvedValue({
      data: [
        note({
          id: 11,
          status: 'SENT',
          draft: null,
          lastError: 'Esta nota NÃO foi emitida.',
          heldNoteAccessKey:
            '3550308221122233300018100000000000122612000015A7K3',
        }),
      ],
    })
    renderSection(false)
    const held = await screen.findByTestId('nfse-11')
    expect(
      within(held).queryByRole('button', { name: 'Encerrar registro' }),
    ).toBeNull()
  })

  it('a declaration closed by a person is not shown as a refusal of the national system', async () => {
    mocks.listDocuments.mockResolvedValue({
      data: [
        note({
          id: 12,
          status: 'REJECTED',
          draft: null,
          rejections: [
            { code: '', message: 'Registro encerrado por uma pessoa.' },
          ],
        }),
      ],
    })
    renderSection()
    const card = await screen.findByTestId('nfse-12')
    expect(
      within(card).getByText('A declaração foi encerrada sem nota'),
    ).toBeTruthy()
    expect(
      within(card).queryByText('O sistema nacional recusou a declaração'),
    ).toBeNull()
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
    expect(
      within(card).queryByRole('button', { name: /Remover|Descartar/ }),
    ).toBeNull()
    expect(
      within(card).queryByRole('button', { name: 'Cancelar nota' }),
    ).toBeNull()
    fireEvent.click(
      within(card).getByRole('button', { name: 'Mais ações da NFS-e nº 12' }),
    )
    fireEvent.click(
      await screen.findByRole('menuitem', { name: 'Cancelar nota' }),
    )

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

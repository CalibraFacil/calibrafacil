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
import type {
  DataSubject,
  DataSubjectRequestDetail,
  LegalHold,
} from '@calibra-facil/contracts'

const api = vi.hoisted(() => ({
  requests: vi.fn(),
  request: vi.fn(),
  subjects: vi.fn(),
  createRequest: vi.fn(),
  releaseLegalHold: vi.fn(),
  placeLegalHold: vi.fn(),
  completeRequest: vi.fn(),
  rejectRequest: vi.fn(),
  requestExport: vi.fn(),
}))

vi.mock('@/utils/api', () => ({ calibraApi: { privacy: api } }))

import { PrivacyRequestsSettingsPage } from './privacy-requests-page'

const SUBJECT: DataSubject = {
  subjectKind: 'customer_contact',
  subjectId: '7',
  name: 'Responsável da qualidade',
  email: 'qualidade@horizonte.example',
  customerName: 'Horizonte Azul',
  anonymised: false,
}

const HOLD: LegalHold = {
  id: 41,
  subjectKind: 'customer_contact',
  subjectId: '7',
  subjectLabel: 'Responsável da qualidade',
  reason: 'Processo judicial em curso',
  status: 'active',
  placedAt: '2026-12-16T10:00:00.000Z',
  placedBy: 'Ana',
  releasedAt: null,
  releasedBy: null,
  releaseReason: null,
}

function erasureRequest(holds: LegalHold[]): DataSubjectRequestDetail {
  return {
    id: 'req-1',
    kind: 'erasure',
    subject: SUBJECT,
    channel: 'email',
    notes: null,
    status: 'received',
    receivedAt: '2026-12-16T10:00:00.000Z',
    dueAt: '2027-01-05T10:00:00.000Z',
    completedAt: null,
    rejectedAt: null,
    rejectionReason: null,
    outcome: null,
    plan: { erase: [], keep: [], holds },
  }
}

async function openNewRequest() {
  const [button] = await screen.findAllByRole('button', { name: 'Novo pedido' })
  if (!button) throw new Error('no new-request button')
  fireEvent.click(button)
}

function renderPage() {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <PrivacyRequestsSettingsPage />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  api.subjects.mockResolvedValue({ subjects: [SUBJECT] })
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('PrivacyRequestsSettingsPage', () => {
  it('says to choose the subject, and registers nothing, when only text was typed', async () => {
    api.requests.mockResolvedValue({ requests: [] })
    renderPage()
    await openNewRequest()
    const dialog = await screen.findByRole('dialog')
    const input = within(dialog).getByRole('combobox', { name: 'Titular' })
    fireEvent.change(input, { target: { value: 'qualidade@horizonte' } })
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Registrar pedido' }),
    )

    expect(
      await within(dialog).findByText('Escolha o titular do pedido.'),
    ).toBeTruthy()
    expect(document.activeElement).toBe(input)
    expect(api.createRequest).not.toHaveBeenCalled()
  })

  it('offers each subject as a listbox option', async () => {
    api.requests.mockResolvedValue({ requests: [] })
    renderPage()
    await openNewRequest()
    const dialog = await screen.findByRole('dialog')
    const input = within(dialog).getByRole('combobox', { name: 'Titular' })
    fireEvent.change(input, { target: { value: 'qualidade' } })
    await waitFor(() => expect(api.subjects).toHaveBeenCalled())
    fireEvent.keyDown(input, { key: 'ArrowDown' })

    const option = await screen.findByRole('option', {
      name: /Responsável da qualidade/,
    })
    expect(option).toBeTruthy()
  })

  it('lifts a legal hold from the request it blocks', async () => {
    const detail = erasureRequest([HOLD])
    api.requests.mockResolvedValue({ requests: [detail] })
    api.request.mockResolvedValue(detail)
    api.releaseLegalHold.mockResolvedValue({ ...HOLD, status: 'released' })
    renderPage()

    fireEvent.click(await screen.findByRole('button', { name: 'Abrir' }))
    const dialog = await screen.findByRole('dialog')
    await within(dialog).findByText('Processo judicial em curso')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Liberar' }))

    const release = await screen.findByRole('dialog', {
      name: 'Liberar a retenção legal?',
    })
    fireEvent.change(within(release).getByRole('textbox'), {
      target: { value: 'Processo encerrado' },
    })
    fireEvent.click(within(release).getByRole('button', { name: 'Liberar' }))

    await waitFor(() =>
      expect(api.releaseLegalHold).toHaveBeenCalledWith({
        params: { id: 41 },
        body: { reason: 'Processo encerrado' },
      }),
    )
  })
})

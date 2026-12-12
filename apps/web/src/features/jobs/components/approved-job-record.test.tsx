// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { OperationAvailability } from '@calibra-facil/client-runtime'
import { buildJobDetail } from '@calibra-facil/contracts/fixtures'
import type { JobDetail } from '@calibra-facil/contracts'

import { expectRecordSkeleton } from '@/components/record/record-skeleton-test-support'

const navigate = vi.fn()

const queryMocks = vi.hoisted(() => ({
  getJobCertificateDownloadUrl: vi.fn(),
  getJobLabelDownloadUrl: vi.fn(),
  useJobCertificateDownloadUrlData: vi.fn(),
}))

const toastMocks = vi.hoisted(() => ({
  error: vi.fn(),
  info: vi.fn(),
  success: vi.fn(),
}))

const apiMocks = vi.hoisted(() => ({
  amend: vi.fn(),
  generateLabel: vi.fn(),
  withdrawCertificate: vi.fn(),
}))

vi.mock('@/features/methods/runtime/math-runtime', () => ({
  normalizeMethodValidations: (validations: unknown) =>
    Array.isArray(validations) ? validations : [],
}))

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  Link: ({
    children,
    className,
  }: {
    children?: ReactNode
    className?: string
  }) => <a className={className}>{children}</a>,
}))

vi.mock('@/features/jobs/queries', () => queryMocks)

vi.mock('@/utils/api', () => ({
  calibraApi: {
    jobs: {
      amend: apiMocks.amend,
      generateLabel: apiMocks.generateLabel,
      withdrawCertificate: apiMocks.withdrawCertificate,
    },
  },
}))

vi.mock('@calibra-facil/ui/toast-facade', () => ({
  toast: toastMocks,
}))

// The real availability unless a test sets one (offline: a cloud command that
// cannot run right now).
const availabilityOverride = vi.hoisted(
  (): { current: OperationAvailability | null } => ({ current: null }),
)
vi.mock('@/runtime/use-operation-availability', async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import('@/runtime/use-operation-availability')
    >()
  return {
    ...actual,
    useOperationAvailability: (
      ...args: Parameters<typeof actual.useOperationAvailability>
    ) => {
      const real = actual.useOperationAvailability(...args)
      return availabilityOverride.current ?? real
    },
  }
})

import { ApprovedJobRecord } from './approved-job-record'
import { isApprovedJobRecordData } from '../job-detail-guards'

// cmdk (the "⋯" action panel) measures items and scrolls the active one.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
Element.prototype.scrollIntoView ??= function scrollIntoView() {}
// Base UI waits for a popup's exit animations; jsdom has none to wait for.
Element.prototype.getAnimations ??= () => []

/** Opens the record's "⋯" panel; returns the option named `name`, if listed. */
function panelOption(name: RegExp) {
  fireEvent.click(screen.getByRole('button', { name: 'Ações da calibração' }))
  return screen.queryByRole('option', { name })
}

/** The Certificado stage's own download button (the panel has another). */
function downloadButton() {
  return screen.getByRole('button', { name: /^baixar certificado$/i })
}

describe('ApprovedJobRecord certificate distribution', () => {
  const originalOpen = window.open

  beforeEach(() => {
    vi.clearAllMocks()
    availabilityOverride.current = null
    window.open = vi.fn()
    queryMocks.useJobCertificateDownloadUrlData.mockReturnValue({
      data: 'https://signed-preview.example.test/certificates/7.pdf',
    })
    queryMocks.getJobCertificateDownloadUrl.mockResolvedValue(
      'https://signed-download.example.test/certificates/7.pdf',
    )
  })

  afterEach(() => {
    cleanup()
    window.open = originalOpen
  })

  it('opens a fresh signed certificate download URL from the approved record action', async () => {
    renderApprovedJobRecord()

    fireEvent.click(downloadButton())

    await waitFor(() => {
      expect(queryMocks.getJobCertificateDownloadUrl).toHaveBeenCalledWith(7)
    })
    expect(window.open).toHaveBeenCalledWith(
      'https://signed-download.example.test/certificates/7.pdf',
      '_blank',
    )
    expect(toastMocks.error).not.toHaveBeenCalled()
  })

  it('keeps certificate download disabled until the approved job has a certificate URL', () => {
    renderApprovedJobRecord({ certificateUrl: null })

    const button = downloadButton()
    expect(button).toBeInstanceOf(HTMLButtonElement)
    expect(button).toHaveProperty('disabled', true)
    expect(queryMocks.useJobCertificateDownloadUrlData).toHaveBeenCalledWith({
      certificateUrl: null,
      enabled: false,
      jobId: 7,
    })
  })

  it('reports certificate download failures without opening a blank tab', async () => {
    queryMocks.getJobCertificateDownloadUrl.mockRejectedValue(
      new Error('URL expirada'),
    )
    renderApprovedJobRecord()

    fireEvent.click(downloadButton())

    await waitFor(() => {
      expect(toastMocks.error).toHaveBeenCalledWith('URL expirada')
    })
    expect(window.open).not.toHaveBeenCalled()
  })
})

describe('ApprovedJobRecord certificate lifecycle (7.8.8 amendments, 7.10 withdrawal)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    availabilityOverride.current = null
    queryMocks.useJobCertificateDownloadUrlData.mockReturnValue({ data: null })
  })

  afterEach(() => {
    cleanup()
  })

  it('says an original with an amendment in progress is still valid, links the amendment and offers no second amendment', () => {
    renderApprovedJobRecord({
      amendmentInProgress: { id: 8, jobId: 'CAL-0007-R1', status: 'DRAFT' },
      certificateLifecycle: {
        status: 'ISSUED',
        changedAt: '2026-05-20T10:00:00.000Z',
        reason: null,
      },
    })

    expect(screen.getByText('Retificação em andamento')).toBeTruthy()
    // The banner links the amendment.
    expect(screen.getAllByText('CAL-0007-R1').length).toBeGreaterThan(0)
    expect(screen.getByText(/permanece válido/)).toBeTruthy()
    expect(screen.queryByText('Retificado')).toBeNull()
    expect(
      screen.queryByRole('button', { name: /retificar certificado/i }),
    ).toBeNull()
    expect(panelOption(/retificar certificado/i)).toBeNull()
  })

  it('makes the download the primary and offers amendment and withdrawal in the panel on an issued certificate with no amendment open', () => {
    renderApprovedJobRecord()

    // A corrective action is not the default verb of a closed record: the
    // primary is the certificate itself; the amendment moved to ⋯.
    expect(downloadButton()).toBeTruthy()
    expect(
      screen.queryByRole('button', { name: /retificar certificado/i }),
    ).toBeNull()
    expect(panelOption(/retificar certificado/i)).toBeTruthy()
    expect(
      screen.queryByRole('option', { name: /retirar certificado/i }),
    ).toBeTruthy()
  })

  it('keeps the record skeleton, and the certificate stage carries one action and no repeats', () => {
    renderApprovedJobRecord()
    expectRecordSkeleton({ primary: 'Baixar certificado' })
    const certificate = screen.getByRole('region', {
      name: 'Documento do certificado',
    })
    // ONE action (the label); the record of the certificate is its title link.
    expect(
      within(certificate)
        .getAllByRole('button')
        .filter((button) => button.textContent?.trim()),
    ).toHaveLength(1)
    expect(
      within(certificate).getByRole('button', { name: /^etiqueta$/i }),
    ).toBeTruthy()
    // ONE label command on the page: the ⋯ panel does not list a second one.
    expect(panelOption(/etiqueta/i)).toBeNull()
    expect(within(certificate).queryByText('Configurar impressora')).toBeNull()
    expect(
      within(certificate).queryByText('Ver liberação ao cliente'),
    ).toBeNull()
    // Said once on the page: the rail says how it changes; the Atividade
    // says when and by whom it was issued.
    expect(screen.getAllByText(/retificação/)).toHaveLength(1)
    expect(within(certificate).queryByText('Emitido em')).toBeNull()
    expect(within(certificate).queryByText('Aprovado por')).toBeNull()
  })

  it('shows a withdrawn certificate as retirado, with the date and reason, and offers neither action', () => {
    renderApprovedJobRecord({
      certificateLifecycle: {
        status: 'WITHDRAWN',
        changedAt: '2026-06-01T12:00:00.000Z',
        reason: 'Padrão de referência recolhido',
      },
    })

    expect(screen.getByText('Certificado Retirado')).toBeTruthy()
    expect(
      screen.getAllByText('Padrão de referência recolhido').length,
    ).toBeGreaterThan(0)
    expect(screen.getAllByText('Retirado').length).toBeGreaterThan(0)
    expect(
      screen.queryByRole('button', { name: /retificar certificado/i }),
    ).toBeNull()
    expect(panelOption(/retirar certificado/i)).toBeNull()
  })

  it('confirms the withdrawal in a dialog that needs a written reason, then calls the API and refreshes the record', async () => {
    apiMocks.withdrawCertificate.mockResolvedValue({})
    const onRefresh = vi.fn()
    renderApprovedJobRecord({}, onRefresh)

    const item = panelOption(/retirar certificado/i)
    if (item) fireEvent.click(item)
    const dialog = await screen.findByRole('dialog')
    const confirm = within(dialog).getByRole('button', {
      name: /retirar certificado/i,
    })
    expect(confirm).toHaveProperty('disabled', true)

    fireEvent.change(within(dialog).getByLabelText(/motivo da retirada/i), {
      target: { value: '  Padrão de referência recolhido  ' },
    })
    expect(confirm).toHaveProperty('disabled', false)
    fireEvent.click(confirm)

    await waitFor(() => {
      expect(apiMocks.withdrawCertificate).toHaveBeenCalledWith({
        params: { id: 7 },
        body: { reason: 'Padrão de referência recolhido' },
      })
    })
    await waitFor(() => expect(onRefresh).toHaveBeenCalled())
    expect(toastMocks.success).toHaveBeenCalledWith('Certificado retirado')
  })

  const OFFLINE: OperationAvailability = {
    available: false,
    reason: 'cloud-unreachable',
    policy: 'cloud-only',
    message:
      'Disponível apenas online. Esta ação precisa da API da nuvem: verifique a conexão e tente novamente.',
    resolvableBySync: false,
  }

  it('the withdrawal says why it cannot run instead of disabling silently', async () => {
    availabilityOverride.current = OFFLINE
    renderApprovedJobRecord()

    const item = panelOption(/retirar certificado/i)
    expect(item?.getAttribute('data-unavailable')).toBeNull()
    if (item) fireEvent.click(item)

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(OFFLINE.message)).toBeTruthy()
    fireEvent.change(within(dialog).getByLabelText(/motivo da retirada/i), {
      target: { value: 'Padrão de referência recolhido' },
    })
    expect(
      within(dialog).getByRole('button', { name: /retirar certificado/i }),
    ).toHaveProperty('disabled', true)
    expect(apiMocks.withdrawCertificate).not.toHaveBeenCalled()
  })

  it('the amendment says why it cannot run instead of disabling silently', async () => {
    availabilityOverride.current = OFFLINE
    renderApprovedJobRecord()

    const item = panelOption(/retificar certificado/i)
    expect(item).toBeTruthy()
    if (item) fireEvent.click(item)

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(OFFLINE.message)).toBeTruthy()
    fireEvent.change(within(dialog).getByLabelText(/motivo da retificação/i), {
      target: { value: 'Endereço do cliente digitado errado' },
    })
    expect(
      within(dialog).getByRole('button', { name: /criar retificação/i }),
    ).toHaveProperty('disabled', true)
    expect(apiMocks.amend).not.toHaveBeenCalled()
  })

  it('opens the amendment dialog from the panel; it needs a written reason', async () => {
    renderApprovedJobRecord()

    const item = panelOption(/retificar certificado/i)
    if (item) fireEvent.click(item)
    const dialog = await screen.findByRole('dialog')
    const confirm = within(dialog).getByRole('button', {
      name: /criar retificação/i,
    })
    expect(confirm).toHaveProperty('disabled', true)
    fireEvent.change(within(dialog).getByLabelText(/motivo da retificação/i), {
      target: { value: 'Endereço do cliente digitado errado' },
    })
    expect(confirm).toHaveProperty('disabled', false)
    expect(apiMocks.amend).not.toHaveBeenCalled()
  })

  it('keeps the dialog open and reports the failure when the API refuses', async () => {
    apiMocks.withdrawCertificate.mockRejectedValue(
      new Error('Este certificado ja foi retirado'),
    )
    const onRefresh = vi.fn()
    renderApprovedJobRecord({}, onRefresh)

    const item = panelOption(/retirar certificado/i)
    if (item) fireEvent.click(item)
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText(/motivo da retirada/i), {
      target: { value: 'Padrão de referência recolhido' },
    })
    fireEvent.click(
      within(dialog).getByRole('button', { name: /retirar certificado/i }),
    )

    await waitFor(() => {
      expect(toastMocks.error).toHaveBeenCalledWith(
        'Este certificado ja foi retirado',
      )
    })
    expect(onRefresh).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).toBeTruthy()
  })
})

type ApprovedJob = Parameters<typeof ApprovedJobRecord>[0]['job']

function renderApprovedJobRecord(
  overrides: Partial<JobDetail> = {},
  onRefresh: () => void = vi.fn(),
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <ApprovedJobRecord job={approvedJob(overrides)} onRefresh={onRefresh} />
    </QueryClientProvider>,
  )
}

function approvedJob(overrides: Partial<JobDetail> = {}): ApprovedJob {
  const job = buildJobDetail({
    status: 'APPROVED',
    customerName: 'Cliente Exemplo',
    assetName: 'Balanca analitica',
    assetTag: 'BAL-01',
    serviceName: 'Calibracao de massa',
    technicianName: 'Tecnico Responsavel',
    approvedBy: 'approver-1',
    approverName: 'Aprovador Tecnico',
    approvedAt: '2026-05-20T10:00:00.000Z',
    performedAt: '2026-05-20T09:00:00.000Z',
    certificateUrl: '/certificates/7.pdf',
    labelUrl: null,
    ...overrides,
  })
  // The page narrows the detail with the same guard before rendering it.
  if (!isApprovedJobRecordData(job)) throw new Error('not an approved record')
  return job
}

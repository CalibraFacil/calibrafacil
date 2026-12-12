// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { buildJobDetail } from '@calibra-facil/contracts/fixtures'
import type { JobStatus } from '@calibra-facil/schemas'

// The job page's command dialogs (approve / reject / cancel / assign) share one
// frame (`JobCommandDialog`): while the command runs nothing closes it, success
// closes it with the success toast and focus on a control that still exists,
// and a failure keeps what was typed. These run the real page, its mutations
// and its dialog state; only the transport is replaced.

const queryMocks = vi.hoisted(() => ({
  getJobCertificateDownloadUrl: vi.fn(),
  getJobLabelDownloadUrl: vi.fn(),
  useJobCertificateDownloadUrlData: vi.fn(),
  useJobDetailData: vi.fn(),
  useJobTechniciansData: vi.fn(),
}))

const apiMocks = vi.hoisted(() => ({
  reject: vi.fn(),
  approve: vi.fn(),
  cancel: vi.fn(),
  reconcile: vi.fn(),
}))

const toastMocks = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }))
const navigateMock = vi.hoisted(() => vi.fn())

vi.mock('@/features/methods/runtime/math-runtime', () => ({
  normalizeMethodValidations: (validations: unknown) =>
    Array.isArray(validations) ? validations : [],
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: { children?: ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
  useNavigate: () => navigateMock,
}))

vi.mock('@/features/jobs/queries', () => queryMocks)

vi.mock('@/utils/api', () => ({
  calibraApi: {
    jobs: {
      reject: apiMocks.reject,
      approve: apiMocks.approve,
      cancel: apiMocks.cancel,
    },
    sync: { reconcile: apiMocks.reconcile },
  },
}))

vi.mock('@calibra-facil/ui/toast-facade', () => ({ toast: toastMocks }))

vi.mock('@/runtime/use-operation-availability', () => ({
  useOperationAvailability: () => ({ status: 'available', available: true }),
}))

import { JobDetailPage } from './detail-page'

// cmdk (the "⋯" action panel) measures items and scrolls the active one.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
Element.prototype.scrollIntoView ??= function scrollIntoView() {}
// Base UI waits for a popup's exit animations; jsdom has none to wait for.
Element.prototype.getAnimations ??= () => []

const REASON = 'Ponto 3 sem a leitura de retorno.'

function showJob(status: JobStatus) {
  queryMocks.useJobDetailData.mockReturnValue({
    data: buildJobDetail({ status }),
    error: null,
    isLoading: false,
  })
}

function renderDetail(status: JobStatus) {
  showJob(status)
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <JobDetailPage id="CAL-0007" />
    </QueryClientProvider>,
  )
}

/** A command answer the test settles by hand. */
function deferred() {
  let resolve: (value: unknown) => void = () => {}
  let reject: (error: Error) => void = () => {}
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

/**
 * "Devolver para correção" is the review's visible secondary outcome, next to
 * "Aprovar e assinar" in the decision card; focus returns to it.
 */
function openRejectDialog() {
  const trigger = screen.getByRole('button', {
    name: 'Devolver para correção',
  })
  trigger.focus()
  fireEvent.click(trigger)
  const dialog = screen.getByRole('dialog')
  fireEvent.change(dialog.querySelector('textarea') ?? dialog, {
    target: { value: REASON },
  })
  return { trigger, dialog }
}

function submitReject() {
  fireEvent.click(
    screen.getByRole('button', { name: 'Devolver para correção' }),
  )
}

describe('JobDetailPage command dialogs', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    apiMocks.reconcile.mockResolvedValue({
      reconciled: false,
      reason: 'browser-has-no-local-cache',
    })
    queryMocks.useJobTechniciansData.mockReturnValue({ data: { data: [] } })
    queryMocks.useJobCertificateDownloadUrlData.mockReturnValue({
      data: undefined,
    })
  })

  afterEach(cleanup)

  it('while the command runs, Esc does not close it and "Cancelar" is disabled', async () => {
    const answer = deferred()
    apiMocks.reject.mockReturnValue(answer.promise)
    renderDetail('REVIEW')
    openRejectDialog()
    submitReject()
    await waitFor(() => expect(apiMocks.reject).toHaveBeenCalledTimes(1))

    // Esc reaches the dialog's onOpenChange: the pending guard must refuse it.
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    // "Cancelar" is guarded by being disabled while the command runs.
    const cancel = screen.getByRole('button', { name: 'Cancelar' })
    expect(cancel).toHaveProperty('disabled', true)

    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(screen.getByRole('dialog').querySelector('textarea')?.value).toBe(
      REASON,
    )

    await act(async () => {
      answer.resolve({ message: 'ok' })
      await answer.promise
    })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('on success it closes, toasts and hands focus back to the trigger', async () => {
    apiMocks.reject.mockResolvedValue({ message: 'ok' })
    renderDetail('REVIEW')
    const { trigger } = openRejectDialog()
    submitReject()

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(apiMocks.reject).toHaveBeenCalledWith({
      params: { id: 'CAL-0007' },
      body: { reason: REASON },
    })
    expect(toastMocks.success).toHaveBeenCalledWith(
      'Calibração devolvida ao técnico',
      undefined,
    )
    expect(toastMocks.error).not.toHaveBeenCalled()
    await waitFor(() => expect(document.activeElement).toBe(trigger))
  })

  it('on failure it stays open with the typed reason and says why', async () => {
    apiMocks.reject.mockRejectedValue(new Error('Erro ao rejeitar'))
    renderDetail('REVIEW')
    openRejectDialog()
    submitReject()

    await waitFor(() =>
      expect(toastMocks.error).toHaveBeenCalledWith('Erro ao rejeitar'),
    )
    const dialog = screen.getByRole('dialog')
    expect(dialog.querySelector('textarea')?.value).toBe(REASON)
    expect(toastMocks.success).not.toHaveBeenCalled()
    // Not pending any more: "Cancelar" closes it again.
    const cancel = screen.getByRole('button', { name: 'Cancelar' })
    expect(cancel).toHaveProperty('disabled', false)
  })

  it('when the action removed its trigger, focus goes to the page header', async () => {
    apiMocks.approve.mockImplementation(async () => {
      // The approval moves the job on: its review actions unmount.
      showJob('GENERATING_PDF')
      return { message: 'ok' }
    })
    renderDetail('REVIEW')
    const trigger = screen.getByRole('button', { name: /Aprovar/ })
    trigger.focus()
    fireEvent.click(trigger)
    fireEvent.click(
      screen.getByRole('button', {
        name: /^(Aprovar e assinar|Aprovar sem selo)$/,
      }),
    )

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(toastMocks.success).toHaveBeenCalledWith(
      'Calibração aprovada',
      undefined,
    )
    expect(trigger.isConnected).toBe(false)
    const header = document.querySelector('[data-slot="page-header"]')
    await waitFor(() =>
      expect(header?.contains(document.activeElement)).toBe(true),
    )
  })
})

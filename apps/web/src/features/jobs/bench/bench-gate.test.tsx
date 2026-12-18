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
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { JobData } from '@/features/jobs/execution'

const apiMocks = vi.hoisted(() => ({
  saveExecution: vi.fn(),
  submitExecution: vi.fn(),
}))

const queryMocks = vi.hoisted(() => ({
  useActiveReferenceStandardsData: vi.fn(),
  useCompositionProfilesData: vi.fn(),
  useEffectiveEnvironmentalLimitsData: vi.fn(),
  useJobDetailData: vi.fn(),
}))

vi.mock('@/features/methods/runtime/method-engine', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('@/features/methods/runtime/method-engine')
  >()),
  useMethodEvaluator: () => ({
    data: {
      identity: {
        engineVersion: '1.0.0',
        contractVersion: '1.0',
        moduleSha256: 'test',
        verified: true,
      },
      readCompiledMethod: () => null,
      execute: () => {
        throw new Error('these tests run no compiled method')
      },
    },
    isPending: false,
    isError: false,
    isFetching: false,
    error: null,
    refetch: async () => undefined,
  }),
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: { children?: ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
  useNavigate: () => vi.fn(),
}))

vi.mock('@/features/jobs/queries', () => queryMocks)

vi.mock('@/utils/api', () => ({
  calibraApi: {
    jobs: {
      saveExecution: apiMocks.saveExecution,
      submitExecution: apiMocks.submitExecution,
    },
  },
}))

vi.mock('@calibra-facil/ui/toast-facade', () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}))

import { ExecuteJobPage } from '../execute-page'

beforeEach(() => {
  vi.clearAllMocks()
  apiMocks.saveExecution.mockResolvedValue({ id: 7 })
  apiMocks.submitExecution.mockResolvedValue({ id: 7 })
  queryMocks.useActiveReferenceStandardsData.mockReturnValue({
    data: { data: [] },
  })
  queryMocks.useCompositionProfilesData.mockReturnValue({ data: { data: [] } })
  queryMocks.useEffectiveEnvironmentalLimitsData.mockReturnValue({
    data: null,
  })
})

afterEach(cleanup)

function renderBench(job: JobData) {
  queryMocks.useJobDetailData.mockReturnValue({
    data: job,
    error: null,
    isLoading: false,
  })
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <ExecuteJobPage id="CAL-0007" conflictReturn={{}} />
    </QueryClientProvider>,
  )
}

async function openChecklistFromSubmit() {
  fireEvent.click(
    screen.getByRole('link', { name: 'Enviar para revisão: ver o que falta' }),
  )
  return screen.findByRole('dialog', { name: 'O que falta para enviar' })
}

describe('the bench gate', () => {
  it('opens what is missing instead of submitting, and each item jumps to its place', async () => {
    renderBench(benchJob())
    expect(
      screen
        .getByRole('button', { name: /enviar para revisão/i })
        .hasAttribute('disabled'),
    ).toBe(true)

    const checklist = await openChecklistFromSubmit()
    expect(apiMocks.submitExecution).not.toHaveBeenCalled()
    const blockers = within(checklist).getByRole('region', {
      name: 'Impedem o envio',
    })
    expect(
      within(blockers).getByText('Informe a data da calibração'),
    ).toBeTruthy()
    expect(
      within(blockers).getByText('Informe onde a calibração foi feita'),
    ).toBeTruthy()

    fireEvent.click(
      within(checklist).getByRole('button', {
        name: /informe onde a calibração foi feita/i,
      }),
    )
    await waitFor(() =>
      expect(
        document
          .getElementById('bench-location')
          ?.contains(document.activeElement),
      ).toBe(true),
    )
    expect(
      screen.queryByRole('dialog', { name: 'O que falta para enviar' }),
    ).toBeNull()
    expect(apiMocks.submitExecution).not.toHaveBeenCalled()
  })

  it('jumps from "pontos incompletos" to the first incomplete point', async () => {
    renderBench(benchJob())
    const checklist = await openChecklistFromSubmit()
    fireEvent.click(
      within(checklist).getByRole('button', {
        name: /pontos de carga: 2 pontos incompletos/i,
      }),
    )
    await waitFor(() => {
      const active = document.activeElement
      expect(active instanceof HTMLInputElement).toBe(true)
      expect(
        active?.closest('[data-bench-row]')?.getAttribute('data-bench-row'),
      ).toBe('1')
    })
  })

  it('counts a missing "not performed" reason as a blocker, in the bar and in the checklist alike', async () => {
    renderBench(
      benchJob({
        calibrationLocationSnapshot: { type: 'lab', addressText: 'Lab' },
        calibrationPhaseSnapshot: {
          blocks: { carga: { mode: 'not_performed', reason: null } },
        },
      }),
    )
    expect(
      screen.getByRole('button', { name: /pendências do envio/i }).textContent,
    ).not.toMatch(/alerta/)
    const checklist = await openChecklistFromSubmit()
    expect(
      within(
        within(checklist).getByRole('region', { name: 'Impedem o envio' }),
      ).getByText(/justifique a etapa não executada · carga/i),
    ).toBeTruthy()
    expect(
      within(checklist).queryByRole('region', {
        name: 'Alertas (não impedem o envio)',
      }),
    ).toBeNull()
  })
})

describe('the result rail follows the point in work', () => {
  it('shows the first point, then the point whose reading takes the focus', () => {
    renderBench(benchJob())
    const rail = screen.getByRole('complementary', {
      name: 'Resultado ao vivo',
    })
    expect(within(rail).getByText('Ponto 1 · prévia')).toBeTruthy()

    const third = document.querySelector(
      '[data-bench-field="pontos"][data-bench-row="2"]',
    )
    const input =
      third instanceof HTMLInputElement ? third : third?.querySelector('input')
    if (!input) throw new Error('the third point has no reading input')
    fireEvent.focus(input)
    expect(within(rail).getByText('Ponto 3 · prévia')).toBeTruthy()
    expect(within(rail).getByText('3 pontos nesta tabela')).toBeTruthy()
  })
})

describe('the save state', () => {
  it('claims no save on open, even when the job was updated, and the time once this session saves', async () => {
    renderBench(benchJob({ updatedAt: '2026-05-20T10:00:00.000Z' }))
    expect(screen.getByText('Ainda não salvo nesta sessão')).toBeTruthy()
    expect(screen.queryByText(/^Salvo/)).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: /salvar rascunho/i }))
    await waitFor(() => expect(apiMocks.saveExecution).toHaveBeenCalled())
    expect(await screen.findByText(/^\d{2}:\d{2}:\d{2}$/)).toBeTruthy()
    expect(screen.queryByText('Ainda não salvo nesta sessão')).toBeNull()
    expect(screen.queryByText(/sincroniza ao conectar/)).toBeNull()
  })

  it('says nothing about saving on a read-only record', () => {
    renderBench(benchJob({ status: 'APPROVED' }))
    expect(screen.getByText('Somente leitura')).toBeTruthy()
    expect(screen.queryByText('Ainda não salvo nesta sessão')).toBeNull()
    expect(screen.queryByText('Alterações não salvas')).toBeNull()
  })
})

function benchJob(overrides: Partial<JobData> = {}): JobData {
  return {
    id: 7,
    jobId: 'CAL-0007',
    status: 'IN_PROGRESS',
    customerName: 'Cliente Exemplo',
    assetName: 'Balança',
    assetTag: 'BAL-01',
    assetTypeId: 1,
    serviceName: 'Calibração',
    methodSnapshot: {
      methodId: 1,
      methodName: 'Método',
      methodVersion: 1,
      dataFields: [
        {
          key: 'pontos',
          label: 'Pontos de carga',
          type: 'table',
          required: false,
          phaseBlockKey: 'carga',
          phaseBlockLabel: 'Carga',
          columns: [{ key: 'valor', label: 'Valor', type: 'number' }],
        },
      ],
      formulas: [],
      validations: [],
      uncertaintyParams: [],
    },
    data: { pontos: [{ valor: 1 }, { valor: '' }, { valor: '' }] },
    results: null,
    standardsSnapshot: [],
    assetSnapshot: {
      assetId: 1,
      assetTypeId: 1,
      assetTypeName: 'Balança',
      assetTypeSlug: 'scale',
      name: 'Balança',
      tag: 'BAL-01',
      serialNumber: 'SN-01',
      manufacturer: null,
      model: null,
      specifications: {},
      capturedAt: '2026-05-20T00:00:00.000Z',
    },
    calibrationLocationSnapshot: null,
    calibrationPhaseSnapshot: null,
    ...overrides,
  }
}

describe('the draft shortcut', () => {
  it('Ctrl+S saves the draft, even while a reading has the focus', async () => {
    renderBench(benchJob())
    const reading = document.querySelector(
      '[data-bench-field="pontos"][data-bench-row="0"]',
    )
    const input =
      reading instanceof HTMLInputElement
        ? reading
        : reading?.querySelector('input')
    if (!input) throw new Error('the first point has no reading input')
    input.focus()
    fireEvent.keyDown(input, { key: 's', ctrlKey: true })
    await waitFor(() => expect(apiMocks.saveExecution).toHaveBeenCalled())
  })
})

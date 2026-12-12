// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { JobData } from '@/features/jobs/execution'

const apiMocks = vi.hoisted(() => ({ submitExecution: vi.fn() }))
const queryMocks = vi.hoisted(() => ({
  useActiveReferenceStandardsData: vi.fn(),
  useCompositionProfilesData: vi.fn(),
  useEffectiveEnvironmentalLimitsData: vi.fn(),
  useJobDetailData: vi.fn(),
}))
const toastMocks = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }))
const draftOwner = vi.hoisted(
  (): { current: { organizationId: string; userId: string } | null } => ({
    current: null,
  }),
)

// The same engine stub as the bench's own workflow test: the gate and the
// payload do not depend on formula evaluation.
vi.mock('@/features/methods/runtime/math-runtime', () => ({
  buildFormulaContext: (
    _method: unknown,
    source: { data?: Record<string, unknown> },
  ) => source.data ?? {},
  createMethodCalculationEngine: () => ({}),
  effectiveVariableBindings: () => [],
  evaluateFormulaRows: () => ({ success: false, error: 'not used' }),
  evaluateFormulaScalar: () => ({ success: false, error: 'not used' }),
  evaluateStructuredValidation: () => ({ passed: true }),
  normalizeMethodValidations: (validations: unknown) =>
    Array.isArray(validations) ? validations : [],
}))
vi.mock('@/features/jobs/queries', () => queryMocks)
vi.mock('@/features/jobs/use-execution-draft-owner', () => ({
  useExecutionDraftOwner: () => draftOwner.current,
}))
vi.mock('@/utils/api', () => ({
  calibraApi: { jobs: { submitExecution: apiMocks.submitExecution } },
}))
vi.mock('@calibra-facil/ui/toast-facade', () => ({ toast: toastMocks }))

import { writeExecutionDraft } from '@/features/jobs/execution-draft'
import { BoardSubmitCheck } from './board-submit-check'

function today() {
  const now = new Date()
  return new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    12,
  ).toISOString()
}

function executableJob(overrides: Partial<JobData> = {}): JobData {
  return {
    id: 7,
    jobId: 'CAL-0007',
    status: 'IN_PROGRESS',
    customerName: 'Cliente Exemplo',
    assetName: 'Balanca',
    assetTag: 'BAL-01',
    assetTypeId: 1,
    serviceName: 'Calibracao',
    methodSnapshot: {
      methodId: 1,
      methodName: 'Metodo',
      methodVersion: 1,
      dataFields: [
        {
          key: 'load',
          label: 'Carga',
          type: 'number',
          required: true,
          unit: 'g',
        },
      ],
      formulas: [],
      validations: [],
      uncertaintyParams: [],
    },
    data: { load: 10 },
    results: null,
    standardsSnapshot: [],
    assetSnapshot: {
      assetId: 1,
      assetTypeId: 1,
      assetTypeName: 'Balanca',
      assetTypeSlug: 'scale',
      name: 'Balanca',
      tag: 'BAL-01',
      serialNumber: 'SN-01',
      manufacturer: null,
      model: null,
      specifications: {},
      capturedAt: '2026-05-20T00:00:00.000Z',
    },
    calibrationLocationSnapshot: {
      type: 'lab',
      addressText: 'Rua Laboratorio',
    },
    ...overrides,
  }
}

function renderCheck() {
  const onSubmitted = vi.fn()
  const onOpenBench = vi.fn()
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={queryClient}>
      <BoardSubmitCheck
        jobId="CAL-0007"
        jobCode="CAL-0007"
        open
        onOpenChange={() => {}}
        onSubmitted={onSubmitted}
        onOpenBench={onOpenBench}
      />
    </QueryClientProvider>,
  )
  return { onSubmitted, onOpenBench }
}

describe('BoardSubmitCheck (the bench gate, from a drop)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.localStorage.clear()
    draftOwner.current = null
    apiMocks.submitExecution.mockResolvedValue({ id: 7 })
    queryMocks.useActiveReferenceStandardsData.mockReturnValue({
      data: {
        data: [],
        pagination: { page: 1, limit: 100, total: 0, totalPages: 0 },
      },
      isPending: false,
    })
    queryMocks.useEffectiveEnvironmentalLimitsData.mockReturnValue({
      data: undefined,
      isLoading: false,
    })
    queryMocks.useCompositionProfilesData.mockReturnValue({
      data: { data: [] },
    })
  })
  afterEach(() => cleanup())

  it('names what is missing, offers the bench and never submits', async () => {
    queryMocks.useJobDetailData.mockReturnValue({
      data: executableJob({ performedAt: null }),
      error: null,
      isLoading: false,
    })
    const { onOpenBench } = renderCheck()

    expect(
      await screen.findByText('Falta: informe a data da calibração.'),
    ).toBeTruthy()
    // The required-items gate is the one that fails, by icon and in words.
    const required = document.querySelector('[data-check="required"]')
    expect(required?.getAttribute('data-state')).toBe('blocked')
    expect(required?.textContent).toContain('impede o envio')
    expect(
      screen.queryByRole('button', { name: /^enviar .*para revisão/i }),
    ).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Abrir na bancada' }))
    expect(onOpenBench).toHaveBeenCalledWith('CAL-0007')
    expect(apiMocks.submitExecution).not.toHaveBeenCalled()
  })

  it('sends readings missing in the saved worksheet back to the bench', async () => {
    queryMocks.useJobDetailData.mockReturnValue({
      data: executableJob({ performedAt: today(), data: {} }),
      error: null,
      isLoading: false,
    })
    renderCheck()
    expect(
      await screen.findByText(/Falta: preencha a leitura obrigatória/),
    ).toBeTruthy()
    expect(apiMocks.submitExecution).not.toHaveBeenCalled()
  })

  it('submits what is saved, with the bench payload, once confirmed', async () => {
    queryMocks.useJobDetailData.mockReturnValue({
      data: executableJob({ performedAt: today() }),
      error: null,
      isLoading: false,
    })
    const { onSubmitted } = renderCheck()

    expect(await screen.findByText(/Pronto para enviar/)).toBeTruthy()
    // Every gate resolved; nothing blocked or flagged.
    const states = Array.from(
      document.querySelectorAll('[data-check]'),
      (row) => row.getAttribute('data-state'),
    )
    expect(states).not.toContain('blocked')
    expect(states).not.toContain('warning')
    expect(apiMocks.submitExecution).not.toHaveBeenCalled()
    // The primary names the record it sends.
    fireEvent.click(
      screen.getByRole('button', { name: 'Enviar para revisão CAL-0007' }),
    )

    await waitFor(() => expect(onSubmitted).toHaveBeenCalled())
    expect(apiMocks.submitExecution).toHaveBeenCalledWith({
      params: { id: 'CAL-0007' },
      body: expect.objectContaining({
        selectedStandardIds: [],
        data: { load: 10 },
        calibrationLocation: {
          type: 'lab',
          addressText: 'Rua Laboratorio',
          notes: null,
        },
      }),
    })
  })

  it('refuses while this device holds unsaved readings', async () => {
    draftOwner.current = { organizationId: 'org-1', userId: 'user-1' }
    const job = executableJob({
      performedAt: today(),
      updatedAt: '2026-01-01T00:00:00.000Z',
    })
    writeExecutionDraft({
      scope: { organizationId: 'org-1', userId: 'user-1', jobId: '7' },
      values: {
        formData: { load: 12 },
        selectedStandardIds: [],
        environment: { temperature: null, humidity: null, pressure: null },
        calibrationLocation: {
          type: 'lab',
          addressText: 'Rua Laboratorio',
          notes: null,
        },
        calibrationPhases: { blocks: {} },
        performedAt: '',
        backdateReason: '',
        methodDeviations: '',
      },
      baseUpdatedAt: '2026-01-01T00:00:00.000Z',
    })
    queryMocks.useJobDetailData.mockReturnValue({
      data: job,
      error: null,
      isLoading: false,
    })
    renderCheck()

    expect(
      await screen.findByText('Há leituras não salvas neste dispositivo'),
    ).toBeTruthy()
    expect(
      screen.queryByRole('button', { name: /^enviar .*para revisão/i }),
    ).toBeNull()
    expect(apiMocks.submitExecution).not.toHaveBeenCalled()
  })

  it('refuses a job that left execution since the board was read', async () => {
    queryMocks.useJobDetailData.mockReturnValue({
      data: executableJob({ status: 'REVIEW', performedAt: today() }),
      error: null,
      isLoading: false,
    })
    renderCheck()
    expect(await screen.findByText(/não está mais em execução/)).toBeTruthy()
    expect(apiMocks.submitExecution).not.toHaveBeenCalled()
  })

  it('lists the bench alerts and makes the bench the primary action when the gate passes', async () => {
    queryMocks.useJobDetailData.mockReturnValue({
      data: executableJob({
        performedAt: today(),
        unitId: 1,
        environmentalSnapshot: {
          temperature: 30,
          humidity: null,
          pressure: null,
          recordedAt: '2026-12-08T15:00:00.000Z',
          recordedBy: 'user-1',
          limits: null,
          withinLimits: true,
          outOfLimitsJustification: null,
        },
      }),
      error: null,
      isLoading: false,
    })
    queryMocks.useEffectiveEnvironmentalLimitsData.mockReturnValue({
      data: {
        limits: {
          temperatureMin: 18,
          temperatureMax: 22,
          humidityMin: null,
          humidityMax: null,
          pressureMin: null,
          pressureMax: null,
        },
      },
      isLoading: false,
    })
    const { onOpenBench, onSubmitted } = renderCheck()

    expect(await screen.findByText('1 alerta na bancada')).toBeTruthy()
    // The environment gate flags it; the sentence sits under the details.
    const environment = document.querySelector('[data-check="environment"]')
    expect(environment?.getAttribute('data-state')).toBe('warning')
    expect(environment?.textContent).toContain('1 fora da faixa')
    expect(screen.getByText('Detalhes técnicos (1)')).toBeTruthy()
    expect(
      screen.getByText('Temperatura fora da faixa (18 – 22 °C).'),
    ).toBeTruthy()
    // No one-click send: the default action is the bench, sending is the
    // explicit second button the bench itself would allow.
    expect(screen.queryByText(/Pronto para enviar/)).toBeNull()
    expect(
      screen.queryByRole('button', { name: /^enviar .*para revisão/i }),
    ).toBeNull()
    const footer = screen
      .getByRole('button', { name: 'Abrir na bancada' })
      .closest('[data-slot="dialog-footer"]')
    const buttons = Array.from(footer?.querySelectorAll('button') ?? []).map(
      (button) => button.textContent,
    )
    expect(buttons.at(-1)).toBe('Abrir na bancada')
    expect(apiMocks.submitExecution).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Abrir na bancada' }))
    expect(onOpenBench).toHaveBeenCalledWith('CAL-0007')
    fireEvent.click(screen.getByRole('button', { name: 'Enviar mesmo assim' }))
    await waitFor(() => expect(onSubmitted).toHaveBeenCalled())
  })

  it('offers no send past a standard the server will refuse', async () => {
    queryMocks.useJobDetailData.mockReturnValue({
      data: executableJob({
        performedAt: today(),
        standardsSnapshot: [
          {
            id: 3,
            name: 'Massa 1 kg',
            certificateNumber: 'C-3',
            calibrationDate: '2025-01-10',
            uncertainty: 0.1,
            uncertaintyUnit: 'mg',
            coverageFactor: 2,
            distribution: 'normal',
            drift: null,
            certifiedValues: null,
          },
        ],
      }),
      error: null,
      isLoading: false,
    })
    queryMocks.useActiveReferenceStandardsData.mockReturnValue({
      data: {
        data: [
          {
            id: 3,
            name: 'Massa 1 kg',
            serialNumber: 'S-3',
            certificateNumber: 'C-3',
            calibrationDate: '2025-01-10',
            nextCalibrationDate: '2026-01-10',
            uncertainty: 0.1,
            uncertaintyUnit: 'mg',
            coverageFactor: 2,
            distribution: 'normal',
            drift: null,
            certifiedValues: null,
          },
        ],
        pagination: { page: 1, limit: 100, total: 1, totalPages: 1 },
      },
      isPending: false,
    })
    renderCheck()

    expect(
      await screen.findByText(
        'Padrão Massa 1 kg não está mais válido (certificado vencido); a submissão será bloqueada até substituí-lo.',
      ),
    ).toBeTruthy()
    expect(
      document
        .querySelector('[data-check="standards"]')
        ?.getAttribute('data-state'),
    ).toBe('blocked')
    expect(screen.queryByRole('button', { name: /^Enviar/ })).toBeNull()
    expect(
      screen.getByRole('button', { name: 'Abrir na bancada' }),
    ).toBeTruthy()
    expect(apiMocks.submitExecution).not.toHaveBeenCalled()
  })
})

// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const navigate = vi.fn()

const apiMocks = vi.hoisted(() => ({
  createNonConformance: vi.fn(),
  getStandard: vi.fn(),
}))

const toastMocks = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
}))

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => (options: unknown) => ({ options }),
  useNavigate: () => navigate,
  Link: ({ to, children, ...props }: { to: string; children?: ReactNode }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}))

vi.mock('@/utils/api', () => ({
  calibraApi: {
    nonConformances: {
      create: apiMocks.createNonConformance,
    },
    standards: {
      get: apiMocks.getStandard,
    },
  },
}))

vi.mock('@/features/quality/queries', () => ({
  useNonConformanceJobsData: () => ({
    data: {
      data: [{ id: 42, jobId: 'CAL-42', status: 'APPROVED' }],
    },
  }),
}))

vi.mock('@calibra-facil/ui/toast-facade', () => ({
  toast: toastMocks,
}))

vi.mock('@calibra-facil/ui/date-picker', () => ({
  DatePicker: ({
    onChange,
    placeholder,
  }: {
    onChange?: (date: Date | undefined) => void
    placeholder?: string
  }) => (
    <div>
      <button
        type="button"
        // A date picker hands back the chosen day at local midnight.
        onClick={() => onChange?.(new Date(2026, 4, 20))}
      >
        {placeholder}
      </button>
      <button type="button" onClick={() => onChange?.(undefined)}>
        Limpar data
      </button>
    </div>
  ),
}))

vi.mock('@calibra-facil/ui/select', () => ({
  Select: ({
    value,
    onValueChange,
    children,
  }: {
    value?: string
    onValueChange?: (value: string) => void
    children: ReactNode
  }) => (
    <select
      value={value ?? ''}
      onChange={(event) => onValueChange?.(event.target.value)}
    >
      {children}
    </select>
  ),
  SelectTrigger: (_props: { children: ReactNode }) => null,
  SelectValue: ({ children }: { children?: ReactNode }) => <>{children}</>,
  SelectContent: ({ children }: { children: ReactNode }) => <>{children}</>,
  SelectItem: ({ value, children }: { value: string; children: ReactNode }) => (
    <option value={value}>{children}</option>
  ),
}))

import { NewNCPage } from '@/features/quality/nc-new-page'
import { parseNewNcSearch, type NewNcSearch } from './nc-new-search'
import { registerNcSearch } from './register-nc-action'

describe('new NC route workflow', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    apiMocks.createNonConformance.mockResolvedValue({
      id: 12,
      ncNumber: 'NC-12',
    })
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('submits a schema-validated NC payload and navigates to the detail page', async () => {
    renderRoute()

    fireEvent.click(screen.getByRole('radio', { name: /Equipamento/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Selecione a data' }))
    fireEvent.change(screen.getByLabelText('Hora'), {
      target: { value: '14:35' },
    })
    fireEvent.change(screen.getByRole('combobox'), {
      target: { value: '42' },
    })
    fireEvent.change(
      screen.getByPlaceholderText(
        'O que foi observado, onde, como foi detectado e qual o impacto potencial.',
      ),
      {
        target: {
          value: 'Equipamento apresentou resultado fora da tolerância',
        },
      },
    )
    fireEvent.click(screen.getByRole('button', { name: 'Registrar NC' }))

    await waitFor(() =>
      expect(apiMocks.createNonConformance).toHaveBeenCalled(),
    )
    expect(apiMocks.createNonConformance).toHaveBeenCalledWith({
      body: expect.objectContaining({
        type: 'equipment',
        description: 'Equipamento apresentou resultado fora da tolerância',
        jobId: 42,
      }),
    })
    expect(
      apiMocks.createNonConformance.mock.calls[0]?.[0].body.detectedAt,
    ).toBe(new Date(2026, 4, 20, 14, 35).toISOString())
    expect(toastMocks.success).toHaveBeenCalledWith(
      'NC NC-12 registrada com sucesso',
    )
    expect(navigate).toHaveBeenCalledWith({
      to: '/dashboard/nc/$id',
      params: { id: '12' },
    })
  })

  it('surfaces schema validation errors before calling the API', async () => {
    renderRoute()

    fireEvent.click(screen.getByRole('button', { name: 'Limpar data' }))
    fireEvent.change(
      screen.getByPlaceholderText(
        'O que foi observado, onde, como foi detectado e qual o impacto potencial.',
      ),
      {
        target: {
          value: 'Equipamento apresentou resultado fora da tolerância',
        },
      },
    )
    fireEvent.click(screen.getByRole('button', { name: 'Registrar NC' }))

    await waitFor(() =>
      expect(toastMocks.error).toHaveBeenCalledWith(
        'Data de detecção é obrigatória',
      ),
    )
    expect(apiMocks.createNonConformance).not.toHaveBeenCalled()
  })
})

describe('"Registrar NC" from a source record (spec §3.7)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    apiMocks.createNonConformance.mockResolvedValue({
      id: 12,
      ncNumber: 'NC-12',
    })
  })

  afterEach(() => {
    cleanup()
  })

  it('parses the source search tolerantly', () => {
    expect(
      parseNewNcSearch({ jobId: '77', jobCode: 'CAL-77', type: 'bogus' }),
    ).toEqual({ jobId: 77, jobCode: 'CAL-77' })
    expect(parseNewNcSearch({ jobId: '-1', standardId: 'x' })).toEqual({})
    expect(registerNcSearch({ kind: 'standard', id: 5 })).toEqual({
      standardId: 5,
      type: 'equipment',
    })
  })

  it('links the source calibration, even one past the first page of jobs', async () => {
    renderRoute(registerNcSearch({ kind: 'job', id: 77, code: 'CAL-77' }))

    expect(
      screen.getByText(/Aberta a partir da calibração CAL-77/),
    ).toBeTruthy()
    fireEvent.change(
      screen.getByPlaceholderText(
        'O que foi observado, onde, como foi detectado e qual o impacto potencial.',
      ),
      { target: { value: 'Leitura como encontrado fora da tolerância' } },
    )
    fireEvent.click(screen.getByRole('button', { name: 'Registrar NC' }))

    await waitFor(() =>
      expect(apiMocks.createNonConformance).toHaveBeenCalledWith({
        body: expect.objectContaining({ jobId: 77, type: 'work' }),
      }),
    )
  })

  it('names the source standard in the description and starts as equipment', async () => {
    apiMocks.getStandard.mockResolvedValue({
      id: 5,
      name: 'Bloco padrão 100 mm',
      serialNumber: 'BP-9',
      certificateNumber: 'LRM-123',
    })
    renderRoute(registerNcSearch({ kind: 'standard', id: 5 }))

    const description = await screen.findByPlaceholderText(
      'O que foi observado, onde, como foi detectado e qual o impacto potencial.',
    )
    expect(descriptionValue(description)).toBe(
      'Padrão de referência Bloco padrão 100 mm, nº de série BP-9, certificado LRM-123: ',
    )
    fireEvent.change(description, {
      target: { value: `${descriptionValue(description)}desvio de 3 µm` },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Registrar NC' }))
    await waitFor(() =>
      expect(apiMocks.createNonConformance).toHaveBeenCalledWith({
        body: expect.objectContaining({ type: 'equipment' }),
      }),
    )
    expect(
      apiMocks.createNonConformance.mock.calls[0]?.[0].body.jobId,
    ).toBeUndefined()
  })

  it('names the source service order in the description (the NC cannot link it)', async () => {
    expect(
      parseNewNcSearch({ serviceOrderId: '9', serviceOrderCode: 'OS-0009' }),
    ).toEqual({ serviceOrderId: 9, serviceOrderCode: 'OS-0009' })
    renderRoute(
      registerNcSearch({ kind: 'service_order', id: 9, code: 'OS-0009' }),
    )

    expect(
      screen.getByText(/Aberta a partir da ordem de serviço OS-0009/),
    ).toBeTruthy()
    const description = screen.getByPlaceholderText(
      'O que foi observado, onde, como foi detectado e qual o impacto potencial.',
    )
    expect(descriptionValue(description)).toBe('Ordem de serviço OS-0009: ')
    fireEvent.change(description, {
      target: { value: `${descriptionValue(description)}lacre rompido` },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Registrar NC' }))
    await waitFor(() =>
      expect(apiMocks.createNonConformance).toHaveBeenCalledWith({
        body: expect.objectContaining({ type: 'work' }),
      }),
    )
    expect(
      apiMocks.createNonConformance.mock.calls[0]?.[0].body.jobId,
    ).toBeUndefined()
  })

  it('names the source instrument in the description and starts as instrument', async () => {
    expect(
      parseNewNcSearch({ assetId: '3', assetCode: 'LCB-BAL-005', jobId: '0' }),
    ).toEqual({ assetId: 3, assetCode: 'LCB-BAL-005' })
    renderRoute(registerNcSearch({ kind: 'asset', id: 3, code: 'LCB-BAL-005' }))

    expect(
      screen.getByText(/Aberta a partir do instrumento LCB-BAL-005/),
    ).toBeTruthy()
    const description = screen.getByPlaceholderText(
      'O que foi observado, onde, como foi detectado e qual o impacto potencial.',
    )
    expect(descriptionValue(description)).toBe('Instrumento LCB-BAL-005: ')
    fireEvent.change(description, {
      target: { value: `${descriptionValue(description)}visor trincado` },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Registrar NC' }))
    await waitFor(() =>
      expect(apiMocks.createNonConformance).toHaveBeenCalledWith({
        body: expect.objectContaining({ type: 'equipment' }),
      }),
    )
  })
})

function descriptionValue(element: HTMLElement): string {
  return element instanceof HTMLTextAreaElement ? element.value : ''
}

function renderRoute(search?: NewNcSearch) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })

  render(
    <QueryClientProvider client={queryClient}>
      <NewNCPage search={search} />
    </QueryClientProvider>,
  )
  return queryClient
}

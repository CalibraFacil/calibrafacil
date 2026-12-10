// @vitest-environment jsdom

import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from '@tanstack/react-query'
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
  createCapa: vi.fn(),
}))

const toastMocks = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
}))

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => (options: unknown) => ({ options }),
  lazyRouteComponent: () => undefined,
  useNavigate: () => navigate,
  Link: ({ to, children, ...props }: { to: string; children?: ReactNode }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}))

vi.mock('@/utils/api', () => ({
  calibraApi: {
    capas: {
      create: apiMocks.createCapa,
    },
  },
}))

vi.mock('@/features/quality/queries', () => ({
  useCapaResponsibleMembersData: () => ({
    data: {
      data: [{ id: 'user-1', name: 'Ana Técnica', role: 'TECHNICIAN' }],
    },
  }),
}))

vi.mock('@/runtime/sync-status', () => ({
  CloudOnlyOfflineState: ({ title }: { title: string }) => <div>{title}</div>,
  useDesktopCloudOnlyUnavailable: () => false,
}))

vi.mock('@calibra-facil/ui/toast-facade', () => ({
  toast: toastMocks,
}))

vi.mock('@calibra-facil/ui/date-picker', () => ({
  DatePicker: ({
    id,
    onChange,
    placeholder,
    ...aria
  }: {
    id?: string
    onChange?: (date: Date | undefined) => void
    placeholder?: string
    'aria-invalid'?: boolean
  }) => (
    <button
      type="button"
      id={id}
      aria-invalid={aria['aria-invalid']}
      onClick={() => onChange?.(new Date('2026-06-20T00:00:00.000Z'))}
    >
      {placeholder}
    </button>
  ),
}))

vi.mock('@calibra-facil/ui/select', () => ({
  Select: ({
    id,
    value,
    onValueChange,
    children,
  }: {
    id?: string
    value?: string
    onValueChange?: (value: string) => void
    children: ReactNode
  }) => (
    <select
      id={id}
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

import { NewCAPAPage } from '@/features/quality/capa-new-page'
import { capaKeys } from '@/features/quality/keys'

/**
 * What the CAPA list page and the sidebar keep on screen: observers of the
 * list and the summary. A create must make them fetch again, which is how the
 * user sees the new CAPA in the list they land on next (not the cache's flags).
 */
const fetchers = vi.hoisted(() => ({ list: vi.fn(), summary: vi.fn() }))

function ListAndSummaryOnScreen() {
  useQuery({
    queryKey: capaKeys.list({
      organizationId: 'org-1',
      page: 1,
      search: '',
      statusFilter: '',
      severityFilter: '',
      categoryFilter: '',
    }),
    queryFn: () => {
      fetchers.list()
      return { data: [] }
    },
  })
  useQuery({
    queryKey: capaKeys.summary('org-1'),
    queryFn: () => {
      fetchers.summary()
      return { open: 0 }
    },
  })
  return null
}

// Each test mounts the whole form and walks it through role queries (a scan of
// the accessibility tree): quick alone, but past the default 5 s when the full
// suite loads every core.
const WORKFLOW_TIMEOUT_MS = 30_000

describe('new CAPA route workflow', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    fetchers.list.mockClear()
    fetchers.summary.mockClear()
    apiMocks.createCapa.mockResolvedValue({ id: 77, capaNumber: 'CAPA-77' })
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it(
    'submits a schema-validated CAPA payload and navigates to the detail page',
    async () => {
      renderRoute()
      await waitFor(() => expect(fetchers.list).toHaveBeenCalledTimes(1))
      await waitFor(() => expect(fetchers.summary).toHaveBeenCalledTimes(1))

      fireEvent.change(
        screen.getByPlaceholderText('Título resumido da ação corretiva'),
        {
          target: { value: 'Ajustar procedimento' },
        },
      )
      fireEvent.change(
        screen.getByPlaceholderText(
          'Descreva detalhadamente o problema encontrado, incluindo evidências e impacto...',
        ),
        {
          target: {
            value: 'Procedimento atual permite execução ambígua em campo',
          },
        },
      )
      fireEvent.change(
        screen.getByPlaceholderText(
          'Descreva as ações a serem tomadas para corrigir o problema e prevenir recorrência...',
        ),
        {
          target: {
            value: 'Revisar procedimento e treinar equipe técnica',
          },
        },
      )
      fireEvent.change(screen.getByLabelText('Responsável'), {
        target: { value: 'user-1' },
      })
      fireEvent.click(screen.getByLabelText('Prazo'))
      fireEvent.click(screen.getByRole('button', { name: 'Criar CAPA' }))

      await waitFor(() => expect(apiMocks.createCapa).toHaveBeenCalled())
      expect(apiMocks.createCapa).toHaveBeenCalledWith({
        body: expect.objectContaining({
          title: 'Ajustar procedimento',
          description: 'Procedimento atual permite execução ambígua em campo',
          source: 'nc_detection',
          type: 'corrective',
          severity: 'minor',
          category: 'procedure',
          actionPlan: 'Revisar procedimento e treinar equipe técnica',
          responsibleId: 'user-1',
        }),
      })
      expect(toastMocks.success).toHaveBeenCalledWith(
        'CAPA-77 criada com sucesso',
      )
      expect(navigate).toHaveBeenCalledWith({
        to: '/dashboard/capa/$id',
        params: { id: '77' },
      })
      // The list and the summary on screen fetched again: the new CAPA shows up.
      await waitFor(() => expect(fetchers.list).toHaveBeenCalledTimes(2))
      await waitFor(() => expect(fetchers.summary).toHaveBeenCalledTimes(2))
    },
    WORKFLOW_TIMEOUT_MS,
  )

  it(
    'surfaces schema validation errors before calling the API',
    async () => {
      renderRoute()

      fireEvent.change(
        screen.getByPlaceholderText('Título resumido da ação corretiva'),
        {
          target: { value: 'Ajustar procedimento' },
        },
      )
      fireEvent.change(
        screen.getByPlaceholderText(
          'Descreva detalhadamente o problema encontrado, incluindo evidências e impacto...',
        ),
        {
          target: {
            value: 'Procedimento atual permite execução ambígua em campo',
          },
        },
      )
      fireEvent.change(
        screen.getByPlaceholderText(
          'Descreva as ações a serem tomadas para corrigir o problema e prevenir recorrência...',
        ),
        {
          target: {
            value: 'Revisar procedimento e treinar equipe técnica',
          },
        },
      )
      fireEvent.click(screen.getByLabelText('Prazo'))
      fireEvent.click(screen.getByRole('button', { name: 'Criar CAPA' }))

      // The refusal sits on the field (announced), focus moves to it, and no
      // toast repeats it.
      const alert = await screen.findByText('Responsável é obrigatório')
      expect(alert.getAttribute('role')).toBe('alert')
      const responsible = screen.getByLabelText('Responsável')
      expect(document.activeElement).toBe(responsible)
      expect(toastMocks.error).not.toHaveBeenCalled()
      expect(apiMocks.createCapa).not.toHaveBeenCalled()
    },
    WORKFLOW_TIMEOUT_MS,
  )

  it(
    'marks every refused field at once, the missing due date included, and focuses the first',
    async () => {
      renderRoute()

      fireEvent.click(screen.getByRole('button', { name: 'Criar CAPA' }))

      expect(await screen.findByText('Título é obrigatório')).toBeTruthy()
      expect(screen.getByText('Descrição é obrigatória')).toBeTruthy()
      expect(screen.getByText('Plano de ação é obrigatório')).toBeTruthy()
      // Not a toast and not a second attempt: the days and the responsible are
      // refused in the same pass as the text rules.
      expect(screen.getByText('Informe o prazo')).toBeTruthy()
      expect(screen.getByText('Responsável é obrigatório')).toBeTruthy()
      expect(screen.getByLabelText('Prazo').getAttribute('aria-invalid')).toBe(
        'true',
      )
      expect(document.activeElement).toBe(screen.getByLabelText('Título'))
      expect(toastMocks.error).not.toHaveBeenCalled()
      expect(apiMocks.createCapa).not.toHaveBeenCalled()

      // Picking the day clears its own refusal.
      fireEvent.click(screen.getByLabelText('Prazo'))
      await waitFor(() =>
        expect(screen.queryByText('Informe o prazo')).toBeNull(),
      )
    },
    WORKFLOW_TIMEOUT_MS,
  )
})

function renderRoute() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })
  render(
    <QueryClientProvider client={queryClient}>
      <ListAndSummaryOnScreen />
      <NewCAPAPage />
    </QueryClientProvider>,
  )
  return queryClient
}

// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  useSearch,
} from '@tanstack/react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

import { parseFromTemplateSearch } from './from-template-search'
import { FromTemplatePage } from './from-template-page'

const fromTemplateMock = vi.fn()
vi.mock('@/utils/api', () => ({
  calibraApi: {
    methods: {
      listMethodTemplates: (input: unknown) => listMock(input),
      fromTemplate: (input: unknown) => fromTemplateMock(input),
    },
    assetTypes: {
      list: () => Promise.resolve({ data: [] }),
    },
  },
}))

const listMock = vi.fn()

const ENTRY = {
  templateKey: 'weighing-instrument',
  templateVersion: 1,
  language: 'pt-BR' as const,
  discipline: 'mass',
  defaultName: 'Calibração de balança (cg-18)',
  defaultAccreditedScope: false,
  assetTypeSlug: 'balanca-digital',
  description: 'desc',
  model: 'formulas' as const,
  counts: {
    dataFields: 6,
    formulas: 4,
    validations: 1,
    uncertaintyParams: 0,
    verificar: 2,
    omitted: 1,
  },
  governance: {
    summary: 'Resumo do método de massa.',
    measurand: 'E = indicação − m_ref',
    model: 'formulas' as const,
    sources: [{ title: 'EURAMET cg-18', edition: 'v4.0', section: '§7.1' }],
    conformanceNotes: [],
    verificarItems: [
      {
        ref: '§7.1.2.2',
        item: 'Empuxo entra como entrada — calcule, não use 0.',
        severity: 'action' as const,
      },
      {
        ref: '§5.1',
        item: 'Item informativo do método.',
        severity: 'info' as const,
      },
    ],
    omittedComponents: [{ ref: '§7.1.2.4', component: 'Convecção' }],
    reviewStatus: 'draft_pending_revalidation' as const,
  },
  spec: {
    dataFields: [],
    formulas: [],
    measurementModels: [],
    validations: [],
    uncertaintyParams: [],
    certificateContent: null,
  },
  previewScenarios: [],
}

function FromTemplateRouteComponent() {
  const rawSearch = useSearch({ strict: false })
  const search = parseFromTemplateSearch(
    rawSearch satisfies Record<string, unknown>,
  )
  return <FromTemplatePage search={search} />
}

function buildTestRouter(initialSearch = '') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })

  const rootRoute = createRootRoute({
    component: function RootComponent() {
      return (
        <QueryClientProvider client={queryClient}>
          <Outlet />
        </QueryClientProvider>
      )
    },
  })

  const fromTemplateRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/from-template',
    validateSearch: parseFromTemplateSearch,
    component: FromTemplateRouteComponent,
  })

  const routeTree = rootRoute.addChildren([fromTemplateRoute])

  const history = createMemoryHistory({
    initialEntries: [
      `/from-template${initialSearch ? `?${initialSearch}` : ''}`,
    ],
  })

  const router = createRouter({ routeTree, history })

  return { router, queryClient }
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('FromTemplatePage — URL-driven wizard', () => {
  it('REQ-FTPL-001/002: renders catalog when step is absent or unknown', async () => {
    listMock.mockResolvedValue([ENTRY])

    const { router: r1 } = buildTestRouter()
    render(<RouterProvider router={r1} />)
    await screen.findByText(ENTRY.defaultName)
    expect(
      screen.getByRole('button', { name: /revisar contexto/i }),
    ).toBeTruthy()
    cleanup()

    const { router: r2 } = buildTestRouter('step=unknownvalue')
    render(<RouterProvider router={r2} />)
    await screen.findByText(ENTRY.defaultName)
    expect(
      screen.getByRole('button', { name: /revisar contexto/i }),
    ).toBeTruthy()
    cleanup()
  })

  it('REQ-FTPL-003: "Revisar contexto" pushes context step to URL', async () => {
    listMock.mockResolvedValue([ENTRY])

    const { router } = buildTestRouter()
    render(<RouterProvider router={router} />)
    await screen.findByText(ENTRY.defaultName)

    fireEvent.click(screen.getByRole('button', { name: /revisar contexto/i }))

    await waitFor(() => {
      const { search } = router.state.location
      expect(search).toMatchObject({
        step: 'context',
        template: 'weighing-instrument',
      })
    })
  })

  it('REQ-FTPL-004: browser history.back() from context returns to catalog', async () => {
    listMock.mockResolvedValue([ENTRY])

    const { router } = buildTestRouter()
    render(<RouterProvider router={router} />)
    await screen.findByText(ENTRY.defaultName)

    fireEvent.click(screen.getByRole('button', { name: /revisar contexto/i }))

    await waitFor(() => {
      expect(router.state.location.search).toMatchObject({ step: 'context' })
    })

    router.history.back()

    await waitFor(() => {
      const search = router.state.location.search
      expect(search.step === undefined || search.step === 'catalog').toBe(true)
    })

    await screen.findByText(ENTRY.defaultName)
    expect(
      screen.getByRole('button', { name: /revisar contexto/i }),
    ).toBeTruthy()
  })

  it('REQ-FTPL-005: step=context with missing template renders catalog', async () => {
    listMock.mockResolvedValue([ENTRY])

    const { router: r1 } = buildTestRouter('step=context')
    render(<RouterProvider router={r1} />)
    await screen.findByText(ENTRY.defaultName)
    expect(
      screen.getByRole('button', { name: /revisar contexto/i }),
    ).toBeTruthy()
    cleanup()

    const { router: r2 } = buildTestRouter('step=context&template=nonexistent')
    render(<RouterProvider router={r2} />)
    await screen.findByText(ENTRY.defaultName)
    expect(
      screen.getByRole('button', { name: /revisar contexto/i }),
    ).toBeTruthy()
    cleanup()

    const { router: r3 } = buildTestRouter('step=confirm')
    render(<RouterProvider router={r3} />)
    await screen.findByText(ENTRY.defaultName)
    expect(
      screen.getByRole('button', { name: /revisar contexto/i }),
    ).toBeTruthy()
    cleanup()
  })

  it('REQ-FTPL-006: stepper back-click navigates to previous step URL', async () => {
    listMock.mockResolvedValue([ENTRY])

    const { router } = buildTestRouter(
      'step=context&template=weighing-instrument',
    )
    render(<RouterProvider router={router} />)

    await waitFor(() => {
      expect(router.state.location.search).toMatchObject({ step: 'context' })
    })

    const stepperBack = await screen.findByRole('button', {
      name: /voltar para modelo/i,
    })
    fireEvent.click(stepperBack)

    await waitFor(() => {
      const { search } = router.state.location
      expect(search.step === undefined || search.step === 'catalog').toBe(true)
    })
  })

  it('REQ-FTPL-007: acks start unchecked; submit disabled until all checked', async () => {
    listMock.mockResolvedValue([ENTRY])

    const { router } = buildTestRouter(
      'step=confirm&template=weighing-instrument',
    )
    render(<RouterProvider router={router} />)

    const submit = await screen.findByRole('button', {
      name: /criar rascunho/i,
    })
    expect(submit.hasAttribute('disabled')).toBe(true)

    const checkboxes = screen.getAllByRole('checkbox')
    for (const cb of checkboxes) {
      expect(cb.getAttribute('data-checked')).toBeNull()
    }

    for (const cb of checkboxes) {
      fireEvent.click(cb)
    }

    await waitFor(() =>
      expect(
        screen
          .getByRole('button', { name: /criar rascunho/i })
          .hasAttribute('disabled'),
      ).toBe(false),
    )
  })

  it('REQ-FTPL-007 (keyed remount): acks reset when returning to confirm step', async () => {
    listMock.mockResolvedValue([ENTRY])

    const { router } = buildTestRouter()
    render(<RouterProvider router={router} />)
    await screen.findByText(ENTRY.defaultName)

    router.history.push(
      '/from-template?step=confirm&template=weighing-instrument',
    )
    await waitFor(() => {
      expect(router.state.location.search).toMatchObject({ step: 'confirm' })
    })

    const checkboxes = await screen.findAllByRole('checkbox')
    for (const cb of checkboxes) {
      fireEvent.click(cb)
    }
    await waitFor(() =>
      expect(
        screen
          .getByRole('button', { name: /criar rascunho/i })
          .hasAttribute('disabled'),
      ).toBe(false),
    )

    router.history.back()
    await waitFor(() => {
      const step = router.state.location.search.step
      expect(
        step === undefined || step === 'catalog' || step === 'context',
      ).toBe(true)
    })

    router.history.forward()
    await waitFor(() => {
      expect(router.state.location.search).toMatchObject({ step: 'confirm' })
    })

    const newCheckboxes = screen.getAllByRole('checkbox')
    for (const cb of newCheckboxes) {
      expect(cb.getAttribute('data-checked')).toBeNull()
    }
    expect(
      screen
        .getByRole('button', { name: /criar rascunho/i })
        .hasAttribute('disabled'),
    ).toBe(true)
  })

  it('REQ-FTPL-008: submit calls fromTemplate with correct templateKey', async () => {
    listMock.mockResolvedValue([ENTRY])
    fromTemplateMock.mockResolvedValue({ id: 42 })

    const { router } = buildTestRouter(
      'step=confirm&template=weighing-instrument',
    )
    render(<RouterProvider router={router} />)

    await screen.findByRole('button', { name: /criar rascunho/i })

    for (const cb of screen.getAllByRole('checkbox')) {
      fireEvent.click(cb)
    }

    await waitFor(() =>
      expect(
        screen
          .getByRole('button', { name: /criar rascunho/i })
          .hasAttribute('disabled'),
      ).toBe(false),
    )

    fireEvent.click(screen.getByRole('button', { name: /criar rascunho/i }))

    await waitFor(() => {
      expect(fromTemplateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({ templateKey: 'weighing-instrument' }),
        }),
      )
    })
  })

  it('catalog cards expose only "Revisar contexto" — no adopt affordance', async () => {
    listMock.mockResolvedValue([ENTRY])

    const { router } = buildTestRouter()
    render(<RouterProvider router={router} />)
    await screen.findByText(ENTRY.defaultName)

    expect(
      screen.getByRole('button', { name: /revisar contexto/i }),
    ).toBeTruthy()
    expect(
      screen.queryByRole('button', { name: /adotar|criar rascunho/i }),
    ).toBeNull()
  })

  it('shows governance context on context step', async () => {
    listMock.mockResolvedValue([ENTRY])

    const { router } = buildTestRouter(
      'step=context&template=weighing-instrument',
    )
    render(<RouterProvider router={router} />)

    await screen.findByText(/Empuxo entra como entrada/i)
    expect(screen.getByText(/Componentes situacionais/i)).toBeTruthy()
    expect(screen.queryByText(/NÃO é declarado completo/i)).toBeNull()
  })

  it('asks for the catalog in the UI language and creates the method in it', async () => {
    listMock.mockResolvedValue([ENTRY])
    fromTemplateMock.mockResolvedValue({ publicId: 'm-1' })

    const { router } = buildTestRouter(
      'step=confirm&template=weighing-instrument',
    )
    render(<RouterProvider router={router} />)

    await screen.findByRole('button', { name: /criar rascunho/i })
    expect(listMock).toHaveBeenCalledWith({ query: { language: 'pt-BR' } })
    expect(
      screen.getAllByRole('combobox', { name: /idioma do método/i }),
    ).toHaveLength(1)

    for (const cb of screen.getAllByRole('checkbox')) {
      fireEvent.click(cb)
    }
    fireEvent.click(screen.getByRole('button', { name: /criar rascunho/i }))

    await waitFor(() => {
      expect(fromTemplateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({ language: 'pt-BR' }),
        }),
      )
    })
  })

  it('creates the method in the language chosen in the URL, named in it', async () => {
    const german = {
      ...ENTRY,
      language: 'de' as const,
      defaultName: 'Kalibrierung von Waagen (cg-18)',
    }
    listMock.mockImplementation((input: unknown) =>
      Promise.resolve(
        JSON.stringify(input).includes('"de"') ? [german] : [ENTRY],
      ),
    )
    fromTemplateMock.mockResolvedValue({ publicId: 'm-2' })

    const { router } = buildTestRouter(
      'step=confirm&template=weighing-instrument&language=de',
    )
    render(<RouterProvider router={router} />)

    const nameInput = await screen.findByDisplayValue(german.defaultName)
    expect(nameInput).toBeTruthy()
    expect(listMock).toHaveBeenCalledWith({ query: { language: 'de' } })

    for (const cb of screen.getAllByRole('checkbox')) {
      fireEvent.click(cb)
    }
    fireEvent.click(screen.getByRole('button', { name: /criar rascunho/i }))

    await waitFor(() => {
      expect(fromTemplateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({
            templateKey: 'weighing-instrument',
            language: 'de',
            name: german.defaultName,
          }),
        }),
      )
    })
  })
})

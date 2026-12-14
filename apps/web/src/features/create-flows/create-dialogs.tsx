import {
  createContext,
  lazy,
  Suspense,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react'

export type CreateDialogKind = 'service-order' | 'request'

type CreateDialogs = {
  openCreate: (kind: CreateDialogKind) => void
  preload: (kind: CreateDialogKind) => void
}

type CreateDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const loaders: Record<
  CreateDialogKind,
  () => Promise<{ default: ComponentType<CreateDialogProps> }>
> = {
  'service-order': () =>
    import(
      '@/features/service-orders/create-dialog/service-order-create-dialog'
    ).then((module) => ({ default: module.ServiceOrderCreateDialog })),
  request: () =>
    import('@/features/requests/create-dialog/request-create-dialog').then(
      (module) => ({ default: module.RequestCreateDialog }),
    ),
}

const ServiceOrderCreateDialog = lazy(loaders['service-order'])
const RequestCreateDialog = lazy(loaders.request)

const CreateDialogsContext = createContext<CreateDialogs | null>(null)

export function useCreateDialogs(): CreateDialogs {
  const context = useContext(CreateDialogsContext)
  if (!context) {
    throw new Error('useCreateDialogs must be used within CreateDialogsProvider')
  }
  return context
}

export function useOptionalCreateDialogs(): CreateDialogs | null {
  return useContext(CreateDialogsContext)
}

export function CreateDialogsProvider({ children }: { children: ReactNode }) {
  const [active, setActive] = useState<{
    kind: CreateDialogKind
    session: number
  } | null>(null)
  const [open, setOpen] = useState(false)

  const openCreate = useCallback((kind: CreateDialogKind) => {
    setActive((current) => ({ kind, session: (current?.session ?? 0) + 1 }))
    setOpen(true)
  }, [])
  const preload = useCallback((kind: CreateDialogKind) => {
    void loaders[kind]()
  }, [])
  const value = useMemo(() => ({ openCreate, preload }), [openCreate, preload])

  return (
    <CreateDialogsContext.Provider value={value}>
      {children}
      {active ? (
        <Suspense fallback={null}>
          {active.kind === 'service-order' ? (
            <ServiceOrderCreateDialog
              key={active.session}
              onOpenChange={setOpen}
              open={open}
            />
          ) : (
            <RequestCreateDialog
              key={active.session}
              onOpenChange={setOpen}
              open={open}
            />
          )}
        </Suspense>
      ) : null}
    </CreateDialogsContext.Provider>
  )
}

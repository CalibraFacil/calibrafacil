import { Link, useNavigate } from '@tanstack/react-router'
import {
  METHOD_MACHINE,
  type MethodStatus,
} from '@calibra-facil/schemas/machines'
import { methodRouteId } from '@calibra-facil/shared/route-identifiers'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { lazy, Suspense } from 'react'
import { toast } from '@calibra-facil/ui/toast-facade'

import { calibraApi } from '@/utils/api'
import { useMethodEditData } from '@/features/methods/queries'
import { Button } from '@calibra-facil/ui/button'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { HugeiconsIcon } from '@hugeicons/react'
import { AlertCircleIcon } from '@hugeicons/core-free-icons'
import { CalibrationMethodIcon } from '@calibra-facil/ui/metrology-icons'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { EmptyState } from '@calibra-facil/ui/empty'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import { MethodStatusBadge } from '@/features/methods/components/method-status-badge'
import { ActionAvailabilityGate } from '@/components/availability/action-availability-gate'
import { useOperationAvailability } from '@/runtime/use-operation-availability'
import {
  draftToMethodSavePayload,
  methodDataToDraft,
} from '@/features/methods/builder/adapters'
import type { MethodDraft } from '@/features/methods/builder/types'
import { methodKeys } from '@/features/methods/keys'

const MethodBuilder = lazy(() =>
  import('@/features/methods/builder/method-builder').then((module) => ({
    default: module.MethodBuilder,
  })),
)

export function EditMethodPage({ id }: { id: string }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const { data: method, isLoading, error } = useMethodEditData(id)

  const updateMutation = useMutation({
    mutationFn: async (draft: MethodDraft) => {
      const payload = draftToMethodSavePayload(draft)
      return calibraApi.methods.update({
        params: { id: method?.id ?? id },
        body: payload,
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: methodKeys.all })
      toast.success('Método salvo')
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  // Only a published method can be versioned (the API refuses any other); the
  // cloud command is gated like the rest of the authoring flow.
  const newVersionAvailability = useOperationAvailability(
    'methods',
    'createNewVersion',
  )
  const newVersionMutation = useMutation({
    mutationFn: (methodId: number) =>
      calibraApi.methods.createNewVersion({ params: { id: methodId } }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: methodKeys.all })
      toast.success('Nova versão criada')
      navigate({
        to: '/dashboard/methods/$id/edit',
        params: { id: methodRouteId(created) },
      })
    },
    onError: (mutationError) => {
      toast.error(mutationError.message)
    },
  })

  if (error) {
    return (
      <PageContainer>
        <Alert variant="error">
          <HugeiconsIcon icon={AlertCircleIcon} />
          <AlertTitle>Não foi possível carregar o método</AlertTitle>
          <AlertDescription>
            <p>{error.message}</p>
            <div>
              <Button
                variant="outline"
                size="sm"
                render={<Link to="/dashboard/methods" />}
              >
                Voltar para os métodos
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      </PageContainer>
    )
  }

  if (isLoading || !method) {
    return <MethodBuilderSkeleton />
  }

  if (!METHOD_MACHINE.canTransition(method.status ?? null, 'edit')) {
    const methodId = method.id
    return (
      <PageContainer width="narrow">
        <PageHeader
          back={{
            label: 'Métodos de calibração',
            render: <Link to="/dashboard/methods" />,
          }}
          title={method.name}
          titleAdornment={<MethodStatusBadge status={method.status} />}
          meta={[
            { label: <span className="font-mono">v{method.version}</span> },
          ]}
        />
        <div className="rounded-xl border bg-card">
          <EmptyState
            titleAs="h2"
            icon={CalibrationMethodIcon}
            title="Método não editável"
            description={notEditableDescription(method.status)}
            actions={
              <>
                {method.status === 'PUBLISHED' && methodId !== undefined ? (
                  <ActionAvailabilityGate availability={newVersionAvailability}>
                    {({ disabled }) => (
                      <Button
                        onClick={() => newVersionMutation.mutate(methodId)}
                        loading={newVersionMutation.isPending}
                        disabled={disabled}
                      >
                        Criar nova versão
                      </Button>
                    )}
                  </ActionAvailabilityGate>
                ) : null}
                <Button
                  variant={
                    method.status === 'PUBLISHED' ? 'outline' : 'default'
                  }
                  render={<Link to="/dashboard/methods/$id" params={{ id }} />}
                >
                  Ver método
                </Button>
                <Button
                  variant="outline"
                  render={<Link to="/dashboard/methods" />}
                >
                  Todos os métodos
                </Button>
              </>
            }
          />
        </div>
      </PageContainer>
    )
  }

  return (
    <Suspense fallback={<MethodBuilderSkeleton />}>
      <MethodBuilder
        initialDraft={methodDataToDraft(method)}
        onSave={(data) => updateMutation.mutateAsync(data)}
        onCancel={() => navigate({ to: '/dashboard/methods' })}
        onPublished={() => {
          queryClient.invalidateQueries({ queryKey: methodKeys.all })
          navigate({ to: '/dashboard/methods' })
        }}
        isSaving={updateMutation.isPending}
      />
    </Suspense>
  )
}

/** Why the method cannot be edited here, and where its next step lives. */
function notEditableDescription(status: MethodStatus | null | undefined) {
  switch (status) {
    case 'PUBLISHED':
      return 'Este método está publicado e não pode ser editado diretamente. Crie uma nova versão em rascunho para fazer alterações.'
    case 'ARCHIVED':
      return 'Este método está arquivado e não pode ser editado.'
    default:
      return 'Este método está em aprovação e não pode ser editado. Para alterá-lo, retorne-o para rascunho na página do método.'
  }
}

function MethodBuilderSkeleton() {
  return (
    <PageContainer width="wide" aria-busy="true">
      <div className="space-y-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <Skeleton className="h-[40rem] rounded-2xl" />
        <Skeleton className="h-80 rounded-2xl" />
      </div>
    </PageContainer>
  )
}

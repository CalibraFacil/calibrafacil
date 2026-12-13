import { t } from '@lingui/core/macro'
import { methodRouteId } from '@calibra-facil/shared/route-identifiers'
import { useNavigate } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { lazy, Suspense } from 'react'
import { toast } from '@calibra-facil/ui/toast-facade'

import { calibraApi } from '@/utils/api'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { Skeleton } from '@calibra-facil/ui/skeleton'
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

export function NewMethodPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const createMutation = useMutation({
    mutationFn: async (draft: MethodDraft) => {
      const payload = draftToMethodSavePayload(draft)
      return calibraApi.methods.create({ body: payload })
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: methodKeys.all })
      toast.success(t`Método salvo como rascunho`)
      navigate({
        to: '/dashboard/methods/$id/edit',
        params: { id: methodRouteId(data) },
      })
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  return (
    <Suspense fallback={<MethodBuilderSkeleton />}>
      <MethodBuilder
        initialDraft={methodDataToDraft()}
        onSave={(data) => createMutation.mutateAsync(data)}
        onCancel={() => navigate({ to: '/dashboard/methods' })}
        isSaving={createMutation.isPending}
        isNew
      />
    </Suspense>
  )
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

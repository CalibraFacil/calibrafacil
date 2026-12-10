import { assetRouteId } from '@calibra-facil/shared/route-identifiers'
import { Link, useNavigate } from '@tanstack/react-router'
import { HugeiconsIcon } from '@hugeicons/react'
import { Alert02Icon } from '@hugeicons/core-free-icons'

import { useAssetDetailData } from '@/features/assets/queries'
import { AssetEditForm } from '@/features/assets/components/asset-edit-form'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import {
  shouldReturnToSyncConflicts,
  SyncConflictReturnNotice,
  type SyncConflictReturnSearch,
} from '@/runtime/sync-conflict-return'

export function EditAssetPage({
  id,
  conflictReturn,
}: {
  id: string
  conflictReturn: SyncConflictReturnSearch
}) {
  const navigate = useNavigate()
  const { data: asset, isLoading, error: fetchError } = useAssetDetailData(id)

  if (isLoading) {
    return (
      <PageContainer aria-busy="true">
        <PageHeader title="Editar ativo" />
        {Array.from({ length: 3 }).map((_section, sectionIndex) => (
          <Skeleton key={sectionIndex} className="h-40 rounded-xl" />
        ))}
      </PageContainer>
    )
  }

  if (fetchError || !asset) {
    return (
      <PageContainer>
        <PageHeader
          back={{ label: 'Ativos', render: <Link to="/dashboard/assets" /> }}
          title="Editar ativo"
        />
        <Alert variant="error">
          <HugeiconsIcon icon={Alert02Icon} />
          <AlertTitle>Não foi possível carregar o ativo.</AlertTitle>
          {fetchError ? (
            <AlertDescription>{fetchError.message}</AlertDescription>
          ) : null}
        </Alert>
      </PageContainer>
    )
  }

  return (
    <PageContainer>
      <SyncConflictReturnNotice search={conflictReturn} />

      <PageHeader
        back={{
          label: asset.name,
          render: <Link to="/dashboard/assets/$id" params={{ id }} />,
        }}
        title="Editar ativo"
        meta={[{ label: <span className="font-mono">{asset.tag}</span> }]}
      />

      <AssetEditForm
        key={asset.id}
        asset={asset}
        assetId={id}
        onSaved={(updated) => {
          if (shouldReturnToSyncConflicts(conflictReturn)) {
            navigate({ to: '/dashboard/sync/conflicts' })
            return
          }
          navigate({
            to: '/dashboard/assets/$id',
            params: { id: assetRouteId({ tag: updated.tag }) },
          })
        }}
        onCancel={() =>
          navigate({ to: '/dashboard/assets/$id', params: { id } })
        }
      />
    </PageContainer>
  )
}

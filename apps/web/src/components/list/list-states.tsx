import { t } from '@lingui/core/macro'
import { TriangleAlertIcon } from 'lucide-react'

import { Button } from '@calibra-facil/ui/button'
import { EmptyState } from '@calibra-facil/ui/empty'
import { TableState } from '@calibra-facil/ui/table'

export function ListErrorState({
  title,
  error,
  onRetry,
}: {
  title: string
  error: { message: string } | null | undefined
  onRetry: () => void
}) {
  return (
    <TableState role="alert">
      <EmptyState
        size="sm"
        icon={TriangleAlertIcon}
        title={title}
        description={error?.message}
        actions={
          <Button variant="outline" size="sm" onClick={onRetry}>
            {t`Tentar novamente`}
          </Button>
        }
      />
    </TableState>
  )
}

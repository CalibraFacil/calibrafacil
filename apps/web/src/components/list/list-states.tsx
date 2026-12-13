import { t } from '@lingui/core/macro'
import { TriangleAlertIcon } from 'lucide-react'

import { Button } from '@calibra-facil/ui/button'
import { EmptyState } from '@calibra-facil/ui/empty'
import { TableState } from '@calibra-facil/ui/table'

/**
 * A list that failed to load, in the place of its table (spec T5): the same
 * card the rows would be, inside the list frame, so the toolbar stays and the
 * tray never holds a second box. Announced as an alert.
 */
export function ListErrorState({
  title,
  error,
  onRetry,
}: {
  /** "Não foi possível carregar as ordens de serviço". */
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

import { t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'

import { Button } from '@calibra-facil/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@calibra-facil/ui/card'

import {
  shouldReturnToSyncConflicts,
  type SyncConflictReturnSearch,
} from '@/runtime/sync-conflict-return-search'

export function SyncConflictReturnNotice({
  search,
}: {
  search: SyncConflictReturnSearch
}) {
  if (!shouldReturnToSyncConflicts(search)) return null

  return (
    <Card className="border-amber-500/40 bg-amber-500/10">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{t`Edição para conflito local`}</CardTitle>
        <CardDescription>
          {t`Ajuste os campos necessários, salve e volte para tentar sincronizar a alteração local novamente.`}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button
          variant="outline"
          render={<Link to="/dashboard/sync/conflicts" />}
        >
          {t`Voltar aos conflitos`}
        </Button>
      </CardContent>
    </Card>
  )
}

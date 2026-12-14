import { t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'

import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'

function openStandardLabel(standardName: string | null, standardId: number) {
  if (standardName) return t`Abrir ${standardName}`
  return t`Abrir padrão #${standardId}`
}

export function StandardRecallCallout({
  standardId,
  standardPublicId,
  standardName,
  message,
}: {
  standardId: number
  standardPublicId: string
  standardName: string | null
  message: string
}) {
  return (
    <Alert variant="warning">
      <AlertTitle>{t`Validade dos resultados em risco`}</AlertTitle>
      <AlertDescription>
        {message}{' '}
        <Link
          to="/dashboard/standards/$id"
          params={{ id: standardPublicId }}
          className="font-medium underline underline-offset-2 hover:no-underline"
        >
          {openStandardLabel(standardName, standardId)}
        </Link>
      </AlertDescription>
    </Alert>
  )
}

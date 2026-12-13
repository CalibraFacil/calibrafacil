import { t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'

import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'

/**
 * §7.10 tie-in: an out-of-control chart (or unsatisfactory PT) suggests the
 * reference standard may have issued out-of-tolerance results. Points to the
 * standard detail page, where the reverse-traceability recall panel lives.
 */
function openStandardLabel(standardName: string | null, standardId: number) {
  if (standardName) return t`Abrir ${standardName}`
  return t`Abrir padrão #${standardId}`
}

export function StandardRecallCallout({
  standardId,
  standardName,
  message,
}: {
  standardId: number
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
          params={{ id: String(standardId) }}
          className="font-medium underline underline-offset-2 hover:no-underline"
        >
          {openStandardLabel(standardName, standardId)}
        </Link>
      </AlertDescription>
    </Alert>
  )
}

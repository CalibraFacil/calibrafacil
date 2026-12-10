import { Link } from '@tanstack/react-router'

import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'

/**
 * §7.10 tie-in: an out-of-control chart (or unsatisfactory PT) suggests the
 * reference standard may have issued out-of-tolerance results. Points to the
 * standard detail page, where the reverse-traceability recall panel lives.
 */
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
      <AlertTitle>Validade dos resultados em risco</AlertTitle>
      <AlertDescription>
        {message}{' '}
        <Link
          to="/dashboard/standards/$id"
          params={{ id: String(standardId) }}
          className="font-medium underline underline-offset-2 hover:no-underline"
        >
          Abrir {standardName ?? `padrão #${standardId}`}
        </Link>
      </AlertDescription>
    </Alert>
  )
}

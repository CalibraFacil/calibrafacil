import { t } from '@lingui/core/macro'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { splitVerifyMarkers } from '@calibra-facil/shared/verify-marker'

export function VerifyMarkerText({ text }: { text: string }) {
  const parts = splitVerifyMarkers(text)
  if (parts.every((part) => part.kind === 'text')) return text
  return (
    <>
      {parts.map((part, index) =>
        part.kind === 'text' ? (
          part.text
        ) : (
          <StatusBadge
            key={`marker-${index}`}
            tone="warning"
            className="mx-0.5 align-baseline"
          >
            {t`A verificar`}
          </StatusBadge>
        ),
      )}
    </>
  )
}

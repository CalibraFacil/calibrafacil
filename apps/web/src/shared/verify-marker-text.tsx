import { t } from '@lingui/core/macro'
import { Fragment, type ReactNode } from 'react'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { splitVerifyMarkers } from '@calibra-facil/shared/verify-marker'

export function VerifyMarkerText({
  text,
  renderText = (value) => value,
}: {
  text: string
  renderText?: (text: string) => ReactNode
}) {
  const parts = splitVerifyMarkers(text)
  return (
    <>
      {parts.map((part, index) =>
        part.kind === 'text' ? (
          <Fragment key={`text-${index}`}>{renderText(part.text)}</Fragment>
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

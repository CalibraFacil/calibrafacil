import { t } from '@lingui/core/macro'

import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { Middot } from '@calibra-facil/ui/spoken-separator'

export function InlineLoadError({
  onRetry,
  pending = false,
  what,
}: {
  onRetry: () => void
  pending?: boolean
  what?: string
}) {
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-1 text-muted-foreground text-xs">
      <span className={STATUS_TONE.warning.text}>
        {what ? t`Não foi possível carregar ${what}` : t`não carregou`}
      </span>
      <Middot />
      <button
        type="button"
        disabled={pending}
        className="text-link underline-offset-2 hover:underline disabled:opacity-64"
        onClick={(event) => {
          event.stopPropagation()
          onRetry()
        }}
      >
        {t`tentar de novo`}
      </button>
    </span>
  )
}

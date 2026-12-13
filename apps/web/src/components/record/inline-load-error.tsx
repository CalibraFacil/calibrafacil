import { t } from '@lingui/core/macro'

import { STATUS_TONE } from '@calibra-facil/ui/status-tone'

/**
 * A value on a record that failed to load: "não carregou · tentar de novo".
 * Never a "—" or an empty sentence, which would read as "there is none".
 * The retry stops propagation, so a clickable row does not also open.
 */
export function InlineLoadError({
  onRetry,
  pending = false,
  what,
}: {
  onRetry: () => void
  pending?: boolean
  /** What failed, when the context does not say it ("os eventos"). */
  what?: string
}) {
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-1 text-muted-foreground text-xs">
      <span className={STATUS_TONE.warning.text}>
        {what ? t`Não foi possível carregar ${what}` : t`não carregou`}
      </span>
      <span aria-hidden>·</span>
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

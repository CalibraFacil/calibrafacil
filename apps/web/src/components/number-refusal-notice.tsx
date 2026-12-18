import { t } from '@lingui/core/macro'
import { Button } from '@calibra-facil/ui/button'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'

import type { FieldRefusal } from '@/lib/number-input'

export function NumberRefusalNotice({
  id,
  refusal,
  onUse,
  className,
}: {
  id: string
  refusal: FieldRefusal | null
  onUse: (suggestion: string) => void
  className?: string
}) {
  return (
    <div
      id={id}
      aria-live="polite"
      aria-atomic
      className={cn(refusal ? 'flex flex-col gap-1.5' : 'sr-only', className)}
    >
      {refusal ? (
        <>
          <p
            className={cn(
              'text-pretty text-start text-xs leading-4',
              STATUS_TONE.critical.text,
            )}
          >
            {refusal.message}
          </p>
          {refusal.suggestions.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {refusal.suggestions.map((suggestion) => (
                <Button
                  key={suggestion}
                  type="button"
                  size="xs"
                  variant="outline"
                  className="font-mono tabular-nums pointer-coarse:h-11 pointer-coarse:px-3"
                  aria-label={t`Usar ${suggestion}`}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => onUse(suggestion)}
                >
                  {suggestion}
                </Button>
              ))}
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  )
}

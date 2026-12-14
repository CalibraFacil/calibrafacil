import { t } from '@lingui/core/macro'
import { InfoIcon } from 'lucide-react'
import {
  Tooltip,
  TooltipPopup,
  TooltipTrigger,
} from '@calibra-facil/ui/tooltip'

import {
  legalReferenceCitation,
  type LegalReferenceId,
} from './legal-references'

export function LegalReferenceHint({ id }: { id: LegalReferenceId }) {
  const citation = legalReferenceCitation(id)
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            aria-label={t`Base legal: ${citation}`}
            data-slot="legal-reference"
            className="inline-flex size-4 shrink-0 translate-y-0.5 items-center justify-center rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          />
        }
      >
        <InfoIcon aria-hidden className="size-3.5" />
      </TooltipTrigger>
      <TooltipPopup className="max-w-64">
        <span className="flex flex-col gap-0.5 py-0.5 text-left">
          <span className="font-semibold text-foreground">{t`Base legal`}</span>
          <span className="text-[0.8125rem] text-muted-foreground leading-snug">
            {citation}
          </span>
        </span>
      </TooltipPopup>
    </Tooltip>
  )
}

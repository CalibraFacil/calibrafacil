import type { ReactElement } from 'react'

import { TooltipLabel } from '@calibra-facil/ui/shortcuts'
import {
  Tooltip,
  TooltipPopup,
  TooltipTrigger,
} from '@calibra-facil/ui/tooltip'

export function ShellTooltip({
  label,
  shortcutId,
  side = 'bottom',
  render,
}: {
  label: string
  shortcutId?: string
  side?: 'top' | 'bottom' | 'left' | 'right'
  render: ReactElement
}) {
  return (
    <Tooltip>
      <TooltipTrigger render={render} />
      <TooltipPopup side={side} sideOffset={side === 'right' ? 8 : 4}>
        <TooltipLabel label={label} shortcutId={shortcutId} />
      </TooltipPopup>
    </Tooltip>
  )
}

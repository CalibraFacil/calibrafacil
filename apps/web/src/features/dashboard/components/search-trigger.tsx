import { useState } from 'react'
import { Search01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { useCommandPalette } from '@/features/command-palette/command-context'
import { Button } from '@calibra-facil/ui/button'
import { Kbd, KbdGroup } from '@calibra-facil/ui/kbd'

/**
 * The header's way into the command palette (Ctrl/⌘+K anywhere): a quiet
 * search field on `md+`, an icon button on a phone.
 */
export function SearchTrigger() {
  const { setOpen } = useCommandPalette()
  const [isMac] = useState(
    () =>
      typeof navigator !== 'undefined' &&
      navigator.platform.toUpperCase().includes('MAC'),
  )

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-tour="search"
        aria-keyshortcuts={isMac ? 'Meta+K' : 'Control+K'}
        className="group hidden h-8 w-64 items-center gap-2 rounded-lg border border-input bg-background ps-2.5 pe-1.5 text-sm text-muted-foreground shadow-xs/5 outline-none transition-colors hover:bg-accent/40 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring md:flex lg:w-72 dark:bg-input/32"
      >
        <HugeiconsIcon
          icon={Search01Icon}
          aria-hidden
          className="size-4 opacity-70"
        />
        <span className="min-w-0 flex-1 truncate text-left">Buscar…</span>
        <KbdGroup aria-hidden>
          <Kbd>{isMac ? '⌘' : 'Ctrl'}</Kbd>
          <Kbd>K</Kbd>
        </KbdGroup>
      </button>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Buscar"
        // Same tour target as the field: the tour points at whichever of the
        // two is on screen (features/onboarding/tour.ts).
        data-tour="search"
        className="md:hidden"
        onClick={() => setOpen(true)}
      >
        <HugeiconsIcon icon={Search01Icon} />
      </Button>
    </>
  )
}

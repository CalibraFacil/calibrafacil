import { useLocation } from '@tanstack/react-router'

import { useMountEffect } from '@calibra-facil/ui/use-mount-effect'

import { revealAnchor } from '@/lib/reveal-anchor'

const MAX_FRAMES = 90

/**
 * Brings the section a settings-search result points at into view. A page
 * loads its data after the route renders, so the section may not exist yet:
 * look for it frame by frame (about 1.5 s) and stop at the first hit; focus
 * moves to the section's heading.
 */
function ScrollToAnchor({ anchor }: { anchor: string }) {
  useMountEffect(() => {
    let frame = 0
    let handle = 0
    const look = () => {
      if (revealAnchor(anchor)) return
      if (++frame < MAX_FRAMES) handle = requestAnimationFrame(look)
    }
    handle = requestAnimationFrame(look)
    return () => cancelAnimationFrame(handle)
  })
  return null
}

/**
 * Renders nothing; remounts (and so scrolls again) whenever the page or the
 * `#anchor` of the URL changes.
 */
export function SettingsHashScroll() {
  const { pathname, hash } = useLocation({
    select: (location) => ({
      pathname: location.pathname,
      hash: location.hash,
    }),
  })
  return hash ? (
    <ScrollToAnchor key={`${pathname}#${hash}`} anchor={hash} />
  ) : null
}

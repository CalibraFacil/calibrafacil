import { useLocation } from '@tanstack/react-router'

import { useMountEffect } from '@calibra-facil/ui/use-mount-effect'

import { revealAnchor } from '@/lib/reveal-anchor'

const MAX_FRAMES = 90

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

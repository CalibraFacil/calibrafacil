import {
  CircleCheckIcon,
  CircleXIcon,
  InfoIcon,
  LoaderCircleIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import { ToastProvider, type ToastIcons } from '@calibra-facil/ui/toast'
import type { ComponentProps } from 'react'

const ICONS: ToastIcons = {
  success: <CircleCheckIcon />,
  info: <InfoIcon />,
  warning: <TriangleAlertIcon />,
  error: <CircleXIcon />,
  loading: <LoaderCircleIcon />,
}

/**
 * The lab app's toast stack: the package `ToastProvider` wearing the app's
 * Lucide set. The package keeps inline SVG defaults because the portal
 * mounts its provider at the root and must keep the icon runtime out of its
 * initial bundle. Light/dark follows the theme tokens, so no theme prop.
 */
export function ThemedToaster(props: ComponentProps<typeof ToastProvider>) {
  return <ToastProvider icons={ICONS} {...props} />
}

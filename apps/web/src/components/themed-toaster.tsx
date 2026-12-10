import { HugeiconsIcon } from '@hugeicons/react'
import {
  Alert02Icon,
  CheckmarkCircle02Icon,
  InformationCircleIcon,
  Loading03Icon,
  MultiplicationSignCircleIcon,
} from '@hugeicons/core-free-icons'
import { ToastProvider, type ToastIcons } from '@calibra-facil/ui/toast'
import type { ComponentProps } from 'react'

const ICONS: ToastIcons = {
  success: <HugeiconsIcon icon={CheckmarkCircle02Icon} strokeWidth={2} />,
  info: <HugeiconsIcon icon={InformationCircleIcon} strokeWidth={2} />,
  warning: <HugeiconsIcon icon={Alert02Icon} strokeWidth={2} />,
  error: <HugeiconsIcon icon={MultiplicationSignCircleIcon} strokeWidth={2} />,
  loading: <HugeiconsIcon icon={Loading03Icon} strokeWidth={2} />,
}

/**
 * The lab app's toast stack: the package `ToastProvider` wearing the app's
 * Hugeicons set. The package keeps inline SVG defaults because the portal
 * mounts its provider at the root and must keep the icon runtime out of its
 * initial bundle. Light/dark follows the theme tokens, so no theme prop.
 */
export function ThemedToaster(props: ComponentProps<typeof ToastProvider>) {
  return <ToastProvider icons={ICONS} {...props} />
}

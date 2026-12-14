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

export function ThemedToaster(props: ComponentProps<typeof ToastProvider>) {
  return <ToastProvider icons={ICONS} {...props} />
}

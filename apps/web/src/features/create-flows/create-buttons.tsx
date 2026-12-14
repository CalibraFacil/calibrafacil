import { t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'
import { PlusIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@calibra-facil/ui/button'
import { buttonVariants } from '@calibra-facil/ui/button-variants'

import { useOptionalCreateDialogs } from './create-dialogs'

type ButtonProps = {
  className?: string
  variant?: 'default' | 'outline' | 'secondary' | 'ghost'
  children?: ReactNode
}

export function NewServiceOrderButton({ children, ...props }: ButtonProps) {
  const dialogs = useOptionalCreateDialogs()
  const label = children ?? (
    <>
      <PlusIcon />
      {t`Nova OS`}
    </>
  )
  if (!dialogs) {
    return (
      <Link
        className={buttonVariants({
          variant: props.variant,
          className: props.className,
        })}
        to="/dashboard/service-orders/new"
      >
        {label}
      </Link>
    )
  }
  return (
    <Button
      data-testid="new-service-order"
      onClick={() => dialogs.openCreate('service-order')}
      onFocus={() => dialogs.preload('service-order')}
      onPointerEnter={() => dialogs.preload('service-order')}
      {...props}
    >
      {label}
    </Button>
  )
}

export function NewRequestButton({ children, ...props }: ButtonProps) {
  const dialogs = useOptionalCreateDialogs()
  if (!dialogs) return null
  return (
    <Button
      data-testid="new-request"
      onClick={() => dialogs.openCreate('request')}
      onFocus={() => dialogs.preload('request')}
      onPointerEnter={() => dialogs.preload('request')}
      {...props}
    >
      {children ?? (
        <>
          <PlusIcon />
          {t`Registrar solicitação`}
        </>
      )}
    </Button>
  )
}

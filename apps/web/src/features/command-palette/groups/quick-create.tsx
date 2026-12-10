import { useNavigate } from '@tanstack/react-router'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  CalibrationIcon,
  EnvironmentalConditionsIcon,
  MeasuringInstrumentIcon,
  NonconformityIcon,
  ServiceOrderIcon,
} from '@calibra-facil/ui/metrology-icons'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'

import { useCommandPalette } from '../command-context'
import { CommandGroup, CommandItem } from '@calibra-facil/ui/command'

export function QuickCreateGroup() {
  const navigate = useNavigate()
  const { setOpen } = useCommandPalette()

  return (
    <CommandGroup heading="Criar">
      <CommandItem
        onSelect={() => {
          setOpen(false)
          navigate({ to: '/dashboard/jobs/new' })
        }}
      >
        <HugeiconsIcon icon={CalibrationIcon} />
        <span>Nova calibração</span>
      </CommandItem>
      <CommandItem
        onSelect={() => {
          setOpen(false)
          navigate({ to: '/dashboard/service-orders/new' })
        }}
      >
        <HugeiconsIcon icon={ServiceOrderIcon} />
        <span>Nova ordem de serviço</span>
      </CommandItem>

      <CommandItem
        onSelect={() => {
          setOpen(false)
          navigate({ to: '/dashboard/settings/environment' })
        }}
      >
        <HugeiconsIcon icon={EnvironmentalConditionsIcon} />
        <span>Configurar condições ambientais</span>
      </CommandItem>

      <CommandItem
        onSelect={() => {
          setOpen(false)
          navigate({ to: '/dashboard/assets/new' })
        }}
      >
        <HugeiconsIcon icon={MeasuringInstrumentIcon} />
        <span>Registrar entrada de ativo</span>
      </CommandItem>

      <CommandItem
        onSelect={() => {
          setOpen(false)
          navigate({ to: '/dashboard/nc/new' })
        }}
      >
        <HugeiconsIcon
          icon={NonconformityIcon}
          className={STATUS_TONE.critical.icon}
        />
        <span>Registrar não conformidade</span>
      </CommandItem>
    </CommandGroup>
  )
}

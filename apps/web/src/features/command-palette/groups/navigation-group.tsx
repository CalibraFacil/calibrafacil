'use client'

import { useNavigate } from '@tanstack/react-router'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  Home01Icon,
  Settings05Icon,
  Building02Icon,
  Logout01Icon,
  UserIcon,
  TaskAdd01Icon,
} from '@hugeicons/core-free-icons'
import {
  CalibrationIcon,
  CalibrationMethodIcon,
  MeasuringInstrumentIcon,
  ReferenceStandardIcon,
  ServiceOrderIcon,
} from '@calibra-facil/ui/metrology-icons'
import { toast } from '@calibra-facil/ui/toast-facade'

import { signOut } from '@calibra-facil/auth/client'
import { CommandGroup, CommandItem } from '@calibra-facil/ui/command'
import { useCommandPalette } from '../command-context'

export function NavigationGroup() {
  const { setOpen, setPages, setSearchValue } = useCommandPalette()
  const navigate = useNavigate()

  const handleLogout = async () => {
    try {
      const result = await signOut()
      if (result.error) throw new Error(result.error.message)
      toast.success('Sessão encerrada', {
        description: 'Você foi desconectado com sucesso.',
      })
      navigate({ to: '/sign-in' })
    } catch {
      toast.error('Erro ao sair', {
        description: 'Não foi possível encerrar a sessão.',
      })
    }
    setOpen(false)
  }

  const navItems = [
    {
      label: 'Painel',
      icon: Home01Icon,
      to: '/dashboard' as const,
    },
    {
      label: 'Clientes',
      icon: UserIcon,
      to: '/dashboard/clients' as const,
    },
    {
      label: 'Ativos',
      icon: MeasuringInstrumentIcon,
      to: '/dashboard/assets' as const,
    },
    {
      label: 'Padrões de referência',
      icon: ReferenceStandardIcon,
      to: '/dashboard/standards' as const,
    },
    {
      label: 'Métodos de calibração',
      icon: CalibrationMethodIcon,
      to: '/dashboard/methods' as const,
    },
    {
      label: 'Serviços',
      icon: TaskAdd01Icon,
      to: '/dashboard/services' as const,
    },
    {
      label: 'Calibrações',
      icon: CalibrationIcon,
      to: '/dashboard/jobs' as const,
    },
    {
      label: 'Ordens de serviço',
      icon: ServiceOrderIcon,
      to: '/dashboard/service-orders' as const,
    },
    {
      label: 'Configurações',
      icon: Settings05Icon,
      to: '/dashboard/settings' as const,
    },
  ]

  return (
    <CommandGroup heading="Ir para">
      {navItems.map((item) => (
        <CommandItem
          key={item.to}
          onSelect={() => {
            navigate({ to: item.to })
            setOpen(false)
          }}
        >
          <HugeiconsIcon icon={item.icon} />
          <span>{item.label}</span>
        </CommandItem>
      ))}

      <CommandItem
        onSelect={() => {
          setSearchValue('')
          setPages((previous) => [...previous, 'organizations'])
        }}
      >
        <HugeiconsIcon icon={Building02Icon} />
        <span>Trocar de laboratório</span>
      </CommandItem>

      <CommandItem onSelect={handleLogout}>
        <HugeiconsIcon icon={Logout01Icon} />
        <span>Sair</span>
      </CommandItem>
    </CommandGroup>
  )
}

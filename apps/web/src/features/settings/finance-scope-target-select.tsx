/**
 * Scope-aware, searchable target picker for finance automation exceptions.
 * Instead of typing a numeric record ID, the operator searches a named list —
 * customers, commercial agreements, or services. The emitted value matches what
 * the policy/rule APIs expect: the entity id (as a string) for customer /
 * agreement scopes, and the service name for service scope.
 */
import { useState } from 'react'
import { CheckIcon, ChevronsUpDownIcon } from 'lucide-react'
import { t } from '@lingui/core/macro'

import { cn } from '@calibra-facil/ui/utils'
import { Button } from '@calibra-facil/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@calibra-facil/ui/command'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@calibra-facil/ui/popover'
import {
  useFinanceContractCustomerOptionsData,
  useFinanceContractServiceOptionsData,
  useFinanceContractsData,
} from '@/features/finance/queries'

export type AutomationScope = 'customer' | 'agreement' | 'service'

type Option = { value: string; label: string }

export function ScopeTargetSelect({
  scope,
  value,
  onChange,
}: {
  scope: AutomationScope
  value: string
  onChange: (value: string) => void
}) {
  const [open, setOpen] = useState(false)
  const customers = useFinanceContractCustomerOptionsData()
  const services = useFinanceContractServiceOptionsData()
  const contracts = useFinanceContractsData({ search: '' })

  let options: Option[] = []
  let loading = false
  let placeholder = t`Selecionar`

  if (scope === 'customer') {
    loading = customers.isPending
    placeholder = t`Selecionar cliente`
    options = (customers.data?.data ?? []).map((customer) => ({
      value: String(customer.id),
      label: customer.name,
    }))
  } else if (scope === 'agreement') {
    loading = contracts.isPending
    placeholder = t`Selecionar contrato`
    options = (contracts.data?.data ?? []).map((contract) => ({
      value: String(contract.id),
      label: contract.title || t`Contrato #${{ id: contract.id }}`,
    }))
  } else {
    loading = services.isPending
    placeholder = t`Selecionar serviço`
    options = (services.data?.data ?? []).map((service) => ({
      value: service.name,
      label: service.name,
    }))
  }

  const selectedLabel = options.find((option) => option.value === value)?.label

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            className="w-full justify-between font-normal"
          />
        }
      >
        <span className="truncate">
          {selectedLabel ?? (loading ? t`Carregando…` : placeholder)}
        </span>
        <ChevronsUpDownIcon className="ml-2 size-4 shrink-0 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent className="w-72 p-0" align="start">
        <Command>
          <CommandInput placeholder={t`Buscar…`} />
          <CommandList>
            <CommandEmpty>
              {loading ? t`Carregando…` : t`Nenhum registro encontrado.`}
            </CommandEmpty>
            <CommandGroup>
              {options.map((option) => (
                <CommandItem
                  key={option.value}
                  value={option.label}
                  onSelect={() => {
                    onChange(option.value)
                    setOpen(false)
                  }}
                >
                  <CheckIcon
                    className={cn(
                      'mr-2 size-4',
                      value === option.value ? 'opacity-100' : 'opacity-0',
                    )}
                  />
                  {option.label}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}

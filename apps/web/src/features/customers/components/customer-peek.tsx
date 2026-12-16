import { t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Building2Icon } from 'lucide-react'

import { usePeekCan } from '@/components/list/peek-access'
import { RecordPeek, type PeekRelation } from '@/components/list/record-peek'
import type { ListPeek } from '@/components/list/use-list-peek'
import {
  type Client,
  PortalBadge,
} from '@/features/customers/components/columns'
import { customerPeekNextStep } from '@/features/customers/peek-model'
import {
  CountryNeededBadge,
  customerCountryName,
  customerNeedsCountry,
  primaryIdentifierOf,
} from '@/features/customers/components/customer-country'
import { customerDetailQueryOptions } from '@/features/customers/queries'
import { subdivisionShort } from '@calibra-facil/shared/country'

export function CustomerPeek({
  peek,
  id,
  row,
}: {
  peek: ListPeek['peekProps']
  id: string | null
  row?: Client
}) {
  const { data: detail, error } = useQuery({
    ...customerDetailQueryOptions(id ?? ''),
    enabled: id !== null,
  })
  const customer = detail ?? row
  const routeId = id ?? ''
  const next = customerPeekNextStep(usePeekCan())
  const address = customer?.address
    ? [
        customer.address.city,
        customer.address.subdivision
          ? subdivisionShort(customer.address.subdivision)
          : null,
      ]
        .filter(Boolean)
        .join('/')
    : null
  const identifier = customer ? primaryIdentifierOf(customer) : null

  const relations: PeekRelation[] = customer
    ? [
        {
          id: 'assets',
          label: t`Instrumentos`,
          value: t`Ver instrumentos`,
          render: (
            <Link to="/dashboard/clients/$id/assets" params={{ id: routeId }} />
          ),
        },
        {
          id: 'calibrations',
          label: t`Calibrações`,
          value: t`Ver calibrações`,
          render: (
            <Link
              to="/dashboard/clients/$id/calibrations"
              params={{ id: routeId }}
            />
          ),
        },
      ]
    : []

  return (
    <RecordPeek
      peek={peek}
      title={customer?.name ?? id ?? ''}
      icon={<Building2Icon />}
      status={
        customer ? (
          <span className="flex flex-wrap items-center gap-1.5">
            <PortalBadge linked={customer.hasPortalAccess === true} />
            {customerNeedsCountry(customer) ? <CountryNeededBadge /> : null}
          </span>
        ) : undefined
      }
      subtitle={customer?.tradeName ?? undefined}
      isLoading={!customer && !error}
      error={customer ? null : error}
      next={{
        blockedReason: next.blockedReason,
        action: next.actionLabel
          ? {
              label: next.actionLabel,
              render: <Link to="/dashboard/service-orders/new" />,
            }
          : undefined,
      }}
      fieldsLabel={t`Dados do cliente`}
      fields={
        customer
          ? [
              { id: 'email', label: t`E-mail`, value: customer.email },
              { id: 'group', label: t`Grupo`, value: customer.groupName },
              { id: 'city', label: t`Cidade`, value: address },
              {
                id: 'country',
                label: t`País`,
                value: customerCountryName(customer),
                short: true,
              },
              {
                id: 'tax-id',
                label: identifier?.label ?? 'CNPJ',
                value: identifier?.value ?? null,
                mono: true,
                short: true,
              },
              {
                id: 'phone',
                label: t`Telefone`,
                value: customer.phone,
                short: true,
              },
            ]
          : undefined
      }
      relations={relations}
    />
  )
}

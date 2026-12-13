import { t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'

import { clientRouteId } from '@calibra-facil/shared/route-identifiers'
import { usePeekCan } from '@/components/list/peek-access'
import { RecordPeek, type PeekRelation } from '@/components/list/record-peek'
import type { ListPeek } from '@/components/list/use-list-peek'
import { ASSET_FAMILY_ICONS, assetFamily } from '@/shared/asset-family-icon'
import {
  type Asset,
  AssetStatusBadge,
  assetDueLabel,
} from '@/features/assets/components/columns'
import { formatDate } from '@/features/assets/detail-model'
import { assetPeekNextStep } from '@/features/assets/peek-model'
import { assetDetailQueryOptions } from '@/features/assets/queries'

/**
 * The peek of an instrument: its record fields (tag, serial, type, maker,
 * customer, last and next calibration), the customer and the calibrations
 * register, and "Nova calibração" prefilled with this instrument.
 */
export function AssetPeek({
  peek,
  id,
  row,
}: {
  peek: ListPeek['peekProps']
  id: string | null
  row?: Asset
}) {
  const { data: detail, error } = useQuery({
    ...assetDetailQueryOptions(id ?? ''),
    enabled: id !== null,
  })
  // The list row already holds the plate's fields; the detail refreshes them
  // (and is the only source for a peek opened from a shared link).
  const asset = detail ?? row
  const due = asset ? assetDueLabel(asset) : null
  const next = assetPeekNextStep(usePeekCan())

  const relations: PeekRelation[] = asset
    ? [
        {
          id: 'customer',
          label: t`Cliente`,
          value: asset.customerName,
          render: (
            <Link
              to="/dashboard/clients/$id"
              params={{
                id: clientRouteId({
                  name: asset.customerName,
                  taxId: asset.customerTaxId,
                }),
              }}
            />
          ),
        },
        {
          id: 'customer-assets',
          label: t`Instrumentos do cliente`,
          value: t`Ver todos`,
          render: (
            <Link
              to="/dashboard/assets"
              search={{ customerId: asset.customerId }}
            />
          ),
        },
      ]
    : []
  const FamilyIcon =
    ASSET_FAMILY_ICONS[
      assetFamily(asset?.assetTypeSlug ?? asset?.assetTypeName)
    ]

  return (
    <RecordPeek
      peek={peek}
      title={asset?.name ?? id ?? ''}
      icon={<FamilyIcon />}
      status={asset ? <AssetStatusBadge status={asset.status} /> : undefined}
      subtitle={
        asset ? (
          <span className="font-mono text-[0.8125rem] tabular-nums">
            {asset.tag}
          </span>
        ) : undefined
      }
      isLoading={!asset && !error}
      error={asset ? null : error}
      next={
        asset
          ? {
              blockedReason: next.blockedReason,
              action: next.actionLabel
                ? {
                    label: next.actionLabel,
                    render: (
                      <Link
                        to="/dashboard/jobs/new"
                        search={{
                          customerId: asset.customerId,
                          assetId: asset.id,
                        }}
                      />
                    ),
                  }
                : undefined,
            }
          : undefined
      }
      fieldsLabel={t`Dados do instrumento`}
      fields={
        asset
          ? [
              { id: 'type', label: t`Tipo`, value: asset.assetTypeName },
              {
                id: 'model',
                label: t`Fabricante / modelo`,
                value: [asset.manufacturer, asset.model]
                  .filter(Boolean)
                  .join(' · '),
              },
              { id: 'customer', label: t`Cliente`, value: asset.customerName },
              {
                id: 'next',
                label: t`Próxima calibração`,
                value: asset.nextCalibrationDate
                  ? `${formatDate(asset.nextCalibrationDate)}${due ? ` · ${due.text}` : ''}`
                  : null,
                tone: due?.tone,
              },
              {
                id: 'tag',
                label: t`Tag`,
                value: asset.tag,
                mono: true,
                short: true,
              },
              {
                id: 'serial',
                label: t`Nº de série`,
                value: asset.serialNumber,
                mono: true,
                short: true,
              },
              {
                id: 'last',
                label: t`Última calibração`,
                value: asset.lastCalibrationDate
                  ? formatDate(asset.lastCalibrationDate)
                  : null,
                short: true,
              },
            ]
          : undefined
      }
      relations={relations}
    />
  )
}

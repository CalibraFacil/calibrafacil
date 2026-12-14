import { t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'
import { BadgeCheckIcon, PackageIcon } from 'lucide-react'

import type { CatalogOption } from '@calibra-facil/contracts'
import { assetRouteId } from '@calibra-facil/shared/route-identifiers'

import { PropertyRow } from '@/components/record/property-rows'

const LINK_CLASS = 'text-link hover:underline'

export function modelApprovalMissing(approval: string | null | undefined) {
  return (approval ?? '').trim() === ''
}

export function CatalogModelProperty({
  option,
}: {
  option: CatalogOption | null | undefined
}) {
  if (!option?.model) return null
  const brand = option.brand
  const model = option.model
  return (
    <PropertyRow
      icon={<PackageIcon />}
      label={t`Modelo do catálogo`}
      sub={
        option.verified
          ? t`Modelo do catálogo Inmetro`
          : t`Modelo do catálogo, ainda não conferido`
      }
    >
      {t`${brand} ${model}`}
    </PropertyRow>
  )
}

export function ModelApprovalProperty({
  approval,
  legal,
  assetTag,
  canEdit,
  catalogApproval,
}: {
  approval: string | null | undefined
  legal: boolean
  assetTag: string | null | undefined
  canEdit: boolean
  catalogApproval?: CatalogOption['approval'] | null
}) {
  const missing = modelApprovalMissing(approval)
  const value = (approval ?? '').trim()
  const editLink =
    canEdit && assetTag ? (
      <Link
        to="/dashboard/assets/$id/edit"
        params={{ id: assetRouteId({ tag: assetTag }) }}
        className={LINK_CLASS}
      >
        {missing ? t`Informar a portaria` : t`Corrigir`}
      </Link>
    ) : null
  const catalogName = catalogApproval?.name ?? null
  const differsFromCatalog =
    !missing && catalogName !== null && catalogName !== value
  return (
    <PropertyRow
      icon={<BadgeCheckIcon />}
      label={t`Aprovação do modelo`}
      valueTone={missing && legal ? 'warning' : undefined}
      sub={
        <>
          {differsFromCatalog ? (
            <span className="block">{t`O catálogo indica ${catalogName}`}</span>
          ) : null}
          {editLink}
        </>
      }
    >
      {missing ? (
        legal ? (
          t`Não consta: informe para a OS`
        ) : (
          t`Não consta`
        )
      ) : (
        <span className="tabular-nums">{value}</span>
      )}
    </PropertyRow>
  )
}

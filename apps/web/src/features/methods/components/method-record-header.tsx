import { t } from '@lingui/core/macro'
import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { formatInstant } from '@calibra-facil/shared/format'

import type { ActionPanelAction } from '@calibra-facil/ui/action-panel'

import { Property, PropertiesList } from '@/components/record/properties-list'
import { RecordHeader } from '@/components/record/record-header'
import { MethodStatusBadge } from '@/features/methods/components/method-status-badge'
import type { MethodDetail } from '@/features/methods/types'

export function MethodRecordHeader({
  method,
  primaryId,
  actions,
}: {
  method: MethodDetail
  primaryId?: string
  actions: ReadonlyArray<ActionPanelAction>
}) {
  const identity: Array<{ key: string; node: ReactNode }> = []
  if (method.assetTypeName) {
    identity.push({ key: 'type', node: method.assetTypeName })
  }
  identity.push({
    key: 'scope',
    node: method.accreditedScope
      ? t`Escopo acreditado (RBC)`
      : t`Fora do escopo acreditado`,
  })

  return (
    <RecordHeader
      label={t`Dados do método`}
      back={{
        label: t`Métodos de calibração`,
        render: <Link to="/dashboard/methods" />,
      }}
      title={method.name}
      code={revisionCode(method.version)}
      status={<MethodStatusBadge status={method.status} />}
      identity={identity}
      actions={actions}
      actionsLabel={t`Ações do método`}
      primaryId={primaryId}
    />
  )
}

function revisionCode(version: number): string {
  return t`rev. ${version}`
}

function when(value: string | null | undefined): string | null {
  return value ? formatInstant(value, 'date-time') : null
}

export function MethodProperties({ method }: { method: MethodDetail }) {
  const engineVersion =
    method.methodEngine?.version || method.publicationEvidence?.engineVersion
  return (
    <PropertiesList>
      <Property label={t`Criado por`} detail={when(method.createdAt)}>
        {method.createdByName}
      </Property>
      <Property label={t`Revisão técnica`} empty={t`Pendente`}>
        {method.technicalReviewedByName}
      </Property>
      <Property
        label={t`Aprovação`}
        detail={when(method.publishedAt)}
        empty={t`Pendente`}
      >
        {method.approvedByName}
      </Property>
      <Property label={t`Arquivado em`}>{when(method.archivedAt)}</Property>
      <Property label={t`Motor`}>
        {engineVersion ? (
          <span className="font-mono text-[0.8125rem] tabular-nums">
            GUM {engineVersion}
          </span>
        ) : null}
      </Property>
    </PropertiesList>
  )
}

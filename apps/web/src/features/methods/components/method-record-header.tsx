import { t } from '@lingui/core/macro'
import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { formatInstant } from '@calibra-facil/shared/format'

import type { ActionPanelAction } from '@calibra-facil/ui/action-panel'

import { Property, PropertiesList } from '@/components/record/properties-list'
import { RecordHeader } from '@/components/record/record-header'
import { MethodStatusBadge } from '@/features/methods/components/method-status-badge'
import type { MethodDetail } from '@/features/methods/types'

/**
 * The header of a calibration method (direction B): the name as the title,
 * the revision muted beside it, the one status badge, `⋯` with every legal
 * command (the approval step first), and one identity line: the instrument
 * type and the accreditation scope. Who signed each step is in
 * `MethodProperties`; the step itself in the rail's card.
 */
export function MethodRecordHeader({
  method,
  primaryId,
  actions,
}: {
  method: MethodDetail
  /** The action in `actions` the rail's primary stands for (Enter runs it). */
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

/**
 * The method's properties, each fact once: who created it, who signed the
 * technical review and the quality approval (and when), when it was
 * archived, and the calculation engine it was compiled with.
 */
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

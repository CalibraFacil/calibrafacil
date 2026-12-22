import { t } from '@lingui/core/macro'

import {
  REFERENCE_STANDARD_MACHINE,
  REFERENCE_STANDARD_STATUS,
} from '@calibra-facil/schemas/machines'
import type { TimelineEvent } from '@calibra-facil/ui/record-timeline'

import type { PeekCan } from '@/components/list/peek-access'
import {
  buildRecordTimelineEvents,
  type AuditEventVocabulary,
  type AuditLogRow,
} from '@/components/record/audit-events'
import { formatStandardDate } from '@/features/standards/dates'
import type {
  StandardRecallData,
  StandardStatus,
} from '@/features/standards/types'

export type StandardPrimaryCommand =
  | { kind: 'review-recall'; label: string; disabledReason?: string }
  | { kind: 'renew'; label: string; disabledReason?: string }
  | { kind: 'edit'; label: string; disabledReason?: string }

type PrimaryInput = {
  status: StandardStatus
  recallStatus: 'DRAFT' | 'SENT' | undefined
}

export function recallStepLabel(
  recallStatus: 'DRAFT' | 'SENT' | undefined,
): string {
  return recallStatus === 'DRAFT'
    ? t`Revisar recall`
    : t`Avaliar impacto e recall`
}

export function standardPrimaryCommand(
  standard: PrimaryInput,
  can: PeekCan,
): StandardPrimaryCommand {
  if (
    standard.status === 'OUT_OF_TOLERANCE' &&
    standard.recallStatus !== 'SENT'
  ) {
    return {
      kind: 'review-recall',
      label: recallStepLabel(standard.recallStatus),
      ...(can({ standard: ['update'] })
        ? {}
        : {
            disabledReason: t`Seu papel não permite avaliar o impacto de um padrão.`,
          }),
    }
  }
  if (
    standard.status === 'ACTIVE' ||
    REFERENCE_STANDARD_MACHINE.canTransition(standard.status, 'renew')
  ) {
    return renewCommand(can)
  }
  return {
    kind: 'edit',
    label: t`Editar`,
    ...(can({ standard: ['update'] })
      ? {}
      : { disabledReason: t`Seu papel não permite editar padrões.` }),
  }
}

function renewCommand(can: PeekCan): StandardPrimaryCommand {
  return {
    kind: 'renew',
    label: t`Renovar certificado`,
    ...(can({ standard: ['renew'] })
      ? {}
      : { disabledReason: t`Seu papel não permite renovar certificados.` }),
  }
}

export function recallStatusOf(
  data: StandardRecallData | undefined,
): 'DRAFT' | 'SENT' | undefined {
  const status = data?.data?.status
  return status === 'DRAFT' || status === 'SENT' ? status : undefined
}

const DATE_FIELDS = new Set(['calibrationDate', 'nextCalibrationDate'])

function standardAuditVocabulary(): AuditEventVocabulary {
  return {
    actions: {
      create: { title: t`Padrão cadastrado`, type: 'created' },
      update: { title: t`Dados editados`, type: 'edited' },
      status_change: { title: t`Status alterado`, type: 'status' },
      renew: { title: t`Certificado renovado`, type: 'status', tone: 'ok' },
      recall_send: {
        title: t`Recall enviado aos clientes`,
        type: 'alert',
        tone: 'warning',
      },
      certificate_document_upload: {
        title: t`Certificado em PDF anexado`,
        type: 'document',
      },
      delete: { title: t`Padrão removido`, type: 'status', tone: 'neutral' },
    },
    fields: {
      status: t`Status`,
      calibrationDate: t`Calibrado em`,
      nextCalibrationDate: t`Próxima calibração`,
      certificateNumber: t`Certificado`,
      calibratedBy: t`Calibrado por`,
      referenceValue: t`Valor de referência`,
      uncertainty: t`Incerteza (U)`,
      uncertaintyUnit: t`Unidade da incerteza`,
      coverageFactor: t`Fator de abrangência (k)`,
      certifiedValues: t`Valores certificados`,
      metrologyData: t`Dados metrológicos`,
      name: t`Nome`,
      type: t`Tipo`,
      serialNumber: t`Nº de série`,
      manufacturer: t`Fabricante`,
      model: t`Modelo`,
      drift: t`Limite de deriva`,
      distribution: t`Distribuição`,
      calibrationProviderMraRecognized: t`Reconhecimento MRA`,
      calibrationProviderAccreditationNumber: t`Acreditação do provedor`,
    },
    formatValue: (field, value) => {
      if (field === 'status' && typeof value === 'string') {
        const known = REFERENCE_STANDARD_STATUS.parse(value)
        return known ? REFERENCE_STANDARD_STATUS.label(known) : value
      }
      if (DATE_FIELDS.has(field) && typeof value === 'string') {
        return formatStandardDate(value)
      }
      if (field === 'distribution') {
        return value === 'normal' ? t`Normal` : t`Retangular`
      }
      return undefined
    },
    toneOf: (changes) =>
      changes.some(
        (change) =>
          change.field === 'status' && change.to === 'OUT_OF_TOLERANCE',
      )
        ? 'critical'
        : undefined,
  }
}

export function buildStandardTimelineEvents(
  logs: ReadonlyArray<AuditLogRow>,
): TimelineEvent[] {
  return buildRecordTimelineEvents(logs, standardAuditVocabulary())
}

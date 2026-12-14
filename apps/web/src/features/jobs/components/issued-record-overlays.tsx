import { FileDownIcon, PencilIcon, TriangleAlertIcon } from 'lucide-react'
import { t } from '@lingui/core/macro'
import type { ActionPanelAction } from '@calibra-facil/ui/action-panel'
import {
  CalibrationLabelIcon,
  OutOfToleranceIcon,
} from '@calibra-facil/ui/metrology-icons'
import { toast } from '@calibra-facil/ui/toast-facade'

import type { useApprovedRecordActions } from '../use-approved-record-actions'
import {
  AmendCertificateDialog,
  OutOfToleranceDialog,
  WithdrawCertificateDialog,
} from './approved-record-dialogs'
import {
  LabelReadyNotifier,
  PendingLabelPoller,
} from './approved-record-label-polling'

export type IssuedRecordActions = ReturnType<typeof useApprovedRecordActions>

export function IssuedRecordOverlays({
  actions,
  onRefresh,
}: {
  actions: IssuedRecordActions
  onRefresh: () => void
}) {
  return (
    <>
      {actions.labelReady ? (
        <LabelReadyNotifier
          onReady={() => {
            actions.finishLabelFlow()
            toast.success(t`Etiqueta gerada com sucesso!`)
          }}
        />
      ) : null}
      {actions.labelPending && !actions.labelReady ? (
        <PendingLabelPoller
          onRefresh={onRefresh}
          onGiveUp={actions.finishLabelFlow}
        />
      ) : null}
      <AmendCertificateDialog
        isAmendDialogOpen={actions.isAmendDialogOpen}
        setIsAmendDialogOpen={actions.setIsAmendDialogOpen}
        amendmentReason={actions.amendmentReason}
        setAmendmentReason={actions.setAmendmentReason}
        originalLanguage={actions.originalCertificateLanguage}
        amendmentLanguage={actions.amendmentLanguage}
        setAmendmentLanguage={actions.setAmendmentLanguage}
        isAmending={actions.isAmending}
        handleAmendCertificate={actions.handleAmendCertificate}
        availability={actions.amendAvailability}
      />
      <WithdrawCertificateDialog
        isWithdrawDialogOpen={actions.isWithdrawDialogOpen}
        setIsWithdrawDialogOpen={actions.setIsWithdrawDialogOpen}
        withdrawalReason={actions.withdrawalReason}
        setWithdrawalReason={actions.setWithdrawalReason}
        isWithdrawing={actions.isWithdrawing}
        handleWithdrawCertificate={actions.handleWithdrawCertificate}
        availability={actions.withdrawAvailability}
      />
      <OutOfToleranceDialog
        isOotDialogOpen={actions.isOotDialogOpen}
        setIsOotDialogOpen={actions.setIsOotDialogOpen}
        ootDescription={actions.ootDescription}
        setOotDescription={actions.setOotDescription}
        ootAffectedScope={actions.ootAffectedScope}
        setOotAffectedScope={actions.setOotAffectedScope}
        ootNotifyCustomer={actions.ootNotifyCustomer}
        setOotNotifyCustomer={actions.setOotNotifyCustomer}
        isFlaggingOot={actions.isFlaggingOot}
        handleFlagOutOfTolerance={actions.handleFlagOutOfTolerance}
      />
    </>
  )
}

export function issuedRecordPanelActions(
  job: { labelUrl?: string | null; certificateUrl?: string | null },
  actions: IssuedRecordActions,
  options: { download?: boolean; amend?: boolean; label?: boolean } = {},
): ActionPanelAction[] {
  const labelBusy =
    actions.isGeneratingLabel ||
    actions.isDownloadingLabel ||
    actions.labelPending
  const list: ActionPanelAction[] = []
  if (options.download) {
    list.push({
      id: 'download',
      label: t`Baixar certificado`,
      icon: <FileDownIcon />,
      section: t`Documentos`,
      onSelect: actions.handleDownloadCertificate,
      ...(job.certificateUrl
        ? {}
        : {
            disabledReason: t`O PDF do certificado ainda não está disponível.`,
          }),
    })
  }
  if (options.label !== false)
    list.push({
      id: 'label',
      label: actions.labelPending
        ? t`Gerando etiqueta…`
        : job.labelUrl
          ? t`Baixar etiqueta QR`
          : t`Gerar etiqueta QR`,
      icon: <CalibrationLabelIcon />,
      section: t`Documentos`,
      onSelect: job.labelUrl
        ? actions.handleDownloadLabel
        : actions.handleGenerateLabel,
      ...(labelBusy
        ? { disabledReason: t`A etiqueta está sendo gerada.` }
        : {}),
    })
  if (actions.canFlagOutOfTolerance) {
    list.push({
      id: 'oot',
      label: t`Registrar NC de fora de tolerância`,
      icon: <OutOfToleranceIcon />,
      section: t`Qualidade`,
      onSelect: () => actions.setIsOotDialogOpen(true),
      ...(actions.flagOutOfToleranceAvailability.available
        ? {}
        : { disabledReason: actions.flagOutOfToleranceAvailability.message }),
    })
  }
  if (options.amend && actions.canAmend) {
    list.push({
      id: 'amend',
      label: t`Retificar certificado`,
      icon: <PencilIcon />,
      section: t`Qualidade`,
      onSelect: () => actions.setIsAmendDialogOpen(true),
    })
  }
  if (actions.canWithdraw) {
    list.push({
      id: 'withdraw',
      label: t`Retirar certificado`,
      icon: <TriangleAlertIcon />,
      destructive: true,
      onSelect: () => actions.setIsWithdrawDialogOpen(true),
    })
  }
  return list
}

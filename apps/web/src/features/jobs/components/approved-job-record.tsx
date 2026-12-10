import { toast } from '@calibra-facil/ui/toast-facade'
import { useMemo } from 'react'
import {
  normalizeAccreditationNumber,
  resolveIssuedAccreditationSeal,
} from '@calibra-facil/shared'
import { useActiveOrganization } from '@calibra-facil/auth/client'
import {
  buildApprovedJobRecordModel,
  type ApprovedJobRecordData,
} from '@/features/jobs/detail-model'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { ApprovedRecordToolbar } from './approved-record-toolbar'
import { ApprovedRecordHero } from './approved-record-hero'
import {
  AmendCertificateDialog,
  OutOfToleranceDialog,
  WithdrawCertificateDialog,
} from './approved-record-dialogs'
import { ApprovedRecordAmendmentBanner } from './approved-record-amendment-banner'
import { ApprovedRecordMain } from './approved-record-main'
import { ApprovedRecordAside } from './approved-record-aside'
import {
  LabelReadyNotifier,
  PendingLabelPoller,
} from './approved-record-label-polling'
import { useApprovedRecordActions } from '../use-approved-record-actions'

/**
 * Approved Job Record View - ISO 17025 Quality Record
 *
 * Once a job is APPROVED, it transforms from a "Living Document" (mutable)
 * to a "Quality Record" (immutable). This view reflects that shift with
 * read-only styling and distribution-focused actions.
 */
interface ApprovedJobRecordProps {
  job: ApprovedJobRecordData
  /** Kept for callers; the header's back link replaces it. */
  onBack?: () => void
  onRefresh: () => void
}

export function ApprovedJobRecord({ job, onRefresh }: ApprovedJobRecordProps) {
  const { methodSnapshot, standardsSnapshot } = job
  const isSuperseded = job.status === 'SUPERSEDED'
  const standardsCount = standardsSnapshot?.length ?? 0
  const { data: activeOrg } = useActiveOrganization()
  // Accreditation additional fields are not part of the inferred client type.
  const orgAccreditation: {
    accreditationActive?: boolean | null
    accreditationNumber?: string | null
    accreditationValidFrom?: Date | string | null
    accreditationValidUntil?: Date | string | null
  } = activeOrg ?? {}
  const accreditationNumber = normalizeAccreditationNumber(
    orgAccreditation.accreditationNumber ?? '',
  )
  // Vigência evaluated at the job's approval (emission) date.
  const approvedAtDate = job.approvedAt ? new Date(job.approvedAt) : undefined
  // The seal is the decision frozen at approval (the server reads it from
  // the certificate input); only a record approved before it was frozen falls
  // back to the rule it was issued under, from the lab's current fields.
  const { accredited: certificateAccredited, withheldReason } =
    resolveIssuedAccreditationSeal({
      frozenSeal: job.accreditationSeal,
      legacy: {
        lab: {
          accreditationActive: orgAccreditation.accreditationActive,
          accreditationNumber,
          accreditationValidFrom: orgAccreditation.accreditationValidFrom,
          accreditationValidUntil: orgAccreditation.accreditationValidUntil,
        },
        methodAccreditedScope: methodSnapshot.accreditedScope ?? false,
        // An approval overridden past the CMC guard was
        // downgraded to non-accredited issuance.
        scopeOverrideJustification: job.scopeOverrideJustification,
        ...(approvedAtDate ? { atDate: approvedAtDate } : {}),
      },
    })
  const {
    isDownloading,
    isGeneratingLabel,
    isDownloadingLabel,
    labelPending,
    labelReady,
    finishLabelFlow,
    isAmendDialogOpen,
    setIsAmendDialogOpen,
    amendmentReason,
    setAmendmentReason,
    isAmending,
    canAmend,
    canWithdraw,
    isWithdrawn,
    withdrawAvailability,
    isWithdrawDialogOpen,
    setIsWithdrawDialogOpen,
    withdrawalReason,
    setWithdrawalReason,
    isWithdrawing,
    handleWithdrawCertificate,
    isOutOfToleranceAsFound,
    flagOutOfToleranceAvailability,
    amendAvailability,
    canFlagOutOfTolerance,
    isOotDialogOpen,
    setIsOotDialogOpen,
    ootDescription,
    setOotDescription,
    ootAffectedScope,
    setOotAffectedScope,
    ootNotifyCustomer,
    setOotNotifyCustomer,
    isFlaggingOot,
    certificatePreviewUrl,
    handleDownloadCertificate,
    handleGenerateLabel,
    handleDownloadLabel,
    handleAmendCertificate,
    handleFlagOutOfTolerance,
  } = useApprovedRecordActions({ job, onRefresh })
  const model = useMemo(() => buildApprovedJobRecordModel(job), [job])
  const { pointsTotal, pointsWithin, expandedUncertainty, coverageFactor } =
    model

  return (
    <PageContainer width="wide">
      {labelReady ? (
        <LabelReadyNotifier
          onReady={() => {
            finishLabelFlow()
            toast.success('Etiqueta gerada com sucesso!')
          }}
        />
      ) : null}
      {labelPending && !labelReady ? (
        <PendingLabelPoller onRefresh={onRefresh} onGiveUp={finishLabelFlow} />
      ) : null}
      <ApprovedRecordToolbar
        job={job}
        isSuperseded={isSuperseded}
        isWithdrawn={isWithdrawn}
        isOutOfToleranceAsFound={isOutOfToleranceAsFound}
        labelPending={labelPending}
        isGeneratingLabel={isGeneratingLabel}
        isDownloadingLabel={isDownloadingLabel}
        canAmend={canAmend}
        canWithdraw={canWithdraw}
        handleDownloadLabel={handleDownloadLabel}
        handleGenerateLabel={handleGenerateLabel}
        setIsAmendDialogOpen={setIsAmendDialogOpen}
        setIsWithdrawDialogOpen={setIsWithdrawDialogOpen}
        isDownloading={isDownloading}
        onDownloadCertificate={handleDownloadCertificate}
      />

      {/* Amendment Info Banner - ISO 17025 Clause 7.8.4.1 */}
      {(job.supersedesId ||
        job.supersededById ||
        job.amendmentInProgress ||
        isWithdrawn) && <ApprovedRecordAmendmentBanner job={job} />}

      {/* Quality-record seal hero */}
      <ApprovedRecordHero
        job={job}
        isSuperseded={isSuperseded}
        isWithdrawn={isWithdrawn}
        isOutOfToleranceAsFound={isOutOfToleranceAsFound}
        pointsTotal={pointsTotal}
        pointsWithin={pointsWithin}
        standardsCount={standardsCount}
        expandedUncertainty={expandedUncertainty}
        coverageFactor={coverageFactor}
      />

      {/* Amendment Dialog - ISO 17025 Clause 7.8.4.1 */}
      <AmendCertificateDialog
        isAmendDialogOpen={isAmendDialogOpen}
        setIsAmendDialogOpen={setIsAmendDialogOpen}
        amendmentReason={amendmentReason}
        setAmendmentReason={setAmendmentReason}
        isAmending={isAmending}
        handleAmendCertificate={handleAmendCertificate}
        availability={amendAvailability}
      />

      {/* Withdrawal Dialog - ISO 17025 Clause 7.10 */}
      <WithdrawCertificateDialog
        isWithdrawDialogOpen={isWithdrawDialogOpen}
        setIsWithdrawDialogOpen={setIsWithdrawDialogOpen}
        withdrawalReason={withdrawalReason}
        setWithdrawalReason={setWithdrawalReason}
        isWithdrawing={isWithdrawing}
        handleWithdrawCertificate={handleWithdrawCertificate}
        availability={withdrawAvailability}
      />

      {/* §7.10 Out-of-tolerance NC Dialog (#426) */}
      <OutOfToleranceDialog
        isOotDialogOpen={isOotDialogOpen}
        setIsOotDialogOpen={setIsOotDialogOpen}
        ootDescription={ootDescription}
        setOotDescription={setOotDescription}
        ootAffectedScope={ootAffectedScope}
        setOotAffectedScope={setOotAffectedScope}
        ootNotifyCustomer={ootNotifyCustomer}
        setOotNotifyCustomer={setOotNotifyCustomer}
        isFlaggingOot={isFlaggingOot}
        handleFlagOutOfTolerance={handleFlagOutOfTolerance}
      />

      <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <ApprovedRecordMain
          job={job}
          model={model}
          certificateAccredited={certificateAccredited}
          sealWithheldReason={withheldReason}
          accreditationNumber={accreditationNumber}
        />
        <ApprovedRecordAside
          job={job}
          certificatePreviewUrl={certificatePreviewUrl}
          isGeneratingLabel={isGeneratingLabel}
          isDownloadingLabel={isDownloadingLabel}
          labelPending={labelPending}
          amendAvailability={amendAvailability}
          canAmend={canAmend}
          canWithdraw={canWithdraw}
          withdrawAvailability={withdrawAvailability}
          flagOutOfToleranceAvailability={flagOutOfToleranceAvailability}
          canFlagOutOfTolerance={canFlagOutOfTolerance}
          handleDownloadCertificate={handleDownloadCertificate}
          handleDownloadLabel={handleDownloadLabel}
          handleGenerateLabel={handleGenerateLabel}
          setIsAmendDialogOpen={setIsAmendDialogOpen}
          setIsWithdrawDialogOpen={setIsWithdrawDialogOpen}
          setIsOotDialogOpen={setIsOotDialogOpen}
        />
      </div>
    </PageContainer>
  )
}

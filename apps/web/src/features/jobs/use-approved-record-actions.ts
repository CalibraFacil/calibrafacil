import { t } from '@lingui/core/macro'
import { calibraApi } from '@/utils/api'
import { toast } from '@calibra-facil/ui/toast-facade'
import {
  DEFAULT_CERTIFICATE_LANGUAGE,
  type CertificateLanguage,
} from '@calibra-facil/shared/certificate-language'
import { useCallback, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { jobEventQueryKeys } from './query-effects'
import { serverAllows } from '@/features/jobs/allowed-actions'
import {
  getJobCertificateDownloadUrl,
  getJobLabelDownloadUrl,
  useJobCertificateDownloadUrlData,
} from '@/features/jobs/queries'
import { useNavigate } from '@tanstack/react-router'
import { type ApprovedJobRecordData } from '@/features/jobs/detail-model'
import { useOperationAvailability } from '@/runtime/use-operation-availability'

export function useApprovedRecordActions({
  job,
  onRefresh,
}: {
  job: ApprovedJobRecordData
  onRefresh: () => void
}) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const refreshAfter = useCallback(
    async (event: 'amended' | 'withdrawn') => {
      await Promise.all(
        jobEventQueryKeys(event).map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      )
    },
    [queryClient],
  )
  const [isDownloading, setIsDownloading] = useState(false)
  const [labelFlow, setLabelFlow] = useState<
    | { kind: 'idle' }
    | { kind: 'requesting' }
    | { kind: 'waiting'; baselineLabelUrl: string | null }
  >({ kind: 'idle' })
  const isGeneratingLabel = labelFlow.kind === 'requesting'
  const labelPending = labelFlow.kind === 'waiting'
  const labelReady =
    labelFlow.kind === 'waiting' &&
    Boolean(job.labelUrl) &&
    job.labelUrl !== labelFlow.baselineLabelUrl
  const finishLabelFlow = useCallback(() => setLabelFlow({ kind: 'idle' }), [])
  const [isDownloadingLabel, setIsDownloadingLabel] = useState(false)
  const [isAmendDialogOpen, setIsAmendDialogOpen] = useState(false)
  const [amendmentReason, setAmendmentReason] = useState('')
  const originalCertificateLanguage: CertificateLanguage =
    job.certificateLanguage?.language ?? DEFAULT_CERTIFICATE_LANGUAGE
  const [amendmentLanguage, setAmendmentLanguage] =
    useState<CertificateLanguage | null>(null)
  const [isAmending, setIsAmending] = useState(false)
  const isOutOfToleranceAsFound = job.asFoundConformity === 'NON_CONFORMING'
  const flagOutOfToleranceAvailability = useOperationAvailability(
    'jobs',
    'flagOutOfTolerance',
  )
  const amendAvailability = useOperationAvailability('jobs', 'amend')
  const withdrawAvailability = useOperationAvailability(
    'jobs',
    'withdrawCertificate',
  )
  const isWithdrawn = job.certificateLifecycle?.status === 'WITHDRAWN'
  const hasAmendmentInProgress = Boolean(job.amendmentInProgress)
  const canAmend = serverAllows(
    job.allowedActions,
    'amend',
    job.status !== 'SUPERSEDED' && !isWithdrawn && !hasAmendmentInProgress,
  )
  const canWithdraw = serverAllows(job.allowedActions, 'withdraw', !isWithdrawn)
  const [isWithdrawDialogOpen, setIsWithdrawDialogOpen] = useState(false)
  const [withdrawalReason, setWithdrawalReason] = useState('')
  const [isWithdrawing, setIsWithdrawing] = useState(false)
  const canFlagOutOfTolerance = isOutOfToleranceAsFound
  const [isOotDialogOpen, setIsOotDialogOpen] = useState(false)
  const [ootDescription, setOotDescription] = useState('')
  const [ootAffectedScope, setOotAffectedScope] = useState('')
  const [ootNotifyCustomer, setOotNotifyCustomer] = useState(true)
  const [isFlaggingOot, setIsFlaggingOot] = useState(false)
  const fetchCertificateDownloadUrl = useCallback(async () => {
    return getJobCertificateDownloadUrl(job.id)
  }, [job.id])

  const { data: certificatePreviewDownloadUrl } =
    useJobCertificateDownloadUrlData({
      certificateUrl: job.certificateUrl,
      enabled: Boolean(job.certificateUrl),
      jobId: job.id,
    })
  const certificatePreviewUrl =
    certificatePreviewDownloadUrl ?? job.certificateUrl

  const handleDownloadCertificate = async () => {
    setIsDownloading(true)
    try {
      const url = await fetchCertificateDownloadUrl()
      window.open(url, '_blank')
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t`Erro ao baixar certificado`,
      )
    } finally {
      setIsDownloading(false)
    }
  }

  const handleGenerateLabel = async () => {
    setLabelFlow({ kind: 'requesting' })
    try {
      await calibraApi.jobs.generateLabel({ params: { id: job.id } })
      setLabelFlow({ kind: 'waiting', baselineLabelUrl: job.labelUrl ?? null })
      toast.info(t`Gerando etiqueta... Aguarde.`)
    } catch (error) {
      setLabelFlow({ kind: 'idle' })
      toast.error(
        error instanceof Error ? error.message : t`Erro ao gerar etiqueta`,
      )
    }
  }

  const handleDownloadLabel = async () => {
    setIsDownloadingLabel(true)
    try {
      const url = await getJobLabelDownloadUrl(job.id)
      window.open(url, '_blank')
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t`Erro ao baixar etiqueta`,
      )
    } finally {
      setIsDownloadingLabel(false)
    }
  }

  const handleAmendCertificate = async () => {
    if (amendmentReason.length < 10) {
      toast.error(t`O motivo da retificação deve ter pelo menos 10 caracteres`)
      return
    }

    setIsAmending(true)
    try {
      const result = await calibraApi.jobs.amend({
        params: { id: job.id },
        body: {
          reason: amendmentReason,
          ...(amendmentLanguage &&
          amendmentLanguage !== originalCertificateLanguage
            ? { certificateLanguage: amendmentLanguage }
            : {}),
        },
      })

      await refreshAfter('amended')
      const amendedCode = result.amendedJob.jobId
      toast.success(t`Retificação criada: ${amendedCode}`)
      setIsAmendDialogOpen(false)
      setAmendmentReason('')
      setAmendmentLanguage(null)

      navigate({
        to: '/dashboard/jobs/$id',
        params: { id: result.amendedJob.publicId },
      })
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t`Erro ao criar retificação`,
      )
    } finally {
      setIsAmending(false)
    }
  }

  const handleWithdrawCertificate = async () => {
    const reason = withdrawalReason.trim()
    if (reason.length < 10) {
      toast.error(t`O motivo da retirada deve ter pelo menos 10 caracteres`)
      return
    }

    setIsWithdrawing(true)
    try {
      await calibraApi.jobs.withdrawCertificate({
        params: { id: job.id },
        body: { reason },
      })
      await refreshAfter('withdrawn')
      toast.success(t`Certificado retirado`)
      setIsWithdrawDialogOpen(false)
      setWithdrawalReason('')
      onRefresh()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t`Erro ao retirar certificado`,
      )
    } finally {
      setIsWithdrawing(false)
    }
  }

  const handleFlagOutOfTolerance = async () => {
    setIsFlaggingOot(true)
    try {
      await calibraApi.jobs.flagOutOfTolerance({
        params: { id: job.id },
        body: {
          description: ootDescription.trim() || undefined,
          affectedScope: ootAffectedScope.trim() || undefined,
          notifyCustomer: ootNotifyCustomer,
        },
      })
      toast.success(t`Não conformidade registrada`)
      toast.info(t`Acompanhe na área de Qualidade (NC)`)
      setIsOotDialogOpen(false)
      setOotDescription('')
      setOotAffectedScope('')
      setOotNotifyCustomer(true)
      onRefresh()
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t`Erro ao registrar não conformidade`,
      )
    } finally {
      setIsFlaggingOot(false)
    }
  }

  return {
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
    originalCertificateLanguage,
    amendmentLanguage,
    setAmendmentLanguage,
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
  }
}

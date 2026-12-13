import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { useState } from 'react'
import { t } from '@lingui/core/macro'
import {
  CERTIFICATE_RELEASE_STATUS,
  type CertificateReleasePolicyMode,
  type CertificateReleaseStatus,
} from '@calibra-facil/shared'
import { calibraApi } from '@/utils/api'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { Button } from '@calibra-facil/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@calibra-facil/ui/dialog'
import { Label } from '@calibra-facil/ui/label'
import { Textarea } from '@calibra-facil/ui/textarea'
import { Spinner } from '@calibra-facil/ui/spinner'
import { toast } from '@calibra-facil/ui/toast-facade'
import { financeKeys } from '@/features/finance/keys'

interface CertificateReleaseDto {
  status: CertificateReleaseStatus
  appliedPolicy: { id: number; mode: CertificateReleasePolicyMode } | null
  lastEvaluatedAt: string
  releasedByUserName: string | null
  releaseReason: string | null
}

function certificateReleaseQueryOptions(calibrationJobId: number) {
  return queryOptions<{ data: CertificateReleaseDto } | null>({
    queryKey: financeKeys.certificateRelease(calibrationJobId),
    queryFn: async () => {
      try {
        return await calibraApi.finance.getCertificateRelease({
          params: { calibrationJobId },
        })
      } catch (error) {
        // 404 = release row not yet evaluated. Treat as "no badge".
        if (
          error instanceof Error &&
          /Liberação ainda não calculada|Certificado não encontrado/.test(
            error.message,
          )
        ) {
          return null
        }
        throw error
      }
    },
    staleTime: 30_000,
  })
}

function useCertificateRelease(calibrationJobId: number, enabled = true) {
  return useQuery({
    ...certificateReleaseQueryOptions(calibrationJobId),
    enabled,
  })
}

export function isHeldStatus(status: CertificateReleaseStatus) {
  return status === 'HELD_FOR_BILLING' || status === 'HELD_FOR_PAYMENT'
}

interface CertificateReleaseBadgeProps {
  status: CertificateReleaseStatus
}

export function CertificateReleaseBadge({
  status,
}: CertificateReleaseBadgeProps) {
  return (
    <StatusBadge
      tone={CERTIFICATE_RELEASE_STATUS.tone(status)}
      className="shrink-0"
      data-testid="certificate-release-badge"
      data-status={status}
    >
      {CERTIFICATE_RELEASE_STATUS.label(status)}
    </StatusBadge>
  )
}

interface ManualReleaseDialogProps {
  calibrationJobId: number
  open: boolean
  onOpenChange: (open: boolean) => void
}

function ManualReleaseDialog({
  calibrationJobId,
  open,
  onOpenChange,
}: ManualReleaseDialogProps) {
  const queryClient = useQueryClient()
  const [reason, setReason] = useState('')
  const trimmed = reason.trim()
  const disabled = trimmed.length === 0

  const mutation = useMutation({
    mutationFn: () =>
      calibraApi.finance.releaseCertificateByException({
        params: { calibrationJobId },
        body: { reason: trimmed },
      }),
    onSuccess: () => {
      toast.success(t`Certificado liberado com exceção`)
      queryClient.invalidateQueries({
        queryKey: financeKeys.certificateRelease(calibrationJobId),
      })
      setReason('')
      onOpenChange(false)
    },
    onError: (error) => {
      const message =
        error instanceof Error
          ? error.message
          : t`Erro ao liberar certificado com exceção`
      toast.error(message)
    },
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t`Liberar certificado com exceção`}</DialogTitle>
          <DialogDescription>
            {t`A liberação fica registrada na auditoria com seu usuário e o motivo informado. Use somente quando justificado.`}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label htmlFor="certificate-release-reason">
              {t`Motivo`} <span className="text-destructive">*</span>
            </Label>
            <Textarea
              id="certificate-release-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={4}
              placeholder={t`Ex.: cliente prioritário com pagamento confirmado externamente`}
              data-testid="certificate-release-reason-input"
            />
          </div>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => {
              setReason('')
              onOpenChange(false)
            }}
            disabled={mutation.isPending}
          >
            {t`Cancelar`}
          </Button>
          <Button
            variant="default"
            onClick={() => mutation.mutate()}
            disabled={disabled || mutation.isPending}
            data-testid="certificate-release-submit"
          >
            {mutation.isPending ? (
              <>
                <Spinner className="mr-2 h-4 w-4" />
                {t`Liberando...`}
              </>
            ) : (
              t`Liberar com exceção`
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface CertificateReleaseControlProps {
  calibrationJobId: number
  jobStatus: string
}

/**
 * Compact controller that renders the release badge for approved/superseded
 * jobs and, when held, exposes the manual-release action. Renders nothing
 * for jobs that haven't reached approval.
 */
export function CertificateReleaseControl({
  calibrationJobId,
  jobStatus,
}: CertificateReleaseControlProps) {
  const enabled = jobStatus === 'APPROVED' || jobStatus === 'SUPERSEDED'
  const { data } = useCertificateRelease(calibrationJobId, enabled)
  const [dialogOpen, setDialogOpen] = useState(false)

  if (!enabled || !data?.data) return null
  const status = data.data.status

  return (
    <div className="flex items-center gap-2">
      <CertificateReleaseBadge status={status} />
      {isHeldStatus(status) && (
        <>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setDialogOpen(true)}
            data-testid="certificate-release-open-dialog"
          >
            {t`Liberar com exceção`}
          </Button>
          <ManualReleaseDialog
            calibrationJobId={calibrationJobId}
            open={dialogOpen}
            onOpenChange={setDialogOpen}
          />
        </>
      )}
    </div>
  )
}

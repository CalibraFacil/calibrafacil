import { TriangleAlertIcon } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { Button } from '@calibra-facil/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@calibra-facil/ui/dialog'
import { Checkbox } from '@calibra-facil/ui/checkbox'
import { Label } from '@calibra-facil/ui/label'
import { Textarea } from '@calibra-facil/ui/textarea'
import { Spinner } from '@calibra-facil/ui/spinner'
import type { OperationAvailability } from '@calibra-facil/client-runtime'
import { OperationUnavailableNotice } from '@/components/availability/action-availability-gate'
import type { Dispatch, SetStateAction } from 'react'
import type { CertificateLanguage } from '@calibra-facil/shared/certificate-language'
import {
  CertificateLanguageSelect,
  certificateLanguageName,
} from '@/features/certificates/certificate-language'

export function AmendCertificateDialog({
  isAmendDialogOpen,
  setIsAmendDialogOpen,
  amendmentReason,
  setAmendmentReason,
  originalLanguage,
  amendmentLanguage,
  setAmendmentLanguage,
  isAmending,
  handleAmendCertificate,
  availability,
}: {
  isAmendDialogOpen: boolean
  setIsAmendDialogOpen: Dispatch<SetStateAction<boolean>>
  amendmentReason: string
  setAmendmentReason: Dispatch<SetStateAction<string>>
  originalLanguage: CertificateLanguage
  amendmentLanguage: CertificateLanguage | null
  setAmendmentLanguage: Dispatch<SetStateAction<CertificateLanguage | null>>
  isAmending: boolean
  handleAmendCertificate: () => void
  availability: OperationAvailability
}) {
  const reasonLength = amendmentReason.length
  const originalLanguageName = certificateLanguageName(originalLanguage)
  return (
    <Dialog open={isAmendDialogOpen} onOpenChange={setIsAmendDialogOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <TriangleAlertIcon className="size-5 text-warning" />
            <Trans>Retificar certificado</Trans>
          </DialogTitle>
          <DialogDescription>
            <Trans>
              Esta ação criará um rascunho de retificação com todo o registro
              técnico do certificado atual. O certificado atual{' '}
              <strong>permanece válido</strong> e só passa a substituído quando
              a retificação for emitida; se o rascunho for cancelado, nada muda.
              A ação é registrada no histórico de auditoria.
            </Trans>
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <OperationUnavailableNotice availability={availability} />
          <div className="rounded-lg border border-warning/32 bg-warning/4 p-3">
            <p className="text-sm">
              <Trans>
                Quando um certificado emitido precisar ser alterado, cada
                alteração deve ser identificada e conter referência ao original.
              </Trans>
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="amendment-reason">
              <Trans>
                Motivo da Retificação{' '}
                <span className="text-destructive">*</span>
              </Trans>
            </Label>
            <Textarea
              id="amendment-reason"
              placeholder={t`Descreva o motivo da retificação (mínimo 10 caracteres)…`}
              value={amendmentReason}
              onChange={(e) => setAmendmentReason(e.target.value)}
              rows={4}
            />
            <p className="text-xs text-muted-foreground">
              {t`${reasonLength}/10 caracteres mínimos`}
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="amendment-language">
              <Trans>Idioma da retificação</Trans>
            </Label>
            <CertificateLanguageSelect
              id="amendment-language"
              aria-describedby="amendment-language-help"
              value={amendmentLanguage ?? originalLanguage}
              onChange={(language) => setAmendmentLanguage(language)}
            />
            <p
              id="amendment-language-help"
              className="text-xs text-muted-foreground"
            >
              {t`O certificado original foi emitido em ${originalLanguageName}. A retificação mantém esse idioma, a menos que você escolha outro.`}
            </p>
          </div>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => {
              setIsAmendDialogOpen(false)
              setAmendmentReason('')
              setAmendmentLanguage(null)
            }}
            disabled={isAmending}
          >
            <Trans>Cancelar</Trans>
          </Button>
          <Button
            variant="default"
            onClick={handleAmendCertificate}
            disabled={
              isAmending ||
              amendmentReason.length < 10 ||
              !availability.available
            }
          >
            {isAmending ? (
              <>
                <Spinner className="mr-2 h-4 w-4" />
                <Trans>Criando...</Trans>
              </>
            ) : (
              t`Criar Retificação`
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function WithdrawCertificateDialog({
  isWithdrawDialogOpen,
  setIsWithdrawDialogOpen,
  withdrawalReason,
  setWithdrawalReason,
  isWithdrawing,
  handleWithdrawCertificate,
  availability,
}: {
  isWithdrawDialogOpen: boolean
  setIsWithdrawDialogOpen: Dispatch<SetStateAction<boolean>>
  withdrawalReason: string
  setWithdrawalReason: Dispatch<SetStateAction<string>>
  isWithdrawing: boolean
  handleWithdrawCertificate: () => void
  availability: OperationAvailability
}) {
  const reasonLength = withdrawalReason.trim().length
  return (
    <Dialog open={isWithdrawDialogOpen} onOpenChange={setIsWithdrawDialogOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <TriangleAlertIcon className="h-5 w-5 text-destructive" />
            <Trans>Retirar certificado</Trans>
          </DialogTitle>
          <DialogDescription>
            <Trans>
              O certificado deixa de valer: a página pública de verificação e o
              portal do cliente passam a mostrá-lo como{' '}
              <strong>retirado</strong>. O registro e o PDF são mantidos. A ação
              é registrada no histórico de auditoria e só pode ser feita uma
              vez.
            </Trans>
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2 py-4">
          <OperationUnavailableNotice
            availability={availability}
            className="mb-4"
          />
          <Label htmlFor="withdrawal-reason">
            <Trans>
              Motivo da retirada <span className="text-destructive">*</span>
            </Trans>
          </Label>
          <Textarea
            id="withdrawal-reason"
            placeholder={t`Descreva o motivo da retirada (mínimo 10 caracteres)…`}
            value={withdrawalReason}
            onChange={(e) => setWithdrawalReason(e.target.value)}
            rows={4}
          />
          <p className="text-xs text-muted-foreground">
            {t`${reasonLength}/10 caracteres mínimos`}
          </p>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => {
              setIsWithdrawDialogOpen(false)
              setWithdrawalReason('')
            }}
            disabled={isWithdrawing}
          >
            <Trans>Cancelar</Trans>
          </Button>
          <Button
            variant="destructive"
            onClick={handleWithdrawCertificate}
            disabled={
              isWithdrawing ||
              withdrawalReason.trim().length < 10 ||
              !availability.available
            }
          >
            {isWithdrawing ? (
              <>
                <Spinner className="mr-2 h-4 w-4" />
                <Trans>Retirando...</Trans>
              </>
            ) : (
              t`Retirar certificado`
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function OutOfToleranceDialog({
  isOotDialogOpen,
  setIsOotDialogOpen,
  ootDescription,
  setOotDescription,
  ootAffectedScope,
  setOotAffectedScope,
  ootNotifyCustomer,
  setOotNotifyCustomer,
  isFlaggingOot,
  handleFlagOutOfTolerance,
}: {
  isOotDialogOpen: boolean
  setIsOotDialogOpen: Dispatch<SetStateAction<boolean>>
  ootDescription: string
  setOotDescription: Dispatch<SetStateAction<string>>
  ootAffectedScope: string
  setOotAffectedScope: Dispatch<SetStateAction<string>>
  ootNotifyCustomer: boolean
  setOotNotifyCustomer: Dispatch<SetStateAction<boolean>>
  isFlaggingOot: boolean
  handleFlagOutOfTolerance: () => void
}) {
  return (
    <Dialog open={isOotDialogOpen} onOpenChange={setIsOotDialogOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <TriangleAlertIcon className="h-5 w-5 text-destructive" />
            <Trans>Registrar não conformidade</Trans>
          </DialogTitle>
          <DialogDescription>
            <Trans>
              Abre uma não conformidade do tipo &quot;fora de tolerância&quot;
              para este resultado como encontrado e, se marcado, notifica o
              cliente.
            </Trans>
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label htmlFor="oot-description">
              <Trans>Descrição (opcional)</Trans>
            </Label>
            <Textarea
              id="oot-description"
              placeholder={t`Deixe em branco para gerar uma descrição padrão com os dados da calibração…`}
              value={ootDescription}
              onChange={(e) => setOotDescription(e.target.value)}
              rows={3}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="oot-affected-scope">
              <Trans>Escopo potencialmente afetado (opcional)</Trans>
            </Label>
            <Textarea
              id="oot-affected-scope"
              placeholder={t`Ex.: medições realizadas com o instrumento desde a última calibração…`}
              value={ootAffectedScope}
              onChange={(e) => setOotAffectedScope(e.target.value)}
              rows={3}
            />
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id="oot-notify-customer"
              checked={ootNotifyCustomer}
              onCheckedChange={(checked) =>
                setOotNotifyCustomer(checked === true)
              }
            />
            <Label
              htmlFor="oot-notify-customer"
              className="text-sm font-normal"
            >
              <Trans>Notificar cliente (e-mail + PDF)</Trans>
            </Label>
          </div>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => setIsOotDialogOpen(false)}
            disabled={isFlaggingOot}
          >
            <Trans>Cancelar</Trans>
          </Button>
          <Button
            variant="destructive"
            onClick={handleFlagOutOfTolerance}
            disabled={isFlaggingOot}
          >
            {isFlaggingOot ? (
              <>
                <Spinner className="mr-2 h-4 w-4" />
                <Trans>Registrando...</Trans>
              </>
            ) : (
              t`Registrar NC`
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

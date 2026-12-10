import { useRef, useState } from 'react'
import type { ActivationStepId } from '@calibra-facil/client-runtime'
import { OnboardingStepHint } from '@/features/onboarding/step-hint'
import { toast } from '@calibra-facil/ui/toast-facade'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Add01Icon,
  Delete02Icon,
  ViewIcon,
  StarIcon,
  Calendar03Icon,
  Building06Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { DigitalSignatureIcon } from '@calibra-facil/ui/metrology-icons'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'
import type { SigningCertificate } from '@calibra-facil/client-runtime'

import { useDashboardUnits } from '@/hooks/use-dashboard-units'
import { calibraApi } from '@/utils/api'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import { Button } from '@calibra-facil/ui/button'
import { Badge } from '@calibra-facil/ui/badge'
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from '@calibra-facil/ui/alert'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { Input } from '@calibra-facil/ui/input'
import { Checkbox } from '@calibra-facil/ui/checkbox'
import { DetailsItem, DetailsList } from '@calibra-facil/ui/details-list'
import { SignalTile, StatStrip } from '@calibra-facil/ui/stat-strip'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@calibra-facil/ui/field'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogClose,
} from '@calibra-facil/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@calibra-facil/ui/alert-dialog'
import { Switch } from '@calibra-facil/ui/switch'
import { Textarea } from '@calibra-facil/ui/textarea'
import { useSigningCertificatesData } from '@/features/settings/queries'
import { formatInstant } from '@calibra-facil/shared/format'
import { focusSettingsHeadingAfterRender, settingsFocusTarget } from './focus'
import { buildUnsignedIssuancePayload } from '@/features/settings/unsigned-issuance-form'
import { settingsKeys } from '@/features/settings/keys'
import {
  describeSigning,
  noDefaultHint,
  noDefaultValidityHint,
  optionalSignatureConsequence,
  revokeDefaultConsequence,
} from '@/features/settings/signing-policy-summary'

import {
  RowList,
  SettingsEmpty,
  SettingsLoadError,
  SettingsPage,
  SettingsRow,
  SettingsSection,
} from './settings-page'

type Certificate = SigningCertificate

const PAGE_TITLE = 'Certificados ICP-Brasil'
const PAGE_DESCRIPTION =
  'Cada unidade mantém a sua carteira de certificados A1 (.p12/.pfx) e escolhe o padrão que assina os certificados de calibração.'

const STATUS: Record<
  Certificate['status'],
  { label: string; tone: SignalTone }
> = {
  valid: { label: 'Válido', tone: 'ok' },
  expired: { label: 'Expirado', tone: 'critical' },
  not_yet_valid: { label: 'Ainda não válido', tone: 'warning' },
  revoked: { label: 'Revogado', tone: 'neutral' },
}

/** Whole days from now until `date` (a live read: the countdown stays true). */
function daysUntil(date: Date) {
  // oxlint-disable-next-line react/purity
  return Math.ceil((date.getTime() - Date.now()) / (1000 * 60 * 60 * 24))
}

function pluralDays(days: number) {
  return `${days} ${Math.abs(days) === 1 ? 'dia' : 'dias'}`
}

export function CertificatesSettingsPage({
  onboardingStep,
}: {
  /** Set when the laboratory arrived here from the activation checklist. */
  onboardingStep?: ActivationStepId
} = {}) {
  const queryClient = useQueryClient()
  const [isUploadOpen, setIsUploadOpen] = useState(false)
  const [selectedCert, setSelectedCert] = useState<Certificate | null>(null)
  // The revoke dialog is open exactly when a certificate is chosen for it: one
  // state, so "open with nothing to revoke" cannot happen.
  const [certToRevoke, setCertToRevoke] = useState<Certificate | null>(null)
  // The justification being typed to issue unsigned on purpose (null = form closed)
  const [unsignedReasonDraft, setUnsignedReasonDraft] = useState<string | null>(
    null,
  )
  const [confirmOptionalOpen, setConfirmOptionalOpen] = useState(false)
  // The upload runs inside the dialog's form; the page needs to know to keep
  // the dialog open meanwhile.
  const [uploadPending, setUploadPending] = useState(false)

  const { isCheckingAccess, isConsolidated, selectedUnit } = useDashboardUnits()

  const { data, isLoading, error, refetch } = useSigningCertificatesData({
    unitId: typeof selectedUnit?.id === 'number' ? selectedUnit.id : null,
    enabled: Boolean(selectedUnit),
  })

  const certificates = data?.certificates ?? []

  const setDefaultMutation = useMutation({
    mutationFn: (id: number) =>
      calibraApi.signingCertificates.setDefault({ params: { id: id } }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: settingsKeys.signingCertificates(selectedUnit?.id),
      })
      toast.success('Certificado definido como padrão')
      // The star that was pressed is not shown on the default row.
      focusSettingsHeadingAfterRender()
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const policyMutation = useMutation({
    mutationFn: (requireSignature: boolean) =>
      calibraApi.signingCertificates.setPolicy({
        body: { requireSignature: requireSignature },
      }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({
        queryKey: settingsKeys.signingCertificates(selectedUnit?.id),
      })
      setConfirmOptionalOpen(false)
      toast.success(
        result.requireSignature
          ? 'Assinatura digital agora é obrigatória nesta unidade'
          : 'Assinatura digital agora é opcional nesta unidade',
      )
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const unsignedIssuanceMutation = useMutation({
    mutationFn: (
      input: { enabled: true; reason: string } | { enabled: false },
    ) => calibraApi.signingCertificates.setUnsignedIssuance({ body: input }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({
        queryKey: settingsKeys.signingCertificates(selectedUnit?.id),
      })
      setUnsignedReasonDraft(null)
      toast.success(
        result.unsignedIssuance.enabled
          ? 'Esta unidade agora emite sem assinatura digital'
          : 'A assinatura digital voltou a ser exigida nesta unidade',
      )
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const unsignedIssuance = data?.unsignedIssuance
  const unsignedPayload =
    unsignedReasonDraft === null
      ? null
      : buildUnsignedIssuancePayload(unsignedReasonDraft)

  const revokeMutation = useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) =>
      calibraApi.signingCertificates.revoke({
        params: { id: id },
        body: { reason: reason },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: settingsKeys.signingCertificates(selectedUnit?.id),
      })
      setCertToRevoke(null)
      toast.success('Certificado revogado')
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  if (isCheckingAccess || (selectedUnit && isLoading)) {
    return <CertificatesSkeleton />
  }

  if (error) {
    return (
      <SettingsPage title={PAGE_TITLE} description={PAGE_DESCRIPTION}>
        <SettingsLoadError
          error={error}
          what="os certificados desta unidade"
          onRetry={() => void refetch()}
        />
      </SettingsPage>
    )
  }

  if (isConsolidated || !selectedUnit) {
    return (
      <SettingsPage title={PAGE_TITLE} description={PAGE_DESCRIPTION}>
        <OnboardingStepHint
          step={onboardingStep}
          expected="signingCertificate"
        />
        <SettingsEmpty
          icon={DigitalSignatureIcon}
          title={
            isConsolidated
              ? 'Escolha uma unidade'
              : 'Nenhuma unidade ativa encontrada'
          }
          description={
            isConsolidated
              ? 'A visão consolidada está ativa. Selecione uma unidade no seletor da barra lateral para revisar, enviar ou trocar o certificado padrão.'
              : 'Esta organização ainda não tem uma unidade ativa para configurar.'
          }
        />
      </SettingsPage>
    )
  }

  const defaultCert = certificates.find(
    (cert) => cert.isDefault && cert.status !== 'revoked',
  )
  const defaultDays = defaultCert
    ? daysUntil(new Date(defaultCert.validUntil))
    : null
  const expiryTone: SignalTone =
    defaultCert === undefined
      ? 'neutral'
      : defaultCert.status !== 'valid' || (defaultDays ?? 0) < 0
        ? 'critical'
        : (defaultDays ?? 99) <= 30
          ? 'warning'
          : 'ok'
  const requireSignature = data?.requireSignature ?? false
  const unsignedOn = Boolean(unsignedIssuance?.enabled)
  const isUsable = (cert: Certificate) =>
    cert.status === 'valid' && daysUntil(new Date(cert.validUntil)) >= 0
  const hasUsableDefault = defaultCert !== undefined && isUsable(defaultCert)
  // Valid certificates that are not the (usable) default: issuance is blocked
  // by the missing DEFAULT, so these are the way out, not another upload.
  const defaultCandidates = hasUsableDefault
    ? []
    : certificates.filter((cert) => isUsable(cert) && cert !== defaultCert)
  const otherValidCount = (excluded: Certificate | null) =>
    certificates.filter((cert) => isUsable(cert) && cert.id !== excluded?.id)
      .length
  // What issuance does in this unit (the policy's own rules, see
  // signing-policy-summary.ts): the list holds every certificate the unit ever
  // had, revoked and expired ones included.
  const signing = describeSigning({
    requireSignature,
    unsignedOn,
    hadCertificate: certificates.length > 0,
    hasUsableCertificate: hasUsableDefault,
  })

  return (
    <SettingsPage
      title={PAGE_TITLE}
      titleAdornment={<Badge variant="outline">{selectedUnit.name}</Badge>}
      description={PAGE_DESCRIPTION}
      primaryAction={
        <Button
          data-tour="signing-certificate-add"
          onClick={() => setIsUploadOpen(true)}
        >
          <HugeiconsIcon icon={Add01Icon} />
          Adicionar certificado
        </Button>
      }
    >
      <OnboardingStepHint step={onboardingStep} expected="signingCertificate" />

      <StatStrip columns={3} aria-label="Situação da assinatura nesta unidade">
        <SignalTile
          label="Certificado padrão"
          icon={DigitalSignatureIcon}
          tone={defaultCert ? 'neutral' : 'warning'}
          value={
            <span className="block truncate font-sans text-base">
              {defaultCert ? defaultCert.name : 'Nenhum'}
            </span>
          }
          hint={
            defaultCert
              ? defaultCert.subjectCn
              : noDefaultHint(signing.outcome, defaultCandidates.length)
          }
        />
        <SignalTile
          label="Validade do padrão"
          tone={expiryTone}
          value={
            defaultCert && defaultDays !== null ? (
              defaultDays < 0 ? (
                // A word, not a number: the sans face, like its neighbours.
                <span className="font-sans">Expirado</span>
              ) : (
                pluralDays(defaultDays)
              )
            ) : (
              '—'
            )
          }
          hint={
            defaultCert
              ? `até ${formatInstant(defaultCert.validUntil, 'date')}`
              : noDefaultValidityHint(defaultCandidates.length)
          }
        />
        <SignalTile
          label="Assinatura"
          tone={signing.tone}
          value={<span className="font-sans text-base">{signing.value}</span>}
          hint={signing.hint}
        />
      </StatStrip>

      {defaultCandidates.length > 0 ? (
        <Alert variant="warning" data-testid="set-default-guidance">
          <AlertTitle>
            {defaultCert
              ? 'O certificado padrão não pode assinar'
              : 'Nenhum certificado é o padrão'}
          </AlertTitle>
          <AlertDescription>
            {defaultCandidates.length === 1
              ? `“${defaultCandidates[0].name}” está válido, mas só o certificado padrão assina. `
              : `Há ${defaultCandidates.length} certificados válidos, mas só o padrão assina. `}
            {signing.outcome === 'unsigned'
              ? 'Enquanto isso, os certificados de calibração saem sem assinatura.'
              : 'Enquanto isso, a emissão fica bloqueada.'}
            {defaultCandidates.length > 1
              ? ' Escolha um na carteira (ícone de estrela).'
              : ''}
          </AlertDescription>
          {defaultCandidates.length === 1 ? (
            <AlertAction>
              <Button
                variant="outline"
                size="sm"
                loading={setDefaultMutation.isPending}
                onClick={() =>
                  setDefaultMutation.mutate(defaultCandidates[0].id)
                }
              >
                Definir como padrão
              </Button>
            </AlertAction>
          ) : null}
        </Alert>
      ) : null}

      <div className="flex flex-col">
        <SettingsSection
          title="Carteira"
          description="Certificados A1 desta unidade. O padrão assina os certificados de calibração."
        >
          {certificates.length === 0 ? (
            <SettingsEmpty
              icon={DigitalSignatureIcon}
              title="Nenhum certificado cadastrado"
              description="Adicione um certificado ICP-Brasil A1 para assinar digitalmente os certificados de calibração desta unidade."
              actions={
                <Button variant="outline" onClick={() => setIsUploadOpen(true)}>
                  Adicionar certificado
                </Button>
              }
            />
          ) : (
            <RowList aria-label="Carteira de certificados">
              {certificates.map((cert) => (
                <CertificateRow
                  key={cert.id}
                  certificate={cert}
                  onView={() => setSelectedCert(cert)}
                  onSetDefault={() => setDefaultMutation.mutate(cert.id)}
                  onRevoke={() => setCertToRevoke(cert)}
                  isSettingDefault={setDefaultMutation.isPending}
                />
              ))}
            </RowList>
          )}
        </SettingsSection>

        <SettingsSection
          title="Política de assinatura"
          description="O que acontece na emissão quando a unidade não tem certificado ativo."
        >
          <div className="divide-y rounded-xl border bg-card">
            <div className="flex items-start justify-between gap-4 px-4 py-3.5">
              <label
                htmlFor="require-signature"
                className="min-w-0 cursor-pointer space-y-0.5"
              >
                <span
                  id="require-signature-name"
                  className="block font-medium text-sm"
                >
                  Assinatura obrigatória
                </span>
                <span
                  id="require-signature-help"
                  className="block text-muted-foreground text-sm"
                >
                  A emissão é bloqueada se não houver certificado digital ativo:
                  a emissão falha com o motivo registrado em vez de sair sem
                  assinatura. Falhas de assinatura com certificado configurado
                  sempre bloqueiam a emissão.
                </span>
              </label>
              <Switch
                id="require-signature"
                checked={requireSignature}
                onCheckedChange={(checked) => {
                  if (checked) policyMutation.mutate(true)
                  else setConfirmOptionalOpen(true)
                }}
                disabled={isLoading}
                // Not `disabled` while saving: that drops focus from the switch.
                readOnly={policyMutation.isPending}
                // The name is the short title; the regulated explanation is
                // the description, not part of the name.
                aria-labelledby="require-signature-name"
                aria-describedby="require-signature-help"
              />
            </div>
            <div className="flex items-start justify-between gap-4 px-4 py-3.5">
              <label
                htmlFor="unsigned-issuance"
                className="min-w-0 cursor-pointer space-y-0.5"
              >
                <span
                  id="unsigned-issuance-name"
                  className="block font-medium text-sm"
                >
                  Emitir sem assinatura digital
                </span>
                <span
                  id="unsigned-issuance-help"
                  className="block text-muted-foreground text-sm"
                >
                  Uma unidade que já teve certificado de assinatura não emite
                  sem assinatura quando o certificado expira ou é revogado: a
                  emissão fica bloqueada até um novo certificado. Ative só se o
                  laboratório decidiu, de forma deliberada, deixar de assinar. A
                  decisão exige justificativa, fica na trilha de auditoria e
                  aparece em cada certificado emitido sem assinatura.
                </span>
                {unsignedIssuance?.enabled ? (
                  <span
                    className="block pt-1 text-sm"
                    data-testid="unsigned-reason"
                  >
                    <span className="font-medium">Justificativa:</span>{' '}
                    {unsignedIssuance.reason}
                    {unsignedIssuance.setByName
                      ? ` (${unsignedIssuance.setByName}${
                          unsignedIssuance.setAt
                            ? `, ${formatInstant(unsignedIssuance.setAt, 'date')}`
                            : ''
                        })`
                      : ''}
                  </span>
                ) : null}
              </label>
              <Switch
                id="unsigned-issuance"
                checked={unsignedOn}
                onCheckedChange={(checked) => {
                  if (checked) {
                    setUnsignedReasonDraft('')
                  } else {
                    unsignedIssuanceMutation.mutate({ enabled: false })
                  }
                }}
                disabled={isLoading}
                readOnly={unsignedIssuanceMutation.isPending}
                aria-labelledby="unsigned-issuance-name"
                aria-describedby="unsigned-issuance-help"
              />
            </div>
          </div>
        </SettingsSection>
      </div>

      <Dialog
        open={isUploadOpen}
        onOpenChange={(open) => {
          // Mid-upload the form is the only place the failure can show: closing
          // would unmount it and lose both the error and the typed password.
          if (!open && uploadPending) return
          setIsUploadOpen(open)
        }}
      >
        <UploadCertificateDialog
          onPendingChange={setUploadPending}
          onSuccess={() => {
            setIsUploadOpen(false)
            queryClient.invalidateQueries({
              queryKey: settingsKeys.signingCertificates(selectedUnit.id),
            })
          }}
        />
      </Dialog>

      <Dialog
        open={!!selectedCert}
        onOpenChange={(open) => !open && setSelectedCert(null)}
      >
        {selectedCert && <CertificateDetailDialog certificate={selectedCert} />}
      </Dialog>

      <RevokeDialog
        certificate={certToRevoke}
        defaultConsequence={
          certToRevoke?.isDefault
            ? revokeDefaultConsequence({
                requireSignature,
                unsignedOn,
                otherValidCount: otherValidCount(certToRevoke),
              })
            : ''
        }
        open={certToRevoke !== null}
        onOpenChange={(open) => {
          if (!open && !revokeMutation.isPending) setCertToRevoke(null)
        }}
        onConfirm={(reason) => {
          if (certToRevoke) {
            revokeMutation.mutate({ id: certToRevoke.id, reason })
          }
        }}
        isLoading={revokeMutation.isPending}
      />

      <ConfirmActionDialog
        open={confirmOptionalOpen}
        onOpenChange={setConfirmOptionalOpen}
        destructive
        pending={policyMutation.isPending}
        title="Tornar a assinatura opcional nesta unidade?"
        description={optionalSignatureConsequence(
          selectedUnit.name,
          certificates.length > 0,
        )}
        confirmLabel="Tornar opcional"
        onConfirm={() => policyMutation.mutate(false)}
      />

      <Dialog
        open={unsignedReasonDraft !== null && !unsignedOn}
        onOpenChange={(open) => {
          if (!open && !unsignedIssuanceMutation.isPending) {
            setUnsignedReasonDraft(null)
          }
        }}
      >
        <DialogContent>
          <form
            className="flex flex-col gap-4"
            noValidate
            onSubmit={(event) => {
              event.preventDefault()
              if (unsignedPayload?.ok) {
                unsignedIssuanceMutation.mutate(unsignedPayload.payload)
              }
            }}
          >
            <DialogHeader>
              <DialogTitle>Emitir sem assinatura digital?</DialogTitle>
              <DialogDescription>
                {selectedUnit.name} passa a emitir certificados de calibração
                sem assinatura digital. A justificativa fica na trilha de
                auditoria e aparece em cada certificado emitido assim.
              </DialogDescription>
            </DialogHeader>
            <div>
              <Field
                label="Justificativa"
                error={
                  (unsignedReasonDraft ?? '').length > 0 &&
                  unsignedPayload?.ok === false
                    ? unsignedPayload.error
                    : undefined
                }
              >
                <Textarea
                  value={unsignedReasonDraft ?? ''}
                  onChange={(event) =>
                    setUnsignedReasonDraft(event.target.value)
                  }
                  rows={3}
                  disabled={unsignedIssuanceMutation.isPending}
                />
              </Field>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                disabled={unsignedIssuanceMutation.isPending}
                onClick={() => setUnsignedReasonDraft(null)}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                variant="destructive"
                loading={unsignedIssuanceMutation.isPending}
                disabled={!unsignedPayload?.ok}
              >
                Confirmar emissão sem assinatura
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </SettingsPage>
  )
}

function CertificateRow({
  certificate,
  onView,
  onSetDefault,
  onRevoke,
  isSettingDefault,
}: {
  certificate: Certificate
  onView: () => void
  onSetDefault: () => void
  onRevoke: () => void
  isSettingDefault: boolean
}) {
  const status = STATUS[certificate.status]
  const validUntil = new Date(certificate.validUntil)
  const daysUntilExpiry = daysUntil(validUntil)
  const expiringSoon = certificate.status === 'valid' && daysUntilExpiry <= 30

  return (
    <SettingsRow
      className={certificate.status === 'revoked' ? 'opacity-70' : undefined}
      media={
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          <HugeiconsIcon
            icon={DigitalSignatureIcon}
            aria-hidden
            className="size-5"
          />
        </span>
      }
      title={certificate.name}
      badges={
        <>
          <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
          {certificate.isDefault ? (
            <Badge variant="outline" className="gap-1">
              <HugeiconsIcon icon={StarIcon} aria-hidden className="size-3" />
              Padrão
            </Badge>
          ) : null}
        </>
      }
      subtitle={
        <span className="flex flex-col gap-0.5">
          <span className="truncate">{certificate.subjectCn}</span>
          <span className="flex flex-wrap items-center gap-x-4 gap-y-0.5">
            <span className="inline-flex items-center gap-1">
              <HugeiconsIcon
                icon={Building06Icon}
                aria-hidden
                className="size-3"
              />
              {certificate.issuerCn}
            </span>
            <span className="inline-flex items-center gap-1">
              <HugeiconsIcon
                icon={Calendar03Icon}
                aria-hidden
                className="size-3"
              />
              Válido até {formatInstant(validUntil, 'date')}
              {expiringSoon ? (
                <span className="font-medium text-warning-foreground">
                  (vence em {pluralDays(daysUntilExpiry)})
                </span>
              ) : null}
            </span>
          </span>
        </span>
      }
      actions={
        <>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Visualizar ${certificate.name}`}
            onClick={onView}
          >
            <HugeiconsIcon icon={ViewIcon} />
          </Button>
          {certificate.status === 'valid' && !certificate.isDefault ? (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Definir ${certificate.name} como padrão`}
              onClick={onSetDefault}
              disabled={isSettingDefault}
            >
              <HugeiconsIcon icon={StarIcon} />
            </Button>
          ) : (
            // Keeps the slot: the revoke icon stays in one column across rows.
            <span aria-hidden className="size-8 sm:size-7" />
          )}
          {certificate.status === 'valid' && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Revogar ${certificate.name}`}
              onClick={onRevoke}
            >
              <HugeiconsIcon
                icon={Delete02Icon}
                className="text-destructive-foreground"
              />
            </Button>
          )}
        </>
      }
    />
  )
}

/**
 * The dialog's content only: the form (and with it the .p12 password, the
 * name and the file) is mounted while the popup is, so Cancel or success
 * leaves nothing typed behind.
 */
function UploadCertificateDialog({
  onSuccess,
  onPendingChange,
}: {
  onSuccess: () => void
  onPendingChange: (pending: boolean) => void
}) {
  return (
    <DialogContent className="sm:max-w-md">
      <UploadCertificateForm
        onSuccess={onSuccess}
        onPendingChange={onPendingChange}
      />
    </DialogContent>
  )
}

function UploadCertificateForm({
  onSuccess,
  onPendingChange,
}: {
  onSuccess: () => void
  onPendingChange: (pending: boolean) => void
}) {
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [setAsDefault, setSetAsDefault] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error('Selecione um arquivo')
      if (!name.trim()) throw new Error('Informe um nome para o certificado')
      if (!password) throw new Error('Informe a senha do certificado')

      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => {
          const result = typeof reader.result === 'string' ? reader.result : ''
          const base64 = result.split(',')[1]
          resolve(base64)
        }
        reader.onerror = reject
        reader.readAsDataURL(file)
      })

      return calibraApi.signingCertificates.upload({
        body: {
          name: name.trim(),
          p12Base64: base64,
          password,
          setAsDefault,
        },
      })
    },
    onMutate: () => onPendingChange(true),
    onSuccess: () => {
      toast.success('Certificado adicionado com sucesso!')
      onSuccess()
    },
    onError: (err) => {
      setError(err.message)
    },
    // Last: the dialog may close again only once the outcome is on screen.
    onSettled: () => onPendingChange(false),
  })

  return (
    <>
      <DialogHeader>
        <DialogTitle>Adicionar certificado ICP-Brasil</DialogTitle>
        <DialogDescription>
          Envie um certificado digital A1 (arquivo .p12 ou .pfx) para assinar
          seus certificados de calibração.
        </DialogDescription>
      </DialogHeader>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          setError(null)
          uploadMutation.mutate()
        }}
        className="space-y-4"
      >
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="cert-name">Nome do certificado</FieldLabel>
            <Input
              id="cert-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Certificado Principal"
              disabled={uploadMutation.isPending}
            />
            <FieldDescription>
              Um nome para identificar este certificado
            </FieldDescription>
          </Field>

          <Field>
            <FieldLabel htmlFor="cert-file">Arquivo do certificado</FieldLabel>
            <Input
              id="cert-file"
              type="file"
              accept=".p12,.pfx"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              disabled={uploadMutation.isPending}
              className="cursor-pointer"
            />
            <FieldDescription>Arquivo PKCS#12 (.p12 ou .pfx)</FieldDescription>
          </Field>

          <Field>
            <FieldLabel htmlFor="cert-password">
              Senha do certificado
            </FieldLabel>
            <Input
              id="cert-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Digite a senha"
              disabled={uploadMutation.isPending}
            />
          </Field>

          <Field orientation="horizontal">
            <div className="flex items-center gap-2">
              <Checkbox
                id="set-default"
                checked={setAsDefault}
                onCheckedChange={(checked) => setSetAsDefault(checked === true)}
                disabled={uploadMutation.isPending}
              />
              <FieldLabel htmlFor="set-default" className="cursor-pointer">
                Definir como certificado padrão
              </FieldLabel>
            </div>
          </Field>

          {error && <FieldError>{error}</FieldError>}
        </FieldGroup>

        <DialogFooter>
          <DialogClose
            render={
              <Button variant="outline" disabled={uploadMutation.isPending} />
            }
          >
            Cancelar
          </DialogClose>
          <Button type="submit" disabled={uploadMutation.isPending}>
            {uploadMutation.isPending ? 'Enviando...' : 'Adicionar'}
          </Button>
        </DialogFooter>
      </form>
    </>
  )
}

function CertificateDetailDialog({
  certificate,
}: {
  certificate: Certificate
}) {
  const status = STATUS[certificate.status]
  return (
    <DialogContent className="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>Detalhes do certificado</DialogTitle>
        <DialogDescription>{certificate.name}</DialogDescription>
      </DialogHeader>

      <div>
        <DetailsList>
          <DetailsItem label="Situação">
            <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
          </DetailsItem>
          <DetailsItem label="Titular">{certificate.subjectCn}</DetailsItem>
          <DetailsItem label="CPF/CNPJ" mono>
            {certificate.subjectCpfCnpj || 'Não informado'}
          </DetailsItem>
          <DetailsItem label="Emissor">{certificate.issuerCn}</DetailsItem>
          <DetailsItem label="Número de série" mono>
            <span className="break-all">{certificate.serialNumber}</span>
          </DetailsItem>
          <DetailsItem label="Válido desde">
            {formatInstant(certificate.validFrom, 'date')}
          </DetailsItem>
          <DetailsItem label="Válido até">
            {formatInstant(certificate.validUntil, 'date')}
          </DetailsItem>
          <DetailsItem label="Adicionado em">
            {formatInstant(certificate.createdAt, 'date')}
          </DetailsItem>
          <DetailsItem label="Adicionado por">
            {certificate.createdByName || '-'}
          </DetailsItem>
          {certificate.revokedAt ? (
            <>
              <DetailsItem label="Revogado em">
                {formatInstant(certificate.revokedAt, 'date')}
              </DetailsItem>
              <DetailsItem label="Motivo da revogação">
                {certificate.revokedReason || '-'}
              </DetailsItem>
            </>
          ) : null}
        </DetailsList>
      </div>

      <DialogFooter>
        <DialogClose render={<Button variant="outline" />}>Fechar</DialogClose>
      </DialogFooter>
    </DialogContent>
  )
}

function RevokeDialog({
  certificate,
  defaultConsequence,
  open,
  onOpenChange,
  onConfirm,
  isLoading,
}: {
  certificate: Certificate | null
  /** What revoking does to issuance when this is the default ('' otherwise). */
  defaultConsequence: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: (reason: string) => void
  isLoading: boolean
}) {
  // The last certificate shown, so the title does not flicker while closing.
  const [shown, setShown] = useState(certificate)
  if (certificate && certificate !== shown) setShown(certificate)
  // The reason belongs to the certificate it was typed for: another one
  // (a later revoke after this one succeeded) starts empty.
  const [draft, setDraft] = useState<{ id: number | null; text: string }>({
    id: null,
    text: '',
  })
  const reason = draft.id === (shown?.id ?? null) ? draft.text : ''
  const setReason = (text: string) => setDraft({ id: shown?.id ?? null, text })
  // True from the confirm click until the dialog is dismissed instead: the
  // revoked row's button is gone, so focus has to be handed on.
  const confirmed = useRef(false)

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next && isLoading) return
        if (!next) {
          setReason('')
          confirmed.current = false
        }
        onOpenChange(next)
      }}
    >
      <AlertDialogContent
        finalFocus={() => (confirmed.current ? settingsFocusTarget() : true)}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>Revogar {shown?.name}?</AlertDialogTitle>
          <AlertDialogDescription>
            O certificado deixa de poder assinar certificados de calibração e a
            revogação não pode ser desfeita. Certificados já assinados com ele
            continuam válidos.
            {shown?.isDefault ? defaultConsequence : ''}
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div>
          <Field label="Motivo da revogação">
            <Textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ex.: certificado expirado ou comprometido"
              rows={3}
              readOnly={isLoading}
            />
          </Field>
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel disabled={isLoading}>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              confirmed.current = true
              onConfirm(reason)
            }}
            loading={isLoading}
            disabled={!reason.trim()}
            variant="destructive"
          >
            Revogar certificado
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

function CertificatesSkeleton() {
  return (
    <SettingsPage title={PAGE_TITLE} description={PAGE_DESCRIPTION}>
      <div className="flex flex-col gap-4" aria-busy="true">
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-20 w-full rounded-xl" />
        <Skeleton className="h-20 w-full rounded-xl" />
      </div>
    </SettingsPage>
  )
}

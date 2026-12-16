import { i18n } from '@lingui/core'
import { useRef, useState } from 'react'
import type { ActivationStepId } from '@calibra-facil/client-runtime'
import { OnboardingStepHint } from '@/features/onboarding/step-hint'
import { toast } from '@calibra-facil/ui/toast-facade'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Building2Icon,
  CalendarDaysIcon,
  EyeIcon,
  PlusIcon,
  StarIcon,
  Trash2Icon,
} from 'lucide-react'
import { msg, plural, t } from '@lingui/core/macro'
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
import {
  useSigningCertificatesData,
  useSigningProfileData,
} from '@/features/settings/queries'
import type { SigningProfile } from '@calibra-facil/shared/signing-profile'
import { SigningProfileSection } from '@/features/settings/signing-profile-section'
import {
  signingProfileCopy,
  subjectIdentifierLabel,
  subjectIdentifierText,
  trustListRegion,
  uploadRejectionMessage,
  usesCertificate,
  walletCopy,
} from '@/features/settings/signing-profile'
import { formatInstant } from '@calibra-facil/shared/format'
import {
  formatSubjectIdentifier,
  isBrazilianTaxId,
} from '@calibra-facil/shared/subject-identifier'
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

const PAGE_TITLE = msg`Certificados ICP-Brasil`
const PAGE_DESCRIPTION = msg`Cada unidade mantém a sua carteira de certificados A1 (.p12/.pfx) e escolhe o padrão que assina os certificados de calibração.`

const STATUS = (): Record<
  Certificate['status'],
  { label: string; tone: SignalTone }
> => ({
  valid: { label: t`Válido`, tone: 'ok' },
  expired: { label: t`Expirado`, tone: 'critical' },
  not_yet_valid: { label: t`Ainda não válido`, tone: 'warning' },
  revoked: { label: t`Revogado`, tone: 'neutral' },
})

function daysUntil(date: Date) {
  // oxlint-disable-next-line react/purity
  return Math.ceil((date.getTime() - Date.now()) / (1000 * 60 * 60 * 24))
}

function pluralDays(days: number) {
  return plural(days, { 0: '# dias', one: '# dia', other: '# dias' })
}

export function CertificatesSettingsPage({
  onboardingStep,
}: {
  onboardingStep?: ActivationStepId
} = {}) {
  const queryClient = useQueryClient()
  const [isUploadOpen, setIsUploadOpen] = useState(false)
  const [selectedCert, setSelectedCert] = useState<Certificate | null>(null)
  const [certToRevoke, setCertToRevoke] = useState<Certificate | null>(null)
  const [unsignedReasonDraft, setUnsignedReasonDraft] = useState<string | null>(
    null,
  )
  const [confirmOptionalOpen, setConfirmOptionalOpen] = useState(false)
  const [uploadPending, setUploadPending] = useState(false)

  const { isCheckingAccess, isConsolidated, selectedUnit } = useDashboardUnits()
  const unitName = selectedUnit?.name ?? ''

  const profileQuery = useSigningProfileData()
  const profileState = profileQuery.data?.profile ?? null
  const profile: SigningProfile = profileState?.current ?? 'icp_brasil'
  const copy = walletCopy(profile)
  const withCertificate = usesCertificate(profile)

  const { data, isLoading, error, refetch } = useSigningCertificatesData({
    unitId: typeof selectedUnit?.id === 'number' ? selectedUnit.id : null,
    enabled: Boolean(selectedUnit) && withCertificate,
  })

  const certificates = data?.certificates ?? []

  const setDefaultMutation = useMutation({
    mutationFn: (id: number) =>
      calibraApi.signingCertificates.setDefault({ params: { id: id } }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: settingsKeys.signingCertificates(selectedUnit?.id),
      })
      toast.success(t`Certificado definido como padrão`)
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
          ? t`Assinatura digital agora é obrigatória nesta unidade`
          : t`Assinatura digital agora é opcional nesta unidade`,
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
          ? t`Esta unidade agora emite sem assinatura digital`
          : t`A assinatura digital voltou a ser exigida nesta unidade`,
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
      toast.success(t`Certificado revogado`)
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  if (
    isCheckingAccess ||
    profileQuery.isLoading ||
    (selectedUnit && withCertificate && isLoading)
  ) {
    return <CertificatesSkeleton />
  }

  const profileSection = profileState ? (
    <SigningProfileSection state={profileState} />
  ) : null

  if (!withCertificate) {
    return (
      <SettingsPage title={copy.pageTitle} description={copy.pageDescription}>
        <OnboardingStepHint
          step={onboardingStep}
          expected="signingCertificate"
        />
        <Alert variant="info" data-testid="signing-without-certificate">
          <AlertTitle>{signingProfileCopy(profile).name}</AlertTitle>
          <AlertDescription>
            {profile === 'named_release'
              ? t`Os certificados de calibração saem sem assinatura digital. Cada um nomeia, por escrito, quem o liberou e a sua função: a pessoa que aprova, com o cargo do seu registro de signatário autorizado.`
              : t`Ao aprovar, a pessoa assina eletronicamente: o sistema registra quem assinou, a declaração de intenção mostrada na aprovação, o instante e a trilha de auditoria. A página de verificação pública mostra esse registro.`}
          </AlertDescription>
        </Alert>
        <div className="flex flex-col">{profileSection}</div>
      </SettingsPage>
    )
  }

  if (error) {
    return (
      <SettingsPage title={copy.pageTitle} description={copy.pageDescription}>
        <SettingsLoadError
          error={error}
          what={t`os certificados desta unidade`}
          onRetry={() => void refetch()}
        />
      </SettingsPage>
    )
  }

  if (isConsolidated || !selectedUnit) {
    return (
      <SettingsPage title={copy.pageTitle} description={copy.pageDescription}>
        <OnboardingStepHint
          step={onboardingStep}
          expected="signingCertificate"
        />
        <SettingsEmpty
          title={
            isConsolidated
              ? t`Escolha uma unidade`
              : t`Nenhuma unidade ativa encontrada`
          }
          description={
            isConsolidated
              ? t`A visão consolidada está ativa. Selecione uma unidade no seletor da barra lateral para revisar, enviar ou trocar o certificado padrão.`
              : t`Esta organização ainda não tem uma unidade ativa para configurar.`
          }
        />
        <div className="flex flex-col">{profileSection}</div>
      </SettingsPage>
    )
  }

  const defaultCert = certificates.find(
    (cert) => cert.isDefault && cert.status !== 'revoked',
  )
  const defaultValidUntil = defaultCert
    ? formatInstant(defaultCert.validUntil, 'date')
    : ''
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
  const defaultCandidates = hasUsableDefault
    ? []
    : certificates.filter((cert) => isUsable(cert) && cert !== defaultCert)
  const candidateName = defaultCandidates[0]?.name ?? ''
  const candidateCount = defaultCandidates.length
  const otherValidCount = (excluded: Certificate | null) =>
    certificates.filter((cert) => isUsable(cert) && cert.id !== excluded?.id)
      .length
  const signing = describeSigning({
    requireSignature,
    unsignedOn,
    hadCertificate: certificates.length > 0,
    hasUsableCertificate: hasUsableDefault,
  })

  return (
    <SettingsPage
      title={copy.pageTitle}
      titleAdornment={<Badge variant="outline">{selectedUnit.name}</Badge>}
      description={copy.pageDescription}
      primaryAction={
        <Button
          data-tour="signing-certificate-add"
          onClick={() => setIsUploadOpen(true)}
        >
          <PlusIcon />
          {t`Adicionar certificado`}
        </Button>
      }
    >
      <OnboardingStepHint step={onboardingStep} expected="signingCertificate" />

      <StatStrip
        columns={3}
        aria-label={t`Situação da assinatura nesta unidade`}
      >
        <SignalTile
          label={t`Certificado padrão`}
          icon={DigitalSignatureIcon}
          tone={defaultCert ? 'neutral' : 'warning'}
          value={
            <span className="block truncate font-sans text-base">
              {defaultCert ? defaultCert.name : t`Nenhum`}
            </span>
          }
          hint={
            defaultCert
              ? defaultCert.subjectCn
              : noDefaultHint(signing.outcome, defaultCandidates.length)
          }
        />
        <SignalTile
          label={t`Validade do padrão`}
          tone={expiryTone}
          value={
            defaultCert && defaultDays !== null ? (
              defaultDays < 0 ? (
                <span className="font-sans">{t`Expirado`}</span>
              ) : (
                pluralDays(defaultDays)
              )
            ) : (
              '—'
            )
          }
          hint={
            defaultCert
              ? t`até ${defaultValidUntil}`
              : noDefaultValidityHint(defaultCandidates.length)
          }
        />
        <SignalTile
          label={t`Assinatura`}
          tone={signing.tone}
          value={<span className="font-sans text-base">{signing.value}</span>}
          hint={signing.hint}
        />
      </StatStrip>

      {defaultCandidates.length > 0 ? (
        <Alert variant="warning" data-testid="set-default-guidance">
          <AlertTitle>
            {defaultCert
              ? t`O certificado padrão não pode assinar`
              : t`Nenhum certificado é o padrão`}
          </AlertTitle>
          <AlertDescription>
            {defaultCandidates.length === 1
              ? t`“${candidateName}” está válido, mas só o certificado padrão assina.`
              : t`Há ${candidateCount} certificados válidos, mas só o padrão assina.`}{' '}
            {signing.outcome === 'unsigned'
              ? t`Enquanto isso, os certificados de calibração saem sem assinatura.`
              : t`Enquanto isso, a emissão fica bloqueada.`}
            {defaultCandidates.length > 1
              ? ` ${t`Escolha um na carteira (ícone de estrela).`}`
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
                {t`Definir como padrão`}
              </Button>
            </AlertAction>
          ) : null}
        </Alert>
      ) : null}

      <div className="flex flex-col">
        {profileSection}
        <SettingsSection
          id="carteira"
          title={t`Carteira`}
          description={copy.walletDescription}
        >
          {certificates.length === 0 ? (
            <SettingsEmpty
              title={t`Nenhum certificado cadastrado`}
              description={copy.emptyDescription}
              actions={
                <Button variant="outline" onClick={() => setIsUploadOpen(true)}>
                  {t`Adicionar certificado`}
                </Button>
              }
            />
          ) : (
            <RowList aria-label={t`Carteira de certificados`}>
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
          id="politica-de-assinatura"
          title={t`Política de assinatura`}
          description={t`O que acontece na emissão quando a unidade não tem certificado ativo.`}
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
                  {t`Assinatura obrigatória`}
                </span>
                <span
                  id="require-signature-help"
                  className="block text-muted-foreground text-sm"
                >
                  {t`A emissão é bloqueada se não houver certificado digital ativo: a emissão falha com o motivo registrado em vez de sair sem assinatura. Falhas de assinatura com certificado configurado sempre bloqueiam a emissão.`}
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
                readOnly={policyMutation.isPending}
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
                  {t`Emitir sem assinatura digital`}
                </span>
                <span
                  id="unsigned-issuance-help"
                  className="block text-muted-foreground text-sm"
                >
                  {t`Uma unidade que já teve certificado de assinatura não emite sem assinatura quando o certificado expira ou é revogado: a emissão fica bloqueada até um novo certificado. Ative só se o laboratório decidiu, de forma deliberada, deixar de assinar. A decisão exige justificativa, fica na trilha de auditoria e aparece em cada certificado emitido sem assinatura.`}
                </span>
                {unsignedIssuance?.enabled ? (
                  <span
                    className="block pt-1 text-sm"
                    data-testid="unsigned-reason"
                  >
                    <span className="font-medium">{t`Justificativa:`}</span>{' '}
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
          if (!open && uploadPending) return
          setIsUploadOpen(open)
        }}
      >
        <UploadCertificateDialog
          profile={profile}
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
        title={t`Tornar a assinatura opcional nesta unidade?`}
        description={optionalSignatureConsequence(
          selectedUnit.name,
          certificates.length > 0,
        )}
        confirmLabel={t`Tornar opcional`}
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
              <DialogTitle>{t`Emitir sem assinatura digital?`}</DialogTitle>
              <DialogDescription>
                {t`${unitName} passa a emitir certificados de calibração sem assinatura digital. A justificativa fica na trilha de auditoria e aparece em cada certificado emitido assim.`}
              </DialogDescription>
            </DialogHeader>
            <div>
              <Field
                label={t`Justificativa`}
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
                {t`Cancelar`}
              </Button>
              <Button
                type="submit"
                variant="destructive"
                loading={unsignedIssuanceMutation.isPending}
                disabled={!unsignedPayload?.ok}
              >
                {t`Confirmar emissão sem assinatura`}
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
  const status = STATUS()[certificate.status]
  const validUntil = new Date(certificate.validUntil)
  const daysUntilExpiry = daysUntil(validUntil)
  const expiringSoon = certificate.status === 'valid' && daysUntilExpiry <= 30
  const validUntilLabel = formatInstant(validUntil, 'date')
  const certificateName = certificate.name
  const expiresIn = pluralDays(daysUntilExpiry)

  return (
    <SettingsRow
      className={certificate.status === 'revoked' ? 'opacity-70' : undefined}
      media={
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          <DigitalSignatureIcon aria-hidden className="size-5" />
        </span>
      }
      title={certificate.name}
      badges={
        <>
          <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
          {certificate.isDefault ? (
            <Badge variant="outline" className="gap-1">
              <StarIcon aria-hidden className="size-3" />
              {t({ message: 'Padrão', context: 'default item' })}
            </Badge>
          ) : null}
        </>
      }
      subtitle={
        <span className="flex flex-col gap-0.5">
          <span className="truncate">{certificate.subjectCn}</span>
          {certificate.subjectIdentifier &&
          !isBrazilianTaxId(certificate.subjectIdentifier) ? (
            <span className="truncate" data-testid="subject-identifier">
              {subjectIdentifierText(certificate.subjectIdentifier)}
            </span>
          ) : null}
          <span className="flex flex-wrap items-center gap-x-4 gap-y-0.5">
            <span className="inline-flex items-center gap-1">
              <Building2Icon aria-hidden className="size-3" />
              {certificate.issuerCn}
            </span>
            <span className="inline-flex items-center gap-1">
              <CalendarDaysIcon aria-hidden className="size-3" />
              {t`Válido até ${validUntilLabel}`}
              {expiringSoon ? (
                <span className="font-medium text-warning-foreground">
                  {t`(vence em ${expiresIn})`}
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
            aria-label={t`Visualizar ${certificateName}`}
            onClick={onView}
          >
            <EyeIcon />
          </Button>
          {certificate.status === 'valid' && !certificate.isDefault ? (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t`Definir ${certificateName} como padrão`}
              onClick={onSetDefault}
              disabled={isSettingDefault}
            >
              <StarIcon />
            </Button>
          ) : (
            <span aria-hidden className="size-8 sm:size-7" />
          )}
          {certificate.status === 'valid' && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t`Revogar ${{ name: certificate.name }}`}
              onClick={onRevoke}
            >
              <Trash2Icon className="text-destructive-foreground" />
            </Button>
          )}
        </>
      }
    />
  )
}

function UploadCertificateDialog({
  profile,
  onSuccess,
  onPendingChange,
}: {
  profile: SigningProfile
  onSuccess: () => void
  onPendingChange: (pending: boolean) => void
}) {
  return (
    <DialogContent className="sm:max-w-md">
      <UploadCertificateForm
        profile={profile}
        onSuccess={onSuccess}
        onPendingChange={onPendingChange}
      />
    </DialogContent>
  )
}

function UploadCertificateForm({
  profile,
  onSuccess,
  onPendingChange,
}: {
  profile: SigningProfile
  onSuccess: () => void
  onPendingChange: (pending: boolean) => void
}) {
  const copy = walletCopy(profile)
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [setAsDefault, setSetAsDefault] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error(t`Selecione um arquivo`)
      if (!name.trim()) throw new Error(t`Informe um nome para o certificado`)
      if (!password) throw new Error(t`Informe a senha do certificado`)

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
      toast.success(t`Certificado adicionado com sucesso!`)
      onSuccess()
    },
    onError: (err) => {
      setError(uploadRejectionMessage(err))
    },
    onSettled: () => onPendingChange(false),
  })

  return (
    <>
      <DialogHeader>
        <DialogTitle>{copy.uploadTitle}</DialogTitle>
        <DialogDescription>{copy.uploadDescription}</DialogDescription>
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
            <FieldLabel htmlFor="cert-name">{t`Nome do certificado`}</FieldLabel>
            <Input
              id="cert-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t`Ex: Certificado Principal`}
              disabled={uploadMutation.isPending}
            />
            <FieldDescription>
              {t`Um nome para identificar este certificado`}
            </FieldDescription>
          </Field>

          <Field>
            <FieldLabel htmlFor="cert-file">{t`Arquivo do certificado`}</FieldLabel>
            <Input
              id="cert-file"
              type="file"
              accept=".p12,.pfx"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              disabled={uploadMutation.isPending}
              className="cursor-pointer"
            />
            <FieldDescription>{t`Arquivo PKCS#12 (.p12 ou .pfx)`}</FieldDescription>
          </Field>

          <Field>
            <FieldLabel htmlFor="cert-password">
              {t`Senha do certificado`}
            </FieldLabel>
            <Input
              id="cert-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t`Digite a senha`}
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
                {t`Definir como certificado padrão`}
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
            {t`Cancelar`}
          </DialogClose>
          <Button type="submit" disabled={uploadMutation.isPending}>
            {uploadMutation.isPending ? t`Enviando...` : t`Adicionar`}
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
  const status = STATUS()[certificate.status]
  return (
    <DialogContent className="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>{t`Detalhes do certificado`}</DialogTitle>
        <DialogDescription>{certificate.name}</DialogDescription>
      </DialogHeader>

      <div>
        <DetailsList>
          <DetailsItem label={t`Situação`}>
            <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
          </DetailsItem>
          <DetailsItem label={t`Titular`}>{certificate.subjectCn}</DetailsItem>
          {certificate.subjectIdentifier ? (
            <DetailsItem
              label={subjectIdentifierLabel(
                certificate.subjectIdentifier.scheme,
              )}
              mono
            >
              {formatSubjectIdentifier(certificate.subjectIdentifier)}
            </DetailsItem>
          ) : (
            <DetailsItem label="CPF/CNPJ" mono>
              {t`Não informado`}
            </DetailsItem>
          )}
          {certificate.signingProfile ? (
            <DetailsItem label={t`Perfil de assinatura`}>
              {signingProfileCopy(certificate.signingProfile).name}
            </DetailsItem>
          ) : null}
          {certificate.qualifiedService ? (
            <DetailsItem label={t`Prestador qualificado`}>
              {`${certificate.qualifiedService.tspName} (${certificate.qualifiedService.territory})`}
            </DetailsItem>
          ) : null}
          {certificate.qualifiedService ? (
            <DetailsItem label={t`Lista de confiança`}>
              <span data-testid="qualified-service-list">
                {trustListRegion(certificate.qualifiedService.list ?? 'eu')}
              </span>
            </DetailsItem>
          ) : null}
          <DetailsItem label={t`Emissor`}>{certificate.issuerCn}</DetailsItem>
          <DetailsItem label={t`Número de série`} mono>
            <span className="break-all">{certificate.serialNumber}</span>
          </DetailsItem>
          <DetailsItem label={t`Válido desde`}>
            {formatInstant(certificate.validFrom, 'date')}
          </DetailsItem>
          <DetailsItem label={t`Válido até`}>
            {formatInstant(certificate.validUntil, 'date')}
          </DetailsItem>
          <DetailsItem label={t`Adicionado em`}>
            {formatInstant(certificate.createdAt, 'date')}
          </DetailsItem>
          <DetailsItem label={t`Adicionado por`}>
            {certificate.createdByName || '-'}
          </DetailsItem>
          {certificate.revokedAt ? (
            <>
              <DetailsItem label={t`Revogado em`}>
                {formatInstant(certificate.revokedAt, 'date')}
              </DetailsItem>
              <DetailsItem label={t`Motivo da revogação`}>
                {certificate.revokedReason || '-'}
              </DetailsItem>
            </>
          ) : null}
        </DetailsList>
      </div>

      <DialogFooter>
        <DialogClose
          render={<Button variant="outline" />}
        >{t`Fechar`}</DialogClose>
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
  defaultConsequence: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: (reason: string) => void
  isLoading: boolean
}) {
  const [shown, setShown] = useState(certificate)
  if (certificate && certificate !== shown) setShown(certificate)
  const [draft, setDraft] = useState<{ id: number | null; text: string }>({
    id: null,
    text: '',
  })
  const reason = draft.id === (shown?.id ?? null) ? draft.text : ''
  const shownName = shown?.name ?? ''
  const setReason = (text: string) => setDraft({ id: shown?.id ?? null, text })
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
          <AlertDialogTitle>{t`Revogar ${shownName}?`}</AlertDialogTitle>
          <AlertDialogDescription>
            {t`O certificado deixa de poder assinar certificados de calibração e a revogação não pode ser desfeita. Certificados já assinados com ele continuam válidos.`}
            {shown?.isDefault ? defaultConsequence : ''}
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div>
          <Field label={t`Motivo da revogação`}>
            <Textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t`Ex.: certificado expirado ou comprometido`}
              rows={3}
              readOnly={isLoading}
            />
          </Field>
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel
            disabled={isLoading}
          >{t`Cancelar`}</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              confirmed.current = true
              onConfirm(reason)
            }}
            loading={isLoading}
            disabled={!reason.trim()}
            variant="destructive"
          >
            {t`Revogar certificado`}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

function CertificatesSkeleton() {
  return (
    <SettingsPage
      title={i18n._(PAGE_TITLE)}
      description={i18n._(PAGE_DESCRIPTION)}
    >
      <div className="flex flex-col gap-4" aria-busy="true">
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-20 w-full rounded-xl" />
        <Skeleton className="h-20 w-full rounded-xl" />
      </div>
    </SettingsPage>
  )
}

import { i18n } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import type { NfseSettingsResponse } from '@calibra-facil/contracts'
import {
  NFSE_ENVIRONMENTS,
  NFSE_ENVIRONMENT_LABELS,
  NFSE_SIMPLES_OPTIONS,
  NFSE_SIMPLES_OPTION_LABELS,
  NFSE_SIMPLES_TAX_REGIMES,
  NFSE_SIMPLES_TAX_REGIME_LABELS,
  NFSE_SPECIAL_TAX_REGIMES,
  NFSE_SPECIAL_TAX_REGIME_LABELS,
} from '@calibra-facil/schemas'
import { formatCnpj } from '@calibra-facil/shared/cnpj'
import { formatInstant } from '@calibra-facil/shared/format'
import { translateUiText } from '@calibra-facil/shared/ui-text'
import { Alert, AlertDescription } from '@calibra-facil/ui/alert'
import { Field } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { toast } from '@calibra-facil/ui/toast-facade'

import { useHasPermission } from '@/components/permission-gate'
import { PropertiesList, Property } from '@/components/record/properties-list'
import { useDashboardUnits } from '@/hooks/use-dashboard-units'
import {
  NoUnsavedChangesGate,
  type UnsavedChangesGate,
} from '@/lib/unsaved-changes-gate'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import { formValuesEqual } from '@/shared/forms/form-equality'
import { calibraApi } from '@/utils/api'

import { SettingsLeaveGuard } from '../leave-guard'
import {
  SettingsEmpty,
  SettingsFormActions,
  SettingsFormRow,
  SettingsLoadError,
  SettingsPage,
  SettingsSection,
  useSavedAt,
} from '../settings-page'
import {
  movesToProduction,
  parseProfileForm,
  profileFormFrom,
  type FormErrors,
  type NfseProfileForm,
} from './forms'
import { IbsCbsRegimeField } from './ibs-cbs-fields'
import {
  nfseSettingsKeys,
  nfseSettingsQueryOptions,
  serviceFiscalCodesQueryOptions,
} from './queries'
import { LegalReferenceHint } from './legal-reference-hint'
import { NfseReadiness } from './nfse-readiness'
import { ServiceFiscalCodesSection } from './service-codes-section'
import { subdivisionShort } from '@calibra-facil/shared/country'

const PAGE_TITLE = msg`NFS-e`
const PAGE_DESCRIPTION = msg`Os dados fiscais da unidade para emitir a nota fiscal de serviço pelo sistema nacional. São decisões do contador do laboratório: o sistema não preenche nenhum código sozinho.`

const NONE = 'none'

export function NfseSettingsPage({
  UnsavedChangesGate = NoUnsavedChangesGate,
}: {
  UnsavedChangesGate?: UnsavedChangesGate
} = {}) {
  const { isCheckingAccess, isConsolidated, selectedUnit } = useDashboardUnits()
  const unitId = typeof selectedUnit?.id === 'number' ? selectedUnit.id : null
  const settings = useQuery({
    ...nfseSettingsQueryOptions(unitId),
    enabled: unitId !== null && !isConsolidated,
  })

  if (isCheckingAccess || (unitId !== null && settings.isLoading)) {
    return (
      <SettingsPage
        title={i18n._(PAGE_TITLE)}
        description={i18n._(PAGE_DESCRIPTION)}
      >
        <Skeleton className="h-24 w-full max-w-xl" />
        <Skeleton className="h-64 w-full" />
      </SettingsPage>
    )
  }

  if (isConsolidated || unitId === null) {
    return (
      <SettingsPage
        title={i18n._(PAGE_TITLE)}
        description={i18n._(PAGE_DESCRIPTION)}
      >
        <SettingsEmpty
          title={
            isConsolidated
              ? t`Escolha uma unidade`
              : t`Nenhuma unidade ativa encontrada`
          }
          description={
            isConsolidated
              ? t`A visão consolidada está ativa. A identidade fiscal é de cada unidade: selecione uma no seletor da barra lateral para configurar a NFS-e.`
              : t`Esta organização ainda não tem uma unidade ativa para configurar.`
          }
        />
      </SettingsPage>
    )
  }

  if (!settings.data) {
    return (
      <SettingsPage
        title={i18n._(PAGE_TITLE)}
        description={i18n._(PAGE_DESCRIPTION)}
      >
        <SettingsLoadError
          error={settings.error}
          what={t`as configurações da NFS-e`}
          onRetry={() => void settings.refetch()}
          retrying={settings.isRefetching}
        />
      </SettingsPage>
    )
  }

  return (
    <NfseSettingsForm
      data={settings.data}
      unitId={unitId}
      UnsavedChangesGate={UnsavedChangesGate}
    />
  )
}

function NfseSettingsForm({
  data,
  unitId,
  UnsavedChangesGate,
}: {
  data: NfseSettingsResponse
  unitId: number
  UnsavedChangesGate: UnsavedChangesGate
}) {
  const queryClient = useQueryClient()
  const canSave = useHasPermission({ financial: ['document_issue'] })
  const services = useQuery(serviceFiscalCodesQueryOptions(unitId))

  const baseline = useMemo(
    () => profileFormFrom(data.profile, data.emitter.municipalityCode),
    [data.profile, data.emitter.municipalityCode],
  )
  const [form, setForm] = useState<NfseProfileForm>(baseline)
  const [seenBaseline, setSeenBaseline] = useState(baseline)
  if (seenBaseline !== baseline) {
    setSeenBaseline(baseline)
    if (formValuesEqual(form, seenBaseline)) setForm(baseline)
  }
  const [errors, setErrors] = useState<FormErrors<NfseProfileForm>>({})
  const [confirmProductionOpen, setConfirmProductionOpen] = useState(false)
  const [savedAt, markSaved] = useSavedAt()
  const [settingsLoadedAt] = useState(() => Date.now())
  const dirty = !formValuesEqual(form, baseline)

  const saveMutation = useMutation({
    mutationFn: (confirmProduction: boolean) => {
      const parsed = parseProfileForm(form, { confirmProduction })
      if (!parsed.ok) {
        setErrors(parsed.errors)
        throw new Error(t`Revise os campos destacados`)
      }
      return calibraApi.nfse.saveSettings({ body: parsed.payload })
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(nfseSettingsKeys.settings(unitId), saved)
      setForm(profileFormFrom(saved.profile))
      setErrors({})
      setConfirmProductionOpen(false)
      markSaved()
      toast.success(t`Configurações da NFS-e salvas`)
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : t`Erro ao salvar`)
    },
  })
  const frozen = saveMutation.isPending

  const set = <K extends keyof NfseProfileForm>(
    key: K,
    value: NfseProfileForm[K],
  ) => {
    setForm((previous) => ({ ...previous, [key]: value }))
    setErrors((previous) => ({ ...previous, [key]: undefined }))
  }

  const submit = () => {
    if (frozen) return
    const parsed = parseProfileForm(form, { confirmProduction: false })
    if (!parsed.ok) {
      setErrors(parsed.errors)
      return
    }
    if (movesToProduction(form, data.profile)) {
      setConfirmProductionOpen(true)
      return
    }
    saveMutation.mutate(false)
  }

  const chosenCertificate = data.certificates.find(
    (certificate) => String(certificate.id) === form.signingCertificateId,
  )
  const fallbackService = services.data?.data.find(
    (row) => String(row.serviceId) === form.fallbackServiceId,
  )
  const emitterCnpj = data.emitter.cnpj ? formatCnpj(data.emitter.cnpj) : null
  const emitterPlace = [
    data.emitter.city,
    data.emitter.subdivision
      ? subdivisionShort(data.emitter.subdivision)
      : null,
  ]
    .filter(Boolean)
    .join(' / ')
  const productionSince = data.profile?.productionEnabledAt
    ? formatInstant(data.profile.productionEnabledAt, 'date')
    : null

  return (
    <SettingsPage
      title={i18n._(PAGE_TITLE)}
      description={i18n._(PAGE_DESCRIPTION)}
    >
      <NfseReadiness
        data={data}
        services={services.data?.data}
        now={settingsLoadedAt}
      />

      {canSave ? null : (
        <Alert variant="info">
          <AlertDescription>
            {t`Só proprietários e administradores alteram os dados fiscais. Você pode consultar o que está configurado.`}
          </AlertDescription>
        </Alert>
      )}

      <PropertiesList title={t`Emitente`} className="max-w-xl">
        <Property
          label="CNPJ"
          detail={
            data.emitter.source === 'unit'
              ? t`CNPJ próprio da unidade`
              : t`CNPJ do perfil da organização`
          }
        >
          <span className="font-mono tabular-nums">
            {emitterCnpj ?? t`Não informado`}
          </span>
        </Property>
        <Property label={t`Razão social`}>
          {data.emitter.legalName ?? t`Não informada`}
        </Property>
        <Property label={t`Município`}>
          {emitterPlace || t`Não informado`}
        </Property>
      </PropertiesList>

      <form
        className="flex flex-col"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        <SettingsSection
          id="identificacao-fiscal"
          title={t`Identificação fiscal`}
          description={t`Como a unidade se identifica perante o município em cada nota.`}
          disabled={!canSave}
        >
          <SettingsFormRow>
            <Field
              label={t`Código IBGE do município`}
              description={t`7 dígitos. É o município emissor da nota.`}
              error={errors.municipalityCode}
            >
              <Input
                className="font-mono tabular-nums"
                inputMode="numeric"
                maxLength={7}
                value={form.municipalityCode}
                readOnly={frozen}
                onChange={(event) =>
                  set('municipalityCode', event.target.value)
                }
              />
            </Field>
            <Field
              label={t`Inscrição municipal`}
              description={t`Opcional no leiaute nacional; alguns municípios exigem.`}
              error={errors.municipalRegistration}
            >
              <Input
                className="font-mono"
                maxLength={15}
                value={form.municipalRegistration}
                readOnly={frozen}
                onChange={(event) =>
                  set('municipalRegistration', event.target.value)
                }
              />
            </Field>
          </SettingsFormRow>
        </SettingsSection>

        <SettingsSection
          id="regime-tributario"
          title={t`Regime tributário`}
          description={t`Quem decide é o contador do laboratório. Nenhuma opção vem escolhida.`}
          disabled={!canSave}
        >
          <Field
            label={t`Situação perante o Simples Nacional`}
            error={errors.simplesOption}
          >
            <Select
              value={form.simplesOption === '' ? null : form.simplesOption}
              readOnly={frozen}
              onValueChange={(value) => {
                const next = NFSE_SIMPLES_OPTIONS.find(
                  (option) => option === value,
                )
                if (next) set('simplesOption', next)
              }}
            >
              <SelectTrigger
                aria-label={t`Situação perante o Simples Nacional`}
              >
                {form.simplesOption === ''
                  ? t`Escolha…`
                  : NFSE_SIMPLES_OPTION_LABELS[form.simplesOption]}
              </SelectTrigger>
              <SelectContent>
                {NFSE_SIMPLES_OPTIONS.map((option) => (
                  <SelectItem key={option} value={option}>
                    {NFSE_SIMPLES_OPTION_LABELS[option]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          {form.simplesOption === 'me_epp' ? (
            <Field
              label={t`Regime de apuração do Simples Nacional`}
              description={t`Muda quando a empresa ultrapassa um sublimite.`}
              error={errors.simplesTaxRegime}
            >
              <Select
                value={
                  form.simplesTaxRegime === '' ? null : form.simplesTaxRegime
                }
                readOnly={frozen}
                onValueChange={(value) => {
                  const next = NFSE_SIMPLES_TAX_REGIMES.find(
                    (regime) => regime === value,
                  )
                  if (next) set('simplesTaxRegime', next)
                }}
              >
                <SelectTrigger
                  aria-label={t`Regime de apuração do Simples Nacional`}
                >
                  {form.simplesTaxRegime === ''
                    ? t`Escolha…`
                    : NFSE_SIMPLES_TAX_REGIME_LABELS[form.simplesTaxRegime]}
                </SelectTrigger>
                <SelectContent>
                  {NFSE_SIMPLES_TAX_REGIMES.map((regime) => (
                    <SelectItem key={regime} value={regime}>
                      {NFSE_SIMPLES_TAX_REGIME_LABELS[regime]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          ) : null}
          {form.simplesOption === 'me_epp' ? (
            <IbsCbsRegimeField
              value={form.ibsCbsSimplesRegime}
              error={errors.ibsCbsSimplesRegime}
              readOnly={frozen}
              onChange={(regime) => set('ibsCbsSimplesRegime', regime)}
            />
          ) : null}
          <SettingsFormRow>
            <Field label={t`Regime especial de tributação municipal`}>
              <Select
                value={form.specialTaxRegime}
                readOnly={frozen}
                onValueChange={(value) => {
                  const next = NFSE_SPECIAL_TAX_REGIMES.find(
                    (regime) => regime === value,
                  )
                  if (next) set('specialTaxRegime', next)
                }}
              >
                <SelectTrigger
                  aria-label={t`Regime especial de tributação municipal`}
                >
                  {NFSE_SPECIAL_TAX_REGIME_LABELS[form.specialTaxRegime]}
                </SelectTrigger>
                <SelectContent>
                  {NFSE_SPECIAL_TAX_REGIMES.map((regime) => (
                    <SelectItem key={regime} value={regime}>
                      {NFSE_SPECIAL_TAX_REGIME_LABELS[regime]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field
              label={t`Tributos aproximados (%)`}
              description={
                <>
                  {t`O percentual aproximado de tributos que a nota informa ao consumidor. Em branco, a nota não declara o percentual.`}{' '}
                  <LegalReferenceHint id="approximate-taxes" />
                </>
              }
              error={errors.approximateTaxPercent}
            >
              <Input
                className="tabular-nums"
                inputMode="decimal"
                value={form.approximateTaxPercent}
                readOnly={frozen}
                onChange={(event) =>
                  set('approximateTaxPercent', event.target.value)
                }
              />
            </Field>
          </SettingsFormRow>
        </SettingsSection>

        <SettingsSection
          id="certificado-digital"
          title={t`Certificado digital`}
          description={t`O e-CNPJ do laboratório, da carteira de certificados ICP da unidade, que assina a declaração e abre a conexão com o sistema nacional. Um e-CPF não é aceito.`}
          disabled={!canSave}
        >
          <Field
            label={t`Certificado da NFS-e`}
            error={
              errors.signingCertificateId ??
              (chosenCertificate && !chosenCertificate.eligible
                ? translateUiText(chosenCertificate.refusalMessage ?? '')
                : undefined)
            }
          >
            <Select
              value={
                form.signingCertificateId === ''
                  ? NONE
                  : form.signingCertificateId
              }
              readOnly={frozen}
              onValueChange={(value) =>
                set(
                  'signingCertificateId',
                  typeof value === 'string' && value !== NONE ? value : '',
                )
              }
            >
              <SelectTrigger aria-label={t`Certificado da NFS-e`}>
                {chosenCertificate?.name ?? t`Nenhum`}
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>{t`Nenhum`}</SelectItem>
                {data.certificates.map((certificate) => {
                  const validUntil = formatInstant(
                    certificate.validUntil,
                    'date',
                  )
                  return (
                    <SelectItem
                      key={certificate.id}
                      value={String(certificate.id)}
                      disabled={!certificate.eligible}
                    >
                      <span className="flex flex-col">
                        <span>{certificate.name}</span>
                        <span className="text-muted-foreground text-xs">
                          {t`Válido até ${validUntil}`}
                        </span>
                      </span>
                    </SelectItem>
                  )
                })}
              </SelectContent>
            </Select>
          </Field>
          {data.certificates.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              {t`A carteira desta unidade está vazia. Envie o e-CNPJ A1 do laboratório em Configurações → Certificados ICP.`}
            </p>
          ) : null}
          {data.certificates.some((certificate) => !certificate.eligible) ? (
            <ul
              className="flex flex-col gap-1 text-muted-foreground text-sm"
              aria-label={t`Certificados que não podem emitir NFS-e`}
            >
              {data.certificates
                .filter((certificate) => !certificate.eligible)
                .map((certificate) => (
                  <li key={certificate.id}>
                    <span className="font-medium text-foreground">
                      {certificate.name}
                    </span>
                    {': '}
                    {translateUiText(certificate.refusalMessage ?? '')}
                  </li>
                ))}
            </ul>
          ) : null}
        </SettingsSection>

        <SettingsSection
          id="emissao"
          title={t`Emissão`}
          description={t`Produção restrita é o ambiente de testes do sistema nacional: as notas não têm valor fiscal. A produção só é usada depois de uma confirmação explícita.`}
          disabled={!canSave}
        >
          <Field
            label={t`Ambiente`}
            description={
              productionSince && data.profile?.environment === 'production'
                ? t`Em produção desde ${productionSince}.`
                : undefined
            }
          >
            <Select
              value={form.environment}
              readOnly={frozen}
              onValueChange={(value) => {
                const next = NFSE_ENVIRONMENTS.find(
                  (environment) => environment === value,
                )
                if (next) set('environment', next)
              }}
            >
              <SelectTrigger aria-label={t`Ambiente`}>
                {NFSE_ENVIRONMENT_LABELS[form.environment]}
              </SelectTrigger>
              <SelectContent>
                {NFSE_ENVIRONMENTS.map((environment) => (
                  <SelectItem key={environment} value={environment}>
                    {NFSE_ENVIRONMENT_LABELS[environment]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <SettingsFormRow>
            <Field
              label={t`Série da DPS`}
              description={t`De 1 a 49999, a faixa de emissão por aplicativo. Use uma série que nenhum outro emissor do laboratório usa.`}
              error={errors.dpsSeries}
            >
              <Input
                type="number"
                min={1}
                max={49999}
                className="tabular-nums"
                value={form.dpsSeries}
                readOnly={frozen}
                onChange={(event) => set('dpsSeries', event.target.value)}
              />
            </Field>
            <Field
              label={t`Próximo número da DPS`}
              description={t`Não pode voltar dentro da mesma série. Saltos não são problema: uma declaração recusada gasta o seu número, e o sistema nacional só exige que a identificação não se repita.`}
              error={errors.nextDpsNumber}
            >
              <Input
                type="number"
                min={1}
                className="tabular-nums"
                value={form.nextDpsNumber}
                readOnly={frozen}
                onChange={(event) => set('nextDpsNumber', event.target.value)}
              />
            </Field>
          </SettingsFormRow>
          <Field
            label={t`Serviço das linhas sem serviço do catálogo`}
            description={t`Itens de orçamento e taxa de avaliação não têm serviço. Os códigos fiscais do serviço escolhido valem para essas linhas; sem escolha, elas não podem ser faturadas em NFS-e.`}
            error={errors.fallbackServiceId}
          >
            <Select
              value={
                form.fallbackServiceId === '' ? NONE : form.fallbackServiceId
              }
              readOnly={frozen}
              onValueChange={(value) =>
                set(
                  'fallbackServiceId',
                  typeof value === 'string' && value !== NONE ? value : '',
                )
              }
            >
              <SelectTrigger
                aria-label={t`Serviço das linhas sem serviço do catálogo`}
              >
                {fallbackService?.serviceName ?? t`Nenhum`}
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>{t`Nenhum`}</SelectItem>
                {(services.data?.data ?? []).map((row) => (
                  <SelectItem key={row.serviceId} value={String(row.serviceId)}>
                    {row.serviceName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </SettingsSection>

        {canSave ? (
          <SettingsFormActions
            dirty={dirty}
            pending={saveMutation.isPending}
            submitLabel={t`Salvar configurações`}
            savedAt={savedAt}
            onDiscard={() => {
              setForm(baseline)
              setErrors({})
            }}
          />
        ) : null}
      </form>

      <ServiceFiscalCodesSection
        unitId={unitId}
        query={services}
        canSave={canSave}
      />

      <ConfirmActionDialog
        open={confirmProductionOpen}
        onOpenChange={(open) => {
          if (!open && !saveMutation.isPending) {
            setConfirmProductionOpen(false)
            saveMutation.reset()
          }
        }}
        destructive
        pending={saveMutation.isPending}
        title={t`Emitir NFS-e em produção?`}
        description={t`A partir de agora, cada nota emitida por esta unidade tem valor fiscal e vale como confissão dos tributos declarados. Confirme com o contador os dados desta página e os códigos de cada serviço antes de continuar.`}
        confirmLabel={t`Mudar para produção`}
        error={saveMutation.error?.message}
        onConfirm={() => saveMutation.mutate(true)}
      />

      <SettingsLeaveGuard
        Gate={UnsavedChangesGate}
        dirty={dirty}
        what={t({
          message: 'das configurações da NFS-e',
          comment:
            'Completes "As alterações ___ ainda não foram salvas" (unsaved changes)',
        })}
      />
    </SettingsPage>
  )
}

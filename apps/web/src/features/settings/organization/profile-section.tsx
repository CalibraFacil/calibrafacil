import { useCallback, useMemo, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { format, isValid, parse } from 'date-fns'
import { toast } from '@calibra-facil/ui/toast-facade'
import { Building2Icon, CloudUploadIcon } from 'lucide-react'
import { plural, t } from '@lingui/core/macro'

import { labAuthClient } from '@calibra-facil/auth/client'
import { authClientErrorMessage } from '@calibra-facil/auth/error-messages'
import {
  ACCREDITATION_BODIES,
  ACCREDITATION_BODY_NAME_MAX_LENGTH,
  ACCREDITATION_NUMBER_MAX_LENGTH,
  ACCREDITATION_NUMBER_PREFIX,
  accreditationUsesSeal,
  normalizeAccreditationNumber,
} from '@calibra-facil/shared'
import type { OrganizationProfileResponse } from '@calibra-facil/contracts'
import { subdivisionFromBrazilianState } from '@calibra-facil/shared/country'
import { calibraApi } from '@/utils/api'
import {
  keepOrFill,
  useCnpjLookup,
  type CnpjLookupResult,
} from '@/lib/cnpj-lookup'
import { useDashboardUnitsData } from '@/features/settings/queries'
import { useLabCurrencyQuery } from '@/hooks/use-lab-currency'
import {
  labUsesAllModules,
  useCountryModuleEnabled,
  useOrganizationProfileQuery,
} from '@/hooks/use-lab-country'
import { sessionKeys } from '@/lib/query-keys'
import { AddressFields } from '@/shared/country/address-fields'
import { addressSectionHint } from '@/shared/country/address-labels'
import { IdentifiersList } from '@/shared/country/identifiers-list'
import {
  buildLabIdentityPayload,
  createLabIdentityDraft,
  labIdentityDirty,
  mergeProfilePayload,
  type LabIdentityDraft,
} from '@/features/settings/organization-identity-model'
import { RegionSection } from '@/features/settings/organization/region-section'
import type { GovernanceViewer } from '@/features/settings/types'
import {
  accreditationMissing,
  accreditationNumberError,
  createOrganizationIdentityDraft,
  createOrganizationIsoDraft,
  accreditationStatusBadge,
  getAccreditationPreviewStatus,
  withAccreditationBody,
  timeZoneChanged,
  timeZoneOptions,
  type OrganizationIsoDraft,
} from '@/features/settings/organization-model'
import type { ActiveOrganization } from '@/features/settings/organization/shared'
import { AccreditationSealPreview } from '@/features/settings/accreditation-seal-preview'
import {
  NoUnsavedChangesGate,
  type UnsavedChangesGate,
} from '@/lib/unsaved-changes-gate'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import { formValuesEqual } from '@/shared/forms/form-equality'
import { PropertiesList, Property } from '@/components/record/properties-list'
import { Field } from '@calibra-facil/ui/field'
import { DateInput } from '@/components/ui/date-input'
import { Input } from '@calibra-facil/ui/input'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from '@calibra-facil/ui/input-group'
import { MaskedInput } from '@/components/ui/masked-input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@calibra-facil/ui/select'
import { Switch } from '@calibra-facil/ui/switch'
import { Fieldset } from '@calibra-facil/ui/fieldset'
import { Button } from '@calibra-facil/ui/button'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { brazilPhoneMask } from '@/lib/input-masks'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'

import {
  describeOrganizationSaveFailure,
  saveOrganizationChanges,
} from '../organization-save'
import { SettingsLeaveGuard } from '../leave-guard'
import {
  keepFocusWhenDisabled,
  SettingsFormActions,
  useSavedAt,
  SettingsFormCard,
  SettingsFormRow,
  SettingsSection,
} from '../settings-page'

function draftToDate(value: string): Date | undefined {
  if (!value) return undefined
  const parsed = parse(value, 'yyyy-MM-dd', new Date())
  return isValid(parsed) ? parsed : undefined
}

function dateToDraft(date: Date | undefined): string {
  return date && isValid(date) ? format(date, 'yyyy-MM-dd') : ''
}

function incompleteBadge(missing: ReturnType<typeof accreditationMissing>): {
  label: string
  tone: SignalTone
} {
  switch (missing) {
    case 'body':
      return { label: t`Falta o organismo`, tone: 'warning' }
    case 'body_name':
      return { label: t`Falta o nome do organismo`, tone: 'warning' }
    case 'number':
    case null:
      return { label: t`Falta o número`, tone: 'warning' }
  }
}

function accreditationBodyLabel(
  code: OrganizationIsoDraft['accreditationBodyCode'],
) {
  if (!code) return t`Escolha o organismo`
  if (code === 'other') return t`Outro organismo`
  return ACCREDITATION_BODIES.find((body) => body.code === code)?.name ?? code
}

function pluralUnits(count: number) {
  return plural(count, {
    0: '# unidades',
    one: '# unidade',
    other: '# unidades',
  })
}

export function OrganizationProfileSection({
  activeOrg,
  canManageOrganizationSettings,
  governanceViewer,
  UnsavedChangesGate = NoUnsavedChangesGate,
}: {
  activeOrg: ActiveOrganization
  canManageOrganizationSettings: boolean
  governanceViewer: GovernanceViewer | null
  UnsavedChangesGate?: UnsavedChangesGate
}) {
  return (
    <div className="flex flex-col">
      <ScopeSection governanceViewer={governanceViewer} activeOrg={activeOrg} />
      {canManageOrganizationSettings ? (
        <OrganizationFormsLoader
          activeOrg={activeOrg}
          UnsavedChangesGate={UnsavedChangesGate}
        />
      ) : null}
    </div>
  )
}

function OrganizationFormsLoader({
  activeOrg,
  UnsavedChangesGate,
}: {
  activeOrg: ActiveOrganization
  UnsavedChangesGate: UnsavedChangesGate
}) {
  const profileQuery = useOrganizationProfileQuery()
  if (profileQuery.isPending) {
    return (
      <div className="flex flex-col gap-4 py-6" aria-busy="true">
        <Skeleton className="h-9 w-full max-w-2xl" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    )
  }
  return (
    <OrganizationForms
      activeOrg={activeOrg}
      profile={profileQuery.data ?? null}
      UnsavedChangesGate={UnsavedChangesGate}
    />
  )
}

function ScopeSection({
  activeOrg,
  governanceViewer,
}: {
  activeOrg: ActiveOrganization
  governanceViewer: GovernanceViewer | null
}) {
  const unitContextQuery = useDashboardUnitsData({
    organizationId: activeOrg.id,
    enabled: true,
  })
  const summary = unitContextQuery.data?.scopeSummary
  const managedUnits = governanceViewer?.managedUnitIds.length ?? 0

  return (
    <SettingsSection
      title={t`Seu escopo`}
      description={t`Onde você opera hoje e o que consegue governar. Muda com a unidade escolhida no topo da barra lateral.`}
    >
      {unitContextQuery.isPending ? (
        <div className="space-y-3" aria-busy="true">
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-5 w-3/4" />
        </div>
      ) : (
        <>
          <PropertiesList title={t`Seu escopo`} hideTitle>
            <Property label={t`Escopo ativo`}>
              {summary?.label ?? t`Escopo ativo`}
            </Property>
            <Property label={t`Seu papel`}>
              {summary?.effectiveRoleLabel ?? t`Sem papel operacional`}
            </Property>
            <Property label={t`Unidades acessíveis`}>
              <span className="tabular-nums">
                {summary?.accessibleUnitsCount ?? 0}
              </span>
            </Property>
            <Property label={t`Sob sua gestão`}>
              <span className="tabular-nums">{pluralUnits(managedUnits)}</span>
            </Property>
            <Property label={t`Visão consolidada`}>
              {governanceViewer?.canAccessConsolidatedView ? (
                <StatusBadge tone="ok">{t`Disponível`}</StatusBadge>
              ) : (
                <StatusBadge tone="neutral">{t`Só administradores`}</StatusBadge>
              )}
            </Property>
          </PropertiesList>
          <p className="text-pretty text-muted-foreground text-sm">
            {governanceViewer?.isGlobalManager
              ? t`Você opera como administrador global da organização.`
              : governanceViewer?.canManageAssignments
                ? t`Você governa apenas as unidades sob sua responsabilidade.`
                : t`Você está em um escopo operacional sem poderes de governança.`}{' '}
            {unitContextQuery.data?.selectedUnitScope === 'all'
              ? t`Listas e métricas estão em visão consolidada.`
              : t`Listas e aprovações respeitam apenas a unidade ativa.`}
          </p>
        </>
      )}
    </SettingsSection>
  )
}

function OrganizationForms({
  activeOrg,
  profile,
  UnsavedChangesGate,
}: {
  activeOrg: ActiveOrganization
  profile: OrganizationProfileResponse | null
  UnsavedChangesGate: UnsavedChangesGate
}) {
  const queryClient = useQueryClient()
  const [baseline, setBaseline] = useState(() => ({
    identity: createOrganizationIdentityDraft(activeOrg),
    iso: createOrganizationIsoDraft(
      profile ? { ...activeOrg, ...profile } : activeOrg,
    ),
    lab: createLabIdentityDraft(activeOrg, profile),
  }))
  const [lab, setLab] = useState<LabIdentityDraft>(baseline.lab)
  const [blockedIdentifiers, setBlockedIdentifiers] = useState(false)
  const inmetroEnabled = useCountryModuleEnabled('inmetro')
  const currencyQuery = useLabCurrencyQuery()
  const labCountry = lab.country ?? 'BR'
  const brazilianContact = labUsesAllModules(lab.country)
  const [name, setName] = useState(baseline.identity.name)
  const [slug, setSlug] = useState(baseline.identity.slug)
  const [iso, setIso] = useState<OrganizationIsoDraft>(baseline.iso)
  const [nameError, setNameError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [organizationLogo, setOrganizationLogo] = useState(
    activeOrg.logo ?? null,
  )
  const [confirmLogoRemoval, setConfirmLogoRemoval] = useState(false)
  const logoInputRef = useRef<HTMLInputElement>(null)
  const uploadButtonRef = useRef<HTMLButtonElement>(null)

  const setField = <K extends keyof OrganizationIsoDraft>(
    key: K,
    value: OrganizationIsoDraft[K],
  ) => setIso((current) => ({ ...current, [key]: value }))

  const zoneOptions = useMemo(
    () => timeZoneOptions(baseline.iso.timeZone),
    [baseline.iso.timeZone],
  )
  const zoneChanging = timeZoneChanged(iso, baseline.iso)

  const handleCnpjResolved = useCallback((result: CnpjLookupResult) => {
    setName((current) => keepOrFill(current, result.name))
    setIso((current) => ({
      ...current,
      email: keepOrFill(current.email, result.email),
      phone: keepOrFill(current.phone, result.phone),
    }))
    setLab((current) => ({
      ...current,
      address: {
        ...current.address,
        postalCode: keepOrFill(current.address.postalCode, result.address.cep),
        street: keepOrFill(current.address.street, result.address.street),
        number: keepOrFill(current.address.number, result.address.number),
        complement: keepOrFill(
          current.address.complement,
          result.address.complement,
        ),
        locality: keepOrFill(
          current.address.locality,
          result.address.neighbourhood,
        ),
        city: keepOrFill(current.address.city, result.address.city),
        subdivision: keepOrFill(
          current.address.subdivision,
          subdivisionFromBrazilianState(result.address.state),
        ),
      },
    }))
  }, [])

  const labCnpj =
    lab.identifiers.find((draft) => draft.scheme === 'BR_CNPJ')?.value ?? ''
  const cnpjLookup = useCnpjLookup({
    cnpj: labCnpj,
    disabled: isSaving,
    onResolved: handleCnpjResolved,
  })

  const logoUploadMutation = useMutation({
    mutationFn: async (file: File) =>
      calibraApi.organizationMedia.uploadLogo(file, { fileName: file.name }),
    onSuccess: async (data) => {
      setOrganizationLogo(data.logoUrl)
      toast.success(t`Logo da organização atualizado`)
      await queryClient.invalidateQueries()
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : t`Falha ao enviar logo`,
      )
    },
  })

  const logoDeleteMutation = useMutation({
    mutationFn: () => calibraApi.organizationMedia.deleteLogo(),
    onSuccess: async () => {
      setOrganizationLogo(null)
      setConfirmLogoRemoval(false)
      toast.success(t`Logo da organização removido`)
      await queryClient.invalidateQueries()
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : t`Falha ao remover logo`,
      )
    },
  })

  const identityDirty = !formValuesEqual({ name, slug }, baseline.identity)
  const labDirty = labIdentityDirty(lab, baseline.lab)
  const isoDirty = !formValuesEqual(iso, baseline.iso) || labDirty
  const dirty = identityDirty || isoDirty
  const [savedAt, markSaved] = useSavedAt()
  const logoBusy = logoUploadMutation.isPending || logoDeleteMutation.isPending

  const discard = () => {
    setName(baseline.identity.name)
    setSlug(baseline.identity.slug)
    setIso(baseline.iso)
    setLab(baseline.lab)
    setBlockedIdentifiers(false)
    setNameError(null)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isSaving) return
    setNameError(null)

    if (identityDirty && !name.trim()) {
      setNameError(t`Nome é obrigatório`)
      return
    }
    if (isoDirty && accreditationNumberError(iso)) return
    const labPayload = buildLabIdentityPayload(lab, baseline.lab)
    if (!labPayload.ok) {
      setBlockedIdentifiers(true)
      toast.error(t`Corrija os identificadores marcados antes de salvar.`)
      return
    }
    setBlockedIdentifiers(false)

    setIsSaving(true)
    const outcome = await saveOrganizationChanges({
      identity: identityDirty ? { name, slug } : null,
      iso: isoDirty ? iso : null,
      updateIdentity: async (data) => {
        let result: Awaited<
          ReturnType<typeof labAuthClient.organization.update>
        >
        try {
          result = await labAuthClient.organization.update({ data })
        } catch (err) {
          throw new Error(
            authClientErrorMessage(err, t`Falha ao atualizar organização`),
            { cause: err },
          )
        }
        if (result.error) {
          throw new Error(
            authClientErrorMessage(
              result.error,
              t`Falha ao atualizar organização`,
            ),
          )
        }
      },
      updateProfile: async (body) => {
        const saved = await calibraApi.organizationProfile.update({
          body: mergeProfilePayload(body, labPayload.payload),
        })
        queryClient.setQueryData(
          sessionKeys.organizationProfile(activeOrg.id),
          saved,
        )
      },
    })

    if (outcome.saved.includes('identity')) {
      setBaseline((current) => ({ ...current, identity: { name, slug } }))
    }
    if (outcome.saved.includes('iso')) {
      const savedProfile =
        queryClient.getQueryData<OrganizationProfileResponse>(
          sessionKeys.organizationProfile(activeOrg.id),
        ) ?? null
      const nextLab = savedProfile
        ? createLabIdentityDraft(
            { ...activeOrg, country: lab.country },
            savedProfile,
          )
        : lab
      setLab(nextLab)
      setBaseline((current) => ({ ...current, iso, lab: nextLab }))
      labAuthClient.$store.notify('$activeOrgSignal')
    }

    const failure = describeOrganizationSaveFailure(outcome)
    if (outcome.status === 'saved' || failure === null) {
      markSaved()
      toast.success(t`Organização atualizada`)
    } else {
      if (outcome.failed === 'identity') setNameError(failure)
      toast.error(failure)
    }
    setIsSaving(false)
  }

  const handleLogoFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    logoUploadMutation.mutate(file)
  }

  const sealStatus = getAccreditationPreviewStatus(iso)
  const sealBadge =
    sealStatus === 'incomplete'
      ? incompleteBadge(accreditationMissing(iso))
      : accreditationStatusBadge(
          accreditationUsesSeal(iso.accreditationBodyCode || null),
        )[sealStatus]

  return (
    <>
      <form onSubmit={handleSubmit} className="flex flex-col">
        <SettingsSection
          id="identificacao"
          title={t`Identificação`}
          description={t`O nome aparece no cabeçalho dos certificados, no portal e nos emails.`}
        >
          <SettingsFormCard>
            <Field label={t`Nome`} error={nameError}>
              <Input
                value={name}
                onChange={(e) => {
                  setName(e.target.value)
                  setNameError(null)
                }}
                placeholder={t`Nome da organização`}
              />
            </Field>
            <Field
              label={t`Slug`}
              description={t`Identificador curto usado em endereços da organização.`}
            >
              <Input
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder={t`slug-da-organizacao`}
                className="font-mono"
              />
            </Field>
          </SettingsFormCard>
        </SettingsSection>

        <SettingsSection
          id="logotipo"
          title={t`Logotipo`}
          description={t`Aparece no laboratório, no portal e nos certificados. PNG, JPG ou WebP, até 2 MB.`}
        >
          <SettingsFormCard>
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex h-20 w-32 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted/32">
                {organizationLogo ? (
                  <img
                    src={organizationLogo}
                    alt={t`Logo de ${{ name: activeOrg.name }}`}
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <Building2Icon
                    aria-hidden
                    className="size-8 text-muted-foreground"
                  />
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  aria-label={t`Arquivo do logotipo`}
                  onChange={handleLogoFileChange}
                />
                <Button
                  ref={uploadButtonRef}
                  type="button"
                  variant="outline"
                  loading={logoUploadMutation.isPending}
                  {...keepFocusWhenDisabled(
                    logoBusy || isSaving,
                    logoUploadMutation.isPending,
                  )}
                  onClick={() => logoInputRef.current?.click()}
                >
                  <CloudUploadIcon />
                  {organizationLogo ? t`Trocar logo` : t`Enviar logo`}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={!organizationLogo || logoBusy || isSaving}
                  onClick={() => setConfirmLogoRemoval(true)}
                >
                  {t`Remover`}
                </Button>
              </div>
            </div>
          </SettingsFormCard>
        </SettingsSection>

        <RegionSection
          country={lab.country}
          savedCountry={baseline.lab.country}
          countryLocked={profile?.countryLocked === true}
          onCountryChange={(country) =>
            setLab((current) => ({ ...current, country }))
          }
          currency={currencyQuery.data?.currency ?? null}
          timeZone={iso.timeZone}
          onTimeZoneChange={(zone) => setField('timeZone', zone)}
          zoneOptions={zoneOptions}
          zoneChanging={zoneChanging}
        />

        <SettingsSection
          id="dados-fiscais"
          title={t`Identidade legal`}
          description={t`Os números que identificam o laboratório. Saem nos orçamentos, nas cobranças e, onde o país espera, nos certificados.`}
        >
          <SettingsFormCard>
            <IdentifiersList
              idPrefix="lab-identifier"
              country={labCountry}
              partyKind="lab"
              owner="lab"
              drafts={lab.identifiers}
              disabled={isSaving}
              onChange={(identifiers) => {
                setBlockedIdentifiers(false)
                setLab((current) => ({ ...current, identifiers }))
              }}
              onValueInput={(draft, value) => {
                if (draft.scheme === 'BR_CNPJ') cnpjLookup.lookupCnpj(value)
              }}
              rowHint={(draft) =>
                draft.scheme !== 'BR_CNPJ' ? null : cnpjLookup.status ===
                  'loading' ? (
                  <p className="text-muted-foreground text-xs">
                    {t`Buscando os dados do CNPJ.`}
                  </p>
                ) : cnpjLookup.status === 'success' ? (
                  <p className="text-muted-foreground text-xs">
                    {t`Preenchemos os campos que estavam em branco. Confira antes de salvar.`}
                  </p>
                ) : null
              }
            />
            {blockedIdentifiers ? (
              <p className="text-destructive-foreground text-sm" role="alert">
                {t`Corrija os identificadores marcados antes de salvar.`}
              </p>
            ) : null}
          </SettingsFormCard>
        </SettingsSection>

        <SettingsSection
          id="acreditacao"
          title={t`Acreditação`}
          description={t`O organismo que acreditou o laboratório, o número e a vigência. Fora da vigência, os certificados saem sem a acreditação.`}
        >
          <SettingsFormCard>
            <div className="flex flex-col gap-6 @xl:flex-row">
              <div className="flex min-w-0 flex-1 flex-col gap-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label
                    htmlFor="org-accreditation-active"
                    className="flex min-w-0 cursor-pointer flex-col gap-0.5"
                  >
                    <span className="font-medium text-sm">
                      {t`Acreditação ativa`}
                    </span>
                    <span className="text-muted-foreground text-sm">
                      {iso.accreditationActive
                        ? t`Os certificados saem com a acreditação durante a vigência.`
                        : t`Desligada, os certificados saem sem a acreditação. Os dados abaixo ficam guardados.`}
                    </span>
                  </label>
                  <div className="flex items-center gap-3">
                    <StatusBadge tone={sealBadge.tone}>
                      {sealBadge.label}
                    </StatusBadge>
                    <Switch
                      id="org-accreditation-active"
                      checked={iso.accreditationActive}
                      onCheckedChange={(checked) =>
                        setField('accreditationActive', checked)
                      }
                    />
                  </div>
                </div>
                <Fieldset
                  disabled={!iso.accreditationActive}
                  render={<fieldset disabled={!iso.accreditationActive} />}
                  aria-label={t`Dados da acreditação`}
                  className="flex min-w-0 flex-col gap-5 border-t pt-5 transition-opacity disabled:opacity-64 motion-reduce:transition-none"
                >
                  <SettingsFormRow>
                    <Field
                      label={t`Organismo de acreditação`}
                      description={
                        iso.accreditationBodyCode &&
                        iso.accreditationBodyCode !== 'cgcre'
                          ? t`Só o selo da Cgcre (RBC) está implementado. Com outro organismo, o certificado não traz símbolo: imprime o nome do organismo e o número, como texto.`
                          : t`O selo da Cgcre (RBC) é o único símbolo implementado.`
                      }
                    >
                      <Select
                        value={iso.accreditationBodyCode || null}
                        onValueChange={(value) => {
                          if (typeof value === 'string') {
                            setIso((current) =>
                              withAccreditationBody(current, value),
                            )
                          }
                        }}
                      >
                        <SelectTrigger aria-label={t`Organismo de acreditação`}>
                          <SelectValue>
                            {accreditationBodyLabel(iso.accreditationBodyCode)}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {ACCREDITATION_BODIES.map((body) => (
                            <SelectItem key={body.code} value={body.code}>
                              {`${body.name} — ${body.fullName}`}
                            </SelectItem>
                          ))}
                          <SelectItem value="other">{t`Outro organismo`}</SelectItem>
                        </SelectContent>
                      </Select>
                    </Field>
                    {iso.accreditationBodyCode === 'other' ? (
                      <Field label={t`Nome do organismo`}>
                        <Input
                          value={iso.accreditationBody}
                          maxLength={ACCREDITATION_BODY_NAME_MAX_LENGTH}
                          onChange={(e) =>
                            setField('accreditationBody', e.target.value)
                          }
                          placeholder={t`Como aparece no certificado de acreditação`}
                        />
                      </Field>
                    ) : null}
                  </SettingsFormRow>
                  {iso.accreditationBodyCode === 'cgcre' ? (
                    <Field
                      label={t`Número de acreditação`}
                      description={t`Só o número; o prefixo CAL é fixo no selo.`}
                    >
                      <InputGroup>
                        <InputGroupAddon>
                          <InputGroupText className="font-semibold">
                            {ACCREDITATION_NUMBER_PREFIX}
                          </InputGroupText>
                        </InputGroupAddon>
                        <InputGroupInput
                          inputMode="numeric"
                          className="font-mono tabular-nums"
                          value={iso.accreditationNumber}
                          onChange={(e) =>
                            setField(
                              'accreditationNumber',
                              normalizeAccreditationNumber(e.target.value),
                            )
                          }
                          placeholder="0123"
                        />
                      </InputGroup>
                    </Field>
                  ) : (
                    <Field
                      label={t`Número de acreditação`}
                      description={t`Exatamente como o organismo o emitiu, com pontos, letras e traços (ex.: 7486.01).`}
                      error={accreditationNumberError(iso)}
                    >
                      <Input
                        className="font-mono"
                        value={iso.accreditationNumber}
                        maxLength={ACCREDITATION_NUMBER_MAX_LENGTH}
                        onChange={(e) =>
                          setField('accreditationNumber', e.target.value)
                        }
                        placeholder="7486.01"
                      />
                    </Field>
                  )}
                  <SettingsFormRow>
                    <Field label={t`Início da vigência`}>
                      <DateInput
                        value={draftToDate(iso.accreditationValidFrom)}
                        onChange={(date) =>
                          setField('accreditationValidFrom', dateToDraft(date))
                        }
                      />
                    </Field>
                    <Field
                      label={t`Fim da vigência`}
                      description={t`Vazio = sem controle de vigência.`}
                    >
                      <DateInput
                        value={draftToDate(iso.accreditationValidUntil)}
                        onChange={(date) =>
                          setField('accreditationValidUntil', dateToDraft(date))
                        }
                      />
                    </Field>
                  </SettingsFormRow>
                </Fieldset>
              </div>
              <AccreditationSealPreview
                status={sealStatus}
                accreditationNumber={iso.accreditationNumber}
                bodyCode={iso.accreditationBodyCode}
                bodyName={iso.accreditationBody}
              />
            </div>
          </SettingsFormCard>
        </SettingsSection>

        {inmetroEnabled ? (
          <SettingsSection
            id="autorizacao-de-reparo"
            title={t`Autorização de reparo`}
            description={t`Oficina permissionária do RBMLQ-I (Port. Inmetro 65/2015), para metrologia legal. Distinta da acreditação RBC; aparece nos documentos de reparo.`}
          >
            <SettingsFormCard>
              <div className="grid gap-5 @lg:grid-cols-[1fr_6rem]">
                <Field label={t`Nº de autorização`}>
                  <Input
                    className="font-mono"
                    value={iso.permissionariaAuthorizationNumber}
                    onChange={(e) =>
                      setField(
                        'permissionariaAuthorizationNumber',
                        e.target.value,
                      )
                    }
                    placeholder="0123"
                  />
                </Field>
                <Field label="UF">
                  <Input
                    maxLength={2}
                    value={iso.permissionariaAuthorizationState}
                    onChange={(e) =>
                      setField(
                        'permissionariaAuthorizationState',
                        e.target.value
                          .toUpperCase()
                          .replace(/[^A-Z]/g, '')
                          .slice(0, 2),
                      )
                    }
                    placeholder="RS"
                  />
                </Field>
              </div>
            </SettingsFormCard>
          </SettingsSection>
        ) : null}

        <SettingsSection
          id="endereco"
          title={t`Endereço`}
          description={addressSectionHint(labCountry)}
        >
          <SettingsFormCard>
            <AddressFields
              idPrefix="lab-address"
              country={labCountry}
              value={lab.address}
              disabled={isSaving}
              onChange={(update) =>
                setLab((current) => ({
                  ...current,
                  address: update(current.address),
                }))
              }
            />
          </SettingsFormCard>
        </SettingsSection>

        <SettingsSection
          id="contato"
          title={t`Contato`}
          description={t`Como o cliente fala com o laboratório.`}
        >
          <SettingsFormCard>
            <SettingsFormRow>
              <Field label={t`Telefone`}>
                {brazilianContact ? (
                  <MaskedInput
                    type="tel"
                    inputMode="tel"
                    maskOptions={brazilPhoneMask}
                    value={iso.phone}
                    onInput={(e) => setField('phone', e.currentTarget.value)}
                    placeholder="(11) 99999-9999"
                    className="tabular-nums"
                  />
                ) : (
                  <Input
                    type="tel"
                    inputMode="tel"
                    value={iso.phone}
                    onChange={(e) => setField('phone', e.target.value)}
                    placeholder="+33 1 23 45 67 89"
                    className="tabular-nums"
                  />
                )}
              </Field>
              <Field label={t`Email`}>
                <Input
                  type="email"
                  value={iso.email}
                  onChange={(e) => setField('email', e.target.value)}
                  placeholder={t`contato@lab.com.br`}
                />
              </Field>
            </SettingsFormRow>
            <Field label={t`Website`}>
              <Input
                value={iso.website}
                onChange={(e) => setField('website', e.target.value)}
                placeholder={t`https://lab.com.br`}
              />
            </Field>
          </SettingsFormCard>
        </SettingsSection>

        <SettingsSection
          id="responsavel-tecnico"
          title={t`Responsável técnico`}
          description={t`Nome e cargo que aparecem nos certificados de calibração.`}
        >
          <SettingsFormCard>
            <SettingsFormRow>
              <Field label={t`Nome`}>
                <Input
                  value={iso.technicalManagerName}
                  onChange={(e) =>
                    setField('technicalManagerName', e.target.value)
                  }
                  placeholder={t`Dr. João Silva`}
                />
              </Field>
              <Field label={t`Cargo ou título`}>
                <Input
                  value={iso.technicalManagerTitle}
                  onChange={(e) =>
                    setField('technicalManagerTitle', e.target.value)
                  }
                  placeholder={t`Responsável Técnico`}
                />
              </Field>
            </SettingsFormRow>
          </SettingsFormCard>
        </SettingsSection>

        <SettingsFormActions
          dirty={dirty}
          pending={isSaving}
          submitLabel={t`Salvar alterações`}
          savedAt={savedAt}
          onDiscard={discard}
        />
      </form>

      <SettingsLeaveGuard
        Gate={UnsavedChangesGate}
        dirty={dirty}
        what={t({
          message: 'da organização',
          comment:
            'Completes "As alterações ___ ainda não foram salvas" (unsaved changes)',
        })}
      />

      <ConfirmActionDialog
        open={confirmLogoRemoval}
        onOpenChange={setConfirmLogoRemoval}
        title={t`Remover o logotipo?`}
        description={t`Os certificados emitidos a partir de agora e o portal deixam de mostrar o logotipo. Certificados já emitidos não mudam. Você pode enviar outro logo depois.`}
        confirmLabel={t`Remover logo`}
        finalFocus={uploadButtonRef}
        destructive
        pending={logoDeleteMutation.isPending}
        onConfirm={() => logoDeleteMutation.mutate()}
      />
    </>
  )
}

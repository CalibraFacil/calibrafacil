import { i18n } from '@lingui/core'
import { MarkSupplyFields } from '@/features/marks/components/mark-supply-fields'
import { msg, plural, t } from '@lingui/core/macro'
import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { format, isValid, parse } from 'date-fns'
import { ExternalLinkIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import type { LegalMetrologyAuthorization } from '@calibra-facil/contracts'
import {
  authorizationKindsForCountry,
  isLegalMetrologyAuthorizationKind,
  LEGAL_INSTRUMENT_CATEGORIES,
  LEGAL_METROLOGY_CAPABILITIES,
  legalIntervalPresetsFor,
  legalMetrologyAuthorizationKindInfo,
  MODEL_APPROVAL_REGISTRY,
  modelApprovalKindsForCountry,
} from '@calibra-facil/shared/country/legal-metrology'
import { subdivisionsFor } from '@calibra-facil/shared/country'
import { labCalendarDayKey } from '@calibra-facil/shared/calendar-date'
import { formatCalendarDate } from '@calibra-facil/shared/format'
import { authorizationValidity } from '@calibra-facil/shared/legal-reminders'
import { toast } from '@calibra-facil/ui/toast-facade'
import { Badge } from '@calibra-facil/ui/badge'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { Button } from '@calibra-facil/ui/button'
import { Checkbox } from '@calibra-facil/ui/checkbox'
import { Radio, RadioGroup } from '@calibra-facil/ui/radio-group'
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from '@calibra-facil/ui/dialog'
import { Field } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { Textarea } from '@calibra-facil/ui/textarea'

import { DateInput } from '@/components/ui/date-input'
import { useLabCountry } from '@/hooks/use-lab-country'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import { countryDisplayName } from '@/shared/country/country-options'
import {
  authorizationKindDescription,
  authorizationKindName,
  capabilityLabel,
  legalInstrumentCategoryLabel,
  legalPresetLabel,
  modelApprovalKindName,
} from '@/shared/legal-metrology/labels'
import { calibraApi } from '@/utils/api'

import { settingsKeys } from './keys'
import {
  authorizationFormFrom,
  changeAuthorizationKind,
  emptyAuthorizationForm,
  parseAuthorizationForm,
  toggleInstrumentCategory,
  type AuthorizationFormField,
  type AuthorizationFormState,
} from './legal-metrology-form'
import { useLegalMetrologyAuthorizationsData } from './queries'
import {
  RowList,
  SettingsEmpty,
  SettingsLoadError,
  SettingsPage,
  SettingsRow,
  SettingsSection,
} from './settings-page'

const PAGE_TITLE = msg`Metrologia legal`
const PAGE_DESCRIPTION = msg`As autorizações do laboratório na metrologia legal, as regras de periodicidade do país e onde consultar aprovações de modelo.`

function draftToDate(value: string): Date | undefined {
  if (!value) return undefined
  const parsed = parse(value, 'yyyy-MM-dd', new Date())
  return isValid(parsed) ? parsed : undefined
}

function dateToDraft(date: Date | undefined): string {
  return date && isValid(date) ? format(date, 'yyyy-MM-dd') : ''
}

function kindOf(value: string) {
  return isLegalMetrologyAuthorizationKind(value) ? value : 'OTHER'
}

function ValidityBadge({ row }: { row: LegalMetrologyAuthorization }) {
  const today = labCalendarDayKey(new Date())
  const validity = authorizationValidity({
    kind: row.kind,
    validUntil: row.validUntil,
    today,
  })
  const until = row.validUntil ? formatCalendarDate(row.validUntil) : ''
  switch (validity.status) {
    case 'no_end':
      return <StatusBadge tone="neutral">{t`Sem data de fim`}</StatusBadge>
    case 'expired':
      return <StatusBadge tone="critical">{t`Vencida em ${until}`}</StatusBadge>
    case 'renew_now': {
      const renewBy = validity.renewBy
        ? formatCalendarDate(validity.renewBy)
        : until
      return (
        <StatusBadge tone="warning">{t`Renovar até ${renewBy}`}</StatusBadge>
      )
    }
    case 'valid':
      return <StatusBadge tone="ok">{t`Válida até ${until}`}</StatusBadge>
  }
}

function AuthorizationDialog({
  open,
  onOpenChange,
  country,
  editing,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  country: string | null
  editing: LegalMetrologyAuthorization | null
}) {
  const queryClient = useQueryClient()
  const kinds = authorizationKindsForCountry(country)
  const [form, setForm] = useState<AuthorizationFormState>(() =>
    editing
      ? authorizationFormFrom(editing)
      : emptyAuthorizationForm(kinds[0] ?? 'OTHER'),
  )
  const [errors, setErrors] = useState<
    Partial<Record<AuthorizationFormField, string>>
  >({})
  const info = legalMetrologyAuthorizationKindInfo(form.kind)
  const subdivisions =
    info.region === 'subdivision' && country ? subdivisionsFor(country) : []

  const save = useMutation({
    mutationFn: async () => {
      const result = parseAuthorizationForm(form)
      if (!result.ok) {
        setErrors(result.errors)
        return null
      }
      setErrors({})
      return editing
        ? calibraApi.legalMetrologyAuthorizations.update({
            params: { id: editing.id },
            body: result.payload,
          })
        : calibraApi.legalMetrologyAuthorizations.create({
            body: result.payload,
          })
    },
    onSuccess: (saved) => {
      if (!saved) return
      void queryClient.invalidateQueries({
        queryKey: settingsKeys.legalMetrologyAuthorizations,
      })
      toast.success(t`Autorização salva`)
      onOpenChange(false)
    },
    onError: () => {
      toast.error(t`Não foi possível salvar a autorização`)
    },
  })

  function toggleCapability(
    capability: (typeof LEGAL_METROLOGY_CAPABILITIES)[number],
    on: boolean,
  ) {
    setForm((current) => ({
      ...current,
      capabilities: on
        ? [...new Set([...current.capabilities, capability])]
        : current.capabilities.filter((item) => item !== capability),
    }))
  }

  const renewLead = info.renewLeadDays
  const maxMonths = info.maxValidityMonths

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && save.isPending) return
        onOpenChange(next)
      }}
    >
      <DialogPopup className="sm:max-w-xl">
        <form
          className="flex min-h-0 flex-col"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            save.mutate()
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {editing ? t`Editar autorização` : t`Nova autorização`}
            </DialogTitle>
            <DialogDescription>
              {authorizationKindDescription(form.kind)}
            </DialogDescription>
          </DialogHeader>

          <DialogPanel className="flex flex-col gap-5">
            <Field label={t`Tipo de autorização`}>
              <Select
                value={form.kind}
                onValueChange={(value) => {
                  if (value)
                    setForm((current) =>
                      changeAuthorizationKind(current, kindOf(value)),
                    )
                }}
              >
                <SelectTrigger>
                  {authorizationKindName(form.kind, info.localName)}
                </SelectTrigger>
                <SelectContent>
                  {kinds.map((kind) => (
                    <SelectItem key={kind} value={kind}>
                      {authorizationKindName(
                        kind,
                        legalMetrologyAuthorizationKindInfo(kind).localName,
                      )}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <div className="grid gap-5 sm:grid-cols-2">
              <Field label={t`Número`} error={errors.number}>
                <Input
                  className="font-mono"
                  value={form.number}
                  autoComplete="off"
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      number: event.target.value,
                    }))
                  }
                />
              </Field>
              <Field label={t`Quem emitiu`}>
                <Input
                  value={form.authority}
                  autoComplete="off"
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      authority: event.target.value,
                    }))
                  }
                />
              </Field>
            </div>

            {subdivisions.length > 0 ? (
              <Field label={t`Região`} error={errors.region}>
                <Select
                  value={form.region}
                  onValueChange={(value) =>
                    setForm((current) => ({ ...current, region: value ?? '' }))
                  }
                >
                  <SelectTrigger>
                    {subdivisions.find((item) => item.code === form.region)
                      ?.name ?? t`Escolha a região`}
                  </SelectTrigger>
                  <SelectContent>
                    {subdivisions.map((item) => (
                      <SelectItem key={item.code} value={item.code}>
                        {item.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            ) : null}

            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 font-medium text-sm">
                {t`O que a autorização permite`}
              </legend>
              <div className="flex flex-wrap gap-4">
                {LEGAL_METROLOGY_CAPABILITIES.map((capability) => (
                  <label
                    key={capability}
                    className="flex items-center gap-2 text-sm"
                  >
                    <Checkbox
                      checked={form.capabilities.includes(capability)}
                      onCheckedChange={(checked) =>
                        toggleCapability(capability, Boolean(checked))
                      }
                    />
                    {capabilityLabel(capability)}
                  </label>
                ))}
              </div>
              {errors.capabilities ? (
                <p className="text-destructive-foreground text-sm">
                  {errors.capabilities}
                </p>
              ) : null}
            </fieldset>

            <div className="grid gap-5 sm:grid-cols-2">
              <Field label={t`Início da validade`}>
                <DateInput
                  value={draftToDate(form.validFrom)}
                  onChange={(date) =>
                    setForm((current) => ({
                      ...current,
                      validFrom: dateToDraft(date),
                    }))
                  }
                />
              </Field>
              <Field
                label={t`Fim da validade`}
                error={errors.validUntil}
                description={
                  renewLead
                    ? t`Peça a renovação ${renewLead} dias antes do fim.`
                    : maxMonths
                      ? plural(maxMonths, {
                          0: 'Sem prazo máximo.',
                          one: 'Vale no máximo # mês.',
                          other: 'Vale no máximo # meses.',
                        })
                      : undefined
                }
              >
                <DateInput
                  value={draftToDate(form.validUntil)}
                  onChange={(date) =>
                    setForm((current) => ({
                      ...current,
                      validUntil: dateToDraft(date),
                    }))
                  }
                />
              </Field>
            </div>

            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 font-medium text-sm">
                {t`Instrumentos que levam marcas`}
              </legend>
              <RadioGroup
                value={form.coverage}
                onValueChange={(value) => {
                  if (value === 'all' || value === 'categories')
                    setForm((current) => ({ ...current, coverage: value }))
                }}
                className="gap-2"
              >
                <label className="flex items-center gap-2 text-sm">
                  <Radio value="all" />
                  {t`Todos os instrumentos de metrologia legal`}
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <Radio value="categories" />
                  {t`Só estes tipos`}
                </label>
              </RadioGroup>
              {form.coverage === 'categories' ? (
                <div className="flex flex-wrap gap-4 ps-6">
                  {LEGAL_INSTRUMENT_CATEGORIES.map((category) => (
                    <label
                      key={category}
                      className="flex items-center gap-2 text-sm"
                    >
                      <Checkbox
                        checked={form.instrumentCategories.includes(category)}
                        onCheckedChange={(checked) =>
                          setForm((current) =>
                            toggleInstrumentCategory(
                              current,
                              category,
                              Boolean(checked),
                            ),
                          )
                        }
                      />
                      {legalInstrumentCategoryLabel(category)}
                    </label>
                  ))}
                </div>
              ) : null}
              {errors.instrumentCategories ? (
                <p className="text-destructive-foreground text-sm">
                  {errors.instrumentCategories}
                </p>
              ) : (
                <p className="text-muted-foreground text-sm">
                  {t`As ordens de serviço desses instrumentos mostram as marcas de reparo e de selagem.`}
                </p>
              )}
            </fieldset>

            <Field
              label={t`Escopo, como consta na autorização`}
              description={t`Só para consulta: não muda quais instrumentos levam marcas.`}
            >
              <Textarea
                className="min-h-20"
                value={form.scopeDescription}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    scopeDescription: event.target.value,
                  }))
                }
              />
            </Field>

            <MarkSupplyFields
              kind={form.kind}
              value={form.markSupply}
              onChange={(markSupply) =>
                setForm((current) => ({ ...current, markSupply }))
              }
            />

            <Field label={t`Observações`}>
              <Textarea
                className="min-h-16"
                value={form.notes}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    notes: event.target.value,
                  }))
                }
              />
            </Field>
          </DialogPanel>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={save.isPending}
            >
              {t`Cancelar`}
            </Button>
            <Button type="submit" loading={save.isPending}>
              {t`Salvar`}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  )
}

function SourceAnchor({ title, url }: { title: string; url: string | null }) {
  if (!url) return <span>{title}</span>
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer noopener"
      className="inline-flex items-center gap-1 text-link hover:underline"
    >
      {title}
      <ExternalLinkIcon aria-hidden className="size-3" />
    </a>
  )
}

function IntervalRules({ country }: { country: string | null }) {
  const presets = LEGAL_INSTRUMENT_CATEGORIES.flatMap((category) =>
    legalIntervalPresetsFor(country, category),
  )
  if (presets.length === 0) {
    return (
      <SettingsEmpty
        title={t`Sem regras cadastradas para este país`}
        description={t`Informe a periodicidade em cada instrumento, com a referência do regulamento.`}
      />
    )
  }
  return (
    <RowList aria-label={t`Regras de periodicidade`}>
      {presets.map((preset) => (
        <SettingsRow
          key={preset.id}
          title={legalPresetLabel(preset.id)}
          badges={
            preset.confidence === 'high' ? null : (
              <StatusBadge tone="warning">
                {t`Confirme com a autoridade`}
              </StatusBadge>
            )
          }
          subtitle={
            <SourceAnchor title={preset.source.title} url={preset.source.url} />
          }
        />
      ))}
    </RowList>
  )
}

function ApprovalLookups({ country }: { country: string | null }) {
  const kinds = modelApprovalKindsForCountry(country).filter(
    (kind) => MODEL_APPROVAL_REGISTRY[kind].lookups.length > 0,
  )
  return (
    <RowList aria-label={t`Onde consultar aprovações de modelo`}>
      {kinds.map((kind) => {
        const info = MODEL_APPROVAL_REGISTRY[kind]
        return (
          <SettingsRow
            key={kind}
            title={modelApprovalKindName(kind, info.localName)}
            subtitle={
              <span className="flex flex-wrap gap-x-4 gap-y-1">
                {info.lookups.map((lookup) => (
                  <SourceAnchor
                    key={lookup.title}
                    title={lookup.title}
                    url={lookup.url}
                  />
                ))}
              </span>
            }
          />
        )
      })}
    </RowList>
  )
}

export function LegalMetrologySettingsPage() {
  const queryClient = useQueryClient()
  const { country } = useLabCountry()
  const authorizations = useLegalMetrologyAuthorizationsData()
  const [dialog, setDialog] = useState<{
    key: number
    editing: LegalMetrologyAuthorization | null
  } | null>(null)
  const [deleteTarget, setDeleteTarget] =
    useState<LegalMetrologyAuthorization | null>(null)
  const countryName = countryDisplayName(country)

  const remove = useMutation({
    mutationFn: (id: number) =>
      calibraApi.legalMetrologyAuthorizations.delete({ params: { id } }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: settingsKeys.legalMetrologyAuthorizations,
      })
      setDeleteTarget(null)
      toast.success(t`Autorização removida`)
    },
    onError: () => toast.error(t`Não foi possível remover a autorização`),
  })

  function openDialog(editing: LegalMetrologyAuthorization | null) {
    setDialog({ key: Date.now(), editing })
  }

  const rows = authorizations.data ?? []
  const addButton = (
    <Button variant="outline" onClick={() => openDialog(null)}>
      <PlusIcon />
      {t`Adicionar autorização`}
    </Button>
  )

  return (
    <SettingsPage
      title={i18n._(PAGE_TITLE)}
      description={i18n._(PAGE_DESCRIPTION)}
    >
      <div className="flex flex-col">
        <SettingsSection
          id="autorizacoes"
          title={t`Autorizações`}
          description={t`O número, quem emitiu, até quando vale e o que o laboratório pode fazer: verificar, reparar ou selar.`}
        >
          {authorizations.isLoading ? (
            <Skeleton className="h-24 w-full rounded-xl" />
          ) : authorizations.error && !authorizations.data ? (
            <SettingsLoadError
              error={authorizations.error}
              what={t`as autorizações`}
              onRetry={() => void authorizations.refetch()}
              retrying={authorizations.isRefetching}
            />
          ) : rows.length === 0 ? (
            <SettingsEmpty
              title={t`Nenhuma autorização`}
              description={t`Cadastre a autorização que o laboratório tem no país (${countryName}) para verificar, reparar ou selar instrumentos regulamentados.`}
              actions={addButton}
            />
          ) : (
            <>
              <RowList aria-label={t`Autorizações de metrologia legal`}>
                {rows.map((row) => {
                  const kind = kindOf(row.kind)
                  const info = legalMetrologyAuthorizationKindInfo(kind)
                  const name = authorizationKindName(kind, info.localName)
                  const covers =
                    row.instrumentCategories.length === 0
                      ? t`Todos os instrumentos`
                      : row.instrumentCategories
                          .map(legalInstrumentCategoryLabel)
                          .join(', ')
                  const details = [row.authority, row.region, covers].filter(
                    (item) => item !== null && item !== '',
                  )
                  return (
                    <SettingsRow
                      key={row.id}
                      title={
                        <span>
                          {name} <span className="font-mono">{row.number}</span>
                        </span>
                      }
                      badges={
                        <>
                          <ValidityBadge row={row} />
                          {row.capabilities.map((capability) =>
                            capability === 'verify' ||
                            capability === 'repair' ||
                            capability === 'seal' ? (
                              <Badge key={capability} variant="outline">
                                {capabilityLabel(capability)}
                              </Badge>
                            ) : null,
                          )}
                        </>
                      }
                      subtitle={details.join(' · ')}
                      actions={
                        <>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => openDialog(row)}
                          >
                            {t`Editar`}
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={t`Remover ${name}`}
                            onClick={() => setDeleteTarget(row)}
                          >
                            <Trash2Icon className="text-destructive-foreground" />
                          </Button>
                        </>
                      }
                    />
                  )
                })}
              </RowList>
              <div>{addButton}</div>
            </>
          )}
        </SettingsSection>

        <SettingsSection
          id="periodicidade"
          title={t`Periodicidade legal: ${countryName}`}
          description={t`O instrumento recebe a regra como sugestão, com a fonte; a data só muda quando alguém a aplica. Regras marcadas pedem confirmação com a autoridade.`}
        >
          <IntervalRules country={country} />
        </SettingsSection>

        <SettingsSection
          id="aprovacao-de-modelo"
          title={t`Aprovação de modelo`}
          description={t`Nenhum desses registros pode ser lido automaticamente: anote no instrumento o número e o link do certificado.`}
        >
          <ApprovalLookups country={country} />
        </SettingsSection>
      </div>

      {dialog ? (
        <AuthorizationDialog
          key={dialog.key}
          open
          onOpenChange={(next) => {
            if (!next) setDialog(null)
          }}
          country={country}
          editing={dialog.editing}
        />
      ) : null}

      <ConfirmActionDialog
        open={deleteTarget !== null}
        onOpenChange={(next) => {
          if (!next) setDeleteTarget(null)
        }}
        title={t`Remover a autorização?`}
        description={t`Ela deixa de aparecer nos lembretes do laboratório. O histórico guarda o registro.`}
        confirmLabel={t`Remover`}
        destructive
        pending={remove.isPending}
        onConfirm={() => {
          if (deleteTarget) remove.mutate(deleteTarget.id)
        }}
      />
    </SettingsPage>
  )
}

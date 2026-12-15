import { i18n } from '@lingui/core'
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
import { Button } from '@calibra-facil/ui/button'
import { Checkbox } from '@calibra-facil/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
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
  legalPresetLabel,
  modelApprovalKindName,
  sealIdentifiersLabel,
} from '@/shared/legal-metrology/labels'
import { calibraApi } from '@/utils/api'

import { settingsKeys } from './keys'
import {
  authorizationFormFrom,
  changeAuthorizationKind,
  emptyAuthorizationForm,
  parseAuthorizationForm,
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
      return <Badge variant="outline">{t`Sem data de fim`}</Badge>
    case 'expired':
      return <Badge variant="error">{t`Vencida em ${until}`}</Badge>
    case 'renew_now': {
      const renewBy = validity.renewBy
        ? formatCalendarDate(validity.renewBy)
        : until
      return <Badge variant="warning">{t`Renovar até ${renewBy}`}</Badge>
    }
    case 'valid':
      return <Badge variant="outline">{t`Válida até ${until}`}</Badge>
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
      <DialogContent className="sm:max-w-xl">
        <form
          className="flex flex-col gap-4"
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

          <div className="flex max-h-[60vh] flex-col gap-5 overflow-y-auto px-0.5">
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

            <Field
              label={t`Escopo`}
              description={t`Tipos de instrumento e capacidades cobertos, um por linha.`}
            >
              <Textarea
                className="min-h-20"
                value={form.instrumentCategories}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    instrumentCategories: event.target.value,
                  }))
                }
              />
            </Field>

            <Field
              label={sealIdentifiersLabel(info.sealIdentifiers)}
              description={t`Números ou séries em uso, um por linha.`}
            >
              <Textarea
                className="min-h-20 font-mono"
                value={form.sealIdentifiers}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    sealIdentifiers: event.target.value,
                  }))
                }
              />
            </Field>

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
          </div>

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
      </DialogContent>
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
              <Badge variant="warning">{t`Confirme com a autoridade`}</Badge>
            )
          }
          subtitle={
            <SourceAnchor
              title={preset.source.title}
              url={preset.source.url}
            />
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
                  const details = [
                    row.authority,
                    row.region,
                    row.instrumentCategories.join(', '),
                  ].filter((item) => item !== null && item !== '')
                  return (
                    <SettingsRow
                      key={row.id}
                      title={
                        <span>
                          {name}{' '}
                          <span className="font-mono">{row.number}</span>
                        </span>
                      }
                      badges={
                        <>
                          <ValidityBadge row={row} />
                          {row.capabilities.map((capability) =>
                            capability === 'verify' ||
                            capability === 'repair' ||
                            capability === 'seal' ? (
                              <Badge key={capability} variant="secondary">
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
                            variant="ghost"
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

import { i18n } from '@lingui/core'
import { t } from '@lingui/core/macro'
import {
  useMutation,
  useQueryClient,
  type UseQueryResult,
} from '@tanstack/react-query'
import { CheckIcon } from 'lucide-react'
import { useState } from 'react'
import type {
  ServiceFiscalCodeRow,
  ServiceFiscalCodesResponse,
} from '@calibra-facil/contracts'
import {
  NFSE_ISS_RETENTIONS,
  NFSE_ISS_RETENTION_LABELS,
  NFSE_SERVICE_WITHOUT_CODES_MESSAGE,
} from '@calibra-facil/schemas'
import { translateUiText } from '@calibra-facil/shared/ui-text'
import { Alert, AlertDescription } from '@calibra-facil/ui/alert'
import { Badge } from '@calibra-facil/ui/badge'
import { Button } from '@calibra-facil/ui/button'
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from '@calibra-facil/ui/collapsible'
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
import { toast } from '@calibra-facil/ui/toast-facade'

import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import { calibraApi } from '@/utils/api'

import {
  RowList,
  SettingsEmpty,
  SettingsLoadError,
  SettingsRow,
  SettingsSection,
} from '../settings-page'
import {
  applyServiceCodeSuggestion,
  fiscalGuideUrl,
  serviceCodeSuggestions,
} from './code-suggestions'
import {
  formatNationalTaxCode,
  formatNbsCode,
  formatRateBps,
  parseServiceCodeForm,
  serviceCodeFormFrom,
  type FormErrors,
  type ServiceCodeForm,
} from './forms'
import { ServiceIbsCbsFields } from './ibs-cbs-fields'
import { LegalReferenceHint } from './legal-reference-hint'
import { nfseSettingsKeys } from './queries'

function codeSummary(code: NonNullable<ServiceFiscalCodeRow['code']>) {
  const nationalCode = formatNationalTaxCode(code.nationalTaxCode)
  const parts = [t`Tributação nacional ${nationalCode}`]
  if (code.municipalTaxCode) {
    const municipalCode = code.municipalTaxCode
    parts.push(t`municipal ${municipalCode}`)
  }
  if (code.nbsCode) {
    const nbs = formatNbsCode(code.nbsCode)
    parts.push(t`NBS ${nbs}`)
  }
  if (code.issRateBps !== null) {
    const rate = formatRateBps(code.issRateBps)
    parts.push(t`ISS ${rate}`)
  }
  parts.push(NFSE_ISS_RETENTION_LABELS[code.issRetention])
  return parts.join(' · ')
}

export function ServiceFiscalCodesSection({
  unitId,
  query,
  canSave,
}: {
  unitId: number
  query: UseQueryResult<ServiceFiscalCodesResponse>
  canSave: boolean
}) {
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState<ServiceFiscalCodeRow | null>(null)
  const [removing, setRemoving] = useState<ServiceFiscalCodeRow | null>(null)

  const invalidate = () =>
    queryClient.invalidateQueries({
      queryKey: nfseSettingsKeys.serviceCodes(unitId),
    })

  const removeMutation = useMutation({
    mutationFn: (serviceId: number) =>
      calibraApi.nfse.removeServiceCode({ params: { serviceId } }),
    onSuccess: () => {
      void invalidate()
      setRemoving(null)
      toast.success(t`Códigos fiscais removidos`)
    },
  })

  const rows = query.data?.data ?? []
  const missing = rows.filter((row) => row.isActive && row.code === null).length

  return (
    <SettingsSection
      id="codigos-fiscais"
      title={t`Códigos fiscais dos serviços`}
      description={t`O código de tributação nacional, o NBS, a alíquota e a retenção do ISS de cada serviço, como o contador definiu.`}
    >
      {missing > 0 ? (
        <Alert variant="warning">
          <AlertDescription>
            {translateUiText(NFSE_SERVICE_WITHOUT_CODES_MESSAGE)}
          </AlertDescription>
        </Alert>
      ) : null}

      {query.isLoading ? (
        <Skeleton className="h-32 w-full" />
      ) : query.error ? (
        <SettingsLoadError
          error={query.error}
          what={t`os códigos fiscais dos serviços`}
          onRetry={() => void query.refetch()}
          retrying={query.isRefetching}
        />
      ) : rows.length === 0 ? (
        <SettingsEmpty
          title={t`Nenhum serviço cadastrado`}
          description={t`Cadastre os serviços da unidade para informar os códigos fiscais de cada um.`}
        />
      ) : (
        <RowList aria-label={t`Códigos fiscais dos serviços`}>
          {rows.map((row) => (
            <SettingsRow
              key={row.serviceId}
              data-testid={`service-fiscal-code-${row.serviceId}`}
              title={row.serviceName}
              badges={
                <>
                  {row.code === null ? (
                    <Badge variant="warning">{t`Sem códigos fiscais`}</Badge>
                  ) : null}
                  {row.isActive ? null : (
                    <Badge variant="outline">{t`Inativo`}</Badge>
                  )}
                </>
              }
              subtitle={
                row.code === null
                  ? t`Não pode ser faturado em NFS-e`
                  : codeSummary(row.code)
              }
              actions={
                canSave ? (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setEditing(row)}
                    >
                      {row.code === null ? t`Informar códigos` : t`Editar`}
                    </Button>
                    {row.code === null ? null : (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setRemoving(row)}
                      >
                        {t`Remover`}
                      </Button>
                    )}
                  </>
                ) : null
              }
            />
          ))}
        </RowList>
      )}

      <Dialog
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null)
        }}
      >
        {editing ? (
          <ServiceCodeDialog
            key={editing.serviceId}
            row={editing}
            onSaved={() => {
              void invalidate()
              setEditing(null)
            }}
            onCancel={() => setEditing(null)}
          />
        ) : null}
      </Dialog>

      <ConfirmActionDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open && !removeMutation.isPending) {
            setRemoving(null)
            removeMutation.reset()
          }
        }}
        destructive
        pending={removeMutation.isPending}
        title={t`Remover os códigos fiscais deste serviço?`}
        description={t`Sem códigos fiscais, o serviço deixa de poder ser faturado em NFS-e até que sejam informados de novo.`}
        confirmLabel={t`Remover códigos`}
        error={removeMutation.error?.message}
        onConfirm={() => {
          if (removing) removeMutation.mutate(removing.serviceId)
        }}
      />
    </SettingsSection>
  )
}

function ServiceCodeDialog({
  row,
  onSaved,
  onCancel,
}: {
  row: ServiceFiscalCodeRow
  onSaved: () => void
  onCancel: () => void
}) {
  const [form, setForm] = useState<ServiceCodeForm>(() =>
    serviceCodeFormFrom(row.code),
  )
  const [errors, setErrors] = useState<FormErrors<ServiceCodeForm>>({})
  const [appliedId, setAppliedId] = useState<string | null>(null)
  const serviceName = row.serviceName

  const saveMutation = useMutation({
    mutationFn: () => {
      const parsed = parseServiceCodeForm(form)
      if (!parsed.ok) {
        setErrors(parsed.errors)
        throw new Error(t`Revise os campos destacados`)
      }
      return calibraApi.nfse.saveServiceCode({
        params: { serviceId: row.serviceId },
        body: parsed.payload,
      })
    },
    onSuccess: () => {
      toast.success(t`Códigos fiscais salvos`)
      onSaved()
    },
  })
  const frozen = saveMutation.isPending

  const set = <K extends keyof ServiceCodeForm>(
    key: K,
    value: ServiceCodeForm[K],
  ) => {
    setForm((previous) => ({ ...previous, [key]: value }))
    setErrors((previous) => ({ ...previous, [key]: undefined }))
    if (key === 'nationalTaxCode' || key === 'nbsCode') setAppliedId(null)
  }

  return (
    <DialogContent>
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          if (!frozen) saveMutation.mutate()
        }}
      >
        <DialogHeader>
          <DialogTitle>{t`Códigos fiscais de ${serviceName}`}</DialogTitle>
          <DialogDescription>
            {t`Preencha com os códigos confirmados pelo contador do laboratório para este serviço neste município. Nenhum código vem preenchido, e o sistema não confere a classificação.`}
          </DialogDescription>
        </DialogHeader>

        <Collapsible>
          <CollapsibleTrigger
            render={<Button type="button" variant="outline" size="sm" />}
          >
            {t`Sugestões para laboratórios de calibração`}
          </CollapsibleTrigger>
          <CollapsiblePanel>
            <div className="flex flex-col gap-3 pt-3">
              <p className="text-muted-foreground text-sm">
                {t`São os enquadramentos mais comuns, com a fonte de cada um. Usar uma sugestão só preenche o código nacional, o NBS e os campos de IBS e CBS neste formulário: confira com o contador e com o município antes de salvar. Não é orientação tributária.`}{' '}
                <a
                  className="underline"
                  href={fiscalGuideUrl(i18n.locale)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t`Ler o guia fiscal`}
                </a>
              </p>
              <ul className="flex flex-col gap-3">
                {serviceCodeSuggestions().map((suggestion) => {
                  const nationalCode = formatNationalTaxCode(
                    suggestion.nationalTaxCode,
                  )
                  const nbsCode = formatNbsCode(suggestion.nbsCode)
                  const activity = suggestion.ibsCbs.simplesActivityCode
                  const atLab = suggestion.ibsCbs.operationAtLab
                  const onSite = suggestion.ibsCbs.operationOnSite
                  const classification = `${suggestion.ibsCbs.cst} / ${suggestion.ibsCbs.classCode}`
                  return (
                    <li
                      key={suggestion.id}
                      className="flex items-start justify-between gap-3 rounded-md border p-3"
                      data-testid={`code-suggestion-${suggestion.id}`}
                    >
                      <div className="flex min-w-0 flex-col gap-1">
                        <span className="text-sm font-medium">
                          {suggestion.title}
                        </span>
                        <span className="font-mono text-sm tabular-nums">
                          {t`${nationalCode} · NBS ${nbsCode}`}
                        </span>
                        <span className="text-muted-foreground text-xs">
                          {suggestion.basis}{' '}
                          <LegalReferenceHint id={suggestion.reference} />
                        </span>
                        <span className="font-mono text-sm tabular-nums">
                          {t`IBS e CBS · atividade ${activity} · ${atLab} / ${onSite} · ${classification}`}
                        </span>
                        <span className="text-muted-foreground text-xs">
                          {suggestion.ibsCbs.basis}{' '}
                          <LegalReferenceHint
                            id={suggestion.ibsCbs.reference}
                          />
                        </span>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={frozen}
                        aria-pressed={appliedId === suggestion.id}
                        onClick={() => {
                          setAppliedId(suggestion.id)
                          setForm((previous) =>
                            applyServiceCodeSuggestion(previous, suggestion),
                          )
                          setErrors((previous) => ({
                            ...previous,
                            nationalTaxCode: undefined,
                            nbsCode: undefined,
                            simplesActivityCode: undefined,
                            ibsCbsOperationAtLab: undefined,
                            ibsCbsOperationOnSite: undefined,
                            ibsCbsCst: undefined,
                            ibsCbsClassCode: undefined,
                          }))
                        }}
                      >
                        {appliedId === suggestion.id ? (
                          <>
                            <CheckIcon />
                            {t`Aplicada`}
                          </>
                        ) : (
                          t`Usar`
                        )}
                      </Button>
                    </li>
                  )
                })}
              </ul>
              <p className="text-muted-foreground text-xs">
                {t`Locação de instrumentos não tem ISS e usa um código próprio (99.04.01), que este sistema ainda não emite: emita pelo emissor nacional e vincule a nota.`}
              </p>
            </div>
          </CollapsiblePanel>
        </Collapsible>

        <Field
          label={t`Código de tributação nacional`}
          description={t`6 dígitos: o item e o subitem da lista nacional de serviços mais o desdobro nacional (ex.: 17.09.01).`}
          error={errors.nationalTaxCode}
        >
          <Input
            className="font-mono tabular-nums"
            value={form.nationalTaxCode}
            readOnly={frozen}
            onChange={(event) => set('nationalTaxCode', event.target.value)}
          />
        </Field>
        <Field
          label={t`Código de tributação municipal`}
          description={t`3 dígitos, quando o município exige um código complementar.`}
          error={errors.municipalTaxCode}
        >
          <Input
            className="font-mono tabular-nums"
            value={form.municipalTaxCode}
            readOnly={frozen}
            onChange={(event) => set('municipalTaxCode', event.target.value)}
          />
        </Field>
        <Field
          label={t`Código NBS`}
          description={t`9 dígitos (ex.: 1.1404.42.00). Obrigatório: a nota que declara IBS e CBS exige o NBS.`}
          error={errors.nbsCode}
        >
          <Input
            className="font-mono tabular-nums"
            value={form.nbsCode}
            readOnly={frozen}
            onChange={(event) => set('nbsCode', event.target.value)}
          />
        </Field>
        <Field
          label={t`Alíquota do ISS (%)`}
          description={
            <>
              {t`Em branco para optante do Simples Nacional que apura o ISS no regime: a nota não destaca a alíquota. Com retenção pelo tomador, informe a alíquota efetiva de ISS do mês anterior ao do serviço e atualize-a todo mês: sem ela na nota, o tomador retém 5%.`}{' '}
              <LegalReferenceHint id="simples-retention-rate" />
            </>
          }
          error={errors.issRatePercent}
        >
          <Input
            className="tabular-nums"
            inputMode="decimal"
            value={form.issRatePercent}
            readOnly={frozen}
            onChange={(event) => set('issRatePercent', event.target.value)}
          />
        </Field>
        <Field
          label={t`Retenção do ISS`}
          description={
            <>
              {t`Para calibração, manutenção, assistência técnica e treinamento o ISS é devido no município do laboratório, também quando o serviço é feito no cliente. O tomador só retém quando fica nesse mesmo município e a lei municipal o torna responsável; fora disso o sistema nacional recusa a nota.`}{' '}
              <LegalReferenceHint id="iss-place" />
            </>
          }
          error={errors.issRetention}
        >
          <Select
            value={form.issRetention === '' ? null : form.issRetention}
            readOnly={frozen}
            onValueChange={(value) => {
              const next = NFSE_ISS_RETENTIONS.find(
                (retention) => retention === value,
              )
              if (next) set('issRetention', next)
            }}
          >
            <SelectTrigger aria-label={t`Retenção do ISS`}>
              {form.issRetention === ''
                ? t`Escolha…`
                : NFSE_ISS_RETENTION_LABELS[form.issRetention]}
            </SelectTrigger>
            <SelectContent>
              {NFSE_ISS_RETENTIONS.map((retention) => (
                <SelectItem key={retention} value={retention}>
                  {NFSE_ISS_RETENTION_LABELS[retention]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <ServiceIbsCbsFields
          form={form}
          errors={errors}
          readOnly={frozen}
          set={set}
        />

        {saveMutation.error ? (
          <Alert variant="error">
            <AlertDescription>{saveMutation.error.message}</AlertDescription>
          </Alert>
        ) : null}

        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            disabled={frozen}
            onClick={onCancel}
          >
            {t`Cancelar`}
          </Button>
          <Button type="submit" loading={frozen}>
            {t`Salvar códigos`}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}

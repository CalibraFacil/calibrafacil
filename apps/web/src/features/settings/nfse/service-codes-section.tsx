import { t } from '@lingui/core/macro'
import {
  useMutation,
  useQueryClient,
  type UseQueryResult,
} from '@tanstack/react-query'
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
  formatNationalTaxCode,
  formatNbsCode,
  formatRateBps,
  parseServiceCodeForm,
  serviceCodeFormFrom,
  type FormErrors,
  type ServiceCodeForm,
} from './forms'
import { nfseSettingsKeys } from './queries'

/** One line describing the codes of a service, as the list shows them. */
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

/**
 * The fiscal codes of the unit's services. A service without codes says so and
 * cannot be invoiced: nothing here suggests a code.
 */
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
      title={t`Códigos fiscais dos serviços`}
      description={t`O código de tributação nacional (item da LC 116), o NBS, a alíquota e a retenção do ISS de cada serviço, como o contador definiu.`}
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
            {t`Preencha com os códigos que o contador do laboratório indicou para este serviço neste município. O sistema não sugere nem confere a classificação.`}
          </DialogDescription>
        </DialogHeader>

        <Field
          label={t`Código de tributação nacional`}
          description={t`6 dígitos: item e subitem da LC 116 mais o desdobro nacional (ex.: 17.09.01).`}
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
          description={t`9 dígitos (ex.: 1.1404.42.00). Exigido com os campos de IBS e CBS.`}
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
          description={t`Em branco para optante do Simples Nacional que apura o ISS no regime: a nota não destaca a alíquota.`}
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
        <Field label={t`Retenção do ISS`} error={errors.issRetention}>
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

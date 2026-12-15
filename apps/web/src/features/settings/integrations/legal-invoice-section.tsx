import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { t } from '@lingui/core/macro'
import { SaveIcon } from 'lucide-react'
import type {
  EInvoiceConnectionDto,
  LegalInvoiceOptionsDto,
} from '@calibra-facil/contracts/einvoice-delivery'
import {
  FATTURE_IN_CLOUD_PAYMENT_METHODS,
  isLegalInvoiceProvider,
  type FattureInCloudPaymentMethod,
  type LegalInvoiceConnectionConfig,
} from '@calibra-facil/shared/einvoice-delivery'
import { Alert, AlertDescription } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { Field } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { Switch } from '@calibra-facil/ui/switch'
import { toast } from '@calibra-facil/ui/toast-facade'

import { einvoiceDeliveryKeys } from '@/features/finance/einvoice-delivery/queries'
import { einvoiceDeliveryApi } from '@/utils/einvoice-delivery-api'

import {
  legalCodeLabel,
  legalMappingRows,
  legalMissingSettings,
  withLegalCode,
} from './legal-invoice-model'
import { SectionTitle } from './shared'

const NONE = '__none__'

type Option = { id: string; name: string }

function OptionSelect({
  label,
  description,
  value,
  options,
  placeholder,
  onChange,
}: {
  label: string
  description?: string
  value: string | null
  options: readonly Option[]
  placeholder: string
  onChange: (value: string | null) => void
}) {
  const selected = options.find((option) => option.id === value)
  return (
    <Field label={label} description={description}>
      <Select
        value={value ?? NONE}
        onValueChange={(next) =>
          onChange(typeof next === 'string' && next !== NONE ? next : null)
        }
      >
        <SelectTrigger aria-label={label}>
          <span className="truncate">
            {selected?.name ?? value ?? placeholder}
          </span>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE}>{placeholder}</SelectItem>
          {options.map((option) => (
            <SelectItem key={option.id} value={option.id}>
              {option.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  )
}

function SwitchRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string
  description: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="flex items-start gap-3 py-1">
      <Switch checked={checked} onCheckedChange={onChange} className="mt-0.5" />
      <span className="flex flex-col gap-0.5">
        <span className="font-medium text-sm">{label}</span>
        <span className="text-pretty text-muted-foreground text-xs">
          {description}
        </span>
      </span>
    </label>
  )
}

function paymentMethodLabel(code: FattureInCloudPaymentMethod): string {
  switch (code) {
    case 'MP01':
      return t`MP01 · Dinheiro`
    case 'MP02':
      return t`MP02 · Cheque`
    case 'MP05':
      return t`MP05 · Transferência bancária`
    case 'MP08':
      return t`MP08 · Cartão`
    case 'MP12':
      return t`MP12 · RIBA`
    case 'MP19':
      return t`MP19 · Débito direto SEPA`
    case 'MP23':
      return t`MP23 · PagoPA`
  }
}

function CompanySelect({
  config,
  options,
  onChange,
}: {
  config: LegalInvoiceConnectionConfig
  options: LegalInvoiceOptionsDto
  onChange: (config: LegalInvoiceConnectionConfig) => void
}) {
  if (config.provider === 'holded' || options.companies.length < 2) return null
  return (
    <OptionSelect
      label={t`Empresa no emissor`}
      description={t`Trocar de empresa esquece os clientes já ligados nesta conexão.`}
      value={config.companyId}
      options={options.companies}
      placeholder={t`Escolha a empresa`}
      onChange={(companyId) =>
        companyId ? onChange({ ...config, companyId }) : undefined
      }
    />
  )
}

function ProviderSettings({
  config,
  options,
  onChange,
}: {
  config: LegalInvoiceConnectionConfig
  options: LegalInvoiceOptionsDto
  onChange: (config: LegalInvoiceConnectionConfig) => void
}) {
  if (config.provider === 'fatture_in_cloud') {
    return (
      <>
        <div className="grid gap-4 @2xl:grid-cols-2">
          <CompanySelect
            config={config}
            options={options}
            onChange={onChange}
          />
          <Field
            label={t`Forma de pagamento na fatura`}
            description={t`O código de pagamento que a fatura eletrônica leva.`}
          >
            <Select
              value={config.paymentMethod}
              onValueChange={(value) => {
                const code = FATTURE_IN_CLOUD_PAYMENT_METHODS.find(
                  (entry) => entry === value,
                )
                if (code) onChange({ ...config, paymentMethod: code })
              }}
            >
              <SelectTrigger aria-label={t`Forma de pagamento na fatura`}>
                {paymentMethodLabel(config.paymentMethod)}
              </SelectTrigger>
              <SelectContent>
                {FATTURE_IN_CLOUD_PAYMENT_METHODS.map((code) => (
                  <SelectItem key={code} value={code}>
                    {paymentMethodLabel(code)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
        <div className="flex flex-col gap-2">
          <SwitchRow
            label={t`Transmitir ao SdI ao emitir`}
            description={t`Desligado, a fatura fica no Fatture in Cloud para alguém conferir e transmitir de lá.`}
            checked={config.sendToSdi}
            onChange={(sendToSdi) => onChange({ ...config, sendToSdi })}
          />
          <SwitchRow
            label={t`Split payment (scissione dei pagamenti) para órgãos públicos`}
            description={t`O órgão público recolhe o IVA direto ao fisco; a fatura cobra só o valor sem IVA.`}
            checked={config.splitPayment}
            onChange={(splitPayment) => onChange({ ...config, splitPayment })}
          />
          <SwitchRow
            label={t`Imposto de selo (bollo) nas faturas sem IVA`}
            description={t`Soma 2 € às faturas para clientes na Itália sem IVA acima de 77,47 €. Confirme com o contador.`}
            checked={config.stampDuty}
            onChange={(stampDuty) => onChange({ ...config, stampDuty })}
          />
        </div>
      </>
    )
  }
  if (config.provider === 'moloni') {
    return (
      <>
        <div className="grid gap-4 @2xl:grid-cols-2">
          <CompanySelect
            config={config}
            options={options}
            onChange={onChange}
          />
          <OptionSelect
            label={t`Série das faturas`}
            value={config.invoiceSetId}
            options={options.invoiceSeries}
            placeholder={t`Escolha a série`}
            onChange={(invoiceSetId) => onChange({ ...config, invoiceSetId })}
          />
          <OptionSelect
            label={t`Série das notas de crédito`}
            value={config.creditNoteSetId}
            options={options.creditNoteSeries}
            placeholder={t`Escolha a série`}
            onChange={(creditNoteSetId) =>
              onChange({ ...config, creditNoteSetId })
            }
          />
          <Field
            label={t`Referência do artigo de serviço`}
            description={t`O artigo do Moloni usado em cada linha. O CalibraFácil procura pela referência ao salvar.`}
          >
            <Input
              value={config.productReference ?? ''}
              maxLength={60}
              onChange={(event) =>
                onChange({
                  ...config,
                  productReference: event.target.value || null,
                })
              }
            />
          </Field>
          <OptionSelect
            label={t`Prazo de vencimento`}
            value={config.maturityDateId}
            options={options.maturityDates}
            placeholder={t`Escolha o prazo`}
            onChange={(maturityDateId) =>
              onChange({ ...config, maturityDateId })
            }
          />
          <OptionSelect
            label={t`Meio de pagamento dos clientes novos`}
            value={config.paymentMethodId}
            options={options.paymentMethods}
            placeholder={t`Escolha o meio`}
            onChange={(paymentMethodId) =>
              onChange({ ...config, paymentMethodId })
            }
          />
        </div>
        <SwitchRow
          label={t`Emitir fechado`}
          description={t`Fechado, o Moloni dá o número, o ATCUD e o QR e comunica a fatura à AT conforme a configuração da empresa. Desligado, fica como rascunho para fechar no Moloni.`}
          checked={config.closeDocuments}
          onChange={(closeDocuments) => onChange({ ...config, closeDocuments })}
        />
      </>
    )
  }
  return (
    <>
      <div className="grid gap-4 @2xl:grid-cols-2">
        <OptionSelect
          label={t`Série das faturas`}
          description={t`Sem série, o Holded usa a série padrão da conta.`}
          value={config.invoiceSeriesId}
          options={options.invoiceSeries}
          placeholder={t`Série padrão`}
          onChange={(invoiceSeriesId) =>
            onChange({ ...config, invoiceSeriesId })
          }
        />
        <OptionSelect
          label={t`Série das retificativas`}
          value={config.creditNoteSeriesId}
          options={options.creditNoteSeries}
          placeholder={t`Série padrão`}
          onChange={(creditNoteSeriesId) =>
            onChange({ ...config, creditNoteSeriesId })
          }
        />
      </div>
      <SwitchRow
        label={t`Aprovar ao emitir`}
        description={t`Aprovada, a fatura recebe o número da série e entra no registro do VERI*FACTU ou do TicketBAI que o Holded mantém. Desligado, fica como rascunho no Holded.`}
        checked={config.approveDocuments}
        onChange={(approveDocuments) =>
          onChange({ ...config, approveDocuments })
        }
      />
    </>
  )
}

export function LegalInvoiceMappingForm({
  connection,
  onSaved,
}: {
  connection: EInvoiceConnectionDto
  onSaved: () => Promise<void>
}) {
  const initial = connection.config
  const [config, setConfig] = useState<LegalInvoiceConnectionConfig | null>(
    initial.provider === 'fatture_in_cloud' ||
      initial.provider === 'moloni' ||
      initial.provider === 'holded'
      ? initial
      : null,
  )
  const options = useQuery({
    queryKey: einvoiceDeliveryKeys.legalOptions(connection.id),
    queryFn: () =>
      einvoiceDeliveryApi.getLegalInvoiceOptions({
        params: { id: connection.id },
      }),
    enabled:
      connection.status === 'ACTIVE' &&
      isLegalInvoiceProvider(connection.provider),
    staleTime: 5 * 60_000,
  })
  const save = useMutation({
    mutationFn: (next: LegalInvoiceConnectionConfig) =>
      einvoiceDeliveryApi.updateConnection({
        params: { id: connection.id },
        body: { environment: connection.environment, config: next },
      }),
    onSuccess: async () => {
      toast.success(t`Integração salva`)
      await onSaved()
    },
    onError: (failure) => {
      toast.error(failure.message)
    },
  })
  if (!config || connection.status !== 'ACTIVE') return null
  if (options.isPending) return <Skeleton className="h-32 w-full rounded-lg" />
  if (options.isError) {
    return (
      <Alert variant="error">
        <AlertDescription>{options.error.message}</AlertDescription>
      </Alert>
    )
  }
  const data = options.data.data
  const rows = legalMappingRows(config, data.taxKeys)
  const missing = legalMissingSettings(config, data.taxKeys)
  return (
    <div className="space-y-5">
      <SectionTitle
        title={t`Como a fatura legal é emitida`}
        description={t`O emissor dá o número legal e transmite a fatura. Cada imposto do CalibraFácil precisa do código correspondente no emissor; peça ao contador para conferir.`}
      />
      {missing.length > 0 ? (
        <Alert variant="warning">
          <AlertDescription>
            {t`Falta escolher: ${missing.join(', ')}.`}
          </AlertDescription>
        </Alert>
      ) : null}
      <ProviderSettings config={config} options={data} onChange={setConfig} />
      {rows.length > 0 ? (
        <div className="space-y-2">
          <p className="font-medium text-sm">{t`Impostos e isenções`}</p>
          <div className="divide-y rounded-lg border">
            {rows.map((row) => {
              const choices =
                row.kind === 'exemption' ? data.exemptions : data.taxCodes
              const label = `${row.label} · ${legalCodeLabel(row.kind)}`
              return (
                <div
                  key={row.key}
                  className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <span className="text-sm">{row.label}</span>
                  <div className="sm:w-80">
                    <Select
                      value={row.code ?? NONE}
                      onValueChange={(next) =>
                        setConfig(
                          withLegalCode(
                            config,
                            row,
                            typeof next === 'string' && next !== NONE
                              ? next
                              : null,
                          ),
                        )
                      }
                    >
                      <SelectTrigger aria-label={label}>
                        <span className="truncate">
                          {choices.find((choice) => choice.id === row.code)
                            ?.name ??
                            row.code ??
                            legalCodeLabel(row.kind)}
                        </span>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NONE}>{t`Sem código`}</SelectItem>
                        {choices.map((choice) => (
                          <SelectItem key={choice.id} value={choice.id}>
                            {choice.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      ) : null}
      <div className="flex justify-end">
        <Button
          variant="outline"
          loading={save.isPending}
          onClick={() => save.mutate(config)}
        >
          <SaveIcon />
          {t`Salvar configuração`}
        </Button>
      </div>
    </div>
  )
}

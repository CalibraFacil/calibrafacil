import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { t } from '@lingui/core/macro'
import { ExternalLinkIcon, SaveIcon } from 'lucide-react'
import type {
  AccountingOptionsDto,
  EInvoiceConnectionDto,
  OAuthAppStateDto,
} from '@calibra-facil/contracts/einvoice-delivery'
import {
  isLegalInvoiceProvider,
  XERO_INVOICE_STATUSES,
  type OAuthEInvoiceDeliveryProvider,
  type QuickBooksSalesTaxMode,
  type XeroInvoiceStatus,
} from '@calibra-facil/shared/einvoice-delivery'
import { formatInstant } from '@calibra-facil/shared/format'
import { Alert, AlertDescription } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { Field } from '@calibra-facil/ui/field'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { Switch } from '@calibra-facil/ui/switch'
import { toast } from '@calibra-facil/ui/toast-facade'

import { providerName } from '@/features/finance/einvoice-delivery/display'
import { einvoiceDeliveryKeys } from '@/features/finance/einvoice-delivery/queries'
import { einvoiceDeliveryApi } from '@/utils/einvoice-delivery-api'

import {
  mappingRows,
  missingSettings,
  usesAutomatedSalesTax,
  withTaxCode,
  type AccountingConfig,
} from './accounting-model'
import { SectionTitle } from './shared'

const NONE = '__none__'
const RETURN_TO = '/dashboard/settings/integrations'

export function startAccountingConnect(
  provider: OAuthEInvoiceDeliveryProvider,
  unitId: number,
): Promise<void> {
  return einvoiceDeliveryApi
    .startAccountingOAuth({
      params: { provider },
      body: { unitId, returnTo: RETURN_TO },
    })
    .then((result) => {
      window.location.assign(result.data.url)
    })
}

export function AccountingConnect({
  provider,
  unitId,
  app,
  reconnect,
}: {
  provider: OAuthEInvoiceDeliveryProvider
  unitId: number
  app: OAuthAppStateDto | undefined
  reconnect: boolean
}) {
  const [pending, setPending] = useState(false)
  const name = providerName(provider)
  if (!app?.configured) {
    return (
      <Alert variant="info">
        <AlertDescription className="flex flex-col gap-1">
          <span>
            {t`Este servidor ainda não tem o aplicativo do ${name} configurado. Quem administra o servidor registra o aplicativo e informa o endereço de retorno abaixo.`}
          </span>
          {app ? (
            <code className="break-all font-mono text-xs">
              {app.redirectUri}
            </code>
          ) : null}
        </AlertDescription>
      </Alert>
    )
  }
  return (
    <div className="flex flex-col gap-3 rounded-lg bg-muted/40 p-4 ring-1 ring-inset ring-border/60 sm:flex-row sm:items-center sm:justify-between">
      <p className="max-w-xl text-pretty text-muted-foreground text-sm">
        {reconnect
          ? t`Autorize de novo na conta do ${name}. Os mapeamentos ficam se a empresa for a mesma.`
          : isLegalInvoiceProvider(provider)
            ? t`Você entra na conta do ${name}, escolhe a empresa e autoriza o CalibraFácil a emitir nela as faturas e notas de crédito e a ler o número legal, a situação e os arquivos.`
            : t`Você entra na conta do ${name}, escolhe a empresa e autoriza o CalibraFácil a lançar faturas e notas de crédito e a ler os pagamentos.`}
      </p>
      <Button
        loading={pending}
        className="shrink-0"
        onClick={() => {
          setPending(true)
          startAccountingConnect(provider, unitId).catch((error: unknown) => {
            setPending(false)
            toast.error(error instanceof Error ? error.message : String(error))
          })
        }}
      >
        <ExternalLinkIcon />
        {reconnect ? t`Reconectar ${name}` : t`Conectar ${name}`}
      </Button>
    </div>
  )
}

export function AccountingDetails({
  connection,
}: {
  connection: EInvoiceConnectionDto
}) {
  const expires = connection.authorizationExpiresAt
    ? formatInstant(connection.authorizationExpiresAt, 'date')
    : null
  const open = connection.openTransmissions
  const failed = connection.failedTransmissions
  return (
    <dl className="grid gap-x-6 gap-y-2 text-sm @lg:grid-cols-2">
      {connection.accountName ? (
        <div>
          <dt className="text-muted-foreground text-xs">{t`Empresa`}</dt>
          <dd>{connection.accountName}</dd>
        </div>
      ) : null}
      {expires ? (
        <div>
          <dt className="text-muted-foreground text-xs">
            {t`Autorização vale até`}
          </dt>
          <dd className="tabular-nums">{expires}</dd>
        </div>
      ) : null}
      <div>
        <dt className="text-muted-foreground text-xs">
          {isLegalInvoiceProvider(connection.provider)
            ? t`Emissões`
            : t`Lançamentos`}
        </dt>
        <dd>{t`${open} em andamento, ${failed} com falha`}</dd>
      </div>
    </dl>
  )
}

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
  options: readonly { id: string; name: string }[]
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
        <SelectTrigger>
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
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="flex items-center gap-3 py-1 font-medium text-sm">
      <Switch checked={checked} onCheckedChange={onChange} />
      {label}
    </label>
  )
}

function salesTaxLabel(mode: QuickBooksSalesTaxMode): string {
  return mode === 'automated'
    ? t`Imposto automático do QuickBooks`
    : t`Códigos de imposto escolhidos aqui`
}

function invoiceStatusLabel(status: XeroInvoiceStatus): string {
  return status === 'AUTHORISED' ? t`Aprovada` : t`Rascunho`
}

export function AccountingMappingForm({
  connection,
  onSaved,
}: {
  connection: EInvoiceConnectionDto
  onSaved: () => Promise<void>
}) {
  const initial = connection.config
  const [config, setConfig] = useState<AccountingConfig | null>(
    initial.provider === 'quickbooks_online' || initial.provider === 'xero'
      ? initial
      : null,
  )
  const options = useQuery({
    queryKey: einvoiceDeliveryKeys.accountingOptions(connection.id),
    queryFn: () =>
      einvoiceDeliveryApi.getAccountingOptions({
        params: { id: connection.id },
      }),
    enabled: connection.status === 'ACTIVE',
    staleTime: 5 * 60_000,
  })
  const save = useMutation({
    mutationFn: (next: AccountingConfig) =>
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
  if (!config) return null
  if (connection.status !== 'ACTIVE') return null
  if (options.isPending) return <Skeleton className="h-32 w-full rounded-lg" />
  if (options.isError) {
    return (
      <Alert variant="error">
        <AlertDescription>{options.error.message}</AlertDescription>
      </Alert>
    )
  }
  const data: AccountingOptionsDto = options.data.data
  const companyCountry =
    config.provider === 'quickbooks_online'
      ? (data.companyCountry ?? config.companyCountry)
      : null
  const current: AccountingConfig =
    config.provider === 'quickbooks_online'
      ? { ...config, companyCountry }
      : config
  const rows = mappingRows(current, data.taxKeys)
  const missing = missingSettings(current, data.taxKeys)
  return (
    <div className="space-y-5">
      <SectionTitle
        title={t`Como os documentos entram`}
        description={t`Cada imposto do CalibraFácil precisa de um código do provedor. O CalibraFácil não envia um documento com imposto sem código.`}
      />
      {missing.length > 0 ? (
        <Alert variant="warning">
          <AlertDescription>
            {t`Falta escolher: ${missing.join(', ')}.`}
          </AlertDescription>
        </Alert>
      ) : null}
      <div className="grid gap-4 @2xl:grid-cols-2">
        {current.provider === 'quickbooks_online' ? (
          <OptionSelect
            label={t`Item de serviço`}
            description={t`O item do QuickBooks em cada linha; ele leva a conta de receita.`}
            value={current.itemId}
            options={data.items}
            placeholder={t`Escolha um item`}
            onChange={(itemId) => setConfig({ ...current, itemId })}
          />
        ) : (
          <OptionSelect
            label={t`Conta de receita`}
            value={current.accountCode}
            options={data.accounts}
            placeholder={t`Escolha uma conta`}
            onChange={(accountCode) => setConfig({ ...current, accountCode })}
          />
        )}
        {current.provider === 'xero' && current.tenants.length > 1 ? (
          <OptionSelect
            label={t`Organização no Xero`}
            value={current.tenantId}
            options={current.tenants}
            placeholder={t`Escolha a organização`}
            onChange={(tenantId) =>
              tenantId ? setConfig({ ...current, tenantId }) : undefined
            }
          />
        ) : null}
        {current.provider === 'quickbooks_online' && companyCountry === 'US' ? (
          <Field
            label={t`Imposto sobre vendas`}
            description={t`Com o imposto automático, o QuickBooks calcula o valor pelo endereço do cliente; o CalibraFácil só diz se a linha é tributável.`}
          >
            <Select
              value={current.salesTax}
              onValueChange={(value) =>
                setConfig({
                  ...current,
                  salesTax: value === 'codes' ? 'codes' : 'automated',
                })
              }
            >
              <SelectTrigger>{salesTaxLabel(current.salesTax)}</SelectTrigger>
              <SelectContent>
                <SelectItem value="automated">
                  {salesTaxLabel('automated')}
                </SelectItem>
                <SelectItem value="codes">{salesTaxLabel('codes')}</SelectItem>
              </SelectContent>
            </Select>
          </Field>
        ) : null}
        {current.provider === 'xero' ? (
          <Field
            label={t`Situação ao lançar`}
            description={t`Aprovada entra no contas a receber na hora; rascunho espera a revisão no Xero.`}
          >
            <Select
              value={current.invoiceStatus}
              onValueChange={(value) => {
                const status = XERO_INVOICE_STATUSES.find(
                  (entry) => entry === value,
                )
                if (status) setConfig({ ...current, invoiceStatus: status })
              }}
            >
              <SelectTrigger>
                {invoiceStatusLabel(current.invoiceStatus)}
              </SelectTrigger>
              <SelectContent>
                {XERO_INVOICE_STATUSES.map((status) => (
                  <SelectItem key={status} value={status}>
                    {invoiceStatusLabel(status)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        ) : null}
      </div>
      {usesAutomatedSalesTax(current) ? (
        <p className="text-pretty text-muted-foreground text-xs">
          {t`Confira no QuickBooks se o imposto automático está ligado e se o serviço de calibração é tributável em cada estado onde a unidade tem registro.`}
        </p>
      ) : null}
      {rows.length > 0 ? (
        <div className="space-y-2">
          <p className="font-medium text-sm">{t`Códigos de imposto`}</p>
          <div className="divide-y rounded-lg border">
            {rows.map((row) => (
              <div
                key={row.key}
                className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <span className="text-sm">{row.label}</span>
                <div className="sm:w-72">
                  <Select
                    value={row.code ?? NONE}
                    onValueChange={(next) =>
                      setConfig(
                        withTaxCode(
                          current,
                          row.key,
                          typeof next === 'string' && next !== NONE
                            ? next
                            : null,
                        ),
                      )
                    }
                  >
                    <SelectTrigger aria-label={row.label}>
                      <span className="truncate">
                        {data.taxCodes.find((code) => code.id === row.code)
                          ?.name ??
                          row.code ??
                          t`Sem código`}
                      </span>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>{t`Sem código`}</SelectItem>
                      {data.taxCodes.map((code) => (
                        <SelectItem key={code.id} value={code.id}>
                          {code.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
      <div className="flex flex-col gap-1">
        <SwitchRow
          label={t`Anexar o PDF do documento`}
          checked={current.attachPdf}
          onChange={(attachPdf) => setConfig({ ...current, attachPdf })}
        />
        {current.provider === 'xero' ? (
          <SwitchRow
            label={t`Abater a nota de crédito da fatura em aberto`}
            checked={current.allocateCreditNotes}
            onChange={(allocateCreditNotes) =>
              setConfig({ ...current, allocateCreditNotes })
            }
          />
        ) : null}
      </div>
      <div className="flex justify-end">
        <Button
          variant="outline"
          loading={save.isPending}
          onClick={() => save.mutate(current)}
        >
          <SaveIcon />
          {t`Salvar configuração`}
        </Button>
      </div>
    </div>
  )
}

import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import {
  BadgeCheckIcon,
  CopyIcon,
  EllipsisIcon,
  FileArchiveIcon,
  FileCodeIcon,
  KeyRoundIcon,
  LogOutIcon,
  PlugIcon,
  SaveIcon,
} from 'lucide-react'
import type {
  EInvoiceConnectionDto,
  EInvoiceDeliveryOverviewDto,
  OAuthAppStateDto,
} from '@calibra-facil/contracts/einvoice-delivery'
import { INTEGRATION_STATUS } from '@calibra-facil/shared'
import {
  DATEV_CHARTS,
  EINVOICE_DELIVERY_PROVIDER_SPECS,
  type DatevChart,
  type EInvoiceDeliveryChannel,
  type EInvoiceDeliveryProvider,
  isLegalInvoiceProvider,
  isOAuthEInvoiceDeliveryProvider,
} from '@calibra-facil/shared/einvoice-delivery'
import { formatInstant } from '@calibra-facil/shared/format'
import { calendarDateKey } from '@calibra-facil/shared/calendar-date'
import { Alert, AlertDescription } from '@calibra-facil/ui/alert'
import { Badge } from '@calibra-facil/ui/badge'
import { Button } from '@calibra-facil/ui/button'
import { Field } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import {
  Menu,
  MenuItem,
  MenuPopup,
  MenuSeparator,
  MenuTrigger,
} from '@calibra-facil/ui/menu'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { Switch } from '@calibra-facil/ui/switch'
import { toast } from '@calibra-facil/ui/toast-facade'

import {
  channelName,
  providerName,
} from '@/features/finance/einvoice-delivery/display'
import { einvoiceDeliveryKeys } from '@/features/finance/einvoice-delivery/queries'
import { einvoiceDeliveryApi } from '@/utils/einvoice-delivery-api'

import {
  CsdFields,
  CsdSummary,
  KsefFields,
  SwSapienFields,
  ksefDeadlineText,
} from './clearance-fields'
import {
  channelsOf,
  draftFromConnection,
  emptyDraft,
  parseConnectionDraft,
  providersForChannel,
  withChart,
  type ConnectionDraft,
} from './einvoice-model'
import { accountingOAuthMessage } from './accounting-model'
import type { AccountingOAuthOutcome } from './search'
import {
  AccountingConnect,
  AccountingDetails,
  AccountingMappingForm,
  startAccountingConnect,
} from './accounting-section'
import { LegalInvoiceMappingForm } from './legal-invoice-section'
import { LiveDot, SectionTitle } from './shared'

type Unit = EInvoiceDeliveryOverviewDto['units'][number]

const INLINE_FIELDS = new Set([
  'secret',
  'clientId',
  'partyId',
  'legalEntityId',
  'platformName',
  'baseUrl',
  'tokenUrl',
  'consultantNumber',
  'clientNumber',
  'revenueAccounts',
  'nip',
  'rfc',
  'issuerName',
  'expeditionPostalCode',
  'productCode',
  'unitCode',
  'series',
  'csd',
])

function channelDescription(channel: EInvoiceDeliveryChannel): string {
  switch (channel) {
    case 'peppol':
      return t`Envia faturas e notas de crédito em Peppol BIS Billing 3.0 por um provedor de acesso (access point) e acompanha a entrega e a resposta do cliente.`
    case 'fr_platform':
      return t`Entrega faturas e notas de crédito à sua plataforma credenciada, que as transmite ao cliente e faz o e-reporting das vendas ao exterior e a pessoas físicas.`
    case 'lexware_office':
      return t`Lança cada fatura e nota de crédito emitida como lançamento de venda no Lexware Office, com a XRechnung anexada, e traz de volta o pagamento.`
    case 'datev':
      return t`Exporta as faturas e notas de crédito de um período no formato DATEV (Buchungsstapel), com as faturas eletrônicas, para o escritório de contabilidade.`
    case 'quickbooks_online':
      return t`Lança cada fatura e nota de crédito emitida no QuickBooks Online, com o cliente, os códigos de imposto e o PDF, e traz de volta o pagamento.`
    case 'xero':
      return t`Lança cada fatura e nota de crédito emitida no Xero, com o contato, as alíquotas de imposto e o PDF, e traz de volta o pagamento.`
    case 'fatture_in_cloud':
      return t`Na Itália a fatura legal sai de um emissor ligado ao SdI. O Fatture in Cloud emite cada fatura e nota de crédito como fatura eletrônica, transmite ao SdI e devolve o número, os recibos do SdI, o PDF e o XML.`
    case 'moloni':
      return t`Em Portugal a fatura legal sai de um programa certificado pela AT. O Moloni emite cada fatura e nota de crédito com a série, o ATCUD e o QR e devolve o número legal e o PDF.`
    case 'holded':
      return t`Na Espanha a fatura legal sai de um programa de faturação conforme. O Holded emite cada fatura e retificativa com a série, o registro VERI*FACTU ou TicketBAI e devolve o número legal e o PDF.`
    case 'ksef':
      return t`Envia cada fatura e nota de crédito emitida ao KSeF, o sistema nacional de faturas da Polônia, em FA(3), e guarda o número KSeF, o recibo oficial (UPO) e o QR de verificação.`
    case 'cfdi':
      return t`Sela cada fatura e nota de crédito emitida como CFDI 4.0 com o certificado de selo digital da unidade e a timbra num PAC; guarda o folio fiscal e o XML timbrado, cancela com os motivos do SAT e emite o complemento de pagamento.`
  }
}

function secretLabel(provider: EInvoiceDeliveryProvider): string {
  switch (provider) {
    case 'billit':
      return t`Chave de API (ApiKey)`
    case 'storecove':
    case 'lexware_office':
    case 'holded':
      return t`Chave de API`
    case 'pennylane':
      return t`Token de acesso`
    case 'afnor_pa':
      return t`Token ou client secret`
    case 'datev':
    case 'quickbooks_online':
    case 'xero':
    case 'fatture_in_cloud':
    case 'moloni':
      return ''
    case 'ksef':
      return t`Token KSeF`
    case 'sw_sapien':
      return t`Token ou senha do PAC`
  }
}

function secretHelp(provider: EInvoiceDeliveryProvider): string {
  switch (provider) {
    case 'billit':
      return t`Gerada no Billit para a empresa. Use primeiro uma chave do ambiente de teste.`
    case 'storecove':
      return t`Gerada no Storecove. A entidade legal remetente precisa estar aprovada para enviar.`
    case 'pennylane':
      return t`Token da empresa com acesso à API de fluxos (flows:write).`
    case 'afnor_pa':
      return t`Dado pela plataforma ao liberar o acesso à API de fluxos.`
    case 'lexware_office':
      return t`Gerada no Lexware Office, na área Public API, por quem administra a conta.`
    case 'holded':
      return t`Gerada no Holded, na área de desenvolvedores, com permissão para faturas, contatos, impostos, séries e webhooks.`
    case 'datev':
    case 'quickbooks_online':
    case 'xero':
    case 'fatture_in_cloud':
    case 'moloni':
      return ''
    case 'ksef':
      return t`Gerado no KSeF por quem tem acesso à empresa, com a permissão de emitir faturas (InvoiceWrite) e de consultá-las (InvoiceRead). Comece pelo ambiente de teste.`
    case 'sw_sapien':
      return t`O token infinito do painel do PAC, ou a senha do usuário. Comece pelo ambiente de teste.`
  }
}

function useConnectionMutations(onDone: () => Promise<void>) {
  const run = <T,>(fn: () => Promise<T>, success: string) =>
    fn().then(
      async (value) => {
        await onDone()
        toast.success(success)
        return value
      },
      (error: unknown) => {
        toast.error(error instanceof Error ? error.message : String(error))
        throw error
      },
    )
  return { run }
}

export function EInvoiceDeliverySettings({
  oauthOutcome = null,
}: {
  oauthOutcome?: AccountingOAuthOutcome | null
}) {
  const queryClient = useQueryClient()
  const overview = useQuery({
    queryKey: einvoiceDeliveryKeys.connections,
    queryFn: () => einvoiceDeliveryApi.listConnections(),
  })
  const refresh = async () => {
    await queryClient.invalidateQueries({
      queryKey: einvoiceDeliveryKeys.connections,
    })
  }

  if (overview.isPending) return <Skeleton className="h-40 w-full rounded-xl" />
  if (overview.isError) {
    return (
      <Alert variant="error">
        <AlertDescription>{overview.error.message}</AlertDescription>
      </Alert>
    )
  }
  const { data: connections, units, oauthApps } = overview.data
  const offering = units.filter(
    (unit) =>
      unit.providers.length > 0 ||
      connections.some((connection) => connection.unitId === unit.id),
  )
  if (offering.length === 0) return null
  const multiUnit = units.length > 1

  return (
    <section
      id="einvoice-delivery"
      aria-labelledby="einvoice-delivery-title"
      className="flex flex-col gap-4"
    >
      <div className="space-y-1 px-0.5">
        <h2
          id="einvoice-delivery-title"
          className="font-semibold text-base tracking-tight"
        >
          {t`Fatura eletrônica e contabilidade`}
        </h2>
        <p className="text-pretty text-muted-foreground text-sm">
          {t`Cada unidade conecta os canais do país dela. As chaves ficam cifradas e só administradores as trocam.`}
        </p>
      </div>
      {oauthOutcome ? (
        <Alert
          variant={oauthOutcome.result === 'connected' ? 'success' : 'error'}
        >
          <AlertDescription>
            {accountingOAuthMessage(oauthOutcome, providerName)}
          </AlertDescription>
        </Alert>
      ) : null}
      {offering.map((unit) => {
        const unitConnections = connections.filter(
          (connection) => connection.unitId === unit.id,
        )
        const channels = channelsOf(unit.providers)
        for (const connection of unitConnections) {
          if (!channels.includes(connection.channel)) {
            channels.push(connection.channel)
          }
        }
        return (
          <div key={unit.id} className="flex flex-col gap-3">
            {multiUnit ? (
              <p className="px-0.5 font-medium text-muted-foreground text-sm">
                {unit.name}
              </p>
            ) : null}
            {channels.map((channel) => (
              <ChannelCard
                key={`${unit.id}-${channel}`}
                unit={unit}
                channel={channel}
                oauthApps={oauthApps}
                connection={
                  unitConnections.find(
                    (connection) => connection.channel === channel,
                  ) ?? null
                }
                onRefresh={refresh}
              />
            ))}
          </div>
        )
      })}
    </section>
  )
}

function ChannelCard({
  unit,
  channel,
  connection,
  oauthApps,
  onRefresh,
}: {
  unit: Unit
  channel: EInvoiceDeliveryChannel
  connection: EInvoiceConnectionDto | null
  oauthApps: readonly OAuthAppStateDto[]
  onRefresh: () => Promise<void>
}) {
  const [replacing, setReplacing] = useState(false)
  const [webhookToken, setWebhookToken] = useState<string | null>(null)
  const providers = providersForChannel(unit.providers, channel)
  const oauthProvider =
    providers.find(isOAuthEInvoiceDeliveryProvider) ??
    (connection && isOAuthEInvoiceDeliveryProvider(connection.provider)
      ? connection.provider
      : null)
  const connected = connection !== null && connection.status !== 'DISABLED'
  const legal =
    providers.some(isLegalInvoiceProvider) ||
    (connection !== null && isLegalInvoiceProvider(connection.provider))
  const showConnect =
    !connection || connection.status === 'DISABLED' || replacing

  return (
    <section className="overflow-hidden rounded-xl border bg-card">
      <div className="flex flex-wrap items-start justify-between gap-4 px-5 py-5">
        <div className="space-y-1">
          <h3 className="font-semibold text-base tracking-tight">
            {channelName(channel)}
          </h3>
          <p className="max-w-xl text-pretty text-muted-foreground text-sm">
            {channelDescription(channel)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {connection ? (
            <>
              <span className="inline-flex items-center gap-2 font-medium text-xs">
                <LiveDot active={connection.status === 'ACTIVE'} />
                {providerName(connection.provider)}
              </span>
              {connection.environment === 'sandbox' ? (
                <Badge variant="outline">{t`Ambiente de teste`}</Badge>
              ) : null}
              <StatusBadge tone={INTEGRATION_STATUS.tone(connection.status)}>
                {INTEGRATION_STATUS.label(connection.status)}
              </StatusBadge>
              <ConnectionMenu
                connection={connection}
                onReplace={() => {
                  if (oauthProvider) {
                    startAccountingConnect(oauthProvider, unit.id).catch(
                      (error: unknown) =>
                        toast.error(
                          error instanceof Error
                            ? error.message
                            : String(error),
                        ),
                    )
                  } else {
                    setReplacing((open) => !open)
                  }
                }}
                onRefresh={onRefresh}
              />
            </>
          ) : (
            <StatusBadge tone="neutral">{t`Não conectado`}</StatusBadge>
          )}
        </div>
      </div>
      <div className="space-y-5 border-t px-5 py-5">
        {connection?.lastValidationError ? (
          <Alert variant="error">
            <AlertDescription>
              {connection.lastValidationError}
            </AlertDescription>
          </Alert>
        ) : null}
        {oauthProvider ? (
          <>
            {connected && connection ? (
              <AccountingDetails connection={connection} />
            ) : null}
            {!connected || connection?.status === 'ACTION_REQUIRED' ? (
              <AccountingConnect
                provider={oauthProvider}
                unitId={unit.id}
                app={oauthApps.find((app) => app.provider === oauthProvider)}
                reconnect={connection !== null}
              />
            ) : null}
            {connected && connection && legal ? (
              <LegalInvoiceMappingForm
                key={connection.id}
                connection={connection}
                onSaved={onRefresh}
              />
            ) : null}
            {connected && connection && !legal ? (
              <AccountingMappingForm
                key={connection.id}
                connection={connection}
                onSaved={onRefresh}
              />
            ) : null}
          </>
        ) : null}
        {!oauthProvider && connected && connection ? (
          <ConnectionDetails
            connection={connection}
            webhookToken={webhookToken}
          />
        ) : null}
        {connected && connection?.provider === 'sw_sapien' && !replacing ? (
          <CsdSummary connection={connection} onSaved={onRefresh} />
        ) : null}
        {!oauthProvider && showConnect ? (
          <ConnectForm
            unit={unit}
            providers={providers}
            initialProvider={connection?.provider ?? providers[0] ?? null}
            replacing={connection !== null}
            onConnected={async (token) => {
              setReplacing(false)
              setWebhookToken(token)
              await onRefresh()
            }}
          />
        ) : null}
        {!oauthProvider && connected && connection && !replacing && legal ? (
          <LegalInvoiceMappingForm
            key={connection.id}
            connection={connection}
            onSaved={onRefresh}
          />
        ) : null}
        {!oauthProvider && connected && connection && !replacing && !legal ? (
          <ConfigForm connection={connection} onSaved={onRefresh} />
        ) : null}
        {connected &&
        connection?.provider === 'datev' &&
        connection.status === 'ACTIVE' ? (
          <DatevExport connectionId={connection.id} />
        ) : null}
      </div>
    </section>
  )
}

function ConnectionMenu({
  connection,
  onReplace,
  onRefresh,
}: {
  connection: EInvoiceConnectionDto
  onReplace: () => void
  onRefresh: () => Promise<void>
}) {
  const { run } = useConnectionMutations(onRefresh)
  const [busy, setBusy] = useState(false)
  const act = (fn: () => Promise<unknown>, success: string) => {
    setBusy(true)
    run(fn, success)
      .catch(() => undefined)
      .finally(() => setBusy(false))
  }
  const active = connection.status === 'ACTIVE'
  const name = providerName(connection.provider)
  const hasSecret =
    EINVOICE_DELIVERY_PROVIDER_SPECS[connection.provider].hasSecret
  return (
    <Menu>
      <MenuTrigger
        render={
          <Button
            variant="outline"
            size="icon"
            className="size-8"
            aria-label={t`Ações de ${name}`}
          />
        }
      >
        <EllipsisIcon className="size-4" />
      </MenuTrigger>
      <MenuPopup align="end" className="w-56">
        {hasSecret ? (
          <MenuItem
            disabled={busy || connection.status === 'DISABLED'}
            onClick={() =>
              act(
                () =>
                  einvoiceDeliveryApi.testConnection({
                    params: { id: connection.id },
                  }),
                t`Conexão testada`,
              )
            }
          >
            <BadgeCheckIcon />
            {t`Testar conexão`}
          </MenuItem>
        ) : null}
        <MenuItem
          disabled={busy || connection.status === 'ACTION_REQUIRED'}
          onClick={() =>
            act(
              () =>
                einvoiceDeliveryApi.setConnectionEnabled({
                  params: { id: connection.id },
                  body: { enabled: !active },
                }),
              active ? t`Integração desativada` : t`Integração ativada`,
            )
          }
        >
          <PlugIcon />
          {active ? t`Desativar` : t`Ativar`}
        </MenuItem>
        {hasSecret ? (
          <MenuItem onClick={onReplace}>
            <KeyRoundIcon />
            {EINVOICE_DELIVERY_PROVIDER_SPECS[connection.provider].oauth
              ? t`Reconectar`
              : t`Trocar chave`}
          </MenuItem>
        ) : null}
        <MenuSeparator />
        <MenuItem
          variant="destructive"
          disabled={busy}
          onClick={() =>
            act(
              () =>
                einvoiceDeliveryApi.disconnect({
                  params: { id: connection.id },
                }),
              t`Integração desconectada`,
            )
          }
        >
          <LogOutIcon />
          {t`Desconectar`}
        </MenuItem>
      </MenuPopup>
    </Menu>
  )
}

function ConnectionDetails({
  connection,
  webhookToken,
}: {
  connection: EInvoiceConnectionDto
  webhookToken: string | null
}) {
  const validated = connection.lastValidatedAt
    ? formatInstant(connection.lastValidatedAt, 'date-time')
    : null
  const hint = connection.secretHint
  const open = connection.openTransmissions
  const failed = connection.failedTransmissions
  const webhookUrl =
    connection.webhookUrl && webhookToken
      ? `${connection.webhookUrl}/${webhookToken}`
      : null
  return (
    <div className="space-y-3">
      <dl className="grid gap-x-6 gap-y-2 text-sm @lg:grid-cols-2">
        {connection.accountName ? (
          <div>
            <dt className="text-muted-foreground text-xs">{t`Conta`}</dt>
            <dd>{connection.accountName}</dd>
          </div>
        ) : null}
        {hint ? (
          <div>
            <dt className="text-muted-foreground text-xs">{t`Chave`}</dt>
            <dd>
              <Trans>
                terminada em <span className="font-mono">{hint}</span>
              </Trans>
            </dd>
          </div>
        ) : null}
        {validated ? (
          <div>
            <dt className="text-muted-foreground text-xs">{t`Último teste`}</dt>
            <dd className="tabular-nums">{validated}</dd>
          </div>
        ) : null}
        {connection.provider !== 'datev' ? (
          <div>
            <dt className="text-muted-foreground text-xs">{t`Envios`}</dt>
            <dd>{t`${open} em andamento, ${failed} com falha`}</dd>
          </div>
        ) : null}
      </dl>
      {webhookUrl ? (
        <Alert variant="info">
          <AlertDescription className="flex flex-col items-start gap-2">
            <span>
              {t`Cadastre este endereço de webhook no provedor para o status chegar na hora. Ele só aparece agora; para vê-lo de novo, troque a chave.`}
            </span>
            <code className="break-all rounded bg-muted px-2 py-1 font-mono text-xs">
              {webhookUrl}
            </code>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                void navigator.clipboard
                  .writeText(webhookUrl)
                  .then(() => toast.success(t`Endereço copiado`))
              }}
            >
              <CopyIcon />
              {t`Copiar`}
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
      {connection.config.provider === 'ksef' ? (
        <p className="text-pretty text-muted-foreground text-xs">
          {ksefDeadlineText(connection.config.taxpayerSize)}
        </p>
      ) : null}
      {connection.provider === 'lexware_office' ||
      connection.provider === 'datev' ? (
        <p className="flex items-start gap-2 text-pretty text-muted-foreground text-xs">
          <FileCodeIcon className="mt-0.5 size-3.5 shrink-0" />
          {t`Faturas a órgãos públicos alemães seguem como XRechnung pelo portal do órgão: baixe-a no documento, em Baixar fatura eletrônica.`}
        </p>
      ) : null}
    </div>
  )
}

function TextField({
  label,
  description,
  error,
  value,
  onChange,
  type = 'text',
  mono = false,
}: {
  label: string
  description?: string
  error?: string
  value: string
  onChange: (value: string) => void
  type?: 'text' | 'password' | 'url'
  mono?: boolean
}) {
  return (
    <Field label={label} description={description} error={error}>
      <Input
        type={type}
        autoComplete="off"
        spellCheck={false}
        className={mono ? 'font-mono' : undefined}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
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
    <label className="flex items-center gap-3 self-end py-2 font-medium text-sm">
      <Switch checked={checked} onCheckedChange={onChange} />
      {label}
    </label>
  )
}

function ProviderFields({
  draft,
  setDraft,
  error,
  withSecret,
}: {
  draft: ConnectionDraft
  setDraft: (update: (current: ConnectionDraft) => ConnectionDraft) => void
  error: { field: string; message: string } | null
  withSecret: boolean
}) {
  const errorOf = (field: string) =>
    error?.field === field ? error.message : undefined
  const set = (key: keyof ConnectionDraft) => (value: string) =>
    setDraft((current) => ({ ...current, [key]: value }))
  const provider = draft.provider
  const spec = EINVOICE_DELIVERY_PROVIDER_SPECS[provider]
  return (
    <div className="grid gap-4 @2xl:grid-cols-2">
      {provider === 'billit' ? (
        <TextField
          label={t`Party ID`}
          description={t`O número da empresa no Billit.`}
          error={errorOf('partyId')}
          value={draft.partyId}
          onChange={set('partyId')}
          mono
        />
      ) : null}
      {provider === 'storecove' ? (
        <TextField
          label={t`ID da entidade legal`}
          description={t`O legalEntityId da empresa remetente no Storecove.`}
          error={errorOf('legalEntityId')}
          value={draft.legalEntityId}
          onChange={set('legalEntityId')}
          mono
        />
      ) : null}
      {provider === 'afnor_pa' ? (
        <>
          <TextField
            label={t`Nome da plataforma`}
            error={errorOf('platformName')}
            value={draft.platformName}
            onChange={set('platformName')}
          />
          <TextField
            label={t`Endereço da API de fluxos`}
            description={t`O endereço base da API XP Z12-013 da plataforma, terminando em /v1.`}
            error={errorOf('baseUrl')}
            value={draft.baseUrl}
            onChange={set('baseUrl')}
            type="url"
            mono
          />
          <Field label={t`Autenticação`}>
            <Select
              value={draft.authMode}
              onValueChange={(value) =>
                setDraft((current) => ({
                  ...current,
                  authMode:
                    value === 'client_credentials'
                      ? 'client_credentials'
                      : 'token',
                }))
              }
            >
              <SelectTrigger>
                {draft.authMode === 'token'
                  ? t`Token de acesso`
                  : t`OAuth (client credentials)`}
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="token">{t`Token de acesso`}</SelectItem>
                <SelectItem value="client_credentials">
                  {t`OAuth (client credentials)`}
                </SelectItem>
              </SelectContent>
            </Select>
          </Field>
          {draft.authMode === 'client_credentials' ? (
            <TextField
              label={t`Endereço do token`}
              error={errorOf('tokenUrl')}
              value={draft.tokenUrl}
              onChange={set('tokenUrl')}
              type="url"
              mono
            />
          ) : null}
        </>
      ) : null}
      {provider === 'datev' ? (
        <DatevFields draft={draft} setDraft={setDraft} error={error} />
      ) : null}
      {provider === 'ksef' ? (
        <KsefFields draft={draft} setDraft={setDraft} errorOf={errorOf} />
      ) : null}
      {provider === 'sw_sapien' ? (
        <SwSapienFields
          draft={draft}
          setDraft={setDraft}
          errorOf={errorOf}
          withSecret={withSecret}
        />
      ) : null}
      {provider === 'lexware_office' ? (
        <SwitchRow
          label={t`Anexar a XRechnung ao lançamento`}
          checked={draft.attachEInvoice}
          onChange={(checked) =>
            setDraft((current) => ({ ...current, attachEInvoice: checked }))
          }
        />
      ) : null}
      {spec.hasSandbox ? (
        <Field label={t`Ambiente`}>
          <Select
            value={draft.environment}
            onValueChange={(value) =>
              setDraft((current) => ({
                ...current,
                environment: value === 'production' ? 'production' : 'sandbox',
              }))
            }
          >
            <SelectTrigger>
              {draft.environment === 'sandbox'
                ? t`Teste (sandbox)`
                : t`Produção`}
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="sandbox">{t`Teste (sandbox)`}</SelectItem>
              <SelectItem value="production">{t`Produção`}</SelectItem>
            </SelectContent>
          </Select>
        </Field>
      ) : null}
      {withSecret && spec.hasSecret ? (
        <>
          {provider === 'afnor_pa' &&
          draft.authMode === 'client_credentials' ? (
            <TextField
              label={t`Client ID`}
              error={errorOf('clientId')}
              value={draft.clientId}
              onChange={set('clientId')}
              mono
            />
          ) : null}
          <TextField
            label={secretLabel(provider)}
            description={secretHelp(provider)}
            error={errorOf('secret')}
            value={draft.secret}
            onChange={set('secret')}
            type="password"
            mono
          />
        </>
      ) : null}
    </div>
  )
}

function DatevFields({
  draft,
  setDraft,
  error,
}: {
  draft: ConnectionDraft
  setDraft: (update: (current: ConnectionDraft) => ConnectionDraft) => void
  error: { field: string; message: string } | null
}) {
  const errorOf = (field: string) =>
    error?.field === field ? error.message : undefined
  const set = (key: keyof ConnectionDraft) => (value: string) =>
    setDraft((current) => ({ ...current, [key]: value }))
  return (
    <>
      <TextField
        label={t`Número do consultor (Beraternummer)`}
        error={errorOf('consultantNumber')}
        value={draft.consultantNumber}
        onChange={set('consultantNumber')}
        mono
      />
      <TextField
        label={t`Número do cliente (Mandantennummer)`}
        error={errorOf('clientNumber')}
        value={draft.clientNumber}
        onChange={set('clientNumber')}
        mono
      />
      <Field label={t`Plano de contas`}>
        <Select
          value={draft.chart}
          onValueChange={(value) => {
            const chart = DATEV_CHARTS.find((entry) => entry === value)
            if (chart) setDraft((current) => withChart(current, chart))
          }}
        >
          <SelectTrigger>{draft.chart}</SelectTrigger>
          <SelectContent>
            {DATEV_CHARTS.map((chart: DatevChart) => (
              <SelectItem key={chart} value={chart}>
                {chart}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <TextField
        label={t`Início do exercício (mês, 1 a 12)`}
        value={draft.fiscalYearStartMonth}
        onChange={set('fiscalYearStartMonth')}
        mono
      />
      <TextField
        label={t`Tamanho das contas contábeis`}
        value={draft.accountLength}
        onChange={set('accountLength')}
        mono
      />
      <TextField
        label={t`Conta de clientes`}
        description={t`Uma conta coletiva de devedores; o escritório de contabilidade a desdobra se quiser.`}
        value={draft.debtorAccount}
        onChange={set('debtorAccount')}
        mono
      />
      <TextField
        label={t`Receita com imposto normal`}
        error={errorOf('revenueAccounts')}
        value={draft.revenueDomestic}
        onChange={set('revenueDomestic')}
        mono
      />
      <TextField
        label={t`Receita com alíquota reduzida`}
        value={draft.revenueReducedRate}
        onChange={set('revenueReducedRate')}
        mono
      />
      <TextField
        label={t`Receita com autoliquidação na UE`}
        value={draft.revenueReverseCharge}
        onChange={set('revenueReverseCharge')}
        mono
      />
      <TextField
        label={t`Receita de serviços fora da UE`}
        value={draft.revenueExport}
        onChange={set('revenueExport')}
        mono
      />
      <TextField
        label={t`Receita isenta`}
        value={draft.revenueExempt}
        onChange={set('revenueExempt')}
        mono
      />
      <SwitchRow
        label={t`Incluir as faturas eletrônicas no arquivo`}
        checked={draft.includeEInvoices}
        onChange={(checked) =>
          setDraft((current) => ({ ...current, includeEInvoices: checked }))
        }
      />
    </>
  )
}

function ConnectForm({
  unit,
  providers,
  initialProvider,
  replacing,
  onConnected,
}: {
  unit: Unit
  providers: readonly EInvoiceDeliveryProvider[]
  initialProvider: EInvoiceDeliveryProvider | null
  replacing: boolean
  onConnected: (webhookToken: string | null) => Promise<void>
}) {
  const [draft, setDraftState] = useState<ConnectionDraft | null>(
    initialProvider ? emptyDraft(initialProvider) : null,
  )
  const [error, setError] = useState<{ field: string; message: string } | null>(
    null,
  )
  const connect = useMutation({
    mutationFn: (input: Parameters<typeof einvoiceDeliveryApi.connect>[0]) =>
      einvoiceDeliveryApi.connect(input),
    onSuccess: async (result) => {
      toast.success(t`Integração conectada`)
      await onConnected(result.webhookToken)
    },
    onError: (failure) => {
      toast.error(failure.message)
    },
  })
  if (!draft) return null
  const setDraft = (update: (current: ConnectionDraft) => ConnectionDraft) =>
    setDraftState((current) => (current ? update(current) : current))
  const submit = () => {
    const parsed = parseConnectionDraft(draft, unit.id, {
      requireSecret: true,
      requireCsd: !replacing,
    })
    if (!parsed.ok) {
      setError({ field: parsed.field, message: parsed.message })
      return
    }
    setError(null)
    connect.mutate({ body: parsed.value })
  }
  return (
    <div className="space-y-4 rounded-lg bg-muted/40 p-4 ring-1 ring-inset ring-border/60">
      <SectionTitle
        title={replacing ? t`Nova chave` : t`Conectar`}
        description={t`O CalibraFácil testa a chave no provedor antes de salvar.`}
      />
      {providers.length > 1 ? (
        <Field label={t`Provedor`}>
          <Select
            value={draft.provider}
            onValueChange={(value) => {
              const next = providers.find((provider) => provider === value)
              if (next) setDraftState(emptyDraft(next))
            }}
          >
            <SelectTrigger>{providerName(draft.provider)}</SelectTrigger>
            <SelectContent>
              {providers.map((provider) => (
                <SelectItem key={provider} value={provider}>
                  {providerName(provider)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      ) : null}
      <ProviderFields
        draft={draft}
        setDraft={setDraft}
        error={error}
        withSecret
      />
      {draft.provider === 'sw_sapien' ? (
        <CsdFields
          csd={draft.csd}
          error={error?.field === 'csd' ? error.message : undefined}
          onChange={(update) =>
            setDraft((current) => ({ ...current, csd: update(current.csd) }))
          }
        />
      ) : null}
      {error && !INLINE_FIELDS.has(error.field) ? (
        <Alert variant="error">
          <AlertDescription>{error.message}</AlertDescription>
        </Alert>
      ) : null}
      <div className="flex justify-end">
        <Button onClick={submit} loading={connect.isPending}>
          <PlugIcon />
          {replacing ? t`Salvar e testar` : t`Conectar`}
        </Button>
      </div>
    </div>
  )
}

function ConfigForm({
  connection,
  onSaved,
}: {
  connection: EInvoiceConnectionDto
  onSaved: () => Promise<void>
}) {
  const [draft, setDraftState] = useState<ConnectionDraft>(() =>
    draftFromConnection(connection),
  )
  const [error, setError] = useState<{ field: string; message: string } | null>(
    null,
  )
  const lexware = connection.provider === 'lexware_office'
  const categories = useQuery({
    queryKey: einvoiceDeliveryKeys.lexwareCategories(connection.id),
    queryFn: () =>
      einvoiceDeliveryApi.listLexwareCategories({
        params: { id: connection.id },
      }),
    enabled: lexware && connection.status === 'ACTIVE',
    staleTime: 5 * 60_000,
  })
  const save = useMutation({
    mutationFn: (
      input: Parameters<typeof einvoiceDeliveryApi.updateConnection>[0],
    ) => einvoiceDeliveryApi.updateConnection(input),
    onSuccess: async () => {
      toast.success(t`Integração salva`)
      await onSaved()
    },
    onError: (failure) => {
      toast.error(failure.message)
    },
  })
  const editable = connection.provider !== 'pennylane'
  if (!editable) return null
  const setDraft = (update: (current: ConnectionDraft) => ConnectionDraft) =>
    setDraftState(update)
  const submit = () => {
    const parsed = parseConnectionDraft(draft, connection.unitId, {
      requireSecret: false,
    })
    if (!parsed.ok) {
      setError({ field: parsed.field, message: parsed.message })
      return
    }
    setError(null)
    save.mutate({
      params: { id: connection.id },
      body: {
        environment: parsed.value.environment,
        config: parsed.value.config,
      },
    })
  }
  const options = categories.data?.data ?? []
  return (
    <div className="space-y-4">
      <SectionTitle title={t`Configuração`} />
      <ProviderFields
        draft={draft}
        setDraft={setDraft}
        error={error}
        withSecret={false}
      />
      {lexware ? (
        <div className="grid gap-4 @2xl:grid-cols-2">
          <CategorySelect
            label={t`Serviços no país`}
            value={draft.categoryDomestic}
            options={options}
            onChange={(value) =>
              setDraft((current) => ({ ...current, categoryDomestic: value }))
            }
          />
          <CategorySelect
            label={t`Autoliquidação (cliente na UE)`}
            value={draft.categoryReverseCharge}
            options={options}
            allowEmpty
            onChange={(value) =>
              setDraft((current) => ({
                ...current,
                categoryReverseCharge: value,
              }))
            }
          />
          <CategorySelect
            label={t`Serviços fora da UE`}
            value={draft.categoryExport}
            options={options}
            onChange={(value) =>
              setDraft((current) => ({ ...current, categoryExport: value }))
            }
          />
          <CategorySelect
            label={t`Isento`}
            value={draft.categoryExempt}
            options={options}
            allowEmpty
            onChange={(value) =>
              setDraft((current) => ({ ...current, categoryExempt: value }))
            }
          />
        </div>
      ) : null}
      <div className="flex justify-end">
        <Button variant="outline" onClick={submit} loading={save.isPending}>
          <SaveIcon />
          {t`Salvar configuração`}
        </Button>
      </div>
    </div>
  )
}

function CategorySelect({
  label,
  value,
  options,
  allowEmpty = false,
  onChange,
}: {
  label: string
  value: string
  options: readonly { id: string; name: string; groupName: string | null }[]
  allowEmpty?: boolean
  onChange: (value: string) => void
}) {
  const selected = options.find((option) => option.id === value)
  const none = '__none__'
  return (
    <Field label={label}>
      <Select
        value={value || none}
        onValueChange={(next) =>
          onChange(typeof next === 'string' && next !== none ? next : '')
        }
      >
        <SelectTrigger>
          <span className="truncate">
            {selected?.name ?? (value ? value : t`Sem categoria`)}
          </span>
        </SelectTrigger>
        <SelectContent>
          {allowEmpty ? (
            <SelectItem value={none}>{t`Sem categoria`}</SelectItem>
          ) : null}
          {options.map((option) => (
            <SelectItem key={option.id} value={option.id}>
              {option.groupName
                ? `${option.groupName} · ${option.name}`
                : option.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  )
}

function firstOfMonth(today: string): string {
  return `${today.slice(0, 8)}01`
}

function DatevExport({ connectionId }: { connectionId: string }) {
  const today = calendarDateKey(new Date())
  const [range, setRange] = useState({ from: firstOfMonth(today), to: today })
  const download = useMutation({
    mutationFn: () => einvoiceDeliveryApi.getDatevExport(connectionId, range),
    onSuccess: ({ blob, fileName }) => {
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = fileName
      anchor.click()
      URL.revokeObjectURL(url)
      toast.success(t`Exportação DATEV gerada`)
    },
    onError: (failure) => {
      toast.error(failure.message)
    },
  })
  return (
    <div className="space-y-3 rounded-lg bg-muted/40 p-4 ring-1 ring-inset ring-border/60">
      <SectionTitle
        icon={FileArchiveIcon}
        title={t`Exportar período`}
        description={t`Um arquivo ZIP com o Buchungsstapel (CSV) e as faturas eletrônicas emitidas no período. Um período não atravessa o exercício.`}
      />
      <div className="grid gap-4 @lg:grid-cols-[1fr_1fr_auto] @lg:items-end">
        <Field label={t`De`}>
          <Input
            type="date"
            value={range.from}
            onChange={(event) =>
              setRange((current) => ({ ...current, from: event.target.value }))
            }
          />
        </Field>
        <Field label={t`Até`}>
          <Input
            type="date"
            value={range.to}
            onChange={(event) =>
              setRange((current) => ({ ...current, to: event.target.value }))
            }
          />
        </Field>
        <Button onClick={() => download.mutate()} loading={download.isPending}>
          <FileArchiveIcon />
          {t`Baixar exportação`}
        </Button>
      </div>
    </div>
  )
}

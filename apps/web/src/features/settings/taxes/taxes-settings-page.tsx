import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { t } from '@lingui/core/macro'
import { Trash2Icon } from 'lucide-react'

import type { TaxSettingsDto } from '@calibra-facil/contracts'
import { subdivisionsFor } from '@calibra-facil/shared/country'
import {
  allowedTaxTypes,
  type LegalMentionKey,
  type TaxType,
} from '@calibra-facil/shared/tax'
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
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { Switch } from '@calibra-facil/ui/switch'
import { Textarea } from '@calibra-facil/ui/textarea'
import { toast } from '@calibra-facil/ui/toast-facade'

import { useIsLabManager } from '@/hooks/use-current-role'
import { useLabCountry } from '@/hooks/use-lab-country'
import { countryDisplayName } from '@/shared/country/country-options'
import { calibraApi } from '@/utils/api'
import { financeKeys } from '@/features/finance/keys'
import { einvoiceFormatName } from '@/features/finance/einvoice-display'

import {
  RowList,
  SettingsEmpty,
  SettingsFormCard,
  SettingsFormRow,
  SettingsLoadError,
  SettingsPage,
  SettingsRow,
  SettingsSection,
} from '../settings-page'
import {
  emptyTaxRegistrationForm,
  needsSubdivision,
  parseTaxRegistrationForm,
  taxCountries,
  type TaxRegistrationForm,
} from './taxes-model'

const taxSettingsKey = financeKeys.taxSettings
const ALL_REGIONS = 'all'

function taxTypeLabel(taxType: TaxType): string {
  if (taxType === 'US_SALES_TAX') return t`Imposto sobre vendas (EUA)`
  if (taxType === 'VAT') return t`IVA (VAT)`
  return taxType
}

function mentionLabel(key: LegalMentionKey): string {
  switch (key) {
    case 'reverse_charge':
      return t`Autoliquidação pelo cliente (outro país da UE)`
    case 'outside_scope':
      return t`Cliente empresa fora da UE ou do Reino Unido`
    case 'zero_rated_export':
      return t`Alíquota zero de exportação`
    case 'fr_late_payment':
      return t`Multa por atraso e indenização de cobrança`
    case 'fr_no_early_payment_discount':
      return t`Desconto por pagamento antecipado`
    case 'fr_operation_category':
      return t`Categoria da operação`
  }
}

function regionLabel(country: string, subdivision: string | null): string {
  const countryName = countryDisplayName(country)
  if (!subdivision) return countryName
  const region =
    subdivisionsFor(country).find((entry) => entry.code === subdivision)
      ?.name ?? subdivision
  return `${region}, ${countryName}`
}

export function TaxesSettingsPage() {
  const canManage = useIsLabManager()
  const { country } = useLabCountry()
  const title = t`Impostos`
  const description = t`Os registros fiscais do laboratório e os textos legais que vão nos documentos de cobrança.`

  if ((country ?? 'BR') === 'BR') {
    return (
      <SettingsPage title={title} description={description}>
        <SettingsEmpty
          title={t`No Brasil, os impostos vão na NFS-e`}
          description={t`O ISS e o IBS/CBS são informados na NFS-e. O documento de cobrança não leva linhas de imposto.`}
        />
      </SettingsPage>
    )
  }

  return (
    <SettingsPage title={title} description={description}>
      <TaxSettingsBody canManage={canManage} />
    </SettingsPage>
  )
}

function TaxSettingsBody({ canManage }: { canManage: boolean }) {
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: taxSettingsKey,
    queryFn: () => calibraApi.finance.getTaxSettings(),
  })
  const onSaved = (settings: { data: TaxSettingsDto }, message: string) => {
    queryClient.setQueryData(taxSettingsKey, settings)
    void queryClient.invalidateQueries({ queryKey: financeKeys.documents })
    toast.success(message)
  }
  const onError = (error: Error) => toast.error(error.message)

  const create = useMutation({
    mutationFn: (
      body: Parameters<
        typeof calibraApi.finance.createTaxRegistration
      >[0]['body'],
    ) => calibraApi.finance.createTaxRegistration({ body }),
    onSuccess: (settings) => onSaved(settings, t`Registro fiscal adicionado`),
    onError,
  })
  const update = useMutation({
    mutationFn: (input: {
      id: number
      body: Parameters<
        typeof calibraApi.finance.updateTaxRegistration
      >[0]['body']
    }) =>
      calibraApi.finance.updateTaxRegistration({
        params: { id: input.id },
        body: input.body,
      }),
    onSuccess: (settings) => onSaved(settings, t`Registro fiscal atualizado`),
    onError,
  })
  const remove = useMutation({
    mutationFn: (id: number) =>
      calibraApi.finance.deleteTaxRegistration({ params: { id } }),
    onSuccess: (settings) => onSaved(settings, t`Registro fiscal removido`),
    onError,
  })
  const saveEInvoice = useMutation({
    mutationFn: (
      body: Parameters<
        typeof calibraApi.finance.updateEInvoiceSettings
      >[0]['body'],
    ) => calibraApi.finance.updateEInvoiceSettings({ body }),
    onSuccess: (settings) =>
      onSaved(settings, t`Dados da fatura eletrônica salvos`),
    onError,
  })
  const saveMentions = useMutation({
    mutationFn: (mentions: Partial<Record<LegalMentionKey, string>>) =>
      calibraApi.finance.updateBillingMentions({ body: { mentions } }),
    onSuccess: (settings) => onSaved(settings, t`Menções legais salvas`),
    onError,
  })

  if (query.isError) {
    return (
      <SettingsLoadError
        error={query.error}
        what={t`os impostos`}
        onRetry={() => void query.refetch()}
        retrying={query.isRefetching}
      />
    )
  }
  if (!query.data) {
    return (
      <div className="flex flex-col gap-3" aria-busy="true">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    )
  }
  const settings = query.data.data

  return (
    <>
      <SettingsSection
        id="registros"
        title={t`Registros fiscais`}
        description={t`Onde o laboratório cobra imposto. Os números aparecem no PDF; as alíquotas por estado e o "calibração é tributável aqui?" decidem o imposto padrão de cada documento.`}
      >
        {settings.country === 'US' ? (
          <Alert variant="info">
            <AlertDescription>
              {t`Não há cálculo automático do imposto sobre vendas por endereço: informe a alíquota de cada estado onde o laboratório está registrado. A integração com um serviço de cálculo de impostos fica para uma próxima etapa.`}
            </AlertDescription>
          </Alert>
        ) : null}
        {settings.registrations.length === 0 ? (
          <SettingsEmpty
            titleAs="h3"
            title={t`Nenhum registro fiscal`}
            description={t`Sem registros, o documento usa só o imposto nacional do país do laboratório.`}
          />
        ) : (
          <RowList data-testid="tax-registrations">
            {settings.registrations.map((registration) => {
              const taxName = taxTypeLabel(registration.taxType)
              const rate = registration.ratePercent
              return (
                <SettingsRow
                  key={registration.id}
                  title={`${taxName} · ${regionLabel(registration.country, registration.subdivision)}`}
                  badges={
                    registration.appliesToCalibration ? (
                      <StatusBadge tone="ok">{t`Calibração tributável`}</StatusBadge>
                    ) : (
                      <StatusBadge tone="neutral">{t`Calibração não tributável`}</StatusBadge>
                    )
                  }
                  subtitle={[
                    registration.registrationNumber ?? t`Sem número`,
                    rate ? t`Alíquota ${rate}%` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  actions={
                    canManage ? (
                      <>
                        <Switch
                          aria-label={t`Calibração tributável em ${taxName}`}
                          checked={registration.appliesToCalibration}
                          disabled={update.isPending}
                          onCheckedChange={(checked) =>
                            update.mutate({
                              id: registration.id,
                              body: {
                                country: registration.country,
                                subdivision: registration.subdivision,
                                taxType: registration.taxType,
                                registrationNumber:
                                  registration.registrationNumber,
                                ratePercent: registration.ratePercent,
                                appliesToCalibration: checked,
                              },
                            })
                          }
                        />
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={t`Remover registro`}
                          disabled={remove.isPending}
                          onClick={() => remove.mutate(registration.id)}
                        >
                          <Trash2Icon />
                        </Button>
                      </>
                    ) : null
                  }
                />
              )
            })}
          </RowList>
        )}
        {canManage ? (
          <NewRegistrationForm
            key={settings.registrations.length}
            labCountry={settings.country}
            pending={create.isPending}
            onSubmit={(payload) => create.mutate(payload)}
          />
        ) : null}
      </SettingsSection>

      {settings.einvoice.formats.length > 0 ? (
        <EInvoiceSection
          key={[
            settings.einvoice.paymentIban,
            settings.einvoice.paymentBic,
            settings.einvoice.paymentAccountName,
            settings.einvoice.einvoiceEndpoint,
          ].join('|')}
          einvoice={settings.einvoice}
          canManage={canManage}
          pending={saveEInvoice.isPending}
          onSave={(body) => saveEInvoice.mutate(body)}
        />
      ) : null}

      {settings.mentions.length > 0 ? (
        <MentionsSection
          key={settings.mentions.map((mention) => mention.text ?? '').join('|')}
          mentions={settings.mentions}
          canManage={canManage}
          pending={saveMentions.isPending}
          onSave={(mentions) => saveMentions.mutate(mentions)}
        />
      ) : null}
    </>
  )
}

function NewRegistrationForm({
  labCountry,
  pending,
  onSubmit,
}: {
  labCountry: string
  pending: boolean
  onSubmit: (
    payload: Parameters<
      typeof calibraApi.finance.createTaxRegistration
    >[0]['body'],
  ) => void
}) {
  const [form, setForm] = useState<TaxRegistrationForm>(() =>
    emptyTaxRegistrationForm(labCountry),
  )
  const [error, setError] = useState<string | null>(null)
  const regions = subdivisionsFor(form.country)
  const types = allowedTaxTypes(form.country)
  const regionName =
    regions.find((region) => region.code === form.subdivision)?.name ??
    t`Todo o país`

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        const parsed = parseTaxRegistrationForm(form)
        if (!parsed.ok) {
          setError(parsed.error)
          return
        }
        setError(null)
        onSubmit(parsed.payload)
      }}
    >
      <SettingsFormCard>
        <SettingsFormRow columns={3}>
          <Field label={t`País`}>
            <Select
              value={form.country}
              onValueChange={(value) =>
                value ? setForm(emptyTaxRegistrationForm(value)) : undefined
              }
            >
              <SelectTrigger>{countryDisplayName(form.country)}</SelectTrigger>
              <SelectContent>
                {taxCountries().map((code) => (
                  <SelectItem key={code} value={code}>
                    {countryDisplayName(code)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label={t`Imposto`}>
            <Select
              value={form.taxType}
              onValueChange={(value) => {
                const next = types.find((type) => type === value)
                if (next) setForm((current) => ({ ...current, taxType: next }))
              }}
            >
              <SelectTrigger>
                {form.taxType ? (
                  taxTypeLabel(form.taxType)
                ) : (
                  <span className="text-muted-foreground">{t`Escolha o imposto`}</span>
                )}
              </SelectTrigger>
              <SelectContent>
                {types.map((type) => (
                  <SelectItem key={type} value={type}>
                    {taxTypeLabel(type)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field
            label={t`Estado ou província`}
            description={needsSubdivision(form) ? undefined : t`Opcional`}
          >
            <Select
              value={form.subdivision || ALL_REGIONS}
              onValueChange={(value) =>
                setForm((current) => ({
                  ...current,
                  subdivision: !value || value === ALL_REGIONS ? '' : value,
                }))
              }
            >
              <SelectTrigger disabled={regions.length === 0}>
                {regionName}
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_REGIONS}>{t`Todo o país`}</SelectItem>
                {regions.map((region) => (
                  <SelectItem key={region.code} value={region.code}>
                    {region.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </SettingsFormRow>
        <SettingsFormRow columns={3}>
          <Field label={t`Número do registro`}>
            <Input
              value={form.registrationNumber}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  registrationNumber: event.target.value,
                }))
              }
            />
          </Field>
          <Field
            label={t`Alíquota (%)`}
            description={t`Vazio usa a alíquota padrão do país ou da província.`}
          >
            <Input
              inputMode="decimal"
              value={form.ratePercent}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  ratePercent: event.target.value,
                }))
              }
            />
          </Field>
          <Field label={t`Calibração é tributável aqui?`}>
            <div className="flex min-h-9 items-center">
              <Switch
                aria-label={t`Calibração é tributável aqui?`}
                checked={form.appliesToCalibration}
                onCheckedChange={(checked) =>
                  setForm((current) => ({
                    ...current,
                    appliesToCalibration: checked,
                  }))
                }
              />
            </div>
          </Field>
        </SettingsFormRow>
        {error ? <p className="text-destructive text-sm">{error}</p> : null}
        <div>
          <Button type="submit" loading={pending}>
            {t`Adicionar registro`}
          </Button>
        </div>
      </SettingsFormCard>
    </form>
  )
}

function MentionsSection({
  mentions,
  canManage,
  pending,
  onSave,
}: {
  mentions: TaxSettingsDto['mentions']
  canManage: boolean
  pending: boolean
  onSave: (mentions: Partial<Record<LegalMentionKey, string>>) => void
}) {
  const [texts, setTexts] = useState<Partial<Record<LegalMentionKey, string>>>(
    () =>
      Object.fromEntries(
        mentions.map((mention) => [mention.key, mention.text ?? '']),
      ),
  )
  const dirty = mentions.some(
    (mention) => (texts[mention.key] ?? '') !== (mention.text ?? ''),
  )
  return (
    <SettingsSection
      id="mencoes"
      title={t`Menções legais`}
      description={t`Os textos que o país exige no documento. Em branco, vale o texto padrão mostrado; o texto fica congelado em cada documento emitido.`}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          onSave(texts)
        }}
      >
        <SettingsFormCard>
          {mentions.map((mention) => (
            <Field key={mention.key} label={mentionLabel(mention.key)}>
              <Textarea
                value={texts[mention.key] ?? ''}
                placeholder={mention.defaultText}
                disabled={!canManage}
                onChange={(event) =>
                  setTexts((current) => ({
                    ...current,
                    [mention.key]: event.target.value,
                  }))
                }
              />
            </Field>
          ))}
          {canManage ? (
            <div>
              <Button type="submit" loading={pending} disabled={!dirty}>
                {t`Salvar menções`}
              </Button>
            </div>
          ) : null}
        </SettingsFormCard>
      </form>
    </SettingsSection>
  )
}

function EInvoiceSection({
  einvoice,
  canManage,
  pending,
  onSave,
}: {
  einvoice: TaxSettingsDto['einvoice']
  canManage: boolean
  pending: boolean
  onSave: (
    body: Parameters<
      typeof calibraApi.finance.updateEInvoiceSettings
    >[0]['body'],
  ) => void
}) {
  const [form, setForm] = useState({
    paymentIban: einvoice.paymentIban ?? '',
    paymentBic: einvoice.paymentBic ?? '',
    paymentAccountName: einvoice.paymentAccountName ?? '',
    einvoiceEndpoint: einvoice.einvoiceEndpoint ?? '',
  })
  const dirty =
    form.paymentIban !== (einvoice.paymentIban ?? '') ||
    form.paymentBic !== (einvoice.paymentBic ?? '') ||
    form.paymentAccountName !== (einvoice.paymentAccountName ?? '') ||
    form.einvoiceEndpoint !== (einvoice.einvoiceEndpoint ?? '')
  const formats = einvoice.formats.map(einvoiceFormatName).join(', ')
  const set =
    (key: keyof typeof form) => (event: { target: { value: string } }) =>
      setForm((current) => ({ ...current, [key]: event.target.value }))
  return (
    <SettingsSection
      id="fatura-eletronica"
      title={t`Fatura eletrônica`}
      description={t`Os dados que a fatura eletrônica leva além do documento: a conta para pagamento e, se precisar, o endereço Peppol. Formatos deste país: ${formats}.`}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          onSave({
            paymentIban: form.paymentIban.trim() || null,
            paymentBic: form.paymentBic.trim() || null,
            paymentAccountName: form.paymentAccountName.trim() || null,
            einvoiceEndpoint: form.einvoiceEndpoint.trim() || null,
          })
        }}
      >
        <SettingsFormCard>
          <SettingsFormRow columns={2}>
            <Field label={t`IBAN`}>
              <Input
                className="font-mono"
                value={form.paymentIban}
                disabled={!canManage}
                autoComplete="off"
                onChange={set('paymentIban')}
              />
            </Field>
            <Field label={t`BIC`} description={t`Opcional`}>
              <Input
                className="font-mono"
                value={form.paymentBic}
                disabled={!canManage}
                autoComplete="off"
                onChange={set('paymentBic')}
              />
            </Field>
          </SettingsFormRow>
          <SettingsFormRow columns={2}>
            <Field label={t`Titular da conta`} description={t`Opcional`}>
              <Input
                value={form.paymentAccountName}
                disabled={!canManage}
                onChange={set('paymentAccountName')}
              />
            </Field>
            <Field
              label={t`Endereço Peppol`}
              description={t`Opcional. Vazio usa o número de empresa ou de IVA do laboratório. Formato esquema:identificador, por exemplo 0208:0123456789.`}
            >
              <Input
                className="font-mono"
                value={form.einvoiceEndpoint}
                disabled={!canManage}
                autoComplete="off"
                onChange={set('einvoiceEndpoint')}
              />
            </Field>
          </SettingsFormRow>
          {canManage ? (
            <div>
              <Button type="submit" loading={pending} disabled={!dirty}>
                {t`Salvar dados da fatura eletrônica`}
              </Button>
            </div>
          ) : null}
        </SettingsFormCard>
      </form>
    </SettingsSection>
  )
}

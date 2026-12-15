import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { t } from '@lingui/core/macro'
import { FileKeyIcon, ShieldCheckIcon } from 'lucide-react'
import type { EInvoiceConnectionDto } from '@calibra-facil/contracts/einvoice-delivery'
import { CFDI_TAX_REGIMES } from '@calibra-facil/shared/clearance'
import {
  KSEF_MANDATORY_FROM,
  KSEF_PENALTIES_FROM,
  KSEF_TAXPAYER_SIZES,
  type KsefTaxpayerSize,
} from '@calibra-facil/shared/einvoice-delivery'
import { formatCalendarDate } from '@calibra-facil/shared/format'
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
import { toast } from '@calibra-facil/ui/toast-facade'

import { einvoiceDeliveryApi } from '@/utils/einvoice-delivery-api'

import {
  EMPTY_CSD,
  csdReady,
  type ConnectionDraft,
  type CsdDraft,
} from './einvoice-model'

type SetDraft = (update: (current: ConnectionDraft) => ConnectionDraft) => void
type ErrorOf = (field: string) => string | undefined

const MEXICAN_ZONES = [
  'America/Mexico_City',
  'America/Cancun',
  'America/Merida',
  'America/Monterrey',
  'America/Matamoros',
  'America/Chihuahua',
  'America/Ciudad_Juarez',
  'America/Ojinaga',
  'America/Mazatlan',
  'America/Bahia_Banderas',
  'America/Hermosillo',
  'America/Tijuana',
] as const

function taxpayerSizeLabel(size: KsefTaxpayerSize): string {
  switch (size) {
    case 'large':
      return t`Vendas de 2024 acima de 200 milhões de PLN com imposto`
    case 'standard':
      return t`Demais contribuintes de VAT`
    case 'small':
      return t`Até 10 mil PLN por mês em faturas, com imposto`
  }
}

export function ksefDeadlineText(size: KsefTaxpayerSize): string {
  const from = formatCalendarDate(KSEF_MANDATORY_FROM[size])
  const penalties = formatCalendarDate(KSEF_PENALTIES_FROM)
  return t`Emitir pelo KSeF é obrigatório para esta unidade desde ${from}. As multas por erros no KSeF valem a partir de ${penalties}.`
}

function Text({
  label,
  description,
  error,
  value,
  onChange,
  mono = false,
  type = 'text',
}: {
  label: string
  description?: string
  error?: string
  value: string
  onChange: (value: string) => void
  mono?: boolean
  type?: 'text' | 'password'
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

export function KsefFields({
  draft,
  setDraft,
  errorOf,
}: {
  draft: ConnectionDraft
  setDraft: SetDraft
  errorOf: ErrorOf
}) {
  return (
    <>
      <Text
        label={t`NIP do laboratório`}
        description={t`O contexto em que o CalibraFácil entra no KSeF e emite as faturas.`}
        error={errorOf('nip')}
        value={draft.nip}
        onChange={(nip) => setDraft((current) => ({ ...current, nip }))}
        mono
      />
      <Field
        label={t`Porte do contribuinte`}
        description={ksefDeadlineText(draft.taxpayerSize)}
      >
        <Select
          value={draft.taxpayerSize}
          onValueChange={(value) => {
            const size = KSEF_TAXPAYER_SIZES.find((entry) => entry === value)
            if (size) {
              setDraft((current) => ({ ...current, taxpayerSize: size }))
            }
          }}
        >
          <SelectTrigger>{taxpayerSizeLabel(draft.taxpayerSize)}</SelectTrigger>
          <SelectContent>
            {KSEF_TAXPAYER_SIZES.map((size) => (
              <SelectItem key={size} value={size}>
                {taxpayerSizeLabel(size)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
    </>
  )
}

export function SwSapienFields({
  draft,
  setDraft,
  errorOf,
  withSecret,
}: {
  draft: ConnectionDraft
  setDraft: SetDraft
  errorOf: ErrorOf
  withSecret: boolean
}) {
  const set = (key: keyof ConnectionDraft) => (value: string) =>
    setDraft((current) => ({ ...current, [key]: value }))
  const regime = CFDI_TAX_REGIMES.find(
    (entry) => entry.code === draft.taxRegime,
  )
  return (
    <>
      <Text
        label={t`RFC do emissor`}
        error={errorOf('rfc')}
        value={draft.rfc}
        onChange={set('rfc')}
        mono
      />
      <Text
        label={t`Nome do emissor`}
        description={t`Exatamente como na Constancia de Situación Fiscal, sem o regime societário.`}
        error={errorOf('issuerName')}
        value={draft.issuerName}
        onChange={set('issuerName')}
      />
      <Field label={t`Regime fiscal do emissor`}>
        <Select
          value={draft.taxRegime}
          onValueChange={(value) => {
            if (typeof value === 'string') set('taxRegime')(value)
          }}
        >
          <SelectTrigger>
            {regime ? `${regime.code} - ${regime.name}` : draft.taxRegime}
          </SelectTrigger>
          <SelectContent>
            {CFDI_TAX_REGIMES.map((entry) => (
              <SelectItem key={entry.code} value={entry.code}>
                {`${entry.code} - ${entry.name}`}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Text
        label={t`Código postal do local de emissão`}
        description={t`O LugarExpedicion do CFDI.`}
        error={errorOf('expeditionPostalCode')}
        value={draft.expeditionPostalCode}
        onChange={set('expeditionPostalCode')}
        mono
      />
      <Text
        label={t`Clave de producto o servicio`}
        description={t`O código do catálogo do SAT para os serviços de calibração. Confirme com o seu contador.`}
        error={errorOf('productCode')}
        value={draft.productCode}
        onChange={set('productCode')}
        mono
      />
      <Text
        label={t`Clave de unidad`}
        description={t`E48 é a unidade de serviço do catálogo do SAT.`}
        error={errorOf('unitCode')}
        value={draft.unitCode}
        onChange={set('unitCode')}
        mono
      />
      <Text
        label={t`Série (opcional)`}
        error={errorOf('series')}
        value={draft.series}
        onChange={set('series')}
        mono
      />
      <Field label={t`Fuso horário do local de emissão`}>
        <Select
          value={draft.timeZone}
          onValueChange={(value) => {
            if (typeof value === 'string') set('timeZone')(value)
          }}
        >
          <SelectTrigger>{draft.timeZone}</SelectTrigger>
          <SelectContent>
            {MEXICAN_ZONES.map((zone) => (
              <SelectItem key={zone} value={zone}>
                {zone}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      {withSecret ? (
        <Field label={t`Acesso ao PAC`}>
          <Select
            value={draft.cfdiAuthMode}
            onValueChange={(value) =>
              setDraft((current) => ({
                ...current,
                cfdiAuthMode:
                  value === 'user_password' ? 'user_password' : 'token',
              }))
            }
          >
            <SelectTrigger>
              {draft.cfdiAuthMode === 'token'
                ? t`Token de acesso`
                : t`Usuário e senha`}
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="token">{t`Token de acesso`}</SelectItem>
              <SelectItem value="user_password">{t`Usuário e senha`}</SelectItem>
            </SelectContent>
          </Select>
        </Field>
      ) : null}
      {withSecret && draft.cfdiAuthMode === 'user_password' ? (
        <Text
          label={t`Usuário do PAC`}
          error={errorOf('clientId')}
          value={draft.clientId}
          onChange={set('clientId')}
          mono
        />
      ) : null}
    </>
  )
}

function toBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk))
  }
  return btoa(binary)
}

async function readFile(file: File): Promise<string> {
  return toBase64(new Uint8Array(await file.arrayBuffer()))
}

export function CsdFields({
  csd,
  onChange,
  error,
}: {
  csd: CsdDraft
  onChange: (update: (current: CsdDraft) => CsdDraft) => void
  error?: string
}) {
  const pick =
    (kind: 'certificate' | 'key') =>
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0]
      if (!file) return
      void readFile(file).then((base64) =>
        onChange((current) =>
          kind === 'certificate'
            ? {
                ...current,
                certificateBase64: base64,
                certificateFileName: file.name,
              }
            : { ...current, keyBase64: base64, keyFileName: file.name },
        ),
      )
    }
  return (
    <div className="grid gap-4 @2xl:col-span-2 @2xl:grid-cols-3">
      <Field
        label={t`Certificado do CSD (.cer)`}
        description={csd.certificateFileName || undefined}
        error={error}
      >
        <Input type="file" accept=".cer" onChange={pick('certificate')} />
      </Field>
      <Field
        label={t`Chave privada do CSD (.key)`}
        description={csd.keyFileName || undefined}
      >
        <Input type="file" accept=".key" onChange={pick('key')} />
      </Field>
      <Text
        label={t`Senha da chave privada`}
        type="password"
        value={csd.password}
        onChange={(password) =>
          onChange((current) => ({ ...current, password }))
        }
      />
      <p className="flex items-start gap-2 text-pretty text-muted-foreground text-xs @2xl:col-span-3">
        <ShieldCheckIcon className="mt-0.5 size-3.5 shrink-0" />
        {t`Use o certificado de selo digital (CSD) emitido pelo SAT, não a e.firma. A chave e a senha ficam cifradas como os certificados de assinatura; o CalibraFácil confere se o certificado é do RFC do emissor e se está vigente.`}
      </p>
    </div>
  )
}

export function CsdSummary({
  connection,
  onSaved,
}: {
  connection: EInvoiceConnectionDto
  onSaved: () => Promise<void>
}) {
  const [open, setOpen] = useState(false)
  const [csd, setCsd] = useState<CsdDraft>(EMPTY_CSD)
  const replace = useMutation({
    mutationFn: () =>
      einvoiceDeliveryApi.replaceCsd({
        params: { id: connection.id },
        body: {
          certificateBase64: csd.certificateBase64,
          keyBase64: csd.keyBase64,
          password: csd.password,
        },
      }),
    onSuccess: async () => {
      toast.success(t`Certificado de selo digital salvo`)
      setOpen(false)
      setCsd(EMPTY_CSD)
      await onSaved()
    },
    onError: (failure) => {
      toast.error(failure.message)
    },
  })
  const current = connection.csd
  const until = current ? formatCalendarDate(current.validUntil) : ''
  return (
    <div className="space-y-3">
      {current ? (
        <p className="flex items-center gap-2 text-sm">
          <FileKeyIcon className="size-4 text-muted-foreground" />
          {t`CSD nº ${current.certificateNumber}, vigente até ${until}`}
        </p>
      ) : (
        <Alert variant="warning">
          <AlertDescription>
            {t`Esta unidade não tem certificado de selo digital (CSD): sem ele, nenhum CFDI é selado.`}
          </AlertDescription>
        </Alert>
      )}
      {open ? (
        <div className="space-y-3 rounded-lg bg-muted/40 p-4 ring-1 ring-inset ring-border/60">
          <CsdFields csd={csd} onChange={setCsd} />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {t`Cancelar`}
            </Button>
            <Button
              disabled={!csdReady(csd)}
              loading={replace.isPending}
              onClick={() => replace.mutate()}
            >
              {t`Salvar certificado`}
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
          <FileKeyIcon />
          {current ? t`Trocar certificado` : t`Enviar certificado`}
        </Button>
      )}
    </div>
  )
}

import { plural, t } from '@lingui/core/macro'
import type {
  NfseSettingsResponse,
  ServiceFiscalCodeRow,
} from '@calibra-facil/contracts'
import { NFSE_ENVIRONMENT_LABELS } from '@calibra-facil/schemas'
import { formatInstant } from '@calibra-facil/shared/format'
import { translateUiText } from '@calibra-facil/shared/ui-text'
import { Badge } from '@calibra-facil/ui/badge'
import { StatusLabel } from '@calibra-facil/ui/status-badge'

import { PropertiesList, Property } from '@/components/record/properties-list'

import { ibsCbsReadiness } from './forms'

const BLOCKER_SECTION: Record<string, string> = {
  profile_missing: 'identificacao-fiscal',
  certificate_missing: 'certificado-digital',
  certificate_refused: 'certificado-digital',
}

const EXPIRY_WARNING_DAYS = 30
const DAY_MS = 24 * 60 * 60 * 1000

function certificateExpiresSoon(validUntil: string, now: number): boolean {
  return Date.parse(validUntil) - now < EXPIRY_WARNING_DAYS * DAY_MS
}

export function NfseReadiness({
  data,
  services,
  now,
}: {
  data: NfseSettingsResponse
  services: ServiceFiscalCodeRow[] | undefined
  now: number
}) {
  const { profile, blockers } = data
  const ready = blockers.length === 0
  const certificate = data.certificates.find(
    (option) => option.id === profile?.signingCertificateId,
  )
  const active = (services ?? []).filter((row) => row.isActive)
  const coded = active.filter((row) => row.code !== null).length
  const total = active.length
  const series = profile?.dpsSeries ?? 0
  const nextNumber = profile?.nextDpsNumber ?? 0
  const validUntil = certificate
    ? formatInstant(certificate.validUntil, 'date')
    : ''
  const ibsCbs = ibsCbsReadiness(profile, services ?? [])
  const ibsCbsComplete = ibsCbs.completeServices
  const ibsCbsReady =
    !ibsCbs.regimeMissing && ibsCbs.completeServices === ibsCbs.totalServices
  const expiring = certificate
    ? certificateExpiresSoon(certificate.validUntil, now)
    : false

  return (
    <div data-slot="nfse-readiness" className="flex max-w-xl flex-col gap-3">
      <PropertiesList title={t`Situação da emissão`}>
        <Property label={t`Esta unidade`}>
          {ready ? (
            <StatusLabel tone="ok" glyph="done">
              {t`Pode emitir NFS-e`}
            </StatusLabel>
          ) : (
            <StatusLabel tone="warning" glyph="review">
              {t`Esta unidade ainda não pode emitir NFS-e`}
            </StatusLabel>
          )}
        </Property>
        <Property
          label={t`Ambiente`}
          detail={
            profile?.environment === 'production'
              ? t`As notas têm valor fiscal.`
              : t`As notas não têm valor fiscal.`
          }
        >
          <Badge
            variant={profile?.environment === 'production' ? 'outline' : 'info'}
          >
            {
              NFSE_ENVIRONMENT_LABELS[
                profile?.environment ?? 'restricted_production'
              ]
            }
          </Badge>
        </Property>
        <Property label={t`Numeração`}>
          {profile ? (
            <span className="tabular-nums">
              {t`Série ${series}, próximo número ${nextNumber}`}
            </span>
          ) : (
            t`Ainda não definida`
          )}
        </Property>
        <Property
          label={t`Certificado`}
          detail={
            certificate
              ? expiring
                ? t`Vence em ${validUntil}: renove antes para não parar a emissão.`
                : t`Válido até ${validUntil}`
              : undefined
          }
          detailTone={expiring ? 'warning' : undefined}
        >
          {certificate?.name ?? t`Nenhum escolhido`}
        </Property>
        <Property
          label={t`Códigos fiscais`}
          detail={
            total > 0 && coded < total
              ? t`Um serviço sem códigos não pode ser faturado em NFS-e.`
              : undefined
          }
          detailTone={total > 0 && coded < total ? 'warning' : undefined}
        >
          <a
            href="#codigos-fiscais"
            className="rounded-sm text-link tabular-nums outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            {plural(total, {
              0: 'Nenhum serviço ativo',
              one: `${coded} de # serviço ativo`,
              other: `${coded} de # serviços ativos`,
            })}
          </a>
        </Property>
        <Property
          label={t`IBS e CBS (notas de 2027)`}
          detail={
            ibsCbsReady
              ? undefined
              : ibsCbs.regimeMissing
                ? t`Falta escolher como o IBS e a CBS são pagos, no regime tributário.`
                : t`Sem esses dados, as notas com data de 2027 não podem ser emitidas aqui.`
          }
          detailTone={ibsCbsReady ? undefined : 'warning'}
        >
          <a
            href={
              ibsCbs.regimeMissing ? '#regime-tributario' : '#codigos-fiscais'
            }
            className="rounded-sm text-link tabular-nums outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            {plural(ibsCbs.totalServices, {
              0: 'Nenhum serviço ativo',
              one: `${ibsCbsComplete} de # serviço com IBS e CBS completos`,
              other: `${ibsCbsComplete} de # serviços com IBS e CBS completos`,
            })}
          </a>
        </Property>
      </PropertiesList>

      {ready ? null : (
        <ul
          aria-label={t`O que falta para emitir`}
          className="flex flex-col gap-2 rounded-xl border bg-card p-3.5 text-sm shadow-xs/5"
        >
          {blockers.map((blocker) => {
            const section = BLOCKER_SECTION[blocker.code]
            return (
              <li key={blocker.code} className="flex flex-col gap-0.5">
                <span>{translateUiText(blocker.message)}</span>
                {section ? (
                  <a
                    href={`#${section}`}
                    className="w-fit rounded-sm text-link outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {t`Ir para a seção`}
                  </a>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

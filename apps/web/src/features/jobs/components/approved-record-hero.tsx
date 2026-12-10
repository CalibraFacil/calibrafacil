import { HugeiconsIcon } from '@hugeicons/react'
import { Calendar03Icon } from '@hugeicons/core-free-icons'
import {
  CalibrationCertificateIcon,
  ExpandedUncertaintyIcon,
  InToleranceIcon,
  OutOfToleranceIcon,
  TraceabilityChainIcon,
} from '@calibra-facil/ui/metrology-icons'
import { SignalTile, StatStrip } from '@calibra-facil/ui/stat-strip'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'
import {
  formatDate,
  type ApprovedJobRecordData,
} from '@/features/jobs/detail-model'
import { CertificateReleaseControl } from '@/features/finance/certificate-release'

/**
 * The approved record's hero: what was issued (and whether it still stands)
 * on the left, the evidence that backs it on the right. Read-only by design:
 * an issued certificate changes only through an amendment.
 */
export function ApprovedRecordHero({
  job,
  isSuperseded,
  isWithdrawn,
  pointsTotal,
  pointsWithin,
  standardsCount,
  expandedUncertainty,
  coverageFactor,
}: {
  job: ApprovedJobRecordData
  isSuperseded: boolean
  isWithdrawn: boolean
  isOutOfToleranceAsFound?: boolean
  pointsTotal: number
  pointsWithin: number
  standardsCount: number
  expandedUncertainty: string | null | undefined
  /** "k = 2,00" when the results carry it. */
  coverageFactor?: string | null
}) {
  const tone = isWithdrawn ? 'critical' : isSuperseded ? 'warning' : 'ok'
  const headline = isWithdrawn
    ? 'Certificado retirado'
    : isSuperseded
      ? 'Substituído por retificação'
      : 'Certificado emitido'
  const description = isWithdrawn
    ? 'Não vale mais como evidência de calibração; o registro continua para auditoria.'
    : isSuperseded
      ? 'Uma retificação emitiu um novo certificado; este fica como registro histórico.'
      : 'Registro da qualidade imutável: correções só por retificação.'
  const pointsOut = pointsTotal - pointsWithin

  return (
    <section
      aria-label="Certificado"
      className="grid min-w-0 overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-xs/5 not-dark:bg-clip-padding lg:grid-cols-[minmax(16rem,20rem)_minmax(0,1fr)]"
    >
      <div
        className={cn(
          'flex flex-col gap-3 border-b p-4 sm:p-5 lg:border-e lg:border-b-0',
          STATUS_TONE[tone].tile,
        )}
      >
        <div className="flex items-start gap-3">
          <span
            className={cn(
              'flex size-10 shrink-0 items-center justify-center rounded-xl',
              STATUS_TONE[tone].surface,
            )}
          >
            <HugeiconsIcon
              icon={CalibrationCertificateIcon}
              className="size-5"
            />
          </span>
          <div className="min-w-0">
            <p
              className={cn(
                'text-balance font-semibold text-lg leading-snug',
                STATUS_TONE[tone].text,
              )}
            >
              {headline}
            </p>
            <p className="mt-1 text-pretty text-muted-foreground text-sm">
              {description}
            </p>
          </div>
        </div>
        <CertificateReleaseControl
          calibrationJobId={job.id}
          jobStatus={job.status}
        />
      </div>
      <StatStrip
        columns={4}
        aria-label="Evidência do certificado"
        className="rounded-none border-0 shadow-none *:data-[slot=stat-strip-grid]:h-full"
      >
        {pointsTotal > 0 ? (
          <SignalTile
            icon={pointsOut > 0 ? OutOfToleranceIcon : InToleranceIcon}
            label="Pontos na tolerância"
            value={`${pointsWithin}/${pointsTotal}`}
            hint={pointsOut > 0 ? `${pointsOut} fora` : 'todos dentro'}
            tone={pointsOut > 0 ? 'warning' : 'ok'}
          />
        ) : null}
        <SignalTile
          icon={TraceabilityChainIcon}
          label="Rastreabilidade"
          value={String(standardsCount)}
          hint={standardsCount === 1 ? 'padrão' : 'padrões'}
          tone={standardsCount > 0 ? 'neutral' : 'warning'}
        />
        {expandedUncertainty ? (
          <SignalTile
            icon={ExpandedUncertaintyIcon}
            label="Incerteza U (máx.)"
            value={expandedUncertainty}
            hint={
              coverageFactor ? `expandida · ${coverageFactor}` : 'expandida'
            }
          />
        ) : null}
        <SignalTile
          icon={Calendar03Icon}
          label="Aprovado em"
          value={formatDate(job.approvedAt)}
          hint={job.approverName ?? undefined}
        />
      </StatStrip>
    </section>
  )
}

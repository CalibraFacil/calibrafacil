import { Link } from '@tanstack/react-router'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  AlertCircleIcon,
  Edit02Icon,
  RefreshIcon,
} from '@hugeicons/core-free-icons'
import {
  CalibrationIntervalIcon,
  DriftIcon,
  ExpandedUncertaintyIcon,
  ReferenceStandardIcon,
  TraceabilityChainIcon,
} from '@calibra-facil/ui/metrology-icons'

import {
  useStandardAuditLogData,
  useStandardDetailData,
  useImpactedCertificatesData,
  useStandardRecallData,
} from '@/features/standards/queries'
import {
  AuditTimeline,
  buildAuditTimelineEvents,
} from '@/components/audit-timeline'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Badge } from '@calibra-facil/ui/badge'
import { Button } from '@calibra-facil/ui/button'
import {
  DetailsItem,
  DetailsList,
  DetailsSection,
} from '@calibra-facil/ui/details-list'
import { Panel, PanelHeader } from '@calibra-facil/ui/instrument-panel'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { SignalTile, StatStrip } from '@calibra-facil/ui/stat-strip'
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@calibra-facil/ui/table'
import { formatStandardDate } from '@/features/standards/dates'
import { metrologyKindDefinition } from '@/features/standards/metrology-kinds'
import { StandardCertificateDocumentPanel } from '@/features/standards/components/standard-certificate-document-panel'
import {
  StandardDueDate,
  StandardStatusBadge,
} from '@/features/standards/components/columns'
import { StandardRecallPanel } from '@/features/standards/components/standard-recall-panel'
import { useIsLabManager } from '@/hooks/use-current-role'
import { useOperationAvailability } from '@/runtime/use-operation-availability'
import { NUMERIC_CELL, ValueTable } from '@/shared/value-table'
import { describeStandardValidity } from '@/features/standards/validity'
import {
  certifiedCoverageFactor,
  certifiedUncertaintyRange,
  formatCertifiedNumber,
  formatCoverageFactor,
  formatUncertaintyRange,
} from '@/features/standards/uncertainty'
import { StandardSpcPanel } from '@/features/spc/components/standard-spc-panel'

interface CertifiedValue {
  nominal: string
  value: number
  uncertainty: number
  unit: string
  maxError?: number | null
  drift?: number | null
  buoyancy?: number | null
  coverageFactor?: number | null
  compositionProfile?: boolean
  profileKey?: string | null
  profileClass?: string | null
  profileQuantityAvailable?: number | null
}

interface MetrologyChannel {
  key: string
  label: string
  quantity: string
  value?: number | null
  correction?: number | null
  uncertainty?: number | null
  unit: string
  coverageFactor?: number | null
  drift?: number | null
  points?: Array<{
    reference?: number | null
    indication?: number | null
    meanReading?: number | null
    correction?: number | null
    uncertainty?: number | null
    unit: string
    coverageFactor?: number | null
    degreesOfFreedom?: number | null
    degreesOfFreedomOperator?: 'exact' | 'greater_than' | 'infinity'
    repeatability?: number | null
    metadata?: Record<string, unknown>
  }>
}

function formatDegreesOfFreedom(
  point: NonNullable<MetrologyChannel['points']>[number],
) {
  if (point.degreesOfFreedomOperator === 'infinity') return 'Infinity'
  if (point.degreesOfFreedom == null) return '-'
  if (point.degreesOfFreedomOperator === 'greater_than') {
    return `>${point.degreesOfFreedom}`
  }
  return point.degreesOfFreedom
}

export function StandardDetailPage({ id }: { id: string }) {
  const { data: standard, isLoading, error } = useStandardDetailData(id)
  const { data: auditLogData } = useStandardAuditLogData(id)
  // Shared with the recall panel (same query key): tells whether a recall send
  // is still waiting for approval, which then owns the page's one filled button.
  const recallQuery = useStandardRecallData(id)
  const isLabManager = useIsLabManager()
  const recallImpactAvailability = useOperationAvailability(
    'standards',
    'getImpactedCertificates',
  )
  const recallSendAvailability = useOperationAvailability(
    'standards',
    'sendRecall',
  )
  // Same key as the recall panel's first load (no period chosen): shared cache.
  const impactedQuery = useImpactedCertificatesData(id, {
    enabled:
      recallQuery.data?.data?.status !== undefined &&
      recallQuery.data.data.status !== 'SENT' &&
      recallImpactAvailability.available,
  })

  if (isLoading) {
    return <StandardDetailSkeleton />
  }

  if (error || !standard) {
    return (
      <PageContainer>
        <Alert variant="error">
          <HugeiconsIcon icon={AlertCircleIcon} />
          <AlertTitle>
            {error
              ? 'Não foi possível carregar o padrão'
              : 'Padrão não encontrado'}
          </AlertTitle>
          <AlertDescription>
            <p>
              {error
                ? error.message
                : 'Ele pode ter sido removido ou o endereço está incorreto.'}
            </p>
            <div>
              <Button
                variant="outline"
                size="sm"
                render={<Link to="/dashboard/standards" />}
              >
                Voltar para os padrões
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      </PageContainer>
    )
  }

  const kindLabel = metrologyKindDefinition(standard.kind).label
  const validity = describeStandardValidity(
    standard.daysUntilExpiry,
    standard.isExpired,
  )
  const metrologyData = standard.metrologyData
  const channels = metrologyData?.channels ?? []
  const legacyCertifiedValues = standard.certifiedValues ?? []
  const certificateValues =
    metrologyData?.massValues.length === 0
      ? legacyCertifiedValues.filter(
          (value) => value.compositionProfile !== true,
        )
      : (metrologyData?.massValues ??
        legacyCertifiedValues.filter(
          (value) => value.compositionProfile !== true,
        ))
  const hasCertifiedValues = certificateValues.length > 0
  const hasChannels = channels.length > 0
  const hasAdvancedCertifiedValues = certificateValues.some(
    (cv) =>
      cv.maxError != null ||
      cv.drift != null ||
      cv.buoyancy != null ||
      cv.coverageFactor != null,
  )
  const distributionLabel =
    standard.distribution === 'normal' ? 'Normal' : 'Retangular'
  const uncertaintyUnit = standard.uncertaintyUnit
    ? ` ${standard.uncertaintyUnit}`
    : ''
  // The U tile shows an uncertainty, never the coverage factor: a single
  // standard has one U; a multi-value or channel standard has a span, one U per
  // nominal value or channel (k goes in the hint).
  const uncertaintyEntries = [
    ...certificateValues,
    ...channels.flatMap((channel) => [channel, ...(channel.points ?? [])]),
  ]
  const uncertaintyRange = certifiedUncertaintyRange(uncertaintyEntries)
  // A k the certified values carry themselves wins over the standard-level one.
  const certifiedK = certifiedCoverageFactor(uncertaintyEntries)
  const coverageHint =
    certifiedK.kind === 'none'
      ? `k = ${formatCertifiedNumber(standard.coverageFactor)}`
      : formatCoverageFactor(certifiedK)
  const perUnit = hasChannels ? 'por ponto' : 'por valor nominal'
  const singleHint = `${coverageHint} · distribuição ${distributionLabel.toLowerCase()}`
  const uncertaintyTile =
    uncertaintyRange.kind === 'range'
      ? {
          value: formatUncertaintyRange(uncertaintyRange),
          hint: `${perUnit} · ${coverageHint}`,
        }
      : uncertaintyRange.kind === 'mixed-units'
        ? {
            value: 'Varia por canal',
            hint: `unidades diferentes · ${coverageHint}`,
          }
        : standard.uncertainty != null
          ? {
              value: `±${formatCertifiedNumber(standard.uncertainty)}${uncertaintyUnit}`,
              hint: singleHint,
            }
          : { value: '—', hint: singleHint }
  const referenceValue = hasChannels
    ? String(channels.length)
    : hasCertifiedValues
      ? String(certificateValues.length)
      : `${formatCertifiedNumber(standard.referenceValue)}${uncertaintyUnit}`
  const referenceHint = hasChannels
    ? 'canais metrológicos'
    : hasCertifiedValues
      ? 'valores certificados'
      : 'valor de referência'
  const auditEvents = auditLogData?.data?.length
    ? buildAuditTimelineEvents(auditLogData.data)
    : []
  const mra = standard.calibrationProviderMraRecognized
  const isOutOfTolerance = standard.status === 'OUT_OF_TOLERANCE'
  // The recall panel's "Aprovar e enviar" is the page's filled action only
  // when this user can actually press it: a manager, the commands available,
  // the recall not sent yet and at least one certificate left to notify.
  // Otherwise "Renovar certificado" stays the primary.
  const recallSendPending =
    isOutOfTolerance &&
    isLabManager &&
    recallSendAvailability.available &&
    recallImpactAvailability.available &&
    recallQuery.isSuccess &&
    recallQuery.data?.data?.status !== 'SENT' &&
    !impactedQuery.isError &&
    (impactedQuery.data === undefined ||
      impactedQuery.data.data.some((row) => !row.alreadyNotified))

  return (
    <PageContainer>
      <PageHeader
        back={{
          label: 'Padrões de referência',
          render: <Link to="/dashboard/standards" />,
        }}
        title={standard.name}
        titleAdornment={<StandardStatusBadge status={standard.status} />}
        meta={[
          { icon: ReferenceStandardIcon, label: kindLabel },
          ...(standard.type ? [{ label: standard.type }] : []),
          {
            label: (
              <span className="font-mono">SN {standard.serialNumber}</span>
            ),
          },
          // Validity lives in the summary tile and the certificate rail; the
          // header repeats it only when it needs attention.
          ...(validity.needsAttention
            ? [
                {
                  icon: CalibrationIntervalIcon,
                  label: validity.label,
                  tone: validity.tone,
                },
              ]
            : []),
        ]}
        actions={[
          isOutOfTolerance
            ? {
                label: 'Editar',
                icon: Edit02Icon,
                render: (
                  <Link to="/dashboard/standards/$id/edit" params={{ id }} />
                ),
              }
            : {
                label: 'Renovar certificado',
                icon: RefreshIcon,
                render: (
                  <Link
                    to="/dashboard/standards/$id/edit"
                    params={{ id }}
                    search={{ renew: true }}
                  />
                ),
              },
        ]}
        primaryAction={
          isOutOfTolerance ? (
            // Out of tolerance, renewing the certificate is the way back to use
            // and the page's one filled button — unless a recall send still
            // waits for approval below, which is the more urgent decision.
            <Button
              variant={recallSendPending ? 'outline' : 'default'}
              render={
                <Link
                  to="/dashboard/standards/$id/edit"
                  params={{ id }}
                  search={{ renew: true }}
                />
              }
            >
              <HugeiconsIcon icon={RefreshIcon} />
              Renovar certificado
            </Button>
          ) : (
            <Button
              render={
                <Link to="/dashboard/standards/$id/edit" params={{ id }} />
              }
            >
              <HugeiconsIcon icon={Edit02Icon} />
              Editar
            </Button>
          )
        }
      />

      <StatStrip columns={3} aria-label="Resumo do padrão">
        <SignalTile
          icon={CalibrationIntervalIcon}
          label="Próxima calibração"
          value={formatStandardDate(standard.nextCalibrationDate)}
          hint={validity.label}
          tone={validity.needsAttention ? validity.tone : 'neutral'}
        />
        <SignalTile
          icon={ExpandedUncertaintyIcon}
          label="Incerteza (U)"
          value={uncertaintyTile.value}
          hint={uncertaintyTile.hint}
        />
        <SignalTile
          icon={ReferenceStandardIcon}
          label="Metrologia"
          value={referenceValue}
          hint={referenceHint}
        />
      </StatStrip>

      <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <StandardRecallPanel id={id} standardStatus={standard.status} />

          <Panel className="p-4 sm:p-5">
            <PanelHeader
              title="Valores certificados"
              description="Valores, incerteza e parâmetros do certificado de calibração, usados nos cálculos de cada calibração."
            />
            <div className="mt-4 space-y-6">
              {hasChannels ? <ChannelsTable channels={channels} /> : null}

              {hasCertifiedValues ? (
                <CertifiedValuesTable
                  title={hasChannels ? 'Valores do certificado' : undefined}
                  values={certificateValues}
                  showAdvanced={hasAdvancedCertifiedValues}
                />
              ) : !hasChannels ? (
                <DetailsList>
                  <DetailsItem label="Valor de referência" mono>
                    {`${formatCertifiedNumber(standard.referenceValue)}${uncertaintyUnit}`}
                  </DetailsItem>
                  <DetailsItem label="Incerteza (U)" mono>
                    {standard.uncertainty != null
                      ? `±${formatCertifiedNumber(standard.uncertainty)}${uncertaintyUnit}`
                      : null}
                  </DetailsItem>
                  <DetailsItem label="Fator de abrangência (k)" mono>
                    {formatCertifiedNumber(standard.coverageFactor, '')}
                  </DetailsItem>
                </DetailsList>
              ) : null}
            </div>
          </Panel>

          <StandardSpcPanel standardId={id} />
        </div>

        <aside className="flex min-w-0 flex-col gap-6">
          <DetailsSection
            title="Detalhes"
            action={
              <Button
                variant="ghost"
                size="xs"
                render={
                  <Link to="/dashboard/standards/$id/edit" params={{ id }} />
                }
              >
                Editar
              </Button>
            }
          >
            <DetailsList>
              <DetailsItem label="Grandeza" icon={ReferenceStandardIcon}>
                {kindLabel}
              </DetailsItem>
              <DetailsItem label="Tipo">{standard.type}</DetailsItem>
              <DetailsItem label="Nº de série" mono>
                {standard.serialNumber}
              </DetailsItem>
              <DetailsItem label="Fabricante">
                {standard.manufacturer}
              </DetailsItem>
              <DetailsItem label="Modelo">{standard.model}</DetailsItem>
            </DetailsList>
          </DetailsSection>

          <DetailsSection title="Certificado">
            <div className="flex flex-col gap-3">
              <StandardCertificateDocumentPanel standard={standard} />
              <DetailsList>
                <DetailsItem label="Número" mono>
                  {standard.certificateNumber}
                </DetailsItem>
                <DetailsItem label="Calibrado em" mono>
                  {formatStandardDate(standard.calibrationDate)}
                </DetailsItem>
                <DetailsItem
                  label="Vence em"
                  icon={CalibrationIntervalIcon}
                  className="items-start"
                >
                  <StandardDueDate standard={standard} />
                </DetailsItem>
              </DetailsList>
            </div>
          </DetailsSection>

          <DetailsSection title="Rastreabilidade">
            <DetailsList>
              <DetailsItem label="Calibrado por" icon={TraceabilityChainIcon}>
                {standard.calibratedBy}
              </DetailsItem>
              <DetailsItem label="Acreditação" mono>
                {standard.calibrationProviderAccreditationNumber}
              </DetailsItem>
              <DetailsItem label="Reconhecimento MRA">
                {mra === undefined ? null : mra ? 'Reconhecido' : 'Não'}
              </DetailsItem>
            </DetailsList>
          </DetailsSection>

          <DetailsSection title="Incerteza e deriva">
            <DetailsList>
              <DetailsItem label="Fator de abrangência (k)" mono>
                {formatCertifiedNumber(standard.coverageFactor, '')}
              </DetailsItem>
              <DetailsItem label="Distribuição">
                {distributionLabel}
              </DetailsItem>
              <DetailsItem label="Deriva" icon={DriftIcon} mono>
                {standard.drift != null
                  ? formatCertifiedNumber(standard.drift)
                  : null}
              </DetailsItem>
            </DetailsList>
          </DetailsSection>

          {auditEvents.length > 0 ? (
            <DetailsSection title="Histórico">
              <div className="rounded-xl border bg-card p-3.5 shadow-xs/5">
                <AuditTimeline events={auditEvents} showCard={false} />
              </div>
            </DetailsSection>
          ) : null}
        </aside>
      </div>
    </PageContainer>
  )
}

function CertifiedValuesTable({
  title,
  values,
  showAdvanced,
}: {
  title?: string
  values: CertifiedValue[]
  showAdvanced: boolean
}) {
  return (
    <div className="space-y-2">
      {title ? <h3 className="font-medium text-sm">{title}</h3> : null}
      <ValueTable
        label={title ?? 'Valores certificados'}
        scrollY={values.length > 12}
        minWidth={showAdvanced ? 'min-w-[44rem]' : 'min-w-[28rem]'}
      >
        <TableHeader>
          <TableRow>
            <TableHead>Nominal</TableHead>
            <TableHead className="text-end">Valor</TableHead>
            <TableHead className="text-end">Incerteza (U)</TableHead>
            <TableHead>Unidade</TableHead>
            {showAdvanced ? (
              <>
                <TableHead className="text-end">Erro máx.</TableHead>
                <TableHead className="text-end">Deriva</TableHead>
                <TableHead className="text-end">Empuxo</TableHead>
                <TableHead className="text-end">k</TableHead>
              </>
            ) : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {values.map((cv, index) => (
            <TableRow key={`${cv.nominal}-${index}`}>
              <TableCell className="font-mono text-[0.8125rem] tabular-nums">
                {cv.nominal}
              </TableCell>
              <TableCell className={NUMERIC_CELL}>
                {formatCertifiedNumber(cv.value)}
              </TableCell>
              <TableCell className={NUMERIC_CELL}>
                ±{formatCertifiedNumber(cv.uncertainty)}
              </TableCell>
              <TableCell className="text-muted-foreground">{cv.unit}</TableCell>
              {showAdvanced ? (
                <>
                  <TableCell className={NUMERIC_CELL}>
                    {formatCertifiedNumber(cv.maxError)}
                  </TableCell>
                  <TableCell className={NUMERIC_CELL}>
                    {formatCertifiedNumber(cv.drift)}
                  </TableCell>
                  <TableCell className={NUMERIC_CELL}>
                    {formatCertifiedNumber(cv.buoyancy)}
                  </TableCell>
                  <TableCell className={NUMERIC_CELL}>
                    {formatCertifiedNumber(cv.coverageFactor)}
                  </TableCell>
                </>
              ) : null}
            </TableRow>
          ))}
        </TableBody>
      </ValueTable>
    </div>
  )
}

function ChannelsTable({ channels }: { channels: MetrologyChannel[] }) {
  if (channels.length === 0) {
    return null
  }

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <h3 className="font-medium text-sm">Canais metrológicos</h3>
        <ValueTable label="Canais metrológicos" minWidth="min-w-[42rem]">
          <TableHeader>
            <TableRow>
              <TableHead>Canal</TableHead>
              <TableHead>Chave</TableHead>
              <TableHead className="text-end">Valor</TableHead>
              <TableHead className="text-end">Correção</TableHead>
              <TableHead className="text-end">Incerteza</TableHead>
              <TableHead>Unidade</TableHead>
              <TableHead className="text-end">k</TableHead>
              <TableHead className="text-end">Pontos</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {channels.map((channel) => (
              <TableRow key={channel.key}>
                <TableCell>{channel.label}</TableCell>
                <TableCell className="font-mono text-muted-foreground text-xs">
                  {channel.key}
                </TableCell>
                <TableCell className={NUMERIC_CELL}>
                  {formatCertifiedNumber(channel.value)}
                </TableCell>
                <TableCell className={NUMERIC_CELL}>
                  {formatCertifiedNumber(channel.correction)}
                </TableCell>
                <TableCell className={NUMERIC_CELL}>
                  {formatCertifiedNumber(channel.uncertainty)}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {channel.unit}
                </TableCell>
                <TableCell className={NUMERIC_CELL}>
                  {formatCertifiedNumber(channel.coverageFactor)}
                </TableCell>
                <TableCell className={NUMERIC_CELL}>
                  {channel.points?.length ?? 0}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </ValueTable>
      </div>
      {channels
        .filter((channel) => (channel.points?.length ?? 0) > 0)
        .map((channel) => (
          <ChannelPointsTable key={channel.key} channel={channel} />
        ))}
    </div>
  )
}

function ChannelPointsTable({ channel }: { channel: MetrologyChannel }) {
  const points = channel.points ?? []
  if (points.length === 0) return null

  return (
    <div className="space-y-2">
      <h4 className="flex items-center gap-2 font-medium text-sm">
        {channel.label}
        <Badge variant="secondary">pontos calibrados</Badge>
      </h4>
      <ValueTable
        label={`${channel.label}: pontos calibrados`}
        minWidth="min-w-[44rem]"
      >
        <TableHeader>
          <TableRow>
            <TableHead className="text-end">Referência</TableHead>
            <TableHead className="text-end">Indicação</TableHead>
            <TableHead className="text-end">Média</TableHead>
            <TableHead className="text-end">Tendência</TableHead>
            <TableHead className="text-end">U</TableHead>
            <TableHead>Unidade</TableHead>
            <TableHead className="text-end">k</TableHead>
            <TableHead className="text-end">Graus de liberdade</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {points.map((point, index) => (
            <TableRow key={`${channel.key}-${index}`}>
              <TableCell className={NUMERIC_CELL}>
                {formatCertifiedNumber(point.reference)}
              </TableCell>
              <TableCell className={NUMERIC_CELL}>
                {formatCertifiedNumber(point.indication)}
              </TableCell>
              <TableCell className={NUMERIC_CELL}>
                {formatCertifiedNumber(point.meanReading)}
              </TableCell>
              <TableCell className={NUMERIC_CELL}>
                {formatCertifiedNumber(point.correction)}
              </TableCell>
              <TableCell className={NUMERIC_CELL}>
                {formatCertifiedNumber(point.uncertainty)}
              </TableCell>
              <TableCell className="text-muted-foreground">
                {point.unit}
              </TableCell>
              <TableCell className={NUMERIC_CELL}>
                {formatCertifiedNumber(point.coverageFactor)}
              </TableCell>
              <TableCell className={NUMERIC_CELL}>
                {formatDegreesOfFreedom(point)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </ValueTable>
    </div>
  )
}

function StandardDetailSkeleton() {
  return (
    <PageContainer aria-busy="true">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-4 w-36" />
        <Skeleton className="h-8 w-80 max-w-full" />
        <Skeleton className="h-4 w-64 max-w-full" />
      </div>
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_item, index) => (
          <div key={index} className="flex flex-col gap-2.5 bg-card p-4">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-7 w-32" />
            <Skeleton className="h-3.5 w-20" />
          </div>
        ))}
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Skeleton className="h-96 rounded-2xl" />
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    </PageContainer>
  )
}

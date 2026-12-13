import { plural, t } from '@lingui/core/macro'
import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  CircleAlertIcon,
  PencilIcon,
  RefreshCwIcon,
  SendIcon,
  Trash2Icon,
} from 'lucide-react'
import { REFERENCE_STANDARD_MACHINE } from '@calibra-facil/schemas/machines'
import type { OperationAvailability } from '@calibra-facil/client-runtime'
import { toast } from '@calibra-facil/ui/toast-facade'

import {
  useStandardAuditLogData,
  useStandardDetailData,
  useStandardRecallData,
} from '@/features/standards/queries'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import type { ActionPanelAction } from '@calibra-facil/ui/action-panel'
import { Button } from '@calibra-facil/ui/button'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@calibra-facil/ui/table'
import { usePeekCan } from '@/components/list/peek-access'
import { registerNcAction } from '@/features/quality/register-nc-action'
import { PrimaryCommandButton } from '@/components/record/primary-command-button'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import { calibraApi } from '@/utils/api'
import { standardKeys } from '@/features/standards/keys'
import { metrologyKindDefinition } from '@/features/standards/metrology-kinds'
import { StandardCertificateDocumentPanel } from '@/features/standards/components/standard-certificate-document-panel'
import { StandardRecallPanel } from '@/features/standards/components/standard-recall-panel'
import {
  StandardProperties,
  StandardRecordHeader,
  standardValiditySentence,
} from '@/features/standards/components/standard-record-header'
import { NextActionCard } from '@/components/record/next-action-card'
import { Property } from '@/components/record/properties-list'
import { RecordLayout } from '@/components/record/record-layout'
import {
  RecordActivity,
  RecordSection,
} from '@/components/record/record-section'
import {
  buildStandardTimelineEvents,
  recallStatusOf,
  recallStepLabel,
  standardPrimaryCommand,
} from '@/features/standards/record-model'
import type { StandardStatus } from '@/features/standards/types'
import { useOperationAvailability } from '@/runtime/use-operation-availability'
import {
  AlignedCell,
  alignDecimalColumn,
} from '@/components/record/decimal-align'
import { NUMERIC_CELL, ValueTable, sharedValue } from '@/shared/value-table'
import { EmptyValue } from '@calibra-facil/ui/table-cells'
import { describeStandardValidity } from '@/features/standards/validity'
import { formatCertifiedNumber } from '@/features/standards/uncertainty'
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
  if (point.degreesOfFreedomOperator === 'infinity') return '∞'
  if (point.degreesOfFreedom == null) return <EmptyValue />
  if (point.degreesOfFreedomOperator === 'greater_than') {
    return `>${point.degreesOfFreedom}`
  }
  return point.degreesOfFreedom
}

type PendingAction = 'out-of-tolerance' | 'delete'

/** Why the cloud-only command cannot run right now (nothing when it can). */
function offline(availability: OperationAvailability): string | undefined {
  return availability.available ? undefined : availability.message
}

export function StandardDetailPage({ id }: { id: string }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data: standard, isLoading, error } = useStandardDetailData(id)
  const { data: auditLogData } = useStandardAuditLogData(id)
  const recallQuery = useStandardRecallData(id)
  const can = usePeekCan()
  const updateAvailability = useOperationAvailability('standards', 'update')
  const deleteAvailability = useOperationAvailability('standards', 'delete')
  const recallPanelRef = useRef<HTMLElement>(null)
  // The recall wizard starts collapsed (a summary atop the evidence); the
  // rail's primary command opens it.
  const [recallOpen, setRecallOpen] = useState(false)
  const [pending, setPending] = useState<{
    action: PendingAction
    open: boolean
  } | null>(null)
  const closePending = () =>
    setPending((current) => (current ? { ...current, open: false } : null))

  // Status moves and removal are server-confirmed: the page shows the new
  // state only after the API accepted it (no optimistic success).
  const statusMutation = useMutation({
    mutationFn: async (status: StandardStatus) => {
      if (!standard) throw new Error('Padrão não carregado')
      return calibraApi.standards.update({
        params: { id: standard.id },
        body: { status },
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: standardKeys.all })
      toast.success(t`Status atualizado`)
      closePending()
    },
    onError: (mutationError) => toast.error(mutationError.message),
  })
  const deleteMutation = useMutation({
    mutationFn: async () => {
      if (!standard) throw new Error('Padrão não carregado')
      return calibraApi.standards.delete({ params: { id: standard.id } })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: standardKeys.all })
      toast.success(t`Padrão removido`)
      closePending()
      void navigate({ to: '/dashboard/standards' })
    },
    onError: (mutationError) => toast.error(mutationError.message),
  })

  if (isLoading) {
    return <StandardDetailSkeleton />
  }

  if (error || !standard) {
    return (
      <PageContainer>
        <Alert variant="error">
          <CircleAlertIcon />
          <AlertTitle>
            {error
              ? t`Não foi possível carregar o padrão`
              : t`Padrão não encontrado`}
          </AlertTitle>
          <AlertDescription>
            <p>
              {error
                ? error.message
                : t`Ele pode ter sido removido ou o endereço está incorreto.`}
            </p>
            <div>
              <Button
                variant="outline"
                size="sm"
                render={<Link to="/dashboard/standards" />}
              >
                {t`Voltar para os padrões`}
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      </PageContainer>
    )
  }

  const standardName = standard.name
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
  const distributionLabel =
    standard.distribution === 'normal' ? t`Normal` : t`Retangular`
  const uncertaintyUnit = standard.uncertaintyUnit
    ? ` ${standard.uncertaintyUnit}`
    : ''
  const [onlyChannel] = channels
  const onlyChannelLabel = onlyChannel?.label ?? ''
  const onlyChannelPoints = onlyChannel?.points?.length ?? 0
  const channelCount = channels.length
  const certifiedCount = certificateValues.length
  const referenceValueText = `${formatCertifiedNumber(standard.referenceValue)}${uncertaintyUnit}`
  const metrologyText = hasChannels
    ? channels.length === 1 && onlyChannel
      ? // One channel: its name and its points, so the tables need no
        // heading of their own.
        t`${onlyChannelLabel} · ${plural(onlyChannelPoints, {
          0: '# pontos calibrados',
          one: '# ponto calibrado',
          other: '# pontos calibrados',
        })}`
      : plural(channelCount, {
          0: '0 canais metrológicos',
          one: '# canal metrológico',
          other: '# canais metrológicos',
        })
    : hasCertifiedValues
      ? plural(certifiedCount, {
          0: '0 valores certificados',
          one: '# valor certificado',
          other: '# valores certificados',
        })
      : t`Valor de referência ${referenceValueText}`
  const recallStatus = recallStatusOf(recallQuery.data)
  const timelineEvents = buildStandardTimelineEvents(auditLogData?.data ?? [])

  // The primary command is the one legal now for this role: the machine bounds
  // it, the role's permissions gate it (spec §4). A command the role cannot
  // run stays on the page, disabled, with the reason.
  const command = standardPrimaryCommand(
    { status: standard.status, recallStatus },
    can,
  )
  const reviewRecall = () => {
    // Open the recall panel (right under the plate), bring it into view and
    // put focus on it so the next Tab lands on its first control.
    flushSync(() => setRecallOpen(true))
    recallPanelRef.current?.scrollIntoView?.({ block: 'start' })
    recallPanelRef.current?.focus({ preventScroll: true })
  }
  const renewLink = (
    <Link
      to="/dashboard/standards/$id/edit"
      params={{ id }}
      search={{ renew: true }}
    />
  )
  const editLink = <Link to="/dashboard/standards/$id/edit" params={{ id }} />
  const primary = (() => {
    switch (command.kind) {
      case 'review-recall':
        // Once the wizard is open its approval is the page's one ink
        // command; the header's way in steps back to outline.
        if (recallOpen && !command.disabledReason) {
          return (
            <Button variant="outline" onClick={reviewRecall}>
              <CircleAlertIcon />
              {command.label}
            </Button>
          )
        }
        return (
          <PrimaryCommandButton
            disabledReason={command.disabledReason}
            onClick={reviewRecall}
          >
            <CircleAlertIcon />
            {command.label}
          </PrimaryCommandButton>
        )
      case 'renew':
        return (
          <PrimaryCommandButton
            disabledReason={command.disabledReason}
            render={renewLink}
          >
            <RefreshCwIcon />
            {command.label}
          </PrimaryCommandButton>
        )
      case 'edit':
        return (
          <PrimaryCommandButton
            disabledReason={command.disabledReason}
            render={editLink}
          >
            <PencilIcon />
            {command.label}
          </PrimaryCommandButton>
        )
    }
  })()

  const canRenew = can({ standard: ['renew'] })
  const canUpdate = can({ standard: ['update'] })
  const canDelete = can({ standard: ['delete'] })
  const goEdit = (renew: boolean) =>
    void navigate({
      to: '/dashboard/standards/$id/edit',
      params: { id },
      ...(renew ? { search: { renew: true } } : {}),
    })
  const actions: ActionPanelAction[] = [
    ...(standard.status === 'OUT_OF_TOLERANCE'
      ? [
          {
            id: 'review-recall',
            label: recallStepLabel(recallStatus),
            icon: <CircleAlertIcon />,
            onSelect: reviewRecall,
            ...(canUpdate
              ? {}
              : {
                  disabledReason: t`Seu papel não permite avaliar o impacto de um padrão.`,
                }),
          } satisfies ActionPanelAction,
        ]
      : []),
    {
      id: 'renew',
      label: t`Renovar certificado`,
      icon: <RefreshCwIcon />,
      onSelect: () => goEdit(true),
      ...(canRenew
        ? {}
        : { disabledReason: t`Seu papel não permite renovar certificados.` }),
    },
    {
      id: 'edit',
      label: t`Editar dados`,
      icon: <PencilIcon />,
      onSelect: () => goEdit(false),
      ...(canUpdate
        ? {}
        : { disabledReason: t`Seu papel não permite editar padrões.` }),
    },
    registerNcAction({ kind: 'standard', id: standard.id }, { navigate, can }),
    ...(REFERENCE_STANDARD_MACHINE.canTransition(
      standard.status,
      'set_status',
      'SENT_FOR_CALIBRATION',
    ) && standard.status === 'ACTIVE'
      ? [
          {
            id: 'send-for-calibration',
            label: t`Enviar para calibração`,
            icon: <SendIcon />,
            onSelect: () => statusMutation.mutate('SENT_FOR_CALIBRATION'),
            ...(!canUpdate
              ? { disabledReason: t`Seu papel não permite alterar o status.` }
              : offline(updateAvailability)
                ? { disabledReason: offline(updateAvailability) }
                : {}),
          } satisfies ActionPanelAction,
        ]
      : []),
    ...(standard.status === 'ACTIVE'
      ? [
          {
            id: 'out-of-tolerance',
            label: t`Marcar fora de tolerância`,
            icon: <CircleAlertIcon />,
            destructive: true,
            onSelect: () =>
              setPending({ action: 'out-of-tolerance', open: true }),
            ...(!canUpdate
              ? { disabledReason: t`Seu papel não permite alterar o status.` }
              : offline(updateAvailability)
                ? { disabledReason: offline(updateAvailability) }
                : {}),
          } satisfies ActionPanelAction,
        ]
      : []),
    {
      id: 'delete',
      label: t`Remover padrão`,
      icon: <Trash2Icon />,
      destructive: true,
      onSelect: () => setPending({ action: 'delete', open: true }),
      ...(!canDelete
        ? { disabledReason: t`Seu papel não permite remover padrões.` }
        : offline(deleteAvailability)
          ? { disabledReason: offline(deleteAvailability) }
          : {}),
    },
  ]
  const primaryId =
    command.kind === 'review-recall'
      ? 'review-recall'
      : command.kind === 'renew'
        ? 'renew'
        : 'edit'
  const card = (() => {
    if (command.kind === 'review-recall') {
      return (
        <NextActionCard
          title={t`Próximo passo`}
          description={t`O padrão está fora de tolerância: decida o impacto nos certificados já emitidos com ele antes de renová-lo (ISO/IEC 17025 §7.10).`}
          primary={primary}
        />
      )
    }
    return (
      <NextActionCard
        title={
          standard.status === 'SENT_FOR_CALIBRATION'
            ? t`Em calibração externa`
            : t`Validade do certificado`
        }
        description={
          standard.status === 'SENT_FOR_CALIBRATION' ? (
            <>
              {t`Volta ao uso com o novo certificado.`}{' '}
              {standardValiditySentence(standard, validity)}
            </>
          ) : (
            standardValiditySentence(standard, validity)
          )
        }
        primary={primary}
      />
    )
  })()

  return (
    <>
      <RecordLayout
        header={
          <StandardRecordHeader
            standard={standard}
            kindLabel={kindLabel}
            actions={actions}
            primaryId={primaryId}
          />
        }
        rail={
          <>
            {card}
            <StandardProperties
              standard={standard}
              distributionLabel={distributionLabel}
              drift={
                standard.drift != null
                  ? formatCertifiedNumber(standard.drift)
                  : null
              }
            />
          </>
        }
        phoneBar
      >
        {/* Recall promotion: an out-of-tolerance standard or a standard with a
          campaign puts the impact review (affected certificates, who was
          notified) first in the evidence. */}
        <StandardRecallPanel
          id={id}
          standardStatus={standard.status}
          panelRef={recallPanelRef}
          expanded={recallOpen}
          onExpandedChange={setRecallOpen}
        />

        <RecordSection
          title={t`Valores certificados`}
          description={
            hasChannels || hasCertifiedValues ? metrologyText : undefined
          }
        >
          <div className="@container flex min-w-0 flex-col gap-6">
            {hasChannels ? <ChannelsTable channels={channels} /> : null}

            {hasCertifiedValues ? (
              <CertifiedValuesTable
                {...(hasChannels ? { caption: t`Valores do certificado` } : {})}
                values={certificateValues}
              />
            ) : !hasChannels ? (
              // Under the section's own heading: no second title.
              <dl className="grid min-w-0 max-w-md grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 text-sm">
                <Property label={t`Referência`}>
                  <span className="font-mono tabular-nums">
                    {`${formatCertifiedNumber(standard.referenceValue)}${uncertaintyUnit}`}
                  </span>
                </Property>
                <Property label={t`Incerteza (U)`}>
                  {standard.uncertainty != null ? (
                    <span className="font-mono tabular-nums">
                      {`±${formatCertifiedNumber(standard.uncertainty)}${uncertaintyUnit}`}
                    </span>
                  ) : null}
                </Property>
                <Property label="k">
                  <span className="font-mono tabular-nums">
                    {formatCertifiedNumber(standard.coverageFactor, '')}
                  </span>
                </Property>
              </dl>
            ) : null}
          </div>
        </RecordSection>

        <StandardSpcPanel standardId={id} />

        <RecordSection title={t`Documento do certificado`}>
          <StandardCertificateDocumentPanel standard={standard} />
        </RecordSection>

        <RecordActivity
          label={t`Atividade do padrão`}
          events={timelineEvents}
        />
      </RecordLayout>

      <ConfirmActionDialog
        open={pending?.open === true && pending.action === 'out-of-tolerance'}
        onOpenChange={(open) => {
          if (!open) closePending()
        }}
        title={t`Marcar ${standardName} como fora de tolerância?`}
        description={t`O padrão passa a “Fora de tolerância” e só volta a “Ativo” com a renovação do certificado. Depois, avalie o impacto nos certificados emitidos no painel de recall desta página.`}
        confirmLabel={t`Marcar fora de tolerância`}
        destructive
        pending={statusMutation.isPending}
        onConfirm={() => statusMutation.mutate('OUT_OF_TOLERANCE')}
      />
      <ConfirmActionDialog
        open={pending?.open === true && pending.action === 'delete'}
        onOpenChange={(open) => {
          if (!open) closePending()
        }}
        title={t`Remover ${standardName}?`}
        description={t`O padrão sai da lista e deixa de poder ser escolhido em novas calibrações. Certificados já emitidos com ele não são alterados.`}
        confirmLabel={t`Remover padrão`}
        destructive
        pending={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
      />
    </>
  )
}

/** Whether any row has a value in this column: a column of dashes goes. */
function hasAny<T>(rows: ReadonlyArray<T>, pick: (row: T) => unknown) {
  return rows.some((row) => {
    const value = pick(row)
    return value !== null && value !== undefined && value !== ''
  })
}

/**
 * A column heading with its unit (and shared k) on a muted line under the
 * label, the same form as the calibration's results table.
 */
function UnitHeading({
  label,
  unit,
  coverageFactor,
}: {
  label: string
  unit?: string | null | undefined
  coverageFactor?: string | null | undefined
}) {
  const detail = [unit, coverageFactor ? `k = ${coverageFactor}` : null]
    .filter((part): part is string => typeof part === 'string' && part !== '')
    .join(', ')
  return (
    <span className="flex flex-col">
      {label}
      {detail ? (
        <span className="font-normal text-muted-foreground text-xs">
          {detail}
        </span>
      ) : null}
    </span>
  )
}

/**
 * One column of a value table, formatted the certified way and lined up on
 * the decimal comma (blanks after the last digit, never zeros; the minus is a
 * true minus sign in `AlignedCell`).
 */
function numberColumn(
  values: ReadonlyArray<number | null | undefined>,
): ReadonlyArray<string> {
  return alignDecimalColumn(values.map((value) => formatCertifiedNumber(value)))
}

function CertifiedValuesTable({
  caption,
  values,
}: {
  /** A muted line over the table when the section holds more than one. */
  caption?: string
  values: CertifiedValue[]
}) {
  // A unit (and k) every row shares goes once in the header; otherwise each
  // row keeps its own in a column. A column no row fills is not drawn.
  const unit = sharedValue(values.map((cv) => cv.unit))
  const k = sharedValue(values.map((cv) => cv.coverageFactor))
  const kLabel = k === undefined ? undefined : formatCertifiedNumber(k)
  const show = {
    maxError: hasAny(values, (cv) => cv.maxError),
    drift: hasAny(values, (cv) => cv.drift),
    buoyancy: hasAny(values, (cv) => cv.buoyancy),
    k: kLabel === undefined && hasAny(values, (cv) => cv.coverageFactor),
  }
  const wide = show.maxError || show.drift || show.buoyancy || show.k
  const cols = {
    value: numberColumn(values.map((cv) => cv.value)),
    uncertainty: numberColumn(values.map((cv) => cv.uncertainty)),
    maxError: numberColumn(values.map((cv) => cv.maxError)),
    drift: numberColumn(values.map((cv) => cv.drift)),
    buoyancy: numberColumn(values.map((cv) => cv.buoyancy)),
    k: numberColumn(values.map((cv) => cv.coverageFactor)),
  }
  return (
    <div className="flex flex-col gap-2">
      {caption ? (
        <p className="text-muted-foreground text-sm">{caption}</p>
      ) : null}
      <ValueTable
        label={caption ?? t`Valores certificados`}
        scrollY={values.length > 12}
        minWidth={wide ? 'min-w-[44rem]' : 'min-w-[28rem]'}
      >
        <TableHeader>
          <TableRow>
            <TableHead className="align-bottom">{t`Nominal`}</TableHead>
            <TableHead numeric className="align-bottom">
              <UnitHeading
                label={t({ message: 'Valor', context: 'measured value' })}
                unit={unit}
              />
            </TableHead>
            <TableHead numeric className="align-bottom">
              <UnitHeading
                label={t`Incerteza U`}
                unit={unit}
                coverageFactor={kLabel}
              />
            </TableHead>
            {unit === undefined ? (
              <TableHead className="align-bottom">{t`Unidade`}</TableHead>
            ) : null}
            {show.maxError ? (
              <TableHead numeric className="align-bottom">
                <UnitHeading label={t`Erro máx.`} unit={unit} />
              </TableHead>
            ) : null}
            {show.drift ? (
              <TableHead numeric className="align-bottom">
                <UnitHeading label={t`Deriva`} unit={unit} />
              </TableHead>
            ) : null}
            {show.buoyancy ? (
              <TableHead numeric className="align-bottom">
                <UnitHeading label={t`Empuxo`} unit={unit} />
              </TableHead>
            ) : null}
            {show.k ? (
              <TableHead numeric className="align-bottom">
                k
              </TableHead>
            ) : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {values.map((cv, index) => (
            <TableRow key={`${cv.nominal}-${index}`}>
              <TableCell className="font-mono">{cv.nominal}</TableCell>
              <TableCell numeric className={NUMERIC_CELL}>
                <AlignedCell value={cols.value[index] ?? ''} />
              </TableCell>
              <TableCell numeric className={NUMERIC_CELL}>
                <AlignedCell value={cols.uncertainty[index] ?? ''} />
              </TableCell>
              {unit === undefined ? (
                <TableCell className="text-muted-foreground">
                  {cv.unit || <EmptyValue />}
                </TableCell>
              ) : null}
              {show.maxError ? (
                <TableCell numeric className={NUMERIC_CELL}>
                  <AlignedCell value={cols.maxError[index] ?? ''} />
                </TableCell>
              ) : null}
              {show.drift ? (
                <TableCell numeric className={NUMERIC_CELL}>
                  <AlignedCell value={cols.drift[index] ?? ''} />
                </TableCell>
              ) : null}
              {show.buoyancy ? (
                <TableCell numeric className={NUMERIC_CELL}>
                  <AlignedCell value={cols.buoyancy[index] ?? ''} />
                </TableCell>
              ) : null}
              {show.k ? (
                <TableCell numeric className={NUMERIC_CELL}>
                  <AlignedCell value={cols.k[index] ?? ''} />
                </TableCell>
              ) : null}
            </TableRow>
          ))}
        </TableBody>
      </ValueTable>
    </div>
  )
}

/** The channel-level figures a channel summary row can carry. */
function channelSummaryColumns(channels: ReadonlyArray<MetrologyChannel>) {
  return {
    value: hasAny(channels, (channel) => channel.value),
    correction: hasAny(channels, (channel) => channel.correction),
    uncertainty: hasAny(channels, (channel) => channel.uncertainty),
    k: hasAny(channels, (channel) => channel.coverageFactor),
  }
}

/**
 * The channels of a multi-quantity standard. The summary table (one row per
 * channel) only when it says something the points do not: a channel whose
 * figures all live in its calibrated points is read from those. Each
 * channel's points follow, under a plain caption when there are several.
 */
function ChannelsTable({ channels }: { channels: MetrologyChannel[] }) {
  if (channels.length === 0) {
    return null
  }
  const show = channelSummaryColumns(channels)
  const hasSummaryFigures =
    show.value || show.correction || show.uncertainty || show.k
  const withPoints = channels.filter(
    (channel) => (channel.points?.length ?? 0) > 0,
  )
  const showSummary = hasSummaryFigures || withPoints.length < channels.length
  const cols = {
    value: numberColumn(channels.map((channel) => channel.value)),
    correction: numberColumn(channels.map((channel) => channel.correction)),
    uncertainty: numberColumn(channels.map((channel) => channel.uncertainty)),
    k: numberColumn(channels.map((channel) => channel.coverageFactor)),
  }

  return (
    <div className="flex flex-col gap-5">
      {showSummary ? (
        <ValueTable label={t`Canais metrológicos`} minWidth="min-w-[36rem]">
          <TableHeader>
            <TableRow>
              <TableHead>{t`Canal`}</TableHead>
              <TableHead>{t`Chave`}</TableHead>
              <TableHead>{t`Unidade`}</TableHead>
              {show.value ? (
                <TableHead numeric>
                  {t({ message: 'Valor', context: 'measured value' })}
                </TableHead>
              ) : null}
              {show.correction ? (
                <TableHead numeric>{t`Correção`}</TableHead>
              ) : null}
              {show.uncertainty ? (
                <TableHead numeric>{t`Incerteza U`}</TableHead>
              ) : null}
              {show.k ? <TableHead numeric>k</TableHead> : null}
              <TableHead numeric>{t`Pontos`}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {channels.map((channel, index) => (
              <TableRow key={channel.key}>
                <TableCell>{channel.label}</TableCell>
                <TableCell className="font-mono text-muted-foreground">
                  {channel.key}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {channel.unit || <EmptyValue />}
                </TableCell>
                {show.value ? (
                  <TableCell numeric className={NUMERIC_CELL}>
                    <AlignedCell value={cols.value[index] ?? ''} />
                  </TableCell>
                ) : null}
                {show.correction ? (
                  <TableCell numeric className={NUMERIC_CELL}>
                    <AlignedCell value={cols.correction[index] ?? ''} />
                  </TableCell>
                ) : null}
                {show.uncertainty ? (
                  <TableCell numeric className={NUMERIC_CELL}>
                    <AlignedCell value={cols.uncertainty[index] ?? ''} />
                  </TableCell>
                ) : null}
                {show.k ? (
                  <TableCell numeric className={NUMERIC_CELL}>
                    <AlignedCell value={cols.k[index] ?? ''} />
                  </TableCell>
                ) : null}
                <TableCell numeric>{channel.points?.length ?? 0}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </ValueTable>
      ) : null}
      {withPoints.map((channel) => (
        <ChannelPointsTable
          key={channel.key}
          channel={channel}
          // One channel: the section's description already names it.
          caption={channels.length > 1}
        />
      ))}
    </div>
  )
}

function ChannelPointsTable({
  channel,
  caption,
}: {
  channel: MetrologyChannel
  caption: boolean
}) {
  const points = channel.points ?? []
  if (points.length === 0) return null
  const channelLabel = channel.label
  const pointCount = points.length
  const unit = sharedValue(points.map((point) => point.unit))
  const k = sharedValue(points.map((point) => point.coverageFactor))
  const kLabel = k === undefined ? undefined : formatCertifiedNumber(k)
  const show = {
    indication: hasAny(points, (point) => point.indication),
    mean: hasAny(points, (point) => point.meanReading),
    correction: hasAny(points, (point) => point.correction),
    uncertainty: hasAny(points, (point) => point.uncertainty),
    k: kLabel === undefined && hasAny(points, (point) => point.coverageFactor),
    dof: points.some(
      (point) =>
        point.degreesOfFreedom != null ||
        point.degreesOfFreedomOperator === 'infinity',
    ),
  }

  const cols = {
    reference: numberColumn(points.map((point) => point.reference)),
    indication: numberColumn(points.map((point) => point.indication)),
    mean: numberColumn(points.map((point) => point.meanReading)),
    correction: numberColumn(points.map((point) => point.correction)),
    uncertainty: numberColumn(points.map((point) => point.uncertainty)),
    k: numberColumn(points.map((point) => point.coverageFactor)),
  }

  return (
    <div className="flex flex-col gap-2">
      {caption ? (
        <p className="text-muted-foreground text-sm">
          {t`${channelLabel} · ${plural(pointCount, {
            0: '0 pontos calibrados',
            one: '# ponto calibrado',
            other: '# pontos calibrados',
          })}`}
        </p>
      ) : null}
      <ValueTable
        label={t`${channelLabel}: pontos calibrados`}
        minWidth="min-w-[36rem]"
      >
        <TableHeader>
          <TableRow>
            <TableHead numeric className="align-bottom">
              <UnitHeading label={t`Referência`} unit={unit} />
            </TableHead>
            {show.indication ? (
              <TableHead numeric className="align-bottom">
                <UnitHeading label={t`Indicação`} unit={unit} />
              </TableHead>
            ) : null}
            {show.mean ? (
              <TableHead numeric className="align-bottom">
                <UnitHeading label={t`Média`} unit={unit} />
              </TableHead>
            ) : null}
            {show.correction ? (
              <TableHead numeric className="align-bottom">
                <UnitHeading
                  label={t({
                    message: 'Tendência',
                    context: 'bias of a standard',
                  })}
                  unit={unit}
                />
              </TableHead>
            ) : null}
            {show.uncertainty ? (
              <TableHead numeric className="align-bottom">
                <UnitHeading
                  label={t`Incerteza U`}
                  unit={unit}
                  coverageFactor={kLabel}
                />
              </TableHead>
            ) : null}
            {unit === undefined ? (
              <TableHead className="align-bottom">{t`Unidade`}</TableHead>
            ) : null}
            {show.k ? (
              <TableHead numeric className="align-bottom">
                k
              </TableHead>
            ) : null}
            {show.dof ? (
              <TableHead numeric className="align-bottom">
                {t`Graus de liberdade`}
              </TableHead>
            ) : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {points.map((point, index) => (
            <TableRow key={`${channel.key}-${index}`}>
              <TableCell numeric className={NUMERIC_CELL}>
                <AlignedCell value={cols.reference[index] ?? ''} />
              </TableCell>
              {show.indication ? (
                <TableCell numeric className={NUMERIC_CELL}>
                  <AlignedCell value={cols.indication[index] ?? ''} />
                </TableCell>
              ) : null}
              {show.mean ? (
                <TableCell numeric className={NUMERIC_CELL}>
                  <AlignedCell value={cols.mean[index] ?? ''} />
                </TableCell>
              ) : null}
              {show.correction ? (
                <TableCell numeric className={NUMERIC_CELL}>
                  <AlignedCell value={cols.correction[index] ?? ''} />
                </TableCell>
              ) : null}
              {show.uncertainty ? (
                <TableCell numeric className={NUMERIC_CELL}>
                  <AlignedCell value={cols.uncertainty[index] ?? ''} />
                </TableCell>
              ) : null}
              {unit === undefined ? (
                <TableCell className="text-muted-foreground">
                  {point.unit || <EmptyValue />}
                </TableCell>
              ) : null}
              {show.k ? (
                <TableCell numeric className={NUMERIC_CELL}>
                  <AlignedCell value={cols.k[index] ?? ''} />
                </TableCell>
              ) : null}
              {show.dof ? (
                <TableCell numeric className={NUMERIC_CELL}>
                  {formatDegreesOfFreedom(point)}
                </TableCell>
              ) : null}
            </TableRow>
          ))}
        </TableBody>
      </ValueTable>
    </div>
  )
}

function StandardDetailSkeleton() {
  return (
    <PageContainer width="wide" aria-busy="true">
      <div className="flex flex-col gap-4">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-40 w-full rounded-2xl" />
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <Skeleton className="h-96 rounded-2xl" />
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    </PageContainer>
  )
}

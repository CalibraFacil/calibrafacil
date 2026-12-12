import { CheckIcon, TriangleAlertIcon } from 'lucide-react'
import { formatInstant } from '@calibra-facil/shared/format'
import { labCalendarDayKey } from '@calibra-facil/shared/calendar-date'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { DataPlateStrip } from '@calibra-facil/ui/data-plate'
import { Spinner } from '@calibra-facil/ui/spinner'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'

import type { MethodInputField } from '@/features/methods/runtime/types'
import type { JobData } from '@/features/jobs/execution'
import { isDesktopCloudOnlyUnavailableSnapshot } from '@/runtime/sync-status-model'
import {
  useBrowserOnlineStatus,
  useOptionalSyncStatus,
} from '@/runtime/sync-status'
import type { buildAssetSpecSummaryItems } from '../execute-page-helpers'
import { BENCH_ELEMENT } from './bench-model'

/**
 * The bench's meta row after the calibration code (codes in mono only):
 * instrument and tag · method and version · the point in work · the
 * conditions recorded. The customer heads the Preparação step.
 */
export function BenchMetaStrip({
  job,
  point,
  environmentSummary,
}: {
  job: JobData
  /** "Ponto 3/11" when a readings row is active. */
  point: { index: number; total: number } | null
  environmentSummary: string | null
}) {
  return (
    <DataPlateStrip
      items={[
        {
          id: 'asset',
          label: 'Instrumento',
          value: (
            <>
              <span className="inline-block max-w-[10rem] truncate align-bottom text-foreground sm:max-w-none">
                {job.assetName}
              </span>
              {job.assetTag ? (
                <span className="ms-1.5 font-mono text-[0.8125rem] tabular-nums">
                  {job.assetTag}
                </span>
              ) : null}
            </>
          ),
        },
        {
          id: 'method',
          label: 'Método',
          value: (
            <span
              className="block max-w-48 truncate xl:max-w-64"
              title={`${job.methodSnapshot.methodName} · v${job.methodSnapshot.methodVersion}`}
            >
              {job.methodSnapshot.methodName} · v
              {job.methodSnapshot.methodVersion}
            </span>
          ),
          hideOnPhone: true,
        },
        ...(point
          ? [
              {
                id: 'point',
                label: 'Ponto',
                value: (
                  <span className="tabular-nums">
                    Ponto {point.index + 1}/{point.total}
                  </span>
                ),
                emphasis: true,
              },
            ]
          : []),
        ...(environmentSummary
          ? [
              {
                id: 'environment',
                label: 'Condições ambientais',
                value: environmentSummary,
                hideOnPhone: true,
              },
            ]
          : []),
      ]}
    />
  )
}

/** Where a save lands: the cloud, or this computer's local store (desktop). */
export type BenchSaveTarget = 'cloud' | 'device' | 'device-offline'

export function useBenchSaveTarget(): BenchSaveTarget {
  const sync = useOptionalSyncStatus()
  const isDesktop = sync?.isDesktop ?? false
  const isBrowserOnline = useBrowserOnlineStatus(isDesktop)
  if (!sync || !isDesktop) return 'cloud'
  return isDesktopCloudOnlyUnavailableSnapshot(sync, { isBrowserOnline })
    ? 'device-offline'
    : 'device'
}

/** "14:02:11" today, "09/12/2026, 14:02:11" another day (lab time zone). */
function formatSavedAt(savedAt: Date, now: Date): string {
  const full = formatInstant(savedAt, 'date-time-seconds')
  return labCalendarDayKey(savedAt) === labCalendarDayKey(now)
    ? (full.split(', ')[1] ?? full)
    : full
}

/** A save this session made: when, and where it landed. */
export type BenchLastSave = { at: Date; target: BenchSaveTarget }

/**
 * The top bar's save state: whether the readings on screen are safe, and
 * where. It only claims a save this session made: on open it says "Ainda não
 * salvo nesta sessão" (the job's last update is not a readings save). A save
 * made offline on the desktop is kept on this computer and goes to the cloud
 * when the connection returns.
 */
export function BenchSaveState({
  isDirty,
  isSaving,
  lastSave,
  draftKept,
}: {
  isDirty: boolean
  isSaving: boolean
  /** The last save this session made, null before the first. */
  lastSave: BenchLastSave | null
  /** Unsaved readings are also kept in this browser's local draft. */
  draftKept: boolean
}) {
  if (isSaving) {
    return (
      <span className="inline-flex items-center gap-1.5">
        <Spinner className="size-3.5" />
        Salvando…
      </span>
    )
  }
  if (isDirty) {
    return (
      <span className="inline-flex items-center gap-1.5 text-foreground">
        <span
          aria-hidden
          className={cn(
            'size-1.5 shrink-0 rounded-full',
            STATUS_TONE.warning.dot,
          )}
        />
        Alterações não salvas
        {draftKept ? (
          <span className="text-muted-foreground max-sm:hidden">
            · cópia guardada neste aparelho
          </span>
        ) : null}
      </span>
    )
  }
  if (!lastSave) {
    return <span>Ainda não salvo nesta sessão</span>
  }
  const check = (
    <CheckIcon aria-hidden className={cn('size-3.5', STATUS_TONE.ok.text)} />
  )
  if (lastSave.target === 'device-offline') {
    return (
      <span className="inline-flex items-center gap-1.5">
        {check}
        Salvo no dispositivo · sincroniza ao conectar
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1.5">
      {check}
      <span>
        Salvo{lastSave.target === 'device' ? ' no dispositivo' : ''}{' '}
        <span className="tabular-nums">
          {/* Deliberate live-clock read: "today" is the moment of render. */}
          {/* oxlint-disable-next-line react/purity */}
          {formatSavedAt(lastSave.at, new Date())}
        </span>
      </span>
    </span>
  )
}

/**
 * The instrument's characteristics the readings are checked against (label
 * in sans, value in mono), and the specifications the method needs that the
 * instrument's record lacks: those block the save and the submit.
 */
export function BenchInstrumentSummary({
  job,
  assetSpecSummaryItems,
  missingAssetSpecFields,
}: {
  job: JobData
  assetSpecSummaryItems: ReturnType<typeof buildAssetSpecSummaryItems>
  missingAssetSpecFields: MethodInputField[]
}) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-pretty font-medium text-sm">
        <span>
          {job.customerName} · {job.assetName}
        </span>
        {job.assetTag ? (
          <span className="ms-1.5 font-mono font-normal text-[0.8125rem] text-muted-foreground tabular-nums">
            {job.assetTag}
          </span>
        ) : null}
      </p>
      {assetSpecSummaryItems.length > 0 ? (
        <dl
          aria-label="Características do instrumento"
          className="flex flex-wrap gap-x-6 gap-y-2"
        >
          {assetSpecSummaryItems.map((item) => (
            <div key={item.key} className="flex flex-col gap-0.5">
              <dt className="text-label text-muted-foreground">{item.label}</dt>
              <dd className="font-mono text-sm tabular-nums">
                {item.value}
                {item.unit ? (
                  <span className="ms-1 font-sans text-muted-foreground text-xs">
                    {item.unit}
                  </span>
                ) : null}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      {missingAssetSpecFields.length > 0 ? (
        <Alert
          variant="error"
          id={BENCH_ELEMENT.assetSpecs}
          tabIndex={-1}
          className="scroll-mt-4 outline-none"
        >
          <TriangleAlertIcon />
          <AlertTitle>O instrumento não tem todas as especificações</AlertTitle>
          <AlertDescription>
            <ul>
              {missingAssetSpecFields.map((field) => (
                <li key={field.key}>
                  Falta a especificação obrigatória “{field.label}”.
                </li>
              ))}
            </ul>
            <p>Complete o cadastro do instrumento para salvar as leituras.</p>
          </AlertDescription>
        </Alert>
      ) : null}
    </div>
  )
}

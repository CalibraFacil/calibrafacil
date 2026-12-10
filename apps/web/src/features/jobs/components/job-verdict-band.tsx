import { HugeiconsIcon } from '@hugeicons/react'
import { SignalTile, StatStrip } from '@calibra-facil/ui/stat-strip'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'
import type { JobVerdict } from '@/features/jobs/detail-model'
import {
  VERDICT_EMBLEM_CLASS,
  VERDICT_PRESENTATION,
  VERDICT_TEXT_CLASS,
  buildVerdictTiles,
} from '../verdict-presentation'

/**
 * The verdict hero of a job under work: the conformity verdict on the left,
 * the evidence behind it (points in tolerance, criteria, environment,
 * traceability, expanded uncertainty) as one strip on the right. One card:
 * the strip drops its own frame and shares the verdict's border.
 */
export function JobVerdictBand({ verdict }: { verdict: JobVerdict }) {
  const presentation = VERDICT_PRESENTATION[verdict.level]
  // Before any reading exists the tiles are a preview of what review will
  // check, not findings: nothing is painted as a failure yet.
  const tiles = buildVerdictTiles(verdict).map((tile) =>
    verdict.hasData
      ? tile
      : { ...tile, tone: 'neutral' as const, statusText: '' },
  )

  return (
    <section
      aria-label="Veredito de conformidade"
      className="grid min-w-0 overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-xs/5 not-dark:bg-clip-padding lg:grid-cols-[minmax(16rem,20rem)_minmax(0,1fr)]"
    >
      <div
        className={cn(
          'flex items-start gap-3 border-b p-4 sm:p-5 lg:border-e lg:border-b-0',
          STATUS_TONE[presentation.tone].tile,
        )}
      >
        <span
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-xl',
            VERDICT_EMBLEM_CLASS[presentation.tone],
          )}
        >
          <HugeiconsIcon icon={presentation.icon} className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="font-medium text-muted-foreground text-xs">
            Veredito de conformidade
          </p>
          <p
            className={cn(
              'mt-0.5 text-balance font-semibold text-lg leading-snug',
              VERDICT_TEXT_CLASS[presentation.tone],
            )}
          >
            {presentation.label}
          </p>
          <p className="mt-1 text-pretty text-muted-foreground text-sm">
            {presentation.description}
          </p>
        </div>
      </div>
      <StatStrip
        columns={tiles.length > 4 ? 5 : 4}
        aria-label="Evidência do veredito"
        className="rounded-none border-0 shadow-none *:data-[slot=stat-strip-grid]:h-full"
      >
        {tiles.map((tile) => (
          <SignalTile
            key={tile.key}
            icon={tile.icon}
            label={
              <>
                {tile.label}
                {tile.statusText ? (
                  <span className="sr-only">: {tile.statusText}</span>
                ) : null}
              </>
            }
            value={tile.value}
            hint={tile.hint}
            tone={tile.tone}
          />
        ))}
      </StatStrip>
    </section>
  )
}

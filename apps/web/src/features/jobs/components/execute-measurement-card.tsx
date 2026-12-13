import { plural, t } from '@lingui/core/macro'
import { ExecuteSection } from './execute-section'
import { EccentricityIndicator } from '@/components/eccentricity-indicator'
import {
  getEccentricityIndicatorVariant,
  resolveSelectedIndicatorPosition,
  type JobData,
} from '@/features/jobs/execution'
import type { ReactNode } from 'react'

export function ExecuteMeasurementCard({
  open,
  onOpenChange,
  step,
  complete,
  job,
  manualFieldCount,
  eccentricityFieldCount,
  selectedIndicatorPosition,
  eccentricityIndicatorVariant,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  step?: number
  complete?: boolean
  job: JobData
  manualFieldCount: number
  eccentricityFieldCount: number
  selectedIndicatorPosition: ReturnType<typeof resolveSelectedIndicatorPosition>
  eccentricityIndicatorVariant: ReturnType<
    typeof getEccentricityIndicatorVariant
  >
  children: ReactNode
}) {
  return (
    <ExecuteSection
      step={step}
      complete={complete}
      open={open}
      onOpenChange={onOpenChange}
      title={t`Leituras`}
      status={
        <span className="text-muted-foreground text-sm tabular-nums">
          {plural(manualFieldCount, {
            0: '0 campos',
            one: '# campo',
            other: '# campos',
          })}
        </span>
      }
      description={`${job.methodSnapshot.methodName} v${job.methodSnapshot.methodVersion}`}
      contentClassName="gap-5"
    >
      {eccentricityIndicatorVariant !== null &&
        eccentricityFieldCount === 0 && (
          <EccentricityIndicator
            value={selectedIndicatorPosition}
            variant={eccentricityIndicatorVariant}
            readOnly
          />
        )}
      {children}
    </ExecuteSection>
  )
}

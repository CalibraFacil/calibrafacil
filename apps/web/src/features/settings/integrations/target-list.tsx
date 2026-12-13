import type { ReactNode } from 'react'
import { ChevronDownIcon, TriangleAlertIcon } from 'lucide-react'
import { plural, t } from '@lingui/core/macro'

import type {
  IntegrationRunMode,
  IntegrationScheduleFrequency,
} from '@calibra-facil/shared'
import { cn } from '@calibra-facil/ui/utils'
import { Button } from '@calibra-facil/ui/button'
import { Spinner } from '@calibra-facil/ui/spinner'
import {
  Menu,
  MenuPopup,
  MenuGroup,
  MenuItem,
  MenuGroupLabel,
  MenuSeparator,
  MenuTrigger,
} from '@calibra-facil/ui/menu'
import { Progress } from '@calibra-facil/ui/progress'
import {
  formatIntegrationDateTime,
  getIntegrationTargetSummary,
  getTargetSpecificWarnings,
  integrationCoveragePercentage,
  integrationScheduleStatusLabel,
  integrationTargetMeta,
} from '@/features/settings/integrations-model'
import type { IntegrationSummary, SyncTarget } from '@/features/settings/types'
import type { ConnectorMutations } from './mutations'

type ScheduleChoice = {
  label: string
  mode: IntegrationRunMode
  frequency?: IntegrationScheduleFrequency
}

const scheduleChoices = (): ScheduleChoice[] => [
  { label: t`Manual`, mode: 'manual_only' },
  { label: t`Diário`, mode: 'scheduled', frequency: 'daily' },
  { label: t`Semanal`, mode: 'scheduled', frequency: 'weekly' },
  { label: t`Desligado`, mode: 'disabled' },
]

function activeScheduleLabel(mode: IntegrationRunMode, frequency: string) {
  if (mode === 'disabled') return t`Desligado`
  if (mode === 'scheduled')
    return frequency === 'weekly' ? t`Semanal` : t`Diário`
  return t`Manual`
}

export function IntegrationTargetList({
  className,
  integration,
  renderExtra,
  schedule,
  sync,
  targets,
}: {
  className?: string
  integration: IntegrationSummary
  /** Optional per-target slot (mapping editor + preview for the generic ERP). */
  renderExtra?: (target: SyncTarget) => ReactNode
  schedule: ConnectorMutations['schedule']
  sync: ConnectorMutations['sync']
  targets: readonly SyncTarget[]
}) {
  return (
    <div className={cn('grid gap-3 @lg:grid-cols-2', className)}>
      {targets.map((target) => {
        const summary = getIntegrationTargetSummary(integration, target)
        const meta = integrationTargetMeta(target)
        const percentage = integrationCoveragePercentage(summary.coverage)
        const targetWarnings = getTargetSpecificWarnings(summary)
        const scheduleStatus = integrationScheduleStatusLabel(
          summary.schedule.status,
        )
        const scheduleStatusProblem =
          summary.schedule.status === 'blocked' ||
          summary.schedule.status === 'failing'
        // Scope pending state to the actual target being mutated so triggering
        // sync/schedule on one row doesn't disable every other row's button.
        const thisTargetSyncing =
          sync.isPending && sync.variables?.target === target
        const thisTargetRescheduling =
          schedule.isPending && schedule.variables?.target === target

        return (
          <div
            key={target}
            className="flex flex-col rounded-lg bg-card p-3.5 ring-1 ring-inset ring-border/70"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold leading-none">
                  {meta.label}
                </p>
                <p className="mt-1 text-xs text-pretty text-muted-foreground">
                  {meta.description}
                </p>
              </div>
              <Menu>
                <MenuTrigger
                  render={
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 shrink-0 gap-1 px-2 text-xs active:scale-[0.96]"
                      disabled={thisTargetRescheduling}
                    />
                  }
                >
                  {scheduleStatusProblem ? (
                    <TriangleAlertIcon className="size-3.5 text-destructive-foreground" />
                  ) : null}
                  {activeScheduleLabel(
                    summary.schedule.mode,
                    summary.schedule.frequency,
                  )}
                  <ChevronDownIcon className="size-3.5" />
                </MenuTrigger>
                <MenuPopup align="end" className="w-44">
                  <MenuGroup>
                    <MenuGroupLabel>{t`Agendamento`}</MenuGroupLabel>
                    {scheduleChoices().map((choice) => {
                      const active =
                        choice.mode === summary.schedule.mode &&
                        (choice.mode !== 'scheduled' ||
                          choice.frequency === summary.schedule.frequency)
                      return (
                        <MenuItem
                          key={choice.label}
                          onClick={() =>
                            schedule.mutate({
                              target,
                              mode: choice.mode,
                              frequency: choice.frequency,
                            })
                          }
                          className={cn(
                            active && 'font-medium text-foreground',
                          )}
                        >
                          {choice.label}
                          {active ? (
                            <span className="ml-auto text-xs text-muted-foreground">
                              {t`atual`}
                            </span>
                          ) : null}
                        </MenuItem>
                      )
                    })}
                  </MenuGroup>
                  <MenuSeparator />
                  <div className="px-2 py-1.5 text-xs text-muted-foreground">
                    {t`Status: ${scheduleStatus}`}
                  </div>
                </MenuPopup>
              </Menu>
            </div>

            <div className="mt-3 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">{t`Cobertura remota`}</span>
                <span className="font-medium tabular-nums">
                  {summary.coverage.linkedCount}/{summary.coverage.localCount}
                </span>
              </div>
              <Progress value={percentage} />
            </div>

            <p className="mt-2.5 text-xs text-muted-foreground">
              {summary.lastSuccessfulRunAt
                ? t`Último sucesso · ${{ date: formatIntegrationDateTime(summary.lastSuccessfulRunAt) }}`
                : t`Ainda não sincronizado`}
              {summary.consecutiveFailures > 0
                ? ` · ${plural(
                    { failures: summary.consecutiveFailures },
                    {
                      0: '0 falhas seguidas',
                      one: '# falha seguida',
                      other: '# falhas seguidas',
                    },
                  )}`
                : ''}
            </p>

            {targetWarnings.length > 0 ? (
              <ul className="mt-2.5 space-y-1">
                {targetWarnings.map((warning) => (
                  <li
                    key={`${warning.target}:${warning.code}`}
                    className={cn(
                      'flex items-start gap-1.5 text-xs text-pretty',
                      warning.severity === 'error'
                        ? 'text-destructive-foreground'
                        : 'text-warning-foreground',
                    )}
                  >
                    <TriangleAlertIcon className="mt-0.5 size-3.5 shrink-0" />
                    <span>{warning.message}</span>
                  </li>
                ))}
              </ul>
            ) : null}

            {renderExtra ? (
              <div className="mt-3">{renderExtra(target)}</div>
            ) : null}

            <div className="mt-3 flex justify-end pt-1">
              <Button
                size="sm"
                className="active:scale-[0.96]"
                onClick={() => sync.mutate({ target })}
                disabled={thisTargetSyncing || summary.blocked}
              >
                {thisTargetSyncing ? (
                  <>
                    <Spinner className="mr-1.5 size-3.5" />
                    {t`Sincronizando…`}
                  </>
                ) : (
                  meta.syncLabel
                )}
              </Button>
            </div>
          </div>
        )
      })}
    </div>
  )
}

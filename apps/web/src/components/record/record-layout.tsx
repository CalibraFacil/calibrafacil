import { t } from '@lingui/core/macro'
import { useState, type ReactNode } from 'react'

import { PageContainer } from '@calibra-facil/ui/page-container'
import {
  BlockedStageNote,
  type StageTab,
  StageTabsList,
  StageTabTrigger,
  useBlockedStageNote,
} from '@calibra-facil/ui/stage-tabs'
import { Tabs, TabsContent } from '@calibra-facil/ui/tabs'
import { cn } from '@calibra-facil/ui/utils'

/**
 * The skeleton of every record page (direction B, "evidência + trilho de
 * decisão"):
 *
 * - the `RecordHeader` (back link, one title line, one identity line);
 * - record-wide notices (an amendment, a failed render), only when they exist;
 * - the evidence column (stage tabs, then the stage's evidence in flat
 *   sections 32 px apart, `Atividade` last) beside a 320 px rail that stays
 *   in view (`sticky`) from `xl` up: the `NextActionCard`, then the
 *   `PropertiesList`. Below `xl` (one column) the rail opens up: the
 *   `NextActionCard` comes first, right after the header (the consequence and
 *   the checks before the evidence), and the rest of the rail (the
 *   properties) follows the evidence. On a phone the card's commands become a
 *   bar fixed to the bottom of the screen, so the page keeps room for it
 *   (`phoneBar`), more when the bar also carries a reason.
 */
export function RecordLayout({
  header,
  notices,
  children,
  rail,
  railLabel: railLabelProp,
  phoneBar = false,
}: {
  header: ReactNode
  notices?: ReactNode
  /** The evidence column. */
  children: ReactNode
  /** The rail: the next-action card, then the properties. */
  rail: ReactNode
  railLabel?: string
  /** The next-action card pins its commands to the bottom on a phone. */
  phoneBar?: boolean
}) {
  const railLabel = railLabelProp ?? t`Próximo passo e propriedades`
  return (
    <PageContainer
      width="wide"
      className={cn(
        'gap-5',
        phoneBar &&
          'max-md:pb-24 max-md:has-[[data-slot=record-command-note]:not(:empty)]:pb-36',
      )}
      data-slot="record-layout"
    >
      {header}
      {notices}
      <div className="grid min-w-0 items-start gap-x-8 gap-y-8 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div
          className="flex min-w-0 flex-col gap-8"
          data-slot="record-evidence"
        >
          {children}
        </div>
        {/* Below xl the aside does not box its children: the next-action
            card takes the first row of the grid (order-first), the rest
            follows the evidence. */}
        <aside
          aria-label={railLabel}
          className="flex min-w-0 flex-col gap-6 max-xl:contents xl:sticky xl:top-6"
          data-slot="record-rail"
        >
          {rail}
        </aside>
      </div>
    </PageContainer>
  )
}

/**
 * The stage tabs of a workflow record: its stages only (never history; the
 * activity is a section at the end), each tab carrying the progress (a check
 * once done, the selection underline and a caption saying who acts for the
 * current one, a lock and what unlocks it for a future one). A blocked stage
 * does not open; a tap shows its reason under the list. Key the component by
 * the record's status so a status change opens the new current stage.
 */
export function RecordStages<TValue extends string>({
  label,
  stages,
  defaultValue,
  panels,
}: {
  /** Accessible name of the tab list ("Etapas da calibração"). */
  label: string
  stages: ReadonlyArray<StageTab<TValue>>
  /** The stage the record is in (opened first). */
  defaultValue: TValue
  panels: Record<TValue, ReactNode>
}) {
  const [tab, setTab] = useState<TValue>(defaultValue)
  const blocked = useBlockedStageNote(stages)
  // A tab that became blocked (the record moved back) falls to the default.
  const active = stages.some(
    (stage) => stage.value === tab && stage.state === 'blocked',
  )
    ? defaultValue
    : tab

  return (
    <Tabs
      value={active}
      onValueChange={(value) => {
        if (blocked.intercept(String(value))) return
        const next = stages.find((stage) => stage.value === value)
        if (next) setTab(next.value)
      }}
      className="min-w-0 gap-6"
    >
      <div className="flex min-w-0 flex-col gap-2">
        <StageTabsList activeValue={active} aria-label={label}>
          {stages.map((stage) => (
            <StageTabTrigger key={stage.value} stage={stage} />
          ))}
        </StageTabsList>
        <BlockedStageNote stage={blocked.note} />
      </div>
      {stages.map((stage) => (
        <TabsContent
          key={stage.value}
          value={stage.value}
          className="mt-0 flex min-w-0 flex-col gap-8"
        >
          {stage.state === 'blocked' ? null : panels[stage.value]}
        </TabsContent>
      ))}
    </Tabs>
  )
}

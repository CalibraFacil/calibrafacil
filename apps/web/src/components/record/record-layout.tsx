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

export function RecordLayout({
  topBar,
  header,
  notices,
  children,
  rail,
  railLabel: railLabelProp,
  phoneBar = false,
}: {
  topBar?: ReactNode
  header: ReactNode
  notices?: ReactNode
  children: ReactNode
  rail: ReactNode
  railLabel?: string
  phoneBar?: boolean
}) {
  const railLabel = railLabelProp ?? t`Próximo passo e propriedades`
  return (
    <>
      {topBar}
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
          <aside
            aria-label={railLabel}
            className="flex min-w-0 flex-col gap-6 max-xl:contents xl:sticky xl:top-6"
            data-slot="record-rail"
          >
            {rail}
          </aside>
        </div>
      </PageContainer>
    </>
  )
}

export function RecordStages<TValue extends string>({
  label,
  stages,
  defaultValue,
  panels,
}: {
  label: string
  stages: ReadonlyArray<StageTab<TValue>>
  defaultValue: TValue
  panels: Record<TValue, ReactNode>
}) {
  const [tab, setTab] = useState<TValue>(defaultValue)
  const blocked = useBlockedStageNote(stages)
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

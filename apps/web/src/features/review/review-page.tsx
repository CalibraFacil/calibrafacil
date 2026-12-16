import { ChevronLeftIcon } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'

import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { Kbd } from '@calibra-facil/ui/kbd'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { SplitView } from '@calibra-facil/ui/split-view'
import { useIsMobile } from '@calibra-facil/ui/use-mobile'
import { useMountEffect } from '@calibra-facil/ui/use-mount-effect'

import {
  PANEL_COLLAPSED_KEY,
  panelCollapsedStore,
  useSingleKeyShortcuts,
} from '@/app/shell/shell-preferences'
import { ListHeader, type ListFact } from '@/components/list/list-header'
import { SavedViewTabs } from '@/components/list/saved-view-tabs'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import { useCurrentRole } from '@/hooks/use-current-role'
import { buildJobReviewModel } from '@/features/jobs/detail-model'
import { jobDetailQueryOptions } from '@/features/jobs/queries'
import { apiRouteParam } from '@/lib/route-identifiers'

import {
  CalibrationDecision,
  type ReviewDecision,
} from './components/calibration-decision'
import { CalibrationEvidence } from './components/calibration-evidence'
import { DecisionReceipt, outcomeSentence } from './components/decision-receipt'
import { RecordDecision, RecordEvidence } from './components/record-evidence'
import { ReviewQueueList } from './components/review-queue-list'
import { useReviewQueues } from './queries'
import {
  REVIEW_TAB_DEFS,
  daysSinceLabel,
  jobPageId,
  nextItemAfter,
  resolveReviewTab,
  resolveSelectedItem,
  visibleReviewTabs,
} from './review-model'
import { type ReviewSearch, type ReviewTab } from './review-search'
import { useMinuteClock } from './use-minute-clock'

export type ReviewPageProps = ReviewSearch & {
  onChange: (next: ReviewSearch, options?: { replace?: boolean }) => void
}

export function ReviewPage({ tab, item, onChange }: ReviewPageProps) {
  const role = useCurrentRole()
  const visible = visibleReviewTabs(role)
  const { activeOrganizationId } = useDashboardContextState()
  const queues = useReviewQueues(activeOrganizationId, visible)
  const keyboard = useSingleKeyShortcuts()
  const isMobile = useIsMobile()
  const [decision, setDecision] = useState<ReviewDecision | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const [phoneBar, setPhoneBar] = useState<HTMLElement | null>(null)
  const now = useMinuteClock()

  useCollapsedViewsPanel()

  const activeTab = resolveReviewTab(tab, visible)

  const queue = activeTab ? queues[activeTab] : null
  const ids = useMemo(
    () => (queue ? queue.items.map((entry) => entry.id) : []),
    [queue],
  )
  const selection = resolveSelectedItem(
    ids,
    item,
    queue ? !queue.isLoading && queue.error === null : false,
  )
  const selectedId = selection.id
  const selected = queue?.items.find((entry) => entry.id === selectedId) ?? null
  const selectedJob = selected?.ref.kind === 'job' ? selected.ref.job : null

  const jobPage = selectedJob ? jobPageId(selectedJob) : ''
  const jobDetail = useQuery({
    ...jobDetailQueryOptions({ id: jobPage, apiJobId: apiRouteParam(jobPage) }),
    enabled: selectedJob !== null,
  })
  const job = selectedJob && jobDetail.data ? jobDetail.data : null
  const review = useMemo(() => (job ? buildJobReviewModel(job) : null), [job])

  if (!activeTab || !queue) {
    return (
      <div className="flex flex-col gap-4">
        <ListHeader title={t`Decisões`} />
        <Alert variant="info">
          <AlertTitle>
            <Trans>Nada para você decidir aqui</Trans>
          </AlertTitle>
          <AlertDescription>
            <Trans>
              As decisões (aprovar calibrações, publicar métodos, dispor NC,
              verificar CAPA e avaliar competências) são do administrador ou do
              proprietário do laboratório.
            </Trans>
          </AlertDescription>
        </Alert>
      </div>
    )
  }

  const def = REVIEW_TAB_DEFS[activeTab]
  const select = (id: string) => onChange({ tab: activeTab, item: id })
  const counts = visible.map((entry) => queues[entry].count)
  const waiting = counts.every((count) => count !== undefined)
    ? counts.reduce<number>((sum, count) => sum + (count ?? 0), 0)
    : undefined
  const oldest = queues.calibrations.items.find(
    (entry) => entry.ref.kind === 'job' && entry.ref.job.status === 'REVIEW',
  )
  const oldestAge = oldest ? daysSinceLabel(oldest.since, now) : null
  const facts: ListFact[] = [
    ...(waiting !== undefined
      ? [{ id: 'waiting', label: t`${waiting} aguardando você` }]
      : []),
    ...(oldestAge && visible.includes('calibrations')
      ? [
          {
            id: 'oldest',
            label: t`calibração mais antiga atualizada ${oldestAge}`,
          },
        ]
      : []),
  ]
  const updatedAt = Math.max(
    0,
    ...queue.sources.map((source) => source.dataUpdatedAt),
  )
  const showDetailOnPhone = isMobile && item !== undefined && selected !== null

  const backToList = showDetailOnPhone ? (
    <div className="px-(--page-gutter) pt-4 md:hidden">
      <Button
        variant="ghost"
        size="sm"
        onClick={() => onChange({ tab: activeTab })}
      >
        <ChevronLeftIcon aria-hidden />
        <Trans>Voltar à fila</Trans>
      </Button>
    </div>
  ) : null

  const evidence = !selected ? (
    selection.missing ? null : (
      <p className="p-6 text-muted-foreground text-sm">{def.empty}</p>
    )
  ) : selected.ref.kind === 'job' ? (
    job && review ? (
      <>
        {backToList}
        <CalibrationEvidence
          key={job.jobId}
          job={job}
          review={review}
          organizationId={activeOrganizationId}
        />
      </>
    ) : jobDetail.error ? (
      <p className="p-6 text-pretty text-muted-foreground text-sm">
        {openFailedText(selected.code, jobDetail.error.message)}
      </p>
    ) : (
      <EvidenceSkeleton />
    )
  ) : (
    <>
      {backToList}
      <RecordEvidence key={selected.id} item={selected} />
    </>
  )
  const detail = (
    <>
      {evidence}
      <div ref={setPhoneBar} className="sticky bottom-0 z-10 xl:hidden" />
    </>
  )

  const aside = !selected ? null : selected.ref.kind === 'job' ? (
    job && review ? (
      <CalibrationDecision
        key={job.jobId}
        job={job}
        review={review}
        nextId={nextItemAfter(ids, selected.id)}
        phoneBar={phoneBar}
        onDecided={(next) => {
          setDecision(next)
          setAnnouncement(decisionAnnouncement(next))
          onChange(
            { tab: activeTab, ...(next.next ? { item: next.next } : {}) },
            { replace: true },
          )
        }}
      />
    ) : null
  ) : (
    <RecordDecision key={selected.id} item={selected} />
  )

  return (
    <div className="-mx-(--page-gutter) -mt-6 -mb-10 flex h-[calc(100svh-3rem)] min-h-0 flex-col md:h-svh lg:-mt-8">
      <div className="flex flex-col gap-3 border-b px-(--page-gutter) pt-6 pb-3 lg:pt-8">
        <ListHeader title={t`Decisões`} facts={facts} updatedAt={updatedAt} />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SavedViewTabs
            label={t`Tipos de decisão`}
            value={activeTab}
            onValueChange={(next: ReviewTab) => onChange({ tab: next })}
            views={visible.map((entry) => ({
              value: entry,
              label: REVIEW_TAB_DEFS[entry].label,
              ...(queues[entry].count !== undefined
                ? { count: queues[entry].count }
                : {}),
            }))}
          />
          {keyboard ? (
            <p className="hidden items-center gap-1.5 text-muted-foreground text-xs md:flex">
              <Kbd>J</Kbd>
              <Kbd>K</Kbd>
              <Trans>próxima / anterior</Trans>
            </p>
          ) : null}
        </div>
      </div>
      {decision ? (
        <DecisionReceipt
          key={`${decision.code}-${decision.outcome}`}
          decision={decision}
          onDismiss={() => {
            focusQueueItem(selectedId)
            setDecision(null)
          }}
        />
      ) : null}
      {selection.missing ? (
        <Alert
          variant="warning"
          role="status"
          className="rounded-none border-x-0 border-t-0"
        >
          <AlertTitle>{t`${selection.missing} não está nesta fila`}</AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-2">
            <Trans>
              O link aponta para um item que já foi decidido, saiu da fila ou
              não pertence a ela. Nenhum outro item foi aberto no lugar.
            </Trans>
            <Button
              size="xs"
              variant="outline"
              onClick={() => onChange({ tab: activeTab }, { replace: true })}
            >
              <Trans>Abrir a fila</Trans>
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
      <p
        id="review-announcer"
        className="sr-only"
        role="status"
        aria-live="polite"
      >
        {announcement}
      </p>
      <SplitView
        className="min-h-0 flex-1"
        listLabel={def.listLabel}
        detailLabel={t`Evidência`}
        asideLabel={t`Decisão`}
        mobilePane={showDetailOnPhone ? 'detail' : 'list'}
        list={
          <ReviewQueueList
            label={def.listLabel}
            sources={queue.sources}
            selectedId={selectedId}
            onSelect={select}
            keyboard={keyboard}
            empty={def.empty}
            now={now}
          />
        }
        detail={detail}
        aside={aside}
      />
    </div>
  )
}

function decisionAnnouncement(decision: ReviewDecision): string {
  const what = outcomeSentence(decision.code, decision.outcome)
  const next = decision.next
  return next
    ? t`${what} Abrindo ${next}.`
    : t`${what} Não há outro item nesta fila.`
}

function openFailedText(code: string, message: string) {
  return t`Não foi possível abrir ${code}: ${message}`
}

function focusQueueItem(id: string | null) {
  const row = Array.from(
    document.querySelectorAll<HTMLElement>('[data-review-item]'),
  ).find((element) => element.dataset.reviewItem === id)
  const target = row ?? document.querySelector<HTMLElement>('[role=listbox]')
  target?.focus()
}

function EvidenceSkeleton() {
  return (
    <div className="flex flex-col gap-4 p-6" aria-busy="true">
      <Skeleton className="h-6 w-48" />
      <Skeleton className="h-32 w-full rounded-xl" />
      <Skeleton className="h-48 w-full rounded-xl" />
    </div>
  )
}

function useCollapsedViewsPanel() {
  useMountEffect(() => {
    const before = panelCollapsedStore.get(PANEL_COLLAPSED_KEY)
    if (!before) panelCollapsedStore.set(PANEL_COLLAPSED_KEY, true)
    return () => {
      if (!before && panelCollapsedStore.get(PANEL_COLLAPSED_KEY)) {
        panelCollapsedStore.set(PANEL_COLLAPSED_KEY, false)
      }
    }
  })
}

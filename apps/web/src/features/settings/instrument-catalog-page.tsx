import { i18n } from '@lingui/core'
import { msg, plural, t } from '@lingui/core/macro'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type {
  CatalogReview,
  PendingCatalogModel,
} from '@calibra-facil/contracts'
import { formatInstant } from '@calibra-facil/shared/format'
import { modelDisplayName } from '@calibra-facil/instrument-catalog/plate'
import { toast } from '@calibra-facil/ui/toast-facade'
import { FileTextIcon, InfoIcon } from 'lucide-react'

import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Badge } from '@calibra-facil/ui/badge'
import { Button } from '@calibra-facil/ui/button'
import { Skeleton } from '@calibra-facil/ui/skeleton'

import { calibraApi } from '@/utils/api'
import { settingsKeys } from '@/features/settings/keys'
import { useInstrumentCatalogReviewData } from '@/features/settings/queries'
import { assetKeys } from '@/features/assets/keys'
import { approvalStatusLabel } from '@/features/assets/catalog-form'

import {
  RowList,
  SettingsEmpty,
  SettingsLoadError,
  SettingsPage,
  SettingsRow,
  SettingsSection,
} from './settings-page'

const PAGE_TITLE = msg`Fabricantes e modelos`
const PAGE_DESCRIPTION = msg`O catálogo que o cadastro de instrumentos oferece, montado das aprovações de modelo do Inmetro. Modelos novos só aparecem no cadastro depois de aceitos aqui.`

function syncSummary(review: CatalogReview): string {
  const run = review.lastRun
  if (!review.syncEnabled) {
    return t`Desligada nesta instalação. O catálogo usa a carga inicial que vem com o sistema.`
  }
  if (!run) return t`Ligada; ainda não rodou.`
  const when = formatInstant(run.finishedAt ?? run.startedAt)
  switch (run.outcome) {
    case 'blocked':
      return t`A última leitura (${when}) parou: o site do Inmetro recusou a consulta.`
    case 'error':
      return t`A última leitura (${when}) falhou e será tentada na próxima semana.`
    default: {
      const acts = run.actsNew
      const models = run.modelsNew
      return t`Última leitura em ${when}: ${acts} atos novos, ${models} modelos para conferir.`
    }
  }
}

function PendingRow({
  model,
  canDecide,
  busy,
  onDecide,
}: {
  model: PendingCatalogModel
  canDecide: boolean
  busy: boolean
  onDecide: (decision: 'accepted' | 'rejected') => void
}) {
  const title = `${model.brand} · ${modelDisplayName(model.model, model.family)}`
  const approval = model.approval
  return (
    <SettingsRow
      data-testid="pending-model"
      title={title}
      badges={
        <>
          {model.family ? <Badge variant="outline">{t`Família`}</Badge> : null}
          {model.part === 'indicator' ? (
            <Badge variant="outline">{t`Indicador`}</Badge>
          ) : null}
        </>
      }
      subtitle={
        approval ? (
          <span className="flex flex-wrap items-center gap-x-1.5">
            <span>{approval.name}</span>
            <span aria-hidden>·</span>
            <span>{approvalStatusLabel(approval.status)}</span>
            {approval.pdfUrl ? (
              <a
                href={approval.pdfUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-0.5 underline underline-offset-2 hover:text-foreground"
              >
                <FileTextIcon className="size-3" aria-hidden />
                {t`PDF`}
              </a>
            ) : null}
          </span>
        ) : (
          t`Sem portaria ligada`
        )
      }
      actions={
        canDecide ? (
          <>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => onDecide('rejected')}
            >
              {t`Recusar`}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => onDecide('accepted')}
            >
              {t`Aceitar`}
            </Button>
          </>
        ) : null
      }
    >
      {approval?.ementa ? (
        <p className="mt-2 line-clamp-2 text-muted-foreground text-xs">
          {approval.ementa}
        </p>
      ) : null}
    </SettingsRow>
  )
}

export function InstrumentCatalogSettingsPage() {
  const queryClient = useQueryClient()
  const review = useInstrumentCatalogReviewData()
  const decide = useMutation({
    mutationFn: (input: {
      modelIds: string[]
      decision: 'accepted' | 'rejected'
    }) => calibraApi.instrumentCatalog.decide({ body: input }),
    onSuccess: (result, input) => {
      void queryClient.invalidateQueries({
        queryKey: settingsKeys.instrumentCatalogReview,
      })
      void queryClient.invalidateQueries({ queryKey: assetKeys.catalogAll })
      const changed = result.changed
      toast.success(
        input.decision === 'accepted'
          ? plural(changed, {
              0: 'Nenhum modelo mudou: já tinham sido decididos',
              one: '# modelo aceito: já aparece no cadastro',
              other: '# modelos aceitos: já aparecem no cadastro',
            })
          : plural(changed, {
              0: 'Nenhum modelo mudou: já tinham sido decididos',
              one: '# modelo recusado',
              other: '# modelos recusados',
            }),
      )
    },
    onError: (error) => toast.error(error.message),
  })

  const header = {
    title: i18n._(PAGE_TITLE),
    description: i18n._(PAGE_DESCRIPTION),
  }

  if (review.isLoading) {
    return (
      <SettingsPage {...header}>
        <div className="space-y-4" aria-busy="true">
          <Skeleton className="h-20 w-full rounded-xl" />
          <Skeleton className="h-40 w-full rounded-xl" />
        </div>
      </SettingsPage>
    )
  }

  if (!review.data) {
    return (
      <SettingsPage {...header}>
        <SettingsLoadError
          error={review.error}
          what={t`o catálogo de fabricantes e modelos`}
          onRetry={() => void review.refetch()}
          retrying={review.isRefetching}
        />
      </SettingsPage>
    )
  }

  const data = review.data
  const brands = data.counts.brands
  const models = data.counts.models
  const acts = data.counts.approvals
  const pendingIds = data.pending.map((model) => model.id)

  return (
    <SettingsPage
      {...header}
      meta={[
        { label: t`${brands} marcas` },
        { label: t`${models} modelos no cadastro` },
        { label: t`${acts} portarias` },
      ]}
    >
      <div className="flex flex-col">
        <SettingsSection
          id="leitura-semanal"
          title={t`Leitura semanal do Inmetro`}
          description={t`Às segundas, o sistema lê com calma a consulta pública de portarias de aprovação de modelo e guarda os modelos novos para conferência.`}
        >
          <RowList>
            <SettingsRow
              title={t`Consulta de legislação, classe PAM`}
              badges={
                <Badge variant={data.syncEnabled ? 'success' : 'outline'}>
                  {data.syncEnabled ? t`Ligada` : t`Desligada`}
                </Badge>
              }
              subtitle={syncSummary(data)}
            />
          </RowList>
        </SettingsSection>

        <SettingsSection
          id="conferencia"
          title={t`Modelos para conferir`}
          description={t`Confira marca, modelo e portaria antes de aceitar: o que for aceito passa a ser sugerido a todos no cadastro de instrumentos. Recusado, não volta a ser proposto.`}
        >
          {data.canDecide ? null : (
            <Alert variant="info">
              <InfoIcon aria-hidden />
              <AlertTitle>{t`Só leitura`}</AlertTitle>
              <AlertDescription>
                {t`O catálogo é o mesmo para todos os laboratórios desta instalação; quem confere é o laboratório que a administra.`}
              </AlertDescription>
            </Alert>
          )}
          {data.pending.length === 0 ? (
            <SettingsEmpty
              titleAs="h3"
              title={t`Nada para conferir`}
              description={t`Quando a leitura semanal trouxer modelos novos, eles aparecem aqui.`}
            />
          ) : (
            <>
              {data.canDecide && data.pending.length > 1 ? (
                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={decide.isPending}
                    onClick={() =>
                      decide.mutate({
                        modelIds: pendingIds,
                        decision: 'accepted',
                      })
                    }
                  >
                    {t`Aceitar todos`}
                  </Button>
                </div>
              ) : null}
              <RowList>
                {data.pending.map((model) => (
                  <PendingRow
                    key={model.id}
                    model={model}
                    canDecide={data.canDecide}
                    busy={decide.isPending}
                    onDecide={(decision) =>
                      decide.mutate({ modelIds: [model.id], decision })
                    }
                  />
                ))}
              </RowList>
            </>
          )}
        </SettingsSection>
      </div>
    </SettingsPage>
  )
}

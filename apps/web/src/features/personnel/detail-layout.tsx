import { assetTypeLabel } from '@calibra-facil/shared/asset-type-catalog'
import { Link, Outlet, useLocation } from '@tanstack/react-router'
import { CalendarDaysIcon, UsersIcon } from 'lucide-react'
import { t } from '@lingui/core/macro'

import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { PageContainer } from '@calibra-facil/ui/page-container'
import {
  PageHeader,
  PageTabs,
  type PageMetaItem,
} from '@calibra-facil/ui/page-header'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { useCompetenceDetailData } from '@/features/personnel/queries'
import { useCompetenceCommands } from '@/features/personnel/competence-commands'
import { CompetenceStatusBadge } from '@/features/personnel/components/status-badges'
import {
  competenceExpiry,
  formatCompetenceDate,
} from '@/features/personnel/detail-model'
import { IconTile } from '@/shared/icon-tile'

type DetailTab = 'detail' | 'training' | 'audit'

function activeTabOf(pathname: string, id: string): DetailTab {
  if (pathname.startsWith(`/dashboard/personnel/${id}/training`)) {
    return 'training'
  }
  if (pathname.startsWith(`/dashboard/personnel/${id}/audit`)) return 'audit'
  return 'detail'
}

export function CompetenceDetailLayout({ id }: { id: string }) {
  const location = useLocation()
  const {
    data: competence,
    isLoading,
    error,
    refetch,
  } = useCompetenceDetailData(id)
  const commands = useCompetenceCommands(
    id,
    competence
      ? {
          id: competence.id,
          status: competence.status,
          userId: competence.userId,
          userName: competence.userName,
        }
      : undefined,
  )

  if (isLoading) {
    return (
      <PageContainer width="wide" aria-busy="true">
        <div className="flex flex-col gap-3">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-8 w-72" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <Skeleton className="h-9 w-80 max-w-full" />
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="flex flex-col gap-6">
            <Skeleton className="h-16 w-full rounded-xl" />
            <Skeleton className="h-48 w-full rounded-xl" />
          </div>
          <Skeleton className="h-80 w-full rounded-xl" />
        </div>
      </PageContainer>
    )
  }

  if (error || !competence) {
    return (
      <PageContainer>
        <PageHeader
          title={t`Competência`}
          back={{
            label: t`Competências do pessoal`,
            render: <Link to="/dashboard/personnel" />,
          }}
        />
        <Alert variant="error">
          <AlertTitle>{t`Não foi possível carregar a competência`}</AlertTitle>
          <AlertDescription>
            {error?.message ??
              t`Ela pode ter sido removida ou você não tem acesso a ela.`}
          </AlertDescription>
          <div className="mt-2">
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              {t`Tentar novamente`}
            </Button>
          </div>
        </Alert>
      </PageContainer>
    )
  }

  const activeTab = activeTabOf(location.pathname, id)
  const expiry = competenceExpiry(competence.status, competence.expiresAt)
  const qualifiedOn = formatCompetenceDate(competence.qualifiedAt)
  const expiresOn = formatCompetenceDate(competence.expiresAt)
  const expiryLabel = expiry?.label ?? ''

  const meta: PageMetaItem[] = [
    {
      label:
        assetTypeLabel(competence.assetTypeSlug, competence.assetTypeName) ??
        t`Escopo geral`,
    },
    ...(competence.qualifiedAt
      ? [
          {
            label: t`Qualificada em ${qualifiedOn}`,
            icon: CalendarDaysIcon,
          },
        ]
      : []),
    ...(competence.expiresAt
      ? [
          {
            label: expiry
              ? t`${expiryLabel} (${expiresOn})`
              : t`Validade ${expiresOn}`,
            tone:
              expiry?.tone === 'critical' || expiry?.tone === 'warning'
                ? expiry.tone
                : undefined,
          },
        ]
      : []),
  ]

  return (
    <PageContainer width="wide">
      <PageHeader
        back={{
          label: t`Competências do pessoal`,
          render: <Link to="/dashboard/personnel" />,
        }}
        media={<IconTile icon={UsersIcon} />}
        title={competence.userName ?? t`Técnico`}
        titleAdornment={<CompetenceStatusBadge status={competence.status} />}
        meta={meta}
        primaryAction={commands.primaryAction}
        actions={commands.actions}
        menuActions={commands.menuActions}
        tabs={
          <PageTabs
            value={activeTab}
            items={[
              {
                value: 'detail',
                label: t`Detalhes`,
                render: <Link to="/dashboard/personnel/$id" params={{ id }} />,
              },
              {
                value: 'training',
                label: t`Treinamentos`,
                count: competence.trainingRecords.length,
                render: (
                  <Link
                    to="/dashboard/personnel/$id/training"
                    params={{ id }}
                  />
                ),
              },
              {
                value: 'audit',
                label: t`Histórico`,
                render: (
                  <Link to="/dashboard/personnel/$id/audit" params={{ id }} />
                ),
              },
            ]}
          />
        }
      />

      <div className="min-w-0">
        <Outlet />
      </div>

      {commands.dialogs}
    </PageContainer>
  )
}

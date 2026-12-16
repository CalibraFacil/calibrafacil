import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { MARK_TYPE_REGISTRY } from '@calibra-facil/shared/country/marks'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader, PageTabs } from '@calibra-facil/ui/page-header'

import { marksPageName, formatDay } from './display'
import { useMarkOverview } from './queries'

export type MarksTab = 'pending' | 'repair' | 'sealing' | 'accountability'

export function MarksLayout({
  active,
  title,
  primaryAction,
  children,
}: {
  active: MarksTab | null
  title?: string
  primaryAction?: ReactNode
  children: ReactNode
}) {
  const overview = useMarkOverview()
  const data = overview.data?.data
  const authorization = data?.authorizations[0] ?? null
  const kind = authorization?.kind ?? null
  const countOf = (role: 'repair' | 'sealing') =>
    data?.stock
      .filter((row) => MARK_TYPE_REGISTRY[row.markType].role === role)
      .reduce((sum, row) => sum + row.available + row.withTechnicians, 0)
  const pendingCount = data
    ? data.pending.overdueReports +
      data.pending.pendingNotices +
      data.pending.spoiledNotSent.length
    : undefined
  const validUntil = authorization?.validUntil
    ? formatDay(authorization.validUntil)
    : null
  const number = authorization?.number ?? ''
  return (
    <PageContainer>
      <PageHeader
        title={title ?? marksPageName(kind)}
        description={
          authorization
            ? validUntil
              ? t`Autorização ${number} · válida até ${validUntil}`
              : t`Autorização ${number}`
            : undefined
        }
        primaryAction={primaryAction}
        back={
          active === null
            ? {
                label: marksPageName(kind),
                render: <Link to="/dashboard/marks" />,
              }
            : undefined
        }
        tabs={
          active === null ? undefined : (
            <PageTabs
              value={active}
              aria-label={t`Seções das marcas`}
              items={[
                {
                  value: 'pending',
                  label: t`Pendências`,
                  count: pendingCount,
                  render: <Link to="/dashboard/marks" />,
                },
                {
                  value: 'repair',
                  label: t`Marcas de reparo`,
                  count: countOf('repair'),
                  render: (
                    <Link
                      to="/dashboard/marks/$section"
                      params={{ section: 'repair' }}
                    />
                  ),
                },
                {
                  value: 'sealing',
                  label: t`Marcas de selagem`,
                  count: countOf('sealing'),
                  render: (
                    <Link
                      to="/dashboard/marks/$section"
                      params={{ section: 'sealing' }}
                    />
                  ),
                },
                {
                  value: 'accountability',
                  label: t`Prestação de contas`,
                  count: data?.pendingReportCount,
                  render: (
                    <Link
                      to="/dashboard/marks/$section"
                      params={{ section: 'accountability' }}
                    />
                  ),
                },
              ]}
            />
          )
        }
      />
      {children}
    </PageContainer>
  )
}

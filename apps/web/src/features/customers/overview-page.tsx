import { JobStatusBadge } from '@/features/jobs/components/job-status-badge'
import { Link } from '@tanstack/react-router'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  ArrowRight01Icon,
  Clock01Icon,
  DollarCircleIcon,
  Location01Icon,
  Mail01Icon,
  Call02Icon,
} from '@hugeicons/core-free-icons'
import { assetRouteId } from '@calibra-facil/shared/route-identifiers'
import { formatMoney } from '@calibra-facil/shared'

import {
  useCustomerAssetsData,
  useCustomerDetailData,
  useCustomerInvitationsData,
  useCustomerJobsData,
  useCustomerMembersData,
} from '@/features/customers/queries'
import {
  dueCountValue,
  qualificationPresentation,
  qualificationValidity,
  summarizeAssetDue,
} from '@/features/customers/due-model'
import { FLEET_DUE_SOON_DAYS } from '@calibra-facil/shared/fleet-due'
import { formatNumber } from '@calibra-facil/shared/format'
import { formatDate } from '@/features/assets/detail-model'
import { AssetFamilyTile } from '@/features/assets/components/asset-family-tile'
import { assetDueLabel } from '@/features/assets/components/columns'
import { Alert, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import {
  DetailsItem,
  DetailsList,
  DetailsSection,
} from '@calibra-facil/ui/details-list'
import { CalibrationIcon } from '@calibra-facil/ui/metrology-icons'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { SignalTile, StatStrip } from '@calibra-facil/ui/stat-strip'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'
import { jobRouteId } from '@/lib/route-identifiers'
import { EmptyState } from '@calibra-facil/ui/empty'

/** Same hover and focus ring as the shared `StackedRow`. */
const ROW_LINK_CLASS =
  'flex items-center gap-3 px-3.5 py-2.5 outline-none hover:bg-accent/48 focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset'

/** The customer's asset rows carry the joined type as untyped extras. */
function textOrNull(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

export function ClientOverviewTab({ id }: { id: string }) {
  const { data: customer, isLoading } = useCustomerDetailData(id)
  const customerId = customer?.id

  const { data: assetsData, isLoading: assetsLoading } = useCustomerAssetsData({
    customerId,
    page: 1,
    limit: 100,
    search: '',
  })
  const { data: jobsData, isLoading: jobsLoading } = useCustomerJobsData({
    customerId,
    page: 1,
    limit: 5,
    search: '',
    statusFilter: '',
  })
  const { data: members } = useCustomerMembersData(id)
  const { data: invitations } = useCustomerInvitationsData(id)

  if (isLoading) {
    return <OverviewSkeleton />
  }

  if (!customer) {
    return (
      <Alert variant="error">
        <AlertTitle>Cliente não encontrado.</AlertTitle>
      </Alert>
    )
  }

  const compliance = customer.compliance
  const qualification = qualificationPresentation(
    compliance?.qualificationStatus,
  )
  const validity = qualificationValidity(compliance?.qualificationExpiresAt)
  const financial = customer.financialSummary

  const assetItems = assetsData?.data ?? []
  const assetTotal = assetsData?.pagination?.total ?? assetItems.length
  const due = summarizeAssetDue(assetItems, new Date(), assetTotal)
  // The assets request is capped: a longer list makes these lower bounds, so a
  // zero must not read as "none overdue".
  const scannedHint = `entre os ${formatNumber(due.scanned)} primeiros`
  const attentionAssets = due.attention
    .slice(0, 5)
    .map((item) => assetItems.find((asset) => asset.id === item.id))
    .filter((asset) => asset !== undefined)

  const recentJobs = jobsData?.data ?? []
  const memberCount = members?.length ?? 0
  const pendingInvites =
    invitations?.filter((invite) => invite.status === 'pending').length ?? 0

  const address = customer.address
  const cityState = [address?.city, address?.state].filter(Boolean).join(' · ')
  const streetLine = [address?.street, address?.number]
    .filter(Boolean)
    .join(', ')
  const location = [streetLine, cityState].filter(Boolean).join(' — ')
  const telDigits = customer.phone ? customer.phone.replace(/\D/g, '') : ''

  return (
    <div className="flex flex-col gap-6">
      <StatStrip columns={4} aria-label="Situação do cliente">
        <SignalTile
          label="Instrumentos"
          value={assetsLoading ? '…' : String(assetTotal)}
          hint="cadastrados"
        />
        <SignalTile
          label="Calibração vencida"
          value={assetsLoading ? '…' : dueCountValue(due.overdue, due)}
          tone={due.overdue > 0 ? 'critical' : 'neutral'}
          hint={
            due.overdue > 0
              ? due.complete
                ? 'recalibrar'
                : `recalibrar · ${scannedHint}`
              : due.complete
                ? 'nenhuma em atraso'
                : `nenhuma ${scannedHint}`
          }
        />
        <SignalTile
          label={`A vencer em ${FLEET_DUE_SOON_DAYS} dias`}
          value={assetsLoading ? '…' : dueCountValue(due.dueSoon, due)}
          tone={due.dueSoon > 0 ? 'warning' : 'neutral'}
          hint={
            due.dueSoon > 0
              ? due.complete
                ? 'agendar'
                : `agendar · ${scannedHint}`
              : due.complete
                ? 'nenhuma no prazo'
                : `nenhuma ${scannedHint}`
          }
        />
        <SignalTile
          label="Saldo vencido"
          value={formatMoney(financial?.overdueBalanceCents ?? 0)}
          tone={financial?.overdueBalanceFlag ? 'critical' : 'neutral'}
          hint={
            financial?.overdueBalanceFlag
              ? `${formatNumber(financial.overdueDocumentsCount)} ${financial.overdueDocumentsCount === 1 ? 'documento' : 'documentos'}`
              : 'em dia'
          }
        />
      </StatStrip>

      <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          {attentionAssets.length > 0 ? (
            <DetailsSection
              title="Instrumentos que precisam de atenção"
              action={
                <Button
                  variant="ghost"
                  size="xs"
                  render={
                    <Link to="/dashboard/clients/$id/assets" params={{ id }} />
                  }
                >
                  Ver todos
                  <HugeiconsIcon icon={ArrowRight01Icon} />
                </Button>
              }
            >
              <ul className="divide-y overflow-hidden rounded-xl border bg-card shadow-xs/5">
                {attentionAssets.map((asset) => {
                  const dueLabel = assetDueLabel(asset)
                  return (
                    <li key={asset.id}>
                      <Link
                        to="/dashboard/assets/$id"
                        params={{ id: assetRouteId(asset) }}
                        className={ROW_LINK_CLASS}
                      >
                        <AssetFamilyTile
                          slug={textOrNull(asset.assetTypeSlug)}
                          name={textOrNull(asset.assetTypeName)}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium text-sm">
                            {asset.name}
                          </span>
                          <span className="block font-mono text-muted-foreground text-xs">
                            {asset.tag}
                          </span>
                        </span>
                        {dueLabel ? (
                          <span
                            className={cn(
                              'inline-flex shrink-0 items-center gap-1.5 font-medium text-xs',
                              STATUS_TONE[dueLabel.tone].text,
                            )}
                          >
                            <span
                              aria-hidden
                              className={cn(
                                'size-1.5 rounded-full',
                                STATUS_TONE[dueLabel.tone].dot,
                              )}
                            />
                            {dueLabel.text}
                          </span>
                        ) : null}
                        <span className="hidden w-24 shrink-0 text-end text-muted-foreground text-xs tabular-nums sm:block">
                          {formatDate(asset.nextCalibrationDate)}
                        </span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </DetailsSection>
          ) : null}

          <DetailsSection
            title="Calibrações recentes"
            action={
              <Button
                variant="ghost"
                size="xs"
                render={
                  <Link
                    to="/dashboard/clients/$id/calibrations"
                    params={{ id }}
                  />
                }
              >
                Ver todas
                <HugeiconsIcon icon={ArrowRight01Icon} />
              </Button>
            }
          >
            {jobsLoading ? (
              <div className="flex flex-col gap-2">
                {Array.from({ length: 3 }).map((_item, index) => (
                  <Skeleton key={index} className="h-12 rounded-xl" />
                ))}
              </div>
            ) : recentJobs.length === 0 ? (
              <div className="rounded-xl border bg-card">
                <EmptyState
                  size="sm"
                  icon={CalibrationIcon}
                  title="Nenhuma calibração ainda"
                  description="As calibrações abertas para este cliente aparecem aqui."
                />
              </div>
            ) : (
              <ul className="divide-y overflow-hidden rounded-xl border bg-card shadow-xs/5">
                {recentJobs.map((job) => (
                  <li key={job.id}>
                    <Link
                      to="/dashboard/jobs/$id"
                      params={{ id: jobRouteId(job) }}
                      className={ROW_LINK_CLASS}
                    >
                      <span className="w-28 shrink-0 whitespace-nowrap font-medium font-mono text-sm tabular-nums">
                        {job.jobId}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm">
                        {job.assetName || '—'}
                        {job.assetTag ? (
                          <span className="ml-1.5 font-mono text-muted-foreground text-xs">
                            {job.assetTag}
                          </span>
                        ) : null}
                      </span>
                      <JobStatusBadge
                        status={job.status}
                        className="shrink-0"
                      />
                      <span className="hidden w-24 shrink-0 text-end text-muted-foreground text-xs tabular-nums sm:block">
                        {formatDate(
                          job.performedAt ?? job.approvedAt ?? job.createdAt,
                        )}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </DetailsSection>
        </div>

        <aside className="flex min-w-0 flex-col gap-6">
          <DetailsSection
            title="Detalhes"
            action={
              <Button
                variant="ghost"
                size="xs"
                render={
                  <Link to="/dashboard/clients/$id/info" params={{ id }} />
                }
              >
                Editar
              </Button>
            }
          >
            <DetailsList>
              <DetailsItem label="E-mail" icon={Mail01Icon}>
                {customer.email ? (
                  <a
                    href={`mailto:${customer.email}`}
                    className="underline-offset-4 hover:underline"
                  >
                    {customer.email}
                  </a>
                ) : null}
              </DetailsItem>
              <DetailsItem label="Telefone" icon={Call02Icon}>
                {customer.phone ? (
                  <a
                    href={telDigits ? `tel:${telDigits}` : undefined}
                    className="underline-offset-4 hover:underline"
                  >
                    {customer.phone}
                  </a>
                ) : null}
              </DetailsItem>
              <DetailsItem label="Endereço" icon={Location01Icon}>
                {location || null}
              </DetailsItem>
              <DetailsItem label="Grupo">{customer.groupName}</DetailsItem>
            </DetailsList>
          </DetailsSection>

          <DetailsSection
            title="Qualificação"
            action={
              <Button
                variant="ghost"
                size="xs"
                render={
                  <Link
                    to="/dashboard/clients/$id/compliance"
                    params={{ id }}
                  />
                }
              >
                Ver
              </Button>
            }
          >
            <DetailsList>
              <DetailsItem label="Situação">
                {qualification ? (
                  <StatusBadge tone={qualification.tone}>
                    {qualification.label}
                  </StatusBadge>
                ) : null}
              </DetailsItem>
              <DetailsItem label="Válida até" icon={Clock01Icon}>
                {compliance?.qualificationExpiresAt ? (
                  <span className="flex flex-col">
                    <span className="tabular-nums">
                      {formatDate(compliance.qualificationExpiresAt)}
                    </span>
                    {validity.hint && validity.level !== 'valid' ? (
                      <span
                        className={cn(
                          'font-medium text-xs',
                          STATUS_TONE[validity.tone].text,
                        )}
                      >
                        {validity.hint}
                      </span>
                    ) : null}
                  </span>
                ) : null}
              </DetailsItem>
              <DetailsItem label="Contrato" mono>
                {compliance?.contractNumber ?? null}
              </DetailsItem>
            </DetailsList>
          </DetailsSection>

          <DetailsSection title="Faturamento">
            <DetailsList>
              <DetailsItem label="Docs. em aberto" mono>
                {String(financial?.openDocumentsCount ?? 0)}
              </DetailsItem>
              <DetailsItem label="Docs. vencidos" mono>
                <span
                  className={cn(
                    (financial?.overdueDocumentsCount ?? 0) > 0 &&
                      STATUS_TONE.critical.text,
                  )}
                >
                  {String(financial?.overdueDocumentsCount ?? 0)}
                </span>
              </DetailsItem>
              <DetailsItem label="Saldo em aberto" icon={DollarCircleIcon} mono>
                {formatMoney(financial?.openBalanceCents ?? 0)}
              </DetailsItem>
              <DetailsItem label="Saldo vencido" mono>
                <span
                  className={cn(
                    financial?.overdueBalanceFlag && STATUS_TONE.critical.text,
                  )}
                >
                  {formatMoney(financial?.overdueBalanceCents ?? 0)}
                </span>
              </DetailsItem>
            </DetailsList>
          </DetailsSection>

          <DetailsSection
            title="Acesso do cliente"
            action={
              <Button
                variant="ghost"
                size="xs"
                render={
                  <Link to="/dashboard/clients/$id/users" params={{ id }} />
                }
              >
                Gerenciar
              </Button>
            }
          >
            <DetailsList>
              <DetailsItem label="Usuários ativos" mono>
                {String(memberCount)}
              </DetailsItem>
              <DetailsItem label="Convites pendentes" mono>
                {String(pendingInvites)}
              </DetailsItem>
            </DetailsList>
          </DetailsSection>
        </aside>
      </div>
    </div>
  )
}

function OverviewSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-24 rounded-xl" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Skeleton className="h-64 rounded-xl" />
        <Skeleton className="h-80 rounded-xl" />
      </div>
    </div>
  )
}

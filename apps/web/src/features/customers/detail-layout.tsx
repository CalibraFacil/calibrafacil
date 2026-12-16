import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import type { ReactNode } from 'react'
import { Link, Outlet, useLocation, useNavigate } from '@tanstack/react-router'
import { CircleUserIcon, CopyIcon, PencilIcon, PlusIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

import { formatMoney } from '@calibra-facil/shared'
import { formatNumber } from '@calibra-facil/shared/format'
import { FLEET_DUE_SOON_DAYS } from '@calibra-facil/shared/fleet-due'
import type { ActionPanelAction } from '@calibra-facil/ui/action-panel'
import { Alert, AlertTitle } from '@calibra-facil/ui/alert'
import {
  CalibrationIcon,
  ServiceOrderIcon,
} from '@calibra-facil/ui/metrology-icons'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader, PageTabs } from '@calibra-facil/ui/page-header'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { toast } from '@calibra-facil/ui/toast-facade'

import {
  useCustomerAssetsData,
  useCustomerDetailData,
  useCustomerInvitationsData,
  useCustomerMembersData,
} from '@/features/customers/queries'
import {
  qualificationPresentation,
  qualificationValidity,
  summarizeAssetDue,
} from '@/features/customers/due-model'
import {
  openWorkSummary,
  useCustomerOpenWork,
} from '@/features/customers/open-work'
import {
  CUSTOMER_TABS,
  customerPrimaryCommand,
  customerSecondaryCommands,
  customerTabFor,
  customerTabOfView,
  type CustomerCommandId,
  type CustomerTab,
} from '@/features/customers/record-model'
import type { CustomerDetail } from '@/features/customers/types'
import { formatDate } from '@/features/assets/detail-model'
import { usePeekCan } from '@/components/list/peek-access'
import { NextActionCard } from '@/components/record/next-action-card'
import { PrimaryCommandButton } from '@/components/record/primary-command-button'
import { Property, PropertiesList } from '@/components/record/properties-list'
import { RecordHeader } from '@/components/record/record-header'
import { RecordLayout } from '@/components/record/record-layout'
import { EmailText } from '@/shared/email-text'
import {
  CountryNeededBadge,
  customerCountryName,
  customerNeedsCountry,
  primaryIdentifierOf,
} from '@/features/customers/components/customer-country'
import { subdivisionShort } from '@calibra-facil/shared/country'

const COMMAND_ICON: Record<CustomerCommandId, LucideIcon> = {
  'new-service-order': ServiceOrderIcon,
  'new-asset': PlusIcon,
  'new-calibration': CalibrationIcon,
  edit: PencilIcon,
  portal: CircleUserIcon,
  'copy-tax-id': CopyIcon,
}

function tabLink(tab: CustomerTab, id: string) {
  switch (tab) {
    case 'overview':
      return (
        <Link
          to="/dashboard/clients/$id/overview"
          params={{ id }}
          preload="intent"
        />
      )
    case 'assets':
      return (
        <Link
          to="/dashboard/clients/$id/assets"
          params={{ id }}
          preload="intent"
        />
      )
    case 'calibrations':
      return (
        <Link
          to="/dashboard/clients/$id/calibrations"
          params={{ id }}
          preload="intent"
        />
      )
    case 'orders':
      return (
        <Link
          to="/dashboard/clients/$id/orders"
          params={{ id }}
          preload="intent"
        />
      )
  }
}

export function ClientDetailLayout({ id }: { id: string }) {
  const location = useLocation()
  const { data: customer, isLoading } = useCustomerDetailData(id)
  const { data: assetsData } = useCustomerAssetsData({
    customerId: customer?.id,
    page: 1,
    limit: 100,
    search: '',
  })

  const view = customerTabOfView(customerTabFor(location.pathname, id))
  const tabs = (
    <PageTabs
      value={view}
      aria-label={t`Seções do cliente`}
      className="max-sm:[&_[role=tab]]:px-2!"
      items={CUSTOMER_TABS.map((tab) => ({
        value: tab.value,
        label: tab.label,
        render: tabLink(tab.value, id),
      }))}
    />
  )

  if (isLoading) {
    return (
      <PageContainer width="wide" aria-busy="true">
        <Skeleton className="h-5 w-24" />
        <Skeleton className="h-14 w-2/3" />
        {tabs}
        <Outlet />
      </PageContainer>
    )
  }

  if (!customer) {
    return (
      <PageContainer>
        <PageHeader
          back={{
            label: t`Clientes`,
            render: <Link to="/dashboard/clients" />,
          }}
          title={t`Cliente não encontrado`}
        />
        <Alert variant="error">
          <AlertTitle>
            {t`Este cliente não existe ou você não tem acesso a ele.`}
          </AlertTitle>
        </Alert>
      </PageContainer>
    )
  }

  const due = summarizeAssetDue(
    assetsData?.data ?? [],
    new Date(),
    assetsData?.pagination?.total,
  )

  return (
    <CustomerRecord
      customer={customer}
      routeId={id}
      assetTotal={assetsData?.pagination?.total}
      due={due}
      tabs={tabs}
    />
  )
}

function CustomerRecord({
  customer,
  routeId,
  assetTotal,
  due,
  tabs,
}: {
  customer: CustomerDetail
  routeId: string
  assetTotal: number | undefined
  due: ReturnType<typeof summarizeAssetDue>
  tabs: ReactNode
}) {
  const navigate = useNavigate()
  const can = usePeekCan()
  const openWork = useCustomerOpenWork(customer.id)
  const primary = customerPrimaryCommand(can, customer)
  const secondary = customerSecondaryCommands(can, customer, primary)
  const qualification = qualificationPresentation(
    customer.compliance?.qualificationStatus,
  )
  const prefill = { customerId: customer.id }

  const run = (commandId: CustomerCommandId) => {
    switch (commandId) {
      case 'new-service-order':
        void navigate({ to: '/dashboard/service-orders/new', search: prefill })
        return
      case 'new-asset':
        void navigate({ to: '/dashboard/assets/new', search: prefill })
        return
      case 'new-calibration':
        void navigate({ to: '/dashboard/jobs/new', search: prefill })
        return
      case 'edit':
        void navigate({
          to: '/dashboard/clients/$id/info',
          params: { id: routeId },
        })
        return
      case 'portal':
        void navigate({
          to: '/dashboard/clients/$id/users',
          params: { id: routeId },
        })
        return
      case 'copy-tax-id':
        void navigator.clipboard
          ?.writeText(primaryIdentifierOf(customer)?.value ?? '')
          .then(() =>
            toast.success(
              customer.country && customer.country !== 'BR'
                ? t`Identificador copiado`
                : t`CNPJ copiado`,
            ),
          )
          .catch(() => toast.error(t`Não foi possível copiar`))
    }
  }

  const actions: ActionPanelAction[] = (primary ? [primary] : [])
    .concat(secondary)
    .map((command) => {
      const Icon = COMMAND_ICON[command.id]
      return {
        id: command.id,
        label: command.label,
        icon: <Icon />,
        onSelect: () => run(command.id),
        ...(command.disabledReason
          ? { disabledReason: command.disabledReason }
          : {}),
      }
    })

  const primaryLink =
    primary?.id === 'new-asset' ? (
      <Link to="/dashboard/assets/new" search={prefill} />
    ) : primary?.id === 'new-calibration' ? (
      <Link to="/dashboard/jobs/new" search={prefill} />
    ) : (
      <Link to="/dashboard/service-orders/new" search={prefill} />
    )

  const identity: Array<{ key: string; node: ReactNode }> = []
  if (customer.tradeName && customer.tradeName !== customer.name) {
    identity.push({ key: 'trade-name', node: customer.tradeName })
  }
  const group = customer.group?.name ?? customer.groupName
  if (group) identity.push({ key: 'group', node: group })
  const address = customer.address
  const city = [
    address?.city,
    address?.subdivision ? subdivisionShort(address.subdivision) : null,
  ]
    .filter(Boolean)
    .join(' · ')
  if (city) identity.push({ key: 'city', node: city })
  const countryName = customerCountryName(customer)
  if (countryName) identity.push({ key: 'country', node: countryName })
  if (customerNeedsCountry(customer)) {
    identity.push({ key: 'country-needed', node: <CountryNeededBadge /> })
  }
  const identifier = primaryIdentifierOf(customer)

  return (
    <RecordLayout
      header={
        <RecordHeader
          label={t`Dados do cliente`}
          back={{
            label: t`Clientes`,
            render: <Link to="/dashboard/clients" />,
          }}
          title={customer.name}
          code={identifier?.value ?? null}
          status={
            qualification ? (
              <StatusBadge
                tone={qualification.tone}
                description={qualification.description}
              >
                {qualification.label}
              </StatusBadge>
            ) : null
          }
          identity={identity}
          actions={actions}
          actionsLabel={t`Ações do cliente`}
          primaryId={primary?.id}
        />
      }
      rail={
        <>
          <NextActionCard
            title={t`Trabalho em aberto`}
            description={
              openWork.loading
                ? t`Carregando o trabalho em aberto…`
                : openWorkSummary(openWork.counts)
            }
            primary={
              primary ? (
                <PrimaryCommandButton render={primaryLink}>
                  <PlusIcon />
                  {primary.label}
                </PrimaryCommandButton>
              ) : null
            }
          />
          <CustomerProperties
            customer={customer}
            routeId={routeId}
            assetTotal={assetTotal}
            due={due}
          />
        </>
      }
      phoneBar
    >
      {tabs}
      <div className="min-w-0">
        <Outlet />
      </div>
    </RecordLayout>
  )
}

function CustomerProperties({
  customer,
  routeId,
  assetTotal,
  due,
}: {
  customer: CustomerDetail
  routeId: string
  assetTotal: number | undefined
  due: ReturnType<typeof summarizeAssetDue>
}) {
  const compliance = customer.compliance
  const validity = qualificationValidity(compliance?.qualificationExpiresAt)
  const financial = customer.financialSummary
  const { data: members } = useCustomerMembersData(routeId)
  const { data: invitations } = useCustomerInvitationsData(routeId)
  const memberCount = members?.length ?? 0
  const pendingInvites =
    invitations?.filter((invite) => invite.status === 'pending').length ?? 0
  const dueSoonDays = FLEET_DUE_SOON_DAYS
  const contractNumber = compliance?.contractNumber
  const validUntil = compliance?.qualificationExpiresAt
    ? formatDate(compliance.qualificationExpiresAt)
    : null
  const overdueBalance = formatMoney(financial?.overdueBalanceCents ?? 0)
  const openBalance = formatMoney(financial?.openBalanceCents ?? 0)
  const overdueDetail = due.complete
    ? plural(due.overdue, {
        0: '0 vencidos',
        one: '# vencido',
        other: '# vencidos',
      })
    : plural(due.overdue, {
        0: 'ao menos 0 vencidos',
        one: 'ao menos # vencido',
        other: 'ao menos # vencidos',
      })
  const dueSoonDetail = due.complete
    ? plural(due.dueSoon, {
        0: `0 a vencer em ${dueSoonDays} dias`,
        one: `# a vencer em ${dueSoonDays} dias`,
        other: `# a vencer em ${dueSoonDays} dias`,
      })
    : plural(due.dueSoon, {
        0: `ao menos 0 a vencer em ${dueSoonDays} dias`,
        one: `ao menos # a vencer em ${dueSoonDays} dias`,
        other: `ao menos # a vencer em ${dueSoonDays} dias`,
      })
  const instrumentsDetail =
    due.overdue > 0 ? overdueDetail : due.dueSoon > 0 ? dueSoonDetail : null

  return (
    <PropertiesList>
      <Property label={t`E-mail`}>
        {customer.email ? (
          <a
            href={`mailto:${customer.email}`}
            className="text-link [overflow-wrap:normal] hover:underline"
            title={customer.email}
          >
            <EmailText email={customer.email} />
          </a>
        ) : null}
      </Property>
      <Property label={t`Telefone`}>
        {customer.phone ? (
          <span className="tabular-nums">{customer.phone}</span>
        ) : null}
      </Property>
      <Property
        label={t`Instrumentos`}
        detail={instrumentsDetail}
        detailTone={
          due.overdue > 0 ? 'critical' : due.dueSoon > 0 ? 'warning' : undefined
        }
      >
        {assetTotal === undefined ? null : (
          <span className="tabular-nums">{formatNumber(assetTotal)}</span>
        )}
      </Property>
      <Property
        label={t`Qualificação`}
        detail={
          [
            validity.level === 'due_soon' || validity.level === 'expired'
              ? validity.hint
              : null,
            contractNumber ? t`Contrato ${contractNumber}` : null,
          ]
            .filter(Boolean)
            .join(' · ') || null
        }
        detailTone={
          validity.level === 'due_soon' || validity.level === 'expired'
            ? validity.tone
            : undefined
        }
      >
        <Link
          to="/dashboard/clients/$id/compliance"
          params={{ id: routeId }}
          className="text-link hover:underline"
        >
          {validUntil ? (
            <Trans>
              válida até <span className="tabular-nums">{validUntil}</span>
            </Trans>
          ) : compliance?.qualificationStatus ? (
            t`Sem validade informada`
          ) : (
            t`Não informada`
          )}
        </Link>
      </Property>
      <Property label={t`Certificados`}>
        <Link
          to="/dashboard/clients/$id/certificates"
          params={{ id: routeId }}
          className="text-link hover:underline"
        >
          {t`Ver emitidos`}
        </Link>
      </Property>
      <Property
        label={t`Faturamento`}
        detail={
          financial?.overdueBalanceFlag
            ? t`${overdueBalance} vencido`
            : plural(financial?.openDocumentsCount ?? 0, {
                0: '0 documentos em aberto',
                one: '# documento em aberto',
                other: '# documentos em aberto',
              })
        }
        detailTone={financial?.overdueBalanceFlag ? 'critical' : undefined}
      >
        <span className="tabular-nums">{t`${openBalance} em aberto`}</span>
      </Property>
      <Property
        label={t`Portal`}
        detail={
          pendingInvites > 0
            ? plural(pendingInvites, {
                0: '0 convites pendentes',
                one: '# convite pendente',
                other: '# convites pendentes',
              })
            : memberCount > 0 || customer.hasPortalAccess === true
              ? null
              : t`sem acesso ao portal`
        }
      >
        <Link
          to="/dashboard/clients/$id/users"
          params={{ id: routeId }}
          className="text-link hover:underline"
        >
          {plural(memberCount, {
            0: '0 usuários ativos',
            one: '# usuário ativo',
            other: '# usuários ativos',
          })}
        </Link>
      </Property>
    </PropertiesList>
  )
}

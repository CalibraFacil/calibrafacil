import { Outlet } from '@tanstack/react-router'
import { CreditCardIcon, ShieldUserIcon } from 'lucide-react'
import { t } from '@lingui/core/macro'

import { useFinanceAccess } from '@/hooks/use-finance-access'
import { EmptyState } from '@calibra-facil/ui/empty'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { Skeleton } from '@calibra-facil/ui/skeleton'

/**
 * Gate of the Financeiro module. Every page under it renders its own
 * `PageContainer` + `PageHeader`; this layout only decides whether the user
 * may see the module at all.
 */
export function FinanceLayout() {
  const accessQuery = useFinanceAccess()

  if (accessQuery.isPending) {
    return (
      <PageContainer aria-busy="true">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-7 w-44" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-80 w-full rounded-2xl" />
      </PageContainer>
    )
  }

  if (accessQuery.isError || !accessQuery.data) {
    return (
      <PageContainer width="narrow">
        <div className="rounded-xl border bg-card">
          <EmptyState
            titleAs="h2"
            icon={CreditCardIcon}
            title={t`Não foi possível carregar o financeiro`}
            description={t`Verifique sua sessão ou tente novamente em instantes.`}
          />
        </div>
      </PageContainer>
    )
  }

  if (!accessQuery.data.canReadFinancial) {
    return (
      <PageContainer width="narrow">
        <div className="rounded-xl border bg-card">
          <EmptyState
            titleAs="h2"
            icon={ShieldUserIcon}
            title={t`Seu perfil não opera o financeiro`}
            description={t`O módulo Financeiro é restrito a owners e admins. Técnicos recebem apenas contexto financeiro nas telas operacionais.`}
          />
        </div>
      </PageContainer>
    )
  }

  return <Outlet />
}

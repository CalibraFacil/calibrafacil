import { useNavigate } from '@tanstack/react-router'
import { Building2Icon, DatabaseBackupIcon, LockIcon } from 'lucide-react'
import { t } from '@lingui/core/macro'

import { Button } from '@calibra-facil/ui/button'
import { AuthShell, AuthStatusCard } from '@/components/auth-shell'

export function DashboardOnboardingState() {
  const navigate = useNavigate()

  return (
    <AuthShell>
      <AuthStatusCard
        icon={Building2Icon}
        tone="info"
        title={t`Complete o onboarding`}
        description={t`Sua conta foi criada, mas ainda não há um laboratório configurado para abrir o painel.`}
      >
        <Button onClick={() => navigate({ to: '/onboarding/organization' })}>
          {t`Criar laboratório`}
        </Button>
        <Button variant="ghost" onClick={() => navigate({ to: '/' })}>
          {t`Voltar para o início`}
        </Button>
      </AuthStatusCard>
    </AuthShell>
  )
}

export function DashboardRestrictedState() {
  const navigate = useNavigate()

  return (
    <AuthShell>
      <AuthStatusCard
        icon={LockIcon}
        tone="warning"
        title={t`Acesso restrito`}
        description={t`Esta área é exclusiva para a equipe do laboratório. Se você é cliente, acompanhe suas calibrações pelo Portal do Cliente.`}
      >
        <Button
          onClick={() => {
            const host = window.location.hostname
            window.location.href = `${window.location.protocol}//${host}:5174`
          }}
        >
          {t`Acessar Portal do Cliente`}
        </Button>
        <Button variant="ghost" onClick={() => navigate({ to: '/' })}>
          {t`Voltar para o início`}
        </Button>
      </AuthStatusCard>
    </AuthShell>
  )
}

/**
 * Shown when the desktop host will not open a local database for the account
 * on screen — most often an offline attempt to switch accounts.
 *
 * States plainly that the other account's offline work is untouched. Someone
 * locked out of a laptop in the field needs to know their unsent calibrations
 * were not thrown away, and the only wrong thing to do here is stay vague.
 */
export function DashboardLocalPartitionBlockedState({
  message,
}: {
  message: string
}) {
  const navigate = useNavigate()

  return (
    <AuthShell>
      <AuthStatusCard
        icon={DatabaseBackupIcon}
        tone="warning"
        title={t`Dados locais indisponíveis`}
        description={message}
      >
        <Button onClick={() => navigate({ to: '/sign-in' })}>
          {t`Entrar novamente`}
        </Button>
      </AuthStatusCard>
    </AuthShell>
  )
}

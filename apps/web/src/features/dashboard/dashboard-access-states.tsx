import { useNavigate } from '@tanstack/react-router'
import {
  Building06Icon,
  DatabaseRestoreIcon,
  LockIcon,
} from '@hugeicons/core-free-icons'

import { Button } from '@calibra-facil/ui/button'
import { AuthShell, AuthStatusCard } from '@/components/auth-shell'

export function DashboardOnboardingState() {
  const navigate = useNavigate()

  return (
    <AuthShell>
      <AuthStatusCard
        icon={Building06Icon}
        tone="info"
        title="Complete o onboarding"
        description="Sua conta foi criada, mas ainda não há um laboratório configurado para abrir o painel."
      >
        <Button onClick={() => navigate({ to: '/onboarding/organization' })}>
          Criar laboratório
        </Button>
        <Button variant="ghost" onClick={() => navigate({ to: '/' })}>
          Voltar para o início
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
        title="Acesso restrito"
        description="Esta área é exclusiva para a equipe do laboratório. Se você é cliente, acompanhe suas calibrações pelo Portal do Cliente."
      >
        <Button
          onClick={() => {
            const host = window.location.hostname
            window.location.href = `${window.location.protocol}//${host}:5174`
          }}
        >
          Acessar Portal do Cliente
        </Button>
        <Button variant="ghost" onClick={() => navigate({ to: '/' })}>
          Voltar para o início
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
        icon={DatabaseRestoreIcon}
        tone="warning"
        title="Dados locais indisponíveis"
        description={message}
      >
        <Button onClick={() => navigate({ to: '/sign-in' })}>
          Entrar novamente
        </Button>
      </AuthStatusCard>
    </AuthShell>
  )
}

import { useNavigate } from '@tanstack/react-router'
import { Building2Icon, DatabaseBackupIcon } from 'lucide-react'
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

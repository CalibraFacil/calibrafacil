import { useState } from 'react'
import { Logout01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { toast } from '@calibra-facil/ui/toast-facade'
import { Button } from '@calibra-facil/ui/button'
import { useActiveOrganization } from '@calibra-facil/auth/client'

import { useSettings } from '@/contexts/settings-context'
import { useCurrentRole } from '@/hooks/use-current-role'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import { canDeleteOrganization } from '@/features/settings/organization-model'
import { DeleteOrganizationCard } from '@/features/settings/organization/delete-organization-card'

import { DangerRow, DangerZone } from './danger-row'
import { SettingsPage } from './settings-page'

export function DangerSettingsPage() {
  const { revokeAllSessions, isUpdating } = useSettings()
  const role = useCurrentRole()
  const { data: activeOrg } = useActiveOrganization()

  const [isSigningOut, setIsSigningOut] = useState(false)
  const [signOutDialogOpen, setSignOutDialogOpen] = useState(false)

  const isOwner = canDeleteOrganization(role)

  const handleSignOutEverywhere = async () => {
    setIsSigningOut(true)
    try {
      await revokeAllSessions()
      window.location.href = '/sign-in'
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'Falha ao sair de todos os dispositivos',
      )
      setIsSigningOut(false)
    }
  }

  return (
    <SettingsPage
      title="Zona de perigo"
      description={
        isOwner
          ? 'Ações que encerram acessos ou bloqueiam o laboratório. Cada uma pede confirmação e diz o que muda.'
          : 'Ações que encerram o seu acesso. Cada uma pede confirmação e diz o que muda. Bloquear o laboratório é decisão do proprietário.'
      }
    >
      <DangerZone>
        <DangerRow
          title="Sair de todos os dispositivos"
          description="Encerra todas as suas sessões ativas, inclusive esta. Você entra de novo com email e código ou com uma passkey. Nada do laboratório é apagado."
          action={
            <Button
              variant="destructive-outline"
              disabled={isUpdating}
              onClick={() => setSignOutDialogOpen(true)}
            >
              <HugeiconsIcon icon={Logout01Icon} />
              Sair de todos os dispositivos
            </Button>
          }
        />
        {isOwner && activeOrg ? (
          <DeleteOrganizationCard organizationName={activeOrg.name} />
        ) : null}
      </DangerZone>

      <ConfirmActionDialog
        open={signOutDialogOpen}
        onOpenChange={setSignOutDialogOpen}
        destructive
        // Another settings write in flight (`isUpdating`) holds the confirmation
        // too: ending every session under it would race that request.
        pending={isSigningOut || isUpdating}
        title="Sair de todos os dispositivos?"
        description="Todas as suas sessões ativas serão encerradas, incluindo esta, e você precisará entrar novamente. Os dados do laboratório continuam como estão."
        confirmLabel="Sair de todos"
        onConfirm={() => void handleSignOutEverywhere()}
      />
    </SettingsPage>
  )
}

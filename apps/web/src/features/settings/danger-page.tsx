import { useState } from 'react'
import { LogOutIcon } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { toast } from '@calibra-facil/ui/toast-facade'
import { Button } from '@calibra-facil/ui/button'
import { SettingValue } from '@calibra-facil/ui/setting-rows'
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
          : t`Falha ao sair de todos os dispositivos`,
      )
      setIsSigningOut(false)
    }
  }

  return (
    <SettingsPage
      title={t`Zona de perigo`}
      description={
        isOwner
          ? t`Ações que encerram acessos ou bloqueiam o laboratório. Cada uma pede confirmação e diz o que muda.`
          : t`Ações que encerram o seu acesso. Cada uma pede confirmação e diz o que muda. Bloquear o laboratório é decisão do proprietário.`
      }
    >
      <DangerZone>
        <DangerRow
          title={t`Sair de todos os dispositivos`}
          description={t`Encerra todas as suas sessões ativas, inclusive esta. Você entra de novo com email e código ou com uma passkey. Nada do laboratório é apagado.`}
          action={
            <Button
              variant="destructive-outline"
              disabled={isUpdating}
              onClick={() => setSignOutDialogOpen(true)}
            >
              <LogOutIcon />
              {t`Sair de todos os dispositivos`}
            </Button>
          }
        />
        {isOwner && activeOrg ? (
          <DeleteOrganizationCard organizationName={activeOrg.name} />
        ) : (
          <DangerRow
            title={t`Excluir organização`}
            description={t`A organização é bloqueada e deixa de aparecer para os membros. Os registros regulados continuam guardados durante o período de retenção.`}
            action={
              <SettingValue>{t`Só o proprietário do laboratório`}</SettingValue>
            }
          />
        )}
      </DangerZone>

      <ConfirmActionDialog
        open={signOutDialogOpen}
        onOpenChange={setSignOutDialogOpen}
        destructive
        pending={isSigningOut || isUpdating}
        title={t`Sair de todos os dispositivos?`}
        description={t`Todas as suas sessões ativas serão encerradas, incluindo esta, e você precisará entrar novamente. Os dados do laboratório continuam como estão.`}
        confirmLabel={t`Sair de todos`}
        onConfirm={() => void handleSignOutEverywhere()}
      />
    </SettingsPage>
  )
}

import { t } from '@lingui/core/macro'
import { Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { labAuthClient, useSession } from '@calibra-facil/auth/client'
import { translateAuthErrorMessage } from '@calibra-facil/auth/error-messages'
import { translateUiText } from '@calibra-facil/shared/ui-text'
import { CircleCheckIcon, MailIcon, TriangleAlertIcon } from 'lucide-react'
import { Button } from '@calibra-facil/ui/button'
import { DetailsItem, DetailsList } from '@calibra-facil/ui/details-list'
import { Spinner } from '@calibra-facil/ui/spinner'
import { toast } from '@calibra-facil/ui/toast-facade'
import { useInvitationData } from '@/features/public/queries'
import { calibraApi } from '@/utils/api'
import { AuthShell, AuthStatusCard } from '@/components/auth-shell'

export function AcceptInvitationPage({ id }: { id: string }) {
  const navigate = useNavigate()
  const { data: session, isPending: isSessionLoading } = useSession()
  const [isAccepting, setIsAccepting] = useState(false)
  const [isRejecting, setIsRejecting] = useState(false)
  const [isRequestingSetupLink, setIsRequestingSetupLink] = useState(false)
  const invitationQuery = useInvitationData(id)
  const invitation = invitationQuery.data
  const error =
    invitationQuery.error instanceof Error
      ? invitationQuery.error.message
      : null

  async function handleAccept() {
    setIsAccepting(true)
    const { error: acceptError } =
      await labAuthClient.organization.acceptInvitation({
        invitationId: id,
      })

    if (acceptError) {
      toast.error(
        translateUiText(
          translateAuthErrorMessage(
            acceptError.message,
            t`Erro ao aceitar o convite.`,
          ),
        ),
      )
      setIsAccepting(false)
      return
    }

    toast.success(t`Convite aceito com sucesso!`)
    navigate({ to: '/dashboard' })
  }

  async function handleReject() {
    setIsRejecting(true)
    const { error: rejectError } =
      await labAuthClient.organization.rejectInvitation({
        invitationId: id,
      })

    if (rejectError) {
      toast.error(
        translateUiText(
          translateAuthErrorMessage(
            rejectError.message,
            t`Erro ao rejeitar o convite.`,
          ),
        ),
      )
      setIsRejecting(false)
      return
    }

    toast.success(t`Convite rejeitado.`)
    navigate({ to: '/' })
  }

  async function handleRequestSetupLink() {
    setIsRequestingSetupLink(true)

    try {
      await calibraApi.publicInvitations.requestSetupLink({
        params: { id: id },
      })
      toast.success(t`Enviamos um link de acesso para o email convidado.`)
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t`Erro ao enviar link de acesso.`,
      )
    } finally {
      setIsRequestingSetupLink(false)
    }
  }

  const roleLabels: Record<string, string> = {
    owner: t`Proprietário`,
    admin: t`Administrador`,
    operator: t`Operador`,
    technician: t`Técnico`,
    member: t`Membro`,
  }
  const invitedOrganization = invitation?.organizationName
  const invitationTitle = invitedOrganization
    ? t`Convite para ${invitedOrganization}`
    : t`Convite para um laboratório`

  if (isSessionLoading || invitationQuery.isPending) {
    return (
      <AuthShell>
        <AuthStatusCard
          icon={MailIcon}
          title={t`Verificando o convite…`}
          description={t`Um instante enquanto conferimos o link.`}
        >
          <Spinner className="mx-auto" />
        </AuthStatusCard>
      </AuthShell>
    )
  }

  if (error) {
    return (
      <AuthShell>
        <AuthStatusCard
          icon={TriangleAlertIcon}
          tone="critical"
          title={t`Convite inválido`}
          description={error}
        >
          <Button
            render={<Link to="/sign-in" />}
          >{t`Ir para a entrada`}</Button>
        </AuthStatusCard>
      </AuthShell>
    )
  }

  const details = invitation ? (
    <DetailsList className="text-left">
      <DetailsItem label={t`Laboratório`}>
        {invitation.organizationName}
      </DetailsItem>
      <DetailsItem label={t`Função`}>
        {roleLabels[invitation.role] || invitation.role}
      </DetailsItem>
      <DetailsItem label={t`Convidado por`}>
        <span className="break-all">{invitation.inviterEmail}</span>
      </DetailsItem>
    </DetailsList>
  ) : null

  if (!session) {
    return (
      <AuthShell>
        <AuthStatusCard
          icon={MailIcon}
          tone="info"
          title={invitationTitle}
          description={t`Entre com o email convidado ou receba um link para definir o seu acesso.`}
        >
          {details}
          <div className="mt-2 flex flex-col gap-2">
            <Button
              render={
                <Link
                  to="/sign-in"
                  search={{ redirect: `/accept-invitation/${id}` }}
                />
              }
            >
              {t`Entrar`}
            </Button>
            <Button
              type="button"
              variant="ghost"
              loading={isRequestingSetupLink}
              onClick={handleRequestSetupLink}
            >
              {t`Enviar link`}
            </Button>
          </div>
        </AuthStatusCard>
      </AuthShell>
    )
  }

  if (invitation?.status !== 'pending') {
    return (
      <AuthShell>
        <AuthStatusCard
          icon={CircleCheckIcon}
          title={t`Convite já utilizado`}
          description={
            invitation?.status === 'accepted'
              ? t`Este convite já foi aceito.`
              : t`Este convite já foi rejeitado.`
          }
        >
          <Button
            render={<Link to="/dashboard" />}
          >{t`Ir para o painel`}</Button>
        </AuthStatusCard>
      </AuthShell>
    )
  }

  return (
    <AuthShell>
      <AuthStatusCard
        icon={MailIcon}
        tone="info"
        title={invitationTitle}
        description={t`Ao aceitar, o laboratório aparece na sua conta com a função abaixo.`}
      >
        {details}
        <div className="mt-2 flex flex-col gap-2">
          <Button
            onClick={handleAccept}
            loading={isAccepting}
            disabled={isRejecting}
          >
            {t`Aceitar convite`}
          </Button>
          <Button
            onClick={handleReject}
            loading={isRejecting}
            disabled={isAccepting}
            variant="ghost"
          >
            {t`Recusar`}
          </Button>
        </div>
      </AuthStatusCard>
    </AuthShell>
  )
}

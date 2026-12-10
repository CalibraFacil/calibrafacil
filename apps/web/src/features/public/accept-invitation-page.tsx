import { Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { labAuthClient, useSession } from '@calibra-facil/auth/client'
import { translateAuthErrorMessage } from '@calibra-facil/auth/error-messages'
import {
  Alert02Icon,
  CheckmarkCircle02Icon,
  Mail01Icon,
} from '@hugeicons/core-free-icons'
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
        translateAuthErrorMessage(
          acceptError.message,
          'Erro ao aceitar o convite.',
        ),
      )
      setIsAccepting(false)
      return
    }

    toast.success('Convite aceito com sucesso!')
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
        translateAuthErrorMessage(
          rejectError.message,
          'Erro ao rejeitar o convite.',
        ),
      )
      setIsRejecting(false)
      return
    }

    toast.success('Convite rejeitado.')
    navigate({ to: '/' })
  }

  async function handleRequestSetupLink() {
    setIsRequestingSetupLink(true)

    try {
      await calibraApi.publicInvitations.requestSetupLink({
        params: { id: id },
      })
      toast.success('Enviamos um link de acesso para o email convidado.')
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Erro ao enviar link de acesso.',
      )
    } finally {
      setIsRequestingSetupLink(false)
    }
  }

  const roleLabels: Record<string, string> = {
    owner: 'Proprietário',
    admin: 'Administrador',
    operator: 'Operador',
    technician: 'Técnico',
    member: 'Membro',
  }

  if (isSessionLoading || invitationQuery.isPending) {
    return (
      <AuthShell>
        <AuthStatusCard
          icon={Mail01Icon}
          title="Verificando o convite…"
          description="Um instante enquanto conferimos o link."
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
          icon={Alert02Icon}
          tone="critical"
          title="Convite inválido"
          description={error}
        >
          <Button render={<Link to="/sign-in" />}>Ir para a entrada</Button>
        </AuthStatusCard>
      </AuthShell>
    )
  }

  const details = invitation ? (
    <DetailsList className="text-left">
      <DetailsItem label="Laboratório">
        {invitation.organizationName}
      </DetailsItem>
      <DetailsItem label="Função">
        {roleLabels[invitation.role] || invitation.role}
      </DetailsItem>
      <DetailsItem label="Convidado por">
        <span className="break-all">{invitation.inviterEmail}</span>
      </DetailsItem>
    </DetailsList>
  ) : null

  if (!session) {
    return (
      <AuthShell>
        <AuthStatusCard
          icon={Mail01Icon}
          tone="info"
          title={`Convite para ${invitation?.organizationName ?? 'um laboratório'}`}
          description="Entre com o email convidado ou receba um link para definir o seu acesso."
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
              Entrar
            </Button>
            <Button
              type="button"
              variant="ghost"
              loading={isRequestingSetupLink}
              onClick={handleRequestSetupLink}
            >
              Enviar link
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
          icon={CheckmarkCircle02Icon}
          title="Convite já utilizado"
          description={`Este convite já foi ${invitation?.status === 'accepted' ? 'aceito' : 'rejeitado'}.`}
        >
          <Button render={<Link to="/dashboard" />}>Ir para o painel</Button>
        </AuthStatusCard>
      </AuthShell>
    )
  }

  return (
    <AuthShell>
      <AuthStatusCard
        icon={Mail01Icon}
        tone="info"
        title={`Convite para ${invitation.organizationName}`}
        description="Ao aceitar, o laboratório aparece na sua conta com a função abaixo."
      >
        {details}
        <div className="mt-2 flex flex-col gap-2">
          <Button
            onClick={handleAccept}
            loading={isAccepting}
            disabled={isRejecting}
          >
            Aceitar convite
          </Button>
          <Button
            onClick={handleReject}
            loading={isRejecting}
            disabled={isAccepting}
            variant="ghost"
          >
            Recusar
          </Button>
        </div>
      </AuthStatusCard>
    </AuthShell>
  )
}

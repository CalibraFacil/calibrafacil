import { t } from '@lingui/core/macro'
import { useState } from 'react'
import { toast } from '@calibra-facil/ui/toast-facade'
import {
  MailIcon,
  PlusIcon,
  SendIcon,
  Trash2Icon,
  UsersIcon,
} from 'lucide-react'
import {
  PORTAL_MANAGEABLE_MEMBER_ROLES,
  isPortalManageableMemberRole,
  isPortalVisibleMemberRole,
} from '@calibra-facil/auth/access'

import {
  useCancelGroupInvitationMutation,
  useCustomerGroupInvitationsData,
  useCustomerGroupMembersData,
  useInviteGroupManagerMutation,
  useRemoveGroupMemberMutation,
  useResendGroupInvitationMutation,
} from '@/features/customer-groups/queries'
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableState,
} from '@calibra-facil/ui/table'
import { TableFrame } from '@calibra-facil/ui/table-frame'
import { Button } from '@calibra-facil/ui/button'
import { Badge } from '@calibra-facil/ui/badge'
import { InvitationStatusBadge } from '@/components/invitation-status-badge'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { Input } from '@calibra-facil/ui/input'
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@calibra-facil/ui/field'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@calibra-facil/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@calibra-facil/ui/alert-dialog'
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@calibra-facil/ui/empty'
import {
  ClientMetric,
  ClientMetricStrip,
  ClientPanel,
  ClientPanelBody,
  ClientSection,
} from '@/features/customers/components/client-detail-ui'
import { formatInstant } from '@calibra-facil/shared/format'

export function CustomerGroupGestorTab({ groupId }: { groupId: number }) {
  const [inviteOpen, setInviteOpen] = useState(false)
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteError, setInviteError] = useState<string | null>(null)
  const defaultPortalRole = PORTAL_MANAGEABLE_MEMBER_ROLES[0]

  const { data: members = [], isLoading: membersLoading } =
    useCustomerGroupMembersData(groupId)
  const { data: invitations = [], isLoading: invitationsLoading } =
    useCustomerGroupInvitationsData(groupId)

  const inviteMutation = useInviteGroupManagerMutation(
    groupId,
    defaultPortalRole,
  )
  const resendMutation = useResendGroupInvitationMutation(groupId)
  const cancelInvitationMutation = useCancelGroupInvitationMutation(groupId)
  const removeMemberMutation = useRemoveGroupMemberMutation(groupId)

  const handleInvite = (e: React.FormEvent) => {
    e.preventDefault()
    setInviteError(null)

    if (!inviteEmail.trim()) {
      setInviteError(t`Email é obrigatório.`)
      return
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inviteEmail)) {
      setInviteError(t`Email inválido.`)
      return
    }

    inviteMutation.mutate(inviteEmail.trim(), {
      onSuccess: () => {
        toast.success(t`Convite enviado com sucesso!`)
        setInviteOpen(false)
        setInviteEmail('')
      },
      onError: (error) => toast.error(error.message),
    })
  }
  const visibleMembers = members.filter((member) =>
    isPortalVisibleMemberRole(member.role),
  )
  const pendingInvitations = invitations.filter(
    (invitation) =>
      invitation.status === 'pending' &&
      new Date(invitation.expiresAt) >= new Date(),
  )

  return (
    <ClientPanel
      title={t`Acesso consolidado do grupo`}
      description={t`O gestor do grupo acompanha todas as unidades em um único portal. Gerencie quem tem acesso e os convites pendentes.`}
      action={
        <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
          <DialogTrigger render={<Button />}>
            <PlusIcon className="mr-2 size-4" aria-hidden="true" />
            {t`Convidar gestor`}
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t`Convidar gestor`}</DialogTitle>
              <DialogDescription>
                {t`Envie um convite por email para um gestor do portal consolidado do grupo.`}
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleInvite}>
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="invite-email">{t`Email`}</FieldLabel>
                  <Input
                    id="invite-email"
                    name="invite-email"
                    type="email"
                    autoComplete="email"
                    value={inviteEmail}
                    onChange={(e) => {
                      setInviteEmail(e.target.value)
                      setInviteError(null)
                    }}
                    // oxlint-disable-next-line calibra/no-unlocalized-strings -- an example e-mail address stays as written
                    placeholder="gestor@rede.com.br"
                    disabled={inviteMutation.isPending}
                    aria-invalid={inviteError ? true : undefined}
                  />
                  {inviteError && <FieldError>{inviteError}</FieldError>}
                </Field>
              </FieldGroup>
              <DialogFooter className="mt-6">
                <DialogClose render={<Button variant="outline" />}>
                  {t`Cancelar`}
                </DialogClose>
                <Button type="submit" disabled={inviteMutation.isPending}>
                  {inviteMutation.isPending ? t`Enviando…` : t`Enviar convite`}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      }
    >
      <ClientMetricStrip columns={3}>
        <ClientMetric
          icon={UsersIcon}
          label={t`Gestores ativos`}
          value={String(visibleMembers.length)}
        />
        <ClientMetric
          icon={MailIcon}
          label={t`Convites enviados`}
          value={String(invitations.length)}
        />
        <ClientMetric
          icon={SendIcon}
          label={t`Convites pendentes`}
          tone={pendingInvitations.length > 0 ? 'info' : 'neutral'}
          value={String(pendingInvitations.length)}
        />
      </ClientMetricStrip>
      <ClientPanelBody className="space-y-8">
        <ClientSection
          icon={<UsersIcon className="size-4" />}
          title={t`Gestores`}
          description={t`Pessoas com acesso ao portal consolidado do grupo.`}
        >
          {membersLoading ? (
            <MembersTableSkeleton />
          ) : visibleMembers.length === 0 ? (
            <TableState>
              <Empty className="py-10">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <UsersIcon />
                  </EmptyMedia>
                  <EmptyTitle>{t`Nenhum gestor`}</EmptyTitle>
                  <EmptyDescription>
                    {t`Convide um gestor para acessar o portal consolidado do grupo.`}
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            </TableState>
          ) : (
            <TableFrame label={t`Gestores do grupo`}>
              <TableHeader>
                <TableRow>
                  <TableHead>{t`Nome`}</TableHead>
                  <TableHead>{t`Email`}</TableHead>
                  <TableHead>{t`Função`}</TableHead>
                  <TableHead className="w-20">{t`Ações`}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleMembers.map((m) => {
                  const userName = m.userName
                  return (
                    <TableRow key={m.id}>
                      <TableCell className="font-medium">
                        {m.userName}
                      </TableCell>
                      <TableCell>{m.userEmail}</TableCell>
                      <TableCell>
                        <Badge variant="secondary">
                          {isPortalVisibleMemberRole(m.role)
                            ? t`Gestor`
                            : m.role}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {isPortalManageableMemberRole(m.role) && (
                          <AlertDialog>
                            <AlertDialogTrigger
                              render={
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  aria-label={t`Remover`}
                                />
                              }
                              aria-label={t`Remover ${userName}`}
                            >
                              <Trash2Icon className="size-4 text-destructive" />
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>
                                  {t`Remover gestor`}
                                </AlertDialogTitle>
                                <AlertDialogDescription>
                                  {t`Tem certeza que deseja remover ${userName} do portal do grupo? Esta ação não pode ser desfeita.`}
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>{t`Cancelar`}</AlertDialogCancel>
                                <AlertDialogAction
                                  variant="destructive"
                                  onClick={() =>
                                    removeMemberMutation.mutate(m.id, {
                                      onSuccess: () =>
                                        toast.success(t`Gestor removido!`),
                                      onError: (error) =>
                                        toast.error(error.message),
                                    })
                                  }
                                  disabled={removeMemberMutation.isPending}
                                >
                                  {t`Remover`}
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </TableFrame>
          )}
        </ClientSection>

        <ClientSection
          icon={<MailIcon className="size-4" />}
          title={t`Convites`}
          description={t`Histórico de convites enviados para gestores do grupo.`}
        >
          {invitationsLoading ? (
            <InvitationsTableSkeleton />
          ) : invitations.length === 0 ? (
            <TableState>
              <Empty className="py-10">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <MailIcon />
                  </EmptyMedia>
                  <EmptyTitle>{t`Nenhum convite`}</EmptyTitle>
                  <EmptyDescription>
                    {t`Convites enviados aparecerão aqui.`}
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            </TableState>
          ) : (
            <TableFrame label={t`Convites de gestores`}>
              <TableHeader>
                <TableRow>
                  <TableHead>{t`Email`}</TableHead>
                  <TableHead>{t`Status`}</TableHead>
                  <TableHead>{t`Expira em`}</TableHead>
                  <TableHead className="w-30">{t`Ações`}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invitations.map((inv) => {
                  const isPending =
                    inv.status === 'pending' &&
                    new Date(inv.expiresAt) >= new Date()
                  const invEmail = inv.email
                  return (
                    <TableRow key={inv.id}>
                      <TableCell className="font-medium">{inv.email}</TableCell>
                      <TableCell>
                        <InvitationStatusBadge
                          status={inv.status}
                          expiresAt={inv.expiresAt}
                        />
                      </TableCell>
                      <TableCell>
                        {formatInstant(inv.expiresAt, 'date')}
                      </TableCell>
                      <TableCell>
                        {isPending && (
                          <div className="flex gap-1">
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              onClick={() =>
                                resendMutation.mutate(inv.id, {
                                  onSuccess: () =>
                                    toast.success(t`Convite reenviado!`),
                                  onError: (error) =>
                                    toast.error(error.message),
                                })
                              }
                              disabled={resendMutation.isPending}
                              aria-label={t`Reenviar convite para ${invEmail}`}
                            >
                              <SendIcon className="size-4" />
                            </Button>
                            <AlertDialog>
                              <AlertDialogTrigger
                                render={
                                  <Button
                                    variant="ghost"
                                    size="icon-sm"
                                    aria-label={t`Cancelar convite`}
                                  />
                                }
                                aria-label={t`Cancelar convite para ${invEmail}`}
                              >
                                <Trash2Icon className="size-4 text-destructive" />
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>
                                    {t`Cancelar convite`}
                                  </AlertDialogTitle>
                                  <AlertDialogDescription>
                                    {t`Tem certeza que deseja cancelar o convite para ${invEmail}?`}
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>{t`Voltar`}</AlertDialogCancel>
                                  <AlertDialogAction
                                    variant="destructive"
                                    onClick={() =>
                                      cancelInvitationMutation.mutate(inv.id, {
                                        onSuccess: () =>
                                          toast.success(t`Convite cancelado!`),
                                        onError: (error) =>
                                          toast.error(error.message),
                                      })
                                    }
                                    disabled={
                                      cancelInvitationMutation.isPending
                                    }
                                  >
                                    {t`Cancelar Convite`}
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </TableFrame>
          )}
        </ClientSection>
      </ClientPanelBody>
    </ClientPanel>
  )
}

function MembersTableSkeleton() {
  return (
    <TableFrame label={t`Gestores do grupo`}>
      <TableHeader>
        <TableRow>
          <TableHead>{t`Nome`}</TableHead>
          <TableHead>{t`Email`}</TableHead>
          <TableHead>{t`Função`}</TableHead>
          <TableHead className="w-20">{t`Ações`}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {Array.from({ length: 3 }).map((_, i) => (
          <TableRow key={i}>
            <TableCell>
              <Skeleton className="h-4 w-32" />
            </TableCell>
            <TableCell>
              <Skeleton className="h-4 w-40" />
            </TableCell>
            <TableCell>
              <Skeleton className="h-5 w-16" />
            </TableCell>
            <TableCell>
              <Skeleton className="h-8 w-8" />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </TableFrame>
  )
}

function InvitationsTableSkeleton() {
  return (
    <TableFrame label={t`Convites de gestores`}>
      <TableHeader>
        <TableRow>
          <TableHead>{t`Email`}</TableHead>
          <TableHead>{t`Status`}</TableHead>
          <TableHead>{t`Expira em`}</TableHead>
          <TableHead className="w-30">{t`Ações`}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {Array.from({ length: 2 }).map((_, i) => (
          <TableRow key={i}>
            <TableCell>
              <Skeleton className="h-4 w-40" />
            </TableCell>
            <TableCell>
              <Skeleton className="h-5 w-20" />
            </TableCell>
            <TableCell>
              <Skeleton className="h-4 w-24" />
            </TableCell>
            <TableCell>
              <Skeleton className="h-8 w-16" />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </TableFrame>
  )
}

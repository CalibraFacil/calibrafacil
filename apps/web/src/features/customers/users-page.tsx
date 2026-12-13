import { t } from '@lingui/core/macro'
import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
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

import { calibraApi } from '@/utils/api'
import {
  useCustomerInvitationsData,
  useCustomerMembersData,
} from '@/features/customers/queries'
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableState,
} from '@calibra-facil/ui/table'
import { TableFrame } from '@calibra-facil/ui/table-frame'
import { TruncatedText } from '@calibra-facil/ui/table-cells'
import { cn } from '@calibra-facil/ui/utils'
import { FLEX_FILL } from '@/components/list/column-fit'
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
import { customerKeys } from '@/features/customers/keys'

export function ClientUsersTab({ id }: { id: string }) {
  const queryClient = useQueryClient()
  const [inviteOpen, setInviteOpen] = useState(false)
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteError, setInviteError] = useState<string | null>(null)
  const defaultPortalRole = PORTAL_MANAGEABLE_MEMBER_ROLES[0]

  const { data: members = [], isLoading: membersLoading } =
    useCustomerMembersData(id)
  const { data: invitations = [], isLoading: invitationsLoading } =
    useCustomerInvitationsData(id)

  const inviteMutation = useMutation({
    mutationFn: async (email: string) => {
      return calibraApi.customers.createInvitation({
        params: { id },
        body: { email, role: defaultPortalRole },
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: customerKeys.invitations(id) })
      toast.success(t`Convite enviado com sucesso!`)
      setInviteOpen(false)
      setInviteEmail('')
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const resendMutation = useMutation({
    mutationFn: async (invId: string) => {
      return calibraApi.customers.resendInvitation({ params: { id, invId } })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: customerKeys.invitations(id) })
      toast.success(t`Convite reenviado!`)
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const cancelInvitationMutation = useMutation({
    mutationFn: async (invId: string) => {
      return calibraApi.customers.cancelInvitation({ params: { id, invId } })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: customerKeys.invitations(id) })
      toast.success(t`Convite cancelado!`)
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const removeMemberMutation = useMutation({
    mutationFn: async (memberId: string) => {
      return calibraApi.customers.removeMember({ params: { id, memberId } })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: customerKeys.members(id) })
      toast.success(t`Usuário removido!`)
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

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

    inviteMutation.mutate(inviteEmail.trim())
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
      title={t`Acesso do cliente`}
      description={t`Gerencie quem entra no portal, acompanhe convites enviados e mantenha o acesso do cliente enxuto.`}
      icon={<UsersIcon className="size-5" />}
      action={
        <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
          <DialogTrigger render={<Button />}>
            <PlusIcon className="mr-2 size-4" aria-hidden="true" />
            {t`Convidar usuário`}
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t`Convidar usuário`}</DialogTitle>
              <DialogDescription>
                {t`Envie um convite por email para um novo usuário do portal.`}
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
                    placeholder="usuario@empresa.com"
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
          label={t`Usuários ativos`}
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
          title={t`Usuários`}
          description={t`Pessoas com acesso ativo ao portal do cliente.`}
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
                  <EmptyTitle>{t`Nenhum usuário`}</EmptyTitle>
                  <EmptyDescription>
                    {t`Convide usuários para acessar o portal do cliente.`}
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            </TableState>
          ) : (
            <TableFrame label={t`Usuários do portal`} density="default">
              <MembersTableHeader />
              <TableBody>
                {visibleMembers.map((m) => {
                  const userName = m.userName
                  return (
                    <TableRow key={m.id}>
                      <TableCell className="w-1/2">
                        <TruncatedText className={cn(FLEX_FILL, 'font-medium')}>
                          {m.userName}
                        </TruncatedText>
                      </TableCell>
                      <TableCell className="w-1/2">
                        <TruncatedText className={FLEX_FILL}>
                          {m.userEmail}
                        </TruncatedText>
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary">
                          {isPortalVisibleMemberRole(m.role)
                            ? t`Usuário`
                            : m.role}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-end">
                        {isPortalManageableMemberRole(m.role) && (
                          <AlertDialog>
                            <AlertDialogTrigger
                              render={
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  className={ROW_BUTTON_CLASS}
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
                                  {t`Remover usuário`}
                                </AlertDialogTitle>
                                <AlertDialogDescription>
                                  {t`Tem certeza que deseja remover ${userName} do portal? Esta ação não pode ser desfeita.`}
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>{t`Cancelar`}</AlertDialogCancel>
                                <AlertDialogAction
                                  variant="destructive"
                                  onClick={() =>
                                    removeMemberMutation.mutate(m.id)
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
          description={t`Histórico de convites enviados para novos usuários.`}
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
            <TableFrame label={t`Convites do portal`} density="default">
              <InvitationsTableHeader />
              <TableBody>
                {invitations.map((inv) => {
                  const isPending =
                    inv.status === 'pending' &&
                    new Date(inv.expiresAt) >= new Date()
                  const invEmail = inv.email
                  return (
                    <TableRow key={inv.id}>
                      <TableCell className="w-full">
                        <TruncatedText className={cn(FLEX_FILL, 'font-medium')}>
                          {inv.email}
                        </TruncatedText>
                      </TableCell>
                      <TableCell>
                        <InvitationStatusBadge
                          status={inv.status}
                          expiresAt={inv.expiresAt}
                        />
                      </TableCell>
                      <TableCell>
                        {formatInstant(inv.expiresAt, 'date')}
                      </TableCell>
                      <TableCell className="text-end">
                        {isPending && (
                          <div className="inline-flex gap-1">
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              className={ROW_BUTTON_CLASS}
                              onClick={() => resendMutation.mutate(inv.id)}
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
                                    className={ROW_BUTTON_CLASS}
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
                                      cancelInvitationMutation.mutate(inv.id)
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

/**
 * A row's icon button: a negative block margin keeps the button (32 px on a
 * phone, 28 px from `sm`) inside the 40 px `default` row (the density token),
 * as the list row menus do.
 */
const ROW_BUTTON_CLASS = '-my-1.5 align-top sm:-my-1'

function MembersTableHeader() {
  return (
    <TableHeader>
      <TableRow>
        <TableHead className="w-1/2">{t`Nome`}</TableHead>
        <TableHead className="w-1/2">{t`Email`}</TableHead>
        <TableHead>{t`Função`}</TableHead>
        <TableHead>
          <span className="sr-only">{t`Ações`}</span>
        </TableHead>
      </TableRow>
    </TableHeader>
  )
}

function InvitationsTableHeader() {
  return (
    <TableHeader>
      <TableRow>
        <TableHead className="w-full">{t`Email`}</TableHead>
        <TableHead>{t`Status`}</TableHead>
        <TableHead>{t`Expira em`}</TableHead>
        <TableHead>
          <span className="sr-only">{t`Ações`}</span>
        </TableHead>
      </TableRow>
    </TableHeader>
  )
}

function MembersTableSkeleton() {
  return (
    <TableFrame label={t`Usuários do portal`} density="default">
      <MembersTableHeader />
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
              <Skeleton className="h-6 w-8" />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </TableFrame>
  )
}

function InvitationsTableSkeleton() {
  return (
    <TableFrame label={t`Convites do portal`} density="default">
      <InvitationsTableHeader />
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
              <Skeleton className="h-6 w-16" />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </TableFrame>
  )
}

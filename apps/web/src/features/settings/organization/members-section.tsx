import { useRef, useState } from 'react'
import { InvitationStatusBadge } from '@/components/invitation-status-badge'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from '@calibra-facil/ui/toast-facade'
import {
  LockIcon,
  MailIcon,
  PlusIcon,
  SendIcon,
  Trash2Icon,
  UsersIcon,
} from 'lucide-react'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'

import { labAuthClient } from '@calibra-facil/auth/client'
import { authClientErrorMessage } from '@calibra-facil/auth/error-messages'
import { calibraApi } from '@/utils/api'
import {
  useOrganizationInvitationsData,
  useOrganizationMembersData,
} from '@/features/settings/queries'
import type { OrganizationMember } from '@/features/settings/types'
import {
  describeInvitationCounts,
  formatInvitationTimeRemaining,
  getInviterName,
  getOrganizationRoleLabel,
  describeRoleChange,
  isGlobalMemberRole,
  roleChangeNeedsConfirmation,
  getOrganizationAvailableRoles,
  organizationInvitationsQueryKey,
  organizationMembersQueryKey,
  organizationRoleGovernanceQueryKeys,
  type GlobalMemberRole,
} from '@/features/settings/organization-model'
import type { ActiveOrganization } from '@/features/settings/organization/shared'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import { Avatar, AvatarFallback } from '@calibra-facil/ui/avatar'
import { Badge } from '@calibra-facil/ui/badge'
import { Button } from '@calibra-facil/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@calibra-facil/ui/dialog'
import { Field } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@calibra-facil/ui/select'
import { Skeleton } from '@calibra-facil/ui/skeleton'

import { focusSettingsHeadingAfterRender, settingsFocusTarget } from '../focus'
import {
  RowList,
  SettingsEmpty,
  SettingsLoadError,
  SettingsRow,
} from '../settings-page'

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
}

function RowsSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div
      className="divide-y overflow-hidden rounded-xl border bg-card"
      aria-busy="true"
    >
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-3.5">
          <Skeleton className="size-9 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-3 w-52" />
          </div>
          <Skeleton className="h-8 w-28" />
        </div>
      ))}
    </div>
  )
}

function BlockTitle({
  title,
  description,
  action,
}: {
  title: string
  description?: string
  action?: React.ReactNode
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h2 className="font-semibold text-base tracking-tight">{title}</h2>
        {description ? (
          <p className="mt-0.5 text-pretty text-muted-foreground text-sm">
            {description}
          </p>
        ) : null}
      </div>
      {action}
    </div>
  )
}

export function OrganizationMembersSection({
  activeOrg,
  canManageOrganizationSettings,
  canManageGlobalRoles,
}: {
  activeOrg: ActiveOrganization
  canManageOrganizationSettings: boolean
  canManageGlobalRoles: boolean
}) {
  const queryClient = useQueryClient()
  const availableRoles = getOrganizationAvailableRoles()

  const [cancellingInvitation, setCancellingInvitation] = useState<
    string | null
  >(null)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<GlobalMemberRole>('member')
  const [isInviting, setIsInviting] = useState(false)
  const [inviteError, setInviteError] = useState<string | null>(null)
  const [memberToRemove, setMemberToRemove] =
    useState<OrganizationMember | null>(null)
  const [removeOpen, setRemoveOpen] = useState(false)
  const removeName = memberToRemove?.user.name ?? t`o membro`
  const removeEmail = memberToRemove?.user.email
  const [isRemoving, setIsRemoving] = useState(false)
  const [updatingRoleFor, setUpdatingRoleFor] = useState<string | null>(null)
  // A change to or from the administrator role waits for a confirmation. Its
  // select is where focus returns to (the popup it was picked from is gone).
  const [roleChange, setRoleChange] = useState<{
    member: OrganizationMember
    role: GlobalMemberRole
  } | null>(null)
  const [roleChangeOpen, setRoleChangeOpen] = useState(false)
  const roleTriggers = useRef(new Map<string, HTMLElement>())

  const membersQuery = useOrganizationMembersData({
    organizationId: activeOrg.id,
    enabled: canManageOrganizationSettings,
  })
  const invitationsQuery = useOrganizationInvitationsData({
    organizationId: activeOrg.id,
    enabled: canManageOrganizationSettings,
  })
  const members = membersQuery.data ?? []
  const membersLoading = membersQuery.isPending
  const invitations = invitationsQuery.data ?? []
  const invitationsLoading = invitationsQuery.isPending
  // A failed read is not an empty list: no "nenhum membro" it never saw.
  const membersError = membersQuery.data ? null : membersQuery.error
  const invitationsError = invitationsQuery.data ? null : invitationsQuery.error

  const updateGlobalRoleMutation = useMutation({
    mutationFn: async ({
      memberId,
      role,
    }: {
      memberId: string
      role: GlobalMemberRole
    }) =>
      calibraApi.units.updateMemberRole({
        params: { memberId },
        body: { role },
      }),
    onSuccess: async () => {
      await Promise.all(
        organizationRoleGovernanceQueryKeys(activeOrg.id).map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      )
      toast.success(t`Função atualizada com sucesso`)
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : t`Erro ao atualizar função`,
      )
    },
  })

  const handleInviteMember = async (e: React.FormEvent) => {
    e.preventDefault()
    setInviteError(null)

    if (!inviteEmail.trim()) {
      setInviteError(t`Email é obrigatório`)
      return
    }

    setIsInviting(true)
    try {
      const result = await labAuthClient.organization.inviteMember({
        email: inviteEmail.trim(),
        role: inviteRole,
        organizationId: activeOrg.id,
      })
      if (result.error) {
        throw new Error(
          authClientErrorMessage(result.error, t`Falha ao enviar convite`),
        )
      }
      toast.success(t`Convite enviado para ${{ email: inviteEmail.trim() }}`)
      setInviteEmail('')
      setInviteOpen(false)
      await queryClient.invalidateQueries({
        queryKey: organizationInvitationsQueryKey(activeOrg.id),
      })
    } catch (err) {
      // One place for the failure: next to the field it is about, inside the
      // dialog that is still open (a toast on top of it would say it twice).
      setInviteError(authClientErrorMessage(err, t`Falha ao enviar convite`))
    } finally {
      setIsInviting(false)
    }
  }

  const handleRemoveMember = async () => {
    if (!memberToRemove) return

    setIsRemoving(true)
    try {
      const result = await labAuthClient.organization.removeMember({
        memberIdOrEmail: memberToRemove.user.email,
        organizationId: activeOrg.id,
      })
      if (result.error) {
        throw new Error(
          authClientErrorMessage(result.error, t`Falha ao remover membro`),
        )
      }
      toast.success(t`Membro removido com sucesso`)
      setRemoveOpen(false)
      await queryClient.invalidateQueries({
        queryKey: organizationMembersQueryKey(activeOrg.id),
      })
    } catch (err) {
      toast.error(authClientErrorMessage(err, t`Falha ao remover membro`))
    } finally {
      setIsRemoving(false)
    }
  }

  /** Applies a role; `true` once it was saved (the mutation toasts a failure). */
  const applyMemberRole = async (
    memberId: string,
    role: GlobalMemberRole,
  ): Promise<boolean> => {
    if (!canManageGlobalRoles) return false
    setUpdatingRoleFor(memberId)
    try {
      await updateGlobalRoleMutation.mutateAsync({ memberId, role })
      return true
    } catch {
      // Mutation handles user-facing errors.
      return false
    } finally {
      setUpdatingRoleFor(null)
    }
  }

  const handleSelectMemberRole = (
    member: OrganizationMember,
    value: string,
  ) => {
    if (!canManageGlobalRoles || value === member.role) return
    if (!isGlobalMemberRole(value)) {
      toast.error(t`Função inválida`)
      return
    }
    if (roleChangeNeedsConfirmation(member.role, value)) {
      setRoleChange({ member, role: value })
      setRoleChangeOpen(true)
      return
    }
    void applyMemberRole(member.id, value)
  }

  const handleCancelInvitation = async (invitationId: string) => {
    setCancellingInvitation(invitationId)
    try {
      const result = await labAuthClient.organization.cancelInvitation({
        invitationId,
      })
      if (result.error) {
        throw new Error(
          authClientErrorMessage(result.error, t`Falha ao cancelar convite`),
        )
      }
      toast.success(t`Convite cancelado com sucesso`)
      await queryClient.invalidateQueries({
        queryKey: organizationInvitationsQueryKey(activeOrg.id),
      })
      // The button that was pressed left with its row's actions.
      focusSettingsHeadingAfterRender()
    } catch (err) {
      toast.error(authClientErrorMessage(err, t`Falha ao cancelar convite`))
    } finally {
      setCancellingInvitation(null)
    }
  }

  if (!canManageOrganizationSettings) {
    return (
      <SettingsEmpty
        icon={LockIcon}
        title={t`Só administradores gerenciam membros`}
        description={t`Peça a um proprietário ou administrador para convidar pessoas ou mudar funções.`}
      />
    )
  }

  const memberCount = plural(
    { memberTotal: members.length },
    {
      0: '# pessoas',
      one: '# pessoa',
      other: '# pessoas',
    },
  )
  const changeMemberName = roleChange?.member.user.name ?? ''
  const changeRoleLabel = roleChange
    ? getOrganizationRoleLabel(roleChange.role)
    : ''
  const pendingInvitations = invitations.filter(
    (invitation) => invitation.status === 'pending',
  ).length
  const invitationCounts = describeInvitationCounts(
    pendingInvitations,
    invitations.length,
  )

  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-col gap-4" aria-label={t`Membros`}>
        <BlockTitle
          title={t`Membros`}
          description={
            membersLoading || membersError
              ? t`Quem acessa o laboratório e com qual função.`
              : t`${memberCount} com acesso. A função define o que cada uma pode fazer em todo o laboratório.`
          }
          action={
            <Button
              onClick={() => {
                setInviteError(null)
                setInviteOpen(true)
              }}
            >
              <PlusIcon />
              {t`Convidar membro`}
            </Button>
          }
        />
        {membersLoading ? (
          <RowsSkeleton />
        ) : membersError ? (
          <SettingsLoadError
            error={membersError}
            what={t`os membros`}
            onRetry={() => void membersQuery.refetch()}
            retrying={membersQuery.isRefetching}
          />
        ) : members.length === 0 ? (
          <SettingsEmpty
            icon={UsersIcon}
            title={t`Nenhum membro encontrado`}
            description={t`Convide a primeira pessoa da equipe por email.`}
            actions={
              <Button variant="outline" onClick={() => setInviteOpen(true)}>
                {t`Convidar membro`}
              </Button>
            }
          />
        ) : (
          <RowList aria-label={t`Membros da organização`}>
            {members.map((member) => (
              <SettingsRow
                key={member.id}
                media={
                  <Avatar className="size-9">
                    <AvatarFallback className="text-xs">
                      {initials(member.user.name)}
                    </AvatarFallback>
                  </Avatar>
                }
                title={member.user.name}
                subtitle={member.user.email}
                actions={
                  <>
                    {member.role === 'owner' ? (
                      <Badge variant="secondary">
                        {getOrganizationRoleLabel(member.role)}
                      </Badge>
                    ) : (
                      <>
                        <Select
                          value={member.role}
                          onValueChange={(value) =>
                            value && handleSelectMemberRole(member, value)
                          }
                          disabled={!canManageGlobalRoles}
                          // Not `disabled` while saving: that would drop focus
                          // from the control the user just used.
                          readOnly={updatingRoleFor === member.id}
                        >
                          <SelectTrigger
                            ref={(node) => {
                              if (node)
                                roleTriggers.current.set(member.id, node)
                              else roleTriggers.current.delete(member.id)
                            }}
                            aria-label={t`Função de ${{ name: member.user.name }}`}
                            size="sm"
                            className="w-36"
                          >
                            <SelectValue>
                              {updatingRoleFor === member.id
                                ? t`Atualizando...`
                                : getOrganizationRoleLabel(member.role)}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            {availableRoles.map((role) => (
                              <SelectItem key={role.value} value={role.value}>
                                {role.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={t`Remover ${{ name: member.user.name }}`}
                          onClick={() => {
                            setMemberToRemove(member)
                            setRemoveOpen(true)
                          }}
                        >
                          <Trash2Icon className="text-destructive-foreground" />
                        </Button>
                      </>
                    )}
                  </>
                }
              />
            ))}
          </RowList>
        )}
      </section>

      {invitationsLoading || invitationsError || invitations.length > 0 ? (
        <section className="flex flex-col gap-4" aria-label={t`Convites`}>
          <BlockTitle
            title={t`Convites`}
            description={
              invitationsLoading || invitationsError
                ? t`Convites enviados para a organização.`
                : t`${invitationCounts}. Convites pendentes expiram sozinhos.`
            }
          />
          {invitationsLoading ? (
            <RowsSkeleton rows={2} />
          ) : invitationsError ? (
            <SettingsLoadError
              error={invitationsError}
              what={t`os convites`}
              onRetry={() => void invitationsQuery.refetch()}
              retrying={invitationsQuery.isRefetching}
            />
          ) : (
            <RowList aria-label={t`Convites enviados`}>
              {invitations.map((invitation) => {
                const isPending = invitation.status === 'pending'
                const isExpired = isPending && invitation.expiresAt < new Date()
                const inviter = getInviterName(members, invitation.inviterId)
                const timeRemaining = formatInvitationTimeRemaining(
                  invitation.expiresAt,
                )
                return (
                  <SettingsRow
                    key={invitation.id}
                    media={
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                        {isPending ? (
                          <SendIcon aria-hidden className="size-4" />
                        ) : (
                          <MailIcon aria-hidden className="size-4" />
                        )}
                      </span>
                    }
                    title={invitation.email}
                    badges={
                      <InvitationStatusBadge status={invitation.status} />
                    }
                    subtitle={
                      <>
                        {getOrganizationRoleLabel(invitation.role)}
                        {inviter ? ` · ${t`convidado por ${inviter}`}` : ''}
                        {isPending && !isExpired
                          ? ` · ${t`expira em ${timeRemaining}`}`
                          : ''}
                        {isExpired ? (
                          <span className="text-destructive-foreground">
                            {' · '}
                            {t`expirado`}
                          </span>
                        ) : null}
                      </>
                    }
                    actions={
                      isPending && !isExpired ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          loading={cancellingInvitation === invitation.id}
                          onClick={() => handleCancelInvitation(invitation.id)}
                          aria-label={t`Cancelar convite de ${{ email: invitation.email }}`}
                        >
                          {t`Cancelar convite`}
                        </Button>
                      ) : null
                    }
                  />
                )
              })}
            </RowList>
          )}
        </section>
      ) : null}

      <Dialog
        open={inviteOpen}
        onOpenChange={(next) => {
          if (!next && isInviting) return
          setInviteOpen(next)
        }}
      >
        <DialogContent>
          <form
            className="flex flex-col gap-4"
            onSubmit={handleInviteMember}
            noValidate
          >
            <DialogHeader>
              <DialogTitle>{t`Convidar membro`}</DialogTitle>
              <DialogDescription>
                {t`A pessoa recebe um link por email para entrar no laboratório com a função escolhida.`}
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-4">
              <Field label={t`Email`} error={inviteError}>
                <Input
                  type="email"
                  autoFocus
                  value={inviteEmail}
                  onChange={(e) => {
                    setInviteEmail(e.target.value)
                    setInviteError(null)
                  }}
                  readOnly={isInviting}
                  placeholder={t`email@exemplo.com`}
                />
              </Field>
              <Field label={t`Função`}>
                <Select
                  value={inviteRole}
                  onValueChange={(value) => {
                    if (
                      typeof value === 'string' &&
                      isGlobalMemberRole(value)
                    ) {
                      setInviteRole(value)
                    }
                  }}
                  disabled={isInviting}
                >
                  <SelectTrigger aria-label={t`Função do convidado`}>
                    <SelectValue>
                      {availableRoles.find((r) => r.value === inviteRole)
                        ?.label || t`Membro`}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {availableRoles.map((role) => (
                      <SelectItem key={role.value} value={role.value}>
                        {role.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                disabled={isInviting}
                onClick={() => setInviteOpen(false)}
              >
                {t`Cancelar`}
              </Button>
              <Button type="submit" loading={isInviting}>
                <MailIcon />
                {t`Enviar convite`}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmActionDialog
        open={roleChangeOpen}
        onOpenChange={setRoleChangeOpen}
        pending={updatingRoleFor !== null}
        title={
          roleChange
            ? t`Mudar a função de ${changeMemberName} para ${changeRoleLabel}?`
            : t`Mudar a função?`
        }
        description={
          roleChange
            ? describeRoleChange(
                roleChange.member.user.name,
                roleChange.member.role,
                roleChange.role,
              )
            : ''
        }
        confirmLabel={t`Mudar função`}
        finalFocus={() =>
          (roleChange && roleTriggers.current.get(roleChange.member.id)) ?? true
        }
        onConfirm={() => {
          if (!roleChange) return
          void applyMemberRole(roleChange.member.id, roleChange.role).then(
            (saved) => {
              if (saved) setRoleChangeOpen(false)
            },
          )
        }}
      />

      <ConfirmActionDialog
        open={removeOpen}
        onOpenChange={setRemoveOpen}
        destructive
        pending={isRemoving}
        title={t`Remover ${removeName}?`}
        description={
          <>
            <Trans>
              {removeEmail} perde o acesso ao laboratório agora. Os registros
              que a pessoa criou continuam no histórico. Para devolver o acesso,
              é preciso convidar de novo.
            </Trans>
          </>
        }
        confirmLabel={t`Remover membro`}
        finalFocus={settingsFocusTarget}
        onConfirm={() => void handleRemoveMember()}
      />
    </div>
  )
}

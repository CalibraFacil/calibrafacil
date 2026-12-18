import { useMemo, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from '@calibra-facil/ui/toast-facade'
import { ArchiveIcon, IdCardIcon, PencilLineIcon, PlusIcon } from 'lucide-react'
import { plural, t } from '@lingui/core/macro'

import { calibraApi } from '@/utils/api'
import { isLabManagerRole } from '@/hooks/use-current-role'
import { useLabCountry } from '@/hooks/use-lab-country'
import { countryDisplayName } from '@/shared/country/country-options'
import { UnitIdentityDialog } from './unit-identity-dialog'
import { useOrganizationGovernanceActivityData } from '@/features/settings/queries'
import type {
  GovernanceMember,
  OrganizationUnit,
  UnitAssignmentRole,
} from '@/features/settings/types'
import {
  buildDraftAssignmentsForMember,
  createAssignmentDrafts,
  EDITABLE_UNIT_ASSIGNMENT_ROLES,
  formatGovernanceActivityTime,
  getGovernanceActivityDescription,
  getGovernanceActivityLabel,
  getOrganizationRoleLabel,
  getUnitAssignmentRoleLabel,
  hasAssignmentChanges,
  isEditableUnitAssignmentRole,
  organizationAssignmentQueryKeys,
  organizationUnitGovernanceQueryKeys,
  updateAssignmentDraftOverride,
  type AssignmentDrafts,
} from '@/features/settings/organization-model'
import type { ActiveOrganization } from '@/features/settings/organization/shared'
import { settingsFocusTarget } from '../focus'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import { Alert, AlertDescription } from '@calibra-facil/ui/alert'
import { Badge } from '@calibra-facil/ui/badge'
import { Button } from '@calibra-facil/ui/button'
import { Field } from '@calibra-facil/ui/field'
import { InlineNameEditor } from '@calibra-facil/ui/inline-name-editor'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@calibra-facil/ui/select'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { cn } from '@calibra-facil/ui/utils'

import {
  RowList,
  SaveStatus,
  SettingsEmpty,
  SettingsLoadError,
  SettingsRow,
} from '../settings-page'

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

type UnitDialog =
  | { kind: 'create' }
  | { kind: 'rename'; unit: OrganizationUnit }
  | null

export function OrganizationUnitsSection({
  activeOrg,
  canManageOrganizationUnits,
  canManageAssignments,
  canViewGovernance,
  units,
  unitsLoading,
  unitsError,
  onRetryUnits,
  governanceMembers,
  governanceMembersLoading,
}: {
  activeOrg: ActiveOrganization
  canManageOrganizationUnits: boolean
  canManageAssignments: boolean
  canViewGovernance: boolean
  units: OrganizationUnit[]
  unitsLoading: boolean
  unitsError: unknown
  onRetryUnits: () => void
  governanceMembers: GovernanceMember[]
  governanceMembersLoading: boolean
}) {
  const queryClient = useQueryClient()
  const [savingAssignmentsFor, setSavingAssignmentsFor] = useState<
    string | null
  >(null)
  const [assignmentDraftOverrides, setAssignmentDraftOverrides] =
    useState<AssignmentDrafts>({})
  const [unitEditor, setUnitEditor] = useState<UnitDialog>(null)
  const [archiveTarget, setArchiveTarget] = useState<OrganizationUnit | null>(
    null,
  )
  const [archiveOpen, setArchiveOpen] = useState(false)
  const [updatingUnitId, setUpdatingUnitId] = useState<number | null>(null)
  const [identityUnit, setIdentityUnit] = useState<OrganizationUnit | null>(
    null,
  )
  const { country: labCountry } = useLabCountry()

  const governanceActivityQuery = useOrganizationGovernanceActivityData({
    organizationId: activeOrg.id,
    enabled: true,
  })

  const baseAssignmentDrafts = useMemo<AssignmentDrafts>(
    () => createAssignmentDrafts(governanceMembers, units),
    [governanceMembers, units],
  )
  const invalidateQueryKeys = (queryKeys: ReadonlyArray<readonly unknown[]>) =>
    Promise.all(
      queryKeys.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    )

  const createUnitMutation = useMutation({
    mutationFn: async (name: string) =>
      calibraApi.units.createAdminUnit({ body: { name } }),
    onSuccess: async (_result, name) => {
      setUnitEditor(null)
      await invalidateQueryKeys(
        organizationUnitGovernanceQueryKeys(activeOrg.id),
      )
      toast.success(t`Unidade ${name} criada`)
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : t`Erro ao criar unidade`,
      )
    },
  })

  const updateUnitMutation = useMutation({
    mutationFn: async ({
      unitId,
      payload,
    }: {
      unitId: number
      payload: { name?: string; status?: 'ACTIVE' | 'ARCHIVED' }
    }) =>
      calibraApi.units.updateAdminUnit({
        params: { id: unitId },
        body: payload,
      }),
    onSuccess: async (_result, { payload }) => {
      setUpdatingUnitId(null)
      setUnitEditor(null)
      setArchiveOpen(false)
      await invalidateQueryKeys(
        organizationUnitGovernanceQueryKeys(activeOrg.id),
      )
      const unitName = payload.name ?? ''
      toast.success(
        payload.name
          ? t`Unidade renomeada para ${unitName}`
          : payload.status === 'ARCHIVED'
            ? t`Unidade arquivada`
            : t`Unidade reativada`,
      )
    },
    onError: (error) => {
      setUpdatingUnitId(null)
      toast.error(
        error instanceof Error ? error.message : t`Erro ao atualizar unidade`,
      )
    },
  })

  const updateAssignmentsMutation = useMutation({
    mutationFn: async ({
      memberId,
      assignments,
    }: {
      memberId: string
      assignments: Array<{ unitId: number; role: UnitAssignmentRole }>
    }) =>
      calibraApi.units.updateMemberAssignments({
        params: { memberId },
        body: { assignments },
      }),
    onSuccess: async () => {
      setSavingAssignmentsFor(null)
      await invalidateQueryKeys(organizationAssignmentQueryKeys(activeOrg.id))
      toast.success(t`Atribuições atualizadas com sucesso`)
    },
    onError: (error) => {
      setSavingAssignmentsFor(null)
      toast.error(
        error instanceof Error
          ? error.message
          : t`Erro ao atualizar atribuições`,
      )
    },
  })

  const updateAssignmentDraft = (
    memberId: string,
    unitId: number,
    role: UnitAssignmentRole | 'none',
  ) => {
    setAssignmentDraftOverrides((current) =>
      updateAssignmentDraftOverride({ current, memberId, unitId, role }),
    )
  }

  const getDraftAssignmentsForMember = (memberId: string) =>
    buildDraftAssignmentsForMember({
      memberId,
      units,
      baseDrafts: baseAssignmentDrafts,
      overrides: assignmentDraftOverrides,
    })

  const handleSaveAssignments = async (member: GovernanceMember) => {
    setSavingAssignmentsFor(member.id)
    try {
      await updateAssignmentsMutation.mutateAsync({
        memberId: member.id,
        assignments: getDraftAssignmentsForMember(member.id),
      })
      setAssignmentDraftOverrides((current) => {
        const { [member.id]: _saved, ...rest } = current
        return rest
      })
    } catch {
      setSavingAssignmentsFor(null)
    }
  }

  const openCreate = () => {
    setUnitEditor({ kind: 'create' })
  }

  const openRename = (unit: OrganizationUnit) => {
    setUnitEditor({ kind: 'rename', unit })
  }

  const submitUnitName = (name: string) => {
    if (!unitEditor) return
    if (unitEditor.kind === 'create') {
      createUnitMutation.mutate(name)
      return
    }
    setUpdatingUnitId(unitEditor.unit.id)
    updateUnitMutation.mutate({
      unitId: unitEditor.unit.id,
      payload: { name },
    })
  }

  const requestStatusChange = (unit: OrganizationUnit) => {
    if (unit.status === 'ACTIVE') {
      setArchiveTarget(unit)
      setArchiveOpen(true)
      return
    }
    setUpdatingUnitId(unit.id)
    updateUnitMutation.mutate({
      unitId: unit.id,
      payload: { status: 'ACTIVE' },
    })
  }

  const creating = unitEditor?.kind === 'create'
  const renamingId = unitEditor?.kind === 'rename' ? unitEditor.unit.id : null
  const createEditor = (
    <li className="px-4 py-3.5">
      <InlineNameEditor
        label={t`Nome da nova unidade`}
        placeholder={t`Ex.: Laboratório de massa`}
        hint={t`Enter cria, Esc cancela. Depois você atribui os membros a ela.`}
        submitLabel={t`Criar unidade`}
        cancelLabel={t`Cancelar`}
        pending={createUnitMutation.isPending}
        onSubmit={submitUnitName}
        onCancel={() => setUnitEditor(null)}
      />
    </li>
  )
  const activeCount = units.filter((unit) => unit.status === 'ACTIVE').length
  const activeLabel = plural(activeCount, {
    0: '# ativas',
    one: '# ativa',
    other: '# ativas',
  })
  const unitTotal = units.length
  const archiveName = archiveTarget?.name ?? t`a unidade`

  return (
    <div className="flex flex-col gap-10">
      <section
        id="unidades"
        className="flex scroll-mt-16 flex-col gap-4 md:scroll-mt-4"
        aria-label={t`Unidades`}
      >
        <BlockTitle
          title={t`Unidades`}
          description={
            unitsLoading || unitsError
              ? t`Estruture a operação do laboratório por unidade operacional.`
              : t`${activeLabel} de ${unitTotal}. Cada unidade tem seus próprios registros e equipe.`
          }
          action={
            canManageOrganizationUnits ? (
              <Button onClick={openCreate} disabled={creating}>
                <PlusIcon />
                {t`Nova unidade`}
              </Button>
            ) : null
          }
        />
        {!canManageOrganizationUnits ? (
          <Alert variant="info">
            <AlertDescription>
              {t`Você pode consultar as unidades e gerenciar atribuições dentro do seu escopo. Criar, renomear e arquivar unidades é com administradores globais.`}
            </AlertDescription>
          </Alert>
        ) : null}

        {unitsLoading ? (
          <div className="divide-y overflow-hidden rounded-xl border bg-card">
            {[1, 2].map((i) => (
              <div key={i} className="flex items-center gap-4 px-4 py-3.5">
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-3 w-24" />
                </div>
                <Skeleton className="h-8 w-24" />
              </div>
            ))}
          </div>
        ) : unitsError ? (
          <SettingsLoadError
            error={unitsError}
            what={t`as unidades`}
            onRetry={onRetryUnits}
          />
        ) : units.length === 0 && creating ? (
          <RowList aria-label={t`Unidades do laboratório`}>
            {createEditor}
          </RowList>
        ) : units.length === 0 ? (
          <SettingsEmpty
            title={t`Nenhuma unidade ainda`}
            description={t`Crie a primeira unidade para separar a operação do laboratório por local.`}
            actions={
              canManageOrganizationUnits ? (
                <Button variant="outline" onClick={openCreate}>
                  {t`Nova unidade`}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <RowList aria-label={t`Unidades do laboratório`}>
            {creating ? createEditor : null}
            {units.map((unit) => {
              const busy =
                updatingUnitId === unit.id || updateUnitMutation.isPending
              if (renamingId === unit.id) {
                return (
                  <li key={unit.id} className="px-4 py-3.5">
                    <InlineNameEditor
                      initialValue={unit.name}
                      label={t`Novo nome de ${{ unit: unit.name }}`}
                      hint={t`Enter salva, Esc cancela. O identificador (${{ slug: unit.slug }}) continua o mesmo.`}
                      submitLabel={t`Salvar nome`}
                      cancelLabel={t`Cancelar`}
                      pending={updateUnitMutation.isPending}
                      onSubmit={submitUnitName}
                      onCancel={() => setUnitEditor(null)}
                    />
                  </li>
                )
              }
              return (
                <SettingsRow
                  key={unit.id}
                  title={unit.name}
                  badges={
                    <>
                      {unit.isDefault ? (
                        <Badge variant="outline">
                          {t({ message: 'Padrão', context: 'default item' })}
                        </Badge>
                      ) : null}
                      <StatusBadge
                        tone={unit.status === 'ACTIVE' ? 'ok' : 'neutral'}
                      >
                        {unit.status === 'ACTIVE' ? t`Ativa` : t`Arquivada`}
                      </StatusBadge>
                    </>
                  }
                  subtitle={
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-mono">{unit.slug}</span>
                      {unit.country && unit.country !== (labCountry ?? 'BR') ? (
                        <Badge variant="outline">
                          {countryDisplayName(unit.country)}
                        </Badge>
                      ) : null}
                    </span>
                  }
                  actions={
                    canManageOrganizationUnits ? (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => openRename(unit)}
                        >
                          <PencilLineIcon />
                          {t`Renomear`}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          data-testid={`unit-identity-${unit.id}`}
                          onClick={() => setIdentityUnit(unit)}
                        >
                          <IdCardIcon />
                          {t`Identidade e endereço`}
                        </Button>
                        {unit.isDefault ? null : (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            loading={
                              updatingUnitId === unit.id &&
                              updateUnitMutation.isPending
                            }
                            disabled={busy}
                            onClick={() => requestStatusChange(unit)}
                          >
                            {unit.status === 'ACTIVE' ? (
                              <>
                                <ArchiveIcon />
                                {t`Arquivar`}
                              </>
                            ) : (
                              t`Reativar`
                            )}
                          </Button>
                        )}
                      </>
                    ) : null
                  }
                />
              )
            })}
          </RowList>
        )}
      </section>

      {canViewGovernance ? (
        <section
          id="governanca"
          className="flex scroll-mt-16 flex-col gap-4 md:scroll-mt-4"
          aria-label={t`Governança por unidade`}
        >
          <BlockTitle
            title={t`Governança por unidade`}
            description={t`Quem atua em cada unidade e com qual papel. Administradores e proprietários têm acesso global e não dependem de atribuição.`}
          />
          {governanceMembersLoading ? (
            <div className="divide-y overflow-hidden rounded-xl border bg-card">
              {[1, 2, 3].map((i) => (
                <div key={i} className="flex items-center gap-3 px-4 py-3.5">
                  <Skeleton className="size-9 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-3 w-48" />
                  </div>
                </div>
              ))}
            </div>
          ) : governanceMembers.length === 0 ? (
            <SettingsEmpty
              title={t`Nenhum membro no seu escopo`}
              description={t`Quando houver membros nas unidades que você governa, as atribuições aparecem aqui.`}
            />
          ) : (
            <RowList aria-label={t`Atribuições por membro`}>
              {governanceMembers.map((member) => {
                const isGlobalManagerMember = isLabManagerRole(member.role)
                const draft = getDraftAssignmentsForMember(member.id)
                const changed = hasAssignmentChanges(member, draft)
                const currentAssignments = member.assignments
                  .map(
                    (assignment) =>
                      `${assignment.unitName} (${getUnitAssignmentRoleLabel(assignment.role)})`,
                  )
                  .join(', ')
                const saving = savingAssignmentsFor === member.id
                return (
                  <SettingsRow
                    key={member.id}
                    title={member.name}
                    subtitle={member.email}
                    badges={
                      <Badge variant="outline">
                        {getOrganizationRoleLabel(member.role)}
                      </Badge>
                    }
                    actions={
                      isGlobalManagerMember ? (
                        <StatusBadge tone="info">{t`Acesso global`}</StatusBadge>
                      ) : null
                    }
                  >
                    {isGlobalManagerMember ? (
                      <p className="mt-2 text-muted-foreground text-sm">
                        {t`As atribuições por unidade não restringem proprietário nem administrador.`}
                      </p>
                    ) : (
                      <div className="mt-3 flex flex-col gap-3">
                        <div className="grid gap-3 @lg:grid-cols-2">
                          {units.map((unit) => {
                            const current =
                              assignmentDraftOverrides[member.id]?.[unit.id] ??
                              baseAssignmentDrafts[member.id]?.[unit.id] ??
                              'none'
                            return (
                              <Field
                                key={`${member.id}-${unit.id}`}
                                label={unit.name}
                              >
                                <Select
                                  value={current}
                                  onValueChange={(value) => {
                                    if (
                                      typeof value !== 'string' ||
                                      !isEditableUnitAssignmentRole(value)
                                    ) {
                                      return
                                    }
                                    updateAssignmentDraft(
                                      member.id,
                                      unit.id,
                                      value,
                                    )
                                  }}
                                  disabled={!canManageAssignments || saving}
                                >
                                  <SelectTrigger
                                    aria-label={t`Papel de ${{ member: member.name }} em ${{ unit: unit.name }}`}
                                  >
                                    <SelectValue>
                                      {getUnitAssignmentRoleLabel(current)}
                                    </SelectValue>
                                  </SelectTrigger>
                                  <SelectContent>
                                    {EDITABLE_UNIT_ASSIGNMENT_ROLES.map(
                                      (role) => (
                                        <SelectItem key={role} value={role}>
                                          {getUnitAssignmentRoleLabel(role)}
                                        </SelectItem>
                                      ),
                                    )}
                                  </SelectContent>
                                </Select>
                              </Field>
                            )
                          })}
                        </div>
                        <div
                          className={cn(
                            'flex flex-wrap items-center justify-between gap-3 border-t pt-3',
                          )}
                        >
                          <p className="text-muted-foreground text-xs">
                            {changed ? (
                              <SaveStatus dirty savedAt={null} />
                            ) : member.assignments.length > 0 ? (
                              t`Atual: ${currentAssignments}`
                            ) : (
                              t`Sem atribuições ativas neste escopo.`
                            )}
                          </p>
                          <Button
                            type="button"
                            size="sm"
                            loading={saving}
                            disabled={!canManageAssignments || !changed}
                            onClick={() => handleSaveAssignments(member)}
                          >
                            {t`Salvar atribuições`}
                          </Button>
                        </div>
                      </div>
                    )}
                  </SettingsRow>
                )
              })}
            </RowList>
          )}
        </section>
      ) : null}

      {canViewGovernance ? (
        <section
          className="flex flex-col gap-4"
          aria-label={t`Atividade de governança`}
        >
          <BlockTitle
            title={t`Atividade de governança`}
            description={t`Mudanças recentes em unidades, papéis e atribuições dentro do seu escopo.`}
          />
          {governanceActivityQuery.isPending ? (
            <div className="space-y-3">
              {[1, 2, 3].map((item) => (
                <Skeleton key={item} className="h-14 w-full" />
              ))}
            </div>
          ) : governanceActivityQuery.data?.data.length ? (
            <RowList aria-label={t`Atividade de governança`}>
              {governanceActivityQuery.data.data.map((event) => (
                <SettingsRow
                  key={event.id}
                  title={getGovernanceActivityLabel(event)}
                  badges={
                    <Badge variant="outline">
                      {event.unit
                        ? (event.unit.name ?? t`Unidade removida`)
                        : t`Escopo global`}
                    </Badge>
                  }
                  subtitle={getGovernanceActivityDescription(event)}
                  actions={
                    <div className="text-end text-muted-foreground text-xs tabular-nums">
                      <p>{formatGovernanceActivityTime(event.createdAt)}</p>
                      <p>
                        {event.actorUser
                          ? (event.actorUser.name ?? t`Usuário removido`)
                          : t`Sistema`}
                      </p>
                    </div>
                  }
                />
              ))}
            </RowList>
          ) : (
            <p className="rounded-xl border border-dashed p-4 text-muted-foreground text-sm">
              {t`Ainda não há atividade recente de governança no seu escopo.`}
            </p>
          )}
        </section>
      ) : null}

      {identityUnit ? (
        <UnitIdentityDialog
          unit={identityUnit}
          labCountry={labCountry}
          open={identityUnit !== null}
          onOpenChange={(open) => {
            if (!open) setIdentityUnit(null)
          }}
          onSaved={async () => {
            await invalidateQueryKeys(
              organizationUnitGovernanceQueryKeys(activeOrg.id),
            )
          }}
        />
      ) : null}

      <ConfirmActionDialog
        open={archiveOpen}
        onOpenChange={setArchiveOpen}
        destructive
        pending={updateUnitMutation.isPending}
        title={t`Arquivar ${archiveName}?`}
        description={t`A unidade passa a constar como arquivada. Os registros que já pertencem a ela são mantidos e você pode reativá-la quando quiser.`}
        confirmLabel={t`Arquivar unidade`}
        finalFocus={settingsFocusTarget}
        onConfirm={() => {
          if (!archiveTarget) return
          setUpdatingUnitId(archiveTarget.id)
          updateUnitMutation.mutate({
            unitId: archiveTarget.id,
            payload: { status: 'ARCHIVED' },
          })
        }}
      />
    </div>
  )
}

import { plural, t } from '@lingui/core/macro'
import { useState, type FormEvent } from 'react'
import { z } from 'zod'
import { Link, useNavigate } from '@tanstack/react-router'
import { toast } from '@calibra-facil/ui/toast-facade'
import { BuildingIcon, PlusIcon } from 'lucide-react'

import { Button } from '@calibra-facil/ui/button'
import { Input } from '@calibra-facil/ui/input'
import { Field } from '@calibra-facil/ui/field'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@calibra-facil/ui/dialog'
import { DataTable } from '@calibra-facil/ui/data-table'
import { EmptyState } from '@calibra-facil/ui/empty'
import { TableState } from '@calibra-facil/ui/table'
import {
  ListFooter,
  ListFrame,
  ListPagination,
  ListSearch,
  ListToolbar,
} from '@calibra-facil/ui/list-frame'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import { foldText } from '@calibra-facil/shared/text'
import { formatNumber } from '@calibra-facil/shared/format'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import { ListErrorState } from '@/components/list/list-states'
import {
  StackedRow,
  StackedRows,
  StackedRowsSkeleton,
} from '@/shared/stacked-rows'
import { customerGroupsColumns } from '@/features/customer-groups/components/columns'
import {
  useCreateCustomerGroupMutation,
  useCustomerGroupsList,
} from './queries'

export function CustomerGroupsPage() {
  const navigate = useNavigate()
  const { activeOrganizationId, isContextSwitching } =
    useDashboardContextState()
  const [createOpen, setCreateOpen] = useState(false)
  const [search, setSearch] = useState('')

  const {
    query: { data, error, refetch },
  } = useCustomerGroupsList(activeOrganizationId, !isContextSwitching)
  const groups = data?.data ?? []
  // `data` is undefined until the first answer (a disabled query too): that,
  // not `isLoading`, decides between the skeleton and an empty state.
  const isPending = data === undefined
  const branchTotal = formatNumber(
    groups.reduce((sum, group) => sum + group.branchCount, 0),
  )
  const needle = foldText(search.trim())
  const visibleGroups = needle
    ? groups.filter((group) => foldText(group.name).includes(needle))
    : groups

  return (
    <PageContainer>
      <PageHeader
        back={{ label: t`Clientes`, render: <Link to="/dashboard/clients" /> }}
        title={t`Grupos de clientes`}
        description={
          groups.length > 0
            ? undefined
            : t`Organize redes de clientes multiunidade. O gestor do grupo vê todas as unidades de forma consolidada no portal.`
        }
        meta={
          groups.length > 0
            ? [
                {
                  label: plural(groups.length, {
                    0: '0 grupos',
                    one: '# grupo',
                    other: '# grupos',
                  }),
                },
                {
                  label: t`${branchTotal} unidades`,
                },
              ]
            : undefined
        }
        primaryAction={
          <Button onClick={() => setCreateOpen(true)}>
            <PlusIcon />
            {t`Novo grupo`}
          </Button>
        }
      />

      {!error && !isPending && groups.length === 0 ? (
        <TableState>
          <EmptyState
            titleAs="h2"
            icon={BuildingIcon}
            title={t`Nenhum grupo cadastrado`}
            description={t`Crie um grupo para reunir as unidades de uma rede de clientes e dar ao gestor uma visão consolidada no portal.`}
            actions={
              <Button onClick={() => setCreateOpen(true)}>
                <PlusIcon />
                {t`Novo grupo`}
              </Button>
            }
          />
        </TableState>
      ) : (
        <ListFrame>
          <ListToolbar>
            <ListSearch
              value={search}
              onValueChange={setSearch}
              placeholder={t`Buscar grupo…`}
            />
          </ListToolbar>
          {error ? (
            <ListErrorState
              title={t`Não foi possível carregar os grupos`}
              error={error}
              onRetry={() => void refetch()}
            />
          ) : !isPending && visibleGroups.length === 0 ? (
            <TableState>
              <EmptyState
                size="sm"
                icon={BuildingIcon}
                title={t`Nenhum resultado`}
                description={t`Nenhum grupo corresponde à busca.`}
                actions={
                  <Button variant="outline" onClick={() => setSearch('')}>
                    {t`Limpar busca`}
                  </Button>
                }
              />
            </TableState>
          ) : (
            <>
              <div className="hidden md:block">
                <DataTable
                  columns={customerGroupsColumns}
                  data={visibleGroups}
                  isLoading={isPending}
                  loadingRows={3}
                  itemName={t`grupos`}
                  onRowClick={(group) =>
                    navigate({
                      to: '/dashboard/clients/groups/$groupId/overview',
                      params: { groupId: String(group.id) },
                    })
                  }
                />
              </div>
              <div className="md:hidden">
                {isPending ? (
                  <StackedRowsSkeleton />
                ) : (
                  <StackedRows label={t`Grupos de clientes`}>
                    {visibleGroups.map((group) => (
                      <StackedRow
                        key={group.id}
                        link={(props) => (
                          <Link
                            to="/dashboard/clients/groups/$groupId/overview"
                            params={{ groupId: String(group.id) }}
                            {...props}
                          />
                        )}
                        icon={BuildingIcon}
                        title={group.name}
                        facts={[
                          plural(group.branchCount, {
                            0: '0 unidades',
                            one: '# unidade',
                            other: '# unidades',
                          }),
                        ]}
                      />
                    ))}
                  </StackedRows>
                )}
              </div>
              {isPending ? null : (
                <ListFooter>
                  <ListPagination
                    page={1}
                    pageSize={Math.max(1, visibleGroups.length)}
                    total={visibleGroups.length}
                    itemLabel={t`grupos`}
                  />
                </ListFooter>
              )}
            </>
          )}
        </ListFrame>
      )}

      <CreateGroupDialog open={createOpen} onOpenChange={setCreateOpen} />
    </PageContainer>
  )
}

const GroupFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, { error: () => t`Informe o nome do grupo.` }),
  email: z.union([
    z.literal(''),
    z.email({ error: () => t`Informe um e-mail válido.` }),
  ]),
})

type GroupFormErrors = { name?: string; email?: string }

function CreateGroupDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [errors, setErrors] = useState<GroupFormErrors>({})
  const createMutation = useCreateCustomerGroupMutation()

  function handleOpenChange(next: boolean) {
    // A request in flight keeps the dialog: closing would hide its outcome.
    if (!next && createMutation.isPending) return
    if (!next) setErrors({})
    onOpenChange(next)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsed = GroupFormSchema.safeParse({
      name,
      email: email.trim(),
    })
    if (!parsed.success) {
      const next: GroupFormErrors = {}
      for (const issue of parsed.error.issues) {
        const key = issue.path[0]
        if (key === 'name' || key === 'email') next[key] ??= issue.message
      }
      setErrors(next)
      return
    }
    setErrors({})
    createMutation.mutate(
      { name: parsed.data.name, email: parsed.data.email || undefined },
      {
        onSuccess: (group) => {
          toast.success(t`Grupo criado`)
          setName('')
          setEmail('')
          onOpenChange(false)
          navigate({
            to: '/dashboard/clients/groups/$groupId/unidades',
            params: { groupId: String(group.id) },
          })
        },
        onError: (error) => toast.error(error.message),
      },
    )
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <form onSubmit={submit} noValidate className="contents">
          <DialogHeader>
            <DialogTitle>{t`Novo grupo de clientes`}</DialogTitle>
            <DialogDescription>
              {t`O grupo recebe um acesso próprio ao portal. Informe o e-mail do gestor para enviar o convite (opcional).`}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4 py-2">
            <Field label={t`Nome do grupo`} error={errors.name}>
              <Input
                value={name}
                onChange={(event) => {
                  setName(event.target.value)
                  if (errors.name) setErrors((e) => ({ ...e, name: undefined }))
                }}
                placeholder={t`Ex.: Rede Concreto Modelo`}
              />
            </Field>
            <Field
              label={t`E-mail do gestor (opcional)`}
              description={t`Recebe um convite para acessar o portal consolidado do grupo.`}
              error={errors.email}
            >
              <Input
                type="email"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value)
                  if (errors.email) {
                    setErrors((e) => ({ ...e, email: undefined }))
                  }
                }}
                // oxlint-disable-next-line calibra/no-unlocalized-strings -- an example e-mail address stays as written
                placeholder="gestor@rede.com.br"
              />
            </Field>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={createMutation.isPending}
              onClick={() => handleOpenChange(false)}
            >
              {t`Cancelar`}
            </Button>
            <Button type="submit" loading={createMutation.isPending}>
              {t`Criar grupo`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

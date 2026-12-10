import { useState, type FormEvent } from 'react'
import { z } from 'zod'
import { Link, useNavigate } from '@tanstack/react-router'
import { toast } from '@calibra-facil/ui/toast-facade'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  Alert02Icon,
  Building03Icon,
  PlusSignIcon,
} from '@hugeicons/core-free-icons'

import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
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
import {
  ListFrame,
  ListSearch,
  ListToolbar,
} from '@calibra-facil/ui/list-frame'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import { foldText } from '@calibra-facil/shared/text'
import { formatNumber } from '@calibra-facil/shared/format'
import { useDashboardContextState } from '@/contexts/dashboard-context'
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
    query: { data, error, refetch, isFetching },
  } = useCustomerGroupsList(activeOrganizationId, !isContextSwitching)
  const groups = data?.data ?? []
  // `data` is undefined until the first answer (a disabled query too): that,
  // not `isLoading`, decides between the skeleton and an empty state.
  const isPending = data === undefined
  const needle = foldText(search.trim())
  const visibleGroups = needle
    ? groups.filter((group) => foldText(group.name).includes(needle))
    : groups

  return (
    <PageContainer>
      <PageHeader
        back={{ label: 'Clientes', render: <Link to="/dashboard/clients" /> }}
        title="Grupos de clientes"
        description={
          groups.length > 0
            ? undefined
            : 'Organize redes de clientes multiunidade. O gestor do grupo vê todas as unidades de forma consolidada no portal.'
        }
        meta={
          groups.length > 0
            ? [
                {
                  label: `${formatNumber(groups.length)} ${groups.length === 1 ? 'grupo' : 'grupos'}`,
                },
                {
                  label: `${formatNumber(
                    groups.reduce((sum, group) => sum + group.branchCount, 0),
                  )} unidades`,
                },
              ]
            : undefined
        }
        primaryAction={
          <Button onClick={() => setCreateOpen(true)}>
            <HugeiconsIcon icon={PlusSignIcon} />
            Novo grupo
          </Button>
        }
      />

      {error ? (
        <Alert variant="error">
          <HugeiconsIcon icon={Alert02Icon} />
          <AlertTitle>Não foi possível carregar os grupos.</AlertTitle>
          <AlertDescription>
            {error.message}
            <Button
              variant="outline"
              size="sm"
              className="w-fit"
              loading={isFetching}
              onClick={() => void refetch()}
            >
              Tentar novamente
            </Button>
          </AlertDescription>
        </Alert>
      ) : !isPending && groups.length === 0 ? (
        <div className="rounded-xl border bg-card">
          <EmptyState
            titleAs="h2"
            icon={Building03Icon}
            title="Nenhum grupo cadastrado"
            description="Crie um grupo para reunir as unidades de uma rede de clientes e dar ao gestor uma visão consolidada no portal."
            actions={
              <Button onClick={() => setCreateOpen(true)}>
                <HugeiconsIcon icon={PlusSignIcon} />
                Novo grupo
              </Button>
            }
          />
        </div>
      ) : (
        <ListFrame>
          <ListToolbar>
            <ListSearch
              value={search}
              onValueChange={setSearch}
              placeholder="Buscar grupo…"
            />
          </ListToolbar>
          {!isPending && visibleGroups.length === 0 ? (
            <div className="rounded-xl border bg-card">
              <EmptyState
                size="sm"
                icon={Building03Icon}
                title="Nenhum resultado"
                description="Nenhum grupo corresponde à busca."
                actions={
                  <Button variant="outline" onClick={() => setSearch('')}>
                    Limpar busca
                  </Button>
                }
              />
            </div>
          ) : (
            <>
              <div className="hidden md:block">
                <DataTable
                  columns={customerGroupsColumns}
                  data={visibleGroups}
                  isLoading={isPending}
                  itemName="grupos"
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
                  <StackedRows label="Grupos de clientes">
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
                        icon={Building03Icon}
                        title={group.name}
                        facts={[
                          `${group.branchCount} ${group.branchCount === 1 ? 'unidade' : 'unidades'}`,
                        ]}
                      />
                    ))}
                  </StackedRows>
                )}
              </div>
            </>
          )}
        </ListFrame>
      )}

      <CreateGroupDialog open={createOpen} onOpenChange={setCreateOpen} />
    </PageContainer>
  )
}

const GroupFormSchema = z.object({
  name: z.string().trim().min(1, 'Informe o nome do grupo.'),
  email: z.union([z.literal(''), z.email('Informe um e-mail válido.')]),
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
          toast.success('Grupo criado')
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
            <DialogTitle>Novo grupo de clientes</DialogTitle>
            <DialogDescription>
              O grupo recebe um acesso próprio ao portal. Informe o e-mail do
              gestor para enviar o convite (opcional).
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4 py-2">
            <Field label="Nome do grupo" error={errors.name}>
              <Input
                value={name}
                onChange={(event) => {
                  setName(event.target.value)
                  if (errors.name) setErrors((e) => ({ ...e, name: undefined }))
                }}
                placeholder="Ex.: Rede Concreto Modelo"
              />
            </Field>
            <Field
              label="E-mail do gestor (opcional)"
              description="Recebe um convite para acessar o portal consolidado do grupo."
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
              Cancelar
            </Button>
            <Button type="submit" loading={createMutation.isPending}>
              Criar grupo
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

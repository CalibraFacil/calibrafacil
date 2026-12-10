import { useMemo, useState } from 'react'
import { toast } from '@calibra-facil/ui/toast-facade'
import { HugeiconsIcon } from '@hugeicons/react'
import { Building03Icon, Unlink01Icon } from '@hugeicons/core-free-icons'

import { Button } from '@calibra-facil/ui/button'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { Field, FieldDescription, FieldLabel } from '@calibra-facil/ui/field'
import { EmptyState } from '@calibra-facil/ui/empty'
import { clientRouteId } from '@calibra-facil/shared/route-identifiers'
import { Link } from '@tanstack/react-router'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import {
  ClientPanel,
  ClientPanelBody,
  ClientSection,
  TableFrame,
} from '@/features/customers/components/client-detail-ui'
import { CustomerSearchCombobox } from '@/features/customers/components/customer-search-combobox'
import {
  useAssignBranchMutation,
  useCustomerGroupDetailData,
  useRemoveBranchMutation,
} from '@/features/customer-groups/queries'

export function CustomerGroupUnidadesTab({ groupId }: { groupId: number }) {
  const detailQuery = useCustomerGroupDetailData(groupId)
  const assignMutation = useAssignBranchMutation(groupId)
  const removeMutation = useRemoveBranchMutation(groupId)
  const [branchToAdd, setBranchToAdd] = useState('')
  const [branchToRemove, setBranchToRemove] = useState<{
    id: number
    name: string
  } | null>(null)

  const group = detailQuery.data
  const branchIds = useMemo(
    () => new Set((group?.branches ?? []).map((branch) => branch.id)),
    [group],
  )
  function assign() {
    const id = Number(branchToAdd)
    if (!Number.isInteger(id) || id <= 0) return
    assignMutation.mutate(id, {
      onSuccess: () => {
        setBranchToAdd('')
        toast.success('Unidade vinculada ao grupo')
      },
      onError: (error) => toast.error(error.message),
    })
  }

  function remove(customerId: number) {
    removeMutation.mutate(customerId, {
      onSuccess: () => {
        setBranchToRemove(null)
        toast.success('Unidade desvinculada')
      },
      onError: (error) => toast.error(error.message),
    })
  }

  return (
    <ClientPanel
      title="Unidades do grupo"
      description="Clientes deste laboratório que compõem a rede. O gestor do grupo vê todas as unidades de forma consolidada no portal."
    >
      <ClientPanelBody className="space-y-6">
        <ClientSection
          icon={<HugeiconsIcon icon={Building03Icon} className="size-4" />}
          title="Vincular unidade"
          description="Apenas clientes deste laboratório podem ser vinculados."
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <Field className="flex-1">
              <FieldLabel htmlFor="branch">Cliente</FieldLabel>
              <CustomerSearchCombobox
                id="branch"
                value={branchToAdd ? Number(branchToAdd) : null}
                onValueChange={(customerId) =>
                  setBranchToAdd(customerId === null ? '' : String(customerId))
                }
                excludeIds={branchIds}
                placeholder="Buscar cliente pelo nome, CNPJ ou e-mail…"
              />
              <FieldDescription>
                Um cliente só pode pertencer a um grupo por vez.
              </FieldDescription>
            </Field>
            <Button
              onClick={assign}
              disabled={!branchToAdd}
              loading={assignMutation.isPending}
            >
              Vincular
            </Button>
          </div>
        </ClientSection>

        <ClientSection
          icon={<HugeiconsIcon icon={Building03Icon} className="size-4" />}
          title="Unidades vinculadas"
          description="Remover uma unidade não a exclui — apenas a desvincula do grupo."
        >
          {detailQuery.isLoading ? (
            <TableFrame>
              <ul
                aria-busy="true"
                aria-label="Carregando unidades"
                className="divide-y"
              >
                {Array.from({ length: 3 }).map((_row, index) => (
                  <li
                    key={index}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5"
                  >
                    <div className="flex flex-col gap-2">
                      <Skeleton className="h-4 w-48" />
                      <Skeleton className="h-3.5 w-32" />
                    </div>
                    <Skeleton className="size-7 rounded-lg" />
                  </li>
                ))}
              </ul>
            </TableFrame>
          ) : !group || group.branches.length === 0 ? (
            <div className="rounded-xl border bg-card">
              <EmptyState
                size="sm"
                icon={Building03Icon}
                title="Nenhuma unidade neste grupo"
                description="Vincule clientes acima para montar a rede."
              />
            </div>
          ) : (
            <TableFrame>
              <ul className="divide-y">
                {group.branches.map((branch) => (
                  <li
                    key={branch.id}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <Link
                        to="/dashboard/clients/$id/overview"
                        params={{
                          id: clientRouteId({
                            name: branch.name,
                            taxId: branch.taxId,
                          }),
                        }}
                        className="block truncate font-medium text-sm hover:underline"
                      >
                        {branch.name}
                      </Link>
                      {branch.taxId ? (
                        <p className="font-mono text-muted-foreground text-xs tabular-nums">
                          {branch.taxId}
                        </p>
                      ) : null}
                    </div>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Desvincular ${branch.name}`}
                      onClick={() =>
                        setBranchToRemove({ id: branch.id, name: branch.name })
                      }
                    >
                      <HugeiconsIcon icon={Unlink01Icon} strokeWidth={1.5} />
                    </Button>
                  </li>
                ))}
              </ul>
            </TableFrame>
          )}
        </ClientSection>
      </ClientPanelBody>

      <ConfirmActionDialog
        open={branchToRemove !== null}
        onOpenChange={(open) => {
          if (!open) setBranchToRemove(null)
        }}
        title={`Desvincular ${branchToRemove?.name ?? 'unidade'}?`}
        description="A unidade deixa de fazer parte do grupo e some da visão consolidada do gestor no portal. O cliente e seus instrumentos não são excluídos, e dá para vincular de novo depois."
        confirmLabel="Desvincular unidade"
        destructive
        pending={removeMutation.isPending}
        // The row (and its button) is gone once the unit is unlinked.
        finalFocus={() => document.getElementById('branch')}
        onConfirm={() => {
          if (branchToRemove) remove(branchToRemove.id)
        }}
      />
    </ClientPanel>
  )
}

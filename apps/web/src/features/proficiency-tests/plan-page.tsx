import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useForm } from 'react-hook-form'
import { Delete02Icon, Notebook01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { formatInstant } from '@calibra-facil/shared/format'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { DatePicker } from '@calibra-facil/ui/date-picker'
import { EmptyState } from '@calibra-facil/ui/empty'
import { Field } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader, type PageMetaItem } from '@calibra-facil/ui/page-header'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@calibra-facil/ui/table'
import { Textarea } from '@calibra-facil/ui/textarea'
import { toast } from '@calibra-facil/ui/toast-facade'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import {
  CloudOnlyOfflineState,
  useDesktopCloudOnlyUnavailable,
} from '@/runtime/sync-status'
import { dashboardKeys } from '@/features/dashboard/keys'
import {
  parsePtPlanItemForm,
  type PtPlanItemFormData,
} from '@/features/proficiency-tests/forms'
import {
  useCreatePtPlanItem,
  usePtPlanData,
  useRemovePtPlanItem,
} from '@/features/proficiency-tests/queries'
import type { PtPlanItem } from '@/features/proficiency-tests/types'
import { pageHeaderFocusTarget } from '@/shared/page-header-focus'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import { IconTile } from '@/shared/icon-tile'
import {
  RecordActionDialog,
  useResetWhenClosed,
} from '@/shared/record-action-dialog'
import { ProficiencyTestIcon } from '@calibra-facil/ui/metrology-icons'
import { useQueryClient } from '@tanstack/react-query'

const DUE_SOON_WINDOW_DAYS = 90

type DueState = 'overdue' | 'due_soon' | 'ok' | 'unscheduled'

const DUE_PRESENTATION: Record<DueState, { label: string; tone: SignalTone }> =
  {
    overdue: { label: 'Vencido', tone: 'critical' },
    due_soon: { label: 'Vence em breve', tone: 'warning' },
    ok: { label: 'Em dia', tone: 'ok' },
    unscheduled: { label: 'Sem histórico', tone: 'neutral' },
  }

function dueState(item: PtPlanItem, now = new Date()): DueState {
  if (!item.nextDueAt) return 'unscheduled'
  const due = new Date(item.nextDueAt)
  if (due < now) return 'overdue'
  const soon = new Date(now)
  soon.setDate(soon.getDate() + DUE_SOON_WINDOW_DAYS)
  if (due <= soon) return 'due_soon'
  return 'ok'
}

function DueBadge({ state }: { state: DueState }) {
  const { label, tone } = DUE_PRESENTATION[state]
  return <StatusBadge tone={tone}>{label}</StatusBadge>
}

export function ProficiencyTestPlanPage() {
  const queryClient = useQueryClient()
  const cloudOnlyUnavailable = useDesktopCloudOnlyUnavailable()
  const { activeOrganizationId, isContextSwitching } =
    useDashboardContextState()
  const [addOpen, setAddOpen] = useState(false)
  const [removing, setRemoving] = useState<PtPlanItem | null>(null)

  const organizationId = activeOrganizationId ?? 'no-org'
  const canLoad =
    !cloudOnlyUnavailable &&
    Boolean(activeOrganizationId) &&
    !isContextSwitching

  const { data, isLoading, error, refetch } = usePtPlanData({
    organizationId,
    enabled: canLoad,
  })
  const removeMutation = useRemovePtPlanItem()

  const handleRemove = () => {
    if (!removing) return
    const item = removing
    removeMutation.mutate(item.id, {
      onSuccess: () => {
        void queryClient.invalidateQueries({ queryKey: dashboardKeys.all })
        toast.success(`“${item.scopePart}” removido do plano`)
        setRemoving(null)
      },
      // A failure shows inside the dialog (`error`), not as a toast.
    })
  }

  if (cloudOnlyUnavailable) {
    return (
      <CloudOnlyOfflineState title="Plano de participação indisponível offline" />
    )
  }

  const items = data?.data ?? []
  const now = new Date()
  const states = new Map(items.map((item) => [item.id, dueState(item, now)]))
  const overdue = items.filter((item) => states.get(item.id) === 'overdue')
  const dueSoon = items.filter((item) => states.get(item.id) === 'due_soon')

  const meta: PageMetaItem[] | undefined = data
    ? [
        overdue.length > 0
          ? {
              label: `${overdue.length} ${overdue.length === 1 ? 'item vencido' : 'itens vencidos'}`,
              tone: 'critical',
            }
          : { label: 'Nenhum item vencido' },
        ...(dueSoon.length > 0
          ? [
              {
                label: `${dueSoon.length} ${dueSoon.length === 1 ? 'vence' : 'vencem'} em ${DUE_SOON_WINDOW_DAYS} dias`,
                tone: 'warning' as const,
              },
            ]
          : []),
        {
          label: `${items.length} ${items.length === 1 ? 'parte do escopo' : 'partes do escopo'}`,
        },
      ]
    : undefined

  const header = (
    <PageHeader
      back={{
        label: 'Ensaios de proficiência',
        render: <Link to="/dashboard/proficiency-tests" />,
      }}
      media={<IconTile icon={ProficiencyTestIcon} />}
      title="Plano de participação"
      description={
        meta
          ? undefined
          : 'Cada parte do escopo deve ter participação satisfatória dentro da frequência planejada (padrão: ciclo de 4 anos).'
      }
      meta={meta}
      primaryAction={
        <Button onClick={() => setAddOpen(true)}>Adicionar ao plano</Button>
      }
    />
  )

  if (error) {
    return (
      <PageContainer>
        {header}
        <Alert variant="error">
          <AlertTitle>Não foi possível carregar o plano</AlertTitle>
          <AlertDescription>{error.message}</AlertDescription>
          <div className="mt-2">
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Tentar novamente
            </Button>
          </div>
        </Alert>
      </PageContainer>
    )
  }

  return (
    <PageContainer>
      {header}

      {isLoading || !canLoad ? (
        <div
          role="status"
          aria-busy="true"
          aria-label="Carregando o plano"
          className="flex flex-col gap-2 rounded-xl border bg-card p-4"
        >
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border bg-card">
          <EmptyState
            size="sm"
            icon={Notebook01Icon}
            title="Nenhuma parte do escopo planejada"
            description="Liste as partes do escopo e a frequência de participação: os vencimentos são calculados a partir da última participação satisfatória."
            actions={
              <Button variant="outline" onClick={() => setAddOpen(true)}>
                Adicionar ao plano
              </Button>
            }
          />
        </div>
      ) : (
        <>
          <div className="hidden md:block">
            <Table variant="card" scrollLabel="Itens do plano">
              <TableHeader>
                <TableRow>
                  <TableHead>Parte do escopo</TableHead>
                  <TableHead className="text-end">Frequência</TableHead>
                  <TableHead>Última satisfatória</TableHead>
                  <TableHead>Próximo vencimento</TableHead>
                  <TableHead>Situação</TableHead>
                  <TableHead>
                    <span className="sr-only">Ações</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => {
                  const state = states.get(item.id) ?? 'unscheduled'
                  return (
                    <TableRow key={item.id}>
                      <TableCell>
                        <div className="flex min-w-0 max-w-md flex-col gap-0.5">
                          <span className="font-medium">{item.scopePart}</span>
                          {item.riskJustification ? (
                            <span className="truncate text-muted-foreground text-xs">
                              {item.riskJustification}
                            </span>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell className="text-end tabular-nums">
                        {item.frequencyMonths} meses
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {item.lastSatisfactoryAt
                          ? formatInstant(item.lastSatisfactoryAt, 'date')
                          : '—'}
                      </TableCell>
                      <TableCell
                        className={
                          state === 'overdue'
                            ? 'font-medium text-destructive-foreground tabular-nums'
                            : state === 'due_soon'
                              ? 'font-medium text-warning-foreground tabular-nums'
                              : 'tabular-nums'
                        }
                      >
                        {item.nextDueAt
                          ? formatInstant(item.nextDueAt, 'date')
                          : '—'}
                      </TableCell>
                      <TableCell>
                        <DueBadge state={state} />
                      </TableCell>
                      <TableCell className="text-end">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => setRemoving(item)}
                          aria-label={`Remover ${item.scopePart} do plano`}
                        >
                          <HugeiconsIcon icon={Delete02Icon} />
                        </Button>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>

          <ul
            aria-label="Itens do plano"
            className="divide-y overflow-hidden rounded-xl border bg-card shadow-xs/5 md:hidden"
          >
            {items.map((item) => {
              const state = states.get(item.id) ?? 'unscheduled'
              return (
                <li
                  key={item.id}
                  className="flex items-start gap-3 px-3.5 py-3"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-medium text-sm">
                        {item.scopePart}
                      </span>
                      <DueBadge state={state} />
                    </div>
                    <span className="text-muted-foreground text-xs tabular-nums">
                      A cada {item.frequencyMonths} meses
                      {item.nextDueAt
                        ? ` · vence em ${formatInstant(item.nextDueAt, 'date')}`
                        : ''}
                    </span>
                    {item.riskJustification ? (
                      <span className="text-muted-foreground text-xs">
                        {item.riskJustification}
                      </span>
                    ) : null}
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setRemoving(item)}
                    aria-label={`Remover ${item.scopePart} do plano`}
                  >
                    <HugeiconsIcon icon={Delete02Icon} />
                  </Button>
                </li>
              )
            })}
          </ul>
        </>
      )}

      <AddPlanItemDialog open={addOpen} onOpenChange={setAddOpen} />

      <ConfirmActionDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) {
            setRemoving(null)
            removeMutation.reset()
          }
        }}
        error={removeMutation.error?.message}
        title={`Remover “${removing?.scopePart ?? ''}” do plano?`}
        description="O item é excluído do plano de vez, com a frequência, a justificativa de risco e a data da última participação satisfatória. Não fica registro no histórico e não pode ser desfeito. Os ensaios já registrados para esse escopo não são afetados."
        confirmLabel="Remover do plano"
        destructive
        pending={removeMutation.isPending}
        // The row (and its remove button) is gone once the item is removed.
        finalFocus={() => pageHeaderFocusTarget()}
        onConfirm={handleRemove}
      />
    </PageContainer>
  )
}

function AddPlanItemDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const [lastSatisfactoryAt, setLastSatisfactoryAt] = useState<
    Date | undefined
  >(undefined)
  const createMutation = useCreatePtPlanItem()

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<PtPlanItemFormData>({
    defaultValues: {
      scopePart: '',
      riskJustification: '',
      frequencyMonths: '48',
    },
  })

  useResetWhenClosed(open, () => {
    reset()
    setLastSatisfactoryAt(undefined)
  })

  const onSubmit = (formData: PtPlanItemFormData) => {
    const parsed = parsePtPlanItemForm(formData, lastSatisfactoryAt)
    if (!parsed.success) {
      for (const issue of parsed.fieldErrors) {
        setError(issue.field, { type: 'validate', message: issue.message })
      }
      return
    }

    createMutation.mutate(parsed.data, {
      onSuccess: () => {
        void queryClient.invalidateQueries({ queryKey: dashboardKeys.all })
        toast.success('Item adicionado ao plano de participação')
        onOpenChange(false)
      },
      // A failure shows inside the dialog (`error`), not as a second toast.
    })
  }

  return (
    <RecordActionDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) createMutation.reset()
        onOpenChange(next)
      }}
      title="Adicionar parte do escopo"
      description="Defina a frequência de participação com base no risco da atividade. Sem uma participação satisfatória informada, o item já nasce vencido (o próximo vencimento é hoje) e só passa a contar a frequência depois do primeiro ensaio satisfatório."
      submitLabel="Adicionar ao plano"
      pending={createMutation.isPending}
      error={createMutation.error?.message}
      onSubmit={() => void handleSubmit(onSubmit)()}
    >
      <Field label="Parte do escopo" error={errors.scopePart?.message}>
        <Input
          {...register('scopePart', {
            required: 'Parte do escopo é obrigatória',
            minLength: {
              value: 2,
              message: 'Escopo deve ter pelo menos 2 caracteres',
            },
          })}
          placeholder="Ex.: Massa, pesos classe M1"
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Frequência (meses)"
          error={errors.frequencyMonths?.message}
        >
          <Input
            {...register('frequencyMonths')}
            inputMode="numeric"
            className="tabular-nums"
            placeholder="48"
          />
        </Field>
        <Field label="Última participação satisfatória (opcional)">
          <DatePicker
            value={lastSatisfactoryAt}
            onChange={setLastSatisfactoryAt}
            placeholder="Selecione a data"
          />
        </Field>
      </div>
      <Field label="Justificativa de risco (opcional)">
        <Textarea
          {...register('riskJustification')}
          placeholder="Por que esta frequência? Considere o risco, o volume e a criticidade da atividade."
          rows={3}
        />
      </Field>
    </RecordActionDialog>
  )
}

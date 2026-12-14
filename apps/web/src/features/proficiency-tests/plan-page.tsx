import { labDaysUntil } from '@calibra-facil/shared/calendar-date'
import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, plural, t } from '@lingui/core/macro'
import { useForm } from 'react-hook-form'
import { NotebookIcon, Trash2Icon } from 'lucide-react'

import { formatCalendarDate } from '@calibra-facil/shared/format'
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
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@calibra-facil/ui/table'
import { TableFrame } from '@calibra-facil/ui/table-frame'
import { EmptyValue, TwoLineCell } from '@calibra-facil/ui/table-cells'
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

const DUE_PRESENTATION: Record<
  DueState,
  { label: MessageDescriptor; tone: SignalTone }
> = {
  overdue: { label: msg`Vencido`, tone: 'critical' },
  due_soon: { label: msg`Vence em breve`, tone: 'warning' },
  ok: { label: msg`Em dia`, tone: 'ok' },
  unscheduled: { label: msg`Sem histórico`, tone: 'neutral' },
}

function dueState(item: PtPlanItem, now = new Date()): DueState {
  if (!item.nextDueAt) return 'unscheduled'
  // A calendar day: overdue once the laboratory's day is past it.
  const due = new Date(item.nextDueAt)
  if (Number.isNaN(due.getTime())) return 'unscheduled'
  const days = labDaysUntil(due, now)
  if (days < 0) return 'overdue'
  if (days <= DUE_SOON_WINDOW_DAYS) return 'due_soon'
  return 'ok'
}

function DueBadge({ state }: { state: DueState }) {
  const { label, tone } = DUE_PRESENTATION[state]
  return <StatusBadge tone={tone}>{i18n._(label)}</StatusBadge>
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
        const scopePart = item.scopePart
        toast.success(t`“${scopePart}” removido do plano`)
        setRemoving(null)
      },
      // A failure shows inside the dialog (`error`), not as a toast.
    })
  }

  if (cloudOnlyUnavailable) {
    return (
      <CloudOnlyOfflineState
        title={t`Plano de participação indisponível offline`}
      />
    )
  }

  const items = data?.data ?? []
  const now = new Date()
  const states = new Map(items.map((item) => [item.id, dueState(item, now)]))
  const overdue = items.filter((item) => states.get(item.id) === 'overdue')
  const dueSoon = items.filter((item) => states.get(item.id) === 'due_soon')
  const windowDays = DUE_SOON_WINDOW_DAYS
  const overdueCount = overdue.length
  const dueSoonCount = dueSoon.length
  const itemCount = items.length

  const meta: PageMetaItem[] | undefined = data
    ? [
        overdue.length > 0
          ? {
              label: plural(overdueCount, {
                0: '0 itens vencidos',
                one: '# item vencido',
                other: '# itens vencidos',
              }),
              tone: 'critical',
            }
          : { label: t`Nenhum item vencido` },
        ...(dueSoon.length > 0
          ? [
              {
                label: plural(dueSoonCount, {
                  0: `0 vencem em ${windowDays} dias`,
                  one: `# vence em ${windowDays} dias`,
                  other: `# vencem em ${windowDays} dias`,
                }),
                tone: 'warning' as const,
              },
            ]
          : []),
        {
          label: plural(itemCount, {
            0: '0 partes do escopo',
            one: '# parte do escopo',
            other: '# partes do escopo',
          }),
        },
      ]
    : undefined

  const removingScope = removing?.scopePart ?? ''

  const header = (
    <PageHeader
      back={{
        label: t`Ensaios de proficiência`,
        render: <Link to="/dashboard/proficiency-tests" />,
      }}
      media={<IconTile icon={ProficiencyTestIcon} />}
      title={t`Plano de participação`}
      description={
        meta
          ? undefined
          : t`Cada parte do escopo deve ter participação satisfatória dentro da frequência planejada (padrão: ciclo de 4 anos).`
      }
      meta={meta}
      primaryAction={
        <Button onClick={() => setAddOpen(true)}>
          {t`Adicionar ao plano`}
        </Button>
      }
    />
  )

  if (error) {
    return (
      <PageContainer>
        {header}
        <Alert variant="error">
          <AlertTitle>{t`Não foi possível carregar o plano`}</AlertTitle>
          <AlertDescription>{error.message}</AlertDescription>
          <div className="mt-2">
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              {t`Tentar novamente`}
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
          aria-label={t`Carregando o plano`}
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
            icon={NotebookIcon}
            title={t`Nenhuma parte do escopo planejada`}
            description={t`Liste as partes do escopo e a frequência de participação: os vencimentos são calculados a partir da última participação satisfatória.`}
            actions={
              <Button variant="outline" onClick={() => setAddOpen(true)}>
                {t`Adicionar ao plano`}
              </Button>
            }
          />
        </div>
      ) : (
        <>
          <div className="hidden md:block">
            <TableFrame label={t`Itens do plano`} density="rich">
              <TableHeader>
                <TableRow>
                  <TableHead>{t`Parte do escopo`}</TableHead>
                  <TableHead numeric>{t`Frequência (meses)`}</TableHead>
                  <TableHead>{t`Última satisfatória`}</TableHead>
                  <TableHead>{t`Próximo vencimento`}</TableHead>
                  <TableHead>{t`Situação`}</TableHead>
                  <TableHead>
                    <span className="sr-only">{t`Ações`}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => {
                  const state = states.get(item.id) ?? 'unscheduled'
                  const scopePart = item.scopePart
                  return (
                    <TableRow key={item.id}>
                      <TableCell>
                        <TwoLineCell
                          truncate="lg"
                          primary={
                            <span className="font-medium">
                              {item.scopePart}
                            </span>
                          }
                          secondary={item.riskJustification || null}
                        />
                      </TableCell>
                      <TableCell numeric>{item.frequencyMonths}</TableCell>
                      <TableCell>
                        {item.lastSatisfactoryAt ? (
                          formatCalendarDate(item.lastSatisfactoryAt, 'date')
                        ) : (
                          <EmptyValue />
                        )}
                      </TableCell>
                      <TableCell
                        className={
                          state === 'overdue'
                            ? 'font-medium text-destructive-foreground'
                            : state === 'due_soon'
                              ? 'font-medium text-warning-foreground'
                              : undefined
                        }
                      >
                        {item.nextDueAt ? (
                          formatCalendarDate(item.nextDueAt, 'date')
                        ) : (
                          <EmptyValue />
                        )}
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
                          aria-label={t`Remover ${scopePart} do plano`}
                        >
                          <Trash2Icon />
                        </Button>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </TableFrame>
          </div>

          <ul
            aria-label={t`Itens do plano`}
            className="divide-y overflow-hidden rounded-xl border bg-card shadow-xs/5 md:hidden"
          >
            {items.map((item) => {
              const state = states.get(item.id) ?? 'unscheduled'
              const scopePart = item.scopePart
              const frequencyMonths = item.frequencyMonths
              const every = plural(frequencyMonths, {
                0: 'A cada 0 meses',
                one: 'A cada # mês',
                other: 'A cada # meses',
              })
              const dueOn = item.nextDueAt
                ? formatCalendarDate(item.nextDueAt, 'date')
                : null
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
                      {dueOn ? t`${every} · vence em ${dueOn}` : every}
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
                    aria-label={t`Remover ${scopePart} do plano`}
                  >
                    <Trash2Icon />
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
        title={t`Remover “${removingScope}” do plano?`}
        description={t`O item é excluído do plano de vez, com a frequência, a justificativa de risco e a data da última participação satisfatória. Não fica registro no histórico e não pode ser desfeito. Os ensaios já registrados para esse escopo não são afetados.`}
        confirmLabel={t`Remover do plano`}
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
        toast.success(t`Item adicionado ao plano de participação`)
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
      title={t`Adicionar parte do escopo`}
      description={t`Defina a frequência de participação com base no risco da atividade. Sem uma participação satisfatória informada, o item já nasce vencido (o próximo vencimento é hoje) e só passa a contar a frequência depois do primeiro ensaio satisfatório.`}
      submitLabel={t`Adicionar ao plano`}
      pending={createMutation.isPending}
      error={createMutation.error?.message}
      onSubmit={() => void handleSubmit(onSubmit)()}
    >
      <Field label={t`Parte do escopo`} error={errors.scopePart?.message}>
        <Input
          {...register('scopePart', {
            required: t`Parte do escopo é obrigatória`,
            minLength: {
              value: 2,
              message: t`Escopo deve ter pelo menos 2 caracteres`,
            },
          })}
          placeholder={t`Ex.: Massa, pesos classe M1`}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={t`Frequência (meses)`}
          error={errors.frequencyMonths?.message}
        >
          <Input
            {...register('frequencyMonths')}
            inputMode="numeric"
            className="tabular-nums"
            placeholder="48"
          />
        </Field>
        <Field label={t`Última participação satisfatória (opcional)`}>
          <DatePicker
            value={lastSatisfactoryAt}
            onChange={setLastSatisfactoryAt}
            placeholder={t`Selecione a data`}
          />
        </Field>
      </div>
      <Field label={t`Justificativa de risco (opcional)`}>
        <Textarea
          {...register('riskJustification')}
          placeholder={t`Por que esta frequência? Considere o risco, o volume e a criticidade da atividade.`}
          rows={3}
        />
      </Field>
    </RecordActionDialog>
  )
}

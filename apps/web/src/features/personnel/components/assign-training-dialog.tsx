import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { t } from '@lingui/core/macro'

import { Alert, AlertDescription } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { Checkbox } from '@calibra-facil/ui/checkbox'
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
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
import { Textarea } from '@calibra-facil/ui/textarea'
import { toast } from '@calibra-facil/ui/toast-facade'
import { calibraApi } from '@/utils/api'
import { TrainingStatusBadge } from '@/features/personnel/components/status-badges'
import {
  createTrainingRecordPayload,
  filterAssignableTrainingRecords,
  formatCompetenceDate,
  getTodayDateInputValue,
  isTrainingType,
  toggleTrainingSelection,
  TRAINING_TYPE_LABELS,
} from '@/features/personnel/detail-model'
import { trainingRecordKeys } from '@/features/personnel/keys'
import { useAssignableTrainingRecordsData } from '@/features/personnel/queries'
import type { TrainingType } from '@/features/personnel/types'
import { useResetWhenClosed } from '@/shared/record-action-dialog'

/**
 * Attaches training to a requested competence: pick existing records of the
 * technician, or write a new one in place. Either way the competence moves to
 * "Treinamento atribuído". Controlled by the page that owns the commands.
 */
export function AssignTrainingDialog({
  open,
  onOpenChange,
  competenceId,
  userId,
  userName,
  onAssigned,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  competenceId: string
  userId: string
  userName: string
  onAssigned: () => void
}) {
  const queryClient = useQueryClient()
  const [createMode, setCreateMode] = useState(false)
  const [selectedTrainingIds, setSelectedTrainingIds] = useState<number[]>([])
  const [title, setTitle] = useState('')
  const [type, setType] = useState<TrainingType>('internal')
  const [provider, setProvider] = useState('')
  const [description, setDescription] = useState('')
  const [startDate, setStartDate] = useState(getTodayDateInputValue())
  const [endDate, setEndDate] = useState('')

  useResetWhenClosed(open, () => {
    setCreateMode(false)
    setSelectedTrainingIds([])
    setTitle('')
    setType('internal')
    setProvider('')
    setDescription('')
    setStartDate(getTodayDateInputValue())
    setEndDate('')
  })

  const { data, isLoading, error } = useAssignableTrainingRecordsData({
    userId,
    enabled: open,
  })
  const availableTrainingRecords = filterAssignableTrainingRecords(
    data?.data ?? [],
    competenceId,
  )

  const done = () => {
    void queryClient.invalidateQueries({ queryKey: trainingRecordKeys.all })
    onAssigned()
    toast.success(t`Treinamento atribuído`)
    onOpenChange(false)
  }

  const assignTrainingMutation = useMutation({
    mutationFn: (trainingRecordIds: number[]) =>
      calibraApi.competences.assignTraining({
        params: { id: competenceId },
        body: { trainingRecordIds },
      }),
    onSuccess: done,
    onError: (err) => toast.error(err.message),
  })

  const createTrainingMutation = useMutation({
    mutationFn: async () => {
      const created = await calibraApi.trainingRecords.create({
        body: createTrainingRecordPayload({
          userId,
          title,
          type,
          provider,
          description,
          startDate,
          endDate,
        }),
      })
      return calibraApi.competences.assignTraining({
        params: { id: competenceId },
        body: { trainingRecordIds: [created.id] },
      })
    },
    onSuccess: done,
    onError: (err) => toast.error(err.message),
  })

  const isSubmitting =
    assignTrainingMutation.isPending || createTrainingMutation.isPending
  const showCreateForm =
    createMode ||
    (!isLoading && !error && availableTrainingRecords.length === 0)

  const submitCreate = (event: FormEvent) => {
    event.preventDefault()
    if (!isSubmitting) createTrainingMutation.mutate()
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && isSubmitting) return
        onOpenChange(next)
      }}
    >
      <DialogPopup showCloseButton={!isSubmitting} className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t`Atribuir treinamento`}</DialogTitle>
          <DialogDescription>
            {t`Vincule um treinamento existente ou crie um novo registro. A competência de ${userName} passa para “Treinamento atribuído”.`}
          </DialogDescription>
        </DialogHeader>

        {!createMode && isLoading ? (
          <DialogPanel>
            <div
              role="status"
              aria-busy="true"
              aria-label={t`Carregando treinamentos`}
              className="flex flex-col gap-2"
            >
              <Skeleton className="h-16 w-full rounded-lg" />
              <Skeleton className="h-16 w-full rounded-lg" />
            </div>
          </DialogPanel>
        ) : !createMode && error ? (
          <>
            <DialogPanel>
              <Alert variant="error">
                <AlertDescription>{error.message}</AlertDescription>
              </Alert>
            </DialogPanel>
            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                {t`Cancelar`}
              </Button>
              <Button onClick={() => setCreateMode(true)}>
                {t`Criar novo treinamento`}
              </Button>
            </DialogFooter>
          </>
        ) : showCreateForm ? (
          <form
            onSubmit={submitCreate}
            className="flex min-h-0 flex-1 flex-col"
          >
            <DialogPanel>
              <div className="flex flex-col gap-4">
                {availableTrainingRecords.length > 0 ? (
                  <Button
                    type="button"
                    variant="link"
                    className="h-auto w-fit p-0"
                    onClick={() => setCreateMode(false)}
                    disabled={isSubmitting}
                  >
                    {t`Selecionar treinamento existente`}
                  </Button>
                ) : null}
                <Field label={t`Título do treinamento`}>
                  <Input
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    placeholder={t`Ex.: Treinamento interno de calibração`}
                    disabled={isSubmitting}
                    required
                  />
                </Field>
                <Field label={t`Tipo`}>
                  <Select
                    value={type}
                    onValueChange={(value) => {
                      if (typeof value === 'string' && isTrainingType(value)) {
                        setType(value)
                      }
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue>{TRAINING_TYPE_LABELS[type]}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {Object.keys(TRAINING_TYPE_LABELS)
                        .filter(isTrainingType)
                        .map((value) => (
                          <SelectItem key={value} value={value}>
                            {TRAINING_TYPE_LABELS[value]}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={t`Data de início`}>
                    <Input
                      type="date"
                      value={startDate}
                      onChange={(event) => setStartDate(event.target.value)}
                      disabled={isSubmitting}
                      required
                    />
                  </Field>
                  <Field label={t`Data de término (opcional)`}>
                    <Input
                      type="date"
                      value={endDate}
                      onChange={(event) => setEndDate(event.target.value)}
                      disabled={isSubmitting}
                    />
                  </Field>
                </div>
                <Field label={t`Provedor (opcional)`}>
                  <Input
                    value={provider}
                    onChange={(event) => setProvider(event.target.value)}
                    placeholder={t`Ex.: SENAI, fabricante, treinamento interno`}
                    disabled={isSubmitting}
                  />
                </Field>
                <Field label={t`Descrição (opcional)`}>
                  <Textarea
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    placeholder={t`Conteúdo ou evidência do treinamento`}
                    rows={3}
                    disabled={isSubmitting}
                  />
                </Field>
              </div>
            </DialogPanel>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={isSubmitting}
                onClick={() => onOpenChange(false)}
              >
                {t`Cancelar`}
              </Button>
              <Button
                type="submit"
                loading={isSubmitting}
                disabled={!title.trim() || !startDate}
              >
                {t`Criar e atribuir`}
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <>
            <DialogPanel>
              <fieldset className="flex flex-col gap-2">
                <legend className="sr-only">{t`Treinamentos do técnico`}</legend>
                {availableTrainingRecords.map((record) => {
                  const checked = selectedTrainingIds.includes(record.id)
                  const typeLabel = TRAINING_TYPE_LABELS[record.type]
                  const startedOn = formatCompetenceDate(record.startDate)
                  const endedOn = record.endDate
                    ? formatCompetenceDate(record.endDate)
                    : null
                  return (
                    <label
                      key={record.id}
                      className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 has-data-checked:bg-accent/48"
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={(next) =>
                          setSelectedTrainingIds((current) =>
                            toggleTrainingSelection(
                              current,
                              record.id,
                              next === true,
                            ),
                          )
                        }
                        disabled={isSubmitting}
                        className="mt-0.5"
                      />
                      <span className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-medium text-sm">
                            {record.title}
                          </span>
                          <TrainingStatusBadge status={record.status} />
                        </span>
                        <span className="text-muted-foreground text-xs tabular-nums">
                          {endedOn
                            ? t`${typeLabel} · início ${startedOn} · término ${endedOn}`
                            : t`${typeLabel} · início ${startedOn}`}
                        </span>
                        {record.provider ? (
                          <span className="text-muted-foreground text-xs">
                            {record.provider}
                          </span>
                        ) : null}
                      </span>
                    </label>
                  )
                })}
              </fieldset>
            </DialogPanel>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={isSubmitting}
                onClick={() => onOpenChange(false)}
              >
                {t`Cancelar`}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateMode(true)}
                disabled={isSubmitting}
              >
                {t`Novo treinamento`}
              </Button>
              <Button
                type="button"
                loading={isSubmitting}
                disabled={selectedTrainingIds.length === 0}
                onClick={() =>
                  assignTrainingMutation.mutate(selectedTrainingIds)
                }
              >
                {t`Atribuir selecionados`}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogPopup>
    </Dialog>
  )
}

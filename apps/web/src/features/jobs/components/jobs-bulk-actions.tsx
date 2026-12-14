import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { plural, t } from '@lingui/core/macro'
import { CopyIcon, UserRoundCheckIcon } from 'lucide-react'

import { canTransition } from '@calibra-facil/schemas/job-transitions'
import { Button } from '@calibra-facil/ui/button'
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from '@calibra-facil/ui/dialog'
import { Field, FieldLabel } from '@calibra-facil/ui/field'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'
import { toast } from '@calibra-facil/ui/toast-facade'

import { useHasPermission } from '@/components/permission-gate'
import { runBulk, toastBulkOutcome } from '@/features/finance/bulk-outcome'
import { jobKeys } from '@/features/jobs/keys'
import { useJobTechniciansData } from '@/features/jobs/queries'
import type { Job } from '@/features/jobs/types'
import { recordRouteId } from '@/lib/route-identifiers'
import { calibraApi } from '@/utils/api'

export function assignableJobs(jobs: ReadonlyArray<Job>): Job[] {
  return jobs.filter((job) => canTransition(job.status, 'assign'))
}

export function JobsBulkActions({
  selected,
  onKeepOnly,
}: {
  selected: ReadonlyArray<Job>
  onKeepOnly: (ids: ReadonlyArray<string>) => void
}) {
  const canAssign = useHasPermission({ calibration: ['assign_technician'] })
  const eligible = assignableJobs(selected)
  const [open, setOpen] = useState(false)
  const [technicianId, setTechnicianId] = useState('')
  const technicians = useJobTechniciansData({ enabled: open })
  const queryClient = useQueryClient()

  const assign = useMutation({
    mutationFn: () =>
      runBulk(
        eligible.map((job) => recordRouteId(job)),
        (id) =>
          calibraApi.jobs.assign({
            params: { id },
            body: { technicianId },
          }),
      ),
    onSuccess: async (outcome) => {
      toastBulkOutcome(outcome, {
        done: (count) =>
          plural(count, {
            0: 'Nenhuma calibração atribuída',
            one: '# calibração atribuída',
            other: '# calibrações atribuídas',
          }),
        failure: (count) =>
          plural(count, {
            0: 'Nenhuma calibração ficou sem atribuição.',
            one: 'Não foi possível atribuir # calibração.',
            other: 'Não foi possível atribuir # calibrações.',
          }),
      })
      onKeepOnly(outcome.failedIds)
      setOpen(false)
      await queryClient.invalidateQueries({ queryKey: jobKeys.all })
    },
  })

  const copyNumbers = async () => {
    const text = selected.map((job) => job.jobId).join('\n')
    try {
      await navigator.clipboard.writeText(text)
      toast.success(
        plural(selected.length, {
          0: 'Nenhum número copiado',
          one: '# número copiado',
          other: '# números copiados',
        }),
      )
    } catch {
      toast.error(t`Não foi possível copiar os números`)
    }
  }

  const technicianName = technicians.data?.data.find(
    (candidate) => candidate.id === technicianId,
  )?.name
  const eligibleCount = eligible.length
  const selectedCount = selected.length

  return (
    <>
      {canAssign ? (
        <Button
          variant="ghost"
          size="sm"
          disabled={eligibleCount === 0}
          onClick={() => setOpen(true)}
          title={
            eligibleCount === 0
              ? t`Nenhuma das selecionadas aceita atribuição: aprovadas, canceladas e em emissão ficam como estão.`
              : undefined
          }
        >
          <UserRoundCheckIcon aria-hidden />
          {eligibleCount === selectedCount
            ? t`Atribuir técnico`
            : t`Atribuir técnico (${eligibleCount} de ${selectedCount})`}
        </Button>
      ) : null}
      <Button variant="ghost" size="sm" onClick={() => void copyNumbers()}>
        <CopyIcon aria-hidden />
        {t`Copiar números`}
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next && assign.isPending) return
          setOpen(next)
        }}
      >
        <DialogPopup closeProps={{ disabled: assign.isPending }}>
          <DialogHeader>
            <DialogTitle>
              {plural(eligibleCount, {
                0: 'Atribuir técnico a 0 calibrações',
                one: 'Atribuir técnico a # calibração',
                other: 'Atribuir técnico a # calibrações',
              })}
            </DialogTitle>
            <DialogDescription>
              {eligibleCount === selectedCount
                ? t`Cada troca fica registrada no histórico da calibração.`
                : t`Só as que ainda estão em aberto recebem o técnico; as demais ficam como estão. Cada troca fica registrada no histórico.`}
            </DialogDescription>
          </DialogHeader>
          <DialogPanel>
            <Field>
              <FieldLabel>{t`Técnico`}</FieldLabel>
              <Select
                value={technicianId}
                onValueChange={(value) => setTechnicianId(value ?? '')}
              >
                <SelectTrigger>
                  <span>{technicianName ?? t`Selecione um técnico…`}</span>
                </SelectTrigger>
                <SelectContent>
                  {technicians.data?.data.map((technician) => (
                    <SelectItem key={technician.id} value={technician.id}>
                      {technician.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </DialogPanel>
          <DialogFooter>
            <DialogClose
              disabled={assign.isPending}
              render={<Button variant="ghost" />}
            >
              {t`Cancelar`}
            </DialogClose>
            <Button
              loading={assign.isPending}
              disabled={!technicianId}
              onClick={() => assign.mutate()}
            >
              {t`Atribuir`}
            </Button>
          </DialogFooter>
        </DialogPopup>
      </Dialog>
    </>
  )
}

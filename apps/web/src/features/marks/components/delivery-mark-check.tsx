import { useState } from 'react'
import { t } from '@lingui/core/macro'
import type { MarkDeliveryWarning } from '@calibra-facil/shared/marks'
import { Button } from '@calibra-facil/ui/button'
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from '@calibra-facil/ui/dialog'

import { calibraApi } from '@/utils/api'

import { deliveryWarningLabel, formatDay } from '../display'

type Pending = { warnings: MarkDeliveryWarning[]; dueOn: string | null } | null

export function useDeliveryMarkCheck(input: {
  serviceOrderId: number
  enabled: boolean
  deliver: () => void
}) {
  const [pending, setPending] = useState<Pending>(null)
  const [checking, setChecking] = useState(false)
  async function requestDelivery() {
    if (!input.enabled) {
      input.deliver()
      return
    }
    setChecking(true)
    try {
      const response = await calibraApi.marks.getDeliveryWarnings({
        query: { serviceOrderId: input.serviceOrderId },
      })
      if (response.data.warnings.length === 0) input.deliver()
      else setPending(response.data)
    } catch {
      input.deliver()
    } finally {
      setChecking(false)
    }
  }
  const dialog = (
    <DeliveryMarkWarningDialog
      pending={pending}
      onCancel={() => setPending(null)}
      onConfirm={() => {
        setPending(null)
        input.deliver()
      }}
    />
  )
  return { requestDelivery, checking, dialog }
}

function DeliveryMarkWarningDialog({
  pending,
  onCancel,
  onConfirm,
}: {
  pending: Pending
  onCancel: () => void
  onConfirm: () => void
}) {
  if (!pending) return null
  const due = pending.dueOn ? formatDay(pending.dueOn) : null
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onCancel())}>
      <DialogPopup>
        <DialogHeader>
          <DialogTitle>{t`Entregar mesmo assim?`}</DialogTitle>
          <DialogDescription>{t`Esta ordem de serviço ainda não tem:`}</DialogDescription>
        </DialogHeader>
        <DialogPanel className="flex flex-col gap-3">
          <ul className="list-disc pl-5 text-sm">
            {pending.warnings.map((warning) => (
              <li key={warning}>{deliveryWarningLabel(warning)}</li>
            ))}
          </ul>
          <p className="text-muted-foreground text-sm">
            {due
              ? t`Você pode entregar agora e completar depois. A prestação de contas vence em ${due}.`
              : t`Você pode entregar agora e completar depois.`}
          </p>
        </DialogPanel>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            {t`Voltar e registrar`}
          </Button>
          <Button onClick={onConfirm}>{t`Entregar mesmo assim`}</Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  )
}

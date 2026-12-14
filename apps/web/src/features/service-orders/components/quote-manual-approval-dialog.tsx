import { i18n } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
import { useState } from 'react'
import {
  approvedQuoteCents,
  SERVICE_ORDER_MANUAL_APPROVAL_EVIDENCE_TYPES,
  type ServiceOrderManualApprovalEvidenceType,
} from '@calibra-facil/shared'

import { Button } from '@calibra-facil/ui/button'
import { Checkbox } from '@calibra-facil/ui/checkbox'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@calibra-facil/ui/dialog'
import { Field, FieldGroup, FieldLabel } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import {
  NativeSelect,
  NativeSelectOption,
} from '@calibra-facil/ui/native-select'
import { Textarea } from '@calibra-facil/ui/textarea'

import { money } from '@/features/service-orders/detail-model'
import type { ServiceOrderQuote } from '@/features/service-orders/types'
import {
  approvalQuestion,
  approvedTotalLabel,
} from '@/features/service-orders/components/quote-optionals-text'

const EVIDENCE_LABELS = {
  phone: msg`Telefone`,
  whatsapp: msg`WhatsApp`,
  email: msg`E-mail`,
  in_person: msg`Pessoalmente`,
  other: msg`Outro`,
} as const

function toEvidenceType(value: string): ServiceOrderManualApprovalEvidenceType {
  return (
    SERVICE_ORDER_MANUAL_APPROVAL_EVIDENCE_TYPES.find(
      (type) => type === value,
    ) ?? 'other'
  )
}

export type QuoteManualApprovalValues = {
  approvedByName: string
  manualApprovalEvidenceType: ServiceOrderManualApprovalEvidenceType
  manualApprovalEvidenceText: string
  optionalItemIds: number[]
}

export function QuoteManualApprovalDialog({
  open,
  onOpenChange,
  quote,
  currency,
  pending,
  onConfirm,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  quote: ServiceOrderQuote
  currency?: string
  pending?: boolean
  onConfirm: (values: QuoteManualApprovalValues) => void
}) {
  const [approvedByName, setApprovedByName] = useState('')
  const [evidenceType, setEvidenceType] =
    useState<ServiceOrderManualApprovalEvidenceType>('phone')
  const [evidenceText, setEvidenceText] = useState('')
  const [chosen, setChosen] = useState<number[]>([])

  const optionals = quote.items.filter((item) => item.optional === true)
  const chosenItems = optionals.filter((item) => chosen.includes(item.id))
  const total = money(approvedQuoteCents(quote, quote.items, chosen), currency)
  const ready =
    approvedByName.trim().length > 0 && evidenceText.trim().length >= 3

  function handleOpenChange(next: boolean) {
    if (!next) {
      setApprovedByName('')
      setEvidenceType('phone')
      setEvidenceText('')
      setChosen([])
    }
    onOpenChange(next)
  }

  function toggle(id: number, checked: boolean) {
    setChosen((current) =>
      checked
        ? [...current.filter((value) => value !== id), id]
        : current.filter((value) => value !== id),
    )
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t`Registrar aprovação do cliente`}</DialogTitle>
          <DialogDescription>
            {t`Use quando o cliente aprovou fora do portal. A aprovação e a evidência ficam no histórico da OS.`}
          </DialogDescription>
        </DialogHeader>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="quote-approval-name">
              {t`Quem aprovou`}
            </FieldLabel>
            <Input
              id="quote-approval-name"
              value={approvedByName}
              onChange={(event) => setApprovedByName(event.target.value)}
              placeholder={t`Nome de quem aprovou pelo cliente`}
              disabled={pending}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="quote-approval-evidence-type">
              {t`Como aprovou`}
            </FieldLabel>
            <NativeSelect
              id="quote-approval-evidence-type"
              className="w-full"
              value={evidenceType}
              onChange={(event) =>
                setEvidenceType(toEvidenceType(event.target.value))
              }
              disabled={pending}
            >
              {SERVICE_ORDER_MANUAL_APPROVAL_EVIDENCE_TYPES.map((type) => (
                <NativeSelectOption key={type} value={type}>
                  {i18n._(EVIDENCE_LABELS[type])}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <Field>
            <FieldLabel htmlFor="quote-approval-evidence">
              {t`Evidência`}
            </FieldLabel>
            <Textarea
              id="quote-approval-evidence"
              className="min-h-20 resize-y"
              value={evidenceText}
              onChange={(event) => setEvidenceText(event.target.value)}
              placeholder={t`Ex.: aprovado por telefone às 14h, falando com o comprador.`}
              disabled={pending}
            />
          </Field>
          {optionals.length > 0 ? (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 font-medium text-sm">
                {t`Opcionais que o cliente aceitou`}
              </legend>
              {optionals.map((item) => (
                <label
                  key={item.id}
                  className="flex min-h-10 items-center justify-between gap-3 text-sm"
                >
                  <span className="flex items-center gap-3">
                    <Checkbox
                      checked={chosen.includes(item.id)}
                      onCheckedChange={(checked) =>
                        toggle(item.id, Boolean(checked))
                      }
                      disabled={pending}
                    />
                    <span className="text-pretty">{item.description}</span>
                  </span>
                  <span className="shrink-0 text-muted-foreground tabular-nums">
                    {money(item.totalPriceCents, currency)}
                  </span>
                </label>
              ))}
              <p
                role="status"
                className="border-t pt-2 font-medium text-sm tabular-nums"
              >
                {approvedTotalLabel(total, chosenItems.length)}
              </p>
            </fieldset>
          ) : null}
          <p className="text-pretty text-muted-foreground text-sm">
            {approvalQuestion(total, chosenItems)}
          </p>
        </FieldGroup>
        <DialogFooter>
          <DialogClose
            render={
              <Button variant="outline" disabled={pending}>
                {t`Cancelar`}
              </Button>
            }
          />
          <Button
            className="transition-transform active:scale-[0.96]"
            onClick={() =>
              onConfirm({
                approvedByName: approvedByName.trim(),
                manualApprovalEvidenceType: evidenceType,
                manualApprovalEvidenceText: evidenceText.trim(),
                optionalItemIds: [...chosen].sort((a, b) => a - b),
              })
            }
            loading={pending}
            disabled={pending || !ready}
          >
            {t`Registrar aprovação`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

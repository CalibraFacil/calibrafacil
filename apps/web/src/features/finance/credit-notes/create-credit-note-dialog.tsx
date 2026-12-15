import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { InfoIcon } from 'lucide-react'
import type { DocumentCreditDto } from '@calibra-facil/contracts'
import { isCreditNoteReasonCode } from '@calibra-facil/shared'
import { formatNumber } from '@calibra-facil/shared/format'

import { Alert, AlertDescription } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@calibra-facil/ui/dialog'
import { Field } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import { SegmentedControl } from '@calibra-facil/ui/segmented-control'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@calibra-facil/ui/table'
import { Textarea } from '@calibra-facil/ui/textarea'
import { toast } from '@calibra-facil/ui/toast-facade'

import { CurrencyInput } from '@/components/ui/currency-input'
import { formatFinanceMoney } from '@/lib/finance-formatters'
import { ValueTable } from '@/shared/value-table'

import {
  creditFormErrorText,
  creditNoteReasonLabel,
  creditNoteReasonOptions,
  creditStatementText,
} from './credit-note-display'
import {
  estimatedLineCredit,
  estimatedNetCredit,
  initialCreditNoteForm,
  parseCreditNoteForm,
  type CreditNoteFormError,
  type CreditNoteFormState,
  type CreditNoteMethod,
  type CreditNoteScopeChoice,
} from './forms'
import { useCreateCreditNoteMutation } from './mutations'

export function CreateCreditNoteDialog({
  credit,
  documentTitle,
  onClose,
}: {
  credit: DocumentCreditDto
  documentTitle: string
  onClose: () => void
}) {
  const navigate = useNavigate()
  const createMutation = useCreateCreditNoteMutation()
  const [form, setForm] = useState<CreditNoteFormState>(() =>
    initialCreditNoteForm(credit),
  )
  const [errors, setErrors] = useState<CreditNoteFormError[]>([])
  const currency = credit.currency
  const statement = credit.rule.allowed
    ? credit.rule.instrument === 'credit_statement'
    : false
  const estimate = formatFinanceMoney(
    estimatedNetCredit(credit, form),
    currency,
  )
  const remaining = formatFinanceMoney(credit.remainingTotalCents, currency)

  function patch(next: Partial<CreditNoteFormState>) {
    setForm((current) => ({ ...current, ...next }))
    setErrors([])
  }

  function submit() {
    const parsed = parseCreditNoteForm(credit, form)
    if (!parsed.ok) {
      setErrors(parsed.errors)
      return
    }
    createMutation.mutate(
      { documentId: credit.documentId, body: parsed.value },
      {
        onSuccess: (result) => {
          toast.success(t`Rascunho da nota de crédito criado`)
          onClose()
          void navigate({
            to: '/dashboard/finance/credit-notes/$id',
            params: { id: result.data.publicId },
          })
        },
      },
    )
  }

  const scopeOptions: { value: CreditNoteScopeChoice; label: string }[] =
    credit.fullAvailable
      ? [
          { value: 'full', label: t`Crédito total` },
          { value: 'partial', label: t`Crédito parcial` },
        ]
      : [{ value: 'partial', label: t`Crédito parcial` }]
  const methodOptions: { value: CreditNoteMethod; label: string }[] = [
    { value: 'lines', label: t`Por quantidade` },
    { value: 'amount', label: t`Por valor` },
  ]

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {statement
              ? t`Emitir documento de crédito`
              : t`Emitir nota de crédito`}
          </DialogTitle>
          <DialogDescription>
            {t`Credita ${documentTitle} ao cliente. As linhas levam os mesmos impostos da fatura de origem, inclusive a autoliquidação. Resta creditar ${remaining}.`}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-5">
          {statement ? (
            <Alert variant="info">
              <InfoIcon />
              <AlertDescription>{creditStatementText()}</AlertDescription>
            </Alert>
          ) : null}

          <div className="flex flex-col gap-2">
            <span id="credit-scope-label" className="font-medium text-sm">
              {t`O que creditar`}
            </span>
            <SegmentedControl
              name="credit-scope"
              value={form.scope}
              onValueChange={(scope) => patch({ scope })}
              options={scopeOptions}
              aria-labelledby="credit-scope-label"
            />
            {credit.fullAvailable ? null : (
              <p className="text-muted-foreground text-xs">
                {t`Este documento já tem crédito: credite o restante por quantidade ou por valor.`}
              </p>
            )}
          </div>

          {form.scope === 'partial' ? (
            <div className="flex flex-col gap-2">
              <span id="credit-method-label" className="font-medium text-sm">
                {t`Como creditar cada linha`}
              </span>
              <SegmentedControl
                name="credit-method"
                size="sm"
                value={form.method}
                onValueChange={(method) => patch({ method })}
                options={methodOptions}
                aria-labelledby="credit-method-label"
              />
              <ValueTable label={t`Linhas a creditar`} minWidth="min-w-[34rem]">
                <TableHeader>
                  <TableRow>
                    <TableHead>{t`Descrição`}</TableHead>
                    <TableHead numeric>{t`Resta`}</TableHead>
                    <TableHead numeric>
                      {form.method === 'lines' ? t`Quantidade` : t`Valor`}
                    </TableHead>
                    <TableHead numeric>{t`Crédito`}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {credit.items.map((item) => {
                    const description = item.description
                    const left = formatFinanceMoney(
                      item.remainingNetCents,
                      currency,
                    )
                    const done = item.remainingNetCents === 0
                    return (
                      <TableRow key={item.itemId}>
                        <TableCell wrap>{description}</TableCell>
                        <TableCell numeric className="text-muted-foreground">
                          {form.method === 'lines'
                            ? `${formatNumber(item.remainingQuantity)} · ${left}`
                            : left}
                        </TableCell>
                        <TableCell numeric>
                          {form.method === 'lines' ? (
                            <Input
                              type="number"
                              inputMode="numeric"
                              min={0}
                              max={item.remainingQuantity}
                              step={1}
                              className="ms-auto w-24 text-end"
                              disabled={done || item.remainingQuantity === 0}
                              aria-label={t`Quantidade a creditar em ${description}`}
                              value={form.quantities[item.itemId] ?? ''}
                              onChange={(event) => {
                                const value = Number.parseInt(
                                  event.target.value,
                                  10,
                                )
                                patch({
                                  quantities: {
                                    ...form.quantities,
                                    [item.itemId]: Number.isNaN(value)
                                      ? 0
                                      : value,
                                  },
                                })
                              }}
                            />
                          ) : (
                            <CurrencyInput
                              className="ms-auto w-36 text-end"
                              currency={currency}
                              disabled={done}
                              aria-label={t`Valor a creditar em ${description}`}
                              valueCents={form.amounts[item.itemId] ?? 0}
                              onValueChange={(cents) =>
                                patch({
                                  amounts: {
                                    ...form.amounts,
                                    [item.itemId]: cents,
                                  },
                                })
                              }
                            />
                          )}
                        </TableCell>
                        <TableCell numeric className="tabular-nums">
                          {formatFinanceMoney(
                            estimatedLineCredit(item, form),
                            currency,
                          )}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </ValueTable>
            </div>
          ) : null}

          <p className="text-sm">
            {t`Crédito antes dos impostos: ${estimate}. Os impostos são calculados ao criar o rascunho.`}
          </p>

          <div className="grid gap-5 sm:grid-cols-[14rem_minmax(0,1fr)]">
            <Field label={t`Motivo`}>
              <Select
                value={form.reasonCode || null}
                onValueChange={(value) => {
                  if (isCreditNoteReasonCode(value))
                    patch({ reasonCode: value })
                }}
              >
                <SelectTrigger aria-label={t`Motivo`}>
                  <span className="truncate">
                    {form.reasonCode
                      ? creditNoteReasonLabel(form.reasonCode)
                      : t`Escolha o motivo`}
                  </span>
                </SelectTrigger>
                <SelectContent>
                  {creditNoteReasonOptions().map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field
              label={t`Descrição do motivo`}
              description={t`Sai impressa na nota de crédito.`}
            >
              <Textarea
                value={form.reason}
                onChange={(event) => patch({ reason: event.target.value })}
                placeholder={t`Ex.: calibração cobrada em duplicidade`}
              />
            </Field>
          </div>
          <Field label={t`Observações`}>
            <Textarea
              value={form.notes}
              onChange={(event) => patch({ notes: event.target.value })}
            />
          </Field>

          {errors.length > 0 ? (
            <Alert variant="error">
              <AlertDescription>
                <ul className="flex list-disc flex-col gap-1 ps-4">
                  {errors.map((error) => (
                    <li key={error}>{creditFormErrorText(error)}</li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          ) : null}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t`Cancelar`}
          </Button>
          <Button loading={createMutation.isPending} onClick={submit}>
            {t`Criar rascunho`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

import { t } from '@lingui/core/macro'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import type { NfseDocument } from '@calibra-facil/contracts'
import {
  NFSE_SERVICE_PLACES,
  NFSE_SERVICE_PLACE_LABELS,
  type NfseServicePlace,
} from '@calibra-facil/schemas'
import { todayDateInputValue } from '@calibra-facil/shared/calendar-date'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import {
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@calibra-facil/ui/dialog'
import { Field } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import { Skeleton } from '@calibra-facil/ui/skeleton'

import { RadioOptionList } from '@/shared/radio-option-list'
import { calibraApi } from '@/utils/api'

import {
  EMPTY_ISSUE_FORM,
  IBSCBS_INCOMPLETE_BLOCKER,
  buildPreparePayload,
  competenceDateError,
  ibsCbsNoticeFor,
  validateIssueForm,
  type IssueNfseErrors,
  type IssueNfseForm,
} from './forms'
import { blockerLines, cannotIssueBlockers } from './blocker-text'
import { BlockerList, EnvironmentLine, FlowSteps } from './nfse-parts'
import { nfseIssueCheckQueryOptions } from './queries'

const DAY_MS = 24 * 60 * 60 * 1000

function placeHint(place: NfseServicePlace): string {
  return place === 'provider'
    ? t`O instrumento veio até o laboratório.`
    : t`O serviço foi feito em campo, no endereço do cliente.`
}

export function IssueNfseDialog({
  billingDocumentId,
  customerId,
  onPrepared,
  onCancel,
}: {
  billingDocumentId: number
  customerId?: number
  onPrepared: (drafts: NfseDocument[]) => void
  onCancel: () => void
}) {
  const check = useQuery(nfseIssueCheckQueryOptions(billingDocumentId))
  const [form, setForm] = useState<IssueNfseForm>(EMPTY_ISSUE_FORM)
  const [errors, setErrors] = useState<IssueNfseErrors>({})
  const today = todayDateInputValue()

  const prepareMutation = useMutation({
    mutationFn: async () => {
      const body = buildPreparePayload(billingDocumentId, form)
      if (!body) throw new Error(t`Informe onde o serviço foi prestado`)
      return calibraApi.nfse.prepareIssue({ body })
    },
    onSuccess: (result) => onPrepared(result.data),
  })
  const pending = prepareMutation.isPending
  const prepareBlockers = cannotIssueBlockers(prepareMutation.error)
  const blocked = check.data ? !check.data.canIssue : false
  const environment = check.data?.environment ?? null
  const noteCount = check.data?.noteCount ?? 0
  const ibsCbs = check.data?.ibsCbs
  const ibsCbsNotice = ibsCbsNoticeFor(ibsCbs, today)

  const update = (next: IssueNfseForm) => {
    setForm(next)
    setErrors((previous) => ({
      ...previous,
      servicePlace:
        next.servicePlace === form.servicePlace
          ? previous.servicePlace
          : undefined,
      competenceDate: competenceDateError(next, ibsCbs),
    }))
  }
  const setDate = (competenceDate: string) =>
    update({ ...form, competenceDate })

  return (
    <DialogContent>
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          if (pending || blocked || !check.data) return
          const found = validateIssueForm(form, today, ibsCbs)
          setErrors(found)
          if (Object.keys(found).length === 0) prepareMutation.mutate()
        }}
      >
        <DialogHeader>
          <DialogTitle>{t`Emitir NFS-e`}</DialogTitle>
          <DialogDescription>
            {t`O sistema prepara a nota a partir deste documento e mostra tudo o que será declarado. Nada é enviado antes de você conferir e confirmar.`}
          </DialogDescription>
        </DialogHeader>

        {check.isLoading ? (
          <Skeleton className="h-24 w-full" />
        ) : check.error ? (
          <Alert variant="error">
            <AlertDescription>{check.error.message}</AlertDescription>
          </Alert>
        ) : blocked ? (
          <Alert variant="warning">
            <AlertTitle>{t`Esta nota ainda não pode ser emitida`}</AlertTitle>
            <AlertDescription>
              <BlockerList
                blockers={blockerLines(check.data?.blockers ?? [])}
                customerId={customerId}
                label={t`O que falta para emitir`}
              />
            </AlertDescription>
          </Alert>
        ) : (
          <>
            <FlowSteps current="prepare" />

            {environment ? <EnvironmentLine environment={environment} /> : null}

            {ibsCbsNotice ? (
              <Alert variant="warning">
                <AlertDescription>
                  <BlockerList
                    blockers={[
                      {
                        code: IBSCBS_INCOMPLETE_BLOCKER,
                        text: ibsCbsNotice,
                      },
                    ]}
                    customerId={customerId}
                    label={t`O que falta para emitir`}
                  />
                </AlertDescription>
              </Alert>
            ) : null}

            {noteCount > 1 ? (
              <Alert variant="info">
                <AlertDescription>
                  {t`Este documento tem serviços com códigos fiscais diferentes e vira ${noteCount} notas, uma por código. Cada uma é conferida e confirmada à parte.`}
                </AlertDescription>
              </Alert>
            ) : null}

            <Field
              label={t`Onde o serviço foi prestado?`}
              description={t`Informe o local real: é o município da prestação que vai na nota. Onde o ISS é devido, o sistema nacional calcula pelo código do serviço.`}
              error={errors.servicePlace}
            >
              <RadioOptionList
                aria-label={t`Onde o serviço foi prestado?`}
                value={form.servicePlace}
                disabled={pending}
                onValueChange={(servicePlace) =>
                  update({ ...form, servicePlace })
                }
                options={NFSE_SERVICE_PLACES.map((place) => ({
                  value: place,
                  label: NFSE_SERVICE_PLACE_LABELS[place],
                  hint: placeHint(place),
                }))}
              />
            </Field>

            <Field
              label={t`Data em que o serviço foi concluído`}
              description={t`É a data de competência da nota.`}
              error={errors.competenceDate}
            >
              <Input
                type="date"
                max={today}
                className="sm:w-44"
                value={form.competenceDate}
                readOnly={pending}
                onChange={(event) => setDate(event.target.value)}
              />
            </Field>
            <div
              className="-mt-2 flex flex-wrap items-center gap-2"
              role="group"
              aria-label={t`Atalhos de data`}
            >
              <Button
                type="button"
                variant="outline"
                size="xs"
                disabled={pending}
                onClick={() => setDate(today)}
              >
                {t`Hoje`}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="xs"
                disabled={pending}
                onClick={() =>
                  setDate(todayDateInputValue(new Date(Date.now() - DAY_MS)))
                }
              >
                {t`Ontem`}
              </Button>
            </div>
          </>
        )}

        {prepareBlockers.length > 0 ? (
          <Alert variant="error">
            <AlertTitle>{t`Esta nota ainda não pode ser emitida`}</AlertTitle>
            <AlertDescription>
              <BlockerList
                blockers={blockerLines(prepareBlockers)}
                customerId={customerId}
                label={t`O que falta para emitir`}
              />
            </AlertDescription>
          </Alert>
        ) : prepareMutation.error ? (
          <Alert variant="error">
            <AlertDescription>{prepareMutation.error.message}</AlertDescription>
          </Alert>
        ) : null}

        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            disabled={pending}
            onClick={onCancel}
          >
            {blocked ? t`Fechar` : t`Cancelar`}
          </Button>
          {blocked || !check.data ? null : (
            <Button type="submit" loading={pending}>
              {t`Preparar nota`}
            </Button>
          )}
        </DialogFooter>
      </form>
    </DialogContent>
  )
}

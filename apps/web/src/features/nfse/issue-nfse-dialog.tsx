import { t } from '@lingui/core/macro'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import type { NfseDocument } from '@calibra-facil/contracts'
import {
  NFSE_ENVIRONMENT_LABELS,
  NFSE_SERVICE_PLACES,
  NFSE_SERVICE_PLACE_LABELS,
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
import { Radio, RadioGroup } from '@calibra-facil/ui/radio-group'
import { Skeleton } from '@calibra-facil/ui/skeleton'

import { calibraApi } from '@/utils/api'

import {
  EMPTY_ISSUE_FORM,
  buildPreparePayload,
  validateIssueForm,
  type IssueNfseErrors,
  type IssueNfseForm,
} from './forms'
import { nfseIssueCheckQueryOptions } from './queries'

function isServicePlace(
  value: unknown,
): value is (typeof NFSE_SERVICE_PLACES)[number] {
  return NFSE_SERVICE_PLACES.some((place) => place === value)
}

/**
 * The first step of issuing: says whether the document's NFS-e can be
 * prepared (and every reason it cannot), then asks the two facts only a
 * person knows, where and when the service was rendered. It prepares drafts;
 * nothing is sent from here.
 */
export function IssueNfseDialog({
  billingDocumentId,
  onPrepared,
  onCancel,
}: {
  billingDocumentId: number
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
  const blocked = check.data ? !check.data.canIssue : false
  const environment = check.data?.environment ?? null
  const noteCount = check.data?.noteCount ?? 0

  return (
    <DialogContent>
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          if (pending || blocked || !check.data) return
          const found = validateIssueForm(form, today)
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
              <ul className="list-disc pl-4">
                {check.data?.blockers.map((blocker) => (
                  <li key={blocker.code}>{blocker.message}</li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        ) : (
          <>
            {environment === 'production' ? (
              <Alert variant="warning">
                <AlertTitle>{NFSE_ENVIRONMENT_LABELS.production}</AlertTitle>
                <AlertDescription>
                  {t`As notas desta unidade são emitidas em produção e têm valor fiscal.`}
                </AlertDescription>
              </Alert>
            ) : (
              <Alert variant="info">
                <AlertTitle>
                  {NFSE_ENVIRONMENT_LABELS.restricted_production}
                </AlertTitle>
                <AlertDescription>
                  {t`A unidade está no ambiente de testes do sistema nacional: a nota não tem valor fiscal.`}
                </AlertDescription>
              </Alert>
            )}

            {noteCount > 1 ? (
              <Alert variant="info">
                <AlertDescription>
                  {t`Este documento tem serviços com códigos fiscais diferentes e vira ${noteCount} notas, uma por código. Cada uma é conferida e confirmada à parte.`}
                </AlertDescription>
              </Alert>
            ) : null}

            <Field
              label={t`Onde o serviço foi prestado?`}
              description={t`Define o município do local da prestação na nota.`}
              error={errors.servicePlace}
            >
              <RadioGroup
                aria-label={t`Onde o serviço foi prestado?`}
                value={form.servicePlace}
                onValueChange={(value) => {
                  setForm((previous) => ({
                    ...previous,
                    servicePlace: isServicePlace(value) ? value : '',
                  }))
                  setErrors((previous) => ({
                    ...previous,
                    servicePlace: undefined,
                  }))
                }}
              >
                {NFSE_SERVICE_PLACES.map((place) => (
                  <label
                    key={place}
                    className="flex items-center gap-2 text-sm"
                  >
                    <Radio value={place} disabled={pending} />
                    {NFSE_SERVICE_PLACE_LABELS[place]}
                  </label>
                ))}
              </RadioGroup>
            </Field>

            <Field
              label={t`Data em que o serviço foi concluído`}
              description={t`É a data de competência da nota.`}
              error={errors.competenceDate}
            >
              <Input
                type="date"
                max={today}
                value={form.competenceDate}
                readOnly={pending}
                onChange={(event) => {
                  setForm((previous) => ({
                    ...previous,
                    competenceDate: event.target.value,
                  }))
                  setErrors((previous) => ({
                    ...previous,
                    competenceDate: undefined,
                  }))
                }}
              />
            </Field>
          </>
        )}

        {prepareMutation.error ? (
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

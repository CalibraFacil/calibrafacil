import { useMemo, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { ReceiptTextIcon, TriangleAlertIcon } from 'lucide-react'
import { plural, t } from '@lingui/core/macro'
import { toast } from '@calibra-facil/ui/toast-facade'
import { formatNumber } from '@calibra-facil/shared/format'

import { formatFinanceDate, formatFinanceMoney } from '@/lib/finance-formatters'
import { useLabCurrency } from '@/hooks/use-lab-currency'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { Checkbox } from '@calibra-facil/ui/checkbox'
import { CurrencyInput } from '@/components/ui/currency-input'
import { EmptyState } from '@calibra-facil/ui/empty'
import { Field } from '@calibra-facil/ui/field'
import { FormActions } from '@calibra-facil/ui/form-actions'
import { FormRow, FormSection } from '@calibra-facil/ui/form-section'
import { Input } from '@calibra-facil/ui/input'
import { ListSearch } from '@calibra-facil/ui/list-frame'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import { SegmentedControl } from '@calibra-facil/ui/segmented-control'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { Textarea } from '@calibra-facil/ui/textarea'
import { useDebouncedSearch } from '@calibra-facil/ui/use-debounced-search'
import { calibraApi } from '@/utils/api'
import { useFinanceEligibleJobsData } from '@/features/finance/queries'
import type { FinanceBillingMode } from '@/features/finance/types'
import { financeKeys } from '@/features/finance/keys'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'

const ELIGIBLE_JOBS_LIMIT = 100

function asBillingMode(value: string): FinanceBillingMode {
  return value === 'consolidated' ? 'consolidated' : 'single'
}

type EligibleJob = NonNullable<
  ReturnType<typeof useFinanceEligibleJobsData>['data']
>['data'][number]

export function NewFinanceDocumentPage() {
  const labCurrency = useLabCurrency()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [mode, setMode] = useState<FinanceBillingMode>('single')
  const [pendingMode, setPendingMode] = useState<FinanceBillingMode | null>(
    null,
  )
  const [eligibleQuery, setEligibleQuery] = useState('')
  const [selectedJobs, setSelectedJobs] = useState<EligibleJob[]>([])
  const [dueDate, setDueDate] = useState('')
  const [discountCents, setDiscountCents] = useState(0)
  const [discountValid, setDiscountValid] = useState(true)
  const [notes, setNotes] = useState('')

  const searchBox = useDebouncedSearch({
    committed: eligibleQuery,
    onCommit: setEligibleQuery,
  })

  const eligibleJobsQuery = useFinanceEligibleJobsData({
    mode,
    search: eligibleQuery,
  })
  const eligibleJobs = useMemo(
    () => eligibleJobsQuery.data?.data ?? [],
    [eligibleJobsQuery.data],
  )

  const selectedJobIds = useMemo(
    () => selectedJobs.map((job) => job.id),
    [selectedJobs],
  )

  const createMutation = useMutation({
    mutationFn: async () => {
      if (selectedJobIds.length === 0) {
        throw new Error(t`Selecione pelo menos uma calibração`)
      }
      return calibraApi.finance.createDocument({
        body: {
          mode,
          jobIds: selectedJobIds,
          dueDate: dueDate || undefined,
          notes: notes || undefined,
          discountCents,
        },
      })
    },
    onSuccess: (result) => {
      toast.success(t`Rascunho de cobrança criado`)
      queryClient.invalidateQueries({
        queryKey: financeKeys.documents,
        refetchType: 'active',
      })
      queryClient.invalidateQueries({
        queryKey: financeKeys.overview,
        refetchType: 'active',
      })
      navigate({
        to: '/dashboard/finance/documents/$id',
        params: { id: result.data.publicId },
      })
    },
    onError: (error) => toast.error(error.message),
  })

  const documentCurrency = selectedJobs[0]?.currency ?? labCurrency
  const selectedTotal = selectedJobs.reduce(
    (sum, job) => sum + job.priceCents,
    0,
  )
  const documentTotal = Math.max(selectedTotal - discountCents, 0)

  function requestModeChange(value: string) {
    const next = asBillingMode(value)
    if (next === mode) return
    if (selectedJobIds.length > 0) {
      setPendingMode(next)
      return
    }
    setMode(next)
  }

  const count = selectedJobIds.length
  const totalAmount = formatFinanceMoney(documentTotal, documentCurrency)
  const discountAmount = formatFinanceMoney(discountCents, documentCurrency)
  const eligibleLimit = ELIGIBLE_JOBS_LIMIT
  const selectedCountLabel = formatNumber(selectedJobIds.length)
  const summary =
    count === 0
      ? t`Selecione ao menos uma calibração`
      : plural(count, {
          0: `0 calibrações · total ${totalAmount}`,
          one: `# calibração · total ${totalAmount}`,
          other: `# calibrações · total ${totalAmount}`,
        })

  return (
    <PageContainer>
      <PageHeader
        back={{
          label: t`Recebíveis`,
          render: <Link to="/dashboard/finance/receivables" />,
        }}
        title={t`Nova cobrança`}
        description={t`Escolha as calibrações a cobrar: os itens e os preços vêm do que foi congelado em cada uma. A cobrança nasce como rascunho. As OS são cobradas em Pronto para faturar.`}
      />

      <form
        noValidate
        className="flex flex-col"
        onKeyDown={(event) => {
          if (
            event.key === 'Enter' &&
            event.target instanceof HTMLInputElement
          ) {
            event.preventDefault()
          }
        }}
        onSubmit={(event) => {
          event.preventDefault()
          if (!createMutation.isPending) createMutation.mutate()
        }}
      >
        <FormSection
          title={t`Tipo de cobrança`}
          description={t`Uma cobrança por calibração, ou várias calibrações consolidadas em um só documento.`}
        >
          <Field>
            <span id="billing-mode-label" className="font-medium text-sm">
              {t`Modo`}
            </span>
            <SegmentedControl
              name="billing-mode"
              aria-labelledby="billing-mode-label"
              value={mode}
              onValueChange={requestModeChange}
              options={[
                { value: 'single', label: t`Por calibração` },
                { value: 'consolidated', label: t`Consolidada` },
              ]}
            />
          </Field>
        </FormSection>

        <FormSection
          title={t`Calibrações a cobrar`}
          description={t`Calibrações aprovadas fora de OS e sem documento ativo. Uma calibração retificada é cobrada pela original.`}
        >
          <ListSearch
            value={searchBox.value}
            onValueChange={searchBox.onChange}
            placeholder={t`Buscar pelo código da calibração…`}
            className="sm:w-full"
          />

          {eligibleJobsQuery.isError ? (
            <Alert variant="error">
              <TriangleAlertIcon />
              <AlertTitle>
                {t`Não foi possível carregar as calibrações a cobrar.`}
              </AlertTitle>
              <AlertDescription>
                {eligibleJobsQuery.error.message}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-fit"
                  loading={eligibleJobsQuery.isFetching}
                  onClick={() => void eligibleJobsQuery.refetch()}
                >
                  {t`Tentar novamente`}
                </Button>
              </AlertDescription>
            </Alert>
          ) : eligibleJobsQuery.isPending ? (
            <div className="flex flex-col gap-2" aria-busy="true">
              {[0, 1, 2].map((key) => (
                <Skeleton key={key} className="h-16 w-full rounded-xl" />
              ))}
            </div>
          ) : eligibleJobs.length === 0 ? (
            <div className="rounded-xl border bg-card">
              <EmptyState
                size="sm"
                icon={ReceiptTextIcon}
                title={
                  eligibleQuery
                    ? t`Nenhum resultado`
                    : t`Nenhuma calibração a cobrar`
                }
                description={
                  eligibleQuery
                    ? t`Nenhuma calibração a cobrar corresponde à busca.`
                    : t`Assim que houver calibrações aprovadas fora de OS e sem documento ativo, elas aparecem aqui.`
                }
                actions={
                  eligibleQuery ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        searchBox.reset()
                        setEligibleQuery('')
                      }}
                    >
                      {t`Limpar busca`}
                    </Button>
                  ) : null
                }
              />
            </div>
          ) : (
            <>
              <ul
                aria-label={t`Calibrações a cobrar`}
                tabIndex={0}
                className="flex max-h-[26rem] flex-col divide-y overflow-y-auto rounded-xl border bg-card outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {eligibleJobs.map((job) => {
                  const checked = selectedJobIds.includes(job.id)
                  const termDays = job.paymentTermDays
                  const approvedOn = job.approvedAt
                    ? formatFinanceDate(job.approvedAt)
                    : ''
                  return (
                    <li key={job.id}>
                      <label className="flex cursor-pointer items-start gap-3 px-3.5 py-3 transition-colors hover:bg-accent/40 has-[:focus-visible]:bg-accent/60">
                        <Checkbox
                          className="mt-0.5"
                          checked={checked}
                          onCheckedChange={(nextChecked) => {
                            setSelectedJobs((current) => {
                              const next = nextChecked === true
                              if (mode === 'single') {
                                return next ? [job] : []
                              }
                              if (!next) {
                                return current.filter(
                                  (entry) => entry.id !== job.id,
                                )
                              }
                              return current.some(
                                (entry) => entry.id === job.id,
                              )
                                ? current
                                : [...current, job]
                            })
                          }}
                        />
                        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span className="flex flex-wrap items-baseline gap-x-2">
                            <span className="font-medium font-mono text-[0.8125rem]">
                              {job.jobId}
                            </span>
                            <span className="text-muted-foreground text-sm">
                              {job.customerName}
                            </span>
                          </span>
                          <span className="text-muted-foreground text-xs">
                            {job.serviceName} · {job.unitName} ·{' '}
                            {job.approvedAt
                              ? t`aprovada em ${approvedOn}`
                              : t`processamento concluído`}
                          </span>
                          {job.amendedBy ? (
                            <span className="text-muted-foreground text-xs">
                              {t`Retificada por ${job.amendedBy}: a cobrança é desta calibração, a original.`}
                            </span>
                          ) : null}
                        </span>
                        <span className="flex shrink-0 flex-col items-end">
                          <span className="font-medium text-sm tabular-nums">
                            {formatFinanceMoney(job.priceCents, job.currency)}
                          </span>
                          <span className="text-muted-foreground text-xs">
                            {plural(termDays, {
                              0: 'prazo 0 dias',
                              one: 'prazo # dia',
                              other: 'prazo # dias',
                            })}
                          </span>
                        </span>
                      </label>
                    </li>
                  )
                })}
              </ul>
              {eligibleJobs.length >= ELIGIBLE_JOBS_LIMIT ? (
                <p className="text-muted-foreground text-xs">
                  {t`Mostrando as ${eligibleLimit} primeiras calibrações: busque pelo código para encontrar outras.`}
                </p>
              ) : null}
            </>
          )}
        </FormSection>

        <FormSection
          title={t`Condições`}
          description={t`Vencimento, desconto e observações do documento.`}
        >
          <FormRow>
            <Field
              label={t`Vencimento`}
              description={t`Vazio usa o prazo do contrato ou do serviço.`}
            >
              <Input
                type="date"
                value={dueDate}
                onChange={(event) => setDueDate(event.target.value)}
              />
            </Field>
            <Field
              label={t`Desconto`}
              description={t`Abatido do total da cobrança.`}
            >
              <CurrencyInput
                valueCents={discountCents}
                onValueChange={setDiscountCents}
                onValidityChange={setDiscountValid}
                currency={documentCurrency}
              />
            </Field>
          </FormRow>
          <Field label={t`Observações`}>
            <Textarea
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              className="min-h-24"
              placeholder={t`Observações internas da cobrança…`}
            />
          </Field>
        </FormSection>

        <FormActions
          status={
            <span className="tabular-nums" aria-live="polite">
              {summary}
              {count > 0 && discountCents > 0
                ? ` ${t`(desconto de ${discountAmount})`}`
                : null}
            </span>
          }
          onCancel={() =>
            void navigate({ to: '/dashboard/finance/receivables' })
          }
          submitLabel={t`Criar rascunho`}
          pending={createMutation.isPending}
          submitDisabled={count === 0 || !discountValid}
        />
      </form>

      <ConfirmActionDialog
        open={pendingMode !== null}
        onOpenChange={(open) => {
          if (!open) setPendingMode(null)
        }}
        title={t`Trocar o modo da cobrança?`}
        description={
          selectedJobIds.length === 1
            ? t`Alternar entre cobrança por calibração e consolidada limpa a calibração já selecionada. Você escolhe de novo depois da troca.`
            : t`Alternar entre cobrança por calibração e consolidada limpa as ${selectedCountLabel} calibrações já selecionadas. Você escolhe de novo depois da troca.`
        }
        confirmLabel={t`Trocar e limpar seleção`}
        onConfirm={() => {
          if (pendingMode) {
            setMode(pendingMode)
            setSelectedJobs([])
            setPendingMode(null)
          }
        }}
      />
    </PageContainer>
  )
}

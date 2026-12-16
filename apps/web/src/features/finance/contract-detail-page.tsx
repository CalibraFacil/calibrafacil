import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { CalendarDaysIcon, FileIcon, UserIcon } from 'lucide-react'
import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, plural, t } from '@lingui/core/macro'
import { toast } from '@calibra-facil/ui/toast-facade'

import { CommercialAgreementStatusBadge } from '@/features/finance/components/finance-status-badges'
import { currencyLabel, formatFinanceDate } from '@/lib/finance-formatters'
import { Money } from '@/features/finance/finance-display'
import { Button } from '@calibra-facil/ui/button'
import {
  DetailsItem,
  DetailsList,
  DetailsSection,
} from '@calibra-facil/ui/details-list'
import { EmptyState } from '@calibra-facil/ui/empty'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader, type PageMetaItem } from '@calibra-facil/ui/page-header'
import { Panel } from '@calibra-facil/ui/instrument-panel'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@calibra-facil/ui/table'
import {
  useFinanceContractDetailData,
  useFinanceContractServiceOptionsData,
} from '@/features/finance/queries'
import {
  useActivateContractMutation,
  useCancelContractMutation,
} from '@/features/finance/mutations'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import { pageHeaderFocusTarget } from '@/shared/page-header-focus'
import { NUMERIC_CELL, ValueTable } from '@/shared/value-table'
import { EmptyValue } from '@calibra-facil/ui/table-cells'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'

const QUALIFICATION: Record<
  string,
  { label: MessageDescriptor; tone: SignalTone }
> = {
  qualified: { label: msg`Qualificado`, tone: 'ok' },
  suspended: { label: msg`Suspenso`, tone: 'warning' },
  expired: { label: msg`Expirado`, tone: 'critical' },
}

type DialogKind = 'activate' | 'cancel'

function unitLabel(unitId: number | string) {
  return t`Unidade #${unitId}`
}

export function FinanceContractDetailsPage({ id }: { id: string }) {
  const [dialog, setDialog] = useState<DialogKind | null>(null)

  const contractQuery = useFinanceContractDetailData(id)
  const serviceOptionsQuery = useFinanceContractServiceOptionsData()

  const activateMutation = useActivateContractMutation()
  const cancelMutation = useCancelContractMutation()

  const contract = contractQuery.data?.data

  if (!contract) {
    if (contractQuery.isPending) {
      return (
        <PageContainer aria-busy="true">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-8 w-72" />
            <Skeleton className="h-4 w-80 max-w-full" />
          </div>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <Skeleton className="h-64 w-full rounded-xl" />
            <Skeleton className="h-64 w-full rounded-xl" />
          </div>
        </PageContainer>
      )
    }
    return (
      <PageContainer width="narrow">
        <div className="rounded-xl border bg-card">
          <EmptyState
            titleAs="h2"
            icon={FileIcon}
            title={
              contractQuery.isError
                ? t`Não foi possível carregar o contrato`
                : t`Contrato não encontrado`
            }
            description={
              contractQuery.isError
                ? contractQuery.error.message
                : t`Ele pode ter sido removido ou o link está incorreto.`
            }
            actions={
              <>
                {contractQuery.isError ? (
                  <Button
                    variant="outline"
                    loading={contractQuery.isFetching}
                    onClick={() => void contractQuery.refetch()}
                  >
                    {t`Tentar novamente`}
                  </Button>
                ) : null}
                <Button render={<Link to="/dashboard/finance/contracts" />}>
                  {t`Voltar aos contratos`}
                </Button>
              </>
            }
          />
        </div>
      </PageContainer>
    )
  }

  const serviceName = (serviceId: number) =>
    serviceOptionsQuery.data?.data.find((option) => option.id === serviceId)
      ?.name ?? t`Serviço #${serviceId}`

  const compliance = contract.customerCompliance
  const qualification = compliance?.qualificationStatus
    ? (QUALIFICATION[compliance.qualificationStatus] ?? null)
    : null

  const effectiveFrom = formatFinanceDate(contract.effectiveFrom)
  const effectiveTo = contract.effectiveTo
    ? formatFinanceDate(contract.effectiveTo)
    : null
  const contractId = contract.id
  const paymentTermDays = contract.defaultPaymentTermDays
  const contractTitle = contract.title
  const meta: PageMetaItem[] = [
    { icon: UserIcon, label: contract.customerName },
    {
      icon: CalendarDaysIcon,
      label: effectiveTo
        ? t`Vigência ${effectiveFrom} – ${effectiveTo}`
        : t`Vigência desde ${effectiveFrom}`,
    },
    { label: contract.agreementCode || t`Contrato #${contractId}` },
  ]

  const pending =
    dialog === 'activate'
      ? activateMutation.isPending
      : cancelMutation.isPending

  function confirm() {
    if (dialog === 'activate') {
      activateMutation.mutate(id, {
        onSuccess: () => {
          toast.success(t`Contrato ativado`)
          setDialog(null)
        },
      })
    } else if (dialog === 'cancel') {
      cancelMutation.mutate(id, {
        onSuccess: () => {
          toast.success(t`Contrato encerrado`)
          setDialog(null)
        },
      })
    }
  }

  return (
    <PageContainer>
      <PageHeader
        back={{
          label: t`Contratos comerciais`,
          render: <Link to="/dashboard/finance/contracts" />,
        }}
        title={contract.title}
        titleAdornment={
          <CommercialAgreementStatusBadge status={contract.status} />
        }
        meta={meta}
        primaryAction={
          contract.status === 'DRAFT' ? (
            <Button onClick={() => setDialog('activate')}>
              {t`Ativar contrato`}
            </Button>
          ) : undefined
        }
        menuActions={
          contract.status === 'ACTIVE'
            ? [
                {
                  label: t`Cancelar contrato`,
                  destructive: true,
                  onClick: () => setDialog('cancel'),
                },
              ]
            : undefined
        }
      />

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <section aria-labelledby="terms" className="flex flex-col gap-2">
            <div className="flex min-h-7 flex-col justify-center px-0.5">
              <h2
                id="terms"
                className="font-medium text-muted-foreground text-sm"
              >
                {t`Preços por serviço`}
              </h2>
            </div>
            <ValueTable label={t`Preços por serviço`} minWidth="min-w-[30rem]">
              <TableHeader>
                <TableRow>
                  <TableHead>{t`Serviço`}</TableHead>
                  <TableHead>
                    {t({ message: 'Unidade', context: 'organization unit' })}
                  </TableHead>
                  <TableHead numeric>{t`Prazo de entrega (dias)`}</TableHead>
                  <TableHead numeric>{t`Preço negociado`}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {contract.serviceTerms.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={4}
                      className="h-20 text-center text-muted-foreground"
                    >
                      {t`Nenhum preço negociado neste contrato.`}
                    </TableCell>
                  </TableRow>
                ) : (
                  contract.serviceTerms.map((term) => (
                    <TableRow key={term.id}>
                      <TableCell wrap className="font-medium">
                        {serviceName(term.serviceId)}
                        {term.isActive ? null : (
                          <StatusBadge tone="neutral" className="ms-2">
                            {t`Inativo`}
                          </StatusBadge>
                        )}
                      </TableCell>
                      <TableCell>
                        {term.unitId ? unitLabel(term.unitId) : t`Todas`}
                      </TableCell>
                      <TableCell
                        empty={t`Sem prazo`}
                        numeric
                        className={NUMERIC_CELL}
                      >
                        {term.tatDays === null ? <EmptyValue /> : term.tatDays}
                      </TableCell>
                      <TableCell numeric>
                        <Money
                          cents={term.priceCents}
                          currency={term.currency}
                          className="font-medium"
                        />
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </ValueTable>
            <p className="px-0.5 text-muted-foreground text-xs">
              {t`Estes preços valem para as calibrações novas do cliente.`}
            </p>
          </section>

          <section aria-labelledby="notes" className="flex flex-col gap-2">
            <div className="flex min-h-7 flex-col justify-center px-0.5">
              <h2
                id="notes"
                className="font-medium text-muted-foreground text-sm"
              >
                {t`Observações`}
              </h2>
            </div>
            <Panel className="p-4 text-pretty text-sm">
              {contract.notes ? (
                contract.notes
              ) : (
                <span className="text-muted-foreground">
                  {t`Sem observações registradas.`}
                </span>
              )}
            </Panel>
          </section>
        </div>

        <aside className="flex min-w-0 flex-col gap-6">
          <DetailsSection title={t`Detalhes`}>
            <DetailsList>
              <DetailsItem label={t`Cliente`} icon={UserIcon}>
                {contract.customerName}
              </DetailsItem>
              <DetailsItem label={t`Código`} mono>
                {contract.agreementCode}
              </DetailsItem>
              <DetailsItem label={t`Moeda`}>
                {currencyLabel(contract.currency)}
              </DetailsItem>
              <DetailsItem
                label={t`Início da vigência`}
                icon={CalendarDaysIcon}
              >
                {formatFinanceDate(contract.effectiveFrom)}
              </DetailsItem>
              <DetailsItem label={t`Fim da vigência`} icon={CalendarDaysIcon}>
                {contract.effectiveTo
                  ? formatFinanceDate(contract.effectiveTo)
                  : t`Sem término`}
              </DetailsItem>
              <DetailsItem label={t`Prazo de pagamento`}>
                {plural(paymentTermDays, {
                  0: '0 dias',
                  one: '# dia',
                  other: '# dias',
                })}
              </DetailsItem>
            </DetailsList>
          </DetailsSection>

          <DetailsSection title={t`Conformidade do cliente`}>
            <DetailsList>
              <DetailsItem label={t`Qualificação`}>
                {qualification ? (
                  <StatusBadge tone={qualification.tone}>
                    {i18n._(qualification.label)}
                  </StatusBadge>
                ) : (
                  <StatusBadge tone="neutral">{t`Pendente`}</StatusBadge>
                )}
              </DetailsItem>
              <DetailsItem label={t`Requisitos reconhecidos`}>
                {compliance?.qualityRequirementsAcknowledged ? t`Sim` : t`Não`}
              </DetailsItem>
              <DetailsItem label={t`Contrato assinado`}>
                {compliance?.contractSignedAt
                  ? formatFinanceDate(compliance.contractSignedAt)
                  : t`Não registrado`}
              </DetailsItem>
              <DetailsItem label={t`Nº sincronizado`} mono>
                {compliance?.contractNumber || t`Contrato #${contractId}`}
              </DetailsItem>
            </DetailsList>
            <p className="px-0.5 text-muted-foreground text-xs">
              {t`Um contrato ativo alimenta o cadastro de conformidade do cliente: qualificação, requisitos e datas de reconhecimento.`}
            </p>
          </DetailsSection>
        </aside>
      </div>

      <ConfirmActionDialog
        open={dialog !== null}
        onOpenChange={(open) => {
          if (!open) setDialog(null)
        }}
        title={
          dialog === 'cancel'
            ? t`Cancelar “${contractTitle}”?`
            : t`Ativar “${contractTitle}”?`
        }
        description={
          dialog === 'cancel'
            ? t`O contrato passa a Cancelado e as novas calibrações do cliente deixam de usar os preços negociados. As cobranças já emitidas não mudam.`
            : t`O contrato passa a valer a partir da vigência: as novas calibrações do cliente usam os preços negociados e o cadastro de conformidade do cliente é atualizado.`
        }
        confirmLabel={
          dialog === 'cancel' ? t`Cancelar contrato` : t`Ativar contrato`
        }
        destructive={dialog === 'cancel'}
        pending={pending}
        onConfirm={confirm}
        finalFocus={() => pageHeaderFocusTarget()}
      />
    </PageContainer>
  )
}

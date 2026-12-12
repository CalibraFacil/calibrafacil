import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from '@calibra-facil/ui/toast-facade'
import {
  BadgeCheckIcon,
  ClockIcon,
  ScrollTextIcon,
  ShieldIcon,
  TriangleAlertIcon,
} from 'lucide-react'

import { calibraApi } from '@/utils/api'
import { CustomerOotEventsPanel } from '@/features/customers/components/oot-events-panel'
import {
  useCustomerAuditLogData,
  useCustomerDetailData,
} from '@/features/customers/queries'
import type {
  CustomerAuditLogData,
  CustomerCompliance,
  CustomerDetail,
} from '@/features/customers/types'
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableState,
} from '@calibra-facil/ui/table'
import { TableFrame } from '@calibra-facil/ui/table-frame'
import { FLEX_FILL } from '@/components/list/column-fit'
import { cn } from '@calibra-facil/ui/utils'
import {
  EmptyValue,
  TruncatedText,
  TwoLineCell,
} from '@calibra-facil/ui/table-cells'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { Badge } from '@calibra-facil/ui/badge'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { Input } from '@calibra-facil/ui/input'
import { Textarea } from '@calibra-facil/ui/textarea'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@calibra-facil/ui/field'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@calibra-facil/ui/select'
import { Switch } from '@calibra-facil/ui/switch'
import { Label } from '@calibra-facil/ui/label'
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@calibra-facil/ui/empty'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@calibra-facil/ui/dialog'
import {
  ClientMetric,
  ClientMetricStrip,
  ClientPanel,
  ClientPanelBody,
  ClientSection,
} from '@/features/customers/components/client-detail-ui'
import { formatCalendarDate, formatInstant } from '@calibra-facil/shared/format'
import { customerKeys } from '@/features/customers/keys'
import {
  qualificationPresentation,
  qualificationValidity,
} from '@/features/customers/due-model'

export function ClientComplianceTab({ id }: { id: string }) {
  const { data: customer, isLoading: customerLoading } =
    useCustomerDetailData(id)
  const { data: auditLogData, isLoading: auditLoading } =
    useCustomerAuditLogData(id)
  const formatAction = (action: string) => {
    const actions: Record<string, string> = {
      create: 'Criação',
      update: 'Atualização',
      compliance_change: 'Alteração de conformidade',
      user_invited: 'Usuário convidado',
      user_removed: 'Usuário removido',
      invitation_canceled: 'Convite cancelado',
      delete: 'Exclusão',
    }
    return actions[action] || action
  }

  const getStatusLabel = (status: string) => {
    const labels: Record<string, string> = {
      pending: 'Pendente',
      qualified: 'Qualificado',
      suspended: 'Suspenso',
      expired: 'Expirado',
    }
    return labels[status] || status
  }

  if (customerLoading) {
    return <ComplianceSkeleton />
  }

  if (!customer) {
    return (
      <div className="py-8 text-center text-sm text-muted-foreground">
        Cliente não encontrado
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <ClientComplianceForm
        key={customer.id}
        customer={customer}
        customerId={id}
        auditLogData={auditLogData}
        auditLoading={auditLoading}
        formatAction={formatAction}
        getStatusLabel={getStatusLabel}
      />
      <CustomerOotEventsPanel customerId={id} />
    </div>
  )
}

function ClientComplianceForm({
  customer,
  customerId,
  auditLogData,
  auditLoading,
  formatAction,
  getStatusLabel,
}: {
  customer: CustomerDetail
  customerId: string
  auditLogData?: CustomerAuditLogData
  auditLoading: boolean
  formatAction: (action: string) => string
  getStatusLabel: (status: string) => string
}) {
  const queryClient = useQueryClient()
  const [saveDialogOpen, setSaveDialogOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState<string | null>(null)

  // oxlint-disable-next-line typescript/consistent-type-assertions -- API customer detail includes the CustomerCompliance JSON payload.
  const compliance = customer.compliance as CustomerCompliance | undefined
  const activeCommercialAgreement = customer.activeCommercialAgreement ?? null

  const [qualificationStatus, setQualificationStatus] = useState<string>(
    compliance?.qualificationStatus || 'pending',
  )
  const [qualificationDate, setQualificationDate] = useState(
    compliance?.qualificationDate || '',
  )
  const [qualificationExpiresAt, setQualificationExpiresAt] = useState(
    compliance?.qualificationExpiresAt || '',
  )
  const [contractSignedAt, setContractSignedAt] = useState(
    compliance?.contractSignedAt || '',
  )
  const [qualityRequirementsAcknowledged, setQualityRequirementsAcknowledged] =
    useState(compliance?.qualityRequirementsAcknowledged || false)
  const [notes, setNotes] = useState(compliance?.notes || '')

  const updateComplianceMutation = useMutation({
    mutationFn: async (data: {
      compliance: CustomerCompliance
      reason: string
    }) => {
      return calibraApi.customers.updateCompliance({
        params: { id: customerId },
        body: data,
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: customerKeys.detail(customerId),
      })
      queryClient.invalidateQueries({
        queryKey: customerKeys.auditLog(customerId),
      })
      toast.success('Conformidade atualizada!')
      setSaveDialogOpen(false)
      setReason('')
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const handleSave = () => {
    setReasonError(null)

    if (!reason.trim()) {
      setReasonError('Motivo é obrigatório para alterações de conformidade.')
      return
    }

    updateComplianceMutation.mutate({
      compliance: {
        qualificationStatus:
          // oxlint-disable-next-line typescript/consistent-type-assertions -- Select options are limited to compliance qualification statuses.
          qualificationStatus as CustomerCompliance['qualificationStatus'],
        qualificationDate: qualificationDate || undefined,
        qualificationExpiresAt: qualificationExpiresAt || undefined,
        contractAgreementId: activeCommercialAgreement?.id,
        contractSignedAt: contractSignedAt || undefined,
        qualityRequirementsAcknowledged,
        notes: notes || undefined,
      },
      reason: reason.trim(),
    })
  }

  const validity = qualificationValidity(qualificationExpiresAt || null)

  return (
    <ClientPanel
      title="Qualificação e auditoria"
      description="Controle a qualificação ISO 17025, o reconhecimento comercial e o histórico de alterações do cliente."
    >
      {validity.level === 'expired' || validity.level === 'due_soon' ? (
        <Alert variant={validity.level === 'expired' ? 'error' : 'warning'}>
          <TriangleAlertIcon />
          <AlertTitle>
            {validity.level === 'expired'
              ? 'Qualificação vencida'
              : 'Qualificação perto do vencimento'}
          </AlertTitle>
          <AlertDescription>
            A validade registrada {validity.hint}. Requalifique o cliente e
            atualize a data abaixo.
          </AlertDescription>
        </Alert>
      ) : null}

      <ClientMetricStrip columns={4}>
        <ClientMetric
          icon={BadgeCheckIcon}
          label="Situação"
          value={getStatusLabel(qualificationStatus)}
          tone={
            qualificationPresentation(qualificationStatus)?.tone ?? 'neutral'
          }
        />
        <ClientMetric
          icon={ClockIcon}
          label="Válida até"
          value={
            qualificationExpiresAt
              ? formatCalendarDate(qualificationExpiresAt)
              : '—'
          }
          tone={validity.tone}
          hint={validity.hint ?? 'sem data de validade'}
        />
        <ClientMetric
          icon={ScrollTextIcon}
          label="Contrato ativo"
          value={activeCommercialAgreement ? 'Sim' : 'Não'}
          hint={
            activeCommercialAgreement?.effectiveTo
              ? `até ${formatCalendarDate(activeCommercialAgreement.effectiveTo)}`
              : activeCommercialAgreement
                ? 'sem término definido'
                : 'nenhum vigente'
          }
        />
        <ClientMetric
          icon={ShieldIcon}
          label="Registros"
          value={String(auditLogData?.data.length ?? 0)}
          hint="alterações de conformidade"
        />
      </ClientMetricStrip>

      <ClientPanelBody className="space-y-8">
        <ClientSection
          icon={<BadgeCheckIcon className="size-4" />}
          title="Status de qualificação"
          description="Gerenciamento do status de qualificação conforme ISO 17025:2017."
        >
          <FieldGroup>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field>
                <FieldLabel htmlFor="status">Status</FieldLabel>
                <Select
                  value={qualificationStatus}
                  onValueChange={(value) =>
                    value && setQualificationStatus(value)
                  }
                >
                  <SelectTrigger id="status">
                    <SelectValue>
                      {getStatusLabel(qualificationStatus)}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pending">Pendente</SelectItem>
                    <SelectItem value="qualified">Qualificado</SelectItem>
                    <SelectItem value="suspended">Suspenso</SelectItem>
                    <SelectItem value="expired">Expirado</SelectItem>
                  </SelectContent>
                </Select>
              </Field>

              <Field>
                <FieldLabel htmlFor="qualification-date">
                  Data de qualificação
                </FieldLabel>
                <Input
                  id="qualification-date"
                  type="date"
                  value={qualificationDate}
                  onChange={(e) => setQualificationDate(e.target.value)}
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="qualification-expires">
                  Validade
                </FieldLabel>
                <Input
                  id="qualification-expires"
                  type="date"
                  value={qualificationExpiresAt}
                  onChange={(e) => setQualificationExpiresAt(e.target.value)}
                />
              </Field>
            </div>
          </FieldGroup>
        </ClientSection>

        <ClientSection
          title="Contrato e acordos"
          description="O contrato comercial ativo vem do módulo Financeiro; aqui ficam o reconhecimento do cliente e o controle de qualificação."
        >
          <FieldGroup>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field>
                <FieldLabel>Contrato ativo</FieldLabel>
                <div className="rounded-md bg-muted/30 px-3 py-2 text-sm ring-1 ring-foreground/10">
                  {activeCommercialAgreement ? (
                    <div className="space-y-1">
                      <div className="font-medium">
                        {activeCommercialAgreement.agreementCode ||
                          `Contrato #${activeCommercialAgreement.id}`}
                      </div>
                      <div className="text-muted-foreground">
                        {activeCommercialAgreement.title}
                      </div>
                    </div>
                  ) : (
                    <span className="text-muted-foreground">
                      Nenhum contrato comercial ativo
                    </span>
                  )}
                </div>
                {activeCommercialAgreement && (
                  <FieldDescription>
                    <Link
                      to="/dashboard/finance/contracts/$id"
                      params={{ id: String(activeCommercialAgreement.id) }}
                      className="underline underline-offset-4"
                    >
                      Abrir contrato no Financeiro
                    </Link>
                  </FieldDescription>
                )}
              </Field>

              <Field>
                <FieldLabel>Vigência contratual</FieldLabel>
                <div className="rounded-md bg-muted/30 px-3 py-2 text-sm ring-1 ring-foreground/10">
                  {activeCommercialAgreement ? (
                    <div className="space-y-1">
                      <div>
                        Início:{' '}
                        {formatCalendarDate(
                          activeCommercialAgreement.effectiveFrom,
                        )}
                      </div>
                      <div className="text-muted-foreground">
                        {activeCommercialAgreement.effectiveTo
                          ? `Fim: ${formatCalendarDate(activeCommercialAgreement.effectiveTo)}`
                          : 'Sem término definido'}
                      </div>
                    </div>
                  ) : (
                    <span className="text-muted-foreground">
                      Defina e ative um contrato no Financeiro para refletir a
                      vigência aqui.
                    </span>
                  )}
                </div>
              </Field>

              <Field>
                <FieldLabel htmlFor="contract-signed">
                  Reconhecimento do cliente
                </FieldLabel>
                <Input
                  id="contract-signed"
                  type="date"
                  value={contractSignedAt}
                  onChange={(e) => setContractSignedAt(e.target.value)}
                />
                <FieldDescription>
                  Data em que o cliente reconheceu formalmente os requisitos de
                  qualidade do contrato ativo.
                </FieldDescription>
              </Field>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <Switch
                id="quality-ack"
                checked={qualityRequirementsAcknowledged}
                onCheckedChange={setQualityRequirementsAcknowledged}
                disabled={!activeCommercialAgreement}
              />
              <Label htmlFor="quality-ack" className="cursor-pointer">
                Requisitos de qualidade reconhecidos pelo cliente
              </Label>
            </div>
            {!activeCommercialAgreement && (
              <FieldDescription>
                Ative primeiro um contrato comercial no Financeiro para poder
                registrar o reconhecimento formal do cliente.
              </FieldDescription>
            )}

            <Field>
              <FieldLabel htmlFor="notes">Observações</FieldLabel>
              <Textarea
                id="notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Observações internas sobre conformidade..."
                rows={3}
              />
              <FieldDescription>
                Notas internas sobre o status de conformidade.
              </FieldDescription>
            </Field>

            <div className="flex items-center justify-end gap-3 border-t pt-4">
              <Dialog open={saveDialogOpen} onOpenChange={setSaveDialogOpen}>
                <DialogTrigger render={<Button />}>
                  Salvar alterações
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Justificativa da alteração</DialogTitle>
                    <DialogDescription>
                      Alterações em dados de conformidade devem ser justificadas
                      para garantir a rastreabilidade.
                    </DialogDescription>
                  </DialogHeader>
                  <FieldGroup>
                    <Field>
                      <FieldLabel htmlFor="reason">
                        Motivo da alteração
                      </FieldLabel>
                      <Textarea
                        id="reason"
                        value={reason}
                        onChange={(e) => {
                          setReason(e.target.value)
                          setReasonError(null)
                        }}
                        placeholder="Descreva o motivo desta alteração..."
                        rows={3}
                      />
                      {reasonError && <FieldError>{reasonError}</FieldError>}
                    </Field>
                  </FieldGroup>
                  <DialogFooter>
                    <DialogClose render={<Button variant="outline" />}>
                      Cancelar
                    </DialogClose>
                    <Button
                      onClick={handleSave}
                      disabled={updateComplianceMutation.isPending}
                    >
                      {updateComplianceMutation.isPending
                        ? 'Salvando…'
                        : 'Confirmar'}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
          </FieldGroup>
        </ClientSection>

        <ClientSection
          title="Histórico de alterações"
          description="Registro de alterações em dados de conformidade."
        >
          {auditLoading ? (
            <AuditLogSkeleton />
          ) : !auditLogData?.data.length ? (
            <TableState>
              <Empty className="py-10">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <ClockIcon />
                  </EmptyMedia>
                  <EmptyTitle>Nenhum registro</EmptyTitle>
                  <EmptyDescription>
                    O histórico de alterações aparecerá aqui.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            </TableState>
          ) : (
            <TableFrame
              label="Log de alterações de conformidade"
              density="rich"
            >
              <TableHeader>
                <AuditLogHeaderRow />
              </TableHeader>
              <TableBody>
                {auditLogData.data.map((entry) => (
                  <TableRow key={entry.id}>
                    <TableCell>
                      <TwoLineCell
                        primary={formatInstant(entry.performedAt, 'date')}
                        secondary={formatInstant(entry.performedAt, 'time')}
                      />
                    </TableCell>
                    <TableCell className="w-1/2">
                      <TwoLineCell
                        primary={
                          <TruncatedText
                            className={cn(FLEX_FILL, 'font-medium')}
                          >
                            {entry.performedByName}
                          </TruncatedText>
                        }
                        secondary={
                          entry.performedByEmail ? (
                            <TruncatedText className={FLEX_FILL}>
                              {entry.performedByEmail}
                            </TruncatedText>
                          ) : null
                        }
                      />
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">
                        {formatAction(entry.action)}
                      </Badge>
                    </TableCell>
                    <TableCell className="w-1/2">
                      {entry.reason ? (
                        <TruncatedText className={FLEX_FILL}>
                          {entry.reason}
                        </TruncatedText>
                      ) : (
                        <EmptyValue />
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </TableFrame>
          )}
        </ClientSection>
      </ClientPanelBody>
    </ClientPanel>
  )
}

function ComplianceSkeleton() {
  return (
    <div className="space-y-6">
      <div className="px-1">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="mt-2 h-4 w-64" />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="space-y-2">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-9 w-full" />
          </div>
        ))}
      </div>
      <div className="border-t border-border/70 pt-6">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="mt-2 h-4 w-56" />
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-9 w-full" />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/** User and reason share the width the date and the action leave. */
function AuditLogHeaderRow() {
  return (
    <TableRow>
      <TableHead>Data</TableHead>
      <TableHead className="w-1/2">Usuário</TableHead>
      <TableHead>Ação</TableHead>
      <TableHead className="w-1/2">Motivo</TableHead>
    </TableRow>
  )
}

function AuditLogSkeleton() {
  return (
    <TableFrame label="Log de alterações de conformidade" density="rich">
      <TableHeader>
        <AuditLogHeaderRow />
      </TableHeader>
      <TableBody>
        {Array.from({ length: 3 }).map((_, i) => (
          <TableRow key={i}>
            <TableCell>
              <Skeleton className="h-4 w-32" />
            </TableCell>
            <TableCell>
              <div className="space-y-1">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-3 w-32" />
              </div>
            </TableCell>
            <TableCell>
              <Skeleton className="h-5 w-28" />
            </TableCell>
            <TableCell>
              <Skeleton className="h-4 w-40" />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </TableFrame>
  )
}

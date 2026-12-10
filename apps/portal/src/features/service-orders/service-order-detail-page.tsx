import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "@calibra-facil/ui/toast-facade";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowRight01Icon,
  CheckmarkCircle02Icon,
} from "@hugeicons/core-free-icons";
import {
  CalibrationCertificateIcon,
  ServiceOrderIcon,
} from "@calibra-facil/ui/metrology-icons";
import { Alert, AlertDescription } from "@calibra-facil/ui/alert";
import { Button } from "@calibra-facil/ui/button";
import {
  DetailsItem,
  DetailsList,
  DetailsSection,
} from "@calibra-facil/ui/details-list";
import { EmptyState } from "@calibra-facil/ui/empty";
import {
  Panel,
  PanelHeader,
  type SignalTone,
} from "@calibra-facil/ui/instrument-panel";
import { PageHeader } from "@calibra-facil/ui/page-header";
import { Skeleton } from "@calibra-facil/ui/skeleton";
import { PortalPage } from "@/components/portal-page";
import {
  QueryErrorAlert,
  RefetchErrorAlert,
} from "@/components/query-error-alert";
import { isPortalNotFound } from "@/lib/api-fetch";
import { RecordIconTile } from "@/components/record-icon-tile";
import { QuoteRejectDialog } from "./quote-reject-dialog";
import { StatusPill } from "@/components/status-pill";
import { Timeline, type TimelineItem } from "@/components/timeline";
import {
  isQuoteExpired,
  QUOTE_DECISION_ERROR,
  QUOTE_EXPIRED_NOTE,
} from "@/features/service-orders/quote-decision-messages";
import { FinancialSummaryCard } from "@/features/service-orders/financial-summary-card";
import { getServiceOrderStatus, isMidJobQuote } from "@/lib/status-labels";
import type { PortalServiceOrderDetail } from "@calibra-facil/contracts/portal-client";
import {
  useApproveQuote,
  useRejectQuote,
  useServiceOrderDetail,
  useServiceOrderFinancialSummary,
} from "./queries";
import { formatInstant, formatMoneyBRL } from "@calibra-facil/shared/format";

type QuoteItem = NonNullable<
  NonNullable<PortalServiceOrderDetail["quotes"]>[number]["items"]
>[number];
type ExecutionItem = NonNullable<
  NonNullable<PortalServiceOrderDetail["execution"]>["items"]
>[number];

const ITEM_TYPE_LABEL: Record<string, string> = {
  service: "Serviço",
  part: "Peça",
  external_service: "Serviço externo",
  freight: "Frete",
  discount: "Desconto",
  evaluation_fee: "Taxa de avaliação",
  other: "Outro",
};

const RESULT_META: Record<string, { label: string; tone: SignalTone }> = {
  repaired: { label: "Reparado", tone: "ok" },
  not_repaired: { label: "Não reparado", tone: "critical" },
  condemned: { label: "Condenado", tone: "critical" },
  returned_without_service: { label: "Devolvido sem serviço", tone: "neutral" },
  sent_to_third_party: { label: "Enviado a terceiros", tone: "warning" },
};

// Customer-relevant events only; operational noise (views, status_changed,
// tag_printed, email/finance) is filtered out of the timeline.
/** The order's events the customer sees; anything else is left out of the timeline. */
const EVENT_META: Record<string, { label: string; tone: SignalTone }> = {
  "service_order.created": { label: "Ordem de serviço aberta", tone: "info" },
  "service_order.technician_assigned": {
    label: "Técnico designado",
    tone: "info",
  },
  "service_order.intake_document_issued": {
    label: "Comprovante de entrada emitido",
    tone: "info",
  },
  "service_order.evaluation_started": {
    label: "Avaliação iniciada",
    tone: "info",
  },
  "service_order.evaluation_completed": {
    label: "Avaliação concluída",
    tone: "info",
  },
  // No "service_order.quote_created": a quote drafted at the lab is internal
  // until it is sent, and the timeline only lists events the customer sees.
  "service_order.quote_sent": {
    label: "Orçamento enviado para aprovação",
    tone: "warning",
  },
  "service_order.quote_approved_by_client": {
    label: "Orçamento aprovado por você",
    tone: "ok",
  },
  "service_order.quote_approved_manually": {
    label: "Orçamento aprovado",
    tone: "ok",
  },
  "service_order.quote_rejected_by_client": {
    label: "Orçamento recusado por você",
    tone: "critical",
  },
  "service_order.quote_rejected_manually": {
    label: "Orçamento recusado",
    tone: "critical",
  },
  "service_order.repair_started": { label: "Reparo iniciado", tone: "info" },
  "service_order.repair_finished": {
    label: "Reparo concluído",
    tone: "info",
  },
  "service_order.repair_mark_updated": {
    label: "Marca de Reparo atualizada",
    tone: "info",
  },
  "service_order.ready_for_pickup": {
    label: "Pronta para retirada",
    tone: "ok",
  },
  "service_order.delivered": { label: "Entregue", tone: "ok" },
  "service_order.closed": { label: "Encerrada", tone: "neutral" },
  "service_order.reopened": { label: "Reaberta", tone: "warning" },
  "service_order.canceled": { label: "Cancelada", tone: "critical" },
  "service_order.certificate_linked": {
    label: "Certificado vinculado",
    tone: "ok",
  },
  "service_order.delivery_document_issued": {
    label: "Comprovante de entrega emitido",
    tone: "info",
  },
};

function TextBlock({ label, value }: { label: string; value?: string | null }) {
  if (!value?.trim()) return null;
  return (
    <div>
      <h3 className="text-xs font-medium text-muted-foreground">{label}</h3>
      <p className="mt-1 text-sm whitespace-pre-wrap text-pretty">{value}</p>
    </div>
  );
}

function LineItem({ item }: { item: QuoteItem | ExecutionItem }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2">
      <div className="min-w-0">
        <p className="text-sm text-pretty">{item.description}</p>
        <p className="text-muted-foreground text-xs">
          {ITEM_TYPE_LABEL[item.type] ?? item.type}
          {" · "}
          <span className="tabular-nums">
            {item.quantity} {item.unit} × {formatMoneyBRL(item.unitPriceCents)}
          </span>
        </p>
      </div>
      <span className="shrink-0 text-sm font-medium tabular-nums">
        {formatMoneyBRL(item.totalPriceCents)}
      </span>
    </div>
  );
}

function QuoteItems({ items }: { items?: Array<QuoteItem> }) {
  if (!items || items.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">Sem itens detalhados.</p>
    );
  }
  return (
    <div className="divide-y">
      {items.map((item) => (
        <LineItem key={item.id} item={item} />
      ))}
    </div>
  );
}

function DocRow({ label, ready }: { label: string; ready: boolean }) {
  return (
    <li className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm">
      <span className="truncate">{label}</span>
      <StatusPill tone={ready ? "ok" : "neutral"}>
        {ready ? "Disponível" : "Processando"}
      </StatusPill>
    </li>
  );
}

export function ServiceOrderDetailPage({ id }: { id: string }) {
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [rejectError, setRejectError] = useState<string | null>(null);

  const orderQuery = useServiceOrderDetail(id);
  const financialSummaryQuery = useServiceOrderFinancialSummary(id);

  const approveMutation = useApproveQuote(id, {
    onSuccess: () =>
      toast.success("Orçamento aprovado", {
        description: "O laboratório foi avisado e segue com o serviço.",
      }),
    onError: () => toast.error(QUOTE_DECISION_ERROR.approved),
  });

  const rejectMutation = useRejectQuote(id, {
    onSuccess: () => {
      // Close on success only: a failure keeps the dialog and the typed reason.
      setRejectOpen(false);
      setRejectionReason("");
      setRejectError(null);
      toast.success("Orçamento recusado", {
        description: "O laboratório foi avisado.",
      });
    },
    onError: () => setRejectError(QUOTE_DECISION_ERROR.rejected),
  });

  const order = orderQuery.data;

  if (orderQuery.isLoading) {
    return (
      <PortalPage aria-busy="true">
        <div className="flex flex-col gap-3">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-80" />
        </div>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <Skeleton className="h-80 w-full rounded-2xl" />
          <Skeleton className="h-80 w-full rounded-xl" />
        </div>
      </PortalPage>
    );
  }

  // Full-page error only when there is nothing to show: a failed background
  // refetch keeps the loaded order and says so inline (see the notice below).
  if (orderQuery.error && !order && !isPortalNotFound(orderQuery.error)) {
    return (
      <PortalPage>
        <QueryErrorAlert
          title="Não foi possível carregar a ordem de serviço"
          onRetry={() => void orderQuery.refetch()}
          retrying={orderQuery.isFetching}
        />
      </PortalPage>
    );
  }

  if (!order) {
    return (
      <PortalPage>
        <EmptyState
          icon={ServiceOrderIcon}
          titleAs="h2"
          title="Ordem de serviço não encontrada"
          description="Esta ordem de serviço não existe ou não está disponível para o seu acesso."
          actions={
            <Button variant="outline" render={<Link to="/service-orders" />}>
              Ver ordens de serviço
            </Button>
          }
        />
      </PortalPage>
    );
  }

  const status = getServiceOrderStatus(order.status);
  const latestQuote = order.quotes?.[0];
  const latestEvaluation = order.evaluations?.[0];
  const execution = order.execution;
  const canAnswerQuote = latestQuote?.status === "sent";
  const deciding = approveMutation.isPending || rejectMutation.isPending;
  // While the last refresh failed the quote on screen may be stale (the lab
  // can have withdrawn or replaced it): decide only on current information.
  const stale = Boolean(orderQuery.error);
  // The API still accepts an expired quote, so this only informs: the lab
  // decides whether to honour it.
  const quoteExpired = isQuoteExpired(latestQuote?.validUntil);

  const seals = [
    {
      label: "Marca de selagem retirada",
      value: order.removedSealingMarkNumber,
    },
    { label: "Marca de selagem aposta", value: order.affixedSealingMarkNumber },
    {
      label: "Marca de Reparo",
      value: order.inmetroRepairMarkNumber,
    },
  ].filter((seal) => seal.value?.trim());

  const timeline: Array<TimelineItem> = [...(order.events ?? [])]
    .filter((event) => EVENT_META[event.eventType])
    .sort(
      (a, b) =>
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
    )
    .map((event, index, all) => {
      const meta = EVENT_META[event.eventType];
      return {
        title: meta.label,
        meta: formatInstant(event.createdAt, "date-time-medium"),
        tone: meta.tone,
        state: index === all.length - 1 ? "current" : "done",
      };
    });

  const hasDocuments =
    (order.intakeDocuments?.length ?? 0) > 0 ||
    (order.deliveryDocuments?.length ?? 0) > 0;
  const hasIntakeNotes = [
    order.claimedDefect,
    order.intakeCondition,
    order.accessories,
    order.clientVisibleNotes,
  ].some((value) => value?.trim());

  return (
    <PortalPage>
      <PageHeader
        back={{
          label: "Ordens de serviço",
          render: <Link to="/service-orders" />,
        }}
        media={<RecordIconTile icon={ServiceOrderIcon} />}
        title={<span className="font-mono">{order.serviceOrderNumber}</span>}
        titleAdornment={
          <StatusPill tone={status.tone}>{status.label}</StatusPill>
        }
        meta={[
          ...(order.assetSnapshot?.assetName
            ? [{ id: "asset", label: order.assetSnapshot.assetName }]
            : []),
          {
            id: "opened",
            label: `Entrada em ${formatInstant(order.openedAt, "date")}`,
          },
          ...(order.warrantyUntil
            ? [
                {
                  id: "warranty",
                  label: `Garantia até ${formatInstant(order.warrantyUntil, "date")}`,
                },
              ]
            : []),
        ]}
      />
      {orderQuery.error ? (
        <RefetchErrorAlert
          onRetry={() => void orderQuery.refetch()}
          retrying={orderQuery.isFetching}
        />
      ) : null}

      {/* A quote waiting for the customer's answer comes first. */}
      {canAnswerQuote && latestQuote ? (
        <Panel
          aria-labelledby="quote-decision-title"
          className="overflow-hidden border-warning/40"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-4 pb-3">
            <div className="min-w-0">
              <h2 id="quote-decision-title" className="text-base font-semibold">
                Orçamento aguardando sua aprovação
              </h2>
              <p className="text-sm text-muted-foreground">
                <span className="font-mono">{latestQuote.quoteNumber}</span>
                {latestQuote.validUntil
                  ? ` · válido até ${formatInstant(latestQuote.validUntil, "date")}`
                  : ""}
              </p>
              {quoteExpired ? (
                <p className="mt-1 text-sm text-warning-foreground">
                  {QUOTE_EXPIRED_NOTE}
                </p>
              ) : null}
            </div>
            <p className="sm:text-end">
              <span className="block text-xs text-muted-foreground">Total</span>
              <span className="text-xl font-semibold tabular-nums">
                {formatMoneyBRL(latestQuote.totalCents)}
              </span>
            </p>
          </div>
          <div className="flex flex-col gap-4 border-t px-5 py-4">
            <QuoteItems items={latestQuote.items} />
            {latestQuote.clientMessage?.trim() ? (
              <TextBlock
                label="Mensagem do laboratório"
                value={latestQuote.clientMessage}
              />
            ) : null}
          </div>
          <div className="flex flex-col-reverse gap-2 border-t bg-muted/40 px-5 py-3 sm:flex-row sm:items-center sm:justify-end">
            <div className="me-auto flex flex-col gap-0.5 text-xs text-muted-foreground max-sm:text-center">
              <p>Ao aprovar, o laboratório segue com o serviço neste valor.</p>
              {stale ? (
                <p role="status">
                  Tente atualizar antes de decidir: o orçamento mostrado pode
                  estar desatualizado.
                </p>
              ) : null}
            </div>
            <Button
              variant="destructive-outline"
              onClick={() => {
                setRejectError(null);
                setRejectOpen(true);
              }}
              disabled={deciding || stale}
            >
              Recusar orçamento
            </Button>
            <Button
              onClick={() => approveMutation.mutate(latestQuote.id)}
              loading={approveMutation.isPending}
              disabled={rejectMutation.isPending || stale}
            >
              <HugeiconsIcon icon={CheckmarkCircle02Icon} />
              Aprovar orçamento
            </Button>
          </div>
          <QuoteRejectDialog
            open={rejectOpen}
            onOpenChange={setRejectOpen}
            quoteNumber={latestQuote.quoteNumber}
            reason={rejectionReason}
            onReasonChange={setRejectionReason}
            pending={rejectMutation.isPending}
            error={rejectError}
            midJob={isMidJobQuote(order.status)}
            onConfirm={() =>
              rejectMutation.mutate({
                quoteId: latestQuote.id,
                rejectionReason,
              })
            }
          />
        </Panel>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        {/* Main column — the repair story */}
        <div className="flex min-w-0 flex-col gap-6">
          {latestEvaluation ? (
            <Panel className="p-5">
              <PanelHeader
                title="Diagnóstico"
                description={
                  latestEvaluation.evaluatedAt
                    ? `Avaliado em ${formatInstant(latestEvaluation.evaluatedAt, "date-medium")}`
                    : undefined
                }
              />
              <div className="mt-4 flex flex-col gap-4">
                <TextBlock
                  label="Diagnóstico"
                  value={latestEvaluation.diagnosis}
                />
                <TextBlock
                  label="Problemas detectados"
                  value={latestEvaluation.detectedIssues}
                />
                <TextBlock
                  label="Observações"
                  value={latestEvaluation.clientVisibleNotes}
                />
              </div>
            </Panel>
          ) : null}

          {execution ? (
            <Panel className="p-5">
              <PanelHeader
                title="Reparo realizado"
                description={
                  execution.finishedAt
                    ? `Concluído em ${formatInstant(execution.finishedAt, "date-medium")}`
                    : execution.startedAt
                      ? `Iniciado em ${formatInstant(execution.startedAt, "date-medium")}`
                      : undefined
                }
                action={
                  execution.result && RESULT_META[execution.result] ? (
                    <StatusPill tone={RESULT_META[execution.result].tone}>
                      {RESULT_META[execution.result].label}
                    </StatusPill>
                  ) : null
                }
              />
              <div className="mt-4 flex flex-col gap-4">
                <TextBlock
                  label="Serviço realizado"
                  value={execution.servicePerformed}
                />
                <TextBlock
                  label="Peças utilizadas"
                  value={execution.partsUsedSummary}
                />
                <TextBlock
                  label="Notas técnicas"
                  value={execution.technicalNotes}
                />

                {execution.items && execution.items.length > 0 ? (
                  <div>
                    <h3 className="text-xs font-medium text-muted-foreground">
                      Itens do reparo
                    </h3>
                    <div className="mt-1 divide-y">
                      {execution.items.map((item) => (
                        <LineItem key={item.id} item={item} />
                      ))}
                    </div>
                  </div>
                ) : null}

                {execution.calibrationRequiredAfterRepair ? (
                  <Alert variant="info">
                    <AlertDescription>
                      Recalibração recomendada após o reparo.
                    </AlertDescription>
                  </Alert>
                ) : null}
              </div>
            </Panel>
          ) : null}

          {hasIntakeNotes ? (
            <Panel className="p-5">
              <PanelHeader title="Como o instrumento chegou" />
              <div className="mt-4 flex flex-col gap-4">
                <TextBlock
                  label="Defeito informado"
                  value={order.claimedDefect}
                />
                <TextBlock
                  label="Condição aparente"
                  value={order.intakeCondition}
                />
                <TextBlock label="Acessórios" value={order.accessories} />
                <TextBlock
                  label="Observações"
                  value={order.clientVisibleNotes}
                />
              </div>
            </Panel>
          ) : null}

          {latestQuote && !canAnswerQuote ? (
            <Panel className="p-5">
              <PanelHeader
                title={`Orçamento ${latestQuote.quoteNumber}`}
                action={
                  <span className="text-base font-semibold tabular-nums">
                    {formatMoneyBRL(latestQuote.totalCents)}
                  </span>
                }
              />
              <div className="mt-3">
                <QuoteItems items={latestQuote.items} />
              </div>
            </Panel>
          ) : null}

          {seals.length > 0 ? (
            <Panel className="p-5">
              <PanelHeader
                title="Marcas de Reparo e de Selagem"
                description="Marcas de selagem do instrumento, incluindo a Marca de Reparo do Inmetro quando aplicável."
              />
              <DetailsList className="mt-4">
                {seals.map((seal) => (
                  <DetailsItem key={seal.label} label={seal.label} mono>
                    {seal.value}
                  </DetailsItem>
                ))}
              </DetailsList>
              {order.inmetroRepairMarkNotes?.trim() ? (
                <p className="mt-3 text-xs text-muted-foreground text-pretty">
                  {order.inmetroRepairMarkNotes}
                </p>
              ) : null}
            </Panel>
          ) : null}

          {order.warrantyTerms?.trim() ? (
            <Panel className="p-5">
              <PanelHeader title="Garantia do serviço" />
              <div className="mt-3">
                <TextBlock label="Termos" value={order.warrantyTerms} />
              </div>
            </Panel>
          ) : null}

          {timeline.length > 0 ? (
            <Panel className="p-5">
              <h2 className="mb-4 text-sm font-semibold">Andamento</h2>
              <Timeline items={timeline} />
            </Panel>
          ) : null}
        </div>

        {/* Rail — the instrument, money and documents */}
        <aside className="flex min-w-0 flex-col gap-6">
          <DetailsSection title="Instrumento recebido">
            <DetailsList>
              <DetailsItem label="Instrumento">
                {order.assetSnapshot?.assetName || null}
              </DetailsItem>
              <DetailsItem label="Tipo">
                {order.assetSnapshot?.assetType || null}
              </DetailsItem>
              <DetailsItem label="Fabricante">
                {order.assetSnapshot?.manufacturer || null}
              </DetailsItem>
              <DetailsItem label="Modelo">
                {order.assetSnapshot?.model || null}
              </DetailsItem>
              <DetailsItem label="Nº de série" mono>
                {order.assetSnapshot?.serialNumber || null}
              </DetailsItem>
              <DetailsItem label="Patrimônio" mono>
                {order.assetSnapshot?.patrimonyNumber || null}
              </DetailsItem>
            </DetailsList>
          </DetailsSection>

          <FinancialSummaryCard
            summary={financialSummaryQuery.data}
            isError={financialSummaryQuery.isError}
            onRetry={() => void financialSummaryQuery.refetch()}
            retrying={financialSummaryQuery.isFetching}
          />

          <DetailsSection title="Comprovantes">
            {hasDocuments ? (
              <ul className="divide-y rounded-xl border bg-card shadow-xs/5">
                {order.intakeDocuments?.map((doc) => (
                  <DocRow
                    key={`intake-${doc.id}`}
                    label={`Entrada ${doc.documentNumber}`}
                    ready={Boolean(doc.pdfR2Key)}
                  />
                ))}
                {order.deliveryDocuments?.map((doc) => (
                  <DocRow
                    key={`delivery-${doc.id}`}
                    label={`Entrega ${doc.documentNumber}`}
                    ready={Boolean(doc.pdfR2Key)}
                  />
                ))}
              </ul>
            ) : (
              <p className="rounded-xl border bg-card px-3.5 py-3 text-sm text-muted-foreground shadow-xs/5">
                Nenhum comprovante emitido ainda.
              </p>
            )}
          </DetailsSection>

          {order.certificateLinks && order.certificateLinks.length > 0 ? (
            <DetailsSection title="Certificados">
              <ul className="divide-y rounded-xl border bg-card shadow-xs/5">
                {order.certificateLinks.map((link) => (
                  <li key={link.id}>
                    <Link
                      to="/certificates/$id"
                      params={{
                        id: link.jobId || String(link.certificateJobId),
                      }}
                      className="group flex min-h-11 items-center gap-3 px-3.5 py-2.5 outline-none hover:bg-accent/48 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                    >
                      <HugeiconsIcon
                        icon={CalibrationCertificateIcon}
                        aria-hidden
                        className="size-4 shrink-0 text-muted-foreground"
                      />
                      <span className="min-w-0 flex-1 truncate font-mono text-sm">
                        {link.jobId || `Certificado ${link.certificateJobId}`}
                      </span>
                      <HugeiconsIcon
                        icon={ArrowRight01Icon}
                        aria-hidden
                        className="size-4 shrink-0 text-muted-foreground/60"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            </DetailsSection>
          ) : null}
        </aside>
      </div>
    </PortalPage>
  );
}

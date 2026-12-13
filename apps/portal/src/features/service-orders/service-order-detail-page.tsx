import { i18n } from "@lingui/core";
import type { MessageDescriptor } from "@lingui/core";
import { msg, t } from "@lingui/core/macro";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { ChevronRightIcon } from "lucide-react";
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
import { PageHeader } from "@calibra-facil/ui/page-header";
import { Skeleton } from "@calibra-facil/ui/skeleton";
import type { SignalTone } from "@calibra-facil/shared/status-vocabulary";
import type { PortalServiceOrderDetail } from "@calibra-facil/contracts/portal-client";
import { formatInstant, formatMoney } from "@calibra-facil/shared/format";
import { PortalPage } from "@/components/portal-page";
import {
  QueryErrorAlert,
  RefetchErrorAlert,
} from "@/components/query-error-alert";
import { StatusPill } from "@/components/status-pill";
import { Timeline, type TimelineItem } from "@/components/timeline";
import { isPortalNotFound } from "@/lib/api-fetch";
import { isMidJobQuote } from "@/lib/status-labels";
import {
  midJobQuoteSummary,
  serviceOrderStages,
  serviceOrderSummary,
} from "@/features/requests/order-stages";
import { OrderStatusCard } from "@/features/requests/order-status-card";
import { FinancialSummaryCard } from "./financial-summary-card";
import { itemTypeLabel } from "./quote-lib";
import {
  useServiceOrderDetail,
  useServiceOrderFinancialSummary,
} from "./queries";

type ExecutionItem = NonNullable<
  NonNullable<PortalServiceOrderDetail["execution"]>["items"]
>[number];

const RESULT_META: Record<
  string,
  { label: MessageDescriptor; tone: SignalTone }
> = {
  repaired: { label: msg`Reparado`, tone: "ok" },
  not_repaired: { label: msg`Não reparado`, tone: "critical" },
  condemned: { label: msg`Condenado`, tone: "critical" },
  returned_without_service: {
    label: msg`Devolvido sem serviço`,
    tone: "neutral",
  },
  sent_to_third_party: { label: msg`Enviado a terceiros`, tone: "warning" },
};

/** The order's events the customer sees, in their words; anything else is left out. */
const EVENT_LABEL: Record<string, MessageDescriptor> = {
  "service_order.created": msg`Ordem de serviço aberta`,
  "service_order.technician_assigned": msg`Técnico designado`,
  "service_order.intake_document_issued": msg`Comprovante de entrada emitido`,
  "service_order.evaluation_started": msg`Avaliação iniciada`,
  "service_order.evaluation_completed": msg`Avaliação concluída`,
  // No "service_order.quote_created": a quote drafted at the lab is internal
  // until it is sent.
  "service_order.quote_sent": msg`Orçamento enviado para aprovação`,
  "service_order.quote_approved_by_client": msg`Orçamento aprovado por você`,
  "service_order.quote_approved_manually": msg`Orçamento aprovado`,
  "service_order.quote_rejected_by_client": msg`Orçamento recusado por você`,
  "service_order.quote_rejected_manually": msg`Orçamento recusado`,
  "service_order.repair_started": msg`Reparo iniciado`,
  "service_order.repair_finished": msg`Reparo concluído`,
  "service_order.repair_mark_updated": msg`Marca de Reparo atualizada`,
  "service_order.ready_for_pickup": msg`Pronta para retirada`,
  "service_order.delivered": msg`Entregue`,
  "service_order.closed": msg`Encerrada`,
  "service_order.reopened": msg`Reaberta`,
  "service_order.canceled": msg`Cancelada`,
  "service_order.certificate_linked": msg`Certificado vinculado`,
  "service_order.delivery_document_issued": msg`Comprovante de entrega emitido`,
};

const QUOTE_STATE_LABEL: Record<
  string,
  { label: MessageDescriptor; tone: SignalTone }
> = {
  sent: { label: msg`Aguardando sua aprovação`, tone: "warning" },
  approved: { label: msg`Aprovado`, tone: "ok" },
  rejected: { label: msg`Recusado`, tone: "critical" },
};

/**
 * A paragraph of free text under its label. Without a label (the section's
 * own title already names it: "Diagnóstico", "Serviço realizado") the text
 * stands alone instead of repeating the heading.
 */
function TextBlock({
  label,
  value,
}: {
  label?: string;
  value?: string | null;
}) {
  if (!value?.trim()) return null;
  return (
    <div>
      {label ? (
        <h3 className="mb-1 text-xs font-medium text-muted-foreground">
          {label}
        </h3>
      ) : null}
      <p className="text-sm whitespace-pre-wrap text-pretty">{value}</p>
    </div>
  );
}

/** A flat section of the page: a heading and its content, no card around it. */
function Section({
  title,
  meta,
  action,
  children,
}: {
  title: string;
  meta?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
          <h2 className="text-sm font-semibold">{title}</h2>
          {meta ? (
            <span className="text-xs text-muted-foreground tabular-nums">
              {meta}
            </span>
          ) : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function LineItem({
  item,
  currency,
}: {
  item: ExecutionItem;
  /** ISO 4217 code of the order's money; BRL when absent. */
  currency: string | undefined;
}) {
  return (
    <div className="flex items-start justify-between gap-3 py-2">
      <div className="min-w-0">
        <p className="text-sm text-pretty">{item.description}</p>
        <p className="text-xs text-muted-foreground">
          {itemTypeLabel(item.type)}
          {" · "}
          <span className="tabular-nums">
            {t`${{ quantity: item.quantity }} ${{ unit: item.unit }} × ${{ amount: formatMoney(item.unitPriceCents, currency) }}`}
          </span>
        </p>
      </div>
      <span className="shrink-0 text-sm font-medium tabular-nums">
        {formatMoney(item.totalPriceCents, currency)}
      </span>
    </div>
  );
}

function DocRow({ label, ready }: { label: string; ready: boolean }) {
  return (
    <li className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm">
      <span className="truncate">{label}</span>
      <StatusPill tone={ready ? "ok" : "neutral"}>
        {ready ? t`Disponível` : t`Processando`}
      </StatusPill>
    </li>
  );
}

function certificateId(link: {
  jobId?: string | null;
  certificateJobId: number;
}) {
  return link.jobId || String(link.certificateJobId);
}

/**
 * One service order, one focus: the status card says where it stands in the
 * customer's words and what to do next (answer the quote, download the
 * certificate, pick the instrument up). The story below (diagnosis, repair,
 * how it arrived) and the rail (instrument, money, documents) are read-only;
 * the history is the last section.
 */
export function ServiceOrderDetailPage({ id }: { id: string }) {
  const orderQuery = useServiceOrderDetail(id);
  const financialSummaryQuery = useServiceOrderFinancialSummary(id);
  const order = orderQuery.data;

  if (orderQuery.isLoading) {
    return (
      <PortalPage aria-busy="true">
        <div className="flex flex-col gap-3">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-8 w-64" />
        </div>
        <Skeleton className="h-44 w-full rounded-2xl" />
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <Skeleton className="h-64 w-full rounded-2xl" />
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      </PortalPage>
    );
  }

  // Full-page error only when there is nothing to show: a failed background
  // refetch keeps the loaded order and says so inline.
  if (orderQuery.error && !order && !isPortalNotFound(orderQuery.error)) {
    return (
      <PortalPage>
        <QueryErrorAlert
          title={t`Não foi possível carregar a ordem de serviço`}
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
          title={t`Ordem de serviço não encontrada`}
          description={t`Esta ordem de serviço não existe ou não está disponível para o seu acesso.`}
          actions={
            <Button
              variant="outline"
              render={<Link to="/requests" search={{ tipo: "os" }} />}
            >{t`Ver pedidos`}</Button>
          }
        />
      </PortalPage>
    );
  }

  const latestQuote = order.quotes?.[0];
  const latestEvaluation = order.evaluations?.[0];
  const execution = order.execution;
  const quoteWaiting = latestQuote?.status === "sent";
  const certificates = order.certificateLinks ?? [];
  // A quote sent on an order already under way does not hold the service:
  // only what it covers waits (the quote page says the same).
  const summary = !quoteWaiting
    ? serviceOrderSummary(order.status)
    : isMidJobQuote(order.status)
      ? midJobQuoteSummary()
      : serviceOrderSummary("awaiting_quote_approval");
  const stages = serviceOrderStages(order.status, {
    withQuote: (order.quotes?.length ?? 0) > 0,
  });

  const seals = [
    {
      label: t`Marca de selagem retirada`,
      value: order.removedSealingMarkNumber,
    },
    {
      label: t`Marca de selagem aposta`,
      value: order.affixedSealingMarkNumber,
    },
    { label: t`Marca de Reparo`, value: order.inmetroRepairMarkNumber },
  ].filter((seal) => seal.value?.trim());

  const activity: Array<TimelineItem> = [...(order.events ?? [])]
    .filter((event) => EVENT_LABEL[event.eventType])
    .sort(
      (a, b) =>
        Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id - a.id,
    )
    .map((event) => ({
      title: i18n._(EVENT_LABEL[event.eventType]),
      meta: formatInstant(event.createdAt, "date-time-medium"),
      tone: "neutral",
      state: "done",
    }));

  const hasDocuments =
    (order.intakeDocuments?.length ?? 0) > 0 ||
    (order.deliveryDocuments?.length ?? 0) > 0;
  const hasIntakeNotes = [
    order.claimedDefect,
    order.intakeCondition,
    order.accessories,
    order.clientVisibleNotes,
  ].some((value) => value?.trim());

  // The next step the customer takes, in place of an estimate the API does
  // not give: answer the quote, or (once ready) get the certificate.
  const ready = order.status === "ready_for_pickup";
  const delivered = order.status === "delivered" || order.status === "closed";
  const action: ReactNode = quoteWaiting ? (
    <Button render={<Link to="/service-orders/$id/quote" params={{ id }} />}>
      {t`Revisar orçamento`}
      <ChevronRightIcon />
    </Button>
  ) : ready || delivered ? (
    <>
      {certificates.map((link, index) => (
        <Button
          key={link.id}
          variant={index === 0 && ready ? "default" : "outline"}
          render={
            <Link to="/certificates/$id" params={{ id: certificateId(link) }} />
          }
        >
          <CalibrationCertificateIcon />
          {certificates.length === 1
            ? t`Ver certificado`
            : t`Certificado ${{ jobId: link.jobId ?? link.certificateJobId }}`}
        </Button>
      ))}
      {ready ? (
        <p className="text-sm text-muted-foreground">
          {order.readyAt
            ? t`Retire o instrumento no laboratório; está pronto desde ${{ date: formatInstant(order.readyAt, "date") }}.`
            : t`Retire o instrumento no laboratório.`}
        </p>
      ) : order.deliveredAt ? (
        <p className="text-sm text-muted-foreground">
          {order.deliveredToName
            ? t`Entregue em ${{ date: formatInstant(order.deliveredAt, "date") }} a ${{ name: order.deliveredToName }}.`
            : t`Entregue em ${{ date: formatInstant(order.deliveredAt, "date") }}.`}
        </p>
      ) : null}
    </>
  ) : null;

  return (
    <PortalPage>
      <PageHeader
        back={{
          label: t`Pedidos`,
          render: <Link to="/requests" search={{ tipo: "os" }} />,
        }}
        title={<span className="font-mono">{order.serviceOrderNumber}</span>}
        meta={[
          ...(order.assetSnapshot?.assetName
            ? [{ id: "asset", label: order.assetSnapshot.assetName }]
            : []),
          {
            id: "opened",
            label: t`Entrada em ${{ date: formatInstant(order.openedAt, "date") }}`,
          },
          ...(order.warrantyUntil
            ? [
                {
                  id: "warranty",
                  label: t`Garantia até ${{ date: formatInstant(order.warrantyUntil, "date") }}`,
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

      <OrderStatusCard
        summary={summary}
        stages={stages}
        trackLabel={t`Etapas da ordem de serviço`}
        action={action}
      />

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="flex min-w-0 flex-col gap-8">
          {latestQuote && !quoteWaiting ? (
            <Section
              title={t`Orçamento`}
              meta={
                <span className="font-mono">{latestQuote.quoteNumber}</span>
              }
              action={
                <Button
                  variant="ghost"
                  size="sm"
                  render={
                    <Link to="/service-orders/$id/quote" params={{ id }} />
                  }
                >
                  {t`Ver orçamento`}
                  <ChevronRightIcon />
                </Button>
              }
            >
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <span className="text-base font-semibold tabular-nums">
                  {formatMoney(latestQuote.totalCents, order.currency)}
                </span>
                {QUOTE_STATE_LABEL[latestQuote.status] ? (
                  <StatusPill tone={QUOTE_STATE_LABEL[latestQuote.status].tone}>
                    {i18n._(QUOTE_STATE_LABEL[latestQuote.status].label)}
                  </StatusPill>
                ) : null}
              </p>
            </Section>
          ) : null}

          {latestEvaluation ? (
            <Section
              title={t`Diagnóstico`}
              meta={
                latestEvaluation.evaluatedAt
                  ? t`Avaliado em ${{ date: formatInstant(latestEvaluation.evaluatedAt, "date-medium") }}`
                  : undefined
              }
            >
              <TextBlock value={latestEvaluation.diagnosis} />
              <TextBlock
                label={t`Problemas detectados`}
                value={latestEvaluation.detectedIssues}
              />
              <TextBlock
                label={t`Observações`}
                value={latestEvaluation.clientVisibleNotes}
              />
            </Section>
          ) : null}

          {execution ? (
            <Section
              title={t`Serviço realizado`}
              meta={
                execution.finishedAt
                  ? t`Concluído em ${{ date: formatInstant(execution.finishedAt, "date-medium") }}`
                  : execution.startedAt
                    ? t`Iniciado em ${{ date: formatInstant(execution.startedAt, "date-medium") }}`
                    : undefined
              }
              action={
                execution.result && RESULT_META[execution.result] ? (
                  <StatusPill tone={RESULT_META[execution.result].tone}>
                    {i18n._(RESULT_META[execution.result].label)}
                  </StatusPill>
                ) : null
              }
            >
              <TextBlock value={execution.servicePerformed} />
              <TextBlock
                label={t`Peças utilizadas`}
                value={execution.partsUsedSummary}
              />
              <TextBlock
                label={t`Notas técnicas`}
                value={execution.technicalNotes}
              />
              {execution.items && execution.items.length > 0 ? (
                <div className="divide-y">
                  {execution.items.map((item) => (
                    <LineItem
                      key={item.id}
                      item={item}
                      currency={order.currency}
                    />
                  ))}
                </div>
              ) : null}
              {execution.calibrationRequiredAfterRepair ? (
                <Alert variant="info">
                  <AlertDescription>{t`Recalibração recomendada após o reparo.`}</AlertDescription>
                </Alert>
              ) : null}
            </Section>
          ) : null}

          {hasIntakeNotes ? (
            <Section title={t`Como o instrumento chegou`}>
              <TextBlock
                label={t`Defeito informado`}
                value={order.claimedDefect}
              />
              <TextBlock
                label={t`Condição aparente`}
                value={order.intakeCondition}
              />
              <TextBlock label={t`Acessórios`} value={order.accessories} />
              <TextBlock
                label={t`Observações`}
                value={order.clientVisibleNotes}
              />
            </Section>
          ) : null}

          {seals.length > 0 ? (
            <Section title={t`Marcas de Reparo e de Selagem`}>
              <DetailsList>
                {seals.map((seal) => (
                  <DetailsItem key={seal.label} label={seal.label} mono>
                    {seal.value}
                  </DetailsItem>
                ))}
              </DetailsList>
              {order.inmetroRepairMarkNotes?.trim() ? (
                <p className="text-xs text-muted-foreground text-pretty">
                  {order.inmetroRepairMarkNotes}
                </p>
              ) : null}
            </Section>
          ) : null}

          {order.warrantyTerms?.trim() ? (
            <Section title={t`Garantia do serviço`}>
              <p className="text-sm whitespace-pre-wrap text-pretty">
                {order.warrantyTerms}
              </p>
            </Section>
          ) : null}

          {activity.length > 0 ? (
            <Section title={t`Atividade`}>
              <Timeline items={activity} />
            </Section>
          ) : null}
        </div>

        <aside className="flex min-w-0 flex-col gap-6">
          <DetailsSection title={t`Instrumento recebido`}>
            <DetailsList>
              <DetailsItem label={t`Tipo`}>
                {order.assetSnapshot?.assetType || null}
              </DetailsItem>
              <DetailsItem label={t`Fabricante`}>
                {order.assetSnapshot?.manufacturer || null}
              </DetailsItem>
              <DetailsItem label={t`Modelo`}>
                {order.assetSnapshot?.model || null}
              </DetailsItem>
              <DetailsItem label={t`Nº de série`} mono>
                {order.assetSnapshot?.serialNumber || null}
              </DetailsItem>
              <DetailsItem label={t`Patrimônio`} mono>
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

          <DetailsSection title={t`Comprovantes`}>
            {hasDocuments ? (
              <ul className="divide-y rounded-xl border bg-card shadow-xs/5">
                {order.intakeDocuments?.map((doc) => (
                  <DocRow
                    key={`intake-${doc.id}`}
                    label={t`Entrada ${{ documentNumber: doc.documentNumber }}`}
                    ready={Boolean(doc.pdfR2Key)}
                  />
                ))}
                {order.deliveryDocuments?.map((doc) => (
                  <DocRow
                    key={`delivery-${doc.id}`}
                    label={t`Entrega ${{ documentNumber: doc.documentNumber }}`}
                    ready={Boolean(doc.pdfR2Key)}
                  />
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">{t`Nenhum comprovante emitido ainda.`}</p>
            )}
          </DetailsSection>

          {certificates.length > 0 && !(ready || delivered) ? (
            <DetailsSection title={t`Certificados`}>
              <ul className="divide-y rounded-xl border bg-card shadow-xs/5">
                {certificates.map((link) => (
                  <li key={link.id}>
                    <Link
                      to="/certificates/$id"
                      params={{ id: certificateId(link) }}
                      className="group flex min-h-11 items-center gap-3 px-3.5 py-2.5 outline-none hover:bg-accent/48 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                    >
                      <CalibrationCertificateIcon
                        aria-hidden
                        className="size-4 shrink-0 text-muted-foreground"
                      />
                      <span className="min-w-0 flex-1 truncate font-mono text-sm">
                        {link.jobId ||
                          t`Certificado ${{ certificateJobId: link.certificateJobId }}`}
                      </span>
                      <ChevronRightIcon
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

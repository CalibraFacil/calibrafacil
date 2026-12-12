import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { CircleCheckIcon, InfoIcon } from "lucide-react";
import { ServiceOrderIcon } from "@calibra-facil/ui/metrology-icons";
import { Alert, AlertDescription, AlertTitle } from "@calibra-facil/ui/alert";
import { Button } from "@calibra-facil/ui/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardPanel,
  CardTitle,
} from "@calibra-facil/ui/card";
import { EmptyState } from "@calibra-facil/ui/empty";
import { PageHeader } from "@calibra-facil/ui/page-header";
import { Skeleton } from "@calibra-facil/ui/skeleton";
import { StatusBadge } from "@calibra-facil/ui/status-badge";
import {
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@calibra-facil/ui/table";
import { TableFrame } from "@calibra-facil/ui/table-frame";
import { toast } from "@calibra-facil/ui/toast-facade";
import type { PortalServiceOrderDetail } from "@calibra-facil/contracts/portal-client";
import { formatInstant, formatMoneyBRL } from "@calibra-facil/shared/format";
import type { SignalTone } from "@calibra-facil/shared/status-vocabulary";
import { PortalPage } from "@/components/portal-page";
import {
  QueryErrorAlert,
  RefetchErrorAlert,
} from "@/components/query-error-alert";
import { isPortalNotFound } from "@/lib/api-fetch";
import { isMidJobQuote } from "@/lib/status-labels";
import {
  isQuoteExpired,
  QUOTE_DECISION_ERROR,
  QUOTE_EXPIRED_NOTE,
} from "./quote-decision-messages";
import { QuoteAcknowledgement } from "./quote-acknowledgement";
import { QuoteRejectDialog } from "./quote-reject-dialog";
import {
  useApproveQuote,
  useRejectQuote,
  useServiceOrderDetail,
} from "./queries";
import { ITEM_TYPE_LABEL, quoteDecisionEvent, quoteSentAt } from "./quote-lib";

type Quote = NonNullable<PortalServiceOrderDetail["quotes"]>[number];

/**
 * The quote as a document the customer signs off (Inspora C2): itemized
 * lines, the total and validity, who issued it and where the customer's side
 * stands, the consequence of approving said before the button, and an
 * explicit acknowledgement that unlocks "Aprovar orçamento de R$ …".
 *
 * Both answers go through the existing portal commands (approve / reject the
 * quote). Nothing is optimistic: the buttons spin until the server answered
 * and the order was read again, and the decided state shown afterwards is the
 * server's (the quote's status and the order's event time), never the click.
 * A refusal needs a reason here.
 */
export function QuoteApprovalPage({ id }: { id: string }) {
  const orderQuery = useServiceOrderDetail(id);
  const [acknowledged, setAcknowledged] = useState(false);
  const [approveError, setApproveError] = useState<string | null>(null);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [rejectError, setRejectError] = useState<string | null>(null);

  const approveMutation = useApproveQuote(id, {
    onSuccess: () => {
      setApproveError(null);
      toast.success("Orçamento aprovado", {
        description: "O laboratório foi avisado e segue com o serviço.",
      });
    },
    onError: () => {
      setApproveError(QUOTE_DECISION_ERROR.approved);
      toast.error(QUOTE_DECISION_ERROR.approved);
    },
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
      <PortalPage size="narrow" aria-busy="true">
        <div className="flex flex-col gap-3">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-8 w-64" />
        </div>
        <Skeleton className="h-96 w-full rounded-2xl" />
      </PortalPage>
    );
  }

  if (orderQuery.error && !order && !isPortalNotFound(orderQuery.error)) {
    return (
      <PortalPage size="narrow">
        <QueryErrorAlert
          title="Não foi possível carregar o orçamento"
          onRetry={() => void orderQuery.refetch()}
          retrying={orderQuery.isFetching}
        />
      </PortalPage>
    );
  }

  const quote = order?.quotes?.[0];
  if (!order || !quote) {
    return (
      <PortalPage size="narrow">
        <EmptyState
          icon={ServiceOrderIcon}
          titleAs="h2"
          title="Orçamento não encontrado"
          description="Esta ordem de serviço não tem orçamento disponível para o seu acesso."
          actions={
            <Button variant="outline" render={<Link to="/requests" />}>
              Ver pedidos
            </Button>
          }
        />
      </PortalPage>
    );
  }

  const deciding = approveMutation.isPending || rejectMutation.isPending;
  const canAnswer = quote.status === "sent";
  // A failed refresh may be hiding a withdrawn or replaced quote: decide on
  // current information only.
  const stale = Boolean(orderQuery.error);
  const sentAt = quoteSentAt(order.events);
  const decision = quoteDecisionEvent(order.events, quote.status);
  const midJob = isMidJobQuote(order.status);
  const total = formatMoneyBRL(quote.totalCents);

  return (
    <PortalPage size="narrow">
      <PageHeader
        back={{
          label: order.serviceOrderNumber,
          render: <Link to="/service-orders/$id" params={{ id }} />,
        }}
        title={
          <>
            Orçamento <span className="font-mono">{quote.quoteNumber}</span>
          </>
        }
        titleAdornment={<QuoteStatusBadge status={quote.status} />}
        meta={[
          ...(order.assetSnapshot?.assetName
            ? [{ id: "asset", label: order.assetSnapshot.assetName }]
            : []),
          ...(quote.version > 1
            ? [{ id: "version", label: `Versão ${quote.version}` }]
            : []),
        ]}
      />
      {orderQuery.error ? (
        <RefetchErrorAlert
          onRetry={() => void orderQuery.refetch()}
          retrying={orderQuery.isFetching}
        />
      ) : null}

      {!canAnswer &&
      (quote.status === "approved" || quote.status === "rejected") ? (
        <DecidedCard quote={quote} decidedAt={decision} orderId={id} />
      ) : null}

      <Card render={<section aria-labelledby="quote-items-title" />}>
        <CardHeader>
          <CardTitle id="quote-items-title" render={<h2 />}>
            Itens do orçamento
          </CardTitle>
          <CardDescription>
            {quote.validUntil
              ? `Válido até ${formatInstant(quote.validUntil, "date")}`
              : "Sem data de validade informada"}
          </CardDescription>
        </CardHeader>
        <CardPanel className="flex flex-col gap-4">
          {quote.validUntil && isQuoteExpired(quote.validUntil) ? (
            <p className="text-sm text-warning-foreground text-pretty">
              {QUOTE_EXPIRED_NOTE}
            </p>
          ) : null}
          <QuoteItemsTable quote={quote} />
          {quote.clientMessage?.trim() ? (
            <div className="flex flex-col gap-1">
              <h3 className="text-xs font-medium text-muted-foreground">
                Mensagem do laboratório
              </h3>
              <p className="text-sm whitespace-pre-wrap text-pretty">
                {quote.clientMessage}
              </p>
            </div>
          ) : null}
          {quote.warrantyTerms?.trim() ? (
            <div className="flex flex-col gap-1">
              <h3 className="text-xs font-medium text-muted-foreground">
                Garantia
              </h3>
              <p className="text-sm whitespace-pre-wrap text-pretty">
                {quote.warrantyTerms}
              </p>
            </div>
          ) : null}
          <dl className="grid gap-x-6 gap-y-3 border-t pt-4 sm:grid-cols-2">
            <div className="flex flex-col gap-0.5">
              <dt className="text-xs text-muted-foreground">Laboratório</dt>
              <dd className="text-sm">
                {sentAt
                  ? `Enviado em ${formatInstant(sentAt, "date-time-medium")}`
                  : "Enviado"}
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-xs text-muted-foreground">Você</dt>
              <dd className="text-sm">
                {quote.status === "approved"
                  ? decision
                    ? `Aprovado em ${formatInstant(decision, "date-time-medium")}`
                    : "Aprovado"
                  : quote.status === "rejected"
                    ? decision
                      ? `Recusado em ${formatInstant(decision, "date-time-medium")}`
                      : "Recusado"
                    : "Pendente"}
              </dd>
            </div>
          </dl>
        </CardPanel>
      </Card>

      {canAnswer ? (
        <Card render={<section aria-labelledby="quote-decision-title" />}>
          <CardHeader>
            <CardTitle id="quote-decision-title" render={<h2 />}>
              Sua decisão
            </CardTitle>
          </CardHeader>
          <CardPanel className="flex flex-col gap-4">
            <Alert variant="warning">
              <InfoIcon />
              <AlertTitle>O que a aprovação autoriza</AlertTitle>
              <AlertDescription>
                {midJob
                  ? `Ao aprovar, você autoriza o laboratório a acrescentar ao serviço em andamento o que este orçamento cobre, no valor de ${total}.`
                  : `Ao aprovar, você autoriza o laboratório a executar o serviço orçado, no valor de ${total}. Se recusar, o serviço orçado não é feito.`}
              </AlertDescription>
            </Alert>
            <QuoteAcknowledgement
              checked={acknowledged}
              onCheckedChange={setAcknowledged}
              disabled={deciding}
              total={total}
            />
            {stale ? (
              <p role="status" className="text-sm text-muted-foreground">
                Tente atualizar antes de decidir: o orçamento mostrado pode
                estar desatualizado.
              </p>
            ) : null}
            {approveError ? (
              <p role="alert" className="text-sm text-destructive-foreground">
                {approveError}
              </p>
            ) : null}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                variant="outline"
                onClick={() => {
                  setRejectError(null);
                  setRejectOpen(true);
                }}
                disabled={deciding || stale}
              >
                Recusar
              </Button>
              <Button
                onClick={() =>
                  approveMutation.mutate({
                    quoteId: quote.id,
                    acceptedTerms: acknowledged,
                  })
                }
                loading={approveMutation.isPending}
                disabled={!acknowledged || rejectMutation.isPending || stale}
              >
                <CircleCheckIcon />
                Aprovar orçamento de {total}
              </Button>
            </div>
          </CardPanel>
          <QuoteRejectDialog
            open={rejectOpen}
            onOpenChange={setRejectOpen}
            quoteNumber={quote.quoteNumber}
            reason={rejectionReason}
            onReasonChange={setRejectionReason}
            pending={rejectMutation.isPending}
            error={rejectError}
            midJob={midJob}
            reasonRequired
            onConfirm={() =>
              rejectMutation.mutate({
                quoteId: quote.id,
                rejectionReason: rejectionReason.trim(),
              })
            }
          />
        </Card>
      ) : null}
    </PortalPage>
  );
}

const QUOTE_STATUS: Record<string, { label: string; tone: SignalTone }> = {
  sent: { label: "Aguardando sua aprovação", tone: "warning" },
  approved: { label: "Aprovado", tone: "ok" },
  rejected: { label: "Recusado", tone: "critical" },
};

const QUOTE_STATUS_UNKNOWN: { label: string; tone: SignalTone } = {
  label: "Em preparação",
  tone: "neutral",
};

function QuoteStatusBadge({ status }: { status: string }) {
  const meta = QUOTE_STATUS[status] ?? QUOTE_STATUS_UNKNOWN;
  return <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>;
}

function QuoteItemsTable({ quote }: { quote: Quote }) {
  const items = quote.items ?? [];
  return (
    <TableFrame label="Itens do orçamento" density="rich">
      <TableHeader>
        <TableRow>
          <TableHead>Item</TableHead>
          <TableHead className="text-end">Qtd.</TableHead>
          <TableHead className="text-end max-sm:hidden">Unitário</TableHead>
          <TableHead className="text-end">Total</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.length === 0 ? (
          <TableRow>
            <TableCell colSpan={4} className="text-muted-foreground">
              O laboratório não detalhou os itens deste orçamento.
            </TableCell>
          </TableRow>
        ) : (
          items.map((item) => (
            <TableRow key={item.id}>
              <TableCell className="w-full max-w-0 min-w-40">
                <span className="block text-pretty">{item.description}</span>
                <span className="block text-xs text-muted-foreground">
                  {ITEM_TYPE_LABEL[item.type] ?? item.type}
                  {item.warrantyCovered ? " · coberto pela garantia" : ""}
                </span>
              </TableCell>
              <TableCell className="text-end whitespace-nowrap tabular-nums">
                {item.quantity} {item.unit}
              </TableCell>
              <TableCell className="text-end whitespace-nowrap tabular-nums max-sm:hidden">
                {formatMoneyBRL(item.unitPriceCents)}
              </TableCell>
              <TableCell className="text-end whitespace-nowrap tabular-nums">
                {formatMoneyBRL(item.totalPriceCents)}
              </TableCell>
            </TableRow>
          ))
        )}
      </TableBody>
      <TableFooter>
        <TableRow>
          <TableCell className="font-medium">Total</TableCell>
          <TableCell className="max-sm:hidden" />
          <TableCell />
          <TableCell className="text-end text-base font-semibold whitespace-nowrap tabular-nums">
            {formatMoneyBRL(quote.totalCents)}
          </TableCell>
        </TableRow>
      </TableFooter>
    </TableFrame>
  );
}

/** After the answer: the server's state, with the time the order recorded it. */
function DecidedCard({
  quote,
  decidedAt,
  orderId,
}: {
  quote: Quote;
  decidedAt: string | null;
  orderId: string;
}) {
  const approved = quote.status === "approved";
  return (
    <Card>
      <CardPanel className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-foreground">
            {approved ? (
              <CircleCheckIcon aria-hidden className="size-4.5" />
            ) : (
              <InfoIcon aria-hidden className="size-4.5" />
            )}
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold">
              Orçamento <span className="font-mono">{quote.quoteNumber}</span>{" "}
              {approved ? "aprovado" : "recusado"}
            </h2>
            <p className="text-sm text-muted-foreground">
              {decidedAt
                ? `Registrado em ${formatInstant(decidedAt, "date-time-medium")}.`
                : "Registrado pelo laboratório."}{" "}
              {approved
                ? "O laboratório segue com o serviço."
                : "O serviço orçado não vai ser feito."}
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          render={<Link to="/service-orders/$id" params={{ id: orderId }} />}
        >
          Voltar ao pedido
        </Button>
      </CardPanel>
    </Card>
  );
}

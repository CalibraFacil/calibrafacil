import { i18n } from "@lingui/core";
import type { MessageDescriptor } from "@lingui/core";
import { msg, t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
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
import { formatInstant, formatMoney } from "@calibra-facil/shared/format";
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
import { itemTypeLabel, quoteDecisionEvent, quoteSentAt } from "./quote-lib";
import {
  approvalQuestion,
  approvedCentsOf,
  hasOptionals,
  optionalTag,
  QuoteOptionalsChoice,
} from "./quote-optionals";

type Quote = NonNullable<PortalServiceOrderDetail["quotes"]>[number];

export function QuoteApprovalPage({ id }: { id: string }) {
  const orderQuery = useServiceOrderDetail(id);
  const [acknowledged, setAcknowledged] = useState(false);
  const [chosenOptionals, setChosenOptionals] = useState<number[]>([]);
  const [approveError, setApproveError] = useState<string | null>(null);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [rejectError, setRejectError] = useState<string | null>(null);

  const approveMutation = useApproveQuote(id, {
    onSuccess: () => {
      setApproveError(null);
      toast.success(t`Orçamento aprovado`, {
        description: t`O laboratório foi avisado e segue com o serviço.`,
      });
    },
    onError: () => {
      setApproveError(i18n._(QUOTE_DECISION_ERROR.approved));
      toast.error(i18n._(QUOTE_DECISION_ERROR.approved));
    },
  });
  const rejectMutation = useRejectQuote(id, {
    onSuccess: () => {
      setRejectOpen(false);
      setRejectionReason("");
      setRejectError(null);
      toast.success(t`Orçamento recusado`, {
        description: t`O laboratório foi avisado.`,
      });
    },
    onError: () => setRejectError(i18n._(QUOTE_DECISION_ERROR.rejected)),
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
          title={t`Não foi possível carregar o orçamento`}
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
          title={t`Orçamento não encontrado`}
          description={t`Esta ordem de serviço não tem orçamento disponível para o seu acesso.`}
          actions={
            <Button
              variant="outline"
              render={<Link to="/requests" />}
            >{t`Ver pedidos`}</Button>
          }
        />
      </PortalPage>
    );
  }

  const deciding = approveMutation.isPending || rejectMutation.isPending;
  const canAnswer = quote.status === "sent";
  const stale = Boolean(orderQuery.error);
  const sentAt = quoteSentAt(order.events);
  const decision = quoteDecisionEvent(order.events, quote.status);
  const midJob = isMidJobQuote(order.status);
  const quoteItems = quote.items ?? [];
  const offersOptionals = hasOptionals(quoteItems);
  const total = formatMoney(
    approvedCentsOf(quote, quoteItems, chosenOptionals),
    order.currency,
  );
  const chosenItems = quoteItems.filter((item) =>
    chosenOptionals.includes(item.id),
  );
  const quoteNumber = quote.quoteNumber;

  return (
    <PortalPage size="narrow">
      <PageHeader
        back={{
          label: order.serviceOrderNumber,
          render: <Link to="/service-orders/$id" params={{ id }} />,
        }}
        title={
          <>
            <Trans>
              Orçamento <span className="font-mono">{quoteNumber}</span>
            </Trans>
          </>
        }
        titleAdornment={<QuoteStatusBadge status={quote.status} />}
        meta={[
          ...(order.assetSnapshot?.assetName
            ? [{ id: "asset", label: order.assetSnapshot.assetName }]
            : []),
          ...(quote.version > 1
            ? [
                {
                  id: "version",
                  label: t`Versão ${{ version: quote.version }}`,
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

      {!canAnswer &&
      (quote.status === "approved" || quote.status === "rejected") ? (
        <DecidedCard quote={quote} decidedAt={decision} orderId={id} />
      ) : null}

      <Card render={<section aria-labelledby="quote-items-title" />}>
        <CardHeader>
          <CardTitle
            id="quote-items-title"
            render={<h2 />}
          >{t`Itens do orçamento`}</CardTitle>
          <CardDescription>
            {quote.validUntil
              ? t`Válido até ${{ date: formatInstant(quote.validUntil, "date") }}`
              : t`Sem data de validade informada`}
          </CardDescription>
        </CardHeader>
        <CardPanel className="flex flex-col gap-4">
          {quote.validUntil && isQuoteExpired(quote.validUntil) ? (
            <p className="text-sm text-warning-foreground text-pretty">
              {i18n._(QUOTE_EXPIRED_NOTE)}
            </p>
          ) : null}
          <QuoteItemsTable quote={quote} currency={order.currency} />
          {quote.clientMessage?.trim() ? (
            <div className="flex flex-col gap-1">
              <h3 className="text-xs font-medium text-muted-foreground">{t`Mensagem do laboratório`}</h3>
              <p className="text-sm whitespace-pre-wrap text-pretty">
                {quote.clientMessage}
              </p>
            </div>
          ) : null}
          {quote.warrantyTerms?.trim() ? (
            <div className="flex flex-col gap-1">
              <h3 className="text-xs font-medium text-muted-foreground">{t`Garantia`}</h3>
              <p className="text-sm whitespace-pre-wrap text-pretty">
                {quote.warrantyTerms}
              </p>
            </div>
          ) : null}
          <dl className="grid gap-x-6 gap-y-3 border-t pt-4 sm:grid-cols-2">
            <div className="flex flex-col gap-0.5">
              <dt className="text-xs text-muted-foreground">{t`Laboratório`}</dt>
              <dd className="text-sm">
                {sentAt
                  ? t`Enviado em ${{ date: formatInstant(sentAt, "date-time-medium") }}`
                  : t`Enviado`}
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-xs text-muted-foreground">{t`Você`}</dt>
              <dd className="text-sm">
                {quote.status === "approved"
                  ? decision
                    ? t`Aprovado em ${{ date: formatInstant(decision, "date-time-medium") }}`
                    : t`Aprovado`
                  : quote.status === "rejected"
                    ? decision
                      ? t`Recusado em ${{ date: formatInstant(decision, "date-time-medium") }}`
                      : t`Recusado`
                    : t`Pendente`}
              </dd>
            </div>
          </dl>
        </CardPanel>
      </Card>

      {canAnswer ? (
        <Card render={<section aria-labelledby="quote-decision-title" />}>
          <CardHeader>
            <CardTitle
              id="quote-decision-title"
              render={<h2 />}
            >{t`Sua decisão`}</CardTitle>
          </CardHeader>
          <CardPanel className="flex flex-col gap-4">
            <Alert variant="warning">
              <InfoIcon />
              <AlertTitle>{t`O que a aprovação autoriza`}</AlertTitle>
              <AlertDescription>
                {midJob
                  ? t`Ao aprovar, você autoriza o laboratório a acrescentar ao serviço em andamento o que este orçamento cobre, no valor de ${total}.`
                  : t`Ao aprovar, você autoriza o laboratório a executar o serviço orçado, no valor de ${total}. Se recusar, o serviço orçado não é feito.`}
              </AlertDescription>
            </Alert>
            <QuoteOptionalsChoice
              items={quoteItems}
              quote={quote}
              chosen={chosenOptionals}
              onChosenChange={(next) => {
                setChosenOptionals(next);
                setAcknowledged(false);
              }}
              currency={order.currency}
              disabled={deciding}
            />
            <QuoteAcknowledgement
              checked={acknowledged}
              onCheckedChange={setAcknowledged}
              disabled={deciding}
              total={total}
            />
            {offersOptionals ? (
              <p className="text-sm text-pretty">
                {approvalQuestion(total, chosenItems)}
              </p>
            ) : null}
            {stale ? (
              <p
                role="status"
                className="text-sm text-muted-foreground"
              >{t`Tente atualizar antes de decidir: o orçamento mostrado pode estar desatualizado.`}</p>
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
              >{t`Recusar`}</Button>
              <Button
                onClick={() =>
                  approveMutation.mutate({
                    quoteId: quote.id,
                    acceptedTerms: acknowledged,
                    optionalItemIds: [...chosenOptionals].sort((a, b) => a - b),
                  })
                }
                loading={approveMutation.isPending}
                disabled={!acknowledged || rejectMutation.isPending || stale}
              >
                <CircleCheckIcon />
                {t`Aprovar orçamento de ${total}`}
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

const QUOTE_STATUS: Record<
  string,
  { label: MessageDescriptor; tone: SignalTone }
> = {
  sent: { label: msg`Aguardando sua aprovação`, tone: "warning" },
  approved: { label: msg`Aprovado`, tone: "ok" },
  rejected: { label: msg`Recusado`, tone: "critical" },
};

const QUOTE_STATUS_UNKNOWN: { label: MessageDescriptor; tone: SignalTone } = {
  label: msg`Em preparação`,
  tone: "neutral",
};

function QuoteStatusBadge({ status }: { status: string }) {
  const meta = QUOTE_STATUS[status] ?? QUOTE_STATUS_UNKNOWN;
  return <StatusBadge tone={meta.tone}>{i18n._(meta.label)}</StatusBadge>;
}

function QuoteItemsTable({
  quote,
  currency,
}: {
  quote: Quote;
  currency: string | undefined;
}) {
  const items = quote.items ?? [];
  const offersOptionals = hasOptionals(items);
  return (
    <TableFrame label={t`Itens do orçamento`} density="rich">
      <TableHeader>
        <TableRow>
          <TableHead>{t`Item`}</TableHead>
          <TableHead className="text-end">{t`Qtd.`}</TableHead>
          <TableHead className="text-end max-sm:hidden">{t`Unitário`}</TableHead>
          <TableHead className="text-end">{t`Total`}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.length === 0 ? (
          <TableRow>
            <TableCell
              colSpan={4}
              className="text-muted-foreground"
            >{t`O laboratório não detalhou os itens deste orçamento.`}</TableCell>
          </TableRow>
        ) : (
          items.map((item) => (
            <TableRow key={item.id}>
              <TableCell className="w-full max-w-0 min-w-40">
                <span className="block text-pretty">{item.description}</span>
                <span className="block text-xs text-muted-foreground">
                  {[
                    itemTypeLabel(item.type),
                    optionalTag(item, quote),
                    item.warrantyCovered ? t`coberto pela garantia` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </TableCell>
              <TableCell className="text-end whitespace-nowrap tabular-nums">
                {item.quantity} {item.unit}
              </TableCell>
              <TableCell className="text-end whitespace-nowrap tabular-nums max-sm:hidden">
                {formatMoney(item.unitPriceCents, currency)}
              </TableCell>
              <TableCell className="text-end whitespace-nowrap tabular-nums">
                {formatMoney(item.totalPriceCents, currency)}
              </TableCell>
            </TableRow>
          ))
        )}
      </TableBody>
      <TableFooter>
        <TableRow>
          <TableCell className="font-medium">
            {offersOptionals ? t`Total sem opcionais` : t`Total`}
          </TableCell>
          <TableCell className="max-sm:hidden" />
          <TableCell />
          <TableCell className="text-end text-base font-semibold whitespace-nowrap tabular-nums">
            {formatMoney(quote.totalCents, currency)}
          </TableCell>
        </TableRow>
        {offersOptionals && quote.status === "approved" ? (
          <TableRow>
            <TableCell className="font-medium">{t`Aprovado, com os opcionais aceitos`}</TableCell>
            <TableCell className="max-sm:hidden" />
            <TableCell />
            <TableCell className="text-end text-base font-semibold whitespace-nowrap tabular-nums">
              {formatMoney(
                approvedCentsOf(
                  quote,
                  items,
                  quote.approvedOptionalItemIds ?? [],
                ),
                currency,
              )}
            </TableCell>
          </TableRow>
        ) : null}
      </TableFooter>
    </TableFrame>
  );
}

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
  const quoteNumber = quote.quoteNumber;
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
              {approved ? (
                <Trans>
                  Orçamento <span className="font-mono">{quoteNumber}</span>{" "}
                  aprovado
                </Trans>
              ) : (
                <Trans>
                  Orçamento <span className="font-mono">{quoteNumber}</span>{" "}
                  recusado
                </Trans>
              )}
            </h2>
            <p className="text-sm text-muted-foreground">
              {decidedAt
                ? t`Registrado em ${{ date: formatInstant(decidedAt, "date-time-medium") }}.`
                : t`Registrado pelo laboratório.`}{" "}
              {approved
                ? t`O laboratório segue com o serviço.`
                : t`O serviço orçado não vai ser feito.`}
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          render={<Link to="/service-orders/$id" params={{ id: orderId }} />}
        >{t`Voltar ao pedido`}</Button>
      </CardPanel>
    </Card>
  );
}

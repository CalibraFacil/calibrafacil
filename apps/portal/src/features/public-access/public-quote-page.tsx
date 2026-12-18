import {
  assetTypeFieldLabel,
  assetTypeOptionLabel,
} from "@calibra-facil/shared/asset-type-catalog";
import { i18n } from "@lingui/core";
import { t } from "@lingui/core/macro";
import { SERVICE_ORDER_QUOTE_STATUS } from "@calibra-facil/shared/service-orders";
import { getServiceOrderStatus, isMidJobQuote } from "@/lib/status-labels";
import type { SignalTone } from "@calibra-facil/shared/status-vocabulary";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  CircleCheckIcon,
  ClockIcon,
  ExternalLinkIcon,
  TriangleAlertIcon,
} from "lucide-react";

import { Panel } from "@calibra-facil/ui/instrument-panel";
import { Button } from "@calibra-facil/ui/button";
import { DetailsItem, DetailsList } from "@calibra-facil/ui/details-list";
import { Skeleton } from "@calibra-facil/ui/skeleton";
import { StatusPill } from "@/components/status-pill";
import {
  PublicShell,
  PublicStatusCard,
} from "@/features/branding/public-shell";
import {
  isQuoteExpired,
  QUOTE_EXPIRED_NOTE,
} from "@/features/service-orders/quote-decision-messages";
import { QuoteAcknowledgement } from "@/features/service-orders/quote-acknowledgement";
import { QuoteRejectDialog } from "@/features/service-orders/quote-reject-dialog";
import {
  approvalQuestion,
  approvedCentsOf,
  hasOptionals,
  optionalTag,
  QuoteOptionalsChoice,
} from "@/features/service-orders/quote-optionals";
import {
  QuoteAlreadyRespondedError,
  usePublicServiceOrder,
  submitQuoteDecision,
} from "./queries";
import type { QuoteDecision } from "./queries";
import { formatInstant, formatMoney } from "@calibra-facil/shared/format";

export function PublicQuotePage({ token }: { token: string }) {
  const orderQuery = usePublicServiceOrder(token);
  const [decision, setDecision] = useState<QuoteDecision | null>(null);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const [chosenOptionals, setChosenOptionals] = useState<number[]>([]);
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [answeredElsewhere, setAnsweredElsewhere] = useState(false);

  const decisionMutation = useMutation({
    mutationFn: submitQuoteDecision,
    onSuccess: (made) => {
      setDecision(made);
      setRejectOpen(false);
      setDecisionError(null);
    },
    onError: (error) => {
      if (error instanceof QuoteAlreadyRespondedError) {
        setAnsweredElsewhere(true);
        setRejectOpen(false);
        setDecisionError(null);
        return;
      }
      setDecisionError(
        error instanceof Error ? error.message : t`Erro ao enviar resposta.`,
      );
    },
  });

  if (orderQuery.isLoading) {
    return (
      <PublicShell align="top" width="lg">
        <div
          role="status"
          aria-label={t`Carregando o orçamento`}
          className="flex w-full flex-col gap-4"
        >
          <Skeleton className="h-24 w-full rounded-2xl" />
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      </PublicShell>
    );
  }

  const result = orderQuery.data;

  if (result?.kind === "unavailable") {
    return (
      <PublicShell>
        <PublicStatusCard
          icon={ClockIcon}
          tone="warning"
          title={t`Não foi possível carregar o orçamento`}
          description={t`O servidor não respondeu agora. O link continua válido: tente novamente em instantes.`}
        >
          <Button
            onClick={() => void orderQuery.refetch()}
            loading={orderQuery.isFetching}
          >{t`Tentar novamente`}</Button>
        </PublicStatusCard>
      </PublicShell>
    );
  }

  if (!result || result.kind === "invalid") {
    return (
      <PublicShell>
        <PublicStatusCard
          icon={ExternalLinkIcon}
          title={t`Link indisponível`}
          description={t`Este link é inválido, expirou ou foi substituído por um orçamento mais recente. Use o link do e-mail mais recente do laboratório.`}
        />
      </PublicShell>
    );
  }

  if (result.kind === "responded" || answeredElsewhere) {
    return (
      <PublicShell>
        <PublicStatusCard
          icon={CircleCheckIcon}
          title={t`Orçamento já respondido`}
          description={t`Este orçamento já foi aprovado ou recusado, e o link deixou de dar acesso aos detalhes. Em caso de dúvida, fale com o laboratório.`}
        />
      </PublicShell>
    );
  }

  const order = result.order;
  const quote = order.quotes[0];
  const evaluation = order.evaluations[0];
  const specs = order.assetSnapshot?.displaySpecs ?? [];
  const assetTypeSlug = order.assetSnapshot?.assetTypeSlug ?? null;
  const canAnswer = quote?.status === "sent" && decision === null;
  const midJob = isMidJobQuote(order.status);
  const quoteItems = quote?.items ?? [];
  const offersOptionals = hasOptionals(quoteItems);
  const approvedTotal = quote
    ? formatMoney(
        approvedCentsOf(quote, quoteItems, chosenOptionals),
        order.currency,
      )
    : "";
  const chosenItems = quoteItems.filter((item) =>
    chosenOptionals.includes(item.id),
  );

  const quoteState =
    decision ?? SERVICE_ORDER_QUOTE_STATUS.parse(quote?.status);
  const quoteTone: SignalTone = quoteState
    ? SERVICE_ORDER_QUOTE_STATUS.tone(quoteState)
    : "neutral";
  const quoteStatusLabel = quoteState
    ? quoteState === "sent"
      ? t`Aguardando sua resposta`
      : SERVICE_ORDER_QUOTE_STATUS.label(quoteState)
    : (quote?.status ?? "—");

  return (
    <PublicShell align="top" width="lg">
      <header className="flex w-full flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
            {t`Ordem de serviço ${{ number: order.serviceOrderNumber }}`}
          </h1>
          <StatusPill tone={quoteTone}>
            {decision
              ? decision === "approved"
                ? t`Orçamento aprovado`
                : t`Orçamento recusado`
              : getServiceOrderStatus(order.status).label}
          </StatusPill>
        </div>
        <p className="text-sm text-muted-foreground">
          {[
            order.assetSnapshot?.assetName?.trim()
              ? order.assetSnapshot.assetName
              : null,
            t`Entrada em ${{ date: formatInstant(order.openedAt, "date") }}`,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </header>

      {decision ? (
        <Panel className="flex w-full items-start gap-4 p-5">
          <span
            className={
              decision === "approved"
                ? "flex size-10 shrink-0 items-center justify-center rounded-xl bg-success/8 text-success-foreground dark:bg-success/16"
                : "flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-foreground"
            }
          >
            {decision === "approved" ? (
              <CircleCheckIcon aria-hidden className="size-5" />
            ) : (
              <TriangleAlertIcon aria-hidden className="size-5" />
            )}
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-semibold">
              {decision === "approved"
                ? t`Orçamento aprovado`
                : t`Orçamento recusado`}
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground text-pretty">
              {[
                decision === "approved"
                  ? t`Obrigado! O laboratório foi avisado e segue com o serviço.`
                  : t`Sua recusa foi registrada. O laboratório foi avisado e pode entrar em contato.`,
                quote && decision === "approved" && offersOptionals
                  ? t`Total aprovado: ${{ amount: approvedTotal }}.`
                  : quote
                    ? t`Total do orçamento: ${{ amount: formatMoney(quote.totalCents, order.currency) }}.`
                    : null,
              ]
                .filter(Boolean)
                .join(" ")}
            </p>
            <p className="mt-2 text-xs text-muted-foreground">{t`Este link deixa de dar acesso aos detalhes do orçamento.`}</p>
          </div>
        </Panel>
      ) : null}

      <Panel aria-labelledby="quote-title" className="w-full overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5 pb-4">
          <div className="min-w-0">
            <h2
              id="quote-title"
              className="text-base font-semibold"
            >{t`Orçamento`}</h2>
            <p className="text-sm text-muted-foreground">
              {quote ? (
                <>
                  <span className="font-mono">{quote.quoteNumber}</span>
                  {" · "}
                  {[
                    t`versão ${{ version: quote.version }}`,
                    quote.validUntil
                      ? t`válido até ${{ date: formatInstant(quote.validUntil, "date") }}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </>
              ) : (
                t`Nenhum orçamento publicado`
              )}
            </p>
            {canAnswer && isQuoteExpired(quote?.validUntil) ? (
              <p className="mt-1 text-sm text-warning-foreground">
                {i18n._(QUOTE_EXPIRED_NOTE)}
              </p>
            ) : null}
          </div>
          {quote ? (
            <div className="sm:text-end">
              <p className="text-xs text-muted-foreground">
                {offersOptionals
                  ? `${quoteStatusLabel} · ${t`Total sem opcionais`}`
                  : quoteStatusLabel}
              </p>
              <p className="text-2xl font-semibold tabular-nums">
                {formatMoney(quote.totalCents, order.currency)}
              </p>
            </div>
          ) : null}
        </div>

        {quote ? (
          <>
            <ul className="divide-y border-t">
              {quote.items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-start justify-between gap-4 px-5 py-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{item.description}</p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {item.quantity ?? 1} {item.unit ?? t`un`}{" "}
                      {t`× ${{ amount: formatMoney(item.unitPriceCents, order.currency) }}`}
                      {optionalTag(item, quote) ? (
                        <> · {optionalTag(item, quote)}</>
                      ) : null}
                    </p>
                  </div>
                  <p className="shrink-0 text-sm font-medium tabular-nums">
                    {formatMoney(item.totalPriceCents, order.currency)}
                  </p>
                </li>
              ))}
            </ul>

            {quote.clientMessage?.trim() || quote.warrantyTerms?.trim() ? (
              <div className="flex flex-col gap-1.5 border-t px-5 py-4 text-sm">
                {quote.clientMessage?.trim() ? (
                  <p className="text-pretty">{quote.clientMessage}</p>
                ) : null}
                {quote.warrantyTerms?.trim() ? (
                  <p className="text-muted-foreground">
                    {t`Garantia:`} {quote.warrantyTerms}
                  </p>
                ) : null}
              </div>
            ) : null}

            {canAnswer ? (
              <div className="flex flex-col gap-3 border-t bg-muted/40 px-5 py-4">
                <p className="text-sm text-muted-foreground text-pretty">
                  {midJob
                    ? t`Ao aprovar, você autoriza o laboratório a acrescentar ao serviço em andamento o que este orçamento cobre.`
                    : t`Ao aprovar, você autoriza o laboratório a executar o serviço orçado. Se recusar, o serviço orçado não é feito.`}
                </p>
                <QuoteOptionalsChoice
                  items={quoteItems}
                  quote={quote}
                  chosen={chosenOptionals}
                  onChosenChange={(next) => {
                    setChosenOptionals(next);
                    setAcknowledged(false);
                  }}
                  currency={order.currency}
                  disabled={decisionMutation.isPending}
                />
                <QuoteAcknowledgement
                  checked={acknowledged}
                  onCheckedChange={setAcknowledged}
                  disabled={decisionMutation.isPending}
                  total={approvedTotal}
                />
                {offersOptionals ? (
                  <p className="text-sm text-pretty">
                    {approvalQuestion(approvedTotal, chosenItems)}
                  </p>
                ) : null}
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
                  <Button
                    variant="destructive-outline"
                    onClick={() => {
                      setDecisionError(null);
                      setRejectOpen(true);
                    }}
                    disabled={decisionMutation.isPending}
                  >{t`Recusar orçamento`}</Button>
                  <Button
                    onClick={() =>
                      decisionMutation.mutate({
                        token,
                        decision: "approved",
                        optionalItemIds: [...chosenOptionals].sort(
                          (a, b) => a - b,
                        ),
                      })
                    }
                    loading={
                      decisionMutation.isPending &&
                      decisionMutation.variables?.decision === "approved"
                    }
                    disabled={!acknowledged || decisionMutation.isPending}
                    className="sm:min-w-44"
                  >{t`Aprovar orçamento`}</Button>
                </div>
                {decisionError &&
                !rejectOpen &&
                decisionMutation.variables?.decision === "approved" ? (
                  <p
                    role="alert"
                    className="text-sm text-destructive-foreground"
                  >
                    {decisionError}
                  </p>
                ) : null}
              </div>
            ) : null}

            <QuoteRejectDialog
              open={rejectOpen}
              onOpenChange={(next) => {
                setRejectOpen(next);
                if (!next) setDecisionError(null);
              }}
              quoteNumber={quote.quoteNumber}
              reason={rejectionReason}
              onReasonChange={setRejectionReason}
              pending={decisionMutation.isPending}
              error={rejectOpen ? decisionError : null}
              closesLink
              midJob={midJob}
              reasonRequired
              onConfirm={() =>
                decisionMutation.mutate({
                  token,
                  decision: "rejected",
                  rejectionReason: rejectionReason.trim(),
                })
              }
            />
          </>
        ) : null}
      </Panel>

      <div className="grid w-full gap-6 md:grid-cols-2 md:items-start">
        <section
          aria-labelledby="instrument-title"
          className="flex flex-col gap-2"
        >
          <h2
            id="instrument-title"
            className="px-0.5 text-sm font-medium text-muted-foreground"
          >{t`Instrumento`}</h2>
          <DetailsList>
            <DetailsItem label={t`Instrumento`}>
              {order.assetSnapshot?.assetName?.trim() || null}
            </DetailsItem>
            <DetailsItem label={t`Fabricante / Modelo`}>
              {[order.assetSnapshot?.manufacturer, order.assetSnapshot?.model]
                .filter(Boolean)
                .join(" · ") || null}
            </DetailsItem>
            <DetailsItem label={t`Número de série`} mono>
              {order.assetSnapshot?.serialNumber?.trim() || null}
            </DetailsItem>
            <DetailsItem label={t`Defeito reclamado`}>
              {order.claimedDefect?.trim() || null}
            </DetailsItem>
            {specs.map((spec) => (
              <DetailsItem
                key={spec.label}
                label={
                  spec.key
                    ? assetTypeFieldLabel(assetTypeSlug, {
                        key: spec.key,
                        label: spec.label,
                      })
                    : spec.label
                }
                mono
              >
                {spec.key
                  ? assetTypeOptionLabel(assetTypeSlug, spec.key, spec.value)
                  : spec.value}
              </DetailsItem>
            ))}
          </DetailsList>
        </section>

        {evaluation ? (
          <section
            aria-labelledby="evaluation-title"
            className="flex flex-col gap-2"
          >
            <h2
              id="evaluation-title"
              className="px-0.5 text-sm font-medium text-muted-foreground"
            >
              {[
                t`Diagnóstico do laboratório`,
                evaluation.evaluatedAt
                  ? formatInstant(evaluation.evaluatedAt, "date")
                  : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </h2>
            <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 text-sm shadow-xs/5">
              <p className="text-pretty">
                {evaluation.diagnosis?.trim() || "—"}
              </p>
              {evaluation.clientVisibleNotes?.trim() ? (
                <p className="text-muted-foreground text-pretty">
                  {evaluation.clientVisibleNotes}
                </p>
              ) : null}
            </div>
          </section>
        ) : null}
      </div>
    </PublicShell>
  );
}

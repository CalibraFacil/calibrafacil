import { plural, t } from "@lingui/core/macro";
import { Button } from "@calibra-facil/ui/button";
import { DetailsSection } from "@calibra-facil/ui/details-list";
import { STATUS_TONE } from "@calibra-facil/ui/status-tone";
import { dateOnlyDaysBetween } from "@calibra-facil/shared/calendar-date";
import {
  formatCalendarDate,
  formatInstant,
  formatMoney,
} from "@calibra-facil/shared/format";
import type { PortalFinancialSummary } from "@calibra-facil/contracts/portal-client";
import { cn } from "@calibra-facil/ui/utils";
import type { SignalTone } from "@calibra-facil/shared/status-vocabulary";

function financialSummaryLabel(state: PortalFinancialSummary["state"]) {
  switch (state) {
    case "INVOICE_AVAILABLE":
      return t`Fatura disponível`;
    case "PAYMENT_PENDING":
      return t`Pagamento pendente`;
    case "PAID":
      return t`Pago`;
    case "OVERDUE":
      return t`Vencido`;
    case null:
      return null;
  }
}

function financialSummaryDescription(summary: PortalFinancialSummary) {
  // The due day is a calendar date (stored at UTC midnight); paid and
  // available-at are real moments, shown on the laboratory's day.
  const dueDate = formatCalendarDate(summary.dueDate, "date-long", {
    empty: "",
  });
  if (summary.state === "PAID") {
    const paidAt = formatInstant(summary.paidAt, "date-long", { empty: "" });
    return paidAt
      ? t`Pagamento confirmado em ${paidAt}`
      : t`Pagamento confirmado`;
  }
  if (summary.state === "OVERDUE") {
    const days = summary.dueDate
      ? Math.max(0, -dateOnlyDaysBetween(new Date(), new Date(summary.dueDate)))
      : 0;
    const amount = formatMoney(summary.openAmountCents, summary.currency);
    return plural(days, {
      0: `Vencido há 0 dias · ${amount} em aberto`,
      one: `Vencido há # dia · ${amount} em aberto`,
      other: `Vencido há # dias · ${amount} em aberto`,
    });
  }
  if (
    summary.state === "INVOICE_AVAILABLE" ||
    summary.state === "PAYMENT_PENDING"
  ) {
    return dueDate ? t`Vence em ${dueDate}` : t`Aguardando confirmação`;
  }
  return null;
}

function financialSummaryTone(summary: PortalFinancialSummary): SignalTone {
  switch (summary.state) {
    case "PAID":
      return "ok";
    case "OVERDUE":
      return summary.overdueAmountCents > 0 ? "critical" : "warning";
    case "INVOICE_AVAILABLE":
      return "info";
    default:
      return "neutral";
  }
}

const CARD_CLASS = "rounded-xl border bg-card shadow-xs/5";

/**
 * The rail's "Financeiro" block, in the same surface as the other rail
 * sections. It decides before it shows: while the summary loads, and when the
 * laboratory shares none (`visible: false`, or no state), it renders nothing,
 * so no loading card appears only to vanish and shift the rail. A failed load
 * says so and offers a retry.
 */
export function FinancialSummaryCard({
  summary,
  isError,
  onRetry,
  retrying = false,
}: {
  summary?: PortalFinancialSummary;
  isError?: boolean;
  onRetry?: () => void;
  retrying?: boolean;
}) {
  if (summary && (!summary.visible || !summary.state)) return null;

  if (!summary) {
    if (!isError) return null;
    return (
      <DetailsSection title={t`Financeiro`}>
        <div
          role="alert"
          className={cn(CARD_CLASS, "flex flex-col items-start gap-2 p-3.5")}
        >
          <p className="text-sm text-muted-foreground">{t`Informações indisponíveis.`}</p>
          {onRetry ? (
            <Button
              variant="outline"
              size="sm"
              loading={retrying}
              onClick={onRetry}
            >{t`Tentar novamente`}</Button>
          ) : null}
        </div>
      </DetailsSection>
    );
  }

  const description = financialSummaryDescription(summary);
  const label = financialSummaryLabel(summary.state);

  return (
    <DetailsSection title={t`Financeiro`}>
      <div className={cn(CARD_CLASS, "flex flex-col divide-y")}>
        <div className="flex flex-col gap-1 px-3.5 py-3">
          <h3
            className={cn(
              "text-sm font-semibold",
              STATUS_TONE[financialSummaryTone(summary)].text,
            )}
          >
            {label}
          </h3>
          {description ? (
            <p className="text-xs text-muted-foreground tabular-nums">
              {description}
            </p>
          ) : null}
        </div>

        {summary.documents.length > 0 ? (
          <div className="flex flex-col gap-2 px-3.5 py-3">
            <h3 className="text-sm font-semibold">{t`Documentos disponíveis`}</h3>
            <ul className="flex flex-col gap-1">
              {summary.documents.map((document) => {
                const availableAt = formatInstant(
                  document.availableAt,
                  "date-long",
                  { empty: "" },
                );
                const documentKey = [
                  document.kind,
                  document.label,
                  document.availableAt ?? "sem-data",
                  document.href ?? "sem-link",
                ].join(":");
                const content = (
                  <>
                    <span>{document.label}</span>
                    {availableAt ? (
                      <span className="text-muted-foreground">
                        {availableAt}
                      </span>
                    ) : null}
                  </>
                );

                return (
                  <li key={documentKey}>
                    {document.href ? (
                      <a
                        href={document.href}
                        download
                        aria-label={
                          availableAt
                            ? `${document.label} ${availableAt}`
                            : document.label
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm outline-none hover:bg-accent/48 focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {content}
                      </a>
                    ) : (
                      // No customer-safe link: the document exists but only the
                      // laboratory hands it over, and the row says so.
                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 rounded-lg border px-3 py-2 text-sm">
                        <span>{document.label}</span>
                        <span className="text-muted-foreground">
                          {[t`disponível no laboratório`, availableAt]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        {summary.freshness === "stale" || summary.freshness === "unknown" ? (
          <p className="px-3.5 py-2.5 text-xs text-muted-foreground">{t`Atualização pendente`}</p>
        ) : null}
      </div>
    </DetailsSection>
  );
}

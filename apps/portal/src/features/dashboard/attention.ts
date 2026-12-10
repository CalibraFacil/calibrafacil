import type { IconSvgElement } from "@hugeicons/react";
import { Invoice01Icon } from "@hugeicons/core-free-icons";
import {
  CalibrationRequestIcon,
  MeasuringInstrumentIcon,
  OutOfToleranceIcon,
} from "@calibra-facil/ui/metrology-icons";
import { formatNumber } from "@calibra-facil/shared/format";
import type { SignalTone } from "@calibra-facil/shared/status-vocabulary";
import { getCalibrationStatus } from "@/lib/calibration-status";
import type { OotEvent } from "@/features/reliability/types";
import type { PortalOverview } from "./queries";

/**
 * The "Precisa de você" list: what the customer must act on, most urgent
 * kind first, at most {@link ROWS_PER_KIND} rows per kind plus a "Mais N" row
 * that links to the full list.
 */

type ActionLink =
  | { to: "/assets/$id"; params: { id: string } }
  | { to: "/service-orders/$id"; params: { id: string } }
  | { to: "/service-orders"; search: { status: "awaiting_quote_approval" } }
  | { to: "/requests/$id"; params: { id: string } }
  | { to: "/assets"; search: { dueStatus: "overdue" } }
  | { to: "/out-of-tolerance" };

export type ActionItem = {
  key: string;
  tone: SignalTone;
  icon: IconSvgElement;
  title: string;
  subtitle: string;
  /** Short verb on the right ("Avaliar", "Responder"). */
  cta: string;
  link: ActionLink;
};

/** How many rows of one kind the list shows before a "Mais N" row. */
const ROWS_PER_KIND = 3;

/** A refused request stays on the list this long after it was sent. */
const REFUSAL_WINDOW_DAYS = 30;

type OverviewRequest = PortalOverview["requests"]["recent"][number];

/**
 * Refusals the customer still has to act on: refused requests sent in the
 * last {@link REFUSAL_WINDOW_DAYS} days with no newer request after them (a
 * later request is the customer's follow-up, the only resend signal the
 * overview carries). Reads `requests.recent`, not the all-time `rejected`
 * count, so the item clears instead of counting every refusal ever.
 */
export function pendingRefusals(
  recent: ReadonlyArray<OverviewRequest>,
  now: Date = new Date(),
): Array<OverviewRequest> {
  const cutoff = now.getTime() - REFUSAL_WINDOW_DAYS * 86_400_000;
  const latestSubmission = Math.max(
    ...recent.map((request) => Date.parse(request.submittedAt)),
  );
  return recent.filter((request) => {
    if (request.status !== "REJECTED") return false;
    const sentAt = Date.parse(request.submittedAt);
    return sentAt >= cutoff && sentAt >= latestSubmission;
  });
}

function moreRow(
  key: string,
  count: number,
  singular: string,
  plural: string,
  rest: Omit<ActionItem, "key" | "title">,
): ActionItem {
  return {
    key,
    title:
      count === 1
        ? `Mais 1 ${singular}`
        : `Mais ${formatNumber(count)} ${plural}`,
    ...rest,
  };
}

export function actionItems(
  data: PortalOverview,
  ootOpen: ReadonlyArray<OotEvent>,
  now: Date = new Date(),
): Array<ActionItem> {
  const items: Array<ActionItem> = [];

  for (const event of ootOpen.slice(0, ROWS_PER_KIND)) {
    items.push({
      key: `oot-${event.id}`,
      tone: "critical",
      icon: OutOfToleranceIcon,
      title: `Avaliar o impacto: ${event.assetTag}`,
      subtitle: `Fora de tolerância ao chegar na calibração ${event.jobIdentifier}`,
      cta: "Avaliar",
      link: { to: "/assets/$id", params: { id: event.assetPublicId } },
    });
  }
  const moreOot = ootOpen.length - ROWS_PER_KIND;
  if (moreOot > 0) {
    items.push(
      moreRow(
        "oot-more",
        moreOot,
        "avaliação de impacto",
        "avaliações de impacto",
        {
          tone: "critical",
          icon: OutOfToleranceIcon,
          // The assessment itself is made on each instrument's page; the
          // page this leads to is the feed of the lab's out-of-tolerance
          // notices, so the row says "avisos", not "todas as avaliações".
          subtitle: "Veja os avisos e avalie cada instrumento",
          cta: "Ver avisos",
          link: { to: "/out-of-tolerance" },
        },
      ),
    );
  }

  const quotes = data.serviceOrders.awaitingQuote.slice(0, ROWS_PER_KIND);
  for (const order of quotes) {
    items.push({
      key: `quote-${order.id}`,
      tone: "warning",
      icon: Invoice01Icon,
      title: `Orçamento da ${order.serviceOrderNumber}`,
      subtitle: `${order.assetName ?? "Instrumento"} · aguarda sua aprovação`,
      cta: "Responder",
      link: { to: "/service-orders/$id", params: { id: order.publicId } },
    });
  }
  const moreQuotes = data.serviceOrders.awaitingQuoteApproval - quotes.length;
  if (moreQuotes > 0) {
    items.push(
      moreRow("quotes-more", moreQuotes, "orçamento", "orçamentos", {
        tone: "warning",
        icon: Invoice01Icon,
        subtitle: "Aguardam sua aprovação",
        cta: "Ver todos",
        link: {
          to: "/service-orders",
          search: { status: "awaiting_quote_approval" },
        },
      }),
    );
  }

  // The attention list does not say whether an instrument is already at the
  // laboratory, so the overdue rows state the fact (late) and not an order
  // ("envie ao laboratório") that may already be done.
  const overdueItems = data.equipment.attention
    .filter(
      (item) =>
        getCalibrationStatus(item.nextCalibrationDate, now).status ===
        "OVERDUE",
    )
    .slice(0, ROWS_PER_KIND);
  for (const item of overdueItems) {
    const status = getCalibrationStatus(item.nextCalibrationDate, now);
    items.push({
      key: `asset-${item.id}`,
      tone: "critical",
      icon: MeasuringInstrumentIcon,
      title: item.name,
      subtitle: `${item.tag} · ${status.description}`,
      cta: "Ver",
      link: { to: "/assets/$id", params: { id: item.publicId } },
    });
  }
  const moreOverdue = data.equipment.overdue - overdueItems.length;
  if (moreOverdue > 0) {
    items.push(
      moreRow(
        "overdue-more",
        moreOverdue,
        "instrumento vencido",
        "instrumentos vencidos",
        {
          tone: "critical",
          icon: MeasuringInstrumentIcon,
          subtitle: "Calibração em atraso",
          cta: "Ver todos",
          link: { to: "/assets", search: { dueStatus: "overdue" } },
        },
      ),
    );
  }

  for (const request of pendingRefusals(data.requests.recent, now)) {
    items.push({
      key: `rejected-${request.id}`,
      tone: "critical",
      icon: CalibrationRequestIcon,
      title: `Solicitação #${request.id} recusada`,
      subtitle: "Veja o motivo e envie uma nova solicitação",
      cta: "Ver",
      link: { to: "/requests/$id", params: { id: String(request.id) } },
    });
  }

  return items;
}

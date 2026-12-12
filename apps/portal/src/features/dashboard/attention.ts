import { PackageOpenIcon, ReceiptIcon, type LucideIcon } from "lucide-react";
import {
  CalibrationRequestIcon,
  MeasuringInstrumentIcon,
  OutOfToleranceIcon,
  ServiceOrderIcon,
} from "@calibra-facil/ui/metrology-icons";
import { formatNumber } from "@calibra-facil/shared/format";
import type { SignalTone } from "@calibra-facil/shared/status-vocabulary";
import {
  requestSummary,
  serviceOrderSummary,
} from "@/features/requests/order-stages";
import type { OverdueSplit } from "@/features/requests/overdue";
import type { OotEvent } from "@/features/reliability/types";
import type { PortalOverview } from "./queries";

/** An overdue instrument as the fleet list returns it (only what the rows read). */
type OverdueAsset = {
  publicId: string;
  name: string;
  tag: string;
  inLab: boolean;
};

/**
 * The "Precisa de você" checklist of Início (spec §3.9): what waits on the
 * customer ("Você") first, then what the laboratory is doing for them
 * ("Laboratório"). Every row names its owner, links to the place the step is
 * taken, and every count it states is the count of the list it opens:
 *
 * - quotes to answer → the quote page (each), Pedidos filtered to
 *   "Aguardando sua aprovação" (the rest; the overview's
 *   `awaitingQuoteApproval`, the list's total for that filter);
 * - §7.10 notices to confirm → Fora de tolerância, whose header counts the
 *   same unacknowledged notices (`counts.pending`); confirming happens only
 *   there, through the existing acknowledge command, and the row cannot be
 *   dismissed any other way;
 * - out-of-tolerance impact assessments → each instrument's page;
 * - overdue instruments still with the customer → a new request with each
 *   of them selected ("Solicitar os N vencidos": N, the preselection and
 *   "Marcar os N vencidos" all read the same fleet list, split by
 *   `splitOverdue`); overdue instruments already at the laboratory (an open
 *   calibration or order) are left out, so no duplicate request goes out,
 *   and show under "Com o laboratório" instead;
 * - refused requests → the request (its reason, and a resend);
 * - orders ready for pickup → Pedidos filtered to "Pronta para retirada".
 */

type ChecklistOwner = "you" | "lab";

type ChecklistLink =
  | { to: "/service-orders/$id/quote"; params: { id: string } }
  | { to: "/service-orders/$id"; params: { id: string } }
  | {
      to: "/requests";
      search: {
        tipo: "os";
        status: "awaiting_quote_approval" | "ready_for_pickup";
      };
    }
  | { to: "/requests/$id"; params: { id: string } }
  | { to: "/requests/new"; search: { vencidos: true } }
  | { to: "/assets/$id"; params: { id: string } }
  | { to: "/out-of-tolerance" };

export type ChecklistItem = {
  key: string;
  owner: ChecklistOwner;
  /** Tone of the owner tag: how pressing the step is. */
  tone: SignalTone;
  icon: LucideIcon;
  title: string;
  subtitle: string;
  /** The verb on the right ("Revisar orçamento", "Solicitar os 3"). */
  cta: string;
  link: ChecklistLink;
};

/** How many rows of one kind the list shows before a "Mais N" row. */
const ROWS_PER_KIND = 3;

/** At most this many rows of work at the laboratory (the rest is in Pedidos). */
const LAB_ROWS = 4;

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

function plural(count: number, one: string, many: string) {
  return count === 1 ? `1 ${one}` : `${formatNumber(count)} ${many}`;
}

/** Instrument names for a subtitle: the first few, then how many more. */
function nameList(names: ReadonlyArray<string>, total: number): string {
  const shown = names.slice(0, 3);
  const rest = total - shown.length;
  if (shown.length === 0) return "";
  if (rest <= 0) {
    return shown.length === 1
      ? shown[0]
      : `${shown.slice(0, -1).join(", ")} e ${shown[shown.length - 1]}`;
  }
  return `${shown.join(", ")} e mais ${formatNumber(rest)}`;
}

export type ChecklistInputs = {
  /** Out-of-tolerance events still waiting for the customer's impact assessment. */
  ootEvents: ReadonlyArray<OotEvent>;
  /** §7.10 notices not yet acknowledged (`counts.pending`). */
  ootNoticesPending: number;
  /** The overdue instruments split by `inLab`; `null` while unknown (loading or failed). */
  overdue: OverdueSplit<OverdueAsset> | null;
};

/** What waits on the customer, most pressing kind first. */
export function yourItems(
  data: PortalOverview,
  { ootEvents, ootNoticesPending, overdue }: ChecklistInputs,
  now: Date = new Date(),
): Array<ChecklistItem> {
  const items: Array<ChecklistItem> = [];

  const quotes = data.serviceOrders.awaitingQuote.slice(0, ROWS_PER_KIND);
  for (const order of quotes) {
    items.push({
      key: `quote-${order.id}`,
      owner: "you",
      tone: "warning",
      icon: ReceiptIcon,
      title: "Aprovar orçamento",
      subtitle: `${order.serviceOrderNumber} · ${order.assetName ?? "Instrumento"}`,
      cta: "Revisar orçamento",
      link: { to: "/service-orders/$id/quote", params: { id: order.publicId } },
    });
  }
  const moreQuotes = data.serviceOrders.awaitingQuoteApproval - quotes.length;
  if (moreQuotes > 0) {
    items.push({
      key: "quotes-more",
      owner: "you",
      tone: "warning",
      icon: ReceiptIcon,
      title: `Mais ${plural(moreQuotes, "orçamento", "orçamentos")} para aprovar`,
      subtitle: "Aguardam sua aprovação",
      cta: "Ver todos",
      link: {
        to: "/requests",
        search: { tipo: "os", status: "awaiting_quote_approval" },
      },
    });
  }

  if (ootNoticesPending > 0) {
    items.push({
      key: "oot-notices",
      owner: "you",
      tone: "critical",
      icon: OutOfToleranceIcon,
      title:
        ootNoticesPending === 1
          ? "Confirmar aviso de fora de tolerância"
          : `Confirmar ${formatNumber(ootNoticesPending)} avisos de fora de tolerância`,
      subtitle: "O laboratório aguarda a confirmação de recebimento",
      cta: "Ler e confirmar",
      link: { to: "/out-of-tolerance" },
    });
  }

  for (const event of ootEvents) {
    items.push({
      key: `oot-${event.id}`,
      owner: "you",
      tone: "critical",
      icon: OutOfToleranceIcon,
      title: `Avaliar o impacto: ${event.assetTag}`,
      subtitle: `Fora de tolerância ao chegar na calibração ${event.jobIdentifier}`,
      cta: "Avaliar",
      link: { to: "/assets/$id", params: { id: event.assetPublicId } },
    });
  }

  // Only the overdue instruments the customer still has to send: the count
  // is the preselection's length, never the overview's `overdue` (which also
  // counts the ones already at the laboratory).
  const toRequest = overdue?.toRequest.length ?? 0;
  if (overdue && toRequest > 0) {
    items.push({
      key: "overdue",
      owner: "you",
      tone: "critical",
      icon: MeasuringInstrumentIcon,
      title: plural(toRequest, "instrumento vencido", "instrumentos vencidos"),
      subtitle:
        nameList(
          overdue.toRequest.map((asset) => asset.tag),
          toRequest,
        ) || "Calibração em atraso",
      cta:
        toRequest === 1
          ? "Solicitar o vencido"
          : `Solicitar os ${formatNumber(toRequest)}`,
      link: { to: "/requests/new", search: { vencidos: true } },
    });
  }

  for (const request of pendingRefusals(data.requests.recent, now)) {
    items.push({
      key: `rejected-${request.id}`,
      owner: "you",
      tone: "critical",
      icon: CalibrationRequestIcon,
      title: `Solicitação #${request.id} recusada`,
      subtitle: "Veja o motivo e envie uma nova solicitação",
      cta: "Ver motivo",
      link: { to: "/requests/$id", params: { id: String(request.id) } },
    });
  }

  const pickup = data.serviceOrders.readyForPickup;
  if (pickup > 0) {
    items.push({
      key: "pickup",
      owner: "you",
      tone: "ok",
      icon: PackageOpenIcon,
      title:
        pickup === 1
          ? "1 instrumento pronto para retirada"
          : `${formatNumber(pickup)} instrumentos prontos para retirada`,
      subtitle: "O serviço terminou; retire no laboratório",
      cta: "Ver",
      link: {
        to: "/requests",
        search: { tipo: "os", status: "ready_for_pickup" },
      },
    });
  }

  return items;
}

/**
 * What the laboratory is working on for the customer: overdue instruments
 * already at the laboratory (left out of "Solicitar os N vencidos"), then the
 * open requests and orders of the overview's recent lists whose next step is
 * the lab's. Only those rows (the overview carries the five most recent of
 * each), so no count is claimed for the group; Pedidos lists everything. A
 * converted request is finished (handed over to its calibrations) and does
 * not show here. An overdue instrument whose order is already a row is not
 * listed twice.
 */
export function labItems(
  data: PortalOverview,
  overdue: OverdueSplit<OverdueAsset> | null = null,
): Array<ChecklistItem> {
  const items: Array<ChecklistItem> = [];
  const orderAssets = new Set(
    data.serviceOrders.recent
      .filter((order) => {
        const summary = serviceOrderSummary(order.status);
        return summary.owner === "lab" && !summary.finished;
      })
      .map((order) => order.assetName),
  );
  for (const asset of overdue?.atLab ?? []) {
    if (orderAssets.has(asset.name)) continue;
    items.push({
      key: `overdue-at-lab-${asset.publicId}`,
      owner: "lab",
      tone: "neutral",
      icon: MeasuringInstrumentIcon,
      title: asset.name,
      subtitle: `${asset.tag} · Vencido, já está no laboratório`,
      cta: "Ver",
      link: { to: "/assets/$id", params: { id: asset.publicId } },
    });
  }
  for (const request of data.requests.recent) {
    const summary = requestSummary(request.status);
    if (summary.owner !== "lab") continue;
    items.push({
      key: `request-${request.id}`,
      owner: "lab",
      tone: "neutral",
      icon: CalibrationRequestIcon,
      title: `Solicitação #${request.id}`,
      subtitle: `${summary.title} · ${plural(request.itemCount, "instrumento", "instrumentos")}`,
      cta: "Ver",
      link: { to: "/requests/$id", params: { id: String(request.id) } },
    });
  }
  for (const order of data.serviceOrders.recent) {
    const summary = serviceOrderSummary(order.status);
    if (summary.owner !== "lab" || summary.finished) continue;
    items.push({
      key: `order-${order.id}`,
      owner: "lab",
      tone: "neutral",
      icon: ServiceOrderIcon,
      title: order.assetName ?? "Instrumento",
      subtitle: `${order.serviceOrderNumber} · ${summary.title}`,
      cta: "Ver",
      link: { to: "/service-orders/$id", params: { id: order.publicId } },
    });
  }
  return items.slice(0, LAB_ROWS);
}

/** Instruments with an out-of-tolerance event still open (one per instrument). */
export function outOfToleranceCount(ootEvents: ReadonlyArray<OotEvent>) {
  return new Set(ootEvents.map((event) => event.assetPublicId)).size;
}

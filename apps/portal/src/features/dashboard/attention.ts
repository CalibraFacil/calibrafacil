import { plural, t } from "@lingui/core/macro";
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

type OverdueAsset = {
  publicId: string;
  name: string;
  tag: string;
  inLab: boolean;
};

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
  tone: SignalTone;
  icon: LucideIcon;
  title: string;
  subtitle: string;
  cta: string;
  link: ChecklistLink;
};

const ROWS_PER_KIND = 3;

const LAB_ROWS = 4;

const REFUSAL_WINDOW_DAYS = 30;

type OverviewRequest = PortalOverview["requests"]["recent"][number];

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

function nameList(names: ReadonlyArray<string>, total: number): string {
  const shown = names.slice(0, 3);
  const rest = total - shown.length;
  if (shown.length === 0) return "";
  if (rest <= 0) {
    if (shown.length === 1) return shown[0];
    const head = shown.slice(0, -1).join(", ");
    const last = shown[shown.length - 1];
    return t`${head} e ${last}`;
  }
  const list = shown.join(", ");
  const more = formatNumber(rest);
  return t`${list} e mais ${more}`;
}

export type ChecklistInputs = {
  ootEvents: ReadonlyArray<OotEvent>;
  ootNoticesPending: number;
  overdue: OverdueSplit<OverdueAsset> | null;
};

export function yourItems(
  data: PortalOverview,
  { ootEvents, ootNoticesPending, overdue }: ChecklistInputs,
  now: Date = new Date(),
): Array<ChecklistItem> {
  const items: Array<ChecklistItem> = [];

  const quotes = data.serviceOrders.awaitingQuote.slice(0, ROWS_PER_KIND);
  for (const order of quotes) {
    const orderNumber = order.serviceOrderNumber;
    const assetName = order.assetName ?? t`Instrumento`;
    items.push({
      key: `quote-${order.id}`,
      owner: "you",
      tone: "warning",
      icon: ReceiptIcon,
      title: t`Aprovar orçamento`,
      subtitle: t`${orderNumber} · ${assetName}`,
      cta: t`Revisar orçamento`,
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
      title: plural(moreQuotes, {
        0: "Mais 0 orçamentos para aprovar",
        one: "Mais # orçamento para aprovar",
        other: "Mais # orçamentos para aprovar",
      }),
      subtitle: t`Aguardam sua aprovação`,
      cta: t`Ver todos`,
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
      title: plural(ootNoticesPending, {
        0: "Confirmar 0 avisos de fora de tolerância",
        one: "Confirmar aviso de fora de tolerância",
        other: "Confirmar # avisos de fora de tolerância",
      }),
      subtitle: t`O laboratório aguarda a confirmação de recebimento`,
      cta: t`Ler e confirmar`,
      link: { to: "/out-of-tolerance" },
    });
  }

  for (const event of ootEvents) {
    const assetTag = event.assetTag;
    const jobIdentifier = event.jobIdentifier;
    items.push({
      key: `oot-${event.id}`,
      owner: "you",
      tone: "critical",
      icon: OutOfToleranceIcon,
      title: t`Avaliar o impacto: ${assetTag}`,
      subtitle: t`Fora de tolerância ao chegar na calibração ${jobIdentifier}`,
      cta: t`Avaliar`,
      link: { to: "/assets/$id", params: { id: event.assetPublicId } },
    });
  }

  const toRequest = overdue?.toRequest.length ?? 0;
  if (overdue && toRequest > 0) {
    items.push({
      key: "overdue",
      owner: "you",
      tone: "critical",
      icon: MeasuringInstrumentIcon,
      title: plural(toRequest, {
        0: "0 instrumentos vencidos",
        one: "# instrumento vencido",
        other: "# instrumentos vencidos",
      }),
      subtitle:
        nameList(
          overdue.toRequest.map((asset) => asset.tag),
          toRequest,
        ) || t`Calibração em atraso`,
      cta: plural(toRequest, {
        0: "Solicitar os 0",
        one: "Solicitar o vencido",
        other: "Solicitar os #",
      }),
      link: { to: "/requests/new", search: { vencidos: true } },
    });
  }

  for (const request of pendingRefusals(data.requests.recent, now)) {
    const requestId = request.id;
    items.push({
      key: `rejected-${request.id}`,
      owner: "you",
      tone: "critical",
      icon: CalibrationRequestIcon,
      title: t`Solicitação #${requestId} recusada`,
      subtitle: t`Veja o motivo e envie uma nova solicitação`,
      cta: t`Ver motivo`,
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
      title: plural(pickup, {
        0: "0 instrumentos prontos para retirada",
        one: "# instrumento pronto para retirada",
        other: "# instrumentos prontos para retirada",
      }),
      subtitle: t`O serviço terminou; retire no laboratório`,
      cta: t`Ver`,
      link: {
        to: "/requests",
        search: { tipo: "os", status: "ready_for_pickup" },
      },
    });
  }

  return items;
}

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
    const tag = asset.tag;
    items.push({
      key: `overdue-at-lab-${asset.publicId}`,
      owner: "lab",
      tone: "neutral",
      icon: MeasuringInstrumentIcon,
      title: asset.name,
      subtitle: t`${tag} · Vencido, já está no laboratório`,
      cta: t`Ver`,
      link: { to: "/assets/$id", params: { id: asset.publicId } },
    });
  }
  for (const request of data.requests.recent) {
    const summary = requestSummary(request.status);
    if (summary.owner !== "lab") continue;
    const requestId = request.id;
    const summaryTitle = summary.title;
    const instruments = plural(
      { itemCount: request.itemCount },
      {
        0: "0 instrumentos",
        one: "# instrumento",
        other: "# instrumentos",
      },
    );
    items.push({
      key: `request-${request.id}`,
      owner: "lab",
      tone: "neutral",
      icon: CalibrationRequestIcon,
      title: t`Solicitação #${requestId}`,
      subtitle: t`${summaryTitle} · ${instruments}`,
      cta: t`Ver`,
      link: { to: "/requests/$id", params: { id: String(request.id) } },
    });
  }
  for (const order of data.serviceOrders.recent) {
    const summary = serviceOrderSummary(order.status);
    if (summary.owner !== "lab" || summary.finished) continue;
    const orderNumber = order.serviceOrderNumber;
    const summaryTitle = summary.title;
    items.push({
      key: `order-${order.id}`,
      owner: "lab",
      tone: "neutral",
      icon: ServiceOrderIcon,
      title: order.assetName ?? t`Instrumento`,
      subtitle: t`${orderNumber} · ${summaryTitle}`,
      cta: t`Ver`,
      link: { to: "/service-orders/$id", params: { id: order.publicId } },
    });
  }
  return items.slice(0, LAB_ROWS);
}

export function outOfToleranceCount(ootEvents: ReadonlyArray<OotEvent>) {
  return new Set(ootEvents.map((event) => event.assetPublicId)).size;
}

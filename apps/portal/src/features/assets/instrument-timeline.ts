import { i18n } from "@lingui/core";
import type { MessageDescriptor } from "@lingui/core";
import { msg, t } from "@lingui/core/macro";
import { formatLocale } from "@calibra-facil/shared/format";
import type {
  PortalAssetDetail,
  PortalOotEvent,
  PortalOotNotificationsResponse,
  PortalRequestDetail,
  PortalServiceOrderDetail,
  PortalServiceOrdersResponse,
} from "@calibra-facil/contracts/portal-client";
import type { SignalTone } from "@calibra-facil/shared/status-vocabulary";

import { ootNoticeAnchor } from "@/features/out-of-tolerance/status";
import { getServiceOrderStatus } from "@/lib/status-labels";

export type Asset = PortalAssetDetail;
export type ServiceOrderListItem = PortalServiceOrdersResponse["data"][number];
export type OotNotification = PortalOotNotificationsResponse["data"][number];

type EventOwner = "you" | "lab";

export type InstrumentEventKind =
  | "request"
  | "service-order"
  | "certificate"
  | "oot"
  | "oot-notice";

export type InstrumentEventLink =
  | { to: "/requests/$id"; id: string }
  | { to: "/service-orders/$id"; id: string }
  | { to: "/certificates/$id"; id: string };

export type InstrumentEvent = {
  id: string;
  kind: InstrumentEventKind;
  at: string;
  owner: EventOwner;
  title: string;
  code?: string;
  meta?: string;
  tone: SignalTone;
  link?: InstrumentEventLink;
  certificate?: {
    id: number;
    jobId: string;
    downloadable: boolean;
    verificationToken: string;
  };
};

function normalize(value: string | null | undefined): string {
  return (value ?? "").trim().toLocaleLowerCase(formatLocale());
}

export function serviceOrderMatchesAsset(
  order: Pick<ServiceOrderListItem, "assetName" | "assetSerialNumber">,
  asset: Pick<Asset, "name" | "serialNumber">,
): boolean {
  const serial = normalize(asset.serialNumber);
  if (!serial) return false;
  return (
    normalize(order.assetSerialNumber) === serial &&
    normalize(order.assetName) === normalize(asset.name)
  );
}

export function ootNoticeMatchesAsset(
  notice: Pick<OotNotification, "assetTag" | "assetName">,
  asset: Pick<Asset, "tag" | "name">,
): boolean {
  const tag = normalize(asset.tag);
  if (!tag || normalize(notice.assetTag) !== tag) return false;
  return notice.assetName === null
    ? true
    : normalize(notice.assetName) === normalize(asset.name);
}

function requestsForAsset(
  requests: ReadonlyArray<PortalRequestDetail>,
  assetId: number,
): Array<PortalRequestDetail> {
  return requests.filter((request) =>
    request.items.some((item) => item.assetId === assetId),
  );
}

const SERVICE_ORDER_EVENTS: Record<
  string,
  { title: MessageDescriptor; owner: EventOwner; tone: SignalTone }
> = {
  "service_order.created": {
    title: msg`Instrumento recebido`,
    owner: "lab",
    tone: "info",
  },
  "service_order.evaluation_completed": {
    title: msg`Avaliação concluída`,
    owner: "lab",
    tone: "info",
  },
  "service_order.quote_sent": {
    title: msg`Orçamento enviado para sua aprovação`,
    owner: "lab",
    tone: "warning",
  },
  "service_order.quote_approved_by_client": {
    title: msg`Orçamento aprovado`,
    owner: "you",
    tone: "ok",
  },
  "service_order.quote_rejected_by_client": {
    title: msg`Orçamento recusado`,
    owner: "you",
    tone: "critical",
  },
  "service_order.quote_approved_manually": {
    title: msg`Orçamento aprovado (registrado pelo laboratório)`,
    owner: "lab",
    tone: "ok",
  },
  "service_order.quote_rejected_manually": {
    title: msg`Orçamento recusado (registrado pelo laboratório)`,
    owner: "lab",
    tone: "critical",
  },
  "service_order.repair_finished": {
    title: msg`Reparo concluído`,
    owner: "lab",
    tone: "info",
  },
  "service_order.ready_for_pickup": {
    title: msg`Pronto para retirada`,
    owner: "lab",
    tone: "ok",
  },
  "service_order.delivered": {
    title: msg`Instrumento entregue`,
    owner: "lab",
    tone: "ok",
  },
  "service_order.canceled": {
    title: msg`Ordem de serviço cancelada`,
    owner: "lab",
    tone: "critical",
  },
};

export type InstrumentTimelineSources = {
  asset: Asset;
  requests: ReadonlyArray<PortalRequestDetail>;
  serviceOrders: ReadonlyArray<ServiceOrderListItem>;
  serviceOrderDetails: ReadonlyMap<string, PortalServiceOrderDetail>;
  ootEvents: ReadonlyArray<PortalOotEvent>;
  ootNotices: ReadonlyArray<OotNotification>;
};

function requestEvents(request: PortalRequestDetail): Array<InstrumentEvent> {
  const link: InstrumentEventLink = {
    to: "/requests/$id",
    id: request.publicId,
  };
  const code = `#${request.id}`;
  const events: Array<InstrumentEvent> = [
    {
      id: `request-${request.id}-submitted`,
      kind: "request",
      at: request.submittedAt,
      owner: "you",
      title: t`Solicitação de calibração enviada`,
      code,
      tone: "info",
      link,
      meta:
        request.items.length > 1
          ? t`${{ count: request.items.length }} instrumentos na solicitação`
          : undefined,
    },
  ];
  if (request.rejectedAt) {
    events.push({
      id: `request-${request.id}-rejected`,
      kind: "request",
      at: request.rejectedAt,
      owner: "lab",
      title: t`Solicitação recusada`,
      code,
      tone: "critical",
      link,
      meta: request.rejectionReason
        ? t`Motivo: ${{ rejectionReason: request.rejectionReason }}`
        : undefined,
    });
  }
  if (request.approvedAt) {
    events.push({
      id: `request-${request.id}-approved`,
      kind: "request",
      at: request.approvedAt,
      owner: "lab",
      title: t`Solicitação aceita`,
      code,
      tone: "ok",
      link,
    });
  }
  if (request.convertedAt) {
    events.push({
      id: `request-${request.id}-converted`,
      kind: "request",
      at: request.convertedAt,
      owner: "lab",
      title: t`Calibração programada`,
      code,
      tone: "info",
      link,
    });
  }
  return events;
}

function serviceOrderEvents(
  order: ServiceOrderListItem,
  detail: PortalServiceOrderDetail | undefined,
): Array<InstrumentEvent> {
  const link: InstrumentEventLink = {
    to: "/service-orders/$id",
    id: order.publicId,
  };
  const code = order.serviceOrderNumber;
  const statusLabel = getServiceOrderStatus(order.status).label;
  const currentStatus = t`Situação atual: ${{ statusLabel }}`;

  const detailEvents = (detail?.events ?? []).flatMap(
    (event): Array<InstrumentEvent> => {
      const meta = SERVICE_ORDER_EVENTS[event.eventType];
      if (!meta) return [];
      return [
        {
          id: `service-order-${order.publicId}-${event.id}`,
          kind: "service-order",
          at: event.createdAt,
          owner: meta.owner,
          title: i18n._(meta.title),
          code,
          tone: meta.tone,
          link,
        },
      ];
    },
  );

  const events: Array<InstrumentEvent> =
    detailEvents.length > 0
      ? detailEvents
      : [
          {
            id: `service-order-${order.publicId}-opened`,
            kind: "service-order",
            at: order.openedAt,
            owner: "lab",
            title: t`Instrumento recebido`,
            code,
            tone: "info",
            link,
          },
          ...(order.readyAt
            ? [
                {
                  id: `service-order-${order.publicId}-ready`,
                  kind: "service-order" as const,
                  at: order.readyAt,
                  owner: "lab" as const,
                  title: t`Pronto para retirada`,
                  code,
                  tone: "ok" as const,
                  link,
                },
              ]
            : []),
        ];

  const newest = newestFirst(events)[0];
  return events.map((event) =>
    event === newest ? { ...event, meta: currentStatus } : event,
  );
}

function certificateEvents(asset: Asset): Array<InstrumentEvent> {
  return asset.certificates.flatMap((certificate): Array<InstrumentEvent> => {
    if (!certificate.approvedAt) return [];
    return [
      {
        id: `certificate-${certificate.id}`,
        kind: "certificate",
        at: certificate.approvedAt,
        owner: "lab",
        title: t`Certificado emitido`,
        code: certificate.jobId,
        meta: certificate.serviceName,
        tone: "ok",
        link: { to: "/certificates/$id", id: certificate.jobId },
        certificate: {
          id: certificate.id,
          jobId: certificate.jobId,
          downloadable: Boolean(certificate.certificateUrl),
          verificationToken: certificate.verificationToken,
        },
      },
    ];
  });
}

const OOT_DECISION_TONE: Record<
  NonNullable<PortalOotEvent["assessmentDecision"]>,
  SignalTone
> = {
  NO_IMPACT: "ok",
  IMPACT_CONTAINED: "warning",
  IMPACT_ESCALATED: "critical",
};

function ootEventEvents(event: PortalOotEvent): Array<InstrumentEvent> {
  const events: Array<InstrumentEvent> = [
    {
      id: `oot-${event.id}-detected`,
      kind: "oot",
      at: event.detectedAt,
      owner: "lab",
      title: t`Chegou fora de tolerância`,
      meta: t`Na calibração do certificado ${{ jobIdentifier: event.jobIdentifier }}`,
      tone: "critical",
    },
  ];
  if (event.assessmentCreatedAt && event.assessmentDecision) {
    events.push({
      id: `oot-${event.id}-assessed`,
      kind: "oot",
      at: event.assessmentCreatedAt,
      owner: "you",
      title: t`Avaliação de impacto registrada`,
      meta: event.assessmentBy
        ? t`Por ${{ assessmentBy: event.assessmentBy }}`
        : undefined,
      tone: OOT_DECISION_TONE[event.assessmentDecision],
    });
  }
  return events;
}

function ootNoticeEvents(notice: OotNotification): Array<InstrumentEvent> {
  const events: Array<InstrumentEvent> = [];
  if (notice.sentAt) {
    events.push({
      id: `${ootNoticeAnchor(notice)}-sent`,
      kind: "oot-notice",
      at: notice.sentAt,
      owner: "lab",
      title: t`Aviso de fora de tolerância enviado`,
      code: notice.ncNumber,
      meta: notice.affectedScope ?? undefined,
      tone: notice.status === "ACKNOWLEDGED" ? "neutral" : "warning",
    });
  }
  if (notice.acknowledgedAt) {
    events.push({
      id: `${ootNoticeAnchor(notice)}-acknowledged`,
      kind: "oot-notice",
      at: notice.acknowledgedAt,
      owner: "you",
      title: t`Ciência do aviso confirmada`,
      code: notice.ncNumber,
      tone: "ok",
    });
  }
  return events;
}

function timeOf(event: Pick<InstrumentEvent, "at">): number {
  const time = new Date(event.at).getTime();
  return Number.isNaN(time) ? 0 : time;
}

function newestFirst<T extends Pick<InstrumentEvent, "at">>(
  events: ReadonlyArray<T>,
): Array<T> {
  // oxlint-disable-next-line unicorn/no-array-sort
  return [...events].sort((left, right) => timeOf(right) - timeOf(left));
}

export function buildInstrumentTimeline(
  sources: InstrumentTimelineSources,
): Array<InstrumentEvent> {
  const { asset } = sources;
  const events: Array<InstrumentEvent> = [
    ...requestsForAsset(sources.requests, asset.id).flatMap(requestEvents),
    ...sources.serviceOrders
      .filter((order) => serviceOrderMatchesAsset(order, asset))
      .flatMap((order) =>
        serviceOrderEvents(
          order,
          sources.serviceOrderDetails.get(order.publicId),
        ),
      ),
    ...certificateEvents(asset),
    ...sources.ootEvents
      .filter((event) => event.assetId === asset.id)
      .flatMap(ootEventEvents),
    ...sources.ootNotices
      .filter((notice) => ootNoticeMatchesAsset(notice, asset))
      .flatMap(ootNoticeEvents),
  ];
  return newestFirst(events);
}

const FINISHED_SERVICE_ORDER = new Set(["delivered", "closed", "canceled"]);

export type InstrumentNextAction =
  | { kind: "acknowledge"; notice: OotNotification }
  | { kind: "assess"; event: PortalOotEvent }
  | { kind: "quote"; order: ServiceOrderListItem }
  | { kind: "in-lab"; order: ServiceOrderListItem | null }
  | { kind: "request" }
  | { kind: "none" };

export function instrumentNextAction(
  sources: Pick<
    InstrumentTimelineSources,
    "asset" | "serviceOrders" | "ootEvents" | "ootNotices"
  >,
): InstrumentNextAction {
  const { asset } = sources;
  const notice = sources.ootNotices.find(
    (candidate) =>
      candidate.status === "SENT" && ootNoticeMatchesAsset(candidate, asset),
  );
  if (notice) return { kind: "acknowledge", notice };

  const openEvent = sources.ootEvents.find(
    (event) => event.assetId === asset.id && event.status === "OPEN",
  );
  if (openEvent) return { kind: "assess", event: openEvent };

  const orders = sources.serviceOrders.filter(
    (order) =>
      serviceOrderMatchesAsset(order, asset) &&
      !FINISHED_SERVICE_ORDER.has(order.status),
  );
  const quote = orders.find(
    (order) => order.status === "awaiting_quote_approval",
  );
  if (quote) return { kind: "quote", order: quote };

  if (asset.inLab) return { kind: "in-lab", order: orders[0] ?? null };
  if (asset.status !== "ACTIVE") return { kind: "none" };
  return { kind: "request" };
}

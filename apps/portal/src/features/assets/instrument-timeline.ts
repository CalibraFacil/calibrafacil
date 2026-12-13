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

/**
 * The instrument page's evidence: one time-ordered list of what happened to
 * this instrument, built from every source the portal API exposes (spec §3.9).
 * Pure: the page fetches the sources, this module matches them to the
 * instrument and turns them into events, newest first.
 *
 * Every event names who acted ("Você" or the laboratory). An event never draws
 * a link the API does not have: a request and a service order for the same
 * instrument are separate events, and a service order is never tied to a
 * certificate here.
 *
 * Matching. Certificates and out-of-tolerance events carry the asset id. A
 * request carries it only in its detail (`items[].assetId`). A service order
 * and an out-of-tolerance notice carry only the instrument's name, serial or
 * tag, so they match on those (exactly, ignoring case and outer spaces); the
 * portal lists take no `assetId` filter yet [API].
 */

export type Asset = PortalAssetDetail;
export type ServiceOrderListItem = PortalServiceOrdersResponse["data"][number];
export type OotNotification = PortalOotNotificationsResponse["data"][number];

/** Who acted: the customer ("Você") or the laboratory. */
type EventOwner = "you" | "lab";

export type InstrumentEventKind =
  | "request"
  | "service-order"
  | "certificate"
  | "oot"
  | "oot-notice";

/** Where an event leads, as a portal route (the page turns it into a Link). */
export type InstrumentEventLink =
  | { to: "/requests/$id"; id: string }
  | { to: "/service-orders/$id"; id: string }
  | { to: "/certificates/$id"; id: string };

export type InstrumentEvent = {
  /** Stable across refetches ("request-12-submitted"). */
  id: string;
  kind: InstrumentEventKind;
  /** ISO instant. */
  at: string;
  owner: EventOwner;
  title: string;
  /** A code shown in mono after the title ("OS-2026-0003"). */
  code?: string;
  /** One muted line ("Situação atual: Em calibração", the refusal reason). */
  meta?: string;
  tone: SignalTone;
  link?: InstrumentEventLink;
  /** Certificate events: what the row offers (download, verification link). */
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

/**
 * A service order of the list is this instrument's when its instrument has
 * the same serial number and name. Without a serial on either side nothing
 * matches: a name alone is not an identity.
 */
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

/** A notice is this instrument's when it names the same tag (and the same name, when it names one). */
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

/** The requests whose items include this instrument. */
function requestsForAsset(
  requests: ReadonlyArray<PortalRequestDetail>,
  assetId: number,
): Array<PortalRequestDetail> {
  return requests.filter((request) =>
    request.items.some((item) => item.assetId === assetId),
  );
}

/**
 * The service-order events a customer reads, with who acted. Internal steps
 * (technician assigned, views, e-mails) are left out.
 */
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
  /** Request details (any; the builder keeps the ones naming this asset). */
  requests: ReadonlyArray<PortalRequestDetail>;
  /** Service orders of the list (any; the builder keeps this asset's). */
  serviceOrders: ReadonlyArray<ServiceOrderListItem>;
  /** Loaded details by `publicId`; without one the list's dates stand in. */
  serviceOrderDetails: ReadonlyMap<string, PortalServiceOrderDetail>;
  ootEvents: ReadonlyArray<PortalOotEvent>;
  ootNotices: ReadonlyArray<OotNotification>;
};

function requestEvents(request: PortalRequestDetail): Array<InstrumentEvent> {
  const link: InstrumentEventLink = {
    to: "/requests/$id",
    id: String(request.id),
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
  const currentStatus = t`Situação atual: ${{ statusLabel: order.statusLabel }}`;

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
          // Without the detail's events, the list's own dates.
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

  // The order's current status rides on its newest event, once.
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
      // The job code is the certificate's number in the portal.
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
  // Ids from the notice numbers: `notice.id` is the acknowledgement token.
  const events: Array<InstrumentEvent> = [];
  // A notice the lab has not sent yet is internal.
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

/** Newest first; ties keep their order (stable sort). */
function newestFirst<T extends Pick<InstrumentEvent, "at">>(
  events: ReadonlyArray<T>,
): Array<T> {
  // oxlint-disable-next-line unicorn/no-array-sort -- ES2022 lib (no toSorted); this sorts a copy.
  return [...events].sort((left, right) => timeOf(right) - timeOf(left));
}

/** The instrument's events from every source, newest first. */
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

/** Service orders still in progress (not delivered, closed or canceled). */
const FINISHED_SERVICE_ORDER = new Set(["delivered", "closed", "canceled"]);

export type InstrumentNextAction =
  /** A §7.10 notice waits for the customer's acknowledgement. */
  | { kind: "acknowledge"; notice: OotNotification }
  /** An out-of-tolerance event waits for the customer's impact assessment. */
  | { kind: "assess"; event: PortalOotEvent }
  /** A quote of this instrument's order waits for the customer's decision. */
  | { kind: "quote"; order: ServiceOrderListItem }
  /** At the laboratory; the order (when one matches) says where it stands. */
  | { kind: "in-lab"; order: ServiceOrderListItem | null }
  /** Nothing waits on anyone: the next calibration is the customer's to ask for. */
  | { kind: "request" }
  /** Retired or otherwise inactive: nothing to ask for. */
  | { kind: "none" };

/**
 * The one thing this instrument waits on the customer for, most binding
 * first: a regulatory acknowledgement, then an impact assessment, then a
 * quote, then (when nothing is in progress) the next calibration.
 */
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

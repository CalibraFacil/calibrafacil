import { describe, expect, it } from "vitest";
import {
  buildPortalAssetDetail,
  buildPortalOotEvent,
  buildPortalRequestDetail,
  buildPortalServiceOrderDetail,
  buildPortalServiceOrdersResponse,
} from "@calibra-facil/contracts/fixtures";

import {
  buildInstrumentTimeline,
  instrumentNextAction,
  ootNoticeMatchesAsset,
  serviceOrderMatchesAsset,
  type InstrumentTimelineSources,
  type OotNotification,
  type ServiceOrderListItem,
} from "./instrument-timeline";

const asset = buildPortalAssetDetail({
  id: 11,
  name: "Balança da expedição",
  serialNumber: "SHM-88213",
  tag: "BAL-002",
  inLab: false,
  status: "ACTIVE",
  certificates: [],
  certificateCount: 0,
});

function order(
  overrides: Partial<ServiceOrderListItem> = {},
): ServiceOrderListItem {
  const base = buildPortalServiceOrdersResponse().data[0];
  if (!base) throw new Error("fixture without a service order");
  return {
    ...base,
    publicId: "so-1",
    serviceOrderNumber: "OS-2026-0003",
    status: "calibration_in_progress",
    statusLabel: "Em calibração",
    openedAt: "2026-11-01T12:00:00.000Z",
    readyAt: null,
    assetName: "Balança da expedição",
    assetSerialNumber: "SHM-88213",
    ...overrides,
  };
}

function notice(overrides: Partial<OotNotification> = {}): OotNotification {
  return {
    id: "tok-1",
    ncNumber: "NC-2026-0007",
    certificateNumber: null,
    affectedScope: null,
    status: "SENT",
    sentAt: "2026-12-03T12:00:00.000Z",
    acknowledgedAt: null,
    acknowledgedVia: null,
    createdAt: "2026-12-03T12:00:00.000Z",
    assetName: "Balança da expedição",
    assetTag: "BAL-002",
    unitName: null,
    ...overrides,
  };
}

function requestItem(assetId: number) {
  const base = buildPortalRequestDetail().items[0];
  if (!base) throw new Error("fixture without a request item");
  return { ...base, assetId };
}

function sources(
  overrides: Partial<InstrumentTimelineSources> = {},
): InstrumentTimelineSources {
  return {
    asset,
    requests: [],
    serviceOrders: [],
    serviceOrderDetails: new Map(),
    ootEvents: [],
    ootNotices: [],
    ...overrides,
  };
}

describe("matching sources that carry no asset id", () => {
  it("matches a service order by serial and name, ignoring case and outer spaces", () => {
    expect(
      serviceOrderMatchesAsset(
        order({
          assetSerialNumber: " shm-88213 ",
          assetName: "BALANÇA DA EXPEDIÇÃO",
        }),
        asset,
      ),
    ).toBe(true);
    expect(
      serviceOrderMatchesAsset(order({ assetSerialNumber: "OTHER" }), asset),
    ).toBe(false);
    expect(
      serviceOrderMatchesAsset(order({ assetName: "Outra balança" }), asset),
    ).toBe(false);
  });

  it("never matches on a name alone (an instrument without a serial)", () => {
    expect(
      serviceOrderMatchesAsset(order({ assetSerialNumber: "" }), {
        ...asset,
        serialNumber: "",
      }),
    ).toBe(false);
  });

  it("matches a notice by tag (and name when the notice names one)", () => {
    expect(ootNoticeMatchesAsset(notice(), asset)).toBe(true);
    expect(ootNoticeMatchesAsset(notice({ assetName: null }), asset)).toBe(
      true,
    );
    expect(ootNoticeMatchesAsset(notice({ assetTag: "BAL-003" }), asset)).toBe(
      false,
    );
    expect(ootNoticeMatchesAsset(notice({ assetName: "Outra" }), asset)).toBe(
      false,
    );
  });
});

describe("buildInstrumentTimeline", () => {
  it("keeps only this instrument's requests and names the customer as their owner", () => {
    const mine = buildPortalRequestDetail({
      id: 41,
      submittedAt: "2026-11-20T12:00:00.000Z",
      approvedAt: "2026-11-21T12:00:00.000Z",
      items: [requestItem(11)],
    });
    const other = buildPortalRequestDetail({
      id: 42,
      items: [requestItem(99)],
    });

    const events = buildInstrumentTimeline(
      sources({ requests: [mine, other] }),
    );

    expect(events.map((event) => [event.id, event.owner])).toEqual([
      ["request-41-approved", "lab"],
      ["request-41-submitted", "you"],
    ]);
  });

  it("shows a service order by its own events with the current status on the newest, never as a link to a certificate", () => {
    const detail = buildPortalServiceOrderDetail({
      events: [
        {
          id: 1,
          eventType: "service_order.created",
          createdAt: "2026-11-01T12:00:00.000Z",
        },
        {
          id: 2,
          eventType: "service_order.technician_assigned",
          createdAt: "2026-11-01T13:00:00.000Z",
        },
        {
          id: 3,
          eventType: "service_order.quote_approved_by_client",
          createdAt: "2026-11-03T12:00:00.000Z",
        },
      ],
    });

    const events = buildInstrumentTimeline(
      sources({
        serviceOrders: [
          order(),
          order({ publicId: "so-2", assetSerialNumber: "X" }),
        ],
        serviceOrderDetails: new Map([["so-1", detail]]),
      }),
    );

    expect(
      events.map((event) => [event.title, event.owner, event.meta]),
    ).toEqual([
      ["Orçamento aprovado", "you", "Situação atual: Em calibração"],
      ["Instrumento recebido", "lab", undefined],
    ]);
    expect(
      events.every((event) => event.link?.to === "/service-orders/$id"),
    ).toBe(true);
  });

  it("falls back to the list's dates while the order's detail is not loaded", () => {
    const events = buildInstrumentTimeline(
      sources({
        serviceOrders: [order({ readyAt: "2026-11-10T12:00:00.000Z" })],
      }),
    );
    expect(events.map((event) => event.title)).toEqual([
      "Pronto para retirada",
      "Instrumento recebido",
    ]);
  });

  it("lists the out-of-tolerance event and the customer's assessment, and a notice with its acknowledgement", () => {
    const event = buildPortalOotEvent({
      id: 7,
      assetId: 11,
      detectedAt: "2026-12-01T12:00:00.000Z",
      assessmentDecision: "NO_IMPACT",
      assessmentCreatedAt: "2026-12-05T12:00:00.000Z",
      status: "ASSESSED",
    });
    const foreign = buildPortalOotEvent({ id: 8, assetId: 99 });

    const events = buildInstrumentTimeline(
      sources({
        ootEvents: [event, foreign],
        ootNotices: [
          notice({
            status: "ACKNOWLEDGED",
            acknowledgedAt: "2026-12-04T12:00:00.000Z",
          }),
        ],
      }),
    );

    expect(events.map((item) => [item.title, item.owner])).toEqual([
      ["Avaliação de impacto registrada", "you"],
      ["Ciência do aviso confirmada", "you"],
      ["Aviso de fora de tolerância enviado", "lab"],
      ["Chegou fora de tolerância", "lab"],
    ]);
  });

  it("orders every source newest first", () => {
    const events = buildInstrumentTimeline(
      sources({
        asset: {
          ...asset,
          certificates: [
            {
              id: 1,
              jobId: "CAL-2026-9006",
              certificateName: null,
              status: "APPROVED",
              performedAt: "2026-11-11T12:00:00.000Z",
              approvedAt: "2026-11-12T12:00:00.000Z",
              certificateUrl: "key.pdf",
              verificationToken: "tok",
              serviceName: "Calibração",
              labName: "Lab",
            },
          ],
          certificateCount: 1,
        },
        serviceOrders: [order()],
      }),
    );
    expect(events.map((event) => event.kind)).toEqual([
      "certificate",
      "service-order",
    ]);
    expect(events[0]?.certificate).toEqual({
      id: 1,
      jobId: "CAL-2026-9006",
      downloadable: true,
      verificationToken: "tok",
    });
  });
});

describe("instrumentNextAction", () => {
  it("puts a pending notice before everything else", () => {
    const action = instrumentNextAction(
      sources({
        ootNotices: [notice()],
        ootEvents: [buildPortalOotEvent({ assetId: 11, status: "OPEN" })],
        serviceOrders: [order({ status: "awaiting_quote_approval" })],
      }),
    );
    expect(action.kind).toBe("acknowledge");
  });

  it("asks for the impact assessment before a quote", () => {
    const action = instrumentNextAction(
      sources({
        ootEvents: [buildPortalOotEvent({ assetId: 11, status: "OPEN" })],
        serviceOrders: [order({ status: "awaiting_quote_approval" })],
      }),
    );
    expect(action.kind).toBe("assess");
  });

  it("asks for the quote decision of this instrument's order", () => {
    const action = instrumentNextAction(
      sources({
        serviceOrders: [order({ status: "awaiting_quote_approval" })],
      }),
    );
    expect(action).toMatchObject({
      kind: "quote",
      order: { publicId: "so-1" },
    });
  });

  it("says the instrument is at the lab, with its open order", () => {
    const action = instrumentNextAction(
      sources({
        asset: { ...asset, inLab: true },
        serviceOrders: [
          order({ status: "delivered" }),
          order({ publicId: "so-2" }),
        ],
      }),
    );
    expect(action).toMatchObject({
      kind: "in-lab",
      order: { publicId: "so-2" },
    });
  });

  it("offers a request when nothing waits, and nothing for a retired instrument", () => {
    expect(instrumentNextAction(sources()).kind).toBe("request");
    expect(
      instrumentNextAction(sources({ asset: { ...asset, status: "SCRAPPED" } }))
        .kind,
    ).toBe("none");
  });
});

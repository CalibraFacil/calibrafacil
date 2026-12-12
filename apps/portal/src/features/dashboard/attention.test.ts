import { describe, expect, it } from "vitest";
import {
  buildPortalOotEvent,
  buildPortalOverview,
} from "@calibra-facil/contracts/fixtures";
import { splitOverdue } from "@/features/requests/overdue";
import {
  labItems,
  outOfToleranceCount,
  pendingRefusals,
  yourItems,
} from "./attention";

const NOW = new Date("2026-06-15T12:00:00.000Z");
const NO_OOT = { ootEvents: [], ootNoticesPending: 0, overdue: null };

function overdueAsset(tag: string, inLab: boolean) {
  return { publicId: `pub-${tag}`, name: `Balança ${tag}`, tag, inLab };
}

type Request = ReturnType<
  typeof buildPortalOverview
>["requests"]["recent"][number];

function request(
  id: number,
  status: Request["status"],
  submittedAt: string,
): Request {
  return { id, status, submittedAt, itemCount: 1 };
}

const ORDER = {
  id: 1,
  publicId: "so-1",
  serviceOrderNumber: "OS-1",
  status: "awaiting_quote_approval",
  openedAt: "2026-06-01T10:00:00.000Z",
  assetName: "Balança",
};

describe("pendingRefusals", () => {
  it("keeps a refusal sent in the last 30 days with nothing newer", () => {
    const recent = [request(9, "REJECTED", "2026-06-10T10:00:00.000Z")];
    expect(pendingRefusals(recent, NOW).map((r) => r.id)).toEqual([9]);
  });

  it("drops a refusal older than 30 days, whatever the all-time count", () => {
    const recent = [request(9, "REJECTED", "2026-04-01T10:00:00.000Z")];
    expect(pendingRefusals(recent, NOW)).toEqual([]);
  });

  it("drops a refusal the customer already followed with a new request", () => {
    const recent = [
      request(10, "PENDING", "2026-06-12T10:00:00.000Z"),
      request(9, "REJECTED", "2026-06-10T10:00:00.000Z"),
    ];
    expect(pendingRefusals(recent, NOW)).toEqual([]);
  });

  it("shows only the newest of two refusals in a row", () => {
    const recent = [
      request(10, "REJECTED", "2026-06-12T10:00:00.000Z"),
      request(9, "REJECTED", "2026-06-10T10:00:00.000Z"),
    ];
    const base = buildPortalOverview();
    const items = yourItems(
      { ...base, requests: { ...base.requests, recent } },
      NO_OOT,
      NOW,
    ).filter((item) => item.key.startsWith("rejected"));
    expect(items.map((item) => item.key)).toEqual(["rejected-10"]);
    expect(items[0]?.owner).toBe("you");
  });
});

describe("yourItems", () => {
  it("sends each quote to its approval page and the rest to the filtered Pedidos list", () => {
    const base = buildPortalOverview();
    const overview = {
      ...base,
      serviceOrders: {
        ...base.serviceOrders,
        awaitingQuoteApproval: 4,
        awaitingQuote: [1, 2, 3, 4].map((id) => ({
          ...ORDER,
          id,
          publicId: `so-${id}`,
        })),
      },
    };
    const quotes = yourItems(overview, NO_OOT, NOW).filter((item) =>
      item.key.startsWith("quote"),
    );
    expect(quotes.map((item) => item.key)).toEqual([
      "quote-1",
      "quote-2",
      "quote-3",
      "quotes-more",
    ]);
    expect(quotes[0]?.link).toEqual({
      to: "/service-orders/$id/quote",
      params: { id: "so-1" },
    });
    // The more-row's count is the list's: 4 waiting, 3 listed.
    expect(quotes.at(-1)).toMatchObject({
      title: "Mais 1 orçamento para aprovar",
      link: {
        to: "/requests",
        search: { tipo: "os", status: "awaiting_quote_approval" },
      },
    });
  });

  it("asks to confirm the §7.10 notices on their page, with the page's own count", () => {
    const items = yourItems(
      buildPortalOverview(),
      { ...NO_OOT, ootNoticesPending: 2 },
      NOW,
    );
    expect(items.find((item) => item.key === "oot-notices")).toMatchObject({
      title: "Confirmar 2 avisos de fora de tolerância",
      cta: "Ler e confirmar",
      link: { to: "/out-of-tolerance" },
    });
  });

  it("offers one request for the overdue instruments still with the customer, counted like the preselection", () => {
    const base = buildPortalOverview();
    // The overview counts 5 overdue; 2 of them are already at the laboratory.
    const overview = { ...base, equipment: { ...base.equipment, overdue: 5 } };
    const split = splitOverdue([
      overdueAsset("A", false),
      overdueAsset("B", true),
      overdueAsset("C", false),
      overdueAsset("D", true),
      overdueAsset("E", false),
    ]);
    const items = yourItems(overview, { ...NO_OOT, overdue: split }, NOW);
    expect(items.find((item) => item.key === "overdue")).toMatchObject({
      title: "3 instrumentos vencidos",
      subtitle: "A, C e E",
      cta: "Solicitar os 3",
      link: { to: "/requests/new", search: { vencidos: true } },
    });
    // The number stated is exactly what "?vencidos=1" preselects.
    expect(split.toRequest.map((asset) => asset.tag)).toEqual(["A", "C", "E"]);
  });

  it("asks nothing when every overdue instrument is already at the laboratory", () => {
    const split = splitOverdue([overdueAsset("B", true)]);
    const base = buildPortalOverview();
    const overview = { ...base, equipment: { ...base.equipment, overdue: 1 } };
    const items = yourItems(overview, { ...NO_OOT, overdue: split }, NOW);
    expect(items.some((item) => item.key === "overdue")).toBe(false);
    expect(
      labItems(overview, split).filter((item) =>
        item.key.startsWith("overdue-at-lab"),
      ),
    ).toEqual([
      expect.objectContaining({
        key: "overdue-at-lab-pub-B",
        owner: "lab",
        subtitle: "B · Vencido, já está no laboratório",
        link: { to: "/assets/$id", params: { id: "pub-B" } },
      }),
    ]);
  });

  it("states no overdue count before the fleet list says which are at the laboratory", () => {
    const base = buildPortalOverview();
    const overview = { ...base, equipment: { ...base.equipment, overdue: 4 } };
    const items = yourItems(overview, NO_OOT, NOW);
    expect(items.some((item) => item.key === "overdue")).toBe(false);
  });

  it("lists the impact assessments by instrument and counts each instrument once", () => {
    const events = [
      buildPortalOotEvent({ id: 1, assetPublicId: "a" }),
      buildPortalOotEvent({ id: 2, assetPublicId: "a" }),
      buildPortalOotEvent({ id: 3, assetPublicId: "b" }),
    ];
    const items = yourItems(
      buildPortalOverview(),
      { ...NO_OOT, ootEvents: events },
      NOW,
    ).filter((item) => item.key.startsWith("oot-"));
    expect(items).toHaveLength(3);
    expect(outOfToleranceCount(events)).toBe(2);
  });
});

describe("labItems", () => {
  it("lists only work whose next step is the laboratory's", () => {
    const base = buildPortalOverview();
    const overview = {
      ...base,
      requests: {
        ...base.requests,
        recent: [
          request(1, "PENDING", "2026-06-10T10:00:00.000Z"),
          request(2, "REJECTED", "2026-06-09T10:00:00.000Z"),
        ],
      },
      serviceOrders: {
        ...base.serviceOrders,
        recent: [
          { ...ORDER, id: 7, status: "calibration_in_progress" },
          { ...ORDER, id: 8, status: "awaiting_quote_approval" },
          { ...ORDER, id: 9, status: "delivered" },
        ],
      },
    };
    const items = labItems(overview);
    expect(items.map((item) => item.key)).toEqual(["request-1", "order-7"]);
    expect(items.every((item) => item.owner === "lab")).toBe(true);
  });

  it("leaves converted requests out: the conversion is their final state", () => {
    const base = buildPortalOverview();
    const overview = {
      ...base,
      requests: {
        ...base.requests,
        recent: [
          request(3, "CONVERTED", "2026-06-11T10:00:00.000Z"),
          request(4, "APPROVED", "2026-06-10T10:00:00.000Z"),
        ],
      },
      serviceOrders: { ...base.serviceOrders, recent: [] },
    };
    expect(labItems(overview).map((item) => item.key)).toEqual(["request-4"]);
  });

  it("does not list an overdue instrument twice when its order is already a row", () => {
    const base = buildPortalOverview();
    const overview = {
      ...base,
      requests: { ...base.requests, recent: [] },
      serviceOrders: {
        ...base.serviceOrders,
        recent: [
          {
            ...ORDER,
            id: 7,
            status: "calibration_in_progress",
            assetName: "Balança B",
          },
        ],
      },
    };
    const split = splitOverdue([
      overdueAsset("B", true),
      overdueAsset("C", true),
    ]);
    expect(labItems(overview, split).map((item) => item.key)).toEqual([
      "overdue-at-lab-pub-C",
      "order-7",
    ]);
  });
});

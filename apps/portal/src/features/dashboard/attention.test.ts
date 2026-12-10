import { describe, expect, it } from "vitest";
import {
  buildPortalOotEvent,
  buildPortalOverview,
} from "@calibra-facil/contracts/fixtures";
import { actionItems, pendingRefusals } from "./attention";

const NOW = new Date("2026-06-15T12:00:00.000Z");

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

  it("shows only the newest of two refusals in a row (the later one is the open question)", () => {
    const recent = [
      request(10, "REJECTED", "2026-06-12T10:00:00.000Z"),
      request(9, "REJECTED", "2026-06-10T10:00:00.000Z"),
    ];
    expect(pendingRefusals(recent, NOW).map((r) => r.id)).toEqual([10]);
    const items = actionItems(
      {
        ...buildPortalOverview(),
        requests: { ...buildPortalOverview().requests, recent },
      },
      [],
      NOW,
    ).filter((item) => item.key.startsWith("rejected"));
    expect(items.map((item) => item.key)).toEqual(["rejected-10"]);
  });
});

describe("actionItems", () => {
  it("adds a 'Mais N' row when open out-of-tolerance events pass three", () => {
    const events = [1, 2, 3, 4, 5].map((id) => buildPortalOotEvent({ id }));
    const items = actionItems(buildPortalOverview(), events, NOW);
    const oot = items.filter((item) => item.key.startsWith("oot"));
    expect(oot).toHaveLength(4);
    expect(oot.at(-1)).toMatchObject({
      key: "oot-more",
      title: "Mais 2 avaliações de impacto",
      // It opens the feed of notices, and says so.
      cta: "Ver avisos",
      link: { to: "/out-of-tolerance" },
    });
  });

  it("adds a 'Mais N' row for quotes beyond the ones listed", () => {
    const base = buildPortalOverview();
    const order = {
      id: 1,
      publicId: "so-1",
      serviceOrderNumber: "OS-1",
      status: "awaiting_quote_approval",
      openedAt: "2026-06-01T10:00:00.000Z",
      assetName: "Balança",
    };
    const overview = {
      ...base,
      serviceOrders: {
        ...base.serviceOrders,
        awaitingQuoteApproval: 4,
        awaitingQuote: [1, 2, 3, 4].map((id) => ({
          ...order,
          id,
          publicId: `so-${id}`,
        })),
      },
    };
    const quotes = actionItems(overview, [], NOW).filter((item) =>
      item.key.startsWith("quote"),
    );
    expect(quotes.map((item) => item.key)).toEqual([
      "quote-1",
      "quote-2",
      "quote-3",
      "quotes-more",
    ]);
    expect(quotes.at(-1)?.title).toBe("Mais 1 orçamento");
  });

  it("does not tell the customer to send an overdue instrument", () => {
    const base = buildPortalOverview();
    const overview = {
      ...base,
      equipment: {
        ...base.equipment,
        overdue: 5,
        attention: base.equipment.attention.map((item) => ({
          ...item,
          nextCalibrationDate: "2026-05-01T00:00:00.000Z",
        })),
      },
    };
    const items = actionItems(overview, [], NOW);
    expect(items.map((item) => item.subtitle).join(" ")).not.toMatch(
      /envie ao laboratório/i,
    );
    expect(items.find((item) => item.key === "overdue-more")?.title).toBe(
      "Mais 4 instrumentos vencidos",
    );
  });
});

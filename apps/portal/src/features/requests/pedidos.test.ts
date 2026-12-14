import { describe, expect, it } from "vitest";

import {
  mergedFetchLimit,
  mergedPageCount,
  mergePedidos,
  type PedidoRequest,
  type PedidoServiceOrder,
} from "./pedidos";

function request(id: number, submittedAt: string): PedidoRequest {
  return {
    id,
    publicId: `req-${id}`,
    status: "PENDING",
    observations: null,
    requestedDueDate: null,
    submittedAt,
    reviewedAt: null,
    approvedAt: null,
    convertedAt: null,
    customerName: "Cliente",
    itemCount: 1,
  };
}

function order(id: number, openedAt: string): PedidoServiceOrder {
  return {
    id,
    publicId: `so-${id}`,
    serviceOrderNumber: `OS-${id}`,
    status: "opened",
    statusLabel: "Aberta",
    openedAt,
    readyAt: null,
    assetName: "Paquímetro",
    assetSerialNumber: null,
  };
}

describe("mergePedidos", () => {
  const requests = [
    request(3, "2026-12-10T10:00:00Z"),
    request(2, "2026-12-05T10:00:00Z"),
    request(1, "2026-11-01T10:00:00Z"),
  ];
  const orders = [
    order(20, "2026-12-08T10:00:00Z"),
    order(10, "2026-11-20T10:00:00Z"),
  ];

  it("interleaves both lists newest first", () => {
    expect(mergePedidos(requests, orders, 1, 10).map((row) => row.key)).toEqual(
      ["solicitacao-3", "os-20", "solicitacao-2", "os-10", "solicitacao-1"],
    );
  });

  it("slices the page out of the union", () => {
    expect(mergePedidos(requests, orders, 2, 2).map((row) => row.key)).toEqual([
      "solicitacao-2",
      "os-10",
    ]);
  });

  it("asks each endpoint for every row up to the page, never past the API ceiling", () => {
    expect(mergedFetchLimit(1, 20)).toBe(20);
    expect(mergedFetchLimit(3, 20)).toBe(60);
    expect(mergedFetchLimit(9, 20)).toBe(100);
    expect(mergedPageCount(250, 20)).toBe(5);
    expect(mergedPageCount(41, 20)).toBe(3);
  });
});

import { SERVICE_ORDER_STATUS } from "@calibra-facil/shared/service-orders";
import { describe, expect, it } from "vitest";
import { getServiceOrderStatus } from "./status-labels";

describe("getServiceOrderStatus", () => {
  it("reads every known status's tone from the shared vocabulary", () => {
    for (const status of SERVICE_ORDER_STATUS.states) {
      expect(getServiceOrderStatus(status).tone).toBe(
        SERVICE_ORDER_STATUS.tone(status),
      );
    }
  });

  it("keeps the shared labels except where the customer is the actor", () => {
    expect(getServiceOrderStatus("awaiting_quote_approval").label).toBe(
      "Aguardando sua aprovação",
    );
    expect(getServiceOrderStatus("ready_for_pickup").label).toBe(
      SERVICE_ORDER_STATUS.label("ready_for_pickup"),
    );
  });

  it("shows an unknown status as unknown instead of as a plausible state", () => {
    expect(getServiceOrderStatus("ARCHIVED")).toEqual({
      label: "Status desconhecido (ARCHIVED)",
      tone: "warning",
    });
  });
});

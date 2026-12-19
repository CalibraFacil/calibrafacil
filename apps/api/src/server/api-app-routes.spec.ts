import { describe, expect, it } from "vitest";
import { ENDPOINT_GROUPS, endpointLabel } from "@calibra-facil/contracts";
import { einvoiceDeliveryEndpoints } from "@calibra-facil/contracts/einvoice-delivery";
import { PORTAL_ENDPOINT_GROUPS } from "@calibra-facil/contracts/portal-client";
import { createApiApp } from "../app";
import { testMethodEngine } from "../../test/method-engine";

describe("endpoint definitions", () => {
  it("are all served, at their method and path", () => {
    const served = new Set(
      createApiApp({ methodEngine: testMethodEngine }).routes.map(
        (route) => `${route.method} ${route.path}`,
      ),
    );
    const defined = [
      ...Object.values(ENDPOINT_GROUPS),
      ...Object.values(PORTAL_ENDPOINT_GROUPS),
      einvoiceDeliveryEndpoints,
    ].flatMap((group) => Object.values(group).map((def) => endpointLabel(def)));

    expect(defined.length).toBeGreaterThan(0);
    expect(defined.filter((label) => !served.has(label))).toEqual([]);
  });

  it("serve no template leftover (GET /hello answered a greeting nobody calls)", () => {
    const served = createApiApp({ methodEngine: testMethodEngine }).routes.map(
      (route) => `${route.method} ${route.path}`,
    );
    expect(served).not.toContain("GET /hello");
  });
});

import { describe, expect, it } from "vitest";
import { normalizeContaAzulConnectionConfig } from "@calibra-facil/shared";

describe("Conta Azul partial enabledTargets merge", () => {
  it("preserves other enabledTargets when toggling one domain off", () => {
    const initial = normalizeContaAzulConnectionConfig({
      enabledTargets: {
        customers: true,
        suppliers: true,
        transporters: true,
        services: true,
        billingDocuments: true,
        payables: true,
      },
    });

    const partial = { suppliers: false };
    const next = normalizeContaAzulConnectionConfig({
      ...initial,
      enabledTargets: { ...initial.enabledTargets, ...partial },
    });

    expect(next.enabledTargets).toMatchObject({
      customers: true,
      suppliers: false,
      transporters: true,
      services: true,
      billingDocuments: true,
      payables: true,
    });
  });

  it("preserves other enabledTargets when toggling one domain on", () => {
    const initial = normalizeContaAzulConnectionConfig({
      enabledTargets: {
        customers: true,
        suppliers: false,
        transporters: false,
        billingDocuments: true,
        payables: true,
      },
    });

    const next = normalizeContaAzulConnectionConfig({
      ...initial,
      enabledTargets: {
        ...initial.enabledTargets,
        transporters: true,
      },
    });

    expect(next.enabledTargets).toMatchObject({
      customers: true,
      suppliers: false,
      transporters: true,
      billingDocuments: true,
      payables: true,
    });
  });

  it("keeps the existing config when no enabledTargets partial is provided", () => {
    const initial = normalizeContaAzulConnectionConfig({
      enabledTargets: { customers: true, suppliers: true, payables: true },
    });

    const next = normalizeContaAzulConnectionConfig({
      ...initial,
    });

    expect(next.enabledTargets).toMatchObject({
      customers: true,
      suppliers: true,
      payables: true,
    });
  });
});

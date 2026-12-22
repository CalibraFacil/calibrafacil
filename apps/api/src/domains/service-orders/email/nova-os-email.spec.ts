import { describe, it, expect, vi, beforeEach } from "vitest";
import type { NovaOsEmailDispatchInput } from "./nova-os-email-dispatch";

const { mockSendSOEmail, mockGetLabEmailBrand, mockNovaOsEmail } = vi.hoisted(
  () => ({
    mockSendSOEmail: vi
      .fn()
      .mockResolvedValue({ sent: true, emailId: "email-id-1" }),
    mockGetLabEmailBrand: vi.fn().mockResolvedValue(undefined),
    mockNovaOsEmail: vi.fn().mockReturnValue("nova-os-element"),
  }),
);

vi.mock("@calibra-facil/notifications", () => ({
  sendServiceOrderCustomerEmail: mockSendSOEmail,
  getLabEmailBrand: mockGetLabEmailBrand,
}));

vi.mock("@calibra-facil/email", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@calibra-facil/email")>()),
  ServiceOrderCreatedEmail: mockNovaOsEmail,
}));

import { dispatchNovaOsEmail } from "./nova-os-email-dispatch";

function makeInput(
  overrides: Partial<NovaOsEmailDispatchInput> = {},
): NovaOsEmailDispatchInput {
  return {
    serviceOrderId: 1,
    serviceOrderNumber: "OS-2024-001",
    organizationId: "org-1",
    publicId: "pub-abc-123",
    customerId: 101,
    clientContactSnapshot: { email: "cliente@example.com", name: "Contato" },
    customerName: "Cliente Teste",
    customerEmail: "customer@example.com",
    assetManufacturer: "Mettler Toledo",
    assetModel: "XS105",
    assetSerialNumber: "SN-9876",
    openedAt: new Date("2026-06-19T12:00:00.000Z"),
    claimedDefect: "Não liga",
    ...overrides,
  };
}

describe("REQ-SOEMAIL-011: nova OS email sent on service order creation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSendSOEmail.mockResolvedValue({ sent: true, emailId: "email-id-1" });
    mockGetLabEmailBrand.mockResolvedValue({
      name: "Lab Acme",
      isWhiteLabel: true,
    });
    mockNovaOsEmail.mockReturnValue("nova-os-element");
  });

  it("REQ-SOEMAIL-011: calls sendServiceOrderCustomerEmail after creation", async () => {
    const input = makeInput();
    await dispatchNovaOsEmail(input);

    expect(mockSendSOEmail).toHaveBeenCalledTimes(1);
  });

  it("REQ-SOEMAIL-011: email subject contains the OS number", async () => {
    const input = makeInput({ serviceOrderNumber: "OS-2026-099" });
    await dispatchNovaOsEmail(input);

    const call = mockSendSOEmail.mock.calls[0];
    expect(call).toBeDefined();
    if (!call) throw new Error("expected call");
    const emailInput = call[0];
    expect(emailInput.subject("pt-BR")).toContain("OS-2026-099");
  });

  it("REQ-SOEMAIL-011: renderEmail callback passes serviceOrderNumber to ServiceOrderCreatedEmail", async () => {
    const input = makeInput({ serviceOrderNumber: "OS-2024-042" });
    await dispatchNovaOsEmail(input);

    const call = mockSendSOEmail.mock.calls[0];
    expect(call).toBeDefined();
    if (!call) throw new Error("expected call");
    const emailInput = call[0];
    const ctx = {
      serviceOrder: {
        id: input.serviceOrderId,
        publicId: input.publicId,
        organizationId: input.organizationId,
        customerId: input.customerId,
        serviceOrderNumber: input.serviceOrderNumber,
        clientContactSnapshot: input.clientContactSnapshot,
      },
      customer: {
        id: input.customerId,
        name: input.customerName,
        email: input.customerEmail,
      },
      brand: { name: "Lab Acme", isWhiteLabel: true },
    };
    emailInput.renderEmail(ctx);
    expect(mockNovaOsEmail).toHaveBeenCalledWith(
      expect.objectContaining({ serviceOrderNumber: "OS-2024-042" }),
    );
  });

  it("REQ-SOEMAIL-011: renderEmail passes asset brand/manufacturer to ServiceOrderCreatedEmail", async () => {
    const input = makeInput({
      assetManufacturer: "Shimadzu",
      assetModel: "BX-520",
      assetSerialNumber: "SN-1111",
    });
    await dispatchNovaOsEmail(input);

    const call = mockSendSOEmail.mock.calls[0];
    expect(call).toBeDefined();
    if (!call) throw new Error("expected call");
    const emailInput = call[0];
    const ctx = {
      serviceOrder: {
        id: input.serviceOrderId,
        publicId: input.publicId,
        organizationId: input.organizationId,
        customerId: input.customerId,
        serviceOrderNumber: input.serviceOrderNumber,
        clientContactSnapshot: input.clientContactSnapshot,
      },
      customer: {
        id: input.customerId,
        name: input.customerName,
        email: input.customerEmail,
      },
      brand: undefined,
    };
    emailInput.renderEmail(ctx);
    expect(mockNovaOsEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        assetManufacturer: "Shimadzu",
        assetModel: "BX-520",
        assetSerialNumber: "SN-1111",
      }),
    );
  });

  it("REQ-SOEMAIL-011: renderEmail passes the intake instant, which the template writes in the recipient's language and the lab's zone", async () => {
    const input = makeInput({
      openedAt: new Date("2026-06-19T01:30:00.000Z"),
    });
    await dispatchNovaOsEmail(input);

    const call = mockSendSOEmail.mock.calls[0];
    expect(call).toBeDefined();
    if (!call) throw new Error("expected call");
    const emailInput = call[0];
    const ctx = {
      serviceOrder: {
        id: input.serviceOrderId,
        publicId: input.publicId,
        organizationId: input.organizationId,
        customerId: input.customerId,
        serviceOrderNumber: input.serviceOrderNumber,
        clientContactSnapshot: input.clientContactSnapshot,
      },
      customer: {
        id: input.customerId,
        name: input.customerName,
        email: input.customerEmail,
      },
      brand: undefined,
    };
    emailInput.renderEmail(ctx);
    const [firstCall] = mockNovaOsEmail.mock.calls;
    if (!firstCall) throw new Error("expected a call");
    const callArgs = firstCall[0];
    expect(callArgs.intakeDate).toEqual(new Date("2026-06-19T01:30:00.000Z"));
  });

  it("REQ-SOEMAIL-011: renderEmail passes claimedDefect to ServiceOrderCreatedEmail", async () => {
    const input = makeInput({ claimedDefect: "Balança descalibrada" });
    await dispatchNovaOsEmail(input);

    const call = mockSendSOEmail.mock.calls[0];
    expect(call).toBeDefined();
    if (!call) throw new Error("expected call");
    const emailInput = call[0];
    const ctx = {
      serviceOrder: {
        id: input.serviceOrderId,
        publicId: input.publicId,
        organizationId: input.organizationId,
        customerId: input.customerId,
        serviceOrderNumber: input.serviceOrderNumber,
        clientContactSnapshot: input.clientContactSnapshot,
      },
      customer: {
        id: input.customerId,
        name: input.customerName,
        email: input.customerEmail,
      },
      brand: undefined,
    };
    emailInput.renderEmail(ctx);
    expect(mockNovaOsEmail).toHaveBeenCalledWith(
      expect.objectContaining({ claimedDefect: "Balança descalibrada" }),
    );
  });

  it("REQ-SOEMAIL-011: resolves the lab brand via getLabEmailBrand(organizationId)", async () => {
    const input = makeInput({ organizationId: "org-xyz" });
    await dispatchNovaOsEmail(input);

    expect(mockGetLabEmailBrand).toHaveBeenCalledWith("org-xyz");
  });
});

describe("REQ-SOEMAIL-012: no contact email → skip, creation success unchanged", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetLabEmailBrand.mockResolvedValue(undefined);
  });

  it("REQ-SOEMAIL-012: does not throw when sendServiceOrderCustomerEmail returns skipped", async () => {
    mockSendSOEmail.mockResolvedValue({
      sent: false,
      skipped: true,
      skipReason: "No valid recipient address could be resolved",
    });

    const input = makeInput({
      clientContactSnapshot: null,
      customerEmail: null,
    });

    await expect(dispatchNovaOsEmail(input)).resolves.not.toThrow();
  });

  it("REQ-SOEMAIL-012: does not throw when sendServiceOrderCustomerEmail returns an error result", async () => {
    mockSendSOEmail.mockResolvedValue({
      sent: false,
      error: "Transport failure",
    });

    const input = makeInput();

    await expect(dispatchNovaOsEmail(input)).resolves.not.toThrow();
  });

  it("REQ-SOEMAIL-012: does not throw when sendServiceOrderCustomerEmail throws unexpectedly", async () => {
    mockSendSOEmail.mockRejectedValueOnce(new Error("Unexpected crash"));

    const input = makeInput();

    await expect(dispatchNovaOsEmail(input)).resolves.not.toThrow();
  });

  it("REQ-SOEMAIL-012: does not throw when getLabEmailBrand throws", async () => {
    mockGetLabEmailBrand.mockRejectedValueOnce(new Error("DB error"));

    const input = makeInput();

    await expect(dispatchNovaOsEmail(input)).resolves.not.toThrow();
  });
});

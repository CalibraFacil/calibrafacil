import { describe, it, expect } from "vitest";
import { render } from "@react-email/components";
import { ServiceOrderCreatedEmail } from "./service-order-created-email";

describe("REQ-SOEMAIL-011: ServiceOrderCreatedEmail template renders the required fields", () => {
  async function renderNovaOs(): Promise<string> {
    return render(
      ServiceOrderCreatedEmail({
        locale: "pt-BR",
        brand: { name: "Lab Acme", isWhiteLabel: true },
        serviceOrderNumber: "OS-2024-001",
        customerName: "Cliente Teste",
        assetManufacturer: "Mettler Toledo",
        assetModel: "XS105",
        assetSerialNumber: "SN-9876",
        intakeDate: "2026-06-19T15:00:00Z",
        claimedDefect: "Balança não liga",
      }),
    );
  }

  it("includes OS number, asset brand/model/serial, intake date, and claimed defect", async () => {
    const html = await renderNovaOs();
    expect(html).toContain("OS-2024-001");
    expect(html).toContain("Mettler Toledo");
    expect(html).toContain("XS105");
    expect(html).toContain("SN-9876");
    expect(html).toContain("19/06/2026");
    expect(html).toContain("Balança não liga");
  });
});

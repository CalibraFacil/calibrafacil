import { describe, expect, it } from "vitest";
import {
  CreateCustomerSchema,
  UpdateCustomerSchema,
} from "@calibra-facil/schemas";

describe("customer schemas", () => {
  it("accepts address complement when creating a customer", () => {
    const result = CreateCustomerSchema.safeParse({
      name: "Cliente Exemplo",
      address: {
        postalCode: "01001-000",
        street: "Praça da Sé",
        number: "123",
        complement: "Sala 4",
        locality: "Sé",
        city: "São Paulo",
        subdivision: "BR-SP",
      },
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.address?.complement).toBe("Sala 4");
    }
  });

  it("drops the old Brazilian address keys and a taxId", () => {
    const result = CreateCustomerSchema.safeParse({
      name: "Cliente Exemplo",
      taxId: "11.222.333/0001-81",
      address: { cep: "01001-000", state: "SP", neighbourhood: "Sé" },
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).not.toHaveProperty("taxId");
      expect(result.data.address).toEqual({});
    }
  });

  it("accepts address complement when updating a customer", () => {
    const result = UpdateCustomerSchema.safeParse({
      address: {
        complement: "Bloco B",
      },
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.address?.complement).toBe("Bloco B");
    }
  });
});

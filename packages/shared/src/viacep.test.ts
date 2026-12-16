import { describe, expect, it } from "vitest";

import {
  ViaCepResponseSchema,
  getCepDigits,
  mapViaCepResponse,
  mergeViaCepAddress,
  viaCepUrl,
} from "./viacep";

describe("ViaCEP helpers", () => {
  it("keeps only CEP digits", () => {
    expect(getCepDigits("01001-000")).toBe("01001000");
    expect(getCepDigits(" 01.001 000 ")).toBe("01001000");
  });

  it("maps a ViaCEP response to postal address fields", () => {
    expect(
      mapViaCepResponse({
        cep: "01001-000",
        logradouro: "Praça da Sé",
        complemento: "lado ímpar",
        bairro: "Sé",
        localidade: "São Paulo",
        uf: "SP",
      }),
    ).toEqual({
      postalCode: "01001-000",
      street: "Praça da Sé",
      locality: "Sé",
      city: "São Paulo",
      subdivision: "BR-SP",
    });
  });

  it("returns null for ViaCEP not-found responses", () => {
    expect(mapViaCepResponse({ erro: true })).toBeNull();
  });

  it("replaces address fields while normalizing the postal code", () => {
    const merged = mergeViaCepAddress(
      {
        postalCode: "01001000",
        street: "Rua digitada manualmente",
        complement: "",
        locality: "",
        city: "Cidade manual",
        subdivision: "",
      },
      {
        postalCode: "01001-000",
        street: "Praça da Sé",
        locality: "Sé",
        city: "São Paulo",
        subdivision: "BR-SP",
      },
    );

    expect(merged).toEqual({
      postalCode: "01001-000",
      street: "Praça da Sé",
      complement: "",
      locality: "Sé",
      city: "São Paulo",
      subdivision: "BR-SP",
    });
  });

  it("replaces address fields when the CEP changes", () => {
    const secondLookup = {
      postalCode: "92200-000",
      street: "Rua Dois",
      locality: "Bairro Dois",
      city: "Canoas",
      subdivision: "BR-RS",
    };

    expect(
      mergeViaCepAddress(
        {
          postalCode: "90000000",
          street: "Rua Um",
          complement: "",
          locality: "Bairro Um",
          city: "Canoas",
          subdivision: "BR-RS",
        },
        secondLookup,
      ),
    ).toEqual({
      postalCode: "92200-000",
      street: "Rua Dois",
      complement: "",
      locality: "Bairro Dois",
      city: "Canoas",
      subdivision: "BR-RS",
    });
  });

  it("keeps the user complement when applying ViaCEP data", () => {
    expect(
      mergeViaCepAddress(
        {
          postalCode: "90000000",
          street: "",
          complement: "Sala 101",
          locality: "",
          city: "",
          subdivision: "",
        },
        {
          postalCode: "90000-000",
          street: "Rua Exemplo",
          locality: "Centro",
          city: "Porto Alegre",
          subdivision: "BR-RS",
        },
      ).complement,
    ).toBe("Sala 101");
  });

  it("builds the lookup URL from the CEP digits", () => {
    expect(viaCepUrl("01001-000")).toBe(
      "https://viacep.com.br/ws/01001000/json/",
    );
  });

  it("reads an unknown CEP whether ViaCEP answers erro as a boolean or as text", () => {
    const asBoolean = ViaCepResponseSchema.parse({ erro: true });
    const asText = ViaCepResponseSchema.parse({ erro: "true" });

    expect(mapViaCepResponse(asBoolean)).toBeNull();
    expect(mapViaCepResponse(asText)).toBeNull();
  });
});

import { describe, expect, it } from "vitest";

import { labelCertificateLanguage } from "./labels.js";
import { serviceOrderDocumentLanguage } from "./service-order-data.js";

describe("serviceOrderDocumentLanguage", () => {
  it("prints a Brazilian laboratory's documents in pt-BR when nobody chose a language", () => {
    expect(
      serviceOrderDocumentLanguage({
        lab_country: "BR",
        lab_certificate_language: "pt-BR",
        customer_certificate_language: null,
      }),
    ).toEqual({ language: "pt-BR", labCountry: "BR" });
    expect(
      serviceOrderDocumentLanguage({
        lab_country: null,
        lab_certificate_language: "pt-BR",
      }).language,
    ).toBe("pt-BR");
  });

  it("follows the customer's certificate language, first language of a pair", () => {
    expect(
      serviceOrderDocumentLanguage({
        lab_country: "BR",
        lab_certificate_language: "pt-BR",
        customer_certificate_language: "de+en",
      }).language,
    ).toBe("de");
  });

  it("falls back to the laboratory's country", () => {
    expect(
      serviceOrderDocumentLanguage({
        lab_country: "NL",
        lab_certificate_language: "pt-BR",
        customer_certificate_language: null,
      }),
    ).toEqual({ language: "nl", labCountry: "NL" });
  });
});

describe("labelCertificateLanguage", () => {
  it("prints the language frozen with the certificate once it is approved", () => {
    expect(
      labelCertificateLanguage({
        certificate_input_id: 7,
        frozen_language: "fr-CA+en",
        customer_certificate_language: "en",
        lab_certificate_language: "en",
      }),
    ).toBe("fr-CA+en");
  });

  it("prints pt-BR for a certificate frozen before certificate languages", () => {
    expect(
      labelCertificateLanguage({
        certificate_input_id: 7,
        frozen_language: null,
        customer_certificate_language: "en",
      }),
    ).toBe("pt-BR");
  });

  it("before approval, prints the language the certificate will be issued in", () => {
    expect(
      labelCertificateLanguage({
        certificate_input_id: null,
        job_certificate_language: null,
        customer_certificate_language: "es-MX",
        lab_certificate_language: "en",
      }),
    ).toBe("es-MX");
    expect(
      labelCertificateLanguage({
        certificate_input_id: null,
        lab_certificate_language: "de+en",
      }),
    ).toBe("de+en");
  });
});

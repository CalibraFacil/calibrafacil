import { formatSubjectIdentifier } from "@calibra-facil/shared/subject-identifier";
import { describe, expect, it } from "vitest";

import { forgeCertificateToPkijs } from "./chain-validation.js";
import { parsePkcs12 } from "./signer.js";
import {
  extractPkijsSubjectIdentifier,
  extractSubjectIdentifier,
  parseOrganizationIdentifier,
} from "./subject-identifier.js";
import {
  makeFixtureCa,
  makeFixtureSigner,
  type FixtureSignerOptions,
} from "./testing.js";

const ca = makeFixtureCa();

function certificate(options: Omit<FixtureSignerOptions, "password">) {
  return parsePkcs12(
    makeFixtureSigner(ca, { password: "senha", ...options }).p12,
    "senha",
  ).certificate;
}

function bothReaders(options: Omit<FixtureSignerOptions, "password">) {
  const cert = certificate(options);
  const forgeRead = extractSubjectIdentifier(cert);
  expect(extractPkijsSubjectIdentifier(forgeCertificateToPkijs(cert))).toEqual(
    forgeRead,
  );
  return forgeRead;
}

describe("the subject identifier read from a certificate", () => {
  it("reads the CNPJ of an ICP-Brasil e-CNPJ from the subjectAltName otherName", () => {
    expect(bothReaders({ cnpj: "11222333000181" })).toEqual({
      scheme: "BR_CNPJ",
      value: "11222333000181",
      country: "BR",
    });
  });

  it("reads an alphanumeric CNPJ", () => {
    expect(bothReaders({ cnpj: "12ABC34501DE35" })).toEqual({
      scheme: "BR_CNPJ",
      value: "12ABC34501DE35",
      country: "BR",
    });
  });

  it("reads the CPF of an e-CPF from the holder data after the birth date", () => {
    expect(bothReaders({ cpf: "52998224725" })).toEqual({
      scheme: "BR_CPF",
      value: "52998224725",
      country: "BR",
    });
  });

  it("does not read a tax id from the common name", () => {
    expect(bothReaders({ commonName: "LAB TESTE:12345678000195" })).toBeNull();
    expect(bothReaders({ commonName: "FULANO DE TAL:52998224725" })).toBeNull();
  });

  it("reads the ETSI organizationIdentifier", () => {
    expect(
      bothReaders({
        commonName: "Laboratoire Exemple",
        organizationIdentifier: "VATFR-12345678901",
      }),
    ).toEqual({ scheme: "EU_VAT", value: "FR12345678901", country: "FR" });
  });

  it("reads serialNumber only when it carries the legal-person semantics", () => {
    expect(
      bothReaders({ commonName: "Acme Ltd", serialNumber: "VATGB-123456789" }),
    ).toEqual({ scheme: "GB_VAT", value: "GB123456789", country: "GB" });
    expect(
      bothReaders({ commonName: "Jean Dupont", serialNumber: "PNOFR-1234" }),
    ).toBeNull();
    expect(
      bothReaders({ commonName: "Acme Ltd", serialNumber: "123456" }),
    ).toBeNull();
  });

  it("prefers organizationIdentifier over serialNumber", () => {
    expect(
      bothReaders({
        commonName: "Acme GmbH",
        organizationIdentifier: "NTRDE-HRB12345",
        serialNumber: "VATDE-123456789",
      }),
    ).toEqual({ scheme: "NTR", value: "HRB12345", country: "DE" });
  });

  it("prefers the ICP-Brasil holder over an organizationIdentifier", () => {
    expect(
      bothReaders({
        cnpj: "11222333000181",
        organizationIdentifier: "VATFR-12345678901",
      }),
    ).toMatchObject({ scheme: "BR_CNPJ", value: "11222333000181" });
  });

  it("is parsed once, into the certificate info", () => {
    const info = parsePkcs12(
      makeFixtureSigner(ca, { password: "senha", cnpj: "12345678000195" }).p12,
      "senha",
    );
    expect(info.subjectIdentifier).toEqual({
      scheme: "BR_CNPJ",
      value: "12345678000195",
      country: "BR",
    });
    expect(
      info.subjectIdentifier && formatSubjectIdentifier(info.subjectIdentifier),
    ).toBe("12.345.678/0001-95");
  });
});

describe("organizationIdentifier semantics", () => {
  it("reads VAT, NTR, PSD and LEI", () => {
    expect(parseOrganizationIdentifier("VATDE-123456789")).toEqual({
      scheme: "EU_VAT",
      value: "DE123456789",
      country: "DE",
    });
    expect(parseOrganizationIdentifier("VATEL-094014201")).toEqual({
      scheme: "EU_VAT",
      value: "EL094014201",
      country: "GR",
    });
    expect(parseOrganizationIdentifier("VATGB-123456789")).toEqual({
      scheme: "GB_VAT",
      value: "GB123456789",
      country: "GB",
    });
    expect(parseOrganizationIdentifier("NTRDE-HRB12345")).toEqual({
      scheme: "NTR",
      value: "HRB12345",
      country: "DE",
    });
    expect(parseOrganizationIdentifier("LEIXG-254900ZNYA1FLUQ9U393")).toEqual({
      scheme: "LEI",
      value: "254900ZNYA1FLUQ9U393",
      country: null,
    });
    expect(parseOrganizationIdentifier("PSDBE-NBB-0123456789")).toMatchObject({
      scheme: "PSD",
      country: "BE",
    });
    expect(parseOrganizationIdentifier("12345678901")).toBeNull();
    expect(parseOrganizationIdentifier("ABCFR-1")).toBeNull();
  });

  it("keeps a repeated country prefix out of the VAT number", () => {
    expect(parseOrganizationIdentifier("VATFR-FR12345678901")?.value).toBe(
      "FR12345678901",
    );
  });
});

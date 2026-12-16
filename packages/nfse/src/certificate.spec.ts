import { describe, expect, it } from "vitest";
import { checkNfseCertificate } from "@calibra-facil/schemas";
import { parsePkcs12 } from "@calibra-facil/signing";
import {
  makeFixtureCa,
  makeFixtureSigner,
} from "@calibra-facil/signing/testing";
import { inspectNfseCertificate, keyUsageAllowsNfse } from "./certificate";
import { makeIcpFixtureCertificate } from "./testing";

const ca = makeFixtureCa();
const password = "secret";

const LAB_CNPJ = "11222333000181";
const NOW = new Date();

function holderCheck(
  fixture: { p12: Buffer; password: string },
  emitterCnpj: string | null = LAB_CNPJ,
) {
  const info = parsePkcs12(fixture.p12, fixture.password);
  return checkNfseCertificate({
    holder: info.subjectIdentifier,
    emitterCnpj,
    validFrom: info.validFrom,
    validUntil: info.validUntil,
    revoked: false,
    now: NOW,
  });
}

describe("the NFS-e holder check on the subject identifier read from the certificate", () => {
  it("passes the laboratory's own e-CNPJ", () => {
    expect(
      holderCheck(makeIcpFixtureCertificate(ca, { password, cnpj: LAB_CNPJ })),
    ).toEqual({ ok: true });
  });

  it("passes an e-CNPJ of the same root (head office and branch)", () => {
    expect(
      holderCheck(
        makeIcpFixtureCertificate(ca, { password, cnpj: "11222333000262" }),
      ),
    ).toEqual({ ok: true });
  });

  it("passes an alphanumeric e-CNPJ of the emitter", () => {
    expect(
      holderCheck(
        makeIcpFixtureCertificate(ca, { password, cnpj: "12ABC34501DE35" }),
        "12.ABC.345/01DE-35",
      ),
    ).toEqual({ ok: true });
  });

  it("refuses another company's e-CNPJ", () => {
    expect(
      holderCheck(
        makeIcpFixtureCertificate(ca, { password, cnpj: "45997418000153" }),
      ),
    ).toMatchObject({ ok: false, code: "certificate_of_another_company" });
  });

  it("refuses an e-CPF", () => {
    expect(
      holderCheck(
        makeIcpFixtureCertificate(ca, { password, cpf: "52998224725" }),
      ),
    ).toMatchObject({ ok: false, code: "certificate_is_ecpf" });
  });

  it("refuses a certificate without the ICP-Brasil extension, whatever its name says", () => {
    expect(
      holderCheck(
        makeIcpFixtureCertificate(ca, {
          password,
          cnpj: LAB_CNPJ,
          withoutHolderExtension: true,
        }),
      ),
    ).toMatchObject({ ok: false, code: "certificate_without_holder_id" });
    expect(
      holderCheck(
        makeFixtureSigner(ca, {
          password,
          commonName: `LAB TESTE:${LAB_CNPJ}`,
        }),
      ),
    ).toMatchObject({ ok: false, code: "certificate_without_holder_id" });
  });

  it("refuses a European seal: its VAT number is not a CNPJ", () => {
    expect(
      holderCheck(
        makeFixtureSigner(ca, {
          password,
          commonName: "Laboratoire Exemple",
          organizationIdentifier: "VATFR-12345678901",
        }),
      ),
    ).toMatchObject({ ok: false, code: "certificate_without_holder_id" });
  });
});

describe("key usages the national NFS-e API requires", () => {
  it("accepts digital signature, non-repudiation and client authentication", () => {
    const fixture = makeIcpFixtureCertificate(ca, {
      password,
      cnpj: "11222333000181",
    });
    const { keyUsage } = inspectNfseCertificate(fixture.p12, password);
    expect(keyUsage).toEqual({
      digitalSignature: true,
      nonRepudiation: true,
      clientAuth: true,
    });
    expect(keyUsageAllowsNfse(keyUsage)).toBe(true);
  });

  it("treats a certificate with no extended key usage as unrestricted", () => {
    const fixture = makeIcpFixtureCertificate(ca, {
      password,
      cnpj: "11222333000181",
      extendedKeyUsage: null,
    });
    expect(
      inspectNfseCertificate(fixture.p12, password).keyUsage.clientAuth,
    ).toBe(true);
  });

  it("refuses a certificate that may sign but not commit to content (the wallet accepts it for PDFs)", () => {
    const fixture = makeIcpFixtureCertificate(ca, {
      password,
      cnpj: "11222333000181",
      keyUsage: { digitalSignature: true },
    });
    const { keyUsage } = inspectNfseCertificate(fixture.p12, password);
    expect(keyUsage.nonRepudiation).toBe(false);
    expect(keyUsageAllowsNfse(keyUsage)).toBe(false);
  });

  it("refuses a certificate whose extended key usage leaves client authentication out", () => {
    const fixture = makeIcpFixtureCertificate(ca, {
      password,
      cnpj: "11222333000181",
      extendedKeyUsage: { emailProtection: true },
    });
    expect(
      keyUsageAllowsNfse(
        inspectNfseCertificate(fixture.p12, password).keyUsage,
      ),
    ).toBe(false);
  });
});

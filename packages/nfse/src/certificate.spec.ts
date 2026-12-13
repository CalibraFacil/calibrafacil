import { describe, expect, it } from "vitest";
import {
  makeFixtureCa,
  makeFixtureSigner,
} from "@calibra-facil/signing/testing";
import { inspectNfseCertificate, keyUsageAllowsNfse } from "./certificate";
import { makeIcpFixtureCertificate } from "./testing";

const ca = makeFixtureCa();
const password = "secret";

describe("the ICP-Brasil holder of a certificate", () => {
  it("reads the CNPJ of an e-CNPJ from the subjectAltName otherName", () => {
    const fixture = makeIcpFixtureCertificate(ca, {
      password,
      cnpj: "11222333000181",
    });
    expect(inspectNfseCertificate(fixture.p12, password).holder).toEqual({
      cnpj: "11222333000181",
      cpf: null,
    });
  });

  it("reads an alphanumeric CNPJ", () => {
    const fixture = makeIcpFixtureCertificate(ca, {
      password,
      cnpj: "12ABC34501DE35",
    });
    expect(inspectNfseCertificate(fixture.p12, password).holder.cnpj).toBe(
      "12ABC34501DE35",
    );
  });

  it("reads the CPF of an e-CPF, which has no CNPJ", () => {
    const fixture = makeIcpFixtureCertificate(ca, {
      password,
      cpf: "52998224725",
    });
    expect(inspectNfseCertificate(fixture.p12, password).holder).toEqual({
      cnpj: null,
      cpf: "52998224725",
    });
  });

  it("finds no holder in a certificate without the ICP-Brasil extension, whatever its name says", () => {
    const named = makeIcpFixtureCertificate(ca, {
      password,
      cnpj: "11222333000181",
      withoutHolderExtension: true,
    });
    expect(inspectNfseCertificate(named.p12, password).holder).toEqual({
      cnpj: null,
      cpf: null,
    });
    const plain = makeFixtureSigner(ca, { password });
    expect(inspectNfseCertificate(plain.p12, password).holder).toEqual({
      cnpj: null,
      cpf: null,
    });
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

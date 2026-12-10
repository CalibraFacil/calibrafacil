import { describe, expect, it } from "vitest";

import { describeHero, type HeroSignature } from "./hero-state";

const ready = (
  overall: Extract<HeroSignature, { state: "ready" }>["overall"],
): HeroSignature => ({ state: "ready", overall });

describe("describeHero", () => {
  it("is authentic only when the signature verdict is VALID", () => {
    expect(describeHero("ISSUED", ready("VALID"))).toMatchObject({
      tone: "ok",
      title: "Certificado autêntico",
    });
    for (const signature of [
      { state: "pending" },
      { state: "failed" },
      { state: "not-signed" },
      ready("UNSIGNED"),
      ready("UNVERIFIABLE"),
      ready("ALTERED"),
      ready("REVOKED"),
    ] satisfies HeroSignature[]) {
      expect(describeHero("ISSUED", signature).title).not.toBe(
        "Certificado autêntico",
      );
    }
  });

  it("stays neutral while the verdict is pending or the certificate is unsigned", () => {
    expect(describeHero("ISSUED", { state: "pending" })).toMatchObject({
      tone: "neutral",
      title: "Registro encontrado",
    });
    expect(describeHero("ISSUED", { state: "not-signed" })).toMatchObject({
      tone: "neutral",
      title: "Registro encontrado",
    });
  });

  it("warns when a record that says it is signed yields an UNSIGNED verdict", () => {
    // `ready` only exists for a signed record: the file lacks its signature.
    const hero = describeHero("ISSUED", ready("UNSIGNED"));
    expect(hero).toMatchObject({
      tone: "warning",
      title: "Autenticidade não confirmada",
    });
    expect(hero.note).toMatch(/não traz a assinatura registrada/);
  });

  it("an UNVERIFIABLE verdict on a withdrawn record still leads with the withdrawal", () => {
    expect(describeHero("WITHDRAWN", ready("UNVERIFIABLE"))).toMatchObject({
      tone: "critical",
      title: "Certificado retirado",
    });
  });

  it("warns when the check cannot confirm", () => {
    for (const signature of [
      { state: "failed" },
      ready("UNVERIFIABLE"),
    ] satisfies HeroSignature[]) {
      expect(describeHero("ISSUED", signature)).toMatchObject({
        tone: "warning",
        title: "Autenticidade não confirmada",
      });
    }
  });

  it("an altered or revoked verdict outranks the lifecycle", () => {
    expect(describeHero("ISSUED", ready("ALTERED"))).toMatchObject({
      tone: "critical",
      title: "Documento alterado",
    });
    expect(describeHero("SUPERSEDED", ready("ALTERED")).title).toBe(
      "Documento alterado",
    );
    expect(describeHero("ISSUED", ready("REVOKED"))).toMatchObject({
      tone: "critical",
      title: "Certificado do assinante revogado",
    });
  });

  it("a withdrawn or superseded record leads with its lifecycle, whatever a valid signature says", () => {
    expect(describeHero("WITHDRAWN", ready("VALID"))).toMatchObject({
      tone: "critical",
      title: "Certificado retirado",
    });
    expect(describeHero("SUPERSEDED", { state: "pending" })).toMatchObject({
      tone: "warning",
      title: "Certificado substituído",
    });
  });
});

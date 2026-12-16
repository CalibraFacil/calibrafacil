import { describe, expect, it } from "vitest";
import { initialsOf } from "./initials";

describe("initialsOf", () => {
  it("takes the first and last word of a person's name", () => {
    expect(initialsOf("Rui Admin Demo")).toBe("RD");
    expect(initialsOf("Ana")).toBe("A");
    expect(initialsOf("  maria   da silva ")).toBe("MS");
  });

  it("skips a company's legal-form suffix", () => {
    expect(initialsOf("Metalúrgica Horizonte Azul S.A.")).toBe("MA");
    expect(initialsOf("Laticínios Coxilha Branca Ltda")).toBe("LB");
    expect(initialsOf("Kalibrierlabor Nord GmbH")).toBe("KN");
    expect(initialsOf("Acme S/A")).toBe("A");
  });

  it("ignores words that start with no letter", () => {
    expect(initialsOf("Lab 2000 - Norte")).toBe("LN");
  });

  it("answers ? for an empty name", () => {
    expect(initialsOf("")).toBe("?");
    expect(initialsOf(null)).toBe("?");
    expect(initialsOf("S.A.")).toBe("?");
  });
});

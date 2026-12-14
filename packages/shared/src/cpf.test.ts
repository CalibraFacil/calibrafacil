import { describe, expect, it } from "vitest";
import { formatCpf, isValidCpf, normalizeCpf } from "./cpf";

describe("normalizeCpf", () => {
  it("strips the mask", () => {
    expect(normalizeCpf("529.982.247-25")).toBe("52998224725");
  });

  it("returns an empty string for null and undefined", () => {
    expect(normalizeCpf(null)).toBe("");
    expect(normalizeCpf(undefined)).toBe("");
  });

  it("keeps letters so they fail validation", () => {
    expect(normalizeCpf("52998224a725")).toBe("52998224A725");
  });
});

describe("isValidCpf", () => {
  it("accepts the research example with and without the mask", () => {
    expect(isValidCpf("529.982.247-25")).toBe(true);
    expect(isValidCpf("52998224725")).toBe(true);
  });

  it("rejects a wrong check digit", () => {
    expect(isValidCpf("529.982.247-26")).toBe(false);
    expect(isValidCpf("529.982.247-15")).toBe(false);
  });

  it("rejects all-equal digits even though they pass the arithmetic", () => {
    expect(isValidCpf("111.111.111-11")).toBe(false);
    expect(isValidCpf("00000000000")).toBe(false);
  });

  it("rejects the wrong length, letters and empty input", () => {
    expect(isValidCpf("5299822472")).toBe(false);
    expect(isValidCpf("11222333000181")).toBe(false);
    expect(isValidCpf("5299822472A")).toBe(false);
    expect(isValidCpf("")).toBe(false);
    expect(isValidCpf(null)).toBe(false);
  });

  it("emits 0 when the remainder is below 2", () => {
    expect(isValidCpf("000.000.001-91")).toBe(true);
  });
});

describe("formatCpf", () => {
  it("applies the mask to 11 digits", () => {
    expect(formatCpf("52998224725")).toBe("529.982.247-25");
  });

  it("returns the normalized value when the length is wrong", () => {
    expect(formatCpf("123.45")).toBe("12345");
  });
});

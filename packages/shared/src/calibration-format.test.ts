import { describe, expect, it } from "vitest";
import {
  ambiguousNumberMessage,
  formatCalibrationNumber,
  formatCapturedValue,
  formatCalibrationValue,
  isPartialMeasurementInput,
  isPartialPtBrMeasurementInput,
  parseMeasurementInput,
  parsePtBrMeasurement,
  withDecimalComma,
} from "./calibration-format";
import { parseNumericValue } from "./units/convert";

describe("measurement values in pt-BR (roadmap 2 F3, Q47)", () => {
  it("formats with the decimal comma by default; a point only when asked", () => {
    expect(formatCalibrationNumber(12.5)).toBe("12,5");
    expect(formatCalibrationNumber(-0.0031)).toBe("-0,0031");
    expect(formatCalibrationNumber(12.5, { decimalSeparator: "." })).toBe(
      "12.5",
    );
    expect(formatCalibrationValue([1.5, 2.25])).toBe("1,5; 2,25");
    expect(formatCalibrationValue([1.5, 2.25], { decimalSeparator: "." })).toBe(
      "1.5, 2.25",
    );
  });

  it("parses a typed reading with a comma or a point, never with grouping", () => {
    expect(parseMeasurementInput("1,5")).toBe(1.5);
    expect(parseMeasurementInput(" -0.25 ")).toBe(-0.25);
    expect(parseMeasurementInput(",5")).toBe(0.5);
    expect(parseMeasurementInput("1,5e-3")).toBe(0.0015);
    expect(parseMeasurementInput("1.234,5")).toBeNull();
    expect(parseMeasurementInput("1,2,3")).toBeNull();
    expect(parseMeasurementInput("")).toBeNull();
    expect(parseMeasurementInput("abc")).toBeNull();
  });

  it("reads stored values through the same rule as typed ones", () => {
    expect(parseNumericValue(0)).toBe(0);
    expect(parseNumericValue("0")).toBe(0);
    expect(parseNumericValue("1,25")).toBe(1.25);
    expect(parseNumericValue("1.25")).toBe(1.25);
    expect(parseNumericValue("1.234,5")).toBeNull();
    expect(parseNumericValue("0x10")).toBeNull();
    expect(parseNumericValue("")).toBeNull();
    expect(parseNumericValue(Number.NaN)).toBeNull();
    expect(parseNumericValue(null)).toBeNull();
  });

  it("accepts text that can still become a number while typing", () => {
    for (const partial of ["", "-", "1", "1,", "1.", "-0,0"]) {
      expect(isPartialMeasurementInput(partial)).toBe(true);
    }
    expect(isPartialMeasurementInput("1,2,")).toBe(false);
    expect(isPartialMeasurementInput("1a")).toBe(false);
  });

  it("answers in linear time on long digit runs (CodeQL js/polynomial-redos)", () => {
    const long = `${"0".repeat(50_000)}x`;
    const started = performance.now();
    expect(parseMeasurementInput(long)).toBeNull();
    expect(isPartialMeasurementInput(long)).toBe(false);
    expect(performance.now() - started).toBeLessThan(500);
  });

  describe("parsePtBrMeasurement (the pt-BR number the app itself displays)", () => {
    it("reads a comma alone as the decimal", () => {
      expect(parsePtBrMeasurement("100,003")).toEqual({
        ok: true,
        value: 100.003,
      });
      expect(parsePtBrMeasurement("0,05")).toEqual({ ok: true, value: 0.05 });
      expect(parsePtBrMeasurement(",5")).toEqual({ ok: true, value: 0.5 });
      expect(parsePtBrMeasurement("1000,02")).toEqual({
        ok: true,
        value: 1000.02,
      });
    });

    it("reads points in groups of three plus a last comma as grouping", () => {
      expect(parsePtBrMeasurement("1.000,0011")).toEqual({
        ok: true,
        value: 1000.0011,
      });
      expect(parsePtBrMeasurement("12.345,6")).toEqual({
        ok: true,
        value: 12345.6,
      });
      expect(parsePtBrMeasurement("1.234.567,89")).toEqual({
        ok: true,
        value: 1234567.89,
      });
    });

    it("reads several points in groups of three as grouping", () => {
      expect(parsePtBrMeasurement("1.000.000")).toEqual({
        ok: true,
        value: 1_000_000,
      });
      expect(parsePtBrMeasurement("12.345.678")).toEqual({
        ok: true,
        value: 12_345_678,
      });
    });

    it("refuses one point and exactly three digits, offering both readings", () => {
      expect(parsePtBrMeasurement("1.000")).toEqual({
        ok: false,
        reason: "ambiguous",
        suggestions: ["1,000", "1000"],
      });
      expect(parsePtBrMeasurement("100.003")).toEqual({
        ok: false,
        reason: "ambiguous",
        suggestions: ["100,003", "100003"],
      });
      expect(parsePtBrMeasurement("-2.500")).toEqual({
        ok: false,
        reason: "ambiguous",
        suggestions: ["-2,500", "-2500"],
      });
      expect(ambiguousNumberMessage("1.000", ["1,000", "1000"])).toBe(
        "“1.000” é ambíguo: quis dizer 1,000 ou 1000? Use a vírgula como separador decimal",
      );
    });

    it("reads one point and anything but three digits as a decimal", () => {
      expect(parsePtBrMeasurement("0.123")).toEqual({ ok: true, value: 0.123 });
      expect(parsePtBrMeasurement("1000.02")).toEqual({
        ok: true,
        value: 1000.02,
      });
      expect(parsePtBrMeasurement("100.0001")).toEqual({
        ok: true,
        value: 100.0001,
      });
      expect(parsePtBrMeasurement("1000.123")).toEqual({
        ok: true,
        value: 1000.123,
      });
      expect(parsePtBrMeasurement("12.5")).toEqual({ ok: true, value: 12.5 });
      expect(parsePtBrMeasurement(".5")).toEqual({ ok: true, value: 0.5 });
    });

    it("refuses a comma before the point", () => {
      expect(parsePtBrMeasurement("1,000.5")).toEqual({
        ok: false,
        reason: "ambiguous",
        suggestions: ["1000,5"],
      });
      expect(parsePtBrMeasurement("1,00.5")).toEqual({
        ok: false,
        reason: "ambiguous",
      });
    });

    it("trims spaces and accepts a sign and an exponent", () => {
      expect(parsePtBrMeasurement("  -1.000,5  ")).toEqual({
        ok: true,
        value: -1000.5,
      });
      expect(parsePtBrMeasurement("+0,5")).toEqual({ ok: true, value: 0.5 });
      expect(parsePtBrMeasurement("-0,25")).toEqual({ ok: true, value: -0.25 });
      expect(parsePtBrMeasurement("1,5e-3")).toEqual({
        ok: true,
        value: 0.0015,
      });
      expect(parsePtBrMeasurement("42")).toEqual({ ok: true, value: 42 });
    });

    it("rejects letters, two commas, stray groups and other garbage", () => {
      for (const text of [
        "",
        " ",
        "-",
        ",",
        ".",
        "abc",
        "10x",
        "1,2,3",
        "1.000,000,5",
        "1.00,5",
        "01.000,5",
        "1.0000.000",
        "1..000",
        "1.000.",
        "--5",
        "1 000",
        "1e",
        "e5",
        "1,5e",
        "0x10",
        "NaN",
        "Infinity",
      ]) {
        expect(parsePtBrMeasurement(text), text).toEqual({
          ok: false,
          reason: "invalid",
        });
      }
    });

    it("answers in linear time on long runs (CodeQL js/polynomial-redos)", () => {
      const started = performance.now();
      expect(parsePtBrMeasurement(`${"1.".repeat(25_000)}x`)).toEqual({
        ok: false,
        reason: "invalid",
      });
      expect(parsePtBrMeasurement(`${"0".repeat(50_000)},`).ok).toBe(true);
      expect(performance.now() - started).toBeLessThan(500);
    });
  });

  it("lets a pt-BR number be typed with grouping points and one comma", () => {
    for (const partial of [
      "",
      "-",
      "1.",
      "1.0",
      "1.000,",
      "1.000,0011",
      "-0,",
    ]) {
      expect(isPartialPtBrMeasurementInput(partial), partial).toBe(true);
    }
    for (const typed of ["1,2,", "1,0.5", "1a", "--1", "1 000"]) {
      expect(isPartialPtBrMeasurementInput(typed), typed).toBe(false);
    }
  });

  it("lets an exponent be typed too, since the parser reads it", () => {
    for (const partial of [
      "1e",
      "1,5e",
      "1,5e-",
      "1,5e+",
      "1,5e-3",
      "2E5",
      "1e3",
    ]) {
      expect(isPartialPtBrMeasurementInput(partial), partial).toBe(true);
    }
    expect(parsePtBrMeasurement("1,5e-3")).toEqual({ ok: true, value: 0.0015 });
    for (const typed of [
      "e",
      "-e3",
      ",e3",
      "1e,5",
      "1e3e",
      "1e--3",
      "1e3,5",
      "1ee3",
    ]) {
      expect(isPartialPtBrMeasurementInput(typed), typed).toBe(false);
    }
  });

  it("puts the comma into a machine-formatted number", () => {
    expect(withDecimalComma("12.5")).toBe("12,5");
    expect(withDecimalComma("1e-7")).toBe("1e-7");
  });
});

describe("readings shown as captured", () => {
  it("keeps every digit the technician entered, past six decimals", () => {
    expect(formatCapturedValue(0.0000072)).toBe("0,0000072");
    expect(formatCapturedValue(0.0000333)).toBe("0,0000333");
    expect(formatCapturedValue(19.9999976)).toBe("19,9999976");
    expect(formatCalibrationValue(0.0000072)).not.toBe("0,0000072");
  });

  it("keeps a captured string's own digits, trailing zeros included", () => {
    expect(formatCapturedValue("20.000")).toBe("20,000");
    expect(formatCapturedValue("0.0000072", { decimalSeparator: "." })).toBe(
      "0.0000072",
    );
  });

  it("writes exponent notation out as plain decimals", () => {
    expect(formatCapturedValue(1e-7)).toBe("0,0000001");
    expect(formatCapturedValue("-7.2e-6")).toBe("-0,0000072");
    expect(formatCapturedValue("1.5e3")).toBe("1500");
  });

  it("shows a captured number as the digits it prints, nothing rounded away", () => {
    expect(formatCapturedValue(0.0000072)).toBe("0,0000072");
    expect(formatCapturedValue("0.30000000000000004")).toBe(
      "0,30000000000000004",
    );
  });

  it("joins a list and leaves text and empties alone", () => {
    expect(formatCapturedValue([0.0000072, 20])).toBe("0,0000072; 20");
    expect(formatCapturedValue("OK")).toBe("OK");
    expect(formatCapturedValue(null)).toBe("-");
  });
});

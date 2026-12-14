import { describe, expect, it } from "vitest";

import {
  buildSupportBundleFileName,
  finalizeStem,
  truncateToBytes,
} from "./download-naming";

describe("finalizeStem", () => {
  it.each(["CON", "con", "PRN", "AUX", "NUL", "COM1", "LPT9"])(
    "escapes the Windows device name %s",
    (reserved) => {
      expect(finalizeStem(reserved, "arquivo")).toBe(`${reserved}-arquivo`);
    },
  );

  it("leaves a name that merely contains a device name alone", () => {
    expect(finalizeStem("Certificado_CON", "arquivo")).toBe("Certificado_CON");
  });

  it("falls back when nothing survives", () => {
    expect(finalizeStem("", "arquivo")).toBe("arquivo");
    expect(finalizeStem("  . ", "arquivo")).toBe("arquivo");
  });

  it("strips the trailing dot or space the Windows shell would remove", () => {
    expect(finalizeStem("Certificado .", "arquivo")).toBe("Certificado");
  });
});

describe("buildSupportBundleFileName", () => {
  it("is sortable, so the newest bundle is easy to attach to a ticket", () => {
    expect(
      buildSupportBundleFileName(new Date("2026-09-10T13:45:07.123Z")),
    ).toBe("calibrafacil-suporte_2026-09-10T13-45-07-123Z.json");
  });

  it("contains no character a filesystem would reject", () => {
    const name = buildSupportBundleFileName(new Date());

    for (const character of ["/", "\\", ":", "*", "?", '"', "<", ">", "|"]) {
      expect(name).not.toContain(character);
    }
  });
});

describe("truncateToBytes", () => {
  it("leaves a string within budget untouched", () => {
    expect(truncateToBytes("Laborat\u00f3rio Exemplo", 100)).toBe(
      "Laborat\u00f3rio Exemplo",
    );
  });

  it("counts bytes, not characters", () => {
    expect(truncateToBytes("\u6821\u6821\u6821", 6)).toBe("\u6821\u6821");
  });

  it("does not split a surrogate pair", () => {
    const truncated = truncateToBytes("\u{1F600}\u{1F600}", 5);

    expect(truncated).toBe("\u{1F600}");
    expect(new TextEncoder().encode(truncated).length).toBeLessThanOrEqual(5);
  });
});

import { describe, expect, it } from "vitest";
import { defaultPaperSizeFor, resolvePaperSize } from "./country";
import { gotenbergPaper, isPaperSize } from "./paper-size";

describe("paper size", () => {
  it("defaults to Letter in the US, Canada and Mexico and to A4 elsewhere", () => {
    expect(defaultPaperSizeFor("US")).toBe("Letter");
    expect(defaultPaperSizeFor("CA")).toBe("Letter");
    expect(defaultPaperSizeFor("MX")).toBe("Letter");
    expect(defaultPaperSizeFor("BR")).toBe("A4");
    expect(defaultPaperSizeFor("GB")).toBe("A4");
    expect(defaultPaperSizeFor(null)).toBe("A4");
  });

  it("a lab's own choice wins over the country default", () => {
    expect(resolvePaperSize({ paperSize: "A4", country: "US" })).toBe("A4");
    expect(resolvePaperSize({ paperSize: null, country: "US" })).toBe("Letter");
    expect(resolvePaperSize({ paperSize: "Tabloid", country: "BR" })).toBe(
      "A4",
    );
  });

  it("gives Gotenberg the sheet in inches", () => {
    expect(gotenbergPaper("Letter")).toEqual({
      paperWidth: "8.5",
      paperHeight: "11",
    });
    expect(gotenbergPaper("A4")).toEqual({
      paperWidth: "8.27",
      paperHeight: "11.69",
    });
    expect(isPaperSize("Letter")).toBe(true);
    expect(isPaperSize("letter")).toBe(false);
  });
});
